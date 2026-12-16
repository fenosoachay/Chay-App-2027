// 1.4.25 (lot C) — Calculs du geste « glisser pour répondre » (purs, testés). Utilisés par
// components/messages/glisserRepondre.js.

export const SEUIL_REPONSE = 56; // px
const MAX = 84;

/** Décalage affiché pour un glissement de `dx` px (résistance après le seuil). */
export function decalage(dx) {
  if (!(dx > 0)) return 0;
  return dx < SEUIL_REPONSE ? dx : Math.min(MAX, SEUIL_REPONSE + (dx - SEUIL_REPONSE) * 0.35);
}

/** Sens du geste une fois le doigt parti de 12 px : "h" (vers la droite), "v" (défilement) ou null. */
export function sensDuGeste(dx, dy) {
  if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) return dx > 0 ? "h" : "autre";
  if (Math.abs(dy) > 12 || Math.abs(dx) > 12) return "v";
  return null;
}

