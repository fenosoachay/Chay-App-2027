// 1.4.38 — Échecs éclair (Jeux en ligne) : règles complètes (roque, prise en passant, promotion en dame, échec,
// mat, pat) et un adversaire ordinateur (recherche à 2 demi-coups, matériel). Plateau : 64 cases, a8 = 0, h1 = 63.
// Pièces : « PNBRQK » blancs, « pnbrqk » noirs, "" = vide. Pur, testé (echecs.test.js).

const VALEUR = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };
const estBlanc = (p) => p && p === p.toUpperCase();
const couleur = (p) => (!p ? null : estBlanc(p) ? "w" : "b");
const lig = (i) => Math.floor(i / 8);
const col = (i) => i % 8;

export function depart() {
  const rangee = ["r", "n", "b", "q", "k", "b", "n", "r"];
  const p = Array(64).fill("");
  for (let c = 0; c < 8; c++) { p[c] = rangee[c]; p[8 + c] = "p"; p[48 + c] = "P"; p[56 + c] = rangee[c].toUpperCase(); }
  return { p, tour: "w", roque: { K: true, Q: true, k: true, q: true }, ep: -1, demi: 0 };
}

function glisse(e, i, dirs, un, out) {
  const moi = couleur(e.p[i]);
  for (const [dl, dc] of dirs) {
    let l = lig(i) + dl; let c = col(i) + dc;
    while (l >= 0 && l < 8 && c >= 0 && c < 8) {
      const j = l * 8 + c;
      if (!e.p[j]) out.push({ de: i, a: j });
      else { if (couleur(e.p[j]) !== moi) out.push({ de: i, a: j }); break; }
      if (un) break;
      l += dl; c += dc;
    }
  }
}

/** Case i attaquée par la couleur `par` ? */
export function attaquee(e, i, par) {
  const l = lig(i); const c = col(i);
  const a = (dl, dc) => { const L = l + dl; const C = c + dc; return L >= 0 && L < 8 && C >= 0 && C < 8 ? e.p[L * 8 + C] : null; };
  const pion = par === "w" ? "P" : "p"; const dir = par === "w" ? 1 : -1;
  if (a(dir, -1) === pion || a(dir, 1) === pion) return true;
  const cav = par === "w" ? "N" : "n";
  for (const [dl, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) if (a(dl, dc) === cav) return true;
  const roi = par === "w" ? "K" : "k";
  for (let dl = -1; dl <= 1; dl++) for (let dc = -1; dc <= 1; dc++) if ((dl || dc) && a(dl, dc) === roi) return true;
  const rayons = (dirs, pieces) => {
    for (const [dl, dc] of dirs) {
      let L = l + dl; let C = c + dc;
      while (L >= 0 && L < 8 && C >= 0 && C < 8) {
        const q = e.p[L * 8 + C];
        if (q) { if (couleur(q) === par && pieces.includes(q.toLowerCase())) return true; break; }
        L += dl; C += dc;
      }
    }
    return false;
  };
  return rayons([[1, 1], [1, -1], [-1, 1], [-1, -1]], ["b", "q"]) || rayons([[1, 0], [-1, 0], [0, 1], [0, -1]], ["r", "q"]);
}

const roiDe = (e, c) => e.p.indexOf(c === "w" ? "K" : "k");
export const enEchec = (e, c = e.tour) => attaquee(e, roiDe(e, c), c === "w" ? "b" : "w");

function pseudo(e) {
  const out = [];
  for (let i = 0; i < 64; i++) {
    const p = e.p[i];
    if (!p || couleur(p) !== e.tour) continue;
    const t = p.toLowerCase();
    if (t === "p") {
      const d = e.tour === "w" ? -8 : 8; const l = lig(i);
      if (!e.p[i + d]) {
        out.push({ de: i, a: i + d });
        if ((e.tour === "w" ? l === 6 : l === 1) && !e.p[i + 2 * d]) out.push({ de: i, a: i + 2 * d, double: true });
      }
      for (const dc of [-1, 1]) {
        const c = col(i) + dc; if (c < 0 || c > 7) continue;
        const j = i + d + dc;
        if (e.p[j] && couleur(e.p[j]) !== e.tour) out.push({ de: i, a: j });
        else if (j === e.ep) out.push({ de: i, a: j, ep: true });
      }
    } else if (t === "n") glisse(e, i, [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], true, out);
    else if (t === "b") glisse(e, i, [[1, 1], [1, -1], [-1, 1], [-1, -1]], false, out);
    else if (t === "r") glisse(e, i, [[1, 0], [-1, 0], [0, 1], [0, -1]], false, out);
    else if (t === "q") glisse(e, i, [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], false, out);
    else if (t === "k") {
      glisse(e, i, [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], true, out);
      const adv = e.tour === "w" ? "b" : "w";
      const base = e.tour === "w" ? 60 : 4;
      if (i === base && !attaquee(e, base, adv)) {
        const [kc, qc] = e.tour === "w" ? ["K", "Q"] : ["k", "q"];
        if (e.roque[kc] && !e.p[base + 1] && !e.p[base + 2] && !attaquee(e, base + 1, adv) && !attaquee(e, base + 2, adv)) out.push({ de: i, a: base + 2, roque: "k" });
        if (e.roque[qc] && !e.p[base - 1] && !e.p[base - 2] && !e.p[base - 3] && !attaquee(e, base - 1, adv) && !attaquee(e, base - 2, adv)) out.push({ de: i, a: base - 2, roque: "q" });
      }
    }
  }
  return out;
}

/** Position après le coup (nouvel objet). */
export function jouer(e, m) {
  const p = e.p.slice();
  const piece = p[m.de];
  const prise = p[m.a] || (m.ep ? (e.tour === "w" ? "p" : "P") : "");
  p[m.a] = piece; p[m.de] = "";
  if (m.ep) p[m.a + (e.tour === "w" ? 8 : -8)] = "";
  if (piece.toLowerCase() === "p" && (lig(m.a) === 0 || lig(m.a) === 7)) p[m.a] = e.tour === "w" ? "Q" : "q";
  if (m.roque === "k") { p[m.a - 1] = p[m.a + 1]; p[m.a + 1] = ""; }
  if (m.roque === "q") { p[m.a + 1] = p[m.a - 2]; p[m.a - 2] = ""; }
  const roque = { ...e.roque };
  if (piece === "K") { roque.K = false; roque.Q = false; }
  if (piece === "k") { roque.k = false; roque.q = false; }
  for (const [c, k] of [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]]) if (m.de === c || m.a === c) roque[k] = false;
  return { p, tour: e.tour === "w" ? "b" : "w", roque, ep: m.double ? (m.de + m.a) / 2 : -1, demi: e.demi + 1, prise };
}

/** Coups légaux (le roi ne reste pas en échec). */
export function coups(e) {
  return pseudo(e).filter((m) => !enEchec({ ...jouer(e, m), tour: e.tour }, e.tour));
}

/** Fin : "mat" | "pat" | null. */
export function fin(e) {
  if (coups(e).length) return null;
  return enEchec(e) ? "mat" : "pat";
}

/** Matériel vu par les blancs (positif = avantage blanc). */
export function materiel(e) {
  let s = 0;
  for (const q of e.p) if (q) s += (estBlanc(q) ? 1 : -1) * VALEUR[q.toLowerCase()];
  return s;
}

function evaluer(e) {
  let s = materiel(e) * 100;
  // Petit bonus de centre (joue mieux qu'au hasard, reste battable).
  for (const i of [27, 28, 35, 36]) if (e.p[i]) s += estBlanc(e.p[i]) ? 8 : -8;
  return e.tour === "w" ? s : -s;
}

function negamax(e, prof, a, b) {
  const liste = coups(e);
  if (!liste.length) return enEchec(e) ? -100000 - prof : 0;
  if (prof === 0) return evaluer(e);
  liste.sort((x, y) => (e.p[y.a] ? VALEUR[e.p[y.a].toLowerCase()] : 0) - (e.p[x.a] ? VALEUR[e.p[x.a].toLowerCase()] : 0));
  let best = -Infinity;
  for (const m of liste) {
    const v = -negamax(jouer(e, m), prof - 1, -b, -a);
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= b) break;
  }
  return best;
}

/** Coup de l'ordinateur (2 demi-coups ; `rnd` : petit hasard entre coups de même valeur). */
export function coupOrdinateur(e, rnd = Math.random) {
  const liste = coups(e);
  let best = null; let bv = -Infinity;
  for (const m of liste) {
    const v = -negamax(jouer(e, m), 1, -Infinity, Infinity) + rnd() * 6;
    if (v > bv) { bv = v; best = m; }
  }
  return best;
}

export const SYMBOLES = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙", k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
export { couleur };
