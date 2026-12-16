// 1.4.18 — Appels audio / vidéo dans Messages (LiveKit sur rtc.chay.fr), façon Messenger. Fonctions pures
// (testées) : textes, statuts de fin, jeton d'accès LiveKit, délais. Les routes sont dans appels.pb.js.
// Statuts : sonne, en_cours (actifs) ; termine, manque (sans réponse), annule (l'appelant a raccroché avant la
// réponse), refuse, occupe (la personne était déjà dans un appel et n'a pas pris le 2e).

const TYPES = ['audio', 'video'];
const ACTIFS = ['sonne', 'en_cours'];
const STATUTS = ['sonne', 'en_cours', 'termine', 'manque', 'annule', 'refuse', 'occupe'];
const SONNERIE_MS = 50 * 1000; // sans réponse au bout de 50 s : appel manqué
// 1.4.28 : appels de 10 h possibles. Le garde-fou passe de 4 h à 12 h (les appels abandonnés sont clos par le
// webhook LiveKit depuis la 1.4.25) ; le jeton de la salle vaut 12 h, pour pouvoir se reconnecter après une coupure.
const DUREE_MAX_MS = 12 * 3600 * 1000; // garde-fou : un appel oublié est clos après 12 h
const JETON_S = 12 * 3600; // durée de validité du jeton LiveKit (entrée et reconnexion dans la salle)

/** « 4 min », « 35 s », « 1 h 05 ». */
function duree(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/**
 * Texte du message laissé dans la conversation (aperçus, notifications). La carte de l'app (Message.appel)
 * adapte ensuite le titre à celui qui la lit (« Appel manqué » / « Pas de réponse »…).
 */
function resume(type, statut, dureeSec) {
  const nom = type === 'video' ? '🎥 Appel vidéo' : '📞 Appel vocal';
  if (statut === 'manque' || statut === 'annule' || statut === 'occupe') return `${nom} manqué`;
  if (statut === 'refuse') return `${nom} refusé`;
  return `${nom} · ${duree(dureeSec)}`;
}

/** Statut de fin : un appel jamais décroché n'est pas « terminé » (plus de « Appel vocal · 0 s »). */
function statutFin(demande, decroche, parInitiateur) {
  if (demande === 'refuse' || demande === 'occupe') return demande;
  if (decroche) return 'termine';
  if (demande === 'manque') return 'manque';
  return parInitiateur ? 'annule' : 'manque';
}

/** Contenu du jeton LiveKit (signé HS256 avec le secret par $security.createJWT). */
function contenuJeton(cle, userId, nom, salle) {
  return {
    iss: cle,
    sub: userId,
    name: String(nom || 'Membre').slice(0, 80),
    video: { room: salle, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
  };
}

/** Nom affiché d'un utilisateur (prénom nom, sinon name). */
function nomDe(u) {
  const get = (k) => (u && typeof u.getString === 'function' ? u.getString(k) : (u && u[k]) || '');
  return [get('first_name'), get('last_name')].filter(Boolean).join(' ') || get('name') || 'Membre';
}

/** true si l'appel qui sonne depuis `debutMs` doit être déclaré manqué à `maintenant`. */
const sonneTropLongtemps = (debutMs, maintenant) => maintenant - debutMs > SONNERIE_MS;

// ── Côté serveur seulement ($app, $security, $os : globaux de PocketBase) ───────────────────────

/** { url, token } pour entrer dans la salle de l'appel, ou null si LiveKit n'est pas réglé. */
function acces(user, salle) {
  const cle = String($os.getenv('LIVEKIT_API_KEY') || '');
  const secret = String($os.getenv('LIVEKIT_API_SECRET') || '');
  const url = String($os.getenv('LIVEKIT_URL') || '');
  if (!cle || !secret || !url) return null;
  return { url, token: $security.createJWT(contenuJeton(cle, user.id, nomDe(user), salle), secret, JETON_S) };
}

/** Appels actifs (qui sonnent ou en cours) où `uid` est présent, hors `saufId`. */
function occupe(uid, saufId) {
  try {
    const rows = $app.findRecordsByFilter('Appel', "(statut = 'sonne' || statut = 'en_cours') && presents ~ {:u}", '-created', 10, 0, { u: `"${uid}"` });
    return rows.some((r) => r.id !== saufId && (JSON.parse(JSON.stringify(r)).presents || []).indexOf(uid) !== -1);
  } catch (_) {
    return false;
  }
}

/** Les téléphones de `ids` arrêtent de sonner pour cet appel (notification plein écran retirée). */
function finSonnerie(ids, appelId) {
  if (!ids || !ids.length) return;
  try {
    require(`${__hooks}/lib/push.js`).sendToUsers(ids, { title: 'Chay', body: '', canal: 'appel_fin', appel_id: appelId }, 'appelFin');
  } catch (_) {
    $app.logger().warn('[appels] fin de sonnerie non envoyée');
  }
}

/**
 * Clôt l'appel et laisse une carte d'appel dans la conversation (Message.appel : type, statut, durée).
 * `demande` : termine / manque / refuse / occupe ; `parInitiateur` : c'est l'appelant qui raccroche. Idempotent.
 */
function clore(appel, demande, parInitiateur) {
  const p = JSON.parse(JSON.stringify(appel));
  if (ACTIFS.indexOf(p.statut) === -1) return;
  const fin = new Date();
  const debut = p.debut ? new Date(String(p.debut).replace(' ', 'T')) : null;
  const final = statutFin(demande, !!debut, !!parInitiateur);
  const dureeSec = debut ? Math.max(0, Math.round((fin.getTime() - debut.getTime()) / 1000)) : 0;
  appel.set('statut', final);
  appel.set('fin', fin.toISOString());
  appel.set('presents', []);
  $app.save(appel);
  oublierEtats(p);
  finSonnerie((p.participant_ids || []).filter((id) => id !== p.initiateur_id), p.id);
  try {
    const initiateur = $app.findRecordById('users', p.initiateur_id);
    const message = new Record($app.findCollectionByNameOrId('Message'));
    const valeurs = {
      conversation_id: p.conversation_id,
      participant_ids: p.participant_ids || [],
      sender_id: p.initiateur_id,
      sender_name: nomDe(initiateur),
      text: resume(p.type, final, dureeSec),
      appel: { appel_id: p.id, type: p.type, statut: final, duree: dureeSec, groupe: !!p.groupe },
      read_by: [p.initiateur_id],
      created_by_id: p.initiateur_id,
    };
    for (const k of Object.keys(valeurs)) message.set(k, valeurs[k]);
    $app.save(message);
    // Appel manqué : les autres sont prévenus comme pour un message (notification + push).
    if (final === 'manque' || final === 'annule' || final === 'occupe') require(`${__hooks}/lib/notifications.js`).messagePush(message);
  } catch (_) {
    $app.logger().warn('[appels] message de fin non enregistré');
  }
}

/**
 * 1.4.22 (lot 2) — Invitations pendant un appel de groupe : membres de la conversation pas encore dans l'appel.
 * `invites` = [{ id, par, at }] ; renvoie la nouvelle liste et les ids réellement invités (max 20 par appel).
 */
const INVITATION_MS = 60 * 1000;
function inviter(p, callerId, ids, maintenant) {
  const presents = p.presents || [];
  const membres = p.participant_ids || [];
  const avant = Array.isArray(p.invites) ? p.invites : [];
  const recents = avant.filter((x) => x && maintenant - Number(x.at || 0) < INVITATION_MS);
  const nouveaux = [];
  for (const id of ids || []) {
    if (typeof id !== 'string' || !id || id === callerId) continue;
    if (membres.indexOf(id) === -1 || presents.indexOf(id) !== -1) continue;
    if (recents.some((x) => x.id === id) || nouveaux.indexOf(id) !== -1) continue;
    nouveaux.push(id);
  }
  const liste = recents.filter((x) => nouveaux.indexOf(x.id) === -1)
    .concat(nouveaux.map((id) => ({ id, par: callerId, at: maintenant })))
    .slice(-20);
  return { invites: liste, nouveaux };
}

/** 1.4.22 (lot 2) — « Supprimer de mon historique » : liste des personnes qui ne voient plus l'appel. */
function masquer(p, uid) {
  const l = Array.isArray(p.masque_pour) ? p.masque_pour.slice() : [];
  if (l.indexOf(uid) === -1) l.push(uid);
  return l;
}

// ── 1.4.25 (lot A) : connexion réelle, départ, webhook LiveKit ────────────────────────────────────

/**
 * Le membre `uid` est réellement connecté à la salle (confirmé par son app ou par LiveKit) : il est présent, et un
 * appel qui sonnait passe « en cours » (la durée part de là). Idempotent.
 */
function connecte(appel, uid) {
  const p = JSON.parse(JSON.stringify(appel));
  if (ACTIFS.indexOf(p.statut) === -1 || (p.participant_ids || []).indexOf(uid) === -1) return;
  const presents = p.presents || [];
  let change = false;
  if (presents.indexOf(uid) === -1) { appel.set('presents', presents.concat([uid])); change = true; }
  const decroche = p.statut === 'sonne' && uid !== p.initiateur_id;
  if (decroche) { appel.set('statut', 'en_cours'); appel.set('debut', new Date().toISOString()); change = true; }
  if (change) $app.save(appel);
  // 1 à 1 : décroché -> la sonnerie s'arrête sur les autres téléphones de la personne.
  if (decroche && !p.groupe) finSonnerie([uid], p.id);
}

/**
 * Le membre `uid` quitte l'appel. 1 à 1 : l'appel se termine. Groupe : il se termine quand il reste moins de
 * 2 personnes (ou personne, si ça sonnait encore). `raison` 'sans_reponse' : l'appelant arrête au bout de la sonnerie
 * (appel 1 à 1 qui sonne encore) -> « manqué » tout de suite, sans attendre la tâche minute.
 */
function quitter(appel, uid, raison) {
  const p = JSON.parse(JSON.stringify(appel));
  if (ACTIFS.indexOf(p.statut) === -1) return;
  if (raison === 'sans_reponse' && !p.groupe && p.statut === 'sonne' && uid === p.initiateur_id) {
    clore(appel, 'manque', true);
    return;
  }
  const restants = (p.presents || []).filter((x) => x !== uid);
  const fini = !p.groupe || restants.length === 0 || (p.statut === 'en_cours' && restants.length < 2);
  if (fini) clore(appel, 'termine', uid === p.initiateur_id);
  else if (restants.length !== (p.presents || []).length) { appel.set('presents', restants); $app.save(appel); }
}

const lk = () => require(`${__hooks}/lib/livekitWebhook.js`);
function lireEtat(appelId, uid) {
  try { const v = $app.store().get(lk().cleEtat(appelId, uid)); return v ? JSON.parse(v) : null; } catch (_) { return null; }
}
function ecrireEtat(appelId, uid, v) {
  try {
    if (v) $app.store().set(lk().cleEtat(appelId, uid), JSON.stringify(v));
    else $app.store().remove(lk().cleEtat(appelId, uid));
  } catch (_) { /* état en mémoire seulement */ }
}
/** Appel terminé : on oublie l'état LiveKit de ses membres. */
function oublierEtats(p) {
  for (const uid of p.participant_ids || []) ecrireEtat(p.id, uid, null);
}

/** Applique un événement du webhook LiveKit ({ type, salle, uid, sid } : voir livekitWebhook.decision). */
function evenementLivekit(d, maintenant) {
  let appel = null;
  try { appel = $app.findRecordById('Appel', d.salle); } catch (_) { appel = null; }
  if (!appel) return;
  const p = JSON.parse(JSON.stringify(appel));
  if (ACTIFS.indexOf(p.statut) === -1) return;
  // Salle vide fermée par LiveKit (plus personne depuis 20 s) : l'appel est fini.
  if (d.type === 'fin') { clore(appel, 'termine', false); return; }
  if ((p.participant_ids || []).indexOf(d.uid) === -1) return;
  if (d.type === 'rejoint') {
    ecrireEtat(p.id, d.uid, lk().apresRejoint(d.sid));
    connecte(appel, d.uid);
  } else if (d.type === 'parti') {
    const suivant = lk().apresParti(lireEtat(p.id, d.uid), d.sid, maintenant);
    if (suivant) ecrireEtat(p.id, d.uid, suivant);
  }
}

/** Tâche minute : départs confirmés (pas revenu depuis 20 s) -> le membre quitte l'appel. */
function appliquerDeparts(appel, maintenant) {
  const p = JSON.parse(JSON.stringify(appel));
  for (const uid of p.participant_ids || []) {
    if (ACTIFS.indexOf(JSON.parse(JSON.stringify(appel)).statut) === -1) return;
    if (!lk().departConfirme(lireEtat(p.id, uid), maintenant)) continue;
    ecrireEtat(p.id, uid, null);
    quitter(appel, uid, '');
  }
}

module.exports = { connecte, quitter, evenementLivekit, appliquerDeparts, inviter, masquer, INVITATION_MS, acces, clore, occupe, finSonnerie, TYPES, ACTIFS, STATUTS, SONNERIE_MS, DUREE_MAX_MS, JETON_S, duree, resume, statutFin, contenuJeton, nomDe, sonneTropLongtemps };
