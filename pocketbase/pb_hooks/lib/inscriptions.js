// 1.4.20 — Inscriptions validées par un admin : règles pures (testées par node --test), utilisées par
// inscriptions.pb.js et nouveaux_membres.pb.js.
//   approbation = "en_attente" : compte créé par l'inscription publique, bloqué jusqu'à la décision d'un admin ;
//   approbation = "valide" ou vide (comptes d'avant la 1.4.20, invitations) : compte normal.
//   Refus : e-mail poli, puis compte supprimé (la personne pourra se réinscrire plus tard).

const EN_ATTENTE = 'en_attente';
const VALIDE = 'valide';

function enAttente(approbation) {
  return String(approbation || '') === EN_ATTENTE;
}

const AUTH_PERMIS = /^\/api\/collections\/users\/(auth-refresh|auth-with-password|auth-with-otp|request-otp|request-password-reset|confirm-password-reset|request-verification|confirm-verification|auth-methods)$/;

/**
 * Demandes permises à un compte en attente : se connecter, finir l'inscription (mot de passe, profil, consentements),
 * lire son propre compte, supprimer son compte. Tout le reste de l'API répond 403.
 */
function demandeAutorisee(methode, chemin, userId) {
  const m = String(methode || '').toUpperCase();
  const p = String(chemin || '').split('?')[0];
  if (m === 'OPTIONS') return true;
  if (!p.startsWith('/api/')) return true;
  if (p === '/api/health') return true;
  if (AUTH_PERMIS.test(p)) return true;
  if (p === '/api/fn/setSignupPassword' || p === '/api/fn/deleteMyAccount') return true;
  if (userId && p === `/api/collections/users/records/${userId}` && (m === 'GET' || m === 'PATCH')) return true;
  return false;
}

function reponseBloquee() {
  return { status: 403, message: 'Votre inscription est en attente de validation par l\'équipe de l\'Église Chay.', code: 'inscription_en_attente', data: {} };
}

/** Notification aux admins : une inscription (e-mail confirmé) attend leur décision. */
function notificationInscription(id, nom) {
  const qui = nom || 'Une personne';
  return {
    title: '📝 Inscription à valider',
    body: `${qui} vient de s'inscrire. Validez ou refusez son inscription.`,
    route: '/admin/inscriptions',
    notification_id: `inscription_${id}`,
  };
}

function prenomPour(prenom) {
  const p = String(prenom || '').trim();
  return p || '';
}

/** E-mail « Félicitations » (inscription validée). `mail` = lib/courriel.js. */
function emailValidee(mail, prenom) {
  const p = prenomPour(prenom);
  const lien = `${mail.appUrl()}/ouvrir`;
  const titre = p ? `Félicitations ${p} !` : 'Félicitations !';
  const html = mail.shell(titre,
    mail.paragraph('Votre inscription à l\'<strong>Église Chay</strong> vient d\'être validée par notre équipe. Nous sommes très heureux de vous accueillir dans la communauté !')
    + mail.paragraph('Vous pouvez dès maintenant ouvrir l\'application Chay et vous connecter avec votre adresse e-mail et votre mot de passe : versets, louanges, prédications, messages et bien plus vous attendent.')
    + mail.paragraph('Que Dieu vous bénisse abondamment.', 'margin-top:12px;')
    + mail.button(lien, 'Ouvrir Chay'));
  const texte = `${titre}\n\nVotre inscription à l'Église Chay vient d'être validée par notre équipe. Nous sommes très heureux de vous accueillir dans la communauté !\n\nVous pouvez dès maintenant ouvrir l'application Chay et vous connecter avec votre adresse e-mail et votre mot de passe.\n\nQue Dieu vous bénisse abondamment.\n\n${lien}`;
  return { sujet: 'Félicitations, votre inscription à l\'Église Chay est validée 🎉', html, texte };
}

/** E-mail poli (inscription non validée ; le compte est ensuite supprimé). */
function emailRefusee(mail, prenom) {
  const p = prenomPour(prenom);
  const titre = p ? `Bonjour ${p},` : 'Bonjour,';
  const contact = 'https://chay.fr/nous-contacter/';
  const html = mail.shell(titre,
    mail.paragraph('Nous vous remercions sincèrement pour l\'intérêt que vous portez à l\'<strong>Église Chay</strong> et pour le temps que vous avez pris pour vous inscrire.')
    + mail.paragraph('Après examen, nous ne sommes malheureusement pas en mesure de valider votre inscription pour le moment. Cette décision ne remet nullement en cause votre personne, et nous vous en remercions pour votre compréhension.')
    + mail.paragraph('Les informations de votre inscription ont été supprimées de nos services. Si vous pensez qu\'il s\'agit d\'une erreur ou si vous souhaitez en parler avec nous, n\'hésitez pas à nous écrire.')
    + mail.paragraph('Que Dieu vous bénisse.', 'margin-top:12px;')
    + mail.button(contact, 'Nous contacter'));
  const texte = `${titre}\n\nNous vous remercions sincèrement pour l'intérêt que vous portez à l'Église Chay et pour le temps que vous avez pris pour vous inscrire.\n\nAprès examen, nous ne sommes malheureusement pas en mesure de valider votre inscription pour le moment. Cette décision ne remet nullement en cause votre personne, et nous vous remercions pour votre compréhension.\n\nLes informations de votre inscription ont été supprimées de nos services. Si vous pensez qu'il s'agit d'une erreur ou si vous souhaitez en parler avec nous, écrivez-nous : ${contact}\n\nQue Dieu vous bénisse.`;
  return { sujet: 'Votre demande d\'inscription à l\'Église Chay', html, texte };
}

/** Demande faite par un superuser ou un admin de l'app (eux seuls fixent le statut d'inscription). */
function demandeAdmin(e) {
  try {
    if (e.hasSuperuserAuth()) return true;
  } catch (_) { /* ancienne API */ }
  try {
    return Boolean(e.auth && e.auth.collection().name === 'users' && e.auth.getString('role') === 'admin');
  } catch (_) {
    return false;
  }
}

/** Décision demandée par l'admin : 'valider' | 'refuser' | null. */
function decision(v) {
  return v === 'valider' || v === 'refuser' ? v : null;
}

module.exports = { EN_ATTENTE, VALIDE, enAttente, demandeAdmin, demandeAutorisee, reponseBloquee, notificationInscription, emailValidee, emailRefusee, decision };
