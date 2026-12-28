// 1.4.33 — Labyrinthe (Chay Enfants › Jeux). Pur : testé par labyrinthe.test.js.
// Grille de cases ; chaque case garde ses murs { n, e, s, o }. Création par « exploration en profondeur » (un seul
// chemin entre deux cases : jamais de boucle). Départ en haut à gauche, arrivée en bas à droite.
import { hasard, melanger } from "./jeuxNiveaux.js";

// 9 niveaux : taille, chemin guidé (pointillés), étoiles à ramasser, clé pour ouvrir l'arrivée, chronomètre.
export const NIVEAUX_LABYRINTHE = [
  { taille: 4, guide: true, etoiles: 0 },
  { taille: 5, guide: false, etoiles: 0 },
  { taille: 6, guide: false, etoiles: 0 },
  { taille: 7, guide: false, etoiles: 1 },
  { taille: 8, guide: false, etoiles: 2 },
  { taille: 9, guide: false, etoiles: 3 },
  { taille: 10, guide: false, etoiles: 3 },
  { taille: 11, guide: false, etoiles: 2, cle: true },
  { taille: 12, guide: false, etoiles: 3, cle: true, chrono: true },
];

// Personnages par âge (le héros va rejoindre l'arrivée).
export const HEROS = [
  { heros: "🐑", arrivee: "🧑‍🌾", phrase: "Aide le mouton à rejoindre son berger !" },
  { heros: "🕊️", arrivee: "🚢", phrase: "Aide la colombe à retrouver l'arche de Noé !" },
  { heros: "🧔", arrivee: "⛰️", phrase: "Guide Moïse à travers le désert jusqu'à la montagne !" },
];

export const DIRECTIONS = {
  n: { dr: -1, dc: 0, oppose: "s" },
  s: { dr: 1, dc: 0, oppose: "n" },
  e: { dr: 0, dc: 1, oppose: "o" },
  o: { dr: 0, dc: -1, oppose: "e" },
};

const cle = (r, c) => `${r},${c}`;

/** Labyrinthe de `taille` × `taille` : { taille, murs: [[{n,e,s,o}]], depart, arrivee }. */
export function genererLabyrinthe(taille, graine) {
  const alea = hasard(graine);
  const murs = Array.from({ length: taille }, () => Array.from({ length: taille }, () => ({ n: true, e: true, s: true, o: true })));
  const vu = new Set([cle(0, 0)]);
  const pile = [[0, 0]];
  while (pile.length) {
    const [r, c] = pile[pile.length - 1];
    const voisins = melanger(Object.keys(DIRECTIONS), alea)
      .map((d) => [d, r + DIRECTIONS[d].dr, c + DIRECTIONS[d].dc])
      .filter(([, rr, cc]) => rr >= 0 && cc >= 0 && rr < taille && cc < taille && !vu.has(cle(rr, cc)));
    if (!voisins.length) { pile.pop(); continue; }
    const [d, rr, cc] = voisins[0];
    murs[r][c][d] = false;
    murs[rr][cc][DIRECTIONS[d].oppose] = false;
    vu.add(cle(rr, cc));
    pile.push([rr, cc]);
  }
  return { taille, murs, depart: [0, 0], arrivee: [taille - 1, taille - 1] };
}

/** Peut-on passer de (r, c) vers la direction `d` (pas de mur, pas de bord) ? */
export function peutAller(lab, [r, c], d) {
  const D = DIRECTIONS[d];
  if (!D) return false;
  const rr = r + D.dr;
  const cc = c + D.dc;
  return rr >= 0 && cc >= 0 && rr < lab.taille && cc < lab.taille && !lab.murs[r][c][d];
}

/** Chemin (liste de cases) de `de` à `a`, ou [] (recherche en largeur). */
export function chemin(lab, de, a) {
  const precedent = new Map([[cle(...de), null]]);
  const file = [de];
  while (file.length) {
    const p = file.shift();
    if (p[0] === a[0] && p[1] === a[1]) {
      const out = [];
      for (let k = cle(...p); k; k = precedent.get(k)) out.unshift(k.split(",").map(Number));
      return out;
    }
    for (const d of Object.keys(DIRECTIONS)) {
      if (!peutAller(lab, p, d)) continue;
      const q = [p[0] + DIRECTIONS[d].dr, p[1] + DIRECTIONS[d].dc];
      if (!precedent.has(cle(...q))) { precedent.set(cle(...q), cle(...p)); file.push(q); }
    }
  }
  return [];
}

/**
 * Partie d'un niveau (1 à 9) : labyrinthe, étoiles (une sur le chemin, les autres un peu à l'écart), clé (loin de
 * l'arrivée, à l'écart du chemin si possible), chemin guidé.
 */
export function nouvellePartie(niveau, graine) {
  const cfg = NIVEAUX_LABYRINTHE[niveau - 1] || NIVEAUX_LABYRINTHE[0];
  const lab = genererLabyrinthe(cfg.taille, graine);
  const alea = hasard(graine * 7 + 3);
  const route = chemin(lab, lab.depart, lab.arrivee);
  const surRoute = new Set(route.map((p) => cle(...p)));
  const interdit = (p) => (p[0] === 0 && p[1] === 0) || (p[0] === cfg.taille - 1 && p[1] === cfg.taille - 1);
  const toutes = [];
  for (let r = 0; r < cfg.taille; r += 1) for (let c = 0; c < cfg.taille; c += 1) if (!interdit([r, c])) toutes.push([r, c]);
  const horsRoute = melanger(toutes.filter((p) => !surRoute.has(cle(...p))), alea);
  const enRoute = melanger(route.filter((p) => !interdit(p)), alea);
  const pris = new Set();
  const prendre = (liste) => {
    const p = liste.find((x) => !pris.has(cle(...x)));
    if (p) pris.add(cle(...p));
    return p;
  };
  const etoiles = [];
  for (let i = 0; i < cfg.etoiles; i += 1) {
    const p = i === 0 ? prendre(enRoute) || prendre(horsRoute) : prendre(horsRoute) || prendre(enRoute);
    if (p) etoiles.push(p);
  }
  const cleCase = cfg.cle ? prendre(horsRoute) || prendre(enRoute) : null;
  return { niveau, config: cfg, lab, etoiles, cle: cleCase, route };
}

/** État de départ du héros. */
export const etatInitial = (partie) => ({ pos: partie.lab.depart, ramassees: [], cle: false, pas: 0, arrive: false });

/**
 * Un pas vers `d`. Renvoie le nouvel état, ou null si mur (ou porte fermée : arrivée sans la clé).
 * Ramasse étoiles et clé en passant.
 */
export function deplacer(partie, etat, d) {
  if (etat.arrive || !peutAller(partie.lab, etat.pos, d)) return null;
  const pos = [etat.pos[0] + DIRECTIONS[d].dr, etat.pos[1] + DIRECTIONS[d].dc];
  const [ra, ca] = partie.lab.arrivee;
  const surArrivee = pos[0] === ra && pos[1] === ca;
  if (surArrivee && partie.cle && !etat.cle) return null; // porte fermée
  const k = cle(...pos);
  const ramassees = partie.etoiles.some((p) => cle(...p) === k) && !etat.ramassees.includes(k) ? [...etat.ramassees, k] : etat.ramassees;
  const aCle = etat.cle || Boolean(partie.cle && cle(...partie.cle) === k);
  return { pos, ramassees, cle: aCle, pas: etat.pas + 1, arrive: surArrivee };
}

/** Direction pour aller de `a` vers la case voisine `b`, ou null. */
export function directionVers(a, b) {
  const dr = b[0] - a[0];
  const dc = b[1] - a[1];
  return Object.keys(DIRECTIONS).find((d) => DIRECTIONS[d].dr === dr && DIRECTIONS[d].dc === dc) || null;
}

/** Étoiles de la partie : sans étoile à ramasser -> 3 ; sinon 1 + part ramassée (toutes -> 3). */
export function etoilesFin(partie, etat) {
  const total = partie.etoiles.length;
  if (!total) return 3;
  const n = etat.ramassees.length;
  if (n >= total) return 3;
  return n > 0 ? 2 : 1;
}
