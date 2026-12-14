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

// Chaque matin (10 h 15 à Paris en hiver) : e-mail d'alerte à J-7, puis suppression des comptes inactifs + e-mail
// (à partir du 11 janvier 2027 ; 1.4.20 : alerte une semaine avant, adresse bloquée à la 3e suppression).
cronAdd('comptes_inactifs', '15 9 * * *', () => {
  try {
    const lib = require(`${__hooks}/lib/inactivite.js`);
    const b = lib.traiter($app, Date.now(), false);
    $app.logger().info('[comptes_inactifs]', 'avant_debut', !!b.avant_debut, 'actifs', b.actifs,
      'alertes', b.alertes, 'supprimes', b.supprimes, 'a_supprimer', b.a_supprimer, 'erreurs', b.erreurs);
  } catch (err) {
    $app.logger().error('[comptes_inactifs] échec', 'erreur', String(err));
  }
});
