/// <reference path="../pb_data/types.d.ts" />
// 1.4.19 — Appels audio / vidéo dans Messages (1 à 1 et groupes), via LiveKit (rtc.chay.fr).
// Collection Appel : lecture par les participants de la conversation ; écriture réservée à ces routes.
//   appelDemarrer  { conversation_id, type }  -> crée l'appel (ou rejoint celui en cours), prévient les autres
//   appelRejoindre { appel_id }               -> répondre / rejoindre
//   appelQuitter   { appel_id }               -> raccrocher ; l'appel se termine quand plus personne n'y est
//   appelRefuser   { appel_id }               -> refuser (1 à 1 : l'appel s'arrête ; groupe : rien ne change)
// Réponse de démarrer / rejoindre : { appel, url, token } (jeton LiveKit valable 6 h, jamais enregistré).

routerAdd('POST', '/api/fn/appelDemarrer', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelDemarrer', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const convId = fn.requireString(body, 'conversation_id', 'conversation_id requis', 64);
    const type = ap.TYPES.indexOf(body.type) !== -1 ? body.type : 'audio';
    const conv = fn.findById('Conversation', convId);
    if (!conv) throw new fn.HttpError(404, 'Conversation introuvable');
    const c = fn.plain(conv);
    const ids = Array.isArray(c.participant_ids) ? c.participant_ids : [];
    if (ids.indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (ids.length < 2) throw new fn.HttpError(400, 'Pas d\'appel avec soi-même');
    const systeme = require(`${__hooks}/lib/signalements.js`).idsSysteme($app);
    if (ids.some((id) => systeme.indexOf(id) !== -1)) throw new fn.HttpError(403, 'On ne peut pas appeler Chay.');

    // Un appel est déjà en cours dans cette conversation : on le rejoint.
    let appel = fn.findOne($app, 'Appel', "conversation_id = {:c} && (statut = 'sonne' || statut = 'en_cours')", '-created', { c: convId });
    const nouveau = !appel;
    if (nouveau) {
      appel = fn.newRecord($app, 'Appel', {
        conversation_id: convId, initiateur_id: caller.id, type, statut: 'sonne',
        participant_ids: ids, presents: [caller.id], groupe: c.type === 'group',
      });
      $app.save(appel);
    } else {
      const presents = fn.plain(appel).presents || [];
      if (presents.indexOf(caller.id) === -1) appel.set('presents', presents.concat([caller.id]));
      $app.save(appel);
    }
    const acces = ap.acces(caller, appel.id);
    if (!acces) throw new fn.HttpError(503, 'Les appels ne sont pas encore activés sur le serveur.');

    if (nouveau) {
      try {
        const nom = ap.nomDe(caller);
        const genre = type === 'video' ? 'Appel vidéo' : 'Appel vocal';
        require(`${__hooks}/lib/push.js`).sendToUsers(ids.filter((id) => id !== caller.id), {
          title: c.type === 'group' ? `${nom} appelle ${String(c.name || 'le groupe')}` : `${nom} vous appelle`,
          body: `${genre} · touchez pour répondre`,
          target_type: 'message', target_id: convId, canal: 'appel',
          route: `/messages?c=${encodeURIComponent(convId)}&appel=${appel.id}`,
        }, 'appelDemarrer');
      } catch (_) {
        $app.logger().warn('[appels] notification d\'appel impossible');
      }
    }
    return { appel: fn.plain(appel), url: acces.url, token: acces.token };
  });
});

routerAdd('POST', '/api/fn/appelRejoindre', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelRejoindre', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'appel_id', 'appel_id requis', 64);
    const appel = fn.findById('Appel', id);
    if (!appel) throw new fn.HttpError(404, 'Appel introuvable');
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (ap.ACTIFS.indexOf(p.statut) === -1) throw new fn.HttpError(410, 'Cet appel est terminé.');
    const presents = p.presents || [];
    if (presents.indexOf(caller.id) === -1) appel.set('presents', presents.concat([caller.id]));
    if (p.statut === 'sonne' && caller.id !== p.initiateur_id) {
      appel.set('statut', 'en_cours');
      appel.set('debut', new Date().toISOString());
    }
    $app.save(appel);
    const acces = ap.acces(caller, appel.id);
    if (!acces) throw new fn.HttpError(503, 'Les appels ne sont pas encore activés sur le serveur.');
    return { appel: fn.plain(appel), url: acces.url, token: acces.token };
  });
});

routerAdd('POST', '/api/fn/appelQuitter', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelQuitter', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'appel_id', 'appel_id requis', 64);
    const appel = fn.findById('Appel', id);
    if (!appel) return { ok: true };
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (ap.ACTIFS.indexOf(p.statut) === -1) return { ok: true };
    const restants = (p.presents || []).filter((x) => x !== caller.id);
    // 1 à 1 : dès que l'un raccroche, l'appel se termine. Groupe : quand il reste moins de 2 personnes
    // (ou personne, si ça sonnait encore et que l'appelant raccroche).
    const fini = !p.groupe || restants.length === 0 || (p.statut === 'en_cours' && restants.length < 2);
    if (fini) ap.clore(appel, 'termine');
    else { appel.set('presents', restants); $app.save(appel); }
    return { ok: true };
  });
});

routerAdd('POST', '/api/fn/appelRefuser', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelRefuser', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'appel_id', 'appel_id requis', 64);
    const appel = fn.findById('Appel', id);
    if (!appel) return { ok: true };
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (!p.groupe && p.statut === 'sonne' && caller.id !== p.initiateur_id) ap.clore(appel, 'refuse');
    return { ok: true };
  });
});

// Toutes les minutes : appel sans réponse (50 s) -> manqué ; appel oublié (4 h) -> terminé.
cronAdd('appels_delais', '* * * * *', () => {
  const ap = require(`${__hooks}/lib/appels.js`);
  const maintenant = Date.now();
  let rows = [];
  try {
    rows = $app.findRecordsByFilter('Appel', "statut = 'sonne' || statut = 'en_cours'", '', 200, 0);
  } catch (_) { return; }
  for (const a of rows) {
    try {
      const p = JSON.parse(JSON.stringify(a));
      const cree = new Date(String(p.created).replace(' ', 'T')).getTime();
      if (p.statut === 'sonne' && ap.sonneTropLongtemps(cree, maintenant)) {
        // Groupe déjà rejoint par quelqu'un d'autre que l'appelant : il continue.
        if (p.groupe && (p.presents || []).length > 1) { a.set('statut', 'en_cours'); a.set('debut', new Date().toISOString()); $app.save(a); }
        else ap.clore(a, 'manque');
      } else if (maintenant - cree > ap.DUREE_MAX_MS) {
        ap.clore(a, 'termine');
      }
    } catch (_) {
      $app.logger().warn('[appels] délai non appliqué');
    }
  }
});
