// 1.4.33 — Trouve les différences (Chay Enfants › Jeux) : deux images presque pareilles ; toucher chaque différence.
// 3 scènes dessinées (formes simples, dessin 100 × 62). Chaque scène propose 8 changements possibles ; un niveau en
// tire 3 (3-4 ans), 5 (5-6 ans) ou 7 (7 ans et +). Pur : testé par differences.test.js.
import { ageDe, hasard, melanger } from "./jeuxNiveaux.js";

export const LARGEUR = 100;
export const HAUTEUR = 62;

// Élément : { id, t: "rect" | "circle" | "ellipse" | "path" | "text", a: attributs SVG, txt? }.
// Changement : { id, zone: [x, y, rayon] (où toucher), puis : a (attributs remplacés sur l'élément `cible`),
// cache (élément `cible` absent), ou ajout (élément en plus) }.
export const SCENES = [
  {
    nom: "Le jardin",
    elements: [
      { id: "ciel", t: "rect", a: { x: 0, y: 0, width: 100, height: 62, fill: "#BFE3FF" } },
      { id: "soleil", t: "circle", a: { cx: 86, cy: 11, r: 6, fill: "#FFC93C" } },
      { id: "nuage", t: "ellipse", a: { cx: 58, cy: 10, rx: 9, ry: 4, fill: "#FFFFFF" } },
      { id: "herbe", t: "rect", a: { x: 0, y: 44, width: 100, height: 18, fill: "#7AC36A" } },
      { id: "mur", t: "rect", a: { x: 12, y: 26, width: 26, height: 20, fill: "#F2D2A9" } },
      { id: "toit", t: "path", a: { d: "M9 27 L25 14 L41 27 Z", fill: "#D8553A" } },
      { id: "porte", t: "rect", a: { x: 22, y: 34, width: 7, height: 12, fill: "#8B5A2B" } },
      { id: "fenetre", t: "rect", a: { x: 31, y: 30, width: 5, height: 5, fill: "#9AD0FF" } },
      { id: "tronc", t: "rect", a: { x: 68, y: 30, width: 4, height: 16, fill: "#8B5A2B" } },
      { id: "feuilles", t: "circle", a: { cx: 70, cy: 26, r: 9, fill: "#3E9B4F" } },
      { id: "fleur1", t: "circle", a: { cx: 48, cy: 50, r: 2, fill: "#FF5A7A" } },
      { id: "fleur2", t: "circle", a: { cx: 54, cy: 53, r: 2, fill: "#FFB400" } },
      { id: "mouton", t: "ellipse", a: { cx: 86, cy: 52, rx: 6, ry: 4, fill: "#FFFFFF" } },
    ],
    changements: [
      { id: "toit", cible: "toit", zone: [25, 21, 9], a: { fill: "#4A6CFE" } },
      { id: "fenetre", cible: "fenetre", zone: [33.5, 32.5, 5], cache: true },
      { id: "soleil", cible: "soleil", zone: [86, 11, 8], a: { fill: "#FF7A1A", r: 8 } },
      { id: "nuage", cible: "nuage", zone: [58, 10, 9], cache: true },
      { id: "fleur", cible: "fleur1", zone: [48, 50, 5], a: { fill: "#A066E8" } },
      { id: "pomme", zone: [74, 24, 5], ajout: { id: "pomme", t: "circle", a: { cx: 74, cy: 24, r: 2.2, fill: "#E02424" } } },
      { id: "mouton", cible: "mouton", zone: [86, 52, 7], cache: true },
      { id: "porte", cible: "porte", zone: [25.5, 40, 6], a: { fill: "#2BB673" } },
    ],
  },
  {
    nom: "La mer",
    elements: [
      { id: "ciel", t: "rect", a: { x: 0, y: 0, width: 100, height: 62, fill: "#FFE7C2" } },
      { id: "soleil", t: "circle", a: { cx: 16, cy: 12, r: 6, fill: "#FFB400" } },
      { id: "mer", t: "rect", a: { x: 0, y: 34, width: 100, height: 28, fill: "#3A8DDE" } },
      { id: "coque", t: "path", a: { d: "M38 36 L66 36 L60 44 L44 44 Z", fill: "#8B5A2B" } },
      { id: "mat", t: "rect", a: { x: 51, y: 16, width: 1.5, height: 20, fill: "#5A3A1A" } },
      { id: "voile", t: "path", a: { d: "M53 17 L64 33 L53 33 Z", fill: "#FFFFFF" } },
      { id: "drapeau", t: "path", a: { d: "M51 16 L45 18 L51 20 Z", fill: "#E02424" } },
      { id: "ile", t: "ellipse", a: { cx: 86, cy: 36, rx: 12, ry: 4, fill: "#F2D2A9" } },
      { id: "palmier", t: "rect", a: { x: 85, y: 22, width: 2, height: 13, fill: "#8B5A2B" } },
      { id: "palmes", t: "ellipse", a: { cx: 86, cy: 21, rx: 7, ry: 3, fill: "#3E9B4F" } },
      { id: "poisson1", t: "ellipse", a: { cx: 20, cy: 50, rx: 5, ry: 2.5, fill: "#FF8A3D" } },
      { id: "poisson2", t: "ellipse", a: { cx: 74, cy: 54, rx: 5, ry: 2.5, fill: "#FFC93C" } },
      { id: "oiseau", t: "path", a: { d: "M30 14 Q33 11 36 14 Q39 11 42 14", fill: "none", stroke: "#333333", "stroke-width": 0.8 } },
    ],
    changements: [
      { id: "voile", cible: "voile", zone: [57, 27, 7], a: { fill: "#FF5A7A" } },
      { id: "drapeau", cible: "drapeau", zone: [48, 18, 5], cache: true },
      { id: "poisson", cible: "poisson1", zone: [20, 50, 7], cache: true },
      { id: "poisson2", cible: "poisson2", zone: [74, 54, 7], a: { fill: "#A066E8" } },
      { id: "oiseau", cible: "oiseau", zone: [36, 13, 7], cache: true },
      { id: "soleil", cible: "soleil", zone: [16, 12, 8], a: { r: 9 } },
      { id: "coco", zone: [88, 24, 4], ajout: { id: "coco", t: "circle", a: { cx: 88.5, cy: 24, r: 1.6, fill: "#5A3A1A" } } },
      { id: "etoile", zone: [40, 56, 5], ajout: { id: "etoile", t: "text", a: { x: 40, y: 58, "font-size": 6, "text-anchor": "middle", fill: "#FF5A5F" }, txt: "★" } },
    ],
  },
  {
    nom: "La nuit",
    elements: [
      { id: "ciel", t: "rect", a: { x: 0, y: 0, width: 100, height: 62, fill: "#25306B" } },
      { id: "lune", t: "circle", a: { cx: 80, cy: 12, r: 6, fill: "#FFF2B0" } },
      { id: "e1", t: "text", a: { x: 15, y: 10, "font-size": 5, fill: "#FFF2B0" }, txt: "★" },
      { id: "e2", t: "text", a: { x: 38, y: 7, "font-size": 4, fill: "#FFF2B0" }, txt: "★" },
      { id: "e3", t: "text", a: { x: 58, y: 14, "font-size": 4, fill: "#FFF2B0" }, txt: "★" },
      { id: "colline", t: "ellipse", a: { cx: 50, cy: 66, rx: 70, ry: 18, fill: "#2E6F40" } },
      { id: "mur", t: "rect", a: { x: 22, y: 34, width: 24, height: 18, fill: "#C58B4B" } },
      { id: "toit", t: "path", a: { d: "M19 35 L34 24 L49 35 Z", fill: "#7A3B2E" } },
      { id: "f1", t: "rect", a: { x: 26, y: 39, width: 5, height: 5, fill: "#FFD84D" } },
      { id: "f2", t: "rect", a: { x: 37, y: 39, width: 5, height: 5, fill: "#FFD84D" } },
      { id: "cheminee", t: "rect", a: { x: 40, y: 25, width: 3.5, height: 7, fill: "#7A3B2E" } },
      { id: "arbre", t: "path", a: { d: "M70 50 L78 32 L86 50 Z", fill: "#1F5A33" } },
      { id: "chouette", t: "ellipse", a: { cx: 62, cy: 46, rx: 2.5, ry: 3.5, fill: "#B07A4A" } },
    ],
    changements: [
      { id: "lune", cible: "lune", zone: [80, 12, 8], a: { r: 3.5 } },
      { id: "e2", cible: "e2", zone: [39, 6, 5], cache: true },
      { id: "f2", cible: "f2", zone: [39.5, 41.5, 5], a: { fill: "#25306B" } },
      { id: "cheminee", cible: "cheminee", zone: [41.75, 28.5, 5], cache: true },
      { id: "arbre", cible: "arbre", zone: [78, 42, 8], a: { fill: "#4FAE6A" } },
      { id: "chouette", cible: "chouette", zone: [62, 46, 6], cache: true },
      { id: "e4", zone: [90, 30, 5], ajout: { id: "e4", t: "text", a: { x: 88, y: 32, "font-size": 5, fill: "#FFF2B0" }, txt: "★" } },
      { id: "toit", cible: "toit", zone: [34, 30, 8], a: { fill: "#3A8DDE" } },
    ],
  },
];

export const nbDifferences = (niveau) => [3, 5, 7][ageDe(niveau)];

/** Partie : { scene, choisis: [changements], elementsA, elementsB }. */
export function partieDifferences(niveau, graine) {
  const scene = SCENES[(niveau - 1) % SCENES.length];
  const choisis = melanger(scene.changements, hasard(graine)).slice(0, nbDifferences(niveau));
  const elementsB = [];
  for (const el of scene.elements) {
    const ch = choisis.find((c) => c.cible === el.id);
    if (ch?.cache) continue;
    elementsB.push(ch?.a ? { ...el, a: { ...el.a, ...ch.a } } : el);
  }
  for (const c of choisis) if (c.ajout) elementsB.push(c.ajout);
  return { scene, choisis, elementsA: scene.elements, elementsB };
}

/** Changement touché en (x, y) parmi ceux pas encore trouvés, ou null. */
export function differenceTouchee(choisis, trouves, x, y) {
  return choisis.find((c) => !trouves.includes(c.id) && Math.hypot(c.zone[0] - x, c.zone[1] - y) <= c.zone[2]) || null;
}
