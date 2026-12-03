// 1.4.9 : message de bienvenue de « Chay » (texte écrit par pocketbase/pb_hooks/lib/bienvenue.js).
// Reconnu à sa première ligne « Shalom … » suivie de la phrase en malgache : l'appli ajoute alors les boutons.
export const DEBUT_MALGACHE = "Tongasoa eto amin'ny Application an'ny Fiangonana Chay.";

export function estBienvenue(texte) {
  const t = String(texte || "");
  return t.startsWith("Shalom") && t.includes(DEBUT_MALGACHE);
}
