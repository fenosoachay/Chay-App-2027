/// <reference path="../pb_data/types.d.ts" />
// 1.4.18 — Appels audio / vidéo dans Messages (1 à 1 et groupes), via LiveKit (rtc.chay.fr), façon Messenger.
// Collection Appel : lecture par les participants de la conversation ; écriture réservée à ces routes.
//   appelDemarrer  { conversation_id, type }  -> crée l'appel, ou rejoint celui déjà en cours dans la conversation
//                                               (deux personnes qui s'appellent en même temps : un seul appel)
//   appelRejoindre { appel_id }               -> répondre / rejoindre
//   appelQuitter   { appel_id }               -> raccrocher ; l'appel se termine quand plus personne n'y est
//   appelRefuser   { appel_id, motif }        -> refuser (« occupe » : déjà dans un autre appel)
// Réponse de démarrer / rejoindre : { appel, url, token, occupe } (jeton LiveKit valable 6 h, jamais enregistré ;
// occupe : la personne appelée est déjà dans un autre appel, elle voit un « appel en attente »).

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
    // 1.4.22 (lot 3 et 5) : pas d'appel dans un groupe supprimé ni avec une personne bloquée.
    if (c.supprime) throw new fn.HttpError(403, 'Ce groupe a été supprimé.');
    if (c.type !== 'group' && ids.length === 2) {
      const sec = require(`${__hooks}/lib/messagerieSecurite.js`);
      const autreId = ids.find((id) => id !== caller.id);
      const autre = autreId ? fn.findById('users', autreId) : null;
      const raison = autre ? sec.raisonBlocage(sec.lireJson(caller, 'bloques', []), sec.lireJson(autre, 'bloques', []), caller.id, autreId) : '';
      if (raison) throw new fn.HttpError(403, raison);
    }

    const actifs = () => $app.findRecordsByFilter('Appel', "conversation_id = {:c} && (statut = 'sonne' || statut = 'en_cours')", 'created', 5, 0, { c: convId });
    const rejoindre = (a) => {
      const presents = fn.plain(a).presents || [];
      if (presents.indexOf(caller.id) === -1) a.set('presents', presents.concat([caller.id]));
      // L'autre appelait déjà : en le rejoignant, on décroche (deux appels croisés = un seul appel).
      if (fn.plain(a).statut === 'sonne' && fn.plain(a).initiateur_id !== caller.id) {
        a.set('statut', 'en_cours');
        a.set('debut', new Date().toISOString());
      }
      $app.save(a);
      return a;
    };

    let appel = actifs()[0] || null;
    let nouveau = false;
    if (appel) {
      rejoindre(appel);
    } else {
      appel = fn.newRecord($app, 'Appel', {
        conversation_id: convId, initiateur_id: caller.id, type, statut: 'sonne',
        participant_ids: ids, presents: [caller.id], groupe: c.type === 'group',
      });
      $app.save(appel);
      nouveau = true;
      // Deux appels créés au même instant : on garde le plus ancien, on y rejoint l'autre.
      const tous = actifs();
      if (tous.length > 1 && tous[0].id !== appel.id) {
        $app.delete(appel);
        appel = rejoindre(tous[0]);
        nouveau = false;
      }
    }
    const acces = ap.acces(caller, appel.id);
    if (!acces) throw new fn.HttpError(503, 'Les appels ne sont pas encore activés sur le serveur.');
    const p = fn.plain(appel);
    const autres = ids.filter((id) => id !== caller.id);
    const occupe = !p.groupe && p.statut === 'sonne' && autres.length === 1 && ap.occupe(autres[0], appel.id);

    if (nouveau) {
      try {
        const nom = ap.nomDe(caller);
        const genre = type === 'video' ? 'Appel vidéo' : 'Appel vocal';
        require(`${__hooks}/lib/push.js`).sendToUsers(autres, {
          title: c.type === 'group' ? `${nom} appelle ${String(c.name || 'le groupe')}` : `${nom} vous appelle`,
          body: `${genre} · touchez pour répondre`,
          target_type: 'message', target_id: convId, canal: 'appel', appel_id: appel.id,
          route: `/messages?c=${encodeURIComponent(convId)}&appel=${appel.id}`,
          nom: c.type === 'group' ? `${nom} · ${String(c.name || 'Groupe')}` : nom, video: type === 'video',
        }, 'appelDemarrer');
      } catch (_) {
        $app.logger().warn('[appels] notification d\'appel impossible');
      }
    }
    return { appel: p, url: acces.url, token: acces.token, occupe };
  });
});

routerAdd('POST', '/api/fn/appelRejoindre', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelRejoindre', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'appel_id', 'appel_id requis', 64);
    const appel = fn.findById('Appel', id);
    if (!appel) throw new fn.HttpError(404, 'Appel introuvable');
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (ap.ACTIFS.indexOf(p.statut) === -1) throw new fn.HttpError(410, 'Cet appel est terminé.');
    const presents = p.presents || [];
    if (presents.indexOf(caller.id) === -1) appel.set('presents', presents.concat([caller.id]));
    // 1.4.25 (lot A) : l'app 1.4.25+ ne décroche qu'une fois VRAIMENT connectée (appelConnecte ou webhook LiveKit) ;
    // les versions plus anciennes décrochent ici, comme avant.
    const differe = body.connexion_differee === true;
    if (!differe && p.statut === 'sonne' && caller.id !== p.initiateur_id) {
      appel.set('statut', 'en_cours');
      appel.set('debut', new Date().toISOString());
    }
    $app.save(appel);
    // 1 à 1 : décroché -> la sonnerie s'arrête sur les autres téléphones de la personne.
    if (!p.groupe) ap.finSonnerie([caller.id], appel.id);
    const acces = ap.acces(caller, appel.id);
    if (!acces) throw new fn.HttpError(503, 'Les appels ne sont pas encore activés sur le serveur.');
    return { appel: fn.plain(appel), url: acces.url, token: acces.token, occupe: false };
  });
});

// 1.4.25 (lot A) : l'app est réellement connectée à la salle LiveKit -> l'appel est décroché (durée exacte).
routerAdd('POST', '/api/fn/appelConnecte', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelConnecte', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'appel_id', 'appel_id requis', 64);
    const appel = fn.findById('Appel', id);
    if (!appel) throw new fn.HttpError(404, 'Appel introuvable');
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (ap.ACTIFS.indexOf(p.statut) === -1) throw new fn.HttpError(410, 'Cet appel est terminé.');
    ap.connecte(appel, caller.id);
    return { appel: fn.plain(appel) };
  });
});

// 1.4.25 (lot A) : webhook de LiveKit (participant entré / parti, salle fermée). Signé avec le secret de l'API ;
// réglé dans /etc/chay/livekit.yaml (scripts/configurer-webhook-livekit.sh). Aucune donnée renvoyée.
routerAdd('POST', '/api/chay/livekit', (e) => {
  const lkw = require(`${__hooks}/lib/livekitWebhook.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  const cle = String($os.getenv('LIVEKIT_API_KEY') || '');
  const secret = String($os.getenv('LIVEKIT_API_SECRET') || '');
  if (!cle || !secret) return e.json(503, { ok: false });
  let brut = '';
  try {
    // corps brut, octet pour octet (l'empreinte signée par LiveKit porte dessus)
    brut = typeof readerToString === 'function' ? readerToString(e.request.body, 200000) : toString(e.request.body, 200000);
  } catch (_) { brut = ''; }
  if (!brut || typeof brut !== 'string' || brut.indexOf('[object') === 0 || brut.length > 100000) return e.json(400, { ok: false });
  let claims = null;
  try { claims = $security.parseJWT(lkw.jeton(e.request.header.get('Authorization')), secret); } catch (_) { claims = null; }
  if (!lkw.signatureValide(claims, cle, lkw.hexVersBase64($security.sha256(brut)))) return e.json(401, { ok: false });
  let evt = null;
  try { evt = JSON.parse(brut); } catch (_) { return e.json(400, { ok: false }); }
  const d = lkw.decision(evt);
  if (d) {
    try { ap.evenementLivekit(d, Date.now()); } catch (_) { $app.logger().warn('[appels] événement LiveKit non appliqué'); }
  }
  return e.json(200, { ok: true });
});

routerAdd('POST', '/api/fn/appelQuitter', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelQuitter', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'appel_id', 'appel_id requis', 64);
    const appel = fn.findById('Appel', id);
    if (!appel) return { ok: true };
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (ap.ACTIFS.indexOf(p.statut) === -1) return { ok: true };
    // 1 à 1 : dès que l'un raccroche, l'appel se termine. Groupe : quand il reste moins de 2 personnes
    // (ou personne, si ça sonnait encore et que l'appelant raccroche). 1.4.25 : fin de sonnerie -> « manqué ».
    ap.quitter(appel, caller.id, body.raison === 'sans_reponse' ? 'sans_reponse' : '');
    return { ok: true };
  });
});

routerAdd('POST', '/api/fn/appelRefuser', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelRefuser', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'appel_id', 'appel_id requis', 64);
    const appel = fn.findById('Appel', id);
    if (!appel) return { ok: true };
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (!p.groupe && p.statut === 'sonne' && caller.id !== p.initiateur_id) {
      ap.clore(appel, body.motif === 'occupe' ? 'occupe' : 'refuse', false);
    }
    return { ok: true };
  });
});

// 1.4.22 (lot 2) — Inviter des membres du groupe pendant un appel : leur téléphone sonne (dans l'app et app fermée).
// 1.4.22 — iPhone : « Refuser » dans l'écran d'appel d'Apple, app fermée (pas de session) : le push VoIP porte un
// jeton signé par le serveur, valable pour CET appel et CE membre seulement (lib/pushPlateformes.js, push.js).
routerAdd('POST', '/api/fn/appelRefuserIos', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelRefuserIos', 'Erreur interne', () => {
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'appel_id', 'appel_id requis', 32);
    const uid = fn.requireString(body, 'uid', 'uid requis', 32);
    const jeton = fn.requireString(body, 'jeton', 'jeton requis', 128);
    const secret = String($os.getenv('PUSH_SIDECAR_SECRET') || '');
    if (!secret) throw new fn.HttpError(503, 'Indisponible');
    const attendu = $security.hs256(require(`${__hooks}/lib/pushPlateformes.js`).texteRefus(id, uid), secret);
    if (!$security.equal(attendu, jeton)) throw new fn.HttpError(403, 'Forbidden');
    const appel = fn.findById('Appel', id);
    if (!appel) return { ok: true };
    const p = fn.plain(appel);
    if ((p.participant_ids || []).indexOf(uid) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (!p.groupe && p.statut === 'sonne' && uid !== p.initiateur_id) ap.clore(appel, 'refuse', false);
    return { ok: true };
  });
});

routerAdd('POST', '/api/fn/appelInviter', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelInviter', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'appel_id', 'appel_id requis', 64);
    const ids = Array.isArray(body.user_ids) ? body.user_ids.slice(0, 20) : [];
    const appel = fn.findById('Appel', id);
    if (!appel) throw new fn.HttpError(404, 'Appel introuvable');
    const p = fn.plain(appel);
    if (!p.groupe) throw new fn.HttpError(400, 'On ne peut inviter que dans un appel de groupe.');
    if ((p.presents || []).indexOf(caller.id) === -1) throw new fn.HttpError(403, 'Forbidden');
    if (ap.ACTIFS.indexOf(p.statut) === -1) throw new fn.HttpError(410, 'Cet appel est terminé.');
    const r = ap.inviter(p, caller.id, ids, Date.now());
    if (!r.nouveaux.length) return { ok: true, invites: 0 };
    appel.set('invites', r.invites);
    $app.save(appel);
    try {
      const nom = ap.nomDe(caller);
      require(`${__hooks}/lib/push.js`).sendToUsers(r.nouveaux, {
        title: `${nom} vous invite à un appel`,
        body: `${p.type === 'video' ? 'Appel vidéo' : 'Appel vocal'} de groupe · touchez pour rejoindre`,
        target_type: 'message', target_id: p.conversation_id, canal: 'appel', appel_id: appel.id,
        route: `/messages?c=${encodeURIComponent(p.conversation_id)}&appel=${appel.id}`,
        nom: `${nom} · appel de groupe`, video: p.type === 'video',
      }, 'appelInviter');
    } catch (_) {
      $app.logger().warn('[appels] invitation impossible');
    }
    return { ok: true, invites: r.nouveaux.length };
  });
});

// 1.4.22 (lot 2) — « Supprimer de mon historique » (les autres participants gardent l'appel dans le leur).
routerAdd('POST', '/api/fn/appelMasquer', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/appels.js`);
  return fn.run(e, 'appelMasquer', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const ids = (Array.isArray(body.appel_ids) ? body.appel_ids : [body.appel_id]).filter((x) => typeof x === 'string' && x.length <= 64).slice(0, 100);
    if (!ids.length) throw new fn.HttpError(400, 'appel_ids requis');
    let n = 0;
    for (const id of ids) {
      const appel = fn.findById('Appel', id);
      if (!appel) continue;
      const p = fn.plain(appel);
      if ((p.participant_ids || []).indexOf(caller.id) === -1) continue;
      if (ap.ACTIFS.indexOf(p.statut) !== -1) continue; // jamais un appel en cours
      appel.set('masque_pour', ap.masquer(p, caller.id));
      $app.save(appel);
      n += 1;
    }
    return { ok: true, masques: n };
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
        // 1.4.25 : 1 à 1 où l'autre a déjà rejoint (sa confirmation de connexion s'est perdue) : idem.
        if ((p.presents || []).some((id) => id !== p.initiateur_id)) { a.set('statut', 'en_cours'); a.set('debut', new Date().toISOString()); $app.save(a); }
        else ap.clore(a, 'manque', false);
      } else if (maintenant - cree > ap.DUREE_MAX_MS) {
        ap.clore(a, 'termine', false);
      }
      // 1.4.25 (lot A) : membres partis de la salle LiveKit depuis 20 s (app fermée, plus de réseau).
      ap.appliquerDeparts(a, maintenant);
    } catch (_) {
      $app.logger().warn('[appels] délai non appliqué');
    }
  }
});
