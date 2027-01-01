// 1.4.37 : interrupteur « Non-stop » en haut de chaque playlist de musique et de « Votre Playlist », réglé par chaque
// utilisateur (retenu sur l'appareil, par playlist) ; désactivé par défaut.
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


// ── 1.4.37 : choix de l'utilisateur, par playlist ───────────────────────────────────────────────────────────
const CLE_STOCKAGE = "chay-non-stop";
export const EVENEMENT_NON_STOP = "chay-non-stop";

/** Clé du réglage : « favoris » (Votre Playlist) ou « playlist:<id> » ; null si la file n'est pas concernée. */
export function cleNonStop(piste) {
  if (piste?.origine === "favoris") return "favoris";
  if (piste?.origine === "playlist" && piste.playlist_id) return `playlist:${piste.playlist_id}`;
  return null;
}

function lireTout() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_STOCKAGE) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** Non-stop activé pour cette clé ? (désactivé par défaut) */
export const lireNonStop = (cle) => Boolean(cle && lireTout()[cle] === true);

/** Active / désactive, et prévient le lecteur (événement). */
export function ecrireNonStop(cle, actif) {
  if (!cle) return;
  const tout = lireTout();
  if (actif) tout[cle] = true;
  else delete tout[cle];
  try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(tout)); } catch { /* stockage plein ou refusé */ }
  try { window.dispatchEvent(new CustomEvent(EVENEMENT_NON_STOP, { detail: { cle, actif } })); } catch { /* hors navigateur */ }
}

/** Le titre en cours est-il lu en non-stop ? (file concernée ET interrupteur activé par l'utilisateur) */
export const nonStopActif = (piste) => estNonStop(piste?.origine) && lireNonStop(cleNonStop(piste));
