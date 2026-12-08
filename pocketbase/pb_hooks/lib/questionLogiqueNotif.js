// 1.4.15 : notification de la question logique du jour (comme les autres contenus) : à partir de 09:00 (Paris),
// une seule fois par question. Elle passe par une ligne Content (« Nouveau : Question logique ») et par
// notifications.newContentNotify (cloche + push, réglages de chacun respectés).

const HEURE = '09:00';

/** Faut-il chercher la question du jour maintenant ? { dateStr, ok }. */
function moment(nowMs) {
  const p = require(`${__hooks}/lib/fuseaux.js`).localParts(nowMs, 'Europe/Paris');
  return { dateStr: p.dateStr, ok: p.hhmm >= HEURE };
}

function notifierDuJour(app, nowMs) {
  const m = moment(nowMs);
  if (!m.ok) return { skipped: 'trop_tot' };
  const questions = app.findRecordsByFilter('QuestionLogique', 'date ~ {:d}', '-updated', 1, 0, { d: m.dateStr });
  if (!questions.length) return { skipped: 'aucune_question' };
  const q = questions[0];
  const deja = app.findRecordsByFilter('Content', "resource_type = 'QuestionLogique' && resource_id = {:id}", '', 1, 0, { id: q.id });
  if (deja.length) return { skipped: 'deja_notifiee' };
  const fn = require(`${__hooks}/lib/fn.js`);
  const content = fn.newRecord(app, 'Content', {
    status: 'published',
    published_at: new Date(nowMs).toISOString().replace('T', ' '),
    type: 'autre',
    title: 'Question logique',
    description: 'La question logique du jour est en ligne. À vous de trouver !',
    resource_id: q.id,
    resource_type: 'QuestionLogique',
    audience: 'tous',
    link: '/?question=1',
  });
  app.save(content);
  return require(`${__hooks}/lib/notifications.js`).newContentNotify(content, false);
}

module.exports = { HEURE, moment, notifierDuJour };
