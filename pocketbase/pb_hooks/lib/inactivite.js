// 1.4.17 : suppression automatique des comptes inactifs (conditions d'utilisation).
// - Inactif : application pas ouverte depuis 30 jours (users.derniere_activite, mise à jour à chaque ouverture :
//   rafraîchissement de session ou connexion ; voir inactivite.pb.js).
// - 1.4.20 : e-mail d'ALERTE une semaine avant (users.alerte_inactivite) ; la suppression n'a jamais lieu sans
//   cette alerte envoyée au moins 7 jours avant. Ouvrir l'app remet tout à zéro (l'alerte ne compte plus).
// - 1.4.20 : une adresse e-mail supprimée pour inactivité peut se réinscrire ; à la 3e suppression, elle est
//   bloquée (collection SuppressionsInactivite : empreinte SHA-256 de l'adresse, jamais l'adresse elle-même).
// - La règle s'applique à partir du 11 janvier 2027 (annoncée par e-mail le 12 décembre 2026) ; les comptes
//   administrateurs ne sont jamais concernés.
// - Activité inconnue (compte sans ouverture depuis la mise en place) : on compte à partir du 12 décembre 2026.

const JOUR = 24 * 3600 * 1000;
const JOURS_INACTIF = 30;
const JOURS_ALERTE = 7;
const MAX_SUPPRESSIONS_ADRESSE = 3; // 3 suppressions pour inactivité -> adresse bloquée
const DEBUT = Date.parse('2027-01-11T00:00:00+01:00');
const SUIVI = Date.parse('2026-12-12T00:00:00+01:00');
const MAX_SUPPRESSIONS = 50; // au plus par jour : une erreur ne peut pas vider la base d'un coup

function quand(v) {
  const t = Date.parse(String(v || '').replace(' ', 'T'));
  return Number.isFinite(t) ? t : 0;
}

/** Dernière activité connue d'un compte (ms). */
function reference(u) {
  return Math.max(quand(u.derniere_activite), quand(u.created), SUIVI);
}

/** Alerte envoyée pour la période d'inactivité en cours (0 si aucune, ou si l'app a été rouverte depuis). */
function alerteValide(u) {
  const a = quand(u.alerte_inactivite);
  return a && a >= reference(u) ? a : 0;
}

/** Date (ms) de suppression prévue : 30 jours sans ouverture, pas avant le 11/01/2027, et 7 jours après l'alerte. */
function dateSuppression(u) {
  const echeance = Math.max(reference(u) + JOURS_INACTIF * JOUR, DEBUT);
  const a = alerteValide(u);
  return a ? Math.max(echeance, a + JOURS_ALERTE * JOUR) : echeance;
}

/**
 * Que faire de ce compte aujourd'hui ?
 * 'garder' (admin) | 'attendre' (avant le début, plus d'une semaine avant) | 'actif' | 'alerter' (e-mail d'alerte
 * à envoyer) | 'alerte_envoyee' (en attente de la date) | 'supprimer'
 */
function decision(u, maintenant) {
  if (u.role === 'admin') return 'garder';
  const sup = dateSuppression(u);
  if (!alerteValide(u)) {
    if (sup - maintenant <= JOURS_ALERTE * JOUR) return 'alerter';
    return maintenant < DEBUT ? 'attendre' : 'actif';
  }
  return maintenant >= sup ? 'supprimer' : 'alerte_envoyee';
}

/** Pour la fiche du membre (Admin) : jours restants avant la suppression automatique. */
function etat(u, maintenant) {
  if (u.role === 'admin') return { exempte: true };
  const sup = dateSuppression(u);
  return {
    exempte: false,
    jours_restants: Math.max(0, Math.ceil((sup - maintenant) / JOUR)),
    date_suppression: dateFr(sup),
    alerte_envoyee: alerteValide(u) ? dateFr(alerteValide(u)) : '',
  };
}

/** Réinscriptions encore possibles après `nombre` suppressions de cette adresse. */
function reinscriptionsRestantes(nombre) {
  return Math.max(0, MAX_SUPPRESSIONS_ADRESSE - (Number(nombre) || 0));
}

/** Clé de l'adresse (empreinte, jamais l'adresse en clair). `hacher` : $security.sha256 dans PocketBase. */
function cleAdresse(email, hacher) {
  const e = String(email || '').trim().toLowerCase();
  return e ? hacher(`chay-inactivite:${e}`) : '';
}

/** « 18 janvier 2027 » */
function dateFr(ms) {
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const d = new Date(ms + 3600 * 1000); // heure de Paris (hiver), pour le jour affiché
  return `${d.getUTCDate()} ${mois[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function phraseReinscription(restantes) {
  if (restantes <= 0) return `Cette adresse e-mail a été supprimée ${MAX_SUPPRESSIONS_ADRESSE} fois pour inactivité : elle ne peut plus créer de compte Chay.`;
  return `Vous pouvez créer un nouveau compte avec cette adresse e-mail (encore ${restantes} fois : à la ${MAX_SUPPRESSIONS_ADRESSE}e suppression pour inactivité, l'adresse est bloquée).`;
}

/** E-mail envoyé après la suppression ; `nombre` = suppressions de cette adresse, celle-ci comprise. */
function courrielSuppression(mail, nom, nombre) {
  const restantes = reinscriptionsRestantes(nombre || 1);
  const sujet = 'Votre compte Chay a été supprimé';
  const html = mail.shell(sujet,
    mail.paragraph(`Bonjour${nom ? ` ${mail.escapeHtml(nom)}` : ''},`)
    + mail.paragraph(`Votre compte Chay n'a pas été utilisé depuis plus de ${JOURS_INACTIF} jours : comme annoncé, il a été supprimé automatiquement avec ses données, conformément aux conditions d'utilisation.`)
    + mail.paragraph(phraseReinscription(restantes))
    + (restantes > 0 ? mail.button(`${mail.appUrl()}/ouvrir`, 'Revenir sur Chay') : ''));
  const texte = `Bonjour${nom ? ` ${nom}` : ''},\n\nVotre compte Chay n'a pas été utilisé depuis plus de ${JOURS_INACTIF} jours : `
    + `comme annoncé, il a été supprimé automatiquement avec ses données, conformément aux conditions d'utilisation.\n\n`
    + phraseReinscription(restantes) + (restantes > 0 ? `\n\n${mail.appUrl()}` : '');
  return { sujet, html, texte };
}

/** E-mail d'alerte, une semaine avant ; `nombre` = suppressions passées de cette adresse. */
function courrielAlerte(mail, nom, dateMs, joursSansOuvrir, nombre) {
  const quandFr = dateFr(dateMs);
  const apres = reinscriptionsRestantes((nombre || 0) + 1);
  const sujet = 'Votre compte Chay est inactif : suppression dans 7 jours';
  const regle = apres > 0
    ? `Après une suppression, vous pourriez encore créer un nouveau compte avec cette adresse (${apres} fois au plus : à la ${MAX_SUPPRESSIONS_ADRESSE}e suppression pour inactivité, l'adresse est bloquée définitivement).`
    : `Attention : ce serait la ${MAX_SUPPRESSIONS_ADRESSE}e suppression de cette adresse pour inactivité ; elle ne pourrait plus jamais créer de compte Chay.`;
  const html = mail.shell('Votre compte est inactif',
    mail.paragraph(`Bonjour${nom ? ` ${mail.escapeHtml(nom)}` : ''},`)
    + mail.paragraph(`Votre compte Chay n'a pas été utilisé depuis ${joursSansOuvrir} jours. Conformément aux conditions d'utilisation, la <strong>procédure automatique de suppression</strong> s'appliquera le <strong>${quandFr}</strong> : votre compte et ses données seront supprimés.`)
    + mail.paragraph('Pour garder votre compte, il vous suffit d\'ouvrir l\'application Chay avant cette date.')
    + mail.paragraph(regle)
    + mail.button(`${mail.appUrl()}/ouvrir`, 'Ouvrir Chay'));
  const texte = `Bonjour${nom ? ` ${nom}` : ''},\n\nVotre compte Chay n'a pas été utilisé depuis ${joursSansOuvrir} jours. `
    + `Conformément aux conditions d'utilisation, la procédure automatique de suppression s'appliquera le ${quandFr} : votre compte et ses données seront supprimés.\n\n`
    + `Pour garder votre compte, il vous suffit d'ouvrir l'application Chay avant cette date.\n\n${regle}\n\n${mail.appUrl()}/ouvrir`;
  return { sujet, html, texte };
}

/** Modèle d'annonce de la règle (Admin › Annonce par e-mail › « Modèle : comptes inactifs ») : texte modifiable. */
function modeleAnnonce() {
  const debut = dateFr(DEBUT);
  return {
    sujet: 'Chay : nouvelle règle pour les comptes inactifs',
    message: `Bonjour,\n\nLes conditions d'utilisation de l'application Chay évoluent : à partir du **${debut}**, un compte qui n'est pas utilisé pendant **${JOURS_INACTIF} jours** (application jamais ouverte) sera **supprimé automatiquement**, avec ses données.\n\n`
      + `Un **e-mail d'alerte** vous préviendra **une semaine avant** la suppression. Pour garder votre compte, il suffit d'ouvrir l'application Chay au moins une fois tous les ${JOURS_INACTIF} jours.\n\n`
      + `Après une suppression, vous pourrez créer un nouveau compte ; à la **${MAX_SUPPRESSIONS_ADRESSE}e suppression** pour inactivité, l'adresse e-mail est **bloquée définitivement**.`,
  };
}

function lireUtilisateur(r) {
  return {
    id: r.id, role: r.getString('role'), email: r.email(), nom: [r.getString('first_name'), r.getString('last_name')].filter(Boolean).join(' ') || r.getString('name') || '',
    derniere_activite: r.getString('derniere_activite'),
    alerte_inactivite: (() => { try { return r.getString('alerte_inactivite'); } catch (_) { return ''; } })(),
    created: r.getString('created'),
  };
}

/** Nombre de suppressions pour inactivité de cette adresse (0 si inconnue ou collection absente). */
function suppressionsAdresse(app, email) {
  try {
    const cle = cleAdresse(email, (x) => $security.sha256(x));
    if (!cle) return 0;
    const r = app.findFirstRecordByFilter('SuppressionsInactivite', 'cle = {:c}', { c: cle });
    return r ? r.getInt('nombre') : 0;
  } catch (_) {
    return 0;
  }
}

/** Ajoute une suppression à cette adresse ; renvoie le nouveau total. */
function noterSuppressionAdresse(app, email) {
  const cle = cleAdresse(email, (x) => $security.sha256(x));
  if (!cle) return 0;
  let r = null;
  try { r = app.findFirstRecordByFilter('SuppressionsInactivite', 'cle = {:c}', { c: cle }); } catch (_) { r = null; }
  if (!r) {
    r = new Record(app.findCollectionByNameOrId('SuppressionsInactivite'));
    r.set('cle', cle);
    r.set('nombre', 0);
  }
  r.set('nombre', r.getInt('nombre') + 1);
  r.set('derniere', new Date().toISOString().replace('T', ' '));
  app.save(r);
  return r.getInt('nombre');
}

/** Passage quotidien (PocketBase) : alertes à J-7, puis suppressions. `essai` : ne fait rien, compte seulement. */
function traiter(app, maintenant, essai) {
  const mail = require(`${__hooks}/lib/courriel.js`);
  const acc = require(`${__hooks}/lib/accounts.js`);
  const bilan = { actifs: 0, alertes: 0, supprimes: 0, a_supprimer: 0, erreurs: 0 };
  if (maintenant < DEBUT - JOURS_ALERTE * JOUR - JOUR) return Object.assign(bilan, { avant_debut: true });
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
    if (d === 'actif' || d === 'attendre' || d === 'alerte_envoyee') { bilan.actifs += 1; continue; }
    if (d === 'alerter') {
      if (essai) { bilan.alertes += 1; continue; }
      try {
        // Noté d'abord (une seule alerte par période), sans toucher au champ « updated ».
        app.db().newQuery('UPDATE users SET alerte_inactivite = {:d} WHERE id = {:id}')
          .bind({ d: new Date(maintenant).toISOString().replace('T', ' '), id: u.id }).execute();
        u.alerte_inactivite = new Date(maintenant).toISOString();
        const jours = Math.max(1, Math.floor((maintenant - reference(u)) / JOUR));
        const c = courrielAlerte(mail, u.nom, dateSuppression(u), jours, suppressionsAdresse(app, u.email));
        if (u.email) mail.trySend('inactivite_alerte', u.email, c.sujet, c.html, c.texte);
        bilan.alertes += 1;
      } catch (err) {
        bilan.erreurs += 1;
        app.logger().warn('[comptes_inactifs] alerte impossible', 'id', u.id, 'erreur', String(err));
      }
      continue;
    }
    if (d === 'supprimer') {
      bilan.a_supprimer += 1;
      if (essai || bilan.supprimes >= MAX_SUPPRESSIONS) continue;
      try {
        app.runInTransaction((tx) => acc.deleteAccount(tx, u.id, 'inactif'));
        bilan.supprimes += 1;
        let nombre = 1;
        try { nombre = noterSuppressionAdresse(app, u.email); } catch (err) {
          app.logger().warn('[comptes_inactifs] compteur d\'adresse impossible', 'erreur', String(err));
        }
        const c = courrielSuppression(mail, u.nom, nombre);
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
  JOUR, JOURS_INACTIF, JOURS_ALERTE, MAX_SUPPRESSIONS_ADRESSE, DEBUT, SUIVI, MAX_SUPPRESSIONS,
  reference, alerteValide, dateSuppression, decision, etat, reinscriptionsRestantes, cleAdresse,
  dateFr, courrielSuppression, courrielAlerte, modeleAnnonce, traiter, suppressionsAdresse, noterSuppressionAdresse,
};
