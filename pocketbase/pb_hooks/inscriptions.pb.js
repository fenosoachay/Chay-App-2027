// 1.4.20 — Inscriptions validées par un admin (règles : lib/inscriptions.js).
//  - toute inscription publique crée un compte « en_attente » (le client ne peut ni le choisir ni le changer) ;
//  - un compte en attente peut se connecter et finir son inscription, mais le reste de l'API lui répond 403 ;
//  - routes admin : inscriptionsEnAttente (liste), deciderInscription (valider -> e-mail « Félicitations » et
//    message de bienvenue ; refuser -> e-mail poli puis suppression du compte).
// Comptes d'avant la 1.4.20 (champ vide) et comptes invités par un admin : valides.

// ── Blocage de l'API pour les comptes en attente ────────────────────────────
// Toute erreur imprévue laisse passer (comme version_min.pb.js) : jamais de blocage général par accident.
routerUse((e) => {
  let bloquer = false;
  let corps = null;
  try {
    const a = e.auth;
    if (a && a.collection().name === 'users' && a.getString('approbation') === 'en_attente') {
      const lib = require(`${__hooks}/lib/inscriptions.js`);
      if (!lib.demandeAutorisee(e.request.method, e.request.url.path, a.id)) {
        bloquer = true;
        corps = lib.reponseBloquee();
      }
    }
  } catch (_) {
    bloquer = false;
  }
  if (bloquer) return e.json(403, corps);
  return e.next();
});

// ATTENTION : les gestionnaires PocketBase ne voient pas les fonctions déclarées dans ce fichier ; tout passe par
// require() (lib/inscriptions.js). Une fonction d'ici appelée dans un gestionnaire le fait échouer (erreur 400).

// Inscription publique : toujours en attente (même si la demande envoie autre chose).
// Adresse supprimée 3 fois pour inactivité (lib/inactivite.js) : inscription refusée.
onRecordCreateRequest((e) => {
  if (!require(`${__hooks}/lib/inscriptions.js`).demandeAdmin(e)) {
    const ina = require(`${__hooks}/lib/inactivite.js`);
    let bloquee = false;
    try { bloquee = ina.suppressionsAdresse($app, e.record.email()) >= ina.MAX_SUPPRESSIONS_ADRESSE; } catch (_) { bloquee = false; }
    if (bloquee) {
      throw new BadRequestError(`Cette adresse e-mail ne peut plus créer de compte Chay : le compte a été supprimé ${ina.MAX_SUPPRESSIONS_ADRESSE} fois pour inactivité.`);
    }
    e.record.set('approbation', 'en_attente');
  }
  e.next();
}, 'users');

// Le statut ne change que par un admin (route deciderInscription ou tableau de bord).
onRecordUpdateRequest((e) => {
  if (!require(`${__hooks}/lib/inscriptions.js`).demandeAdmin(e)) e.record.set('approbation', e.record.original().getString('approbation'));
  e.next();
}, 'users');

// ── Liste des inscriptions à valider (admin) ────────────────────────────────
routerAdd('POST', '/api/fn/inscriptionsEnAttente', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'inscriptionsEnAttente', 'Erreur interne', () => {
    fn.requireAdmin(e, 'Forbidden');
    const rows = $app.findRecordsByFilter('users', "approbation = 'en_attente' && verified = true", '-created', 200, 0);
    const champs = ['first_name', 'last_name', 'email', 'gender', 'phone', 'country', 'city', 'birth_date', 'church',
      'known_chay_since', 'spiritual_journey', 'bio', 'conversion_date', 'baptism_date'];
    const items = rows.map((r) => {
      const o = { id: r.id, created: String(r.get('created') || ''), baptized: r.getBool('baptized'), consents_accepted: r.getBool('consents_accepted') };
      for (const c of champs) o[c] = r.getString(c);
      return o;
    });
    return { items, total: items.length };
  });
});

// ── Décision de l'admin ─────────────────────────────────────────────────────
routerAdd('POST', '/api/fn/deciderInscription', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const lib = require(`${__hooks}/lib/inscriptions.js`);
  return fn.run(e, 'deciderInscription', 'Erreur interne', () => {
    fn.requireAdmin(e, 'Forbidden');
    const body = fn.readBody(e);
    const userId = typeof body.user_id === 'string' && body.user_id.length <= 64 ? body.user_id : '';
    const choix = lib.decision(body.decision);
    if (!userId || !choix) throw new fn.HttpError(400, 'user_id et decision (valider / refuser) requis');
    let u = null;
    try { u = $app.findRecordById('users', userId); } catch (_) { u = null; }
    if (!u) throw new fn.HttpError(404, 'Inscription introuvable (déjà traitée ?)');
    // Jamais de suppression d'un compte déjà validé par cette route.
    if (!lib.enAttente(u.getString('approbation'))) throw new fn.HttpError(409, 'Cette inscription a déjà été traitée.');
    const mail = require(`${__hooks}/lib/courriel.js`);
    const email = u.getString('email');
    const prenom = u.getString('first_name');

    if (choix === 'valider') {
      u.set('approbation', 'valide');
      $app.save(u);
      const m = lib.emailValidee(mail, prenom);
      const envoye = mail.trySend('inscriptionValidee', email, m.sujet, m.html, m.texte);
      // Message de bienvenue de « Chay » (reporté depuis la fin de l'inscription, voir nouveaux_membres.pb.js).
      try {
        const b = require(`${__hooks}/lib/bienvenue.js`);
        const systeme = require(`${__hooks}/lib/signalements.js`).compteSysteme($app);
        const message = b.envoyerBienvenue($app, fn, require(`${__hooks}/lib/conversations.js`), systeme, u);
        if (message) require(`${__hooks}/lib/notifications.js`).messagePush(message);
      } catch (_) {
        $app.logger().error('[inscriptions] message de bienvenue impossible', 'user', u.id);
      }
      return { ok: true, decision: 'valider', email_envoye: envoye };
    }

    // Refus : e-mail d'abord (l'adresse disparaît avec le compte), puis suppression complète du compte.
    const m = lib.emailRefusee(mail, prenom);
    const envoye = mail.trySend('inscriptionRefusee', email, m.sujet, m.html, m.texte);
    const acc = require(`${__hooks}/lib/accounts.js`);
    fn.tx((txApp) => fn.ok(acc.deleteAccount(txApp, userId, 'admin')));
    return { ok: true, decision: 'refuser', email_envoye: envoye };
  });
});
