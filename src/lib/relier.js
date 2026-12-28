// 1.4.33 — Relie par des flèches (Chay Enfants › Jeux) : relier chaque élément de gauche à son partenaire de droite.
// 3-4 ans : chiffre ↔ points (3 ↔ •••) ; 5-6 ans : chiffre ↔ mot (3 ↔ trois) ; 7 ans et + : image ↔ première lettre.
// 3, 4 puis 5 paires par âge. Pur : testé par relier.test.js.
import { ageDe, hasard, melanger } from "./jeuxNiveaux.js";

export const MOTS_NOMBRES = ["un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];
// Première lettre toutes différentes : une seule bonne réponse par image.
export const IMAGES = [
  ["🌳", "Arbre"], ["⛵", "Bateau"], ["🕊️", "Colombe"], ["⭐", "Étoile"], ["🌸", "Fleur"], ["🎂", "Gâteau"],
  ["🌙", "Lune"], ["🐑", "Mouton"], ["☁️", "Nuage"], ["🐦", "Oiseau"], ["🐟", "Poisson"], ["🍇", "Raisin"],
  ["☀️", "Soleil"], ["🐢", "Tortue"], ["🐄", "Vache"],
];

/** Lettre sans accent, en majuscule (« Étoile » -> « E »). */
export const initiale = (mot) => mot.normalize("NFD").replace(/[\u0300-\u036f]/g, "")[0].toUpperCase();

export const nbPaires = (niveau) => 3 + ((niveau - 1) % 3);

/**
 * Manche : { gauche: [{ id, texte, aide }], droite: [{ id, texte, aide }] } ; même id = même paire. La colonne de
 * droite est mélangée (jamais dans le même ordre que la gauche quand c'est possible).
 */
export function partieRelier(niveau, graine) {
  const alea = hasard(graine);
  const n = nbPaires(niveau);
  const age = ageDe(niveau);
  let paires;
  if (age === 0) {
    paires = melanger([1, 2, 3, 4, 5], alea).slice(0, n).map((v) => ({ id: `n${v}`, g: String(v), d: "●".repeat(v), aide: "points" }));
  } else if (age === 1) {
    paires = melanger([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], alea).slice(0, n).map((v) => ({ id: `m${v}`, g: String(v), d: MOTS_NOMBRES[v - 1], aide: "mot" }));
  } else {
    paires = melanger(IMAGES, alea).slice(0, n).map(([emoji, mot]) => ({ id: `i${mot}`, g: emoji, d: initiale(mot), mot, aide: "lettre" }));
  }
  const gauche = paires.map((p) => ({ id: p.id, texte: p.g, mot: p.mot }));
  let droite = melanger(paires.map((p) => ({ id: p.id, texte: p.d })), alea);
  for (let essai = 0; essai < 5 && n > 1 && droite.every((x, i) => x.id === gauche[i].id); essai += 1) droite = melanger(droite, alea);
  if (n > 1 && droite.every((x, i) => x.id === gauche[i].id)) droite = [...droite.slice(1), droite[0]];
  return { gauche, droite, aide: paires[0]?.aide };
}
