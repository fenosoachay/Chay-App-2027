// 1.4.35 : mentions dans les commentaires (photos, vidéos, publications) : « @Prénom » ou « @Prénom Nom », comme dans
// les groupes de messages (messagerieSecurite.mentionnes). Tout membre peut être mentionné. La personne reçoit
// « X vous a mentionné dans un commentaire » (cloche + push), sauf si elle a coupé « Mentions » dans ses réglages.
// Logique pure testée : tests/mentions-commentaires.test.mjs.

const MAX_MENTIONS = 20;

/** Texte du commentaire tel qu'affiché (sans « @ » devant les noms mentionnés), coupé pour la notification. */
function extrait(texte, longueur) {
  return String(texte || '').replace(/@(?=\S)/g, '').replace(/\s+/g, ' ').trim().slice(0, longueur || 80);
}

function titre(auteur) {
  return `${auteur || 'Quelqu\'un'} vous a mentionné dans un commentaire`;
}

/** Après la création d'un commentaire : notifications des membres mentionnés. `app` = $app. */
function notifier(app, comment) {
  const texte = comment.getString('text');
  if (!texte || texte.indexOf('@') === -1) return { mentions: 0 };
  const sec = require(`${__hooks}/lib/messagerieSecurite.js`);
  const notif = require(`${__hooks}/lib/notifications.js`);
  const cibles = require(`${__hooks}/lib/cibles.js`);
  const push = require(`${__hooks}/lib/push.js`);
  const auteurId = comment.getString('created_by_id');
  const membres = app.findRecordsByFilter('users', 'disabled != true && systeme != true', '', 0, 0)
    .map((u) => ({ id: u.id, prenom: u.getString('first_name') || u.getString('name'), nom: u.getString('last_name') }));
  const ids = sec.mentionnes(texte, membres, auteurId).slice(0, MAX_MENTIONS);
  if (!ids.length) return { mentions: 0 };
  let auteurNom = comment.getString('author_name');
  if (!auteurNom) { try { const a = app.findRecordById('users', auteurId); auteurNom = a.getString('first_name') || a.getString('name'); } catch (_) { /* inconnu */ } }
  const t = titre(auteurNom);
  const message = extrait(texte, 80);
  const cle = comment.getString('post_id');
  const lignes = [];
  const pushIds = [];
  for (const uid of ids) {
    const u = notif.activeUser(uid);
    if (!u) continue;
    if (sec.liste(sec.lireJson(u, 'bloques', [])).indexOf(auteurId) !== -1) continue; // l'a bloqué
    const s = notif.settingsOf(u);
    if (s.notifications_enabled === false || s.notif_mentions === false) continue;
    const notifId = `mention_${comment.id}`;
    if (notif.notificationExists(notifId, uid)) continue;
    lignes.push({ user_id: uid, notification_id: notifId, type: 'comment', post_id: cle, actor_id: auteurId,
      actor_name: auteurNom || '', count: 1, title: t, message, is_read: false });
    if (s.notif_push !== false) pushIds.push(uid);
  }
  const crees = notif.createNotifications(lignes, 'mentionCommentaire');
  if (pushIds.length) {
    push.sendToUsers(pushIds, { title: t, body: message || t, target_type: 'community', target_id: '', route: cibles.routeCleCommentaire(cle) }, 'mentionCommentaire');
  }
  return { mentions: ids.length, crees, push: pushIds.length };
}

module.exports = { MAX_MENTIONS, extrait, titre, notifier };
