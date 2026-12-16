// 1.4.25 (lots C et D) — Message épinglé, couleur de la conversation, sondages de groupe. Fonctions pures (testées) ;
// les routes sont dans messagerie_plus.pb.js. Tout est écrit par le serveur (jamais directement par l'app).

/** Couleurs proposées (partagées par tous les membres de la conversation, comme le thème de Messenger). */
const COULEURS = ['chay', 'bleu', 'vert', 'rouge', 'violet', 'orange', 'rose'];
const couleurValide = (c) => COULEURS.indexOf(c) !== -1;

/** Aperçu court du message épinglé (texte, sinon type de contenu). */
function apercu(m) {
  const texte = String((m && m.text) || '').replace(/\s+/g, ' ').trim();
  if (m && m.sondage && m.sondage.question) return `📊 ${String(m.sondage.question).slice(0, 120)}`;
  if (texte) return texte.length > 140 ? `${texte.slice(0, 139)}…` : texte;
  if (m && m.image_url) return '📷 Photo';
  const pj = m && m.piece_jointe;
  if (pj && pj.vocal) return '🎤 Message vocal';
  if (pj && pj.genre === 'video') return '🎬 Vidéo';
  if (pj && pj.genre === 'image') return '📷 Photo';
  if (pj) return `📎 ${String(pj.nom || 'Fichier').slice(0, 80)}`;
  return 'Message';
}

/** Valeur du champ Conversation.message_epingle. */
function epingle(m, parId, maintenantIso) {
  return { id: m.id, apercu: apercu(m), auteur: String(m.sender_name || 'Membre').slice(0, 80), par: parId, at: maintenantIso };
}

const MAX_OPTIONS = 10;
const nettoyer = (t, max) => String(typeof t === 'string' ? t : '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Nouveau sondage { question, options: [{ id, texte }], multiple, votes: {}, par, ferme: false }, ou un message
 * d'erreur (string) si la demande est invalide. Options vides et doublons retirés ; 2 à 10 options.
 */
function nouveauSondage(question, options, multiple, parId) {
  const q = nettoyer(question, 200);
  if (!q) return 'Écrivez la question du sondage.';
  const vues = {};
  const liste = [];
  for (const o of Array.isArray(options) ? options : []) {
    const t = nettoyer(o, 80);
    const k = t.toLowerCase();
    if (!t || vues[k]) continue;
    vues[k] = true;
    liste.push({ id: `o${liste.length + 1}`, texte: t });
    if (liste.length > MAX_OPTIONS) return `${MAX_OPTIONS} réponses au plus.`;
  }
  if (liste.length < 2) return 'Proposez au moins 2 réponses différentes.';
  return { question: q, options: liste, multiple: multiple === true, votes: {}, par: parId, ferme: false };
}

/**
 * Vote de `uid` (liste d'ids d'options ; vide = retirer son vote). Renvoie le nouveau sondage, ou une erreur (string).
 */
function voter(sondage, uid, choix) {
  if (!sondage || !Array.isArray(sondage.options)) return 'Sondage introuvable.';
  if (sondage.ferme) return 'Ce sondage est clos.';
  const ids = sondage.options.map((o) => o.id);
  const voulus = [];
  for (const c of Array.isArray(choix) ? choix : []) {
    if (typeof c !== 'string' || ids.indexOf(c) === -1) return 'Réponse inconnue.';
    if (voulus.indexOf(c) === -1) voulus.push(c);
  }
  if (!sondage.multiple && voulus.length > 1) return 'Une seule réponse possible.';
  const votes = Object.assign({}, sondage.votes || {});
  if (voulus.length) votes[uid] = voulus;
  else delete votes[uid];
  return Object.assign({}, sondage, { votes });
}

/** Seul l'auteur du sondage peut le clore. */
function clore(sondage, uid) {
  if (!sondage || sondage.par !== uid) return 'Seul l’auteur du sondage peut le clore.';
  return Object.assign({}, sondage, { ferme: true });
}

module.exports = { COULEURS, couleurValide, apercu, epingle, MAX_OPTIONS, nouveauSondage, voter, clore };
