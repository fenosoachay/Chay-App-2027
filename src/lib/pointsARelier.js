// 1.4.33 — Points à relier (Chay Enfants › Jeux) : relie les points dans l'ordre 1, 2, 3… pour faire apparaître un
// dessin. 9 niveaux, de 8 à 40 points. Chaque dessin est un contour fermé (coins dans un carré 0-100) ; les points
// sont répartis le long du contour, en gardant tous les coins. Pur : testé par pointsARelier.test.js.

const etoile = (() => {
  const p = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 18 : 42;
    p.push([Math.round(50 + r * Math.cos(a)), Math.round(54 + r * Math.sin(a))]);
  }
  return p;
})();

// Un dessin par niveau (pas de croix).
export const DESSINS = [
  { nom: "Une maison", couleur: "#FF8A3D", points: 8, coins: [[20, 88], [20, 50], [50, 18], [80, 50], [80, 88]] },
  { nom: "Une étoile", couleur: "#FFB400", points: 10, coins: etoile },
  { nom: "Un cœur", couleur: "#FF5A7A", points: 12, coins: [[50, 86], [22, 58], [12, 40], [17, 24], [31, 16], [44, 20], [50, 30], [56, 20], [69, 16], [83, 24], [88, 40], [78, 58]] },
  { nom: "Un poisson", couleur: "#4A90E2", points: 15, coins: [[8, 50], [30, 32], [55, 28], [75, 40], [92, 24], [88, 50], [92, 76], [75, 60], [55, 72], [30, 68]] },
  { nom: "L'arche de Noé", couleur: "#C58B4B", points: 20, coins: [[6, 58], [30, 58], [30, 40], [50, 24], [70, 40], [70, 58], [94, 58], [82, 82], [18, 82]] },
  { nom: "Une couronne", couleur: "#F5C451", points: 25, coins: [[14, 80], [14, 32], [30, 54], [40, 22], [50, 48], [60, 22], [70, 54], [86, 32], [86, 80]] },
  { nom: "Une colombe", couleur: "#8FB8FF", points: 30, coins: [[8, 56], [24, 46], [38, 48], [44, 20], [55, 12], [58, 40], [70, 42], [86, 30], [92, 35], [81, 52], [68, 62], [50, 68], [35, 66], [24, 74], [27, 60]] },
  { nom: "Un mouton", couleur: "#B9A6E8", points: 35, coins: [[20, 60], [14, 48], [21, 37], [32, 31], [45, 27], [58, 29], [70, 33], [80, 41], [86, 52], [80, 62], [72, 64], [72, 84], [65, 84], [63, 66], [40, 66], [38, 84], [31, 84], [29, 64]] },
  { nom: "Un arbre", couleur: "#3EC28F", points: 40, coins: [[45, 92], [46, 60], [30, 64], [16, 54], [19, 40], [30, 30], [42, 22], [55, 20], [68, 26], [80, 36], [84, 50], [71, 61], [56, 60], [55, 92]] },
];

/**
 * `n` points le long du contour fermé, en commençant par le premier coin, tous les coins gardés ; les points en
 * plus sont donnés aux côtés les plus longs.
 */
export function repartir(coins, n) {
  const m = coins.length;
  if (n <= m) return coins.map(([x, y]) => [x, y]);
  const cotes = coins.map((p, i) => {
    const q = coins[(i + 1) % m];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  const ajouts = new Array(m).fill(0);
  for (let reste = n - m; reste > 0; reste -= 1) {
    let meilleur = 0;
    for (let i = 1; i < m; i += 1) if (cotes[i] / (ajouts[i] + 1) > cotes[meilleur] / (ajouts[meilleur] + 1)) meilleur = i;
    ajouts[meilleur] += 1;
  }
  const out = [];
  coins.forEach((p, i) => {
    const q = coins[(i + 1) % m];
    out.push([p[0], p[1]]);
    for (let j = 1; j <= ajouts[i]; j += 1) {
      const t = j / (ajouts[i] + 1);
      out.push([Math.round((p[0] + (q[0] - p[0]) * t) * 10) / 10, Math.round((p[1] + (q[1] - p[1]) * t) * 10) / 10]);
    }
  });
  return out;
}

/** Partie d'un niveau : { dessin, points: [[x, y]] } (le point 1 est points[0]). */
export function partiePoints(niveau) {
  const dessin = DESSINS[Math.min(DESSINS.length, Math.max(1, niveau)) - 1];
  return { dessin, points: repartir(dessin.coins, dessin.points) };
}

/** Le point le plus proche de (x, y) à moins de `rayon`, ou -1. */
export function pointTouche(points, x, y, rayon) {
  let i = -1;
  let d = rayon;
  points.forEach(([px, py], j) => {
    const dj = Math.hypot(px - x, py - y);
    if (dj <= d) { d = dj; i = j; }
  });
  return i;
}

/** Position du numéro d'un point : un peu à l'extérieur du dessin (loin du centre). */
export function placeNumero(points, i, ecart = 5) {
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  const [x, y] = points[i];
  const d = Math.hypot(x - cx, y - cy) || 1;
  return [x + ((x - cx) / d) * ecart, y + ((y - cy) / d) * ecart];
}
