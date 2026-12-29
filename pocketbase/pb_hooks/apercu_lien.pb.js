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
    // 1.4.34 : d'abord l'oEmbed officiel (YouTube, Vimeo, TikTok, Spotify, SoundCloud, Dailymotion) ; sinon la page,
    // lue comme le fait l'aperçu de Facebook (la plupart des sites lui donnent leurs balises d'aperçu), avec le
    // consentement aux cookies déjà donné (pages Google).
    let v = null;
    const oembed = ap.adresseOembed(url);
    if (oembed) {
      try {
        const r = $http.send({ url: oembed, method: 'GET', timeout: 8, headers: { Accept: 'application/json' } });
        if (r.statusCode >= 200 && r.statusCode < 300) v = ap.lireOembed(toString(r.body || []), url);
      } catch (_) { /* on lit la page */ }
      if (v && !v.titre && !v.image) v = null;
    }
    if (!v) {
      let res;
      try {
        res = $http.send({
          url,
          method: 'GET',
          timeout: 8,
          headers: {
            Accept: 'text/html,application/xhtml+xml',
            'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
            'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php) ChayApercu/1.1',
            Cookie: 'CONSENT=YES+cb; SOCS=CAI',
          },
        });
      } catch (_) {
        throw new fn.HttpError(502, 'Site injoignable');
      }
      if (res.statusCode < 200 || res.statusCode >= 400) throw new fn.HttpError(502, 'Site injoignable');
      v = ap.lireApercu(toString(res.body || []), url);
      // YouTube sans page lisible : au moins la miniature.
      if (!v.image && ap.idYoutube(url)) v.image = `https://i.ytimg.com/vi/${ap.idYoutube(url)}/hqdefault.jpg`;
    }
    if (!v.titre && !v.description && !v.image) throw new fn.HttpError(404, 'Pas d’aperçu');
    try { $app.store().set(cle, JSON.stringify({ t: Date.now(), v })); } catch (_) { /* sans mémoire */ }
    return v;
  });
});
