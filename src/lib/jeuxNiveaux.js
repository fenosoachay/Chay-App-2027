// 1.4.33 — Outils communs aux jeux enfants à 9 niveaux (Labyrinthe, Points à relier, Relie, Différences) :
// 3 âges × 3 niveaux, ouverts l'un après l'autre ; 1 à 3 étoiles ; points (5 + 2 × niveau) × étoiles (même calcul
// sur le serveur : pocketbase/pb_hooks/lib/scores.js › pointsNiveaux9). Pur : testé par jeuxNiveaux.test.js.

export const NB_NIVEAUX = 9;
export const AGES = [
  { id: "petits", titre: "3-4 ans", niveaux: [1, 2, 3] },
  { id: "moyens", titre: "5-6 ans", niveaux: [4, 5, 6] },
  { id: "grands", titre: "7 ans et +", niveaux: [7, 8, 9] },
];

/** Âge (0, 1 ou 2) d'un niveau 1 à 9. */
export const ageDe = (niveau) => Math.min(2, Math.max(0, Math.floor((niveau - 1) / 3)));

/** Progrès après une victoire : niveau suivant ouvert, meilleures étoiles gardées. */
export function progresApres(progres, niveau, etoiles) {
  const p = { niveau: 1, etoiles: {}, ...(progres || {}) };
  const meilleur = Math.max(p.etoiles?.[niveau] || 0, etoiles);
  return { niveau: Math.min(NB_NIVEAUX, Math.max(p.niveau, niveau + 1)), etoiles: { ...p.etoiles, [niveau]: meilleur } };
}

export function pointsNiveau(niveau, etoiles) {
  const n = Math.floor(Number(niveau));
  const e = Math.floor(Number(etoiles));
  return n >= 1 && n <= NB_NIVEAUX && e >= 1 && e <= 3 ? (5 + 2 * n) * e : 0;
}

/** Étoiles selon les erreurs (et les aides) : 0-1 -> 3, 2-3 -> 2, plus -> 1. */
export const etoilesErreurs = (erreurs) => (erreurs <= 1 ? 3 : erreurs <= 3 ? 2 : 1);

/** Hasard reproductible (même graine = même partie). */
export function hasard(graine) {
  let a = (Math.floor(Number(graine)) || 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function melanger(liste, alea) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i -= 1) {
    const j = Math.floor(alea() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}
