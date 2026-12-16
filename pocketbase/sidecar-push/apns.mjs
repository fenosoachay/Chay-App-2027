// 1.4.22 — Push iPhone directement chez Apple (APNs, HTTP/2, clé .p8), sans Firebase.
// Fonctions pures (testées : pocketbase/tests/apns.test.mjs) ; l'envoi HTTP/2 est dans serveur.mjs.
//  - "ios"      : jeton APNs classique (notifications, et fin de sonnerie en push silencieux) ;
//  - "ios-voip" : jeton PushKit, seulement pour un appel entrant (CallKit sonne même app fermée).
import crypto from 'node:crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const jsonB64u = (obj) => b64u(Buffer.from(JSON.stringify(obj), 'utf8'));

export const PLATEFORMES_IOS = ['ios', 'ios-voip'];
export const JETON_APNS_RE = /^[0-9a-fA-F]{32,200}$/;

/** Jeton d'authentification APNs (JWT ES256, clé .p8 d'Apple). Valable 1 h ; à renouveler toutes les 20-50 min. */
export function apnsJwt(key, keyId, teamId, nowSec = Math.floor(Date.now() / 1000)) {
  const input = `${jsonB64u({ alg: 'ES256', kid: keyId })}.${jsonB64u({ iss: teamId, iat: nowSec })}`;
  const sig = crypto.sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return `${input}.${b64u(sig)}`;
}

/**
 * Requête APNs pour une cible et une notification (déjà validée), ou null si rien à envoyer.
 * { type: apns-push-type, suffixe: ajouté au sujet (bundle id), priorite, expiration (s, 0 = aucune), payload }.
 */
export function apnsRequete(cible, n, nowSec = Math.floor(Date.now() / 1000)) {
  if (cible.platform === 'ios-voip') {
    if (n.canal !== 'appel') return null; // PushKit : uniquement un appel qui sonne (sinon iOS coupe l'app)
    return {
      type: 'voip', suffixe: '.voip', priorite: 10, expiration: nowSec + 60,
      payload: {
        appel_id: n.appel_id || '', nom: n.nom || n.title || 'Chay', video: Boolean(n.video),
        conversation_id: n.target_id || '', refus: cible.refus || '', uid: cible.uid || '',
      },
    };
  }
  if (n.canal === 'appel_fin') {
    return {
      type: 'background', suffixe: '', priorite: 5, expiration: nowSec + 120,
      payload: { aps: { 'content-available': 1 }, canal: 'appel_fin', appel_id: n.appel_id || '' },
    };
  }
  const aps = { alert: { title: n.title, body: n.body }, sound: 'default' };
  if (n.target_type === 'message' && n.target_id) aps['thread-id'] = n.target_id;
  const payload = { aps, target_type: n.target_type || '', target_id: n.target_id || '', route: n.route || '' };
  if (n.canal === 'appel') {
    payload.canal = 'appel';
    payload.appel_id = n.appel_id || '';
    return { type: 'alert', suffixe: '', priorite: 10, expiration: nowSec + 60, payload };
  }
  return { type: 'alert', suffixe: '', priorite: 10, expiration: 0, payload };
}

/** Classe une réponse APNs : { ok, invalid, transient, authErreur, classification }. */
export function apnsClasser(status, raison) {
  const r = String(raison || '');
  if (status === 200) return { ok: true, invalid: false, transient: false, authErreur: false, classification: 'accepted' };
  if (status === 410 || ['BadDeviceToken', 'Unregistered', 'DeviceTokenNotForTopic'].includes(r)) {
    return { ok: false, invalid: true, transient: false, authErreur: false, classification: r || 'Unregistered' };
  }
  if (status === 403 && ['ExpiredProviderToken', 'InvalidProviderToken'].includes(r)) {
    return { ok: false, invalid: false, transient: true, authErreur: true, classification: r };
  }
  const transient = status === 0 || status === 429 || status >= 500;
  return { ok: false, invalid: false, transient, authErreur: false, classification: r || `http_${status}` };
}
