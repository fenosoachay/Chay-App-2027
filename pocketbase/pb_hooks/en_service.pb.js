// 1.4.13 : section « En service » (StaffMember) : fiche associée à un compte (lib/enService.js).
//  - Un admin associe (ou remplace) le compte d'une fiche : son choix repart à zéro (profil caché) et « Chay »
//    envoie à la personne le message qui lui demande si les membres peuvent la contacter (push comme un message).
//  - POST /api/fn/serviceDisponibilite { disponible } : la personne choisit (toutes ses fiches) ;
//    POST /api/fn/serviceMoi : ses fiches et son choix (boutons sous le message de Chay).
//  - Lecture des fiches : le compte associé (user_id) n'est donné qu'aux admins, à la personne elle-même, et à tous
//    quand elle a choisi « disponible ». Sinon son profil reste introuvable depuis cette section.
// Rappel JSVM : un handler ne voit pas les fonctions déclarées en haut de ce fichier (tout passe par lib/).

onRecordCreateRequest((e) => {
  const s = require(`${__hooks}/lib/enService.js`);
  const change = s.avantSauvegarde(e);
  e.next();
  s.apresSauvegarde($app, e, change);
}, 'StaffMember');

onRecordUpdateRequest((e) => {
  const s = require(`${__hooks}/lib/enService.js`);
  // Un admin ne choisit pas à la place de la personne : la disponibilité reste celle qu'elle a choisie.
  e.record.set('disponibilite', e.record.original().getString('disponibilite'));
  const change = s.avantSauvegarde(e);
  e.next();
  s.apresSauvegarde($app, e, change);
}, 'StaffMember');

onRecordEnrich((e) => {
  try {
    const s = require(`${__hooks}/lib/enService.js`);
    const info = typeof e.requestInfo === 'function' ? e.requestInfo() : e.requestInfo;
    const auth = info && info.auth;
    const superuser = Boolean(auth && auth.collection && auth.collection().name === '_superusers');
    const lecteur = auth && !superuser ? { id: auth.id, role: auth.getString('role') } : null;
    const fiche = { user_id: e.record.getString('user_id'), disponibilite: e.record.getString('disponibilite') };
    if (!superuser && !s.profilVisible(fiche, lecteur)) e.record.hide('user_id');
  } catch (_) {
    e.record.hide('user_id'); // en cas de doute : profil caché
  }
  e.next();
}, 'StaffMember');

routerAdd('POST', '/api/fn/serviceDisponibilite', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/enService.js`);
  return fn.run(e, 'serviceDisponibilite', 'Choix non enregistré', () => {
    const user = fn.requireUser(e);
    const c = s.lireChoix(fn.readBody(e));
    if (!c.ok) throw new fn.HttpError(400, c.erreur);
    const fiches = s.fichesDe($app, user.id);
    if (!fiches.length) throw new fn.HttpError(404, "Vous n'apparaissez plus dans la section En service.");
    for (const f of fiches) {
      f.set('disponibilite', c.disponibilite);
      $app.save(f); // enregistré par le serveur : les règles « admins seulement » ne s'appliquent pas
    }
    return s.resume(fiches);
  });
});

routerAdd('POST', '/api/fn/serviceMoi', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const s = require(`${__hooks}/lib/enService.js`);
  return fn.run(e, 'serviceMoi', 'Lecture impossible', () => s.resume(s.fichesDe($app, fn.requireUser(e).id)));
});
