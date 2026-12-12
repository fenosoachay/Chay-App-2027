// 1.4.17 : Admin › Équipe › « Annonce par e-mail » : les admins écrivent un e-mail, se l'envoient pour le relire,
// puis l'envoient à tous les comptes en un clic (file CourrielGroupe, un lot par minute : cron courriel_groupe).
// Texte simple : une ligne vide = nouveau paragraphe, **gras**. Tout est échappé (aucun HTML venant de l'admin).
// Bouton « Ouvrir Chay » : lien /ouvrir, qui ouvre l'application déjà installée (Android, lien vérifié) ou le site.
// Destinataires : comptes vérifiés qui n'ont pas coupé les e-mails (Paramètres › Notifications) ; un message
// « important » (conditions d'utilisation, sécurité) part aussi à ceux qui les ont coupés.

const SUJET_MAX = 150;
const MESSAGE_MAX = 20000;
const LOT_EMAILS = 40;

function lienApp(mail) {
  return `${mail.appUrl()}/ouvrir`;
}

/** Valide et nettoie la saisie de l'admin : { sujet, message, bouton } ou une erreur (texte). */
function lireSaisie(body) {
  const sujet = String((body && body.sujet) || '').replace(/[\r\n]+/g, ' ').trim();
  const message = String((body && body.message) || '').replace(/\r\n?/g, '\n').trim();
  if (sujet.length < 3) return { erreur: 'Écrivez un sujet.' };
  if (sujet.length > SUJET_MAX) return { erreur: `Sujet trop long (${SUJET_MAX} caractères au plus).` };
  if (message.length < 10) return { erreur: 'Écrivez le message.' };
  if (message.length > MESSAGE_MAX) return { erreur: 'Message trop long.' };
  return { sujet, message, bouton: !(body && body.bouton === false), important: Boolean(body && body.important === true) };
}

/** Paragraphe échappé : retours à la ligne gardés, **gras**. */
function enHtml(mail, bloc) {
  return mail.escapeHtml(bloc).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
}

/** E-mail prêt à envoyer : { sujet, html, texte }. */
function construire(mail, { sujet, message, bouton }) {
  const blocs = message.split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);
  const html = mail.shell(sujet, blocs.map((b) => mail.paragraph(enHtml(mail, b))).join('')
    + (bouton ? mail.button(lienApp(mail), 'Ouvrir Chay') : ''));
  const texte = blocs.map((b) => b.replace(/\*\*([^*\n]+)\*\*/g, '$1')).join('\n\n') + (bouton ? `\n\nOuvrir Chay : ${lienApp(mail)}` : '');
  return { sujet, html, texte };
}

/** Ce compte reçoit-il l'annonce ? `settings` = user.settings (objet). */
function destinataire(settings, important) {
  if (important) return true;
  const s = settings && typeof settings === 'object' ? settings : {};
  return s.notifications_enabled !== false && s.notif_email !== false;
}

module.exports = { SUJET_MAX, MESSAGE_MAX, LOT_EMAILS, lienApp, lireSaisie, construire, destinataire };
