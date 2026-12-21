// 1.4.32 : messages non lus comptés et marqués lus par le serveur. Pur : testé par
// pocketbase/tests/messages-lus.test.mjs.
// Avant, des membres voyaient un compteur de messages non lus alors que tout était lu :
//  - l'application ajoutait son id à read_by en renvoyant toute la liste ; dans un groupe, deux lecteurs presque en
//    même temps : la liste du second n'avait pas encore le premier, la règle « on n'ajoute que son propre id »
//    refusait la mise à jour (erreur ignorée) et le message restait non lu pour toujours ;
//  - à l'ouverture, seuls les messages chargés (les plus récents) étaient marqués lus, pas les plus anciens ;
//  - le compteur comptait aussi des messages invisibles : groupe quitté ou supprimé, conversation retirée de la liste
//    (« supprimer pour moi »), message sans contenu affichable.
// Maintenant : marquerLus ajoute l'id côté serveur, message par message, sans jamais réécrire celui des autres ;
// compterNonLus ne compte que ce que le membre peut voir dans sa liste.

/** Valeur json (tableau ou objet) déjà décodée, ou texte JSON -> valeur ; sinon `defaut`. */
function json(v, defaut) {
  if (v === null || v === undefined || v === '') return defaut;
  if (typeof v === 'string') {
    try { return JSON.parse(v); } catch (_) { return defaut; }
  }
  return v;
}

function liste(v) {
  const l = json(v, []);
  return Array.isArray(l) ? l : [];
}

/** Même règle que l'application (src/lib/messageNotifications.js, isRenderableMessage). */
function affichable(m) {
  if (!m) return false;
  if (m.image_url) return true;
  const pj = json(m.piece_jointe, null);
  if (pj && typeof pj === 'object' && pj.url) return true;
  const t = typeof m.text === 'string' ? m.text.trim() : String(m.text === null || m.text === undefined ? '' : m.text).trim();
  return Boolean(t && t !== '0');
}

/** Message reçu (pas envoyé par moi), qui m'est destiné, pas encore lu par moi. */
function nonLu(m, uid) {
  return Boolean(m && uid && m.sender_id !== uid
    && liste(m.participant_ids).indexOf(uid) !== -1
    && liste(m.read_by).indexOf(uid) === -1);
}

function dateMs(v) {
  if (!v) return 0;
  const t = new Date(String(v).replace(' ', 'T')).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Le message apparaît dans ma liste : je suis encore dans la conversation, elle n'est pas supprimée ni retirée. */
function visible(m, conv, uid) {
  if (!conv || conv.supprime) return false;
  if (liste(conv.participant_ids).indexOf(uid) === -1) return false;
  const masques = json(conv.masques, {}) || {};
  const masque = masques && typeof masques === 'object' ? dateMs(masques[uid]) : 0;
  if (masque && dateMs(m.base44_created_date || m.created) <= masque) return false;
  return true;
}

/** Nombre de messages non lus visibles. convParId : { id: conversation } (objets simples). */
function compter(messages, convParId, uid) {
  let n = 0;
  for (const m of messages || []) {
    if (nonLu(m, uid) && affichable(m) && visible(m, (convParId || {})[m.conversation_id], uid)) n += 1;
  }
  return n;
}

/** read_by avec mon id ajouté (les autres lecteurs gardés tels quels). */
function ajouterLecteur(readBy, uid) {
  const l = liste(readBy).filter((x) => typeof x === 'string' && x);
  return l.indexOf(uid) === -1 ? l.concat([uid]) : l;
}

module.exports = { affichable, nonLu, visible, compter, ajouterLecteur, liste };
