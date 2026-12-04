// 1.4.13 : section « En service » (StaffMember). Un admin peut associer une fiche à un compte (user_id) :
// « Chay » envoie alors un message à la personne pour lui demander si les membres peuvent la contacter
// depuis cette section. Elle seule choisit (disponibilite = « disponible » ou « indisponible ») ; tant qu'elle
// n'a pas répondu (« »), son profil reste caché. L'appli reconnaît ce message (src/lib/enService.js) et affiche
// dessous les deux boutons, toujours utilisables pour changer d'avis.

const MARQUE = 'la section « En service »';
const CHOIX = ['disponible', 'indisponible'];

function prenomDe(texte) {
  return String(texte || '').trim().split(/\s+/)[0] || '';
}

function texteDemande(prenom, role) {
  const p = prenomDe(prenom);
  const r = String(role || '').trim();
  return [
    `Shalom${p ? ` ${p}` : ''} ! 🕊️`,
    '',
    `Vous apparaissez désormais dans ${MARQUE} de l'application${r ? `, comme ${r}` : ''}.`,
    '',
    'Les membres peuvent-ils vous contacter depuis cette section ?',
    '• Disponible : en touchant votre nom, ils voient votre profil et peuvent vous écrire.',
    '• Pas disponible : votre nom reste affiché, mais pas votre profil.',
    '',
    "Vous pouvez changer d'avis à tout moment, ici.",
    "— L'équipe de l'Église Chay",
  ].join('\n');
}

/** Faut-il demander à la personne ? (un compte vient d'être associé ou remplacé) */
function compteChange(avant, apres) {
  const a = String(avant || '').trim();
  const b = String(apres || '').trim();
  return Boolean(b) && a !== b;
}

/** Corps de POST /api/fn/serviceDisponibilite : { disponible: true | false }. */
function lireChoix(body) {
  const d = body && body.disponible;
  if (d !== true && d !== false) return { ok: false, erreur: 'Choix manquant (disponible : oui ou non).' };
  return { ok: true, disponibilite: d ? 'disponible' : 'indisponible' };
}

/**
 * Le profil (user_id) d'une fiche se montre-t-il à ce lecteur ? Oui pour un admin, pour la personne elle-même,
 * et pour tous quand elle a choisi « disponible ».
 */
function profilVisible(fiche, lecteur) {
  if (!fiche || !fiche.user_id) return false;
  if (lecteur && (lecteur.role === 'admin' || lecteur.id === fiche.user_id)) return true;
  return fiche.disponibilite === 'disponible';
}

/** Envoie la demande (conversation Chay ↔ personne créée au besoin). Renvoie le message, ou null. */
function envoyerDemande(app, fn, conv, systeme, membre, role) {
  if (!systeme || !membre) return null;
  let message = null;
  app.runInTransaction((tx) => {
    let c = conv.findDirect(tx, systeme.id, membre.id);
    if (!c) {
      c = fn.newRecord(tx, 'Conversation', { type: 'direct', participant_ids: [systeme.id, membre.id], created_by_id: systeme.id });
      tx.save(c);
    }
    message = fn.newRecord(tx, 'Message', {
      conversation_id: c.id,
      participant_ids: [systeme.id, membre.id],
      sender_id: systeme.id,
      sender_name: 'Chay',
      text: texteDemande(membre.getString('first_name'), role),
      image_url: '',
      reply_to_id: '',
      read_by: [systeme.id],
      created_by_id: systeme.id,
    });
    tx.save(message);
    try { c.set('last_message_at', new DateTime()); tx.save(c); } catch (_) { /* champ absent : sans effet */ }
  });
  return message;
}

// ── Appelées par en_service.pb.js (les handlers du JSVM ne voient pas les fonctions du haut de leur fichier) ──

/** Avant l'enregistrement d'une fiche : un compte associé ou retiré remet le choix à zéro. Renvoie « compte changé ». */
function avantSauvegarde(e) {
  const avant = e.record.isNew() ? '' : e.record.original().getString('user_id');
  const change = compteChange(avant, e.record.getString('user_id'));
  if (change || !e.record.getString('user_id')) e.record.set('disponibilite', '');
  return change;
}

/** Après l'enregistrement : « Chay » écrit à la personne (push comme un message). Un échec n'annule rien. */
function apresSauvegarde(app, e, change) {
  if (!change) return;
  try {
    const membre = app.findRecordById('users', e.record.getString('user_id'));
    const systeme = require(`${__hooks}/lib/signalements.js`).compteSysteme(app);
    const message = envoyerDemande(app, require(`${__hooks}/lib/fn.js`), require(`${__hooks}/lib/conversations.js`), systeme, membre, e.record.getString('role'));
    if (message) require(`${__hooks}/lib/notifications.js`).messagePush(message);
  } catch (_) {
    app.logger().error('[enService] message à la personne impossible', 'fiche', e.record.id);
  }
}

function fichesDe(app, userId) {
  return app.findRecordsByFilter('StaffMember', 'user_id = {:u}', 'order', 20, 0, { u: userId });
}

function resume(fiches) {
  return {
    fiches: fiches.map((f) => ({ id: f.id, name: f.getString('name'), role: f.getString('role') })),
    disponibilite: fiches.length ? fiches[0].getString('disponibilite') : '',
  };
}

module.exports = { MARQUE, CHOIX, texteDemande, compteChange, lireChoix, profilVisible, envoyerDemande, avantSauvegarde, apresSauvegarde, fichesDe, resume };
