// 1.4.10 : aperçu des liens partagés dans les messages et les publications (POST /api/fn/apercuLien { url }).
// Le serveur lit la page (le téléphone ne peut pas, à cause des règles CORS des sites) et renvoie
// { titre, description, image, site, domaine } ; gardé en mémoire 24 h. Réservé aux comptes connectés.
routerAdd('POST', '/api/fn/apercuLien', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ap = require(`${__hooks}/lib/apercuLien.js`);
  return fn.run(e, 'apercuLien', 'Aperçu indisponible', () => {
    fn.requireUser(e, 'Connexion requise');
    const url = ap.urlAutorisee(fn.readBody(e).url);
    if (!url) throw new fn.HttpError(400, 'Lien invalide');
    const cle = `apercu:${url}`;
    try {
      const memo = JSON.parse($app.store().get(cle) || 'null');
      if (memo && Date.now() - memo.t < 24 * 3600 * 1000) return memo.v;
    } catch (_) { /* rien en mémoire */ }
    let res;
    try {
      res = $http.send({
        url,
        method: 'GET',
        timeout: 8,
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
          'User-Agent': 'Mozilla/5.0 (compatible; ChayApercu/1.0; +https://chay.fr)',
        },
      });
    } catch (_) {
      throw new fn.HttpError(502, 'Site injoignable');
    }
    if (res.statusCode < 200 || res.statusCode >= 400) throw new fn.HttpError(502, 'Site injoignable');
    const v = ap.lireApercu(toString(res.body || []), url);
    if (!v.titre && !v.description && !v.image) throw new fn.HttpError(404, 'Pas d’aperçu');
    try { $app.store().set(cle, JSON.stringify({ t: Date.now(), v })); } catch (_) { /* sans mémoire */ }
    return v;
  });
});
