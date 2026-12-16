// 1.4.24 — Inscriptions non terminées (règles : lib/inscriptionsIncompletes.js).
//  - toutes les heures : comptes créés il y a plus de 24 h (et moins de 7 jours) sans inscription terminée ->
//    les admins reçoivent UNE fois « ⏳ Inscription non terminée » (cloche + push, sans doublon) ;
//  - POST /api/fn/relancerInscription { user_id } (admin) : e-mail « Terminez votre inscription » (12 h mini).
// ATTENTION : les gestionnaires ne voient pas les fonctions déclarées dans ce fichier : tout passe par require().

cronAdd('chay_inscriptions_incompletes', '17 * * * *', () => {
  const lib = require(`${__hooks}/lib/inscriptionsIncompletes.js`);
  try {
    const f = lib.fenetreAlerte(Date.now());
    const rows = $app.findRecordsByFilter('users',
      "created >= {:debut} && created <= {:fin} && consents_accepted != true && systeme != true && first_name = '' && last_name = ''",
      'created', 200, 0, f);
    if (!rows.length) return;
    const notif = require(`${__hooks}/lib/notifications.js`);
    const admins = $app.findRecordsByFilter('users', "role = 'admin' && disabled != true && systeme != true", '', 0, 0).map((a) => a.id);
    if (!admins.length) return;
    for (const u of rows) {
      const n = lib.notification(u.id, u.email());
      if (notif.notificationExists(n.notification_id)) continue;
      notif.createNotifications(admins.map((id) => ({
        user_id: id, notification_id: n.notification_id, type: 'inscription', content_type: 'inscription',
        content_id: u.id, title: n.title, message: n.body, is_read: false,
      })), 'inscriptionIncomplete');
      notif.pushToAllowed(admins, { title: n.title, body: n.body, target_type: 'inscription', target_id: u.id, route: n.route }, 'inscriptionIncomplete');
    }
  } catch (_) {
    $app.logger().error('[inscriptionsIncompletes] alerte des admins impossible');
  }
});

routerAdd('POST', '/api/fn/relancerInscription', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const lib = require(`${__hooks}/lib/inscriptionsIncompletes.js`);
  return fn.run(e, 'relancerInscription', 'E-mail non envoyé', () => {
    fn.requireAdmin(e, 'Forbidden');
    const uid = fn.requireString(fn.readBody(e), 'user_id', 'user_id requis', 64);
    const u = fn.findById('users', uid);
    if (!u) throw new fn.HttpError(404, 'Compte introuvable');
    const etat = { consents_accepted: u.getBool('consents_accepted'), first_name: u.getString('first_name'), last_name: u.getString('last_name') };
    if (!lib.incomplete(etat)) throw new fn.HttpError(409, 'Cette inscription est déjà terminée.');
    const cle = `relance_inscription_${uid}`;
    const derniere = Number($app.store().get(cle)) || 0;
    if (!lib.relanceAutorisee(derniere, Date.now())) throw new fn.HttpError(429, 'Une relance a déjà été envoyée il y a moins de 12 heures.');
    const mail = require(`${__hooks}/lib/courriel.js`);
    const m = lib.emailRelance(mail);
    if (!mail.trySend('relancerInscription', u.email(), m.sujet, m.html, m.texte)) throw new fn.HttpError(502, 'L’e-mail n’a pas pu partir. Réessayez plus tard.');
    $app.store().set(cle, Date.now());
    return { ok: true };
  });
});
