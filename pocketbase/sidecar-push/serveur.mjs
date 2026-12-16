#!/usr/bin/env node
// Sidecar push de Chay : livre les notifications FCM (HTTP v1), Web Push (VAPID, aes128gcm) et, depuis 1.4.22,
// APNs (iPhone : notifications, et appels par PushKit / CallKit ; apns.mjs).
// Appelé uniquement par les hooks PocketBase. Voir docs/PUSH.md.
//   - écoute 127.0.0.1 seulement (jamais exposé par Caddy) ;
//   - en-tête X-Chay-Push-Secret obligatoire (comparaison à temps constant) ;
//   - aucune donnée personnelle dans les journaux (seulement des nombres et des classifications).
import fs from 'node:fs';
import http from 'node:http';
import http2 from 'node:http2';
import crypto from 'node:crypto';
import { apnsClasser, apnsJwt, apnsRequete, JETON_APNS_RE, PLATEFORMES_IOS } from './apns.mjs';
import {
  checkVapid, encryptWebPush, parseServiceAccount, sameSecret, serviceAccountJwt, vapidAuthorization, GOOGLE_TOKEN_URI,
} from './crypto-push.mjs';

const env = process.env;
const PORT = Number(env.PUSH_PORT || 8091);
const HOST = '127.0.0.1';
const SECRET = env.PUSH_SIDECAR_SECRET || '';
const FCM_API_BASE = (env.FCM_API_BASE || 'https://fcm.googleapis.com').replace(/\/+$/, '');
const LOCAL_ONLY = env.PUSH_LOCAL_ONLY === '1';
// Interrupteur NOTIFICATIONS_MODE (comme les hooks) : "off" (défaut si absent ou invalide) = rien ne sort ;
// "test" et "on" = envoi (en mode test, les hooks ne transmettent que les cibles des comptes listés).
const NOTIFICATIONS_MODE = ['off', 'test', 'on'].includes(String(env.NOTIFICATIONS_MODE || '').trim().toLowerCase())
  ? String(env.NOTIFICATIONS_MODE).trim().toLowerCase() : 'off';
const VAPID_SUBJECT = env.VAPID_SUBJECT || 'mailto:no-reply@chay.fr';
const MAX_TARGETS = 500;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const FCM_CONCURRENCY = 20;
const WEB_CONCURRENCY = 10;
const REQUEST_TIMEOUT_MS = 10000;
// 1.4.19 : canaux avec le son Chay (res/raw/chay_notification) et la sonnerie d'appel (res/raw/chay_sonnerie),
// créés par l'app (usePushNotifications). Une app plus ancienne, sans ces canaux, affiche la notification dans le
// canal par défaut d'Android (son du téléphone) jusqu'à sa mise à jour.
const CHANNEL_ID = 'chay-notifs';
const CHANNEL_APPEL = 'chay-appels';
const TRANSIENT = new Set([429, 500, 502, 503, 504]);

const log = (msg, data) => console.log(`[chay-push] ${msg}${data ? ` ${JSON.stringify(data)}` : ''}`);

if (SECRET.length < 32) {
  log('arrêt : PUSH_SIDECAR_SECRET absent ou trop court (32 caractères minimum)');
  process.exit(2);
}
const { sa, error: fcmConfigError } = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT, (p) => fs.readFileSync(p, 'utf8'));
const vapidError = checkVapid(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);

// APNs (iPhone) : clé .p8 d'Apple dans /etc/chay (jamais dans git), identifiants dans l'environnement du service.
const APNS_KEY_ID = String(env.APNS_KEY_ID || '').trim();
const APNS_TEAM_ID = String(env.APNS_TEAM_ID || '').trim();
const APNS_TOPIC = String(env.APNS_TOPIC || 'io.chay.app').trim();
const APNS_HOST = String(env.APNS_HOST || 'https://api.push.apple.com').trim().replace(/\/+$/, '');
let apnsKey = null;
let apnsConfigError = null;
if (!env.APNS_KEY_FILE || !APNS_KEY_ID || !APNS_TEAM_ID) apnsConfigError = 'apns_not_configured';
else {
  try { apnsKey = crypto.createPrivateKey(fs.readFileSync(env.APNS_KEY_FILE, 'utf8')); } catch { apnsConfigError = 'apns_key_unreadable'; }
}

/** Refuse toute adresse hors 127.0.0.1 en mode test (PUSH_LOCAL_ONLY=1). */
function assertAllowed(url) {
  if (!LOCAL_ONLY) return;
  const host = new URL(url).hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') throw Object.assign(new Error('blocked'), { blocked: true });
}

async function send(url, init) {
  assertAllowed(url);
  return fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
function retryDelay(res) {
  const ra = Number(res?.headers?.get('retry-after'));
  return Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 5000) : 1000;
}

/** Exécute `work` sur chaque élément, `n` à la fois. */
async function pool(items, n, work) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await work(items[i]);
    }
  }));
  return out;
}

// ── FCM ──────────────────────────────────────────────────────────────────────
let accessToken = null;
let accessTokenExpires = 0;

async function getAccessToken(force = false) {
  if (!force && accessToken && Date.now() < accessTokenExpires) return accessToken;
  const res = await send(sa.token_uri || GOOGLE_TOKEN_URI, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${serviceAccountJwt(sa)}`,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw new Error(`authentification Firebase refusée (HTTP ${res.status})`);
  accessToken = json.access_token;
  accessTokenExpires = Date.now() + 50 * 60 * 1000;
  return accessToken;
}

function fcmMessage(token, n) {
  // 1.4.18 : fin de sonnerie d'un appel : message de données seul (rien ne s'affiche), l'app retire la notification.
  if (n.canal === 'appel_fin') {
    return { message: { token, android: { priority: 'HIGH', ttl: '120s' }, data: { canal: 'appel_fin', appel_id: String(n.appel_id || '') } } };
  }
  const data = { target_type: String(n.target_type || ''), target_id: String(n.target_id || ''), route: String(n.route || '') };
  const android = { notification: { channel_id: CHANNEL_ID, default_vibrate_timings: true, notification_count: 1 } };
  if (n.canal === 'appel') {
    // Appel entrant : sonnerie, priorité haute, et inutile au-delà d'une minute (l'appel est manqué).
    android.notification.channel_id = CHANNEL_APPEL;
    android.priority = 'HIGH';
    android.ttl = '60s';
    data.canal = 'appel';
    data.appel_id = String(n.appel_id || '');
  }
  if (n.style === 'conversation') {
    // Message privé : l'APK 1.3.5+ construit elle-même la notification (bulle / conversation) à partir de ces
    // données ; les versions précédentes affichent la notification classique ci-dessus. Priorité haute.
    Object.assign(data, { style: 'conversation', expediteur: String(n.expediteur || ''), avatar: String(n.avatar || '') });
    android.priority = 'HIGH';
  }
  return { message: { token, notification: { title: n.title, body: n.body }, android, data } };
}

async function fcmOnce(target, n) {
  let token = await getAccessToken();
  let res;
  for (let auth = 0; auth < 2; auth++) {
    res = await send(`${FCM_API_BASE}/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(fcmMessage(target.token, n)),
    });
    if (res.status !== 401) break;
    token = await getAccessToken(true); // jeton d'accès expiré : on le renouvelle une fois
  }
  if (res.ok) return { ok: true, classification: 'accepted', res };
  const raw = await res.json().catch(() => null);
  const details = Array.isArray(raw?.error?.details) ? raw.error.details : [];
  const code = details.map((d) => d?.errorCode).find(Boolean) || raw?.error?.status || '';
  const transient = TRANSIENT.has(res.status) || ['UNAVAILABLE', 'INTERNAL', 'QUOTA_EXCEEDED'].includes(code);
  return {
    ok: false,
    invalid: code === 'UNREGISTERED',
    transient,
    classification: code === 'UNREGISTERED' ? 'unregistered_token' : (code || `http_${res.status}`),
    res,
  };
}

async function deliverFcm(target, n) {
  for (let attempt = 0; ; attempt++) {
    let r;
    try {
      r = await fcmOnce(target, n);
    } catch (err) {
      r = { ok: false, transient: !err.blocked, classification: err.blocked ? 'blocked_non_local' : 'transport_error' };
    }
    if (r.ok || !r.transient || attempt >= 1) {
      return { ref: target.ref, ok: r.ok, invalid: Boolean(r.invalid), retry: Boolean(!r.ok && r.transient), classification: r.classification };
    }
    await sleep(retryDelay(r.res));
  }
}

// ── APNs (iPhone) ────────────────────────────────────────────────────────────
let apnsSession = null;
let apnsJeton = { valeur: '', at: 0 };

function sessionApns() {
  if (apnsSession && !apnsSession.closed && !apnsSession.destroyed) return apnsSession;
  assertAllowed(APNS_HOST);
  const s = http2.connect(APNS_HOST);
  s.on('error', () => { if (apnsSession === s) apnsSession = null; });
  s.on('goaway', () => { if (apnsSession === s) apnsSession = null; });
  s.on('close', () => { if (apnsSession === s) apnsSession = null; });
  s.setTimeout(5 * 60 * 1000, () => s.close());
  apnsSession = s;
  return s;
}

function jetonApns(force = false) {
  const now = Math.floor(Date.now() / 1000);
  if (force || !apnsJeton.valeur || now - apnsJeton.at > 40 * 60) apnsJeton = { valeur: apnsJwt(apnsKey, APNS_KEY_ID, APNS_TEAM_ID, now), at: now };
  return apnsJeton.valeur;
}

function apnsOnce(token, req, forceJwt) {
  return new Promise((ok) => {
    let fini = false;
    const finir = (v) => { if (!fini) { fini = true; ok(v); } };
    let s;
    try { s = sessionApns(); } catch (err) { finir({ status: 0, raison: err.blocked ? 'blocked_non_local' : 'transport_error' }); return; }
    const headers = {
      ':method': 'POST', ':path': `/3/device/${token}`, authorization: `bearer ${jetonApns(forceJwt)}`,
      'apns-topic': APNS_TOPIC + req.suffixe, 'apns-push-type': req.type, 'apns-priority': String(req.priorite),
      'apns-expiration': String(req.expiration), 'content-type': 'application/json',
    };
    let status = 0;
    const morceaux = [];
    let r;
    try { r = s.request(headers); } catch { finir({ status: 0, raison: 'transport_error' }); return; }
    r.setTimeout(REQUEST_TIMEOUT_MS, () => { r.close(http2.constants.NGHTTP2_CANCEL); finir({ status: 0, raison: 'timeout' }); });
    r.on('response', (h) => { status = Number(h[':status']) || 0; });
    r.on('data', (c) => morceaux.push(c));
    r.on('end', () => {
      let raison = '';
      try { raison = JSON.parse(Buffer.concat(morceaux).toString('utf8')).reason || ''; } catch { raison = ''; }
      finir({ status, raison });
    });
    r.on('error', () => finir({ status: 0, raison: 'transport_error' }));
    r.end(JSON.stringify(req.payload));
  });
}

async function deliverApns(target, n) {
  const voip = target.platform === 'ios-voip';
  if (!JETON_APNS_RE.test(target.token)) return { ref: target.ref, ok: false, invalid: true, retry: false, classification: 'BadDeviceToken' };
  const req = apnsRequete(target, n);
  if (!req) return { ref: target.ref, ok: false, invalid: false, retry: false, classification: 'non_applicable' };
  let c = { classification: 'transport_error', transient: true };
  for (let essai = 0; essai < 2; essai++) {
    const rep = await apnsOnce(target.token, req, essai > 0 && c.authErreur);
    c = apnsClasser(rep.status, rep.raison);
    if (c.ok || !c.transient) break;
    if (!c.authErreur) await sleep(1000);
  }
  // Un appel qui sonne ne se renvoie pas plus tard (il serait fini) : jamais remis en file.
  return { ref: target.ref, ok: c.ok, invalid: c.invalid, retry: Boolean(!c.ok && c.transient && !voip && n.canal !== 'appel'), classification: c.classification };
}

// ── Web Push ─────────────────────────────────────────────────────────────────
async function deliverWeb(target, payload, ttl) {
  let body;
  try {
    body = encryptWebPush(payload, target.p256dh, target.auth);
  } catch {
    return { ref: target.ref, ok: false, invalid: false, retry: false, classification: 'subscription_keys_invalid' };
  }
  for (let attempt = 0; ; attempt++) {
    let res = null;
    let r;
    try {
      res = await send(target.endpoint, {
        method: 'POST',
        headers: {
          Authorization: vapidAuthorization(target.endpoint, VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY),
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: String(ttl),
          Urgency: 'normal',
        },
        body,
      });
      if (res.status >= 200 && res.status < 300) r = { ok: true, classification: 'accepted' };
      else if (res.status === 404 || res.status === 410) r = { ok: false, invalid: true, classification: `expired_${res.status}` };
      // 403 : abonnement créé avec une autre clé publique (ex. l'ancienne clé VAPID de Base44). La paire du sidecar
      // étant vérifiée au démarrage (checkVapid), c'est l'abonnement qui est périmé : supprimé, l'app se réabonne.
      else if (res.status === 403) r = { ok: false, invalid: true, classification: 'vapid_key_mismatch_403' };
      else r = { ok: false, transient: TRANSIENT.has(res.status), classification: `http_${res.status}` };
    } catch (err) {
      r = { ok: false, transient: !err.blocked, classification: err.blocked ? 'blocked_non_local' : 'transport_error' };
    }
    if (r.ok || !r.transient || attempt >= 1) {
      return { ref: target.ref, ok: r.ok, invalid: Boolean(r.invalid), retry: Boolean(!r.ok && r.transient), classification: r.classification };
    }
    await sleep(retryDelay(res));
  }
}

// ── Requête /envoyer ─────────────────────────────────────────────────────────
const str = (v, max) => String(v ?? '').slice(0, max);

function validate(body) {
  const n = body?.notification || {};
  const notification = { title: str(n.title || 'ÉGLISE CHAY', 100), body: str(n.body, 300), target_type: str(n.target_type, 64), target_id: str(n.target_id, 64) };
  // Écran précis à ouvrir au clic (pb_hooks/lib/cibles.js) ; refusée si ce n'est pas un chemin interne.
  if (typeof n.route === 'string' && n.route.length <= 200 && /^\/[A-Za-z0-9\-._~/?=&%]*$/.test(n.route) && !n.route.startsWith('//')) notification.route = n.route;
  if (n.canal === 'appel' || n.canal === 'appel_fin') notification.canal = n.canal;
  if (notification.canal && typeof n.appel_id === 'string' && /^[A-Za-z0-9]{1,32}$/.test(n.appel_id)) notification.appel_id = n.appel_id;
  if (notification.canal === 'appel') {
    notification.nom = str(n.nom, 80);
    notification.video = n.video === true;
  }
  if (notification.target_type === 'message' && n.style === 'conversation') {
    notification.style = 'conversation';
    notification.expediteur = str(n.expediteur, 80);
    if (typeof n.avatar === 'string' && n.avatar.length <= 500 && /^https:\/\/\S+$/.test(n.avatar)) notification.avatar = n.avatar;
  }
  const fcm = (Array.isArray(body?.fcm) ? body.fcm : []).filter((t) => t && typeof t.token === 'string' && t.token.length <= 4096).map((t) => ({
    ref: t.ref, token: t.token, platform: str(t.platform, 16),
    refus: typeof t.refus === 'string' && /^[0-9a-f]{1,128}$/.test(t.refus) ? t.refus : '',
    uid: typeof t.uid === 'string' && /^[A-Za-z0-9]{1,32}$/.test(t.uid) ? t.uid : '',
  }));
  const web = (Array.isArray(body?.web) ? body.web : []).filter((t) => t && typeof t.endpoint === 'string' && /^https?:\/\//.test(t.endpoint) && t.endpoint.length <= 2048);
  const ttl = Number.isInteger(body?.ttl) && body.ttl >= 0 && body.ttl <= 2419200 ? body.ttl : 21600;
  return { notification, fcm, web, ttl };
}

async function handleSend(body) {
  const { notification, fcm, web, ttl } = validate(body);
  if (fcm.length + web.length > MAX_TARGETS) return [413, { error: `${MAX_TARGETS} cibles maximum par appel` }];
  if (NOTIFICATIONS_MODE === 'off') {
    // Rien ne sort : ni remise en file (retry false) ni suppression (invalid false).
    const blocked = (t) => ({ ref: t.ref, ok: false, invalid: false, retry: false, classification: 'notifications_off' });
    log('envoi bloqué (NOTIFICATIONS_MODE=off)', { fcm: fcm.length, web: web.length });
    return [200, { fcm: fcm.map(blocked), web: web.map(blocked), fcmError: fcm.length ? 'notifications_off' : null, webSkipped: web.length ? 'notifications_off' : null }];
  }

  // iPhone : directement chez Apple (APNs), le reste par Firebase.
  const ios = fcm.filter((t) => PLATEFORMES_IOS.includes(t.platform));
  let iosResults = [];
  if (ios.length) {
    iosResults = apnsKey
      ? await pool(ios, FCM_CONCURRENCY, (t) => deliverApns(t, notification))
      : ios.map((t) => ({ ref: t.ref, ok: false, invalid: false, retry: false, classification: apnsConfigError }));
  }
  const android = fcm.filter((t) => !PLATEFORMES_IOS.includes(t.platform));

  let fcmResults = [];
  let fcmError = null;
  if (android.length) {
    if (!sa) {
      fcmError = fcmConfigError;
      fcmResults = android.map((t) => ({ ref: t.ref, ok: false, invalid: false, retry: false, classification: 'configuration_error' }));
    } else {
      try {
        await getAccessToken();
        // 1.4.20 : texte entier (300 caractères max, validate) ; Android l'affiche en entier quand on déplie.
        fcmResults = await pool(android, FCM_CONCURRENCY, (t) => deliverFcm(t, notification));
      } catch (err) {
        fcmError = err.blocked ? 'adresse non locale refusée (PUSH_LOCAL_ONLY)' : 'authentification Firebase impossible';
        fcmResults = android.map((t) => ({ ref: t.ref, ok: false, invalid: false, retry: !err.blocked, classification: 'firebase_authentication_failed' }));
      }
    }
  }
  fcmResults = fcmResults.concat(iosResults);

  let webResults = [];
  let webSkipped = null;
  if (web.length) {
    if (vapidError) {
      webSkipped = vapidError;
      webResults = web.map((t) => ({ ref: t.ref, ok: false, invalid: false, retry: false, classification: vapidError }));
    } else {
      const payload = JSON.stringify(notification);
      webResults = await pool(web, WEB_CONCURRENCY, (t) => deliverWeb(t, payload, ttl));
    }
  }

  const count = (list, k) => list.filter((r) => r[k]).length;
  log('envoi', {
    fcm: { cibles: fcm.length, ok: count(fcmResults, 'ok'), invalides: count(fcmResults, 'invalid'), a_reessayer: count(fcmResults, 'retry') },
    web: { cibles: web.length, ok: count(webResults, 'ok'), invalides: count(webResults, 'invalid'), a_reessayer: count(webResults, 'retry') },
    classifications: [...new Set([...fcmResults, ...webResults].map((r) => r.classification))],
  });
  return [200, { fcm: fcmResults, web: webResults, fcmError, webSkipped }];
}

const server = http.createServer((req, res) => {
  const reply = (status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  if (!sameSecret(req.headers['x-chay-push-secret'], SECRET)) return reply(401, { error: 'unauthorized' });
  if (req.method === 'GET' && req.url === '/etat') {
    return reply(200, { fcm: sa ? 'configured' : fcmConfigError, web: vapidError || 'configured', apns: apnsConfigError || 'configured', localOnly: LOCAL_ONLY, mode: NOTIFICATIONS_MODE });
  }
  if (req.method !== 'POST' || req.url !== '/envoyer') return reply(404, { error: 'not found' });
  const chunks = [];
  let size = 0;
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX_BODY_BYTES) { reply(413, { error: 'too large' }); req.destroy(); return; }
    chunks.push(c);
  });
  req.on('end', async () => {
    if (res.writableEnded) return;
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return reply(400, { error: 'json invalide' }); }
    try {
      const [status, out] = await handleSend(body);
      reply(status, out);
    } catch {
      log('erreur interne');
      reply(500, { error: 'internal' });
    }
  });
});

server.listen(PORT, HOST, () => {
  log(`à l'écoute sur ${HOST}:${PORT}`, { fcm: sa ? 'configuré' : 'non configuré', web: vapidError || 'configuré', apns: apnsConfigError || 'configuré', localOnly: LOCAL_ONLY, mode: NOTIFICATIONS_MODE });
});
