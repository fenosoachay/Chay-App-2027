// 1.4.38 — Dames (Jeux en ligne), plateau 8 × 8 : les pions avancent en diagonale d'une case ; prise obligatoire
// (sauter un pion adverse), prises enchaînées avec le même pion ; arrivé au bout, le pion devient dame (avance et
// recule d'une case). Le joueur a les blancs (en bas, « w »), l'ordinateur les noirs (« b »). Pur, testé.
// Case : { c: "w" | "b", dame: bool } ou null ; index = ligne * 8 + colonne (ligne 0 en haut).

export function depart() {
  const p = Array(64).fill(null);
  for (let l = 0; l < 8; l++) for (let c = 0; c < 8; c++) {
    if ((l + c) % 2 !== 1) continue;
    if (l < 3) p[l * 8 + c] = { c: "b", dame: false };
    if (l > 4) p[l * 8 + c] = { c: "w", dame: false };
  }
  return { p, tour: "w", coups: 0 };
}

const dirs = (pion) => (pion.dame ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : pion.c === "w" ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]);
const dans = (l, c) => l >= 0 && l < 8 && c >= 0 && c < 8;

/** Prises possibles depuis i (un saut). */
function sauts(p, i) {
  const pion = p[i]; const out = [];
  const l = Math.floor(i / 8); const c = i % 8;
  for (const [dl, dc] of dirs(pion)) {
    const l1 = l + dl; const c1 = c + dc; const l2 = l + 2 * dl; const c2 = c + 2 * dc;
    if (!dans(l2, c2)) continue;
    const mil = p[l1 * 8 + c1];
    if (mil && mil.c !== pion.c && !p[l2 * 8 + c2]) out.push({ de: i, a: l2 * 8 + c2, prise: l1 * 8 + c1 });
  }
  return out;
}

/** Coups légaux du joueur au trait (ou du pion `seul` en pleine prise enchaînée). Prise obligatoire. */
export function coups(e, seul = null) {
  const prises = []; const simples = [];
  for (let i = 0; i < 64; i++) {
    const pion = e.p[i];
    if (!pion || pion.c !== e.tour || (seul !== null && i !== seul)) continue;
    prises.push(...sauts(e.p, i));
    if (seul !== null) continue;
    const l = Math.floor(i / 8); const c = i % 8;
    for (const [dl, dc] of dirs(pion)) if (dans(l + dl, c + dc) && !e.p[(l + dl) * 8 + c + dc]) simples.push({ de: i, a: (l + dl) * 8 + c + dc });
  }
  return prises.length ? prises : seul !== null ? [] : simples;
}

/**
 * Joue un coup ; renvoie { e, encore } : encore = indice du pion qui doit continuer sa prise (même joueur), sinon null.
 */
export function jouer(e, m) {
  const p = e.p.slice();
  const pion = { ...p[m.de] };
  p[m.a] = pion; p[m.de] = null;
  if (m.prise !== undefined) p[m.prise] = null;
  const l = Math.floor(m.a / 8);
  const promu = !pion.dame && ((pion.c === "w" && l === 0) || (pion.c === "b" && l === 7));
  if (promu) pion.dame = true;
  const suite = { p, tour: e.tour, coups: e.coups };
  if (m.prise !== undefined && !promu && sauts(p, m.a).length) return { e: suite, encore: m.a };
  return { e: { p, tour: e.tour === "w" ? "b" : "w", coups: e.coups + 1 }, encore: null };
}

export const compte = (e, c) => e.p.reduce((s, x) => s + (x && x.c === c ? (x.dame ? 1.6 : 1) : 0), 0);

/** Fin : gagnant ("w" | "b") quand l'autre n'a plus de pion ou plus de coup ; sinon null. */
export function gagnant(e) {
  if (!compte(e, "w")) return "b";
  if (!compte(e, "b")) return "w";
  if (!coups(e).length) return e.tour === "w" ? "b" : "w";
  return null;
}

/** Suite complète d'un coup (prises enchaînées jouées jusqu'au bout, en choisissant avec `choix`). */
export function toutJouer(e, m, choix = (s) => s[0]) {
  let r = jouer(e, m);
  while (r.encore !== null) { const suite = coups(r.e, r.encore); r = jouer(r.e, choix(suite)); }
  return r.e;
}

/** Coup de l'ordinateur : le plus de prises, puis ce qui laisse le moins de prises à l'adversaire (un demi-coup). */
export function coupOrdinateur(e, rnd = Math.random) {
  const liste = coups(e);
  let best = null; let bv = -Infinity;
  for (const m of liste) {
    const apres = toutJouer(e, m, (s) => s[0]);
    const mat = compte(apres, e.tour) - compte(apres, e.tour === "w" ? "b" : "w");
    const reponses = coups(apres);
    let pire = 0;
    for (const r of reponses) {
      const x = toutJouer(apres, r, (s) => s[0]);
      pire = Math.min(pire, (compte(x, e.tour) - compte(x, e.tour === "w" ? "b" : "w")) - mat);
    }
    const v = mat + pire + rnd() * 0.3;
    if (v > bv) { bv = v; best = m; }
  }
  return best;
}
