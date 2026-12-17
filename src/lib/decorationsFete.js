// 1.4.18 — Décorations des annonces fête (Administration › Annonce fête), dessinées sur un <canvas>.
// Fichier sans dépendance, partagé avec le site chay.fr : la copie www/site/fetes.js du dépôt chay-site est
// générée depuis ce fichier (voir l'en-tête de fetes.js) ; garder les deux identiques.
//   demarrerDecorations(canvas, { types, intensite, vitesse }) -> fonction d'arrêt
// Le canvas suit la taille de son élément ; l'animation se met en pause quand la page est cachée.

export const DECORATIONS = [
  { famille: "Hiver et Noël", liste: [["neige", "Neige"], ["guirlande", "Guirlande lumineuse"], ["boules", "Boules suspendues"], ["filante", "Étoile filante"]] },
  { famille: "Joie et célébration", liste: [["confettis", "Confettis"], ["feux", "Feux d'artifice"], ["ballons", "Ballons"], ["serpentins", "Serpentins"], ["paillettes", "Paillettes dorées"]] },
  { famille: "Lumière et paix", liste: [["etoiles", "Étoiles scintillantes"], ["lanternes", "Lanternes célestes"], ["lucioles", "Lucioles"], ["rayons", "Rayons de lumière"], ["colombes", "Colombes"], ["pluieor", "Pluie d'or"]] },
  { famille: "Saisons et tendresse", liste: [["petales", "Pétales de cerisier"], ["feuilles", "Feuilles d'érable"], ["coeurs", "Cœurs"], ["bulles", "Bulles irisées"], ["papillons", "Papillons"]] },
];
export const TYPES_DECORATION = DECORATIONS.flatMap((f) => f.liste.map((d) => d[0]));
export const MAX_DECORATIONS = 5;
export const INTENSITES = { legere: 0.6, moyenne: 1, forte: 1.6 };
export const VITESSES = { lente: 0.65, normale: 1, rapide: 1.5 };

/** Types valides, sans doublon, 5 au plus. */
export function nettoyerDecorations(liste) {
  const ok = [];
  for (const t of Array.isArray(liste) ? liste : []) {
    if (TYPES_DECORATION.includes(t) && !ok.includes(t)) ok.push(t);
    if (ok.length >= MAX_DECORATIONS) break;
  }
  return ok;
}

// Nombre d'éléments pour un écran de téléphone (360 × 640) à intensité moyenne.
const BASE = { neige: 30, confettis: 30, paillettes: 34, etoiles: 24, lucioles: 14, pluieor: 28, petales: 16, feuilles: 12, coeurs: 10, bulles: 12, ballons: 6, lanternes: 7, papillons: 5, colombes: 3, serpentins: 8, boules: 6 };
const PAL = ["#4A6CFE", "#8A56E2", "#FF57B2", "#FFC21A", "#22C55E", "#38BDF8"];
const R = (a, b) => a + Math.random() * (b - a);
// 1.4.29 : mode clair : neige, paillettes, étoiles, pluie d'or… étaient blanches ou jaune pâle, presque invisibles
// sur fond clair. En mode clair, les mêmes formes sont dessinées en teintes plus soutenues (relu toutes les secondes).
let clair = false;
const estClair = () => typeof document !== "undefined" && !document.documentElement.classList.contains("dark");

function couche(type, W, H, k) {
  const aire = Math.min(3, Math.max(0.5, (W * H) / (360 * 640)));
  const n = type === "boules" ? Math.max(4, Math.round(W / 60)) : Math.max(type === "colombes" ? 2 : 1, Math.round((BASE[type] || 0) * k * aire));
  const p = [];
  const monte = ["coeurs", "bulles", "ballons", "lanternes"].includes(type); // répartis sur l'écran dès le départ
  for (let i = 0; i < n; i++) p.push({ x: R(0, W), y: monte ? R(0, H + 20) : R(-H, H), s: R(0.5, 1), v: R(0.4, 1), a: R(0, 6.28), k: R(0, 6.28), c: PAL[i % 6], i });
  return { type, p, fw: [] };
}

function cristal(x, cx, cy, r, rot) {
  x.save(); x.translate(cx, cy); x.rotate(rot);
  for (let b = 0; b < 6; b++) {
    x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r);
    x.moveTo(0, -r * 0.55); x.lineTo(-r * 0.25, -r * 0.75); x.moveTo(0, -r * 0.55); x.lineTo(r * 0.25, -r * 0.75); x.stroke();
  }
  x.restore();
}
function etoile4(x, cx, cy, r) {
  x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + r, cy); x.quadraticCurveTo(cx, cy, cx, cy + r);
  x.quadraticCurveTo(cx, cy, cx - r, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.fill();
}
function coeur(x, cx, cy, s, col) {
  const g = x.createLinearGradient(cx - s / 2, cy, cx + s / 2, cy + s); g.addColorStop(0, "#fff"); g.addColorStop(0.25, col); g.addColorStop(1, col); x.fillStyle = g;
  x.beginPath(); x.moveTo(cx, cy + s * 0.3); x.bezierCurveTo(cx, cy, cx - s * 0.5, cy, cx - s * 0.5, cy + s * 0.3);
  x.bezierCurveTo(cx - s * 0.5, cy + s * 0.6, cx, cy + s * 0.8, cx, cy + s); x.bezierCurveTo(cx, cy + s * 0.8, cx + s * 0.5, cy + s * 0.6, cx + s * 0.5, cy + s * 0.3);
  x.bezierCurveTo(cx + s * 0.5, cy, cx, cy, cx, cy + s * 0.3); x.fill();
}
function papillon(x, cx, cy, sz, flap, pal) {
  x.save(); x.translate(cx, cy); x.rotate(-0.3);
  [-1, 1].forEach((sd) => {
    x.save(); x.scale(sd * (0.25 + 0.75 * flap), 1);
    const g = x.createRadialGradient(sz * 0.5, -sz * 0.4, 1, sz * 0.5, -sz * 0.4, sz * 1.2); g.addColorStop(0, pal[0]); g.addColorStop(0.7, pal[1]); g.addColorStop(1, "#1a1208"); x.fillStyle = g;
    x.beginPath(); x.moveTo(0, -sz * 0.1); x.bezierCurveTo(sz * 0.3, -sz * 1.2, sz * 1.3, -sz * 1.1, sz * 1.1, -sz * 0.3); x.bezierCurveTo(sz, -sz * 0.05, sz * 0.4, 0, 0, 0); x.fill();
    const g2 = x.createRadialGradient(sz * 0.4, sz * 0.4, 1, sz * 0.4, sz * 0.4, sz * 0.8); g2.addColorStop(0, pal[0]); g2.addColorStop(0.8, pal[1]); g2.addColorStop(1, "#1a1208"); x.fillStyle = g2;
    x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(sz * 0.6, 0, sz * 0.95, sz * 0.5, sz * 0.6, sz * 0.85); x.bezierCurveTo(sz * 0.35, sz, sz * 0.1, sz * 0.5, 0, sz * 0.1); x.fill();
    x.fillStyle = "rgba(255,255,255,.85)"; x.beginPath(); x.arc(sz * 0.85, -sz * 0.55, sz * 0.08, 0, 7); x.arc(sz * 0.7, -sz * 0.75, sz * 0.06, 0, 7); x.fill();
    x.restore();
  });
  x.fillStyle = "#1c140c"; x.beginPath(); x.ellipse(0, sz * 0.15, sz * 0.07, sz * 0.5, 0, 0, 7); x.fill();
  x.strokeStyle = "#1c140c"; x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, -sz * 0.3); x.quadraticCurveTo(sz * 0.1, -sz * 0.7, sz * 0.25, -sz * 0.8);
  x.moveTo(0, -sz * 0.3); x.quadraticCurveTo(-sz * 0.1, -sz * 0.7, -sz * 0.25, -sz * 0.8); x.stroke();
  x.restore();
}
function lanterne(x, cx, cy, s, fl) {
  const h = x.createRadialGradient(cx, cy, 0, cx, cy, s * 3); h.addColorStop(0, `rgba(255,170,70,${0.35 * fl})`); h.addColorStop(1, "rgba(255,140,40,0)");
  x.fillStyle = h; x.beginPath(); x.arc(cx, cy, s * 3, 0, 7); x.fill();
  const g = x.createLinearGradient(cx, cy - s * 1.2, cx, cy + s * 1.1); g.addColorStop(0, "rgba(255,214,150,.95)"); g.addColorStop(0.6, "rgba(255,150,60,.95)"); g.addColorStop(1, "rgba(220,90,30,.95)");
  x.fillStyle = g; x.beginPath(); x.moveTo(cx - s * 0.75, cy - s * 1.1); x.quadraticCurveTo(cx, cy - s * 1.35, cx + s * 0.75, cy - s * 1.1);
  x.lineTo(cx + s * 0.55, cy + s); x.quadraticCurveTo(cx, cy + s * 1.12, cx - s * 0.55, cy + s); x.closePath(); x.fill();
  x.strokeStyle = "rgba(160,70,20,.35)"; x.lineWidth = 0.6;
  for (let l = -1; l <= 1; l++) { x.beginPath(); x.moveTo(cx + l * s * 0.35, cy - s * 1.15); x.lineTo(cx + l * s * 0.27, cy + s); x.stroke(); }
  const f = x.createRadialGradient(cx, cy + s * 0.75, 0, cx, cy + s * 0.75, s * 0.6); f.addColorStop(0, `rgba(255,255,220,${fl})`); f.addColorStop(1, "rgba(255,200,80,0)");
  x.fillStyle = f; x.beginPath(); x.arc(cx, cy + s * 0.75, s * 0.6, 0, 7); x.fill();
}
function aile(x, s, w, col, ombre) {
  x.save();
  const g = x.createLinearGradient(0, 0, 0, -s * 1.5 * w); g.addColorStop(0, col); g.addColorStop(1, ombre); x.fillStyle = g;
  x.beginPath(); x.moveTo(s * 0.35, -s * 0.05); x.bezierCurveTo(s * 0.3, -s * 0.9 * w, -s * 0.2, -s * 1.35 * w, -s * 0.95, -s * 1.5 * w);
  [[-1.05, -1.3], [-1.02, -1.05], [-0.92, -0.82], [-0.75, -0.58], [-0.55, -0.36], [-0.3, -0.18]].forEach((p) => {
    const px = p[0] * s, py = p[1] * s * w, qx = (p[0] + 0.12) * s, qy = (p[1] - 0.04) * s * w;
    x.quadraticCurveTo(qx - s * 0.1, qy, px, py); x.quadraticCurveTo(px + s * 0.05, py + s * 0.08 * Math.sign(w || 1), px + s * 0.12, py + s * 0.02);
  });
  x.lineTo(s * 0.05, s * 0.05); x.closePath(); x.fill();
  x.strokeStyle = "rgba(120,130,160,.35)"; x.lineWidth = 0.6;
  for (let f = 0; f < 5; f++) { const tx = (-1 + f * 0.17) * s, ty = (-1.25 + f * 0.22) * s * w; x.beginPath(); x.moveTo(s * (0.05 - f * 0.02), -s * 0.1 * w); x.quadraticCurveTo(tx * 0.5, ty * 0.6, tx, ty); x.stroke(); }
  x.restore();
}
function colombe(x, cx, cy, s, ph) {
  const w = Math.sin(ph);
  x.save(); x.translate(cx, cy); x.rotate(Math.sin(ph - 1) * 0.06);
  aile(x, s, Math.max(-0.55, w) * 0.85 + 0.1, "#cfd5ea", "#9aa3c4");
  x.fillStyle = "#eef1fa"; x.beginPath(); x.moveTo(-s * 0.75, s * 0.02); x.lineTo(-s * 1.45, -s * 0.18); x.quadraticCurveTo(-s * 1.55, s * 0.08, -s * 1.45, s * 0.32); x.closePath(); x.fill();
  x.strokeStyle = "rgba(140,150,180,.5)"; x.lineWidth = 0.6;
  [-0.08, 0.07, 0.2].forEach((o) => { x.beginPath(); x.moveTo(-s * 0.78, s * 0.03); x.lineTo(-s * 1.47, s * o); x.stroke(); });
  const gb = x.createLinearGradient(0, -s * 0.4, 0, s * 0.4); gb.addColorStop(0, "#ffffff"); gb.addColorStop(0.6, "#eef1fa"); gb.addColorStop(1, "#c9cfe3");
  x.fillStyle = gb; x.beginPath(); x.moveTo(s * 0.95, -s * 0.22); x.bezierCurveTo(s * 0.75, s * 0.35, -s * 0.3, s * 0.38, -s * 0.8, s * 0.08); x.bezierCurveTo(-s * 0.4, -s * 0.22, s * 0.4, -s * 0.42, s * 0.95, -s * 0.22); x.fill();
  const gh = x.createRadialGradient(s * 0.88, -s * 0.34, 1, s * 0.92, -s * 0.28, s * 0.28); gh.addColorStop(0, "#fff"); gh.addColorStop(1, "#e2e6f4");
  x.fillStyle = gh; x.beginPath(); x.arc(s * 0.92, -s * 0.28, s * 0.24, 0, 7); x.fill();
  x.fillStyle = "#1c1d2b"; x.beginPath(); x.arc(s, -s * 0.33, s * 0.035 + 0.5, 0, 7); x.fill();
  x.fillStyle = "#c98d8d"; x.beginPath(); x.moveTo(s * 1.13, -s * 0.3); x.quadraticCurveTo(s * 1.3, -s * 0.25, s * 1.35, -s * 0.2); x.quadraticCurveTo(s * 1.25, -s * 0.2, s * 1.12, -s * 0.22); x.closePath(); x.fill();
  aile(x, s, w * 0.95 + 0.05, "#ffffff", "#dfe3f2");
  x.restore();
}
function feuille(x, cx, cy, s, rot, col) {
  x.save(); x.translate(cx, cy); x.rotate(rot); x.fillStyle = col; x.beginPath();
  [[0, -1], [0.25, -0.45], [0.6, -0.65], [0.45, -0.15], [0.9, 0], [0.4, 0.2], [0.5, 0.55], [0, 0.35], [-0.5, 0.55], [-0.4, 0.2], [-0.9, 0], [-0.45, -0.15], [-0.6, -0.65], [-0.25, -0.45]]
    .forEach((p, i) => x[i ? "lineTo" : "moveTo"](p[0] * s, p[1] * s));
  x.closePath(); x.fill(); x.strokeStyle = "rgba(90,30,0,.4)"; x.lineWidth = 0.5; x.beginPath(); x.moveTo(0, s * 0.35); x.lineTo(0, s * 0.9); x.stroke();
  x.restore();
}
function petale(x, cx, cy, s, rot, c) {
  x.save(); x.translate(cx, cy); x.rotate(rot);
  const g = x.createLinearGradient(0, -s, 0, s); g.addColorStop(0, "#fff"); g.addColorStop(1, c); x.fillStyle = g;
  x.beginPath(); x.moveTo(0, s); x.bezierCurveTo(-s * 0.9, s * 0.3, -s * 0.7, -s * 0.8, -s * 0.15, -s * 0.9); x.lineTo(0, -s * 0.6); x.lineTo(s * 0.15, -s * 0.9); x.bezierCurveTo(s * 0.7, -s * 0.8, s * 0.9, s * 0.3, 0, s); x.fill();
  x.restore();
}

function dessiner(L, x, W, H, t, sp) {
  for (const q of L.p) {
    switch (L.type) {
      case "neige":
        q.y += q.v * 0.55 * sp; q.x += Math.sin(t / 40 + q.k) * 0.35; if (q.y > H + 8) { q.y = -8; q.x = R(0, W); }
        if (q.s > 0.85) { x.strokeStyle = clair ? "rgba(96,130,196,.95)" : "rgba(255,255,255,.9)"; x.lineWidth = clair ? 1.2 : 0.9; cristal(x, q.x, q.y, 4 + q.s * 2, t / 90 + q.k); } else {
          const g = x.createRadialGradient(q.x, q.y, 0, q.x, q.y, 2.6 * q.s + 1); g.addColorStop(0, clair ? "rgba(110,145,210,.95)" : "rgba(255,255,255,.95)"); g.addColorStop(1, clair ? "rgba(110,145,210,0)" : "rgba(255,255,255,0)");
          x.fillStyle = g; x.beginPath(); x.arc(q.x, q.y, 2.6 * q.s + 1, 0, 7); x.fill();
        }
        break;
      case "confettis": {
        q.y += q.v * 0.9 * sp; q.a += 0.09; if (q.y > H + 6) q.y = -6;
        x.save(); x.translate(q.x + Math.sin(t / 30 + q.k) * 4, q.y); x.rotate(q.k + t / 50); const fx = Math.cos(q.a); x.scale(fx, 1);
        x.fillStyle = q.c; x.fillRect(-3.5, -2, 7, 4); x.fillStyle = `rgba(255,255,255,${0.35 * Math.max(0, fx)})`; x.fillRect(-3.5, -2, 7, 1.3); x.restore();
        break;
      }
      case "paillettes": {
        q.y += q.v * 0.35 * sp; if (q.y > H) q.y = -4; const al = Math.pow(Math.abs(Math.sin(t / 10 + q.k)), 3);
        x.fillStyle = clair ? `rgba(205,140,0,${0.4 + 0.6 * al})` : `rgba(255,215,90,${0.25 + 0.75 * al})`; etoile4(x, q.x, q.y, 1.2 + al * 3.2);
        break;
      }
      case "etoiles": {
        const a = 0.15 + 0.85 * Math.pow(Math.abs(Math.sin(t / 32 + q.k)), 2);
        x.fillStyle = clair ? `rgba(200,138,0,${Math.min(1, a + 0.2)})` : `rgba(255,240,190,${a})`; etoile4(x, q.x, ((q.y % H) + H) % H, 2 + q.s * 3.5 * a);
        break;
      }
      case "lucioles": {
        q.x += Math.cos(t / 50 + q.k) * 0.45 * sp; q.y += Math.sin(t / 60 + q.k) * 0.35 * sp;
        const a = Math.pow(Math.abs(Math.sin(t / 28 + q.k)), 2), xx = ((q.x % W) + W) % W, yy = ((q.y % H) + H) % H;
        const g = x.createRadialGradient(xx, yy, 0, xx, yy, 8); g.addColorStop(0, clair ? `rgba(120,170,0,${a})` : `rgba(230,255,140,${a})`); g.addColorStop(0.3, clair ? `rgba(120,170,0,${a * 0.5})` : `rgba(200,255,90,${a * 0.5})`); g.addColorStop(1, "rgba(200,255,90,0)");
        x.fillStyle = g; x.beginPath(); x.arc(xx, yy, 8, 0, 7); x.fill();
        break;
      }
      case "pluieor": {
        q.y += (1.6 + q.v * 2) * sp; if (q.y > H) q.y = -12;
        const g = x.createLinearGradient(q.x, q.y, q.x, q.y + 10); g.addColorStop(0, "rgba(255,194,26,0)"); g.addColorStop(1, clair ? `rgba(200,135,0,${0.55 + q.s * 0.45})` : `rgba(255,214,90,${0.4 + q.s * 0.6})`);
        x.strokeStyle = g; x.lineWidth = 1.2; x.beginPath(); x.moveTo(q.x, q.y); x.lineTo(q.x, q.y + 10); x.stroke();
        x.fillStyle = clair ? "rgba(190,125,0,.95)" : "rgba(255,236,160,.9)"; x.beginPath(); x.arc(q.x, q.y + 10, 0.9, 0, 7); x.fill();
        break;
      }
      case "petales":
        q.y += q.v * 0.6 * sp; q.x += Math.sin(t / 30 + q.k) * 0.7; q.a += 0.03; if (q.y > H + 6) q.y = -6;
        petale(x, q.x, q.y, 4 + q.s * 2.5, q.a, q.i % 2 ? "#F9A8D4" : "#FBCFE8");
        break;
      case "feuilles":
        q.y += q.v * 0.7 * sp; q.x += Math.sin(t / 25 + q.k) * 0.9; q.a += 0.035; if (q.y > H + 8) q.y = -8;
        feuille(x, q.x, q.y, 5 + q.s * 3, q.a, ["#F59E0B", "#EA580C", "#B91C1C"][q.i % 3]);
        break;
      case "coeurs":
        q.y -= q.v * 0.5 * sp; if (q.y < -14) q.y = H + 8;
        x.globalAlpha = 0.9; coeur(x, q.x + Math.sin(t / 30 + q.k) * 3, q.y, 7 + q.s * 5, q.i % 2 ? "#F43F5E" : "#FF57B2"); x.globalAlpha = 1;
        break;
      case "bulles": {
        q.y -= q.v * 0.5 * sp; if (q.y < -14) q.y = H + 10;
        const bx = q.x + Math.sin(t / 35 + q.k) * 3, r = 3 + q.s * 6;
        const g = x.createRadialGradient(bx - r * 0.3, q.y - r * 0.3, 0, bx, q.y, r); g.addColorStop(0, "rgba(255,255,255,.05)"); g.addColorStop(0.8, "rgba(160,200,255,.12)"); g.addColorStop(0.92, "rgba(255,160,230,.45)"); g.addColorStop(1, "rgba(140,230,255,.6)");
        x.fillStyle = g; x.beginPath(); x.arc(bx, q.y, r, 0, 7); x.fill();
        x.fillStyle = "rgba(255,255,255,.85)"; x.beginPath(); x.ellipse(bx - r * 0.4, q.y - r * 0.45, r * 0.22, r * 0.12, -0.6, 0, 7); x.fill();
        break;
      }
      case "ballons": {
        q.y -= q.v * 0.4 * sp; if (q.y < -26) q.y = H + 16;
        const bx = q.x + Math.sin(t / 40 + q.k) * 3;
        const g = x.createRadialGradient(bx - 2.5, q.y - 3, 1, bx, q.y, 9); g.addColorStop(0, "#fff"); g.addColorStop(0.25, q.c); g.addColorStop(1, q.c);
        x.fillStyle = g; x.beginPath(); x.ellipse(bx, q.y, 7, 8.5, 0, 0, 7); x.fill();
        x.beginPath(); x.moveTo(bx - 1.5, q.y + 9.5); x.lineTo(bx + 1.5, q.y + 9.5); x.lineTo(bx, q.y + 8); x.fill();
        x.strokeStyle = "rgba(255,255,255,.45)"; x.lineWidth = 0.7; x.beginPath(); x.moveTo(bx, q.y + 9.5); x.bezierCurveTo(bx + 4, q.y + 14, bx - 4, q.y + 18, bx, q.y + 24); x.stroke();
        break;
      }
      case "lanternes":
        q.y -= q.v * 0.22 * sp; if (q.y < -30) q.y = H + 20;
        lanterne(x, q.x + Math.sin(t / 50 + q.k) * 2, q.y, 5 + q.s * 3, 0.75 + 0.25 * Math.sin(t / 8 + q.k));
        break;
      case "papillons":
        q.x += (q.v * 0.55 + 0.2) * sp; q.y += Math.sin(t / 22 + q.k) * 0.7; if (q.x > W + 15) q.x = -15;
        papillon(x, q.x, ((q.y % H) + H) % H, 6 + q.s * 3, Math.abs(Math.sin(t / 4.5 + q.k)),
          [["#FFB547", "#E8590C"], ["#9ED8FF", "#2563EB"], ["#FFE08A", "#D97706"], ["#F9A8D4", "#BE185D"], ["#C4B5FD", "#6D28D9"]][q.i % 5]);
        break;
      case "colombes":
        q.x += (q.v * 0.5 + 0.45) * sp; if (q.x > W + 30) q.x = -30;
        colombe(x, q.x, 30 + ((q.i * 67) % (H * 0.6)) + Math.sin(t / 30 + q.k) * 5, 10 + q.s * 3, t / 7 + q.k);
        break;
      case "serpentins":
        q.y += q.v * 0.6 * sp; if (q.y > H + 30) q.y = -30;
        x.lineCap = "round";
        for (let k = 0; k < 22; k++) {
          const sy = q.y + k * 1.3, sx = q.x + Math.sin(k / 3 + t / 10 + q.k) * 5, sh = Math.cos(k / 3 + t / 10 + q.k);
          x.strokeStyle = q.c; x.globalAlpha = 0.55 + 0.45 * Math.abs(sh); x.lineWidth = 2.4;
          x.beginPath(); x.moveTo(sx, sy); x.lineTo(q.x + Math.sin((k + 1) / 3 + t / 10 + q.k) * 5, sy + 1.3); x.stroke();
        }
        x.globalAlpha = 1;
        break;
      case "boules": {
        const n = L.p.length, bxx = ((q.i + 0.5) * W) / n, len = 18 + (q.i % 3) * 14, sw = Math.sin(t / 35 + q.i) * 0.16;
        const ex = bxx + Math.sin(sw) * len, ey = Math.cos(sw) * len, col = ["#DC2626", "#F59E0B", "#16A34A", "#2563EB", "#DB2777", "#7C3AED"][q.i % 6];
        x.strokeStyle = clair ? "rgba(140,100,30,.75)" : "rgba(255,230,170,.55)"; x.lineWidth = 0.8; x.beginPath(); x.moveTo(bxx, 0); x.lineTo(ex, ey); x.stroke();
        x.fillStyle = "#d4af37"; x.fillRect(ex - 2, ey, 4, 3);
        const g = x.createRadialGradient(ex - 2, ey + 5, 0.5, ex, ey + 7, 7); g.addColorStop(0, "#fff"); g.addColorStop(0.3, col); g.addColorStop(1, "#111");
        x.fillStyle = g; x.beginPath(); x.arc(ex, ey + 8, 6, 0, 7); x.fill();
        break;
      }
      default:
    }
  }
  if (L.type === "guirlande") {
    x.strokeStyle = "#2b2b2b"; x.lineWidth = 1.2; x.beginPath();
    for (let j = 0; j <= W; j += 4) x.lineTo(j, 8 + Math.abs(Math.sin((j / W) * Math.PI * 3)) * 16);
    x.stroke();
    const nb = Math.max(6, Math.round(W / 22));
    for (let b = 0; b < nb; b++) {
      const gx = ((b + 0.5) * W) / nb, gy = 10 + Math.abs(Math.sin((gx / W) * Math.PI * 3)) * 16, on = 0.35 + 0.65 * Math.max(0, Math.sin(t / 14 + b * 1.7));
      const cc = ["#FF4D4D", "#FFD24D", "#3DDC84", "#4DA3FF", "#FF66CC"][b % 5];
      x.fillStyle = "#555"; x.fillRect(gx - 1.5, gy - 1, 3, 3);
      const hg = x.createRadialGradient(gx, gy + 6, 0, gx, gy + 6, 10); hg.addColorStop(0, cc); hg.addColorStop(1, "rgba(0,0,0,0)");
      x.globalAlpha = on * 0.6; x.fillStyle = hg; x.beginPath(); x.arc(gx, gy + 6, 10, 0, 7); x.fill();
      x.globalAlpha = clair ? 0.75 + 0.25 * on : 0.4 + 0.6 * on; x.fillStyle = cc; x.beginPath(); x.ellipse(gx, gy + 6, 2.6, 4, 0, 0, 7); x.fill();
      x.fillStyle = `rgba(255,255,255,${0.6 * on})`; x.beginPath(); x.ellipse(gx - 0.8, gy + 4.5, 0.7, 1.4, 0, 0, 7); x.fill();
      x.globalAlpha = 1;
    }
  }
  if (L.type === "filante") {
    const ph = t % 170;
    for (let s = 0; s < 14; s++) { x.fillStyle = clair ? `rgba(90,100,170,${0.35 + 0.5 * Math.abs(Math.sin(t / 40 + s))})` : `rgba(255,255,255,${0.2 + 0.5 * Math.abs(Math.sin(t / 40 + s))})`; x.fillRect((s * 37 + 11) % W, (s * 29 + 7) % H, 1.3, 1.3); }
    if (ph < 50) {
      const sx = W * 0.95 - ph * 3.4 * (W / 360), sy = 8 + ph * 1.3;
      const g = x.createLinearGradient(sx, sy, sx + 60, sy - 24); g.addColorStop(0, clair ? "rgba(210,150,20,1)" : "rgba(255,248,220,1)"); g.addColorStop(1, "rgba(160,180,255,0)");
      x.strokeStyle = g; x.lineWidth = 2.2; x.lineCap = "round"; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + 60, sy - 24); x.stroke();
      x.fillStyle = clair ? "#d49a00" : "#fff"; x.beginPath(); x.arc(sx, sy, 2, 0, 7); x.fill();
    }
  }
  if (L.type === "rayons") {
    x.save(); x.translate(W / 2, -14); x.rotate(Math.sin(t / 140) * 0.12); x.globalCompositeOperation = clair ? "source-over" : "lighter";
    for (let r = -5; r <= 5; r++) {
      const w = 0.035 + (r % 2 ? 0 : 0.02), a = 0.14 + 0.08 * Math.sin(t / 50 + r);
      const g = x.createLinearGradient(0, 0, 0, H * 1.3); g.addColorStop(0, clair ? `rgba(235,170,40,${a * 0.9})` : `rgba(255,222,140,${a})`); g.addColorStop(1, "rgba(255,222,140,0)");
      x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.tan(r * 0.16 - w) * H * 1.3, H * 1.3); x.lineTo(Math.tan(r * 0.16 + w) * H * 1.3, H * 1.3); x.fill();
    }
    x.restore();
  }
  if (L.type === "feux") {
    if (t % Math.round(40 / sp) === 1) L.fw.push({ x: R(W * 0.15, W * 0.85), y: R(H * 0.1, H * 0.45), t: 0, c: PAL[Math.floor(R(0, 6))], n: Math.round(R(18, 28)) });
    L.fw = L.fw.filter((f) => f.t < 60);
    for (const f of L.fw) {
      f.t += 1;
      const rr = Math.min(f.t, 30) * 1.4 * Math.min(2, W / 300), al = 1 - f.t / 60;
      for (let a = 0; a < f.n; a++) {
        const an = (a / f.n) * 6.28, px = f.x + Math.cos(an) * rr, py = f.y + Math.sin(an) * rr + f.t * f.t * 0.006;
        x.globalAlpha = al; x.strokeStyle = f.c; x.lineWidth = 1.4; x.beginPath(); x.moveTo(f.x + Math.cos(an) * rr * 0.6, f.y + Math.sin(an) * rr * 0.6); x.lineTo(px, py); x.stroke();
        x.fillStyle = clair ? f.c : "#fff"; x.beginPath(); x.arc(px, py, 1.1, 0, 7); x.fill();
      }
      x.globalAlpha = 1;
    }
  }
}

/**
 * Lance les décorations sur `canvas` (qui prend la taille de son élément). Renvoie la fonction d'arrêt.
 * @param options.types      jusqu'à 5 types (TYPES_DECORATION)
 * @param options.intensite  "legere" | "moyenne" | "forte"
 * @param options.vitesse    "lente" | "normale" | "rapide"
 */
export function demarrerDecorations(canvas, { types = [], intensite = "moyenne", vitesse = "normale" } = {}) {
  const liste = nettoyerDecorations(types);
  if (!canvas || !liste.length || typeof window === "undefined") return () => {};
  const k = INTENSITES[intensite] || 1, sp = VITESSES[vitesse] || 1;
  const x = canvas.getContext("2d");
  if (!x) return () => {};
  let W = 0, H = 0, couches = [], t = 0, raf = 0, fini = false;
  const dimensionner = () => {
    const d = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); x.setTransform(d, 0, 0, d, 0, 0);
    couches = liste.map((ty) => couche(ty, W, H, k));
  };
  const image = () => {
    if (fini) return;
    raf = window.requestAnimationFrame(image);
    if (document.hidden) return;
    dimensionner();
    if (!W) return;
    t += 1;
    if (t === 1 || t % 60 === 0) clair = estClair();
    x.clearRect(0, 0, W, H);
    for (const L of couches) dessiner(L, x, W, H, t, sp);
  };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(dimensionner) : null;
  ro?.observe(canvas);
  image();
  return () => { fini = true; window.cancelAnimationFrame(raf); ro?.disconnect(); x.clearRect(0, 0, W, H); };
}
