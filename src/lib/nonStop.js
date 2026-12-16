// Lecture non-stop (1.4.25 : toujours active, plus d'interrupteur) : dans « Votre Playlist » et dans chaque playlist
// et sous-playlist de musique, les titres s'enchaînent (le titre baisse pendant ses 5 dernières secondes ; 3 s avant
// la fin, le suivant démarre à plein volume) et la playlist recommence au début après le dernier titre.
// Les prédications et les autres lectures (Bible audio, classement…) gardent la lecture normale.

export const DUREE_FONDU_S = 5; // baisse du titre qui se termine (1.4.21)
export const CHEVAUCHEMENT_S = 3; // le titre suivant démarre 3 s avant la fin, à plein volume (1.4.21)

/** Files de lecture concernées : Votre Playlist (« favoris ») et les playlists de musique (« playlist »). */
export const ORIGINES_NON_STOP = ["favoris", "playlist"];
export const estNonStop = (origine) => ORIGINES_NON_STOP.includes(origine);

/** Fondu à lancer ? (titre non-stop, assez long, dans ses 5 dernières secondes). */
export function doitFondre({ origine, temps, duree, fonduEnCours }) {
  if (!estNonStop(origine) || fonduEnCours) return false;
  if (!(duree > DUREE_FONDU_S * 2)) return false;
  const reste = duree - temps;
  return reste <= DUREE_FONDU_S && reste > 0.3;
}
