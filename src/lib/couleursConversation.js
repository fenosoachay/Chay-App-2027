// 1.4.25 (lot D) — Couleur des bulles d'une conversation, choisie par un membre et la même pour tous (comme le thème
// de Messenger). Clés identiques au serveur (pocketbase/pb_hooks/lib/messageriePlus.js) ; "" ou inconnue = Chay.
export const COULEURS = [
  { cle: "chay", nom: "Chay", fond: null },
  { cle: "bleu", nom: "Bleu", fond: "linear-gradient(135deg, #3B82F6, #1D4ED8)" },
  { cle: "vert", nom: "Vert", fond: "linear-gradient(135deg, #22C55E, #15803D)" },
  { cle: "rouge", nom: "Rouge", fond: "linear-gradient(135deg, #EF4444, #B91C1C)" },
  { cle: "violet", nom: "Violet", fond: "linear-gradient(135deg, #A855F7, #6D28D9)" },
  { cle: "orange", nom: "Orange", fond: "linear-gradient(135deg, #F97316, #C2410C)" },
  { cle: "rose", nom: "Rose", fond: "linear-gradient(135deg, #EC4899, #BE185D)" },
];

/** Style des bulles « moi » pour la couleur `cle` (undefined = dégradé Chay de la classe brand-gradient). */
export function styleBulle(cle) {
  const c = COULEURS.find((x) => x.cle === cle);
  return c && c.fond ? { backgroundImage: c.fond } : undefined;
}

export const cleCouleur = (cle) => (COULEURS.some((x) => x.cle === cle) ? cle : "chay");
