// 1.4.8 : contenu ouvert en plein écran depuis une notification (vidéo TikTok, YouTube, photo de la Galerie) :
// le tour de l'écran clignote en or quelques secondes (EcranBrille.jsx), comme le bord des fenêtres.
export const EVENEMENT_ECRAN_BRILLE = "chay:ecran-brille";

export function faireBrillerEcran() {
  try { window.dispatchEvent(new Event(EVENEMENT_ECRAN_BRILLE)); } catch { /* ignoré */ }
}
