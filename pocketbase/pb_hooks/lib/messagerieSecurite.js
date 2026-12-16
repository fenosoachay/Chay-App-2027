// 1.4.22 (lot 5) — Notifications fines et blocages dans la messagerie. Règles pures testées :
// pocketbase/tests/messagerieSecurite.test.mjs.

const plier = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Membres mentionnés dans un texte de groupe : « @Prénom » ou « @Prénom Nom » (sans accents ni majuscules).
 * `membres` : [{ id, prenom, nom }]. L'auteur n'est jamais compté.
 */
function mentionnes(texte, membres, auteurId) {
  const t = ` ${plier(texte)} `;
  if (t.indexOf('@') === -1) return [];
  const out = [];
  for (const m of membres || []) {
    if (!m || !m.id || m.id === auteurId) continue;
    const prenom = plier(m.prenom).trim();
    const complet = plier(`${m.prenom || ''} ${m.nom || ''}`).trim();
    const essais = [complet, prenom].filter((x) => x && x.length >= 2);
    if (essais.some((x) => new RegExp(`@${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(t))) out.push(m.id);
  }
  return out;
}

/** Type de notification par destinataire : 'reponse' (son message a reçu une réponse), 'mention', sinon 'message'. */
function typeNotification(uid, auteurRepondu, mentions) {
  if (uid && uid === auteurRepondu) return 'reponse';
  if ((mentions || []).indexOf(uid) !== -1) return 'mention';
  return 'message';
}

function titre(type, expediteur, nomGroupe) {
  if (type === 'reponse') return `${expediteur} a répondu à votre message`;
  if (type === 'mention') return nomGroupe ? `${expediteur} vous a mentionné dans « ${nomGroupe} »` : `${expediteur} vous a mentionné`;
  return '';
}

/** Liste de blocage (users.bloques). */
function liste(v) {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : [];
}

function bloquer(listeActuelle, id, oui) {
  const l = liste(listeActuelle).filter((x) => x !== id);
  if (oui) l.push(id);
  return l.slice(-500);
}

/** Conversation directe entre a et b, bloquée dans un sens ou dans l'autre : raison, sinon ''. */
function raisonBlocage(bloquesDeA, bloquesDeB, a, b) {
  if (liste(bloquesDeA).indexOf(b) !== -1) return 'Vous avez bloqué cette personne. Débloquez-la pour lui écrire ou l’appeler.';
  if (liste(bloquesDeB).indexOf(a) !== -1) return 'Vous ne pouvez pas écrire ni appeler cette personne.';
  return '';
}

/** Champ JSON d'un enregistrement PocketBase (même caché), ou `defaut`. */
function lireJson(rec, champ, defaut) {
  try {
    const t = rec.getString(champ);
    return t ? JSON.parse(t) : defaut;
  } catch (_) {
    return defaut;
  }
}

module.exports = { lireJson, plier, mentionnes, typeNotification, titre, liste, bloquer, raisonBlocage };
