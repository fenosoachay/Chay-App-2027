// 1.4.17 : suppression automatique des comptes inactifs (conditions d'utilisation).
// - Inactif : application pas ouverte depuis 30 jours (users.derniere_activite, mise à jour à chaque ouverture :
//   rafraîchissement de session ou connexion ; voir inactivite.pb.js).
// - Pas d'avertissement : le compte est supprimé directement, puis un e-mail automatique prévient le membre
//   (règle annoncée à tous par e-mail le 12 décembre 2026).
// - La règle s'applique à partir du 11 janvier 2027 (annoncée par e-mail le 12 décembre 2026) ; les comptes
//   administrateurs ne sont jamais concernés.
// - Activité inconnue (compte sans ouverture depuis la mise en place) : on compte à partir du 12 décembre 2026.

const JOUR = 24 * 3600 * 1000;
const JOURS_INACTIF = 30;
const DEBUT = Date.parse('2027-01-11T00:00:00+01:00');
const SUIVI = Date.parse('2026-12-12T00:00:00+01:00');
const MAX_SUPPRESSIONS = 50; // au plus par jour : une erreur ne peut pas vider la base d'un coup
const LOT_EMAILS = 40;

function quand(v) {
  const t = Date.parse(String(v || '').replace(' ', 'T'));
  return Number.isFinite(t) ? t : 0;
}

/** Dernière activité connue d'un compte (ms). */
function reference(u) {
  return Math.max(quand(u.derniere_activite), quand(u.created), SUIVI);
}

/**
 * Que faire de ce compte aujourd'hui ?
 * 'garder' (admin) | 'attendre' (avant le début) | 'actif' | 'supprimer'
 */
function decision(u, maintenant) {
  if (u.role === 'admin') return 'garder';
  if (maintenant < DEBUT) return 'attendre';
  const ref = reference(u);
  return maintenant - ref < JOURS_INACTIF * JOUR ? 'actif' : 'supprimer';
}

/** « 18 janvier 2027 » */
function dateFr(ms) {
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const d = new Date(ms + 3600 * 1000); // heure de Paris (hiver), pour le jour affiché
  return `${d.getUTCDate()} ${mois[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function courrielSuppression(mail, nom) {
  const sujet = 'Votre compte Chay a été supprimé';
  const html = mail.shell(sujet,
    mail.paragraph(`Bonjour${nom ? ` ${mail.escapeHtml(nom)}` : ''},`)
    + mail.paragraph(`Votre compte Chay n'a pas été utilisé depuis plus de ${JOURS_INACTIF} jours : comme annoncé, il a été supprimé automatiquement avec ses données, conformément aux conditions d'utilisation.`)
    + mail.paragraph('Vous êtes toujours le bienvenu : vous pouvez créer un nouveau compte à tout moment.')
    + mail.button(mail.appUrl(), 'Revenir sur Chay'));
  const texte = `Bonjour${nom ? ` ${nom}` : ''},\n\nVotre compte Chay n'a pas été utilisé depuis plus de ${JOURS_INACTIF} jours : `
    + `comme annoncé, il a été supprimé automatiquement avec ses données, conformément aux conditions d'utilisation.\n\n`
    + `Vous pouvez créer un nouveau compte à tout moment : ${mail.appUrl()}`;
  return { sujet, html, texte };
}

/** Annonce de la règle, envoyée à tous les comptes. */
function courrielAnnonce(mail) {
  const sujet = 'Chay : nouvelle règle pour les comptes inactifs';
  const debut = dateFr(DEBUT);
  const html = mail.shell(sujet,
    mail.paragraph('Bonjour,')
    + mail.paragraph(`Les conditions d'utilisation de l'application Chay évoluent : à partir du <strong>${debut}</strong>, un compte qui n'est pas utilisé pendant <strong>${JOURS_INACTIF} jours</strong> (application jamais ouverte) sera <strong>supprimé automatiquement</strong>, avec ses données.`)
    + mail.paragraph('Il n\'y aura <strong>pas d\'avertissement avant la suppression</strong> : un e-mail vous préviendra une fois le compte supprimé. Pour garder votre compte, il suffit d\'ouvrir l\'application Chay au moins une fois tous les 30 jours.')
    + mail.paragraph('Les comptes des responsables (administrateurs) ne sont pas concernés.')
    + mail.button(mail.appUrl(), 'Ouvrir Chay'));
  const texte = `Bonjour,\n\nLes conditions d'utilisation de l'application Chay évoluent : à partir du ${debut}, `
    + `un compte qui n'est pas utilisé pendant ${JOURS_INACTIF} jours (application jamais ouverte) sera supprimé automatiquement, avec ses données.\n\n`
    + 'Il n\'y aura pas d\'avertissement avant la suppression : un e-mail vous préviendra une fois le compte supprimé. '
    + `Pour garder votre compte, il suffit d'ouvrir l'application Chay au moins une fois tous les 30 jours : ${mail.appUrl()}`;
  return { sujet, html, texte };
}

function lireUtilisateur(r) {
  return {
    id: r.id, role: r.getString('role'), email: r.email(), nom: [r.getString('first_name'), r.getString('last_name')].filter(Boolean).join(' ') || r.getString('name') || '',
    derniere_activite: r.getString('derniere_activite'),
    created: r.getString('created'),
  };
}

/** Passage quotidien (PocketBase). Renvoie un bilan ; `essai` : ne fait rien, compte seulement. */
function traiter(app, maintenant, essai) {
  const mail = require(`${__hooks}/lib/courriel.js`);
  const acc = require(`${__hooks}/lib/accounts.js`);
  const bilan = { actifs: 0, supprimes: 0, a_supprimer: 0, erreurs: 0 };
  if (maintenant < DEBUT) return Object.assign(bilan, { avant_debut: true });
  let page = 0;
  const vus = [];
  for (;;) {
    const lot = app.findRecordsByFilter('users', "role != 'admin'", 'created', 200, page * 200);
    if (!lot || !lot.length) break;
    vus.push(...lot.map(lireUtilisateur));
    if (lot.length < 200) break;
    page += 1;
  }
  for (const u of vus) {
    const d = decision(u, maintenant);
    if (d === 'actif') { bilan.actifs += 1; continue; }
    if (d === 'supprimer') {
      bilan.a_supprimer += 1;
      if (essai || bilan.supprimes >= MAX_SUPPRESSIONS) continue;
      try {
        app.runInTransaction((tx) => acc.deleteAccount(tx, u.id));
        bilan.supprimes += 1;
        const c = courrielSuppression(mail, u.nom);
        if (u.email) mail.trySend('inactivite_suppression', u.email, c.sujet, c.html, c.texte);
      } catch (err) {
        bilan.erreurs += 1;
        app.logger().warn('[comptes_inactifs] suppression impossible', 'id', u.id, 'erreur', String(err));
      }
    }
  }
  return bilan;
}

/** Note l'ouverture de l'app (au plus une écriture toutes les 6 h), sans toucher au champ « updated ». */
function noterActivite(app, r) {
  try {
    if (!r) return;
    if (Date.now() - quand(r.getString('derniere_activite')) < 6 * 3600 * 1000) return;
    app.db().newQuery('UPDATE users SET derniere_activite = {:d} WHERE id = {:id}')
      .bind({ d: new Date().toISOString().replace('T', ' '), id: r.id }).execute();
  } catch (_) { /* champ absent avant la migration 1.4.17 : rien */ }
}

module.exports = {
  noterActivite,
  JOUR, JOURS_INACTIF, DEBUT, SUIVI, MAX_SUPPRESSIONS, LOT_EMAILS,
  reference, decision, dateFr, courrielSuppression, courrielAnnonce, traiter,
};
