// 1.4.13 : documents d'entraînement de l'assistant biblique (lib/assistantDocuments.js).
//  POST /api/fn/assistantDocuments { question, mots }  → { phrases } : les passages des documents actifs qui
//  répondent le mieux. Ouverte sans compte (l'assistant marche aussi pour les visiteurs), 120 demandes par heure
//  et par IP. Les documents (collection AssistantDocument) ne sont lisibles que par les admins.

routerAdd('POST', '/api/fn/assistantDocuments', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const d = require(`${__hooks}/lib/assistantDocuments.js`);
  return fn.run(e, 'assistantDocuments', 'Recherche impossible', () => {
    const demande = d.lireDemande(fn.readBody(e));
    if (!demande.ok) throw new fn.HttpError(400, demande.erreur);
    let ip = '';
    try { ip = e.realIP() || ''; } catch (_) { ip = ''; }
    if (!require(`${__hooks}/lib/notifications.js`).hit(`assistant_docs:${ip || 'inconnue'}`, 120, 3600 * 1000)) {
      throw new fn.HttpError(429, 'Trop de questions, réessayez plus tard.');
    }
    const docs = $app.findRecordsByFilter('AssistantDocument', 'actif = true', '', 200, 0)
      .map((r) => ({ texte: r.getString('texte') }));
    return { phrases: d.chercher(docs, demande.mots, 2) };
  });
});
