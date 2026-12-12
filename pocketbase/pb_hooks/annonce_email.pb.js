/// <reference path="../pb_data/types.d.ts" />
// 1.4.17 : Admin › Équipe › « Annonce par e-mail » (lib/annonceEmail.js) : e-mail écrit par un admin, essai à
// soi-même, puis envoi à tous les comptes vérifiés en un clic. Les gestionnaires PocketBase ne voient pas les
// fonctions déclarées ici : tout passe par require().
//  POST /api/fn/annonceEmail (admin)
//    { action: "etat" }                                     -> destinataires, envois récents, modèle « comptes inactifs »,
//                                                               bilan des comptes inactifs (simulation)
//    { action: "essai", sujet, message, bouton }            -> envoi à l'admin seulement (sujet préfixé « [Essai] »)
//    { action: "tous", sujet, message, bouton, important, cle } -> mise en file pour tous (une seule fois par « cle ») :
//                                                               ceux qui ont coupé les e-mails seulement si « important »

routerAdd('POST', '/api/fn/annonceEmail', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'annonceEmail', 'Erreur interne', () => {
    const admin = fn.requireAdmin(e, 'Réservé aux administrateurs.');
    const lib = require(`${__hooks}/lib/annonceEmail.js`);
    const mail = require(`${__hooks}/lib/courriel.js`);
    const body = fn.readBody(e);
    const action = String(body.action || 'etat');
    const filtre = 'verified = true && disabled != true && systeme != true'; // sans le compte automatique « Chay »
    const reglages = (u) => { try { const s = JSON.parse(u.getString('settings') || '{}'); return s && typeof s === 'object' ? s : {}; } catch (_) { return {}; } };
    const comptes = (important) => $app.findRecordsByFilter('users', filtre, 'created', 0, 0).filter((u) => lib.destinataire(reglages(u), important));

    if (action === 'etat') {
      const ina = require(`${__hooks}/lib/inactivite.js`);
      let envois = [];
      try {
        envois = $app.findRecordsByFilter('CourrielGroupe', "nom != ''", '-created', 10, 0).map((g) => ({
          id: g.id, sujet: g.getString('sujet'), statut: g.getString('statut'), envoyes: g.getInt('envoyes'),
          restants: (JSON.parse(JSON.stringify(g)).restants || []).length, date: g.getString('created'),
        }));
      } catch (_) { envois = []; }
      let destinataires = 0;
      let tous = 0;
      try { destinataires = comptes(false).length; tous = comptes(true).length; } catch (_) { destinataires = 0; }
      // Réponse directe (sans l'emballage { failed, value } de fn.ok) : la page admin lit ces champs.
      return {
        destinataires, tous, envois, modele: ina.modeleAnnonce(),
        inactivite: { debut: new Date(ina.DEBUT).toISOString(), jours: ina.JOURS_INACTIF, bilan: ina.traiter($app, Math.max(Date.now(), ina.DEBUT), true) },
      };
    }

    const saisie = lib.lireSaisie(body);
    if (saisie.erreur) throw new fn.HttpError(400, saisie.erreur);
    const c = lib.construire(mail, saisie);

    if (action === 'essai') {
      if (!admin.email() || !mail.trySend('annonce_email_essai', admin.email(), `[Essai] ${c.sujet}`, c.html, c.texte)) {
        throw new fn.HttpError(502, 'E-mail d\'essai non envoyé.');
      }
      return { ok: true, a: admin.email() };
    }

    if (action === 'tous') {
      const cle = String(body.cle || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      if (cle.length < 8) throw new fn.HttpError(400, 'Clé d\'envoi manquante.');
      const nom = `annonce_${cle}`;
      const deja = $app.findRecordsByFilter('CourrielGroupe', 'nom = {:n}', '', 1, 0, { n: nom });
      if (deja && deja.length) throw new fn.HttpError(409, 'Cet e-mail a déjà été envoyé.');
      const ids = comptes(saisie.important).map((u) => u.id);
      const rec = new Record($app.findCollectionByNameOrId('CourrielGroupe'));
      rec.set('nom', nom);
      rec.set('sujet', c.sujet);
      rec.set('html', c.html);
      rec.set('texte', c.texte);
      rec.set('restants', ids);
      rec.set('envoyes', 0);
      rec.set('statut', ids.length ? 'en_cours' : 'termine');
      rec.set('created_by_id', admin.id);
      $app.save(rec);
      return { ok: true, destinataires: ids.length };
    }
    throw new fn.HttpError(400, 'Action inconnue.');
  });
});

// E-mails groupés en cours : un lot par minute.
cronAdd('courriel_groupe', '* * * * *', () => {
  const lib = require(`${__hooks}/lib/annonceEmail.js`);
  const mail = require(`${__hooks}/lib/courriel.js`);
  let enCours = [];
  try { enCours = $app.findRecordsByFilter('CourrielGroupe', "statut = 'en_cours'", 'created', 3, 0); } catch (_) { enCours = []; }
  for (const rec of enCours) {
    try {
      const restants = JSON.parse(JSON.stringify(rec)).restants || [];
      const lot = restants.slice(0, lib.LOT_EMAILS);
      let envoyes = 0;
      for (const id of lot) {
        let u = null;
        try { u = $app.findRecordById('users', id); } catch (_) { u = null; }
        if (u && u.email() && mail.trySend('annonce_email', u.email(), rec.getString('sujet'), rec.getString('html'), rec.getString('texte'))) envoyes++;
      }
      const reste = restants.slice(lot.length);
      rec.set('restants', reste);
      rec.set('envoyes', rec.getInt('envoyes') + envoyes);
      if (!reste.length) rec.set('statut', 'termine');
      $app.save(rec);
    } catch (err) {
      $app.logger().warn('[courriel_groupe] lot non envoyé', 'erreur', String(err));
    }
  }
});
