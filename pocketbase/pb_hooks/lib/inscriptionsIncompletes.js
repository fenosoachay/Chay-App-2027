// 1.4.24 — Inscriptions non terminées : compte créé (souvent le code e-mail reçu) mais dernière étape jamais
// validée (prénom, nom, conditions). Masquées de la liste des inscrits côté admin ; les admins sont prévenus
// une fois après 24 h ; un admin peut envoyer un e-mail « Terminez votre inscription ».
// Règles pures testées : pocketbase/tests/inscriptionsIncompletes.test.mjs.

const HEURE = 3600 * 1000;
const DELAI_ALERTE = 24 * HEURE; // prévenir les admins après 24 h sans finir
const FENETRE_ALERTE = 7 * 24 * HEURE; // seulement les comptes de moins de 7 jours (pas d'avalanche d'anciens)
const DELAI_RELANCE = 12 * HEURE; // un e-mail de relance au plus toutes les 12 h par compte

const pbDate = (ms) => new Date(ms).toISOString().replace('T', ' ');

/** Créés entre il y a 7 jours et il y a 24 h : bornes { debut, fin } au format PocketBase. */
function fenetreAlerte(maintenant) {
  return { debut: pbDate(maintenant - FENETRE_ALERTE), fin: pbDate(maintenant - DELAI_ALERTE) };
}

function incomplete(u) {
  return !u.consents_accepted && !String(u.first_name || '').trim() && !String(u.last_name || '').trim();
}

function notification(id, email) {
  return {
    title: '⏳ Inscription non terminée',
    body: `${email || 'Une personne'} a commencé son inscription il y a plus de 24 h sans la terminer. Vous pouvez lui envoyer un e-mail de relance.`,
    route: `/admin/membres?membre=${id}`,
    notification_id: `inscription_incomplete_${id}`,
  };
}

/** E-mail « Terminez votre inscription ». `mail` = lib/courriel.js. */
function emailRelance(mail) {
  const lien = `${mail.appUrl()}/ouvrir`;
  const titre = 'Terminez votre inscription';
  const html = mail.shell(titre,
    mail.paragraph('Bonjour,')
    + mail.paragraph('Vous avez commencé à créer votre compte sur l\'application de l\'<strong>Église Chay</strong>, mais l\'inscription n\'est pas encore terminée.')
    + mail.paragraph('Il ne reste qu\'une étape : ouvrez l\'application, connectez-vous avec votre adresse e-mail et votre mot de passe, puis complétez votre profil et acceptez les conditions.')
    + mail.paragraph('Nous serons heureux de vous accueillir dans la communauté. Que Dieu vous bénisse.', 'margin-top:12px;')
    + mail.button(lien, 'Terminer mon inscription'));
  const texte = `${titre}\n\nBonjour,\n\nVous avez commencé à créer votre compte sur l'application de l'Église Chay, mais l'inscription n'est pas encore terminée.\n\nIl ne reste qu'une étape : ouvrez l'application, connectez-vous avec votre adresse e-mail et votre mot de passe, puis complétez votre profil et acceptez les conditions.\n\nNous serons heureux de vous accueillir dans la communauté. Que Dieu vous bénisse.\n\n${lien}`;
  return { sujet: 'Terminez votre inscription à l\'Église Chay', html, texte };
}

function relanceAutorisee(derniere, maintenant) {
  return !derniere || maintenant - derniere >= DELAI_RELANCE;
}

module.exports = { DELAI_ALERTE, DELAI_RELANCE, fenetreAlerte, incomplete, notification, emailRelance, relanceAutorisee };
