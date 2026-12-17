// 1.4.22 (lot 3) — Groupes : journal des actions et suppression (règles : lib/journalGroupe.js).
//  - nom, photo, description, administrateur changés par une demande directe -> événement dans la conversation ;
//    (ajouts / retraits : route updateConversationParticipants ; création : createConversation) ;
//  - événements : signés par le compte système ; un membre ne peut ni en créer, ni en modifier, ni en supprimer ;
//  - groupeQuitter      : quitter (l'admin qui part laisse la main au premier membre restant) ;
//  - groupeMasquer      : supprimer pour MOI (la conversation revient si un nouveau message arrive) ;
//  - groupeSupprimer    : supprimer pour TOUS (admin du groupe ou de l'app) : plus de messages ni d'appels, les
//                         membres sont prévenus et voient « Ce groupe a été supprimé ».
// ATTENTION : les gestionnaires ne voient pas les fonctions déclarées dans ce fichier : tout passe par require().

onRecordUpdateRequest((e) => {
  let avant = null;
  try { avant = JSON.parse(JSON.stringify(e.record.original())); } catch (_) { avant = null; }
  const superuser = (() => { try { return e.hasSuperuserAuth(); } catch (_) { return false; } })();
  if (avant && avant.supprime && !superuser) {
    let body = {};
    try { body = e.requestInfo().body || {}; } catch (_) { body = {}; }
    const touche = ['name', 'photo_url', 'description', 'participant_ids', 'admin_id'].some((k) => k in body);
    if (touche) throw new BadRequestError('Ce groupe a été supprimé.');
  }
  // Conversation e-mail (lib/courrielChay.js) : le correspondant n'est modifiable que par le serveur.
  if (avant && !superuser) e.record.set('courriel', avant.courriel === undefined ? null : avant.courriel);
  // 1.4.25 : message épinglé et couleur : seulement par leurs routes (messagerie_plus.pb.js).
  if (avant && !superuser) {
    e.record.set('message_epingle', avant.message_epingle === undefined ? null : avant.message_epingle);
    e.record.set('couleur', avant.couleur || '');
  }
  e.next();
  try {
    if (!avant || String(avant.type) !== 'group') return;
    const j = require(`${__hooks}/lib/journalGroupe.js`);
    const apres = JSON.parse(JSON.stringify(e.record));
    const acteur = e.auth && e.auth.collection().name === 'users' ? e.auth.id : '';
    j.ecrire($app, e.record, j.changements(avant, apres, acteur), (id) => j.nomMembre($app, id));
  } catch (_) {
    $app.logger().warn('[journal] modification non notée');
  }
}, 'Conversation');

// Événements : seulement par le serveur. Pas de message dans un groupe supprimé.
onRecordCreateRequest((e) => {
  const superuser = (() => { try { return e.hasSuperuserAuth(); } catch (_) { return false; } })();
  if (!superuser) {
    e.record.set('evenement', null);
    e.record.set('courriel', null); // envoi / réception d'e-mails : seulement par le serveur
    e.record.set('sondage', null); // 1.4.25 : sondages créés seulement par creerSondage
    const cid = e.record.getString('conversation_id');
    if (cid) {
      let c = null;
      try { c = $app.findRecordById('Conversation', cid); } catch (_) { c = null; }
      let supprime = null;
      supprime = c ? require(`${__hooks}/lib/messagerieSecurite.js`).lireJson(c, 'supprime', null) : null;
      if (supprime) throw new BadRequestError('Ce groupe a été supprimé : on ne peut plus y écrire.');
    }
  }
  e.next();
}, 'Message');

onRecordUpdateRequest((e) => {
  const superuser = (() => { try { return e.hasSuperuserAuth(); } catch (_) { return false; } })();
  if (!superuser) {
    // Seule exception : « lu » (ajout dans read_by), sinon ces messages resteraient non lus pour toujours.
    let body = {};
    try { body = e.requestInfo().body || {}; } catch (_) { body = {}; }
    const cles = Object.keys(body);
    const lectureSeule = cles.length > 0 && cles.every((k) => k === 'read_by');
    if (!lectureSeule) {
      const sec = require(`${__hooks}/lib/messagerieSecurite.js`);
      if (sec.lireJson(e.record.original(), 'evenement', null)) throw new ForbiddenError('Les événements du groupe ne peuvent pas être modifiés.');
      if (sec.lireJson(e.record.original(), 'courriel', null)) throw new ForbiddenError('Ce message est un e-mail (reçu ou déjà envoyé) : il ne peut pas être modifié.');
      // 1.4.25 : un sondage (question, réponses, votes) ne change que par voterSondage / cloreSondage.
      if (sec.lireJson(e.record.original(), 'sondage', null) || 'sondage' in body) throw new ForbiddenError('Un sondage ne peut pas être modifié.');
    }
  }
  e.next();
}, 'Message');

onRecordDeleteRequest((e) => {
  const superuser = (() => { try { return e.hasSuperuserAuth(); } catch (_) { return false; } })();
  if (!superuser) {
    let ev = null;
    ev = require(`${__hooks}/lib/messagerieSecurite.js`).lireJson(e.record, 'evenement', null);
    if (ev) throw new ForbiddenError('Les événements du groupe ne peuvent pas être supprimés.');
  }
  // 1.4.31 : à la place du message supprimé, « Prénom a supprimé un message » (même date, même position).
  const cid = e.record.getString('conversation_id');
  const quand = e.record.getString('base44_created_date');
  const acteur = e.auth && e.auth.collection().name === 'users' ? e.auth.id : '';
  e.next();
  if (superuser || !cid || !acteur) return;
  try {
    let c = null;
    try { c = $app.findRecordById('Conversation', cid); } catch (_) { c = null; }
    if (c) require(`${__hooks}/lib/journalGroupe.js`).ecrireSuppression($app, c, acteur, quand);
  } catch (_) {
    $app.logger().warn('[messages] suppression non notée');
  }
}, 'Message');

routerAdd('POST', '/api/fn/groupeQuitter', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const j = require(`${__hooks}/lib/journalGroupe.js`);
  return fn.run(e, 'groupeQuitter', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'conversation_id', 'conversation_id requis', 64);
    return fn.tx((txApp) => {
      let c = null;
      try { c = txApp.findRecordById('Conversation', id); } catch (_) { c = null; }
      if (!c) return fn.fail(404, 'Groupe introuvable');
      const avant = fn.plain(c);
      if (avant.type !== 'group') return fn.fail(400, 'Seul un groupe peut être quitté.');
      const membres = avant.participant_ids || [];
      if (membres.indexOf(caller.id) === -1) return fn.fail(404, 'Groupe introuvable');
      const restants = membres.filter((x) => x !== caller.id);
      c.set('participant_ids', restants);
      if (avant.admin_id === caller.id) c.set('admin_id', j.successeur(restants, caller.id));
      txApp.save(c);
      try {
        j.ecrire(txApp, c, j.changements(avant, fn.plain(c), caller.id), (x) => j.nomMembre(txApp, x));
      } catch (_) {
        txApp.logger().warn('[journal] départ non noté');
      }
      return fn.ok({ ok: true });
    });
  });
});

routerAdd('POST', '/api/fn/groupeMasquer', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const j = require(`${__hooks}/lib/journalGroupe.js`);
  return fn.run(e, 'groupeMasquer', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'conversation_id', 'conversation_id requis', 64);
    const c = fn.findById('Conversation', id);
    if (!c) throw new fn.HttpError(404, 'Conversation introuvable');
    const p = fn.plain(c);
    // Membre, ou ancien membre d'un groupe supprimé / quitté qui voit encore la conversation.
    if ((p.participant_ids || []).indexOf(caller.id) === -1 && !p.supprime) throw new fn.HttpError(404, 'Conversation introuvable');
    c.set('masques', j.masquer(p.masques, caller.id, new Date().toISOString()));
    $app.save(c);
    return { ok: true };
  });
});

routerAdd('POST', '/api/fn/groupeSupprimer', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const j = require(`${__hooks}/lib/journalGroupe.js`);
  return fn.run(e, 'groupeSupprimer', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'conversation_id', 'conversation_id requis', 64);
    const c = fn.findById('Conversation', id);
    if (!c) throw new fn.HttpError(404, 'Groupe introuvable');
    const p = fn.plain(c);
    if (p.type !== 'group') throw new fn.HttpError(400, 'Seul un groupe peut être supprimé pour tous.');
    const adminApp = caller.getString('role') === 'admin';
    if (p.admin_id !== caller.id && !adminApp) throw new fn.HttpError(403, 'Réservé à l’administrateur du groupe.');
    if (p.supprime) return { ok: true };
    c.set('supprime', { par: caller.id, at: new Date().toISOString() });
    $app.save(c);
    try {
      j.ecrire($app, c, [{ action: 'suppression', acteur: caller.id }], (x) => j.nomMembre($app, x));
    } catch (_) {
      $app.logger().warn('[journal] suppression non notée');
    }
    // Appel en cours dans ce groupe : terminé.
    try {
      const ap = require(`${__hooks}/lib/appels.js`);
      for (const a of $app.findRecordsByFilter('Appel', "conversation_id = {:c} && (statut = 'sonne' || statut = 'en_cours')", '', 5, 0, { c: id })) ap.clore(a, 'termine', false);
    } catch (_) { /* aucun appel */ }
    try {
      const autres = (p.participant_ids || []).filter((x) => x !== caller.id);
      require(`${__hooks}/lib/push.js`).sendToUsers(autres, {
        title: 'Groupe supprimé',
        body: `${j.nomMembre($app, caller.id)} a supprimé le groupe « ${String(p.name || '')} ».`,
        target_type: 'message', target_id: id, route: `/messages?c=${encodeURIComponent(id)}`,
      }, 'groupeSupprimer');
    } catch (_) {
      $app.logger().warn('[journal] notification de suppression impossible');
    }
    return { ok: true };
  });
});
