#!/usr/bin/env node
// 1.4.22 — Service courriel de Chay (docs/COURRIEL.md) :
//  - lit la boîte chay@chay.fr (IMAP, en continu) : chaque nouvel e-mail est envoyé à PocketBase
//    (/api/chay/courriel/entrant), qui le range dans la conversation du correspondant dans l'app ; marqué « lu »
//    une fois rangé (ou ignoré : robot, boucle, spam) ; laissé « non lu » si PocketBase ne répond pas (réessai) ;
//  - envoie les réponses écrites dans l'app (POST /envoyer, appelé par les hooks) depuis l'adresse @chay.fr du
//    membre qui répond, avec « Répondre à » chay@chay.fr.
// Écoute 127.0.0.1 seulement ; secret partagé COURRIEL_SECRET ; aucun contenu d'e-mail dans les journaux.
import http from 'node:http';
import crypto from 'node:crypto';
import { charge, ignorer } from './entrant.mjs';
import { construireMessage, envoyerSmtp } from './smtp.mjs';

const env = process.env;
const PORT = Number(env.COURRIEL_PORT || 8093);
const SECRET = env.COURRIEL_SECRET || '';
const PB_URL = String(env.PB_URL || 'http://127.0.0.1:8090').replace(/\/+$/, '');
const IMAP_HOTE = env.IMAP_HOST || 'ssl0.ovh.net';
const IMAP_PORT = Number(env.IMAP_PORT || 993);
const BOITE = String(env.COURRIEL_BOITE || 'chay@chay.fr').toLowerCase();
const BOITE_MDP = env.COURRIEL_BOITE_MDP || '';
const SMTP_HOTE = env.SMTP_HOST || 'ssl0.ovh.net';
const SMTP_PORT = Number(env.SMTP_PORT || 465);
const SMTP_TLS = env.SMTP_TLS !== '0';
// Adresses qui peuvent envoyer : COURRIEL_COMPTES=fenosoa@chay.fr,meva@chay.fr ; mot de passe de chacune dans
// COURRIEL_MDP_FENOSOA, COURRIEL_MDP_MEVA (partie avant @, en majuscules, caractères non alphanumériques -> _).
const COMPTES = String(env.COURRIEL_COMPTES || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
const cleMdp = (email) => `COURRIEL_MDP_${email.split('@')[0].toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
const NOS_ADRESSES = [BOITE, 'no-reply@chay.fr', ...COMPTES];

const log = (msg, data) => console.log(`[chay-courriel] ${msg}${data ? ` ${JSON.stringify(data)}` : ''}`);

if (SECRET.length < 32) {
  log('arrêt : COURRIEL_SECRET absent ou trop court (32 caractères minimum)');
  process.exit(2);
}
const memeSecret = (a) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(SECRET);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ── Réception (IMAP) ─────────────────────────────────────────────────────────
async function versPocketbase(donnees) {
  const res = await fetch(`${PB_URL}/api/chay/courriel/entrant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Chay-Courriel-Secret': SECRET },
    body: JSON.stringify(donnees),
    signal: AbortSignal.timeout(30000),
  });
  // 422 : refus définitif (adresse invalide, aucun membre relié) : inutile de réessayer.
  return res.ok ? 'range' : res.status === 422 ? 'refuse' : 'reessayer';
}

async function traiterNonLus(client, simpleParser) {
  const uids = await client.search({ seen: false }, { uid: true });
  for (const uid of uids || []) {
    const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
    if (!msg?.source) continue;
    let parsed;
    try { parsed = await simpleParser(msg.source); } catch { parsed = null; }
    let issue = 'illisible';
    if (parsed) {
      const raison = ignorer(parsed, NOS_ADRESSES);
      issue = raison ? `ignore_${raison}` : await versPocketbase(charge(parsed)).catch(() => 'reessayer');
    }
    if (issue === 'reessayer') { log('PocketBase indisponible : nouvel essai plus tard'); return; }
    await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true });
    log('e-mail traité', { issue });
  }
}

async function boucleImap() {
  if (!BOITE_MDP) { log('réception désactivée : COURRIEL_BOITE_MDP absent'); return; }
  const { ImapFlow } = await import('imapflow');
  const { simpleParser } = await import('mailparser');
  let attente = 5000;
  for (;;) {
    const client = new ImapFlow({ host: IMAP_HOTE, port: IMAP_PORT, secure: true, auth: { user: BOITE, pass: BOITE_MDP }, logger: false });
    client.on('error', () => { /* géré par la boucle : reconnexion */ });
    try {
      await client.connect();
      log('connecté à la boîte', { boite: BOITE });
      attente = 5000;
      const verrou = await client.getMailboxLock('INBOX');
      try {
        let enCours = false;
        let encore = false;
        const traiter = async () => {
          if (enCours) { encore = true; return; }
          enCours = true;
          try {
            do { encore = false; await traiterNonLus(client, simpleParser); } while (encore);
          } catch { log('lecture des e-mails interrompue'); }
          enCours = false;
        };
        client.on('exists', () => { traiter(); });
        await traiter();
        // Attente des nouveaux e-mails (IDLE) ; relevé de secours toutes les 5 minutes.
        for (;;) {
          await Promise.race([client.idle(), new Promise((r) => setTimeout(r, 5 * 60 * 1000))]);
          if (!client.usable) throw new Error('connexion perdue');
          await traiter();
        }
      } finally {
        verrou.release();
      }
    } catch (e) {
      log('boîte injoignable, nouvel essai', { dans_s: Math.round(attente / 1000), erreur: e?.authenticationFailed ? 'authentification' : 'connexion' });
    }
    try { await client.logout(); } catch { /* déjà fermée */ }
    await new Promise((r) => setTimeout(r, attente));
    attente = Math.min(attente * 2, 5 * 60 * 1000);
  }
}

// ── Envoi des réponses (SMTP) ────────────────────────────────────────────────
async function envoyer(b) {
  const de = String(b.de || '').toLowerCase();
  if (!COMPTES.includes(de)) return [403, { ok: false, erreur: 'Adresse d’envoi non autorisée sur le serveur.' }];
  const mdp = env[cleMdp(de)];
  if (!mdp) return [503, { ok: false, erreur: 'Mot de passe de cette adresse absent sur le serveur.' }];
  const a = String(b.a || '').toLowerCase();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a)) return [400, { ok: false, erreur: 'Adresse du destinataire invalide.' }];
  const texte = String(b.texte || '').slice(0, 20000);
  if (!texte.trim()) return [400, { ok: false, erreur: 'Message vide.' }];
  const { messageId, source } = construireMessage({
    de, de_nom: String(b.de_nom || '').slice(0, 80), a, a_nom: String(b.a_nom || '').slice(0, 80),
    repondre_a: BOITE, repondre_a_nom: 'Église Chay', sujet: String(b.sujet || '').slice(0, 200), texte,
    in_reply_to: b.in_reply_to, references: Array.isArray(b.references) ? b.references.slice(-10) : [],
  });
  try {
    await envoyerSmtp({ hote: SMTP_HOTE, port: SMTP_PORT, securise: SMTP_TLS, utilisateur: de, mdp, de, a, source });
    log('réponse envoyée');
    return [200, { ok: true, message_id: messageId }];
  } catch (e) {
    log('réponse non envoyée', { erreur: String(e.message || '').slice(0, 80) });
    return [502, { ok: false, erreur: 'Le serveur d’e-mail a refusé l’envoi. Réessayez plus tard.' }];
  }
}

const serveur = http.createServer((req, res) => {
  const repondre = (status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  if (!memeSecret(req.headers['x-chay-courriel-secret'])) return repondre(401, { error: 'unauthorized' });
  if (req.method === 'GET' && req.url === '/etat') {
    return repondre(200, { boite: BOITE, reception: BOITE_MDP ? 'configurée' : 'non configurée', comptes: COMPTES.map((c) => ({ adresse: c, mot_de_passe: Boolean(env[cleMdp(c)]) })) });
  }
  if (req.method !== 'POST' || req.url !== '/envoyer') return repondre(404, { error: 'not found' });
  const morceaux = [];
  let taille = 0;
  req.on('data', (c) => {
    taille += c.length;
    if (taille > 256 * 1024) { repondre(413, { error: 'trop gros' }); req.destroy(); return; }
    morceaux.push(c);
  });
  req.on('end', async () => {
    if (res.writableEnded) return;
    let b;
    try { b = JSON.parse(Buffer.concat(morceaux).toString('utf8')); } catch { return repondre(400, { error: 'json invalide' }); }
    try {
      const [status, out] = await envoyer(b);
      repondre(status, out);
    } catch {
      repondre(500, { ok: false, erreur: 'Erreur interne du service e-mail.' });
    }
  });
});

serveur.listen(PORT, '127.0.0.1', () => {
  log(`à l'écoute sur 127.0.0.1:${PORT}`, { boite: BOITE, comptes: COMPTES.length });
  boucleImap().catch(() => log('réception arrêtée'));
});
