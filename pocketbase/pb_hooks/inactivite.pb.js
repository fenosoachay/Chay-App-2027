/// <reference path="../pb_data/types.d.ts" />
// 1.4.17 : comptes inactifs (lib/inactivite.js).

// Chaque ouverture de l'app rafraîchit la session (authRefresh) ; une connexion compte aussi (lib/inactivite.js,
// noterActivite : au plus une écriture toutes les 6 heures). Les gestionnaires PocketBase ne voient pas les
// fonctions déclarées ici : tout passe par require().
onRecordAuthRefreshRequest((e) => {
  e.next();
  require(`${__hooks}/lib/inactivite.js`).noterActivite($app, e.record);
}, 'users');

onRecordAuthWithPasswordRequest((e) => {
  e.next();
  require(`${__hooks}/lib/inactivite.js`).noterActivite($app, e.record);
}, 'users');

onRecordAuthWithOTPRequest((e) => {
  e.next();
  require(`${__hooks}/lib/inactivite.js`).noterActivite($app, e.record);
}, 'users');

// Chaque matin (10 h 15 à Paris en hiver) : suppression directe des comptes inactifs + e-mail (à partir du 11 janvier 2027).
cronAdd('comptes_inactifs', '15 9 * * *', () => {
  try {
    const lib = require(`${__hooks}/lib/inactivite.js`);
    const b = lib.traiter($app, Date.now(), false);
    $app.logger().info('[comptes_inactifs]', 'avant_debut', !!b.avant_debut, 'actifs', b.actifs,
      'supprimes', b.supprimes, 'a_supprimer', b.a_supprimer, 'erreurs', b.erreurs);
  } catch (err) {
    $app.logger().error('[comptes_inactifs] échec', 'erreur', String(err));
  }
});

// Admin › Équipe › Comptes inactifs : bilan (sans rien faire) et annonce de la règle par e-mail.
routerAdd('POST', '/api/fn/inactivite', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'inactivite', 'Erreur interne', () => {
    const admin = fn.requireAdmin(e, 'Réservé aux administrateurs.');
    const lib = require(`${__hooks}/lib/inactivite.js`);
    const mail = require(`${__hooks}/lib/courriel.js`);
    const body = fn.readBody(e);
    const action = String(body.action || 'bilan');
    if (action === 'bilan') {
      // Simulation à la date de début si elle n'est pas encore atteinte : qui serait supprimé ce jour-là.
      const quand = Math.max(Date.now(), lib.DEBUT);
      let envoi = null;
      try {
        const g = $app.findRecordsByFilter('CourrielGroupe', "nom = 'annonce_inactivite'", '-created', 1, 0)[0];
        if (g) envoi = { statut: g.getString('statut'), envoyes: g.getInt('envoyes'), restants: (JSON.parse(JSON.stringify(g)).restants || []).length };
      } catch (_) { envoi = null; }
      return fn.ok({ debut: new Date(lib.DEBUT).toISOString(), jours: lib.JOURS_INACTIF,
        bilan: lib.traiter($app, quand, true), envoi });
    }
    const c = lib.courrielAnnonce(mail);
    if (action === 'essai') {
      if (!admin.email() || !mail.trySend('inactivite_annonce_essai', admin.email(), `[Essai] ${c.sujet}`, c.html, c.texte)) {
        throw new fn.HttpError(502, 'E-mail d\'essai non envoyé.');
      }
      return fn.ok({ ok: true, a: admin.email() });
    }
    if (action === 'tous') {
      const deja = $app.findRecordsByFilter('CourrielGroupe', "nom = 'annonce_inactivite'", '-created', 1, 0);
      if (deja && deja.length) throw new fn.HttpError(409, 'Cette annonce a déjà été envoyée.');
      const ids = $app.findRecordsByFilter('users', "verified = true && disabled != true", 'created', 100000, 0).map((u) => u.id);
      const col = $app.findCollectionByNameOrId('CourrielGroupe');
      const rec = new Record(col);
      rec.set('nom', 'annonce_inactivite');
      rec.set('sujet', c.sujet);
      rec.set('html', c.html);
      rec.set('texte', c.texte);
      rec.set('restants', ids);
      rec.set('envoyes', 0);
      rec.set('statut', 'en_cours');
      rec.set('created_by_id', admin.id);
      $app.save(rec);
      return fn.ok({ ok: true, destinataires: ids.length });
    }
    throw new fn.HttpError(400, 'Action inconnue.');
  });
});

// E-mails groupés en cours : un lot par minute.
cronAdd('courriel_groupe', '* * * * *', () => {
  const lib = require(`${__hooks}/lib/inactivite.js`);
  const mail = require(`${__hooks}/lib/courriel.js`);
  let enCours = [];
  try { enCours = $app.findRecordsByFilter('CourrielGroupe', "statut = 'en_cours'", 'created', 3, 0); } catch (_) { enCours = []; }
  for (const rec of enCours) {
    try {
      const restants = JSON.parse(JSON.stringify(rec)).restants || [];
      const lot = restants.slice(0, lib.LOT_EMAILS);
      let envoyes = 0;
      for (const id of lot) {
        let u = null;
        try { u = $app.findRecordById('users', id); } catch (_) { u = null; }
        if (u && u.email() && mail.trySend(rec.getString('nom'), u.email(), rec.getString('sujet'), rec.getString('html'), rec.getString('texte'))) envoyes++;
      }
      const reste = restants.slice(lot.length);
      rec.set('restants', reste);
      rec.set('envoyes', rec.getInt('envoyes') + envoyes);
      if (!reste.length) rec.set('statut', 'termine');
      $app.save(rec);
    } catch (err) {
      $app.logger().warn('[courriel_groupe] lot non envoyé', 'erreur', String(err));
    }
  }
});
