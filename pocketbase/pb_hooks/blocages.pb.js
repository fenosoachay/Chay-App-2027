// 1.4.22 (lot 5) — Bloquer / signaler un membre depuis la messagerie (règles : lib/messagerieSecurite.js).
//  - users.bloques (champ caché) : personnes que j'ai bloquées. Conversation directe bloquée dans un sens ou
//    dans l'autre : plus de message, d'appel ni de transfert (createMessage, appelDemarrer, transfererMessages) ;
//    plus de notification venant d'une personne bloquée (notifications.js).
//  - signalerMembre : enregistré dans les signalements (Administration › Signalements), responsables prévenus.

routerAdd('POST', '/api/fn/mesBlocages', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const sec = require(`${__hooks}/lib/messagerieSecurite.js`);
  return fn.run(e, 'mesBlocages', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    return { ids: sec.liste(sec.lireJson(caller, 'bloques', [])) };
  });
});

routerAdd('POST', '/api/fn/bloquerMembre', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const sec = require(`${__hooks}/lib/messagerieSecurite.js`);
  return fn.run(e, 'bloquerMembre', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'user_id', 'user_id requis', 64);
    if (id === caller.id) throw new fn.HttpError(400, 'On ne peut pas se bloquer soi-même.');
    const systeme = require(`${__hooks}/lib/signalements.js`).idsSysteme($app);
    if (systeme.indexOf(id) !== -1) throw new fn.HttpError(400, 'Le compte Chay ne peut pas être bloqué.');
    const u = $app.findRecordById('users', caller.id);
    const l = sec.bloquer(sec.lireJson(u, 'bloques', []), id, body.bloquer !== false);
    u.set('bloques', l);
    $app.save(u);
    return { ok: true, ids: l };
  });
});

routerAdd('POST', '/api/fn/signalerMembre', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const sig = require(`${__hooks}/lib/signalements.js`);
  return fn.run(e, 'signalerMembre', 'Signalement non envoyé', () => {
    const caller = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'user_id', 'user_id requis', 64);
    const motif = typeof body.motif === 'string' ? body.motif.trim().slice(0, sig.MAX_MESSAGE) : '';
    if (!motif) throw new fn.HttpError(400, 'Expliquez en quelques mots ce qui ne va pas.');
    const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString().replace('T', ' ');
    const recents = $app.findRecordsByFilter('SignalementTechnique', 'user_id = {:u} && created >= {:d}', '', sig.MAX_PAR_JOUR + 1, 0, { u: caller.id, d: depuis });
    if (recents.length >= sig.MAX_PAR_JOUR) throw new fn.HttpError(429, 'Trop de signalements aujourd’hui. Réessayez demain.');
    let cible = null;
    try { cible = $app.findRecordById('users', id); } catch (_) { cible = null; }
    if (!cible) throw new fn.HttpError(404, 'Membre introuvable');
    const nom = (u) => [u.getString('first_name'), u.getString('last_name')].filter(Boolean).join(' ') || u.getString('name') || 'Membre';
    const username = nom(caller);
    const message = `[Signalement d'un membre] ${nom(cible)} (${cible.id}) — ${motif}`;
    const rec = fn.newRecord($app, 'SignalementTechnique', {
      user_id: caller.id, username, message, capture_url: '', plateforme: 'Messagerie', statut: 'ouvert', lu: false,
    });
    $app.save(rec);
    try {
      const ids = sig.responsables($app).map((r) => r.id);
      if (ids.length) {
        require(`${__hooks}/lib/push.js`).sendToUsers(ids, {
          title: '🚩 Membre signalé',
          body: `${username} a signalé ${nom(cible)} : ${motif.slice(0, 100)}`,
          target_type: 'signalement', target_id: rec.id, route: '/admin/signalements',
        }, 'signalerMembre');
      }
    } catch (_) {
      $app.logger().warn('[signalerMembre] responsables non prévenus');
    }
    return { ok: true };
  });
});
