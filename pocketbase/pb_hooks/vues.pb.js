// Compteur de vues du multimédia : POST /api/fn/compterVue { type, id } (membre connecté).
// 1.4.15 : chaque ouverture compte (un clic = une vue, même répétée) ; seulement une limite anti-robot par membre.
// Réponse : { view_count, compte }. Règles : lib/vues.js.

routerAdd('POST', '/api/fn/compterVue', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'compterVue', 'Vue non enregistrée', () => {
    const vues = require(`${__hooks}/lib/vues.js`);
    const user = fn.requireUser(e, 'Connexion requise.');
    const d = vues.lireDemande(fn.readBody(e));
    if (d.erreur) throw new fn.HttpError(400, d.erreur);
    if (!require(`${__hooks}/lib/notifications.js`).hit(`vues:${user.id}`, vues.MAX_PAR_MINUTE, 60 * 1000)) {
      return { view_count: null, compte: false };
    }
    return fn.tx((txApp) => {
      let lignes = [];
      if (d.cible.parChamp) {
        lignes = txApp.findRecordsByFilter(d.cible.collection, `${d.cible.parChamp} = {:id}`, '', 200, 0, { id: d.id });
      } else {
        try { lignes = [txApp.findRecordById(d.cible.collection, d.id)]; } catch (_) { lignes = []; }
      }
      if (!lignes.length) return fn.fail(404, 'contenu introuvable');
      const actuel = lignes.reduce((m, r) => Math.max(m, vues.entier(r.get(d.cible.champ))), 0);
      for (const r of lignes) {
        r.set(d.cible.champ, vues.entier(r.get(d.cible.champ)) + 1);
        txApp.save(r);
      }
      return fn.ok({ view_count: actuel + 1, compte: true });
    });
  });
});
