// 1.4.9 : message de bienvenue envoyé par le compte automatique « Chay » (sans réponse possible) à chaque
// nouveau membre, dès la fin de son inscription. L'appli reconnaît ce message (src/lib/bienvenue.js) et
// affiche dessous les boutons : guide, FAQ, profil, notifications, prochaines réunions.

const DEBUT_MALGACHE = "Tongasoa eto amin'ny Application an'ny Fiangonana Chay.";

function texteBienvenue(prenom) {
  const p = String(prenom || '').trim().split(/\s+/)[0] || '';
  return [
    `Shalom${p ? ` ${p}` : ''} ! 🕊️`,
    DEBUT_MALGACHE,
    '',
    "Bienvenue sur l'application de l'Église Chay ! Nous sommes vraiment heureux de vous compter parmi nous.",
    '',
    "Vous y trouverez la Bible en malgache et en français, la louange, les prédications, les réunions de l'église et toute la vie de notre communauté.",
    '',
    "Que le Seigneur vous bénisse ! Hotahin'Andriamanitra anie ianao !",
    "— L'équipe de l'Église Chay",
  ].join('\n');
}

/**
 * Envoie le message (conversation Chay ↔ membre créée au besoin). Renvoie le message enregistré,
 * ou null si le compte « Chay » n'existe pas. `fn` = lib/fn.js, `conv` = lib/conversations.js.
 */
function envoyerBienvenue(app, fn, conv, systeme, membre) {
  if (!systeme || !membre) return null;
  let message = null;
  app.runInTransaction((tx) => {
    let c = conv.findDirect(tx, systeme.id, membre.id);
    if (!c) {
      c = fn.newRecord(tx, 'Conversation', { type: 'direct', participant_ids: [systeme.id, membre.id], created_by_id: systeme.id });
      tx.save(c);
    }
    message = fn.newRecord(tx, 'Message', {
      conversation_id: c.id,
      participant_ids: [systeme.id, membre.id],
      sender_id: systeme.id,
      sender_name: 'Chay',
      text: texteBienvenue(membre.getString('first_name')),
      image_url: '',
      reply_to_id: '',
      read_by: [systeme.id],
      created_by_id: systeme.id,
    });
    tx.save(message);
    try { c.set('last_message_at', new DateTime()); tx.save(c); } catch (_) { /* champ absent : sans effet */ }
  });
  return message;
}

module.exports = { DEBUT_MALGACHE, texteBienvenue, envoyerBienvenue };
