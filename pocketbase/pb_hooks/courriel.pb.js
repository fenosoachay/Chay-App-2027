// 1.4.22 — chay@chay.fr reliée à l'app (lib/courrielChay.js, docs/COURRIEL.md).
//  POST /api/chay/courriel/entrant : appelée SEULEMENT par le service courriel-chay (127.0.0.1, secret partagé
//  COURRIEL_SECRET) pour chaque e-mail reçu sur chay@chay.fr ; le message arrive dans la conversation du
//  correspondant, partagée par les membres reliés (COURRIEL_MEMBRES).
// ATTENTION : les gestionnaires ne voient pas les fonctions déclarées dans ce fichier : tout passe par require().

routerAdd('POST', '/api/chay/courriel/entrant', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'courrielEntrant', 'Message non enregistré', () => {
    const secret = String($os.getenv('COURRIEL_SECRET') || '');
    const recu = String(e.request.header.get('X-Chay-Courriel-Secret') || '');
    if (secret.length < 32 || !$security.equal(secret, recu)) throw new fn.HttpError(401, 'unauthorized');
    const b = fn.readBody(e);
    const cc = require(`${__hooks}/lib/courrielChay.js`);
    const r = cc.recevoir($app, {
      de: b.de, nom: b.nom, sujet: b.sujet, texte: typeof b.texte === 'string' ? b.texte.slice(0, cc.MAX_TEXTE) : '',
      message_id: b.message_id, pieces: b.pieces, source: 'email',
    });
    if (!r.ok) throw new fn.HttpError(422, r.raison || 'refusé');
    return r;
  });
});
