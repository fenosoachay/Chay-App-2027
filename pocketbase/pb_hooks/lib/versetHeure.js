// Verset du jour à l'heure choisie par chaque membre (décembre 2026). Pur : testé par
// pocketbase/tests/verset-heure.test.mjs.
// Avant : un seul envoi à 07:00 (heure de Paris) ; les membres qui avaient choisi une heure plus tardive ne
// recevaient RIEN, et ceux d'un autre fuseau le recevaient à 07:00 de Paris. Maintenant la tâche passe toutes
// les 5 minutes : chacun reçoit le verset de SA journée dès que SON heure (dans son fuseau) est atteinte, une
// seule fois par jour. Fenêtre de rattrapage de 6 h (serveur redémarré, coupure) : au-delà, le jour est sauté.

const RATTRAPAGE_MIN = 6 * 60;

/** « 7:5 » ou « 07:05 » -> minutes depuis minuit ; heure invalide -> 07:00. */
function minutes(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 7 * 60;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return 7 * 60;
  return h * 60 + mi;
}

/**
 * local : { dateStr, weekday, hhmm } du membre (son fuseau). heure : « HH:MM » choisie. jours : ['mon', …].
 * -> { envoyer, date, raison }
 */
function aEnvoyer(local, heure, jours) {
  if (Array.isArray(jours) && jours.length && jours.indexOf(local.weekday) === -1) return { envoyer: false, raison: 'jour' };
  const ecart = minutes(local.hhmm) - minutes(heure);
  if (ecart < 0) return { envoyer: false, raison: 'trop_tot' };
  if (ecart > RATTRAPAGE_MIN) return { envoyer: false, raison: 'trop_tard' };
  return { envoyer: true, date: local.dateStr };
}

module.exports = { aEnvoyer, minutes, RATTRAPAGE_MIN };
