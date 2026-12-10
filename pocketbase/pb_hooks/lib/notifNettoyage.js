// 1.4.16 : les notifications (cloche) de plus de 20 jours sont effacées chaque nuit, lues ou non, pour tout le monde.
// Les push déjà reçus sur les téléphones ne sont pas concernés. Les doublons évités par notification_id ne
// dépendent que d'événements uniques (un contenu, un message, une demande), jamais rejoués après 20 jours.

const JOURS = 20;
const LOT = 500;

/** Date limite au format des champs « created » de PocketBase (« AAAA-MM-JJ HH:MM:SS.mmmZ »). */
function limite(nowMs, jours) {
  return new Date(nowMs - (jours || JOURS) * 24 * 3600 * 1000).toISOString().replace('T', ' ');
}

/** Efface par lots ; renvoie le nombre effacé. `app` : $app (paramètre pour les tests). */
function nettoyer(app, nowMs, jours) {
  const avant = limite(nowMs, jours);
  let total = 0;
  for (let tour = 0; tour < 200; tour++) {
    const lot = app.findRecordsByFilter('UserNotification', 'created < {:d}', 'created', LOT, 0, { d: avant });
    if (!lot || !lot.length) break;
    for (const r of lot) { app.delete(r); total++; }
    if (lot.length < LOT) break;
  }
  return total;
}

module.exports = { JOURS, limite, nettoyer };
