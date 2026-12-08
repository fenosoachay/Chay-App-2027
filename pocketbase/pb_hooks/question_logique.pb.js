// 1.4.15 : la question logique du jour a sa notification (lib/questionLogiqueNotif.js), dès 09:00 à Paris.
cronAdd('question_logique_du_jour', '*/10 * * * *', () => {
  try {
    const r = require(`${__hooks}/lib/questionLogiqueNotif.js`).notifierDuJour($app, Date.now());
    if (!r.skipped) $app.logger().info('[question_logique]', 'destinataires', r.recipients || 0);
  } catch (_) {
    $app.logger().error('[question_logique] notification impossible');
  }
});
