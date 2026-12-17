// 1.4.22 (lot 3) — Journal des groupes : chaque action importante devient un « événement » dans la conversation
// (Message.evenement), affiché à part, enregistré par le serveur et signé par le compte système (personne ne peut
// le modifier ni le supprimer). Règles pures testées : pocketbase/tests/journalGroupe.test.mjs.

const ACTIONS = ['creation', 'ajout', 'retrait', 'depart', 'nom', 'photo', 'description', 'admin', 'suppression'];

const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);

/** Événements correspondant au passage d'une conversation de groupe de `avant` à `apres`, fait par `acteur`. */
function changements(avant, apres, acteur) {
  const out = [];
  if (!avant || !apres || String(apres.type || avant.type) !== 'group') return out;
  const a = ids(avant.participant_ids);
  const b = ids(apres.participant_ids);
  const ajoutes = b.filter((x) => a.indexOf(x) === -1);
  const retires = a.filter((x) => b.indexOf(x) === -1);
  if (ajoutes.length) out.push({ action: 'ajout', acteur, cibles: ajoutes });
  if (retires.indexOf(acteur) !== -1) out.push({ action: 'depart', acteur, cibles: [acteur] });
  const autres = retires.filter((x) => x !== acteur);
  if (autres.length) out.push({ action: 'retrait', acteur, cibles: autres });
  if (String(avant.name || '') !== String(apres.name || '') && String(apres.name || '').trim()) {
    out.push({ action: 'nom', acteur, valeur: String(apres.name).trim().slice(0, 120), ancien: String(avant.name || '').slice(0, 120) });
  }
  if (String(avant.photo_url || '') !== String(apres.photo_url || '')) out.push({ action: 'photo', acteur });
  if (String(avant.description || '') !== String(apres.description || '')) out.push({ action: 'description', acteur });
  if (String(avant.admin_id || '') !== String(apres.admin_id || '') && apres.admin_id) {
    out.push({ action: 'admin', acteur, cibles: [String(apres.admin_id)] });
  }
  return out;
}

function liste(noms) {
  if (noms.length <= 1) return noms[0] || '';
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`;
}

/** Texte de l'événement (aperçu dans la liste, anciennes versions de l'app). `nomDe(id)` : nom affiché. */
function texte(ev, nomDe) {
  const qui = nomDe(ev.acteur) || 'Un membre';
  const cibles = liste((ev.cibles || []).map((id) => nomDe(id) || 'un membre'));
  switch (ev.action) {
    case 'creation': return ev.valeur ? `${qui} a créé le groupe « ${ev.valeur} »` : `${qui} a créé le groupe`;
    case 'ajout': return `${qui} a ajouté ${cibles} au groupe`;
    case 'retrait': return `${qui} a retiré ${cibles} du groupe`;
    case 'depart': return `${qui} a quitté le groupe`;
    case 'nom': return `${qui} a renommé le groupe « ${ev.valeur} »`;
    case 'photo': return `${qui} a changé la photo du groupe`;
    case 'description': return `${qui} a modifié la description du groupe`;
    case 'admin': return `${cibles} est maintenant administrateur du groupe`;
    case 'suppression': return `${qui} a supprimé le groupe`;
    default: return `${qui} a modifié le groupe`;
  }
}

/**
 * Écrit les événements dans la conversation (une ligne Message par événement). Destinataires : les membres actuels
 * + les personnes retirées (elles voient pourquoi elles ne sont plus dans le groupe).
 */
function ecrire(app, conv, evenements, nomDe) {
  if (!evenements || !evenements.length) return 0;
  const systeme = require(`${__hooks}/lib/signalements.js`).compteSysteme(app);
  const fn = require(`${__hooks}/lib/fn.js`);
  const membres = ids(conv.get('participant_ids'));
  let n = 0;
  for (const ev of evenements) {
    if (ACTIONS.indexOf(ev.action) === -1) continue;
    const dest = membres.concat(ids(ev.cibles).filter((x) => membres.indexOf(x) === -1));
    if (ev.acteur && dest.indexOf(ev.acteur) === -1) dest.push(ev.acteur);
    const rec = fn.newRecord(app, 'Message', {
      conversation_id: conv.id,
      participant_ids: dest,
      sender_id: systeme.id,
      sender_name: 'Chay',
      text: texte(ev, nomDe),
      image_url: '',
      reply_to_id: '',
      read_by: [systeme.id, ev.acteur].filter(Boolean),
      created_by_id: systeme.id,
      evenement: Object.assign({}, ev, { at: new Date().toISOString() }),
    });
    app.save(rec);
    n += 1;
  }
  return n;
}

/**
 * 1.4.31 : « Prénom a supprimé un message », à la place du message supprimé (même date, donc même position dans la
 * conversation). Signé par le compte système, déjà lu par tout le monde, sans notification.
 */
function ecrireSuppression(app, conv, acteur, quand) {
  const systeme = require(`${__hooks}/lib/signalements.js`).compteSysteme(app);
  const fn = require(`${__hooks}/lib/fn.js`);
  const membres = ids(conv.get('participant_ids'));
  if (acteur && membres.indexOf(acteur) === -1) membres.push(acteur);
  const valeurs = {
    conversation_id: conv.id,
    participant_ids: membres,
    sender_id: systeme.id,
    sender_name: 'Chay',
    text: `${prenomMembre(app, acteur) || 'Un membre'} a supprimé un message`,
    image_url: '',
    reply_to_id: '',
    read_by: [systeme.id].concat(membres),
    created_by_id: systeme.id,
    evenement: { action: 'message_supprime', acteur, at: new Date().toISOString() },
  };
  if (quand) valeurs.base44_created_date = quand;
  const rec = fn.newRecord(app, 'Message', valeurs);
  app.save(rec);
  return rec;
}

/** Prénom d'un membre (sinon son nom affiché). */
function prenomMembre(app, id) {
  if (!id) return '';
  try {
    const u = app.findRecordById('users', id);
    return u.getString('first_name').trim() || nomMembre(app, id);
  } catch (_) {
    return '';
  }
}

/** Nom affiché d'un membre (prénom + nom, sinon « Membre »). */
function nomMembre(app, id) {
  if (!id) return '';
  try {
    const u = app.findRecordById('users', id);
    return [u.getString('first_name'), u.getString('last_name')].map((x) => x.trim()).filter(Boolean).join(' ') || u.getString('name') || 'Membre';
  } catch (_) {
    return 'Membre';
  }
}

/** Nouvel administrateur quand l'admin quitte le groupe : le premier membre restant. */
function successeur(membres, partant) {
  return ids(membres).find((x) => x !== partant) || '';
}

/** « Supprimer pour moi » : { uid: date } ; la conversation réapparaît si un message plus récent arrive. */
function masquer(masques, uid, quand) {
  const m = masques && typeof masques === 'object' && !Array.isArray(masques) ? Object.assign({}, masques) : {};
  m[uid] = quand;
  return m;
}

module.exports = { ACTIONS, changements, texte, ecrire, ecrireSuppression, prenomMembre, nomMembre, successeur, masquer };
