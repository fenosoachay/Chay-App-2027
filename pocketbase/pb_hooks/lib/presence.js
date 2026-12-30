// 1.4.35 : présence (« en ligne ») à l'heure du SERVEUR. Logique pure, testée (tests/presence.test.mjs).
// L'app envoie last_seen_at avec l'heure du téléphone ; une horloge fausse de quelques minutes faisait paraître un
// membre hors ligne (ou en ligne trop longtemps). Le serveur remplace cette heure par la sienne.

/** Heure serveur au format accepté par PocketBase (ISO 8601, UTC). */
function heureServeur(maintenant) {
  return new Date(maintenant === undefined ? Date.now() : maintenant).toISOString();
}

/** Faut-il recopier l'heure sur un profil en double ? (plus ancienne que la nouvelle, ou vide) */
function doublonEnRetard(valeurDoublon, nouvelle) {
  const a = new Date(String(valeurDoublon || '').replace(' ', 'T')).getTime();
  const b = new Date(String(nouvelle || '').replace(' ', 'T')).getTime();
  if (!Number.isFinite(b)) return false;
  return !Number.isFinite(a) || a < b;
}

module.exports = { heureServeur, doublonEnRetard };
