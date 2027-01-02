/// <reference path="../pb_data/types.d.ts" />
// 1.4.38 — Jeux en ligne : défis (2 à 10 joueurs), Bible Trivia en solo, défi du jour, classement « En ligne ».
// Règles : lib/defis.js ; base : lib/defisServeur.js. Toutes les routes exigent un compte connecté.
// (Constantes DANS les gestionnaires : PocketBase n'y voit pas les variables du haut du fichier.)

// Créer : { mode: "multi" | "solo", etapes?: [{ type, n }] (solo : une seule étape), max?: 2..10, invites?: [userId] }
routerAdd('POST', '/api/fn/defiCreer', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const d = require(`${__hooks}/lib/defis.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiCreer', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    const mode = body.mode === 'solo' ? 'solo' : 'multi';
    // 1.4.38 : solo = Bible Trivia (10 questions) ou une seule partie d'un des jeux.
    const unSeul = d.nettoyerEtapes(body.etapes);
    const spec = mode === 'solo' ? (unSeul && unSeul.length === 1 ? unSeul : [{ type: 'trivia', n: 10 }]) : (unSeul || d.etapesAleatoires(s.aleatoire));
    const max = mode === 'solo' ? 1 : Math.max(2, Math.min(d.MAX_JOUEURS, Math.round(Number(body.max) || d.MAX_JOUEURS)));
    const invites = Array.isArray(body.invites)
      ? [...new Set(body.invites.filter((x) => typeof x === 'string' && /^[a-z0-9]{5,32}$/i.test(x) && x !== user.id))].slice(0, d.MAX_JOUEURS - 1) : [];
    const res = fn.tx((app) => {
      const etapes = s.construireEtapes(app, spec);
      if (!etapes.length || !etapes[0].questions.length) return fn.fail(409, 'Pas encore de questions : ajoutez des questions au Quiz (admin).');
      const defi = fn.newRecord(app, 'Defi', { code: s.codeLibre(app), createur: user.id, mode, statut: mode === 'solo' ? 'en_cours' : 'attente',
        max_joueurs: max, etapes, invites: mode === 'solo' ? [] : invites, jour: '', lance_le: mode === 'solo' ? s.maintenant() : 0 });
      app.save(defi);
      const j = s.nouveauJoueur(app, defi, user);
      j.set('pret', true);
      app.save(j);
      return fn.ok({ id: defi.id, code: defi.getString('code') });
    });
    // Invitations : notification dans la cloche et sur le téléphone (« X vous défie »).
    if (invites.length) {
      try {
        const notif = require(`${__hooks}/lib/notifications.js`);
        const push = require(`${__hooks}/lib/push.js`);
        const nom = s.nomDe(user);
        const titre = `${nom} vous défie`;
        const message = `Défi en ligne : rejoignez la partie (code ${res.code}).`;
        const route = `/jeux-en-ligne?defi=${res.id}`;
        const lignes = [];
        const pushIds = [];
        for (const uid of invites) {
          const u = notif.activeUser(uid);
          if (!u) continue;
          lignes.push({ user_id: uid, notification_id: `defi_${res.id}`, type: 'defi', content_id: res.id, actor_id: user.id, actor_name: nom, count: 1, title: titre, message, is_read: false });
          if (notif.pushAllowed(u)) pushIds.push(uid);
        }
        notif.createNotifications(lignes, 'defiInvitation');
        if (pushIds.length) push.sendToUsers(pushIds, { title: titre, body: message, target_type: 'defi', target_id: res.id, route }, 'defiInvitation');
      } catch (err) {
        $app.logger().error('[defis] invitations', 'erreur', String(err));
      }
    }
    return res;
  });
});

// Rejoindre : { code } ou { id }
routerAdd('POST', '/api/fn/defiRejoindre', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiRejoindre', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) : '';
    const id = typeof body.id === 'string' && /^[a-z0-9]{5,32}$/i.test(body.id) ? body.id : '';
    return fn.tx((app) => {
      let defi = null;
      if (id) { try { defi = app.findRecordById('Defi', id); } catch (_) { defi = null; } }
      else if (code) defi = fn.findOne(app, 'Defi', "code = {:c} && statut != 'fini' && statut != 'annule'", '-created', { c: code });
      if (!defi) return fn.fail(404, 'Défi introuvable. Vérifiez le code.');
      const joueurs = s.joueursDe(app, defi.id);
      const deja = joueurs.find((j) => j.getString('user') === user.id);
      if (deja) {
        if (deja.getBool('quitte') && defi.getString('statut') === 'attente') { deja.set('quitte', false); app.save(deja); }
        return fn.ok({ id: defi.id });
      }
      const statut = defi.getString('statut');
      if (defi.getString('mode') === 'jour') {
        if (statut !== 'en_cours') return fn.fail(409, 'Le défi du jour est terminé.');
      } else if (statut !== 'attente') return fn.fail(409, statut === 'en_cours' ? 'Le défi a déjà commencé.' : 'Ce défi est terminé.');
      if (joueurs.filter((j) => !j.getBool('quitte')).length >= defi.getInt('max_joueurs')) return fn.fail(409, 'Le défi est complet.');
      const j = s.nouveauJoueur(app, defi, user);
      if (defi.getString('mode') === 'jour') j.set('pret', true);
      app.save(j);
      return fn.ok({ id: defi.id });
    });
  });
});

// Prêt / pas prêt : { id, pret }. Tous prêts (au moins 2) : le défi démarre.
routerAdd('POST', '/api/fn/defiPret', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiPret', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    return fn.tx((app) => {
      let defi = null;
      try { defi = app.findRecordById('Defi', String(body.id || '')); } catch (_) { defi = null; }
      if (!defi || defi.getString('statut') !== 'attente') return fn.fail(409, 'Défi déjà lancé ou terminé.');
      const joueurs = s.joueursDe(app, defi.id);
      const moi = joueurs.find((j) => j.getString('user') === user.id && !j.getBool('quitte'));
      if (!moi) return fn.fail(403, 'Vous ne participez pas à ce défi.');
      moi.set('pret', body.pret !== false);
      app.save(moi);
      const presents = joueurs.filter((j) => !j.getBool('quitte'));
      if (presents.length >= 2 && presents.every((j) => (j.id === moi.id ? body.pret !== false : j.getBool('pret')))) {
        defi.set('statut', 'en_cours'); defi.set('lance_le', s.maintenant()); app.save(defi);
      }
      return fn.ok({ ok: true });
    });
  });
});

// Lancer maintenant (créateur) : les joueurs pas prêts sont retirés ; il faut au moins 2 joueurs prêts.
routerAdd('POST', '/api/fn/defiLancer', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiLancer', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    return fn.tx((app) => {
      let defi = null;
      try { defi = app.findRecordById('Defi', String(body.id || '')); } catch (_) { defi = null; }
      if (!defi || defi.getString('statut') !== 'attente') return fn.fail(409, 'Défi déjà lancé ou terminé.');
      if (defi.getString('createur') !== user.id) return fn.fail(403, 'Seul le créateur peut lancer le défi.');
      const joueurs = s.joueursDe(app, defi.id).filter((j) => !j.getBool('quitte'));
      const prets = joueurs.filter((j) => j.getBool('pret'));
      if (prets.length < 2) return fn.fail(409, 'Il faut au moins 2 joueurs prêts.');
      for (const j of joueurs) if (!j.getBool('pret')) { j.set('quitte', true); app.save(j); }
      defi.set('statut', 'en_cours'); defi.set('lance_le', s.maintenant()); app.save(defi);
      return fn.ok({ ok: true });
    });
  });
});

// État (lu toutes les secondes pendant la partie) : { id }
routerAdd('POST', '/api/fn/defiEtat', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiEtat', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    return fn.tx((app) => {
      let defi = null;
      try { defi = app.findRecordById('Defi', String(body.id || '')); } catch (_) { defi = null; }
      if (!defi) return fn.fail(404, 'Défi introuvable.');
      let joueurs = s.joueursDe(app, defi.id);
      const moi = joueurs.find((j) => j.getString('user') === user.id);
      const invite = (fn.plain(defi).invites || []).indexOf(user.id) !== -1;
      if (!moi && !invite && defi.getString('mode') !== 'jour') return fn.fail(403, 'Vous ne participez pas à ce défi.');
      if (moi && defi.getString('statut') === 'en_cours' && !moi.getBool('quitte')) {
        s.avancer(app, defi, moi, joueurs);
        try { defi = app.findRecordById('Defi', defi.id); } catch (_) { /* inchangé */ }
        joueurs = s.joueursDe(app, defi.id);
      }
      return fn.ok(s.etat(app, defi, joueurs, user.id));
    });
  });
});

// Répondre : { id, choix: "A" | "B" | "C" | "D" | "" }  (question en cours du joueur, chronométrée par le serveur)
routerAdd('POST', '/api/fn/defiRepondre', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const d = require(`${__hooks}/lib/defis.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiRepondre', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    const choix = typeof body.choix === 'string' ? body.choix.toUpperCase() : '';
    if (choix && d.LETTRES.indexOf(choix) === -1) throw new fn.HttpError(400, 'Réponse invalide');
    return fn.tx((app) => {
      let defi = null;
      try { defi = app.findRecordById('Defi', String(body.id || '')); } catch (_) { defi = null; }
      if (!defi || defi.getString('statut') !== 'en_cours') return fn.fail(409, 'Défi non commencé ou terminé.');
      const joueurs = s.joueursDe(app, defi.id);
      const moi = joueurs.find((j) => j.getString('user') === user.id && !j.getBool('quitte'));
      if (!moi) return fn.fail(403, 'Vous ne participez pas à ce défi.');
      const etapes = fn.plain(defi).etapes || [];
      const p = d.position(etapes, fn.plain(moi));
      // La question visée doit être celle en cours (pas de double réponse).
      if (p.fini || p.etapeFinie || !moi.getInt('q_debut') || Number(body.etape) !== p.etape || Number(body.index) !== p.question) {
        return fn.fail(409, 'Question déjà passée.');
      }
      const t = s.maintenant();
      const ms = t - moi.getInt('q_debut');
      const e0 = etapes[p.etape];
      if (d.estJeu(e0.type)) {
        // Jeu : score de la partie (0..1 000), vérifié (durée plausible, délai) par le serveur.
        const points = d.pointsJeu(e0.type, body.score, ms);
        s.enregistrerReponse(moi, p, 'jeu', points > 0, ms, points, t);
        app.save(moi);
        return fn.ok({ juste: points > 0, points, total: moi.getInt('points'), ms, jeu: true });
      }
      const rep = s.reponseDe(app, e0, e0.questions[p.question]);
      const juste = choix !== '' && choix === rep.lettre && ms <= d.DUREE_QUESTION_MS + d.GRACE_MS;
      const points = d.pointsReponse(juste, ms);
      s.enregistrerReponse(moi, p, choix, juste, ms, points, t);
      app.save(moi);
      return fn.ok({ juste, bonne: rep.lettre, explication: rep.explication, points, total: moi.getInt('points'), ms });
    });
  });
});

// Quitter : { id }. En salle d'attente : le créateur qui quitte annule le défi.
routerAdd('POST', '/api/fn/defiQuitter', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiQuitter', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    return fn.tx((app) => {
      let defi = null;
      try { defi = app.findRecordById('Defi', String(body.id || '')); } catch (_) { defi = null; }
      if (!defi) return fn.ok({ ok: true });
      const joueurs = s.joueursDe(app, defi.id);
      const moi = joueurs.find((j) => j.getString('user') === user.id);
      if (!moi) return fn.ok({ ok: true });
      const statut = defi.getString('statut');
      if (statut === 'attente' && defi.getString('createur') === user.id) { defi.set('statut', 'annule'); app.save(defi); return fn.ok({ ok: true }); }
      if (statut === 'fini' || statut === 'annule') return fn.ok({ ok: true });
      moi.set('quitte', true);
      if (statut === 'en_cours') { moi.set('termine', true); s.compter(app, moi); }
      app.save(moi);
      const restants = s.joueursDe(app, defi.id);
      if (statut === 'en_cours' && defi.getString('mode') !== 'jour' && restants.every((j) => j.getBool('termine') || j.getBool('quitte'))) s.terminerDefi(app, defi, restants);
      return fn.ok({ ok: true });
    });
  });
});

// Accueil des jeux en ligne : défi du jour, mes défis en cours, invitations, mon classement.
routerAdd('POST', '/api/fn/defiAccueil', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/defisServeur.js`);
  return fn.run(e, 'defiAccueil', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    return fn.tx((app) => {
      const jour = s.defiDuJour(app);
      const jj = s.joueursDe(app, jour.id);
      const moiJour = fn.findOne(app, 'DefiJoueur', 'defi = {:d} && user = {:u}', '', { d: jour.id, u: user.id });
      const mesJ = app.findRecordsByFilter('DefiJoueur', 'user = {:u} && quitte != true && termine != true', '-created', 20, 0, { u: user.id });
      const enCours = [];
      for (const j of mesJ) {
        let df = null;
        try { df = app.findRecordById('Defi', j.getString('defi')); } catch (_) { df = null; }
        if (df && df.getString('mode') === 'multi' && (df.getString('statut') === 'attente' || df.getString('statut') === 'en_cours')) {
          enCours.push({ id: df.id, code: df.getString('code'), statut: df.getString('statut') });
        }
      }
      const invitations = app.findRecordsByFilter('Defi', "statut = 'attente' && mode = 'multi' && invites ~ {:u}", '-created', 10, 0, { u: user.id })
        .filter((df) => !enCours.some((x) => x.id === df.id))
        .map((df) => {
          let de = '';
          try { de = s.nomDe(app.findRecordById('users', df.getString('createur'))); } catch (_) { de = ''; }
          return { id: df.id, code: df.getString('code'), de };
        });
      const c = fn.findOne(app, 'ClassementEnLigne', 'user = {:u}', '', { u: user.id });
      let rang = null;
      if (c) rang = app.findRecordsByFilter('ClassementEnLigne', 'points > {:p}', '', 0, 0, { p: c.getInt('points') }).length + 1;
      return fn.ok({
        jour: { id: jour.id, date: jour.getString('jour'), joueurs: jj.length, joue: Boolean(moiJour), termine: Boolean(moiJour && moiJour.getBool('termine')),
          etapes: (fn.plain(jour).etapes || []).map((x) => ({ type: x.type, n: (x.questions || []).length })) },
        enCours, invitations,
        moi: c ? { points: c.getInt('points'), defis: c.getInt('defis'), victoires: c.getInt('victoires'), rang } : { points: 0, defis: 0, victoires: 0, rang: null },
      });
    });
  });
});

// Classement « En ligne » (séparé du classement des autres jeux) : les 50 premiers + moi.
routerAdd('POST', '/api/fn/defiClassement', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'defiClassement', 'Erreur interne', () => {
    const user = fn.requireUser(e, 'Connexion requise');
    const rows = $app.findRecordsByFilter('ClassementEnLigne', 'points > 0', '-points,-victoires', 50, 0);
    return { top: rows.map((r, i) => ({ rang: i + 1, user: r.getString('user'), nom: r.getString('nom'), photo: r.getString('photo'),
      points: r.getInt('points'), defis: r.getInt('defis'), victoires: r.getInt('victoires'), moi: r.getString('user') === user.id })) };
  });
});

// Ménage : salle d'attente abandonnée (30 min) -> annulée ; défi en cours depuis plus d'une heure -> terminé.
cronAdd('defis_menage', '*/5 * * * *', () => {
  const s = require(`${__hooks}/lib/defisServeur.js`);
  const t = Date.now();
  try {
    for (const df of $app.findRecordsByFilter('Defi', "statut = 'attente'", '', 200, 0)) {
      const cree = new Date(String(df.getString('created')).replace(' ', 'T')).getTime();
      if (cree && t - cree > 30 * 60000) { df.set('statut', 'annule'); $app.save(df); }
    }
    for (const df of $app.findRecordsByFilter('Defi', "statut = 'en_cours' && mode != 'jour'", '', 200, 0)) {
      if (df.getInt('lance_le') && t - df.getInt('lance_le') > 60 * 60000) {
        $app.runInTransaction((app) => s.terminerDefi(app, df, s.joueursDe(app, df.id)));
      }
    }
    $app.runInTransaction((app) => s.defiDuJour(app)); // nouveau jour : nouveau défi, l'ancien est fermé
  } catch (err) {
    $app.logger().error('[defis] menage', 'erreur', String(err));
  }
});
