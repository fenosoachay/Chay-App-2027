// 1.4.19 — Appels audio / vidéo dans Messages (LiveKit sur rtc.chay.fr). Fonctions pures (testées) :
// textes, jeton d'accès LiveKit, délais. Les routes sont dans appels.pb.js.

const TYPES = ['audio', 'video'];
const ACTIFS = ['sonne', 'en_cours'];
const SONNERIE_MS = 50 * 1000; // sans réponse au bout de 50 s : appel manqué
const DUREE_MAX_MS = 4 * 3600 * 1000; // garde-fou : un appel oublié est clos après 4 h
const JETON_S = 6 * 3600; // durée de validité du jeton LiveKit (entrée dans la salle)

/** « 4 min », « 35 s », « 1 h 05 ». */
function duree(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Texte du message laissé dans la conversation à la fin de l'appel. */
function resume(type, statut, dureeSec) {
  const nom = type === 'video' ? '🎥 Appel vidéo' : '📞 Appel vocal';
  if (statut === 'manque') return `${nom} manqué`;
  if (statut === 'refuse') return `${nom} refusé`;
  return `${nom} · ${duree(dureeSec)}`;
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

/** { url, token } pour entrer dans la salle de l'appel, ou erreur si LiveKit n'est pas réglé. */
function acces(user, salle) {
  const cle = String($os.getenv('LIVEKIT_API_KEY') || '');
  const secret = String($os.getenv('LIVEKIT_API_SECRET') || '');
  const url = String($os.getenv('LIVEKIT_URL') || '');
  if (!cle || !secret || !url) return null;
  return { url, token: $security.createJWT(contenuJeton(cle, user.id, nomDe(user), salle), secret, JETON_S) };
}

/** Clôt l'appel (termine / manque / refuse) et laisse un message dans la conversation. Idempotent. */
function clore(appel, statut) {
  const p = JSON.parse(JSON.stringify(appel));
  if (ACTIFS.indexOf(p.statut) === -1) return;
  const fin = new Date();
  const debut = p.debut ? new Date(String(p.debut).replace(' ', 'T')) : null;
  const final = statut === 'termine' && !debut ? 'manque' : statut;
  appel.set('statut', final);
  appel.set('fin', fin.toISOString());
  appel.set('presents', []);
  $app.save(appel);
  try {
    const initiateur = $app.findRecordById('users', p.initiateur_id);
    const message = new Record($app.findCollectionByNameOrId('Message'));
    const valeurs = {
      conversation_id: p.conversation_id,
      participant_ids: p.participant_ids || [],
      sender_id: p.initiateur_id,
      sender_name: nomDe(initiateur),
      text: resume(p.type, final, debut ? (fin.getTime() - debut.getTime()) / 1000 : 0),
      read_by: [p.initiateur_id],
      created_by_id: p.initiateur_id,
    };
    for (const k of Object.keys(valeurs)) message.set(k, valeurs[k]);
    $app.save(message);
    // Appel manqué : les autres sont prévenus comme pour un message (notification + push).
    if (final === 'manque') require(`${__hooks}/lib/notifications.js`).messagePush(message);
  } catch (_) {
    $app.logger().warn('[appels] message de fin non enregistré');
  }
}

module.exports = { acces, clore, TYPES, ACTIFS, SONNERIE_MS, DUREE_MAX_MS, JETON_S, duree, resume, contenuJeton, nomDe, sonneTropLongtemps };
