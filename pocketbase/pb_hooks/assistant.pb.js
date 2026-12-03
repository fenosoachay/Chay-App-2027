// 1.4.11 : assistant biblique sous contrôle des admins (lib/assistantControle.js).
//  POST /api/fn/assistantQuestion { question, langue }  question posée sans fiche de l'Église (anonyme) ;
//  POST /api/fn/assistantAvis { question, langue, avis, fiche?, resume?, commentaire? }  👍 / 👎 (anonyme).
// Ouvertes sans compte (l'assistant marche aussi pour les visiteurs), limitées à 30 envois par heure et par IP.
// Une fiche créée pour une question la marque « repondue ».

routerAdd('POST', '/api/fn/assistantQuestion', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const c = require(`${__hooks}/lib/assistantControle.js`);
  return fn.run(e, 'assistantQuestion', 'Question non enregistrée', () => {
    const q = c.lireQuestion(fn.readBody(e));
    if (!q.ok) throw new fn.HttpError(400, q.erreur);
    if (c.limiter($app, e.realIP())) throw new fn.HttpError(429, 'Trop de questions, réessayez plus tard.');
    const existant = fn.findOne($app, 'AssistantQuestion', 'cle = {:c} && langue = {:l}', '', { c: q.cle, l: q.langue });
    const rec = existant || fn.newRecord($app, 'AssistantQuestion', { cle: q.cle, langue: q.langue, nombre: 0, statut: 'nouvelle' });
    rec.set('texte', q.question);
    rec.set('nombre', (rec.getInt('nombre') || 0) + 1);
    rec.set('derniere', new DateTime());
    if (rec.getString('statut') === 'repondue') rec.set('statut', 'nouvelle'); // la fiche ne suffit plus
    $app.save(rec);
    return { ok: true };
  });
});

routerAdd('POST', '/api/fn/assistantAvis', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const c = require(`${__hooks}/lib/assistantControle.js`);
  return fn.run(e, 'assistantAvis', 'Avis non enregistré', () => {
    const a = c.lireAvis(fn.readBody(e));
    if (!a.ok) throw new fn.HttpError(400, a.erreur);
    if (c.limiter($app, e.realIP())) throw new fn.HttpError(429, 'Trop d’avis, réessayez plus tard.');
    $app.save(fn.newRecord($app, 'AssistantAvis', {
      question: a.question, langue: a.langue, avis: a.avis, fiche: a.fiche, resume: a.resume, commentaire: a.commentaire, traite: false,
    }));
    if (a.fiche) {
      const note = fn.findOne($app, 'AssistantNote', 'question = {:q} && langue = {:l}', '', { q: a.fiche, l: a.langue });
      if (note) {
        const champ = a.avis === 'haut' ? 'pouce_haut' : 'pouce_bas';
        note.set(champ, (note.getInt(champ) || 0) + 1);
        $app.save(note);
      }
    }
    return { ok: true };
  });
});

// Fiche enregistrée : les questions identiques passent « repondue ».
onRecordAfterCreateSuccess((e) => {
  e.next();
  try {
    const c = require(`${__hooks}/lib/assistantControle.js`);
    const cles = [e.record.getString('question'), ...String(e.record.getString('variantes') || '').split(/\n|;/)]
      .map((x) => c.cleQuestion(x)).filter((x) => x.length >= 3);
    for (const cle of cles) {
      const rows = $app.findRecordsByFilter('AssistantQuestion', 'cle = {:c} && langue = {:l}', '', 10, 0, { c: cle, l: e.record.getString('langue') });
      for (const r of rows) { r.set('statut', 'repondue'); $app.save(r); }
    }
  } catch (_) {
    $app.logger().warn('[assistant] questions non marquées « repondue »');
  }
}, 'AssistantNote');
