/// <reference path="../pb_data/types.d.ts" />
// 1.4.32 — Messages lus / non lus, calculés par le serveur (règles et raisons dans lib/messagesLus.js).
// ATTENTION : les gestionnaires ne voient pas les fonctions déclarées dans ce fichier : tout passe par require().
//  - compterNonLus { }                    -> { count } : non lus visibles dans MA liste de conversations
//  - marquerLus    { conversation_id }    -> { marques } : tous mes messages reçus de la conversation passent à « lu »,
//                                            y compris les anciens que l'application n'a pas chargés

routerAdd('POST', '/api/fn/compterNonLus', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const lus = require(`${__hooks}/lib/messagesLus.js`);
  return fn.run(e, 'compterNonLus', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const uid = caller.id;
    const candidats = $app.findRecordsByFilter('Message',
      'participant_ids ~ {:u} && sender_id != {:u} && (read_by = null || read_by !~ {:u})', '-created', 3000, 0, { u: uid })
      .map((r) => fn.plain(r));
    const convs = {};
    for (const m of candidats) {
      const id = m.conversation_id;
      if (!id || id in convs) continue;
      const c = fn.findById('Conversation', id);
      convs[id] = c ? fn.plain(c) : null;
    }
    return { count: lus.compter(candidats, convs, uid) };
  });
});

routerAdd('POST', '/api/fn/marquerLus', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const lus = require(`${__hooks}/lib/messagesLus.js`);
  return fn.run(e, 'marquerLus', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const uid = caller.id;
    const body = fn.readBody(e);
    const convId = fn.requireString(body, 'conversation_id', 'conversation_id requis', 64);
    let marques = 0;
    // Une transaction : les écritures passent l'une après l'autre ; chaque message est relu juste avant d'ajouter
    // mon id, donc le lecteur ajouté entre-temps par quelqu'un d'autre n'est jamais effacé.
    $app.runInTransaction((tx) => {
      const ids = tx.findRecordsByFilter('Message',
        'conversation_id = {:c} && participant_ids ~ {:u} && sender_id != {:u} && (read_by = null || read_by !~ {:u})',
        '', 5000, 0, { c: convId, u: uid }).map((r) => r.id);
      for (const id of ids) {
        const m = tx.findRecordById('Message', id);
        const p = fn.plain(m);
        if (!lus.nonLu(p, uid)) continue;
        m.set('read_by', lus.ajouterLecteur(p.read_by, uid));
        // Sans revalider le reste du message : un ancien message (données importées) ne bloque pas les autres.
        try { tx.saveNoValidate(m); marques += 1; } catch (_) { $app.logger().warn('[marquerLus] message non marqué'); }
      }
    });
    return { marques };
  });
});
