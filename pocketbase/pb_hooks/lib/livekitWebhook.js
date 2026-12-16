// 1.4.25 (lot A) — Webhook LiveKit (rtc.chay.fr -> PocketBase) : le serveur apprend qu'un membre a quitté la salle
// d'un appel même si son app a été fermée, tuée ou a perdu le réseau (avant : l'appel restait « en cours » 4 h).
// Fonctions pures (testées) ; la route est dans appels.pb.js.
//
// Sécurité : LiveKit signe chaque envoi (en-tête Authorization = JWT HS256 avec le secret de l'API, `iss` = clé,
// `sha256` = empreinte base64 du corps). Tout envoi dont la signature ou l'empreinte ne correspond pas est refusé.
//
// Départ « différé » : un membre qui se reconnecte (coupure réseau) quitte puis rejoint la salle avec une nouvelle
// session (`sid`). Un départ n'est donc appliqué que 20 s après, s'il n'y a pas eu de retour entre-temps, et un départ
// d'une ANCIENNE session (sid différent du dernier connu) est ignoré.

const DELAI_DEPART_MS = 20 * 1000;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Empreinte hexadécimale -> base64 standard (format du champ `sha256` de LiveKit). */
function hexVersBase64(hex) {
  const h = String(hex || '').toLowerCase();
  if (!/^[0-9a-f]*$/.test(h) || h.length % 2) return '';
  const octets = [];
  for (let i = 0; i < h.length; i += 2) octets.push(parseInt(h.slice(i, i + 2), 16));
  let s = '';
  for (let i = 0; i < octets.length; i += 3) {
    const a = octets[i];
    const b = i + 1 < octets.length ? octets[i + 1] : 0;
    const c = i + 2 < octets.length ? octets[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    s += i + 1 < octets.length ? B64[(n >> 6) & 63] : '=';
    s += i + 2 < octets.length ? B64[n & 63] : '=';
  }
  return s;
}

/** Jeton de l'en-tête Authorization (avec ou sans « Bearer »). */
function jeton(entete) {
  return String(entete || '').replace(/^Bearer\s+/i, '').trim();
}

/** true si les revendications du jeton correspondent à notre clé et au corps reçu. */
function signatureValide(claims, cle, empreinteBase64) {
  if (!claims || !cle || !empreinteBase64) return false;
  return String(claims.iss || '') === String(cle) && String(claims.sha256 || '') === String(empreinteBase64);
}

/**
 * Événement LiveKit -> { type: 'rejoint' | 'parti' | 'fin', salle, uid, sid } ou null (ignoré).
 * La salle d'un appel porte l'id de l'Appel ; l'identité d'un participant est l'id du membre.
 */
function decision(evt) {
  if (!evt || typeof evt !== 'object') return null;
  const salle = evt.room && typeof evt.room.name === 'string' ? evt.room.name : '';
  if (!/^[a-z0-9]{10,30}$/.test(salle)) return null;
  if (evt.event === 'room_finished') return { type: 'fin', salle, uid: '', sid: '' };
  const p = evt.participant || {};
  const uid = typeof p.identity === 'string' ? p.identity : '';
  const sid = typeof p.sid === 'string' ? p.sid : '';
  if (!/^[a-z0-9]{10,30}$/.test(uid)) return null;
  if (evt.event === 'participant_joined') return { type: 'rejoint', salle, uid, sid };
  if (evt.event === 'participant_left') return { type: 'parti', salle, uid, sid };
  return null;
}

/** État d'un membre dans un appel après un « rejoint ». */
const apresRejoint = (sid) => ({ sid: String(sid || ''), parti: 0 });

/** État après un « parti », ou null si ce départ concerne une ancienne session (à ignorer). */
function apresParti(entree, sid, maintenant) {
  if (entree && entree.sid && sid && entree.sid !== sid) return null;
  return { sid: String(sid || (entree && entree.sid) || ''), parti: maintenant };
}

/** true si le départ est confirmé (pas revenu depuis DELAI_DEPART_MS). */
const departConfirme = (entree, maintenant) => !!(entree && entree.parti && maintenant - entree.parti >= DELAI_DEPART_MS);

/** Clé de l'état d'un membre dans un appel ($app.store, en mémoire). */
const cleEtat = (appelId, uid) => `lk_${appelId}_${uid}`;

module.exports = { DELAI_DEPART_MS, hexVersBase64, jeton, signatureValide, decision, apresRejoint, apresParti, departConfirme, cleEtat };
