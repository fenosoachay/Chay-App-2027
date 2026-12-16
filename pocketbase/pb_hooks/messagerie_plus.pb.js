// 1.4.25 (lots C et D) — Messagerie : message épinglé, couleur de la conversation, sondages de groupe.
// Règles dans lib/messageriePlus.js. Seuls les membres de la conversation agissent ; rien dans un groupe supprimé.
// ATTENTION : les gestionnaires ne voient pas les fonctions déclarées dans ce fichier : tout passe par require().
//  - epinglerMessage    { conversation_id, message_id | null }   épingler / désépingler (un message à la fois)
//  - couleurConversation{ conversation_id, couleur }             couleur des bulles, la même pour tous
//  - creerSondage       { conversation_id, question, options[], multiple }   groupes seulement
//  - voterSondage       { message_id, choix[] }                  choix vide = retirer son vote
//  - cloreSondage       { message_id }                           l'auteur seulement

routerAdd('POST', '/api/fn/epinglerMessage', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const mp = require(`${__hooks}/lib/messageriePlus.js`);
  return fn.run(e, 'epinglerMessage', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const convId = fn.requireString(body, 'conversation_id', 'conversation_id requis', 64);
    const conv = fn.findById('Conversation', convId);
    if (!conv) throw new fn.HttpError(404, 'Conversation introuvable');
    const c = fn.plain(conv);
    if ((c.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (c.supprime) throw new fn.HttpError(403, 'Ce groupe a été supprimé.');
    let valeur = null;
    if (typeof body.message_id === 'string' && body.message_id) {
      const m = fn.findById('Message', body.message_id.slice(0, 64));
      if (!m) throw new fn.HttpError(404, 'Message introuvable');
      const p = fn.plain(m);
      if (p.conversation_id !== convId) throw new fn.HttpError(403, 'Forbidden');
      if (p.evenement) throw new fn.HttpError(400, 'Ce message ne peut pas être épinglé.');
      valeur = mp.epingle(p, caller.id, new Date().toISOString());
    }
    conv.set('message_epingle', valeur);
    $app.save(conv);
    return { message_epingle: valeur };
  });
});

routerAdd('POST', '/api/fn/couleurConversation', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const mp = require(`${__hooks}/lib/messageriePlus.js`);
  return fn.run(e, 'couleurConversation', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const convId = fn.requireString(body, 'conversation_id', 'conversation_id requis', 64);
    if (!mp.couleurValide(body.couleur)) throw new fn.HttpError(400, 'Couleur inconnue');
    const conv = fn.findById('Conversation', convId);
    if (!conv) throw new fn.HttpError(404, 'Conversation introuvable');
    const c = fn.plain(conv);
    if ((c.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (c.supprime) throw new fn.HttpError(403, 'Ce groupe a été supprimé.');
    conv.set('couleur', body.couleur === 'chay' ? '' : body.couleur);
    $app.save(conv);
    return { couleur: body.couleur };
  });
});

routerAdd('POST', '/api/fn/creerSondage', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const mp = require(`${__hooks}/lib/messageriePlus.js`);
  return fn.run(e, 'creerSondage', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const convId = fn.requireString(body, 'conversation_id', 'conversation_id requis', 64);
    const conv = fn.findById('Conversation', convId);
    if (!conv) throw new fn.HttpError(404, 'Conversation introuvable');
    const c = fn.plain(conv);
    const ids = Array.isArray(c.participant_ids) ? c.participant_ids : [];
    if (ids.indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (c.type !== 'group') throw new fn.HttpError(400, 'Les sondages se font dans les groupes.');
    if (c.supprime) throw new fn.HttpError(403, 'Ce groupe a été supprimé.');
    if (c.courriel) throw new fn.HttpError(400, 'Pas de sondage dans une conversation e-mail.');
    const sondage = mp.nouveauSondage(body.question, body.options, body.multiple, caller.id);
    if (typeof sondage === 'string') throw new fn.HttpError(400, sondage);
    const nom = [caller.getString('first_name'), caller.getString('last_name')].filter(Boolean).join(' ') || caller.getString('name') || 'Membre';
    const texte = `📊 Sondage : ${sondage.question}`;
    const message = fn.newRecord($app, 'Message', {
      conversation_id: convId, participant_ids: ids, sender_id: caller.id, sender_name: nom,
      text: texte, image_url: '', piece_jointe: null, reply_to_id: '', read_by: [caller.id], created_by_id: caller.id,
      sondage,
    });
    $app.save(message);
    try {
      conv.set('last_message_text', texte.slice(0, 200));
      conv.set('last_message_at', new Date().toISOString());
      $app.save(conv);
    } catch (_) { $app.logger().warn('[sondage] aperçu de la conversation non mis à jour'); }
    try { require(`${__hooks}/lib/notifications.js`).messagePush(message); } catch (_) { $app.logger().warn('[sondage] notifications impossibles'); }
    return { id: message.id, created_date: fn.createdDate(fn.plain(message)) };
  });
});

routerAdd('POST', '/api/fn/voterSondage', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const mp = require(`${__hooks}/lib/messageriePlus.js`);
  return fn.run(e, 'voterSondage', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'message_id', 'message_id requis', 64);
    const m = fn.findById('Message', id);
    if (!m) throw new fn.HttpError(404, 'Sondage introuvable');
    const p = fn.plain(m);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    const conv = fn.findById('Conversation', p.conversation_id);
    if (!conv || (fn.plain(conv).participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (fn.plain(conv).supprime) throw new fn.HttpError(403, 'Ce groupe a été supprimé.');
    const suivant = mp.voter(p.sondage, caller.id, body.choix);
    if (typeof suivant === 'string') throw new fn.HttpError(400, suivant);
    m.set('sondage', suivant);
    $app.save(m);
    return { sondage: suivant };
  });
});

routerAdd('POST', '/api/fn/cloreSondage', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const mp = require(`${__hooks}/lib/messageriePlus.js`);
  return fn.run(e, 'cloreSondage', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'message_id', 'message_id requis', 64);
    const m = fn.findById('Message', id);
    if (!m) throw new fn.HttpError(404, 'Sondage introuvable');
    const suivant = mp.clore(fn.plain(m).sondage, caller.id);
    if (typeof suivant === 'string') throw new fn.HttpError(403, suivant);
    m.set('sondage', suivant);
    $app.save(m);
    return { sondage: suivant };
  });
});
