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

// Import UNIQUE des messages du formulaire (ContactMessage) reçus depuis `depuis` (par défaut : les dernières
// 24 heures) dans les conversations e-mail : superuser seulement (scripts/importer-formulaire.mjs). Sans doublon
// (message_id « site-<id>@chay.fr », comme les nouveaux), déjà lus, sans notification, avec leur date d'origine.
// { appliquer: false } : simple comptage.
routerAdd('POST', '/api/chay/courriel/importer-formulaire', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'importerFormulaire', 'Import impossible', () => {
    let su = false;
    try { su = e.hasSuperuserAuth(); } catch (_) { su = false; }
    if (!su) throw new fn.HttpError(403, 'superuser requis');
    const cc = require(`${__hooks}/lib/courrielChay.js`);
    const b = fn.readBody(e);
    const appliquer = b.appliquer === true;
    const depuis = typeof b.depuis === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(b.depuis)
      ? b.depuis : new Date(Date.now() - 24 * 3600 * 1000).toISOString().replace('T', ' ');
    const rows = $app.findRecordsByFilter('ContactMessage', 'created >= {:d}', 'created', 0, 0, { d: depuis });
    const bilan = { total: rows.length, importes: 0, deja: 0, refuses: 0 };
    for (const r of rows) {
      const messageId = `site-${r.id}@chay.fr`;
      const deja = $app.findRecordsByFilter('Message', 'courriel.message_id = {:m}', '', 1, 0, { m: messageId });
      if (deja.length) { bilan.deja++; continue; }
      if (!appliquer) { bilan.importes++; continue; }
      const res = cc.recevoir($app, {
        de: r.getString('email'), nom: r.getString('name'), sujet: r.getString('subject'), texte: r.getString('message'),
        message_id: messageId, source: 'site', date: cc.dateFr(r.getString('created')), at: r.getString('created'),
      }, { silencieux: true });
      if (res.ok) bilan.importes++; else bilan.refuses++;
    }
    return bilan;
  });
});

// Signature personnelle des réponses e-mail (membres reliés à une adresse @chay.fr seulement).
// { } : lecture ; { signature: "…" } : enregistrement (500 caractères au plus). users.signature_courriel est caché.
routerAdd('POST', '/api/fn/signatureCourriel', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'signatureCourriel', 'Signature non enregistrée', () => {
    const caller = fn.requireUser(e, 'Connexion requise');
    const cc = require(`${__hooks}/lib/courrielChay.js`);
    const lien = cc.liens($os.getenv('COURRIEL_MEMBRES')).find((l) => l.uid === caller.id);
    if (!lien) throw new fn.HttpError(403, 'Votre compte n’est relié à aucune adresse @chay.fr.');
    const b = fn.readBody(e);
    const u = $app.findRecordById('users', caller.id);
    if (typeof b.signature === 'string') {
      u.set('signature_courriel', cc.nettoyerSignature(b.signature));
      $app.save(u);
    }
    const perso = u.getString('signature_courriel');
    return { signature: perso, adresse: lien.email, defaut: lien.nom, fixe: cc.SIGNATURE_FIXE, apercu: cc.avecSignature('', perso, lien.nom).trim() };
  });
});
