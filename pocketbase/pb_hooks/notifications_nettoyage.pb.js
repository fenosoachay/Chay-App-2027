/// <reference path="../pb_data/types.d.ts" />
// 1.4.16 : chaque nuit à 3 h 10 (heure de Paris en hiver ; 4 h 10 en été), effacer les notifications de plus de 20 jours.
cronAdd('notifications_nettoyage', '10 2 * * *', () => {
  try {
    const n = require(`${__hooks}/lib/notifNettoyage.js`).nettoyer($app, Date.now());
    if (n) $app.logger().info('[notifications_nettoyage]', 'effacees', n);
  } catch (_) {
    $app.logger().error('[notifications_nettoyage] échec');
  }
});
