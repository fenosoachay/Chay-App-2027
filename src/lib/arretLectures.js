// 1.4.8 : à la déconnexion, toute lecture s'arrête (musique, radio, vidéo), aussi le lecteur Android (ExoPlayer),
// qui continuait à jouer en arrière-plan après le retour à l'accueil invité.
import { isAndroidExoPlayerAvailable, stopAndroidExoPlayer } from "@/lib/androidExoPlayer";

export const EVENEMENT_ARRET = "chay:arret-lectures";

export function arreterToutesLectures() {
  try { window.dispatchEvent(new Event(EVENEMENT_ARRET)); } catch { /* ignoré */ }
  try {
    document.querySelectorAll("audio, video").forEach((m) => { try { m.pause(); } catch { /* ignoré */ } });
  } catch { /* ignoré */ }
  if (isAndroidExoPlayerAvailable()) stopAndroidExoPlayer().catch(() => {});
}
