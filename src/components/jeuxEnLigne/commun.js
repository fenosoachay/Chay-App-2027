// 1.4.38 — Jeux en ligne : outils communs des jeux (tirage au sort à graine, physique des billes, canvas).
// Chaque jeu reçoit { graine, onScore, onFin } : onScore(score) pendant la partie (gardé si le temps finit),
// onFin(score) à la fin ; score de 0 à 1 000 (vérifié par le serveur : pocketbase/pb_hooks/lib/defis.js).
import { useEffect, useRef } from "react";

/** Tirage pseudo-aléatoire à graine (mulberry32) : même partie pour tous les joueurs d'un défi. */
export function aleatoire(graine) {
  let a = (Number(graine) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const borne = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * Physique de billes sur un plan (billard, carrom, mini-golf, bowling) : frottement, rebonds sur les bords et les
 * murs (segments), chocs entre billes (élastiques, masses égales), trous. Pas de temps fixe, plusieurs sous-pas.
 * monde = { w, h, billes: [{ x, y, vx, vy, r, id, horsJeu }], murs: [[x1, y1, x2, y2]], trous: [{ x, y, r }],
 *           frottement (par seconde, ex. 0.6), rebond (0..1), bords: true }
 * Renvoie les événements du pas : { tombees: [bille], chocs: n }.
 */
export function avancerMonde(m, dt) {
  const ev = { tombees: [], chocs: 0 };
  const sous = 6;
  const h = dt / sous;
  const f = Math.pow(m.frottement ?? 0.55, h);
  for (let k = 0; k < sous; k++) {
    for (const b of m.billes) {
      if (b.horsJeu) continue;
      b.x += b.vx * h; b.y += b.vy * h;
      b.vx *= f; b.vy *= f;
      if (Math.hypot(b.vx, b.vy) < 4) { b.vx = 0; b.vy = 0; }
      if (m.bords !== false) {
        const e = m.rebond ?? 0.8;
        if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx) * e; ev.chocs++; }
        if (b.x + b.r > m.w) { b.x = m.w - b.r; b.vx = -Math.abs(b.vx) * e; ev.chocs++; }
        if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy) * e; ev.chocs++; }
        if (b.y + b.r > m.h) { b.y = m.h - b.r; b.vy = -Math.abs(b.vy) * e; ev.chocs++; }
      }
      for (const [x1, y1, x2, y2] of m.murs || []) {
        const dx = x2 - x1; const dy = y2 - y1;
        const l2 = dx * dx + dy * dy || 1;
        const t = borne(((b.x - x1) * dx + (b.y - y1) * dy) / l2, 0, 1);
        const px = x1 + t * dx; const py = y1 + t * dy;
        const ex = b.x - px; const ey = b.y - py;
        const d = Math.hypot(ex, ey);
        if (d < b.r && d > 0) {
          const nx = ex / d; const ny = ey / d;
          b.x = px + nx * b.r; b.y = py + ny * b.r;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { const e = m.rebond ?? 0.8; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; ev.chocs++; }
        }
      }
      for (const t of m.trous || []) {
        if (Math.hypot(b.x - t.x, b.y - t.y) < t.r && Math.hypot(b.vx, b.vy) < (t.vmax ?? 1e9)) {
          b.horsJeu = true; b.vx = 0; b.vy = 0; ev.tombees.push(b);
        }
      }
    }
    const bs = m.billes.filter((b) => !b.horsJeu && !b.fixe);
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i]; const c = bs[j];
        const dx = c.x - a.x; const dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.r + c.r;
        if (d < min && d > 0) {
          const nx = dx / d; const ny = dy / d;
          const chev = (min - d) / 2;
          a.x -= nx * chev; a.y -= ny * chev; c.x += nx * chev; c.y += ny * chev;
          const va = a.vx * nx + a.vy * ny; const vc = c.vx * nx + c.vy * ny;
          if (va - vc > 0) {
            const ma = a.masse || 1; const mc = c.masse || 1;
            const p = (2 * (va - vc)) / (ma + mc);
            a.vx -= p * mc * nx * 0.96; a.vy -= p * mc * ny * 0.96;
            c.vx += p * ma * nx * 0.96; c.vy += p * ma * ny * 0.96;
            ev.chocs++;
          }
        }
      }
    }
  }
  return ev;
}

export const auRepos = (m) => m.billes.every((b) => b.horsJeu || (b.vx === 0 && b.vy === 0));

/**
 * Canvas à taille logique fixe (w × h) mis à l'échelle de sa boîte ; dessiner(ctx, t) à chaque image ;
 * renvoie la ref du canvas et une fonction point(evt) -> coordonnées logiques.
 */
export function useCanvas(w, h, dessiner) {
  const ref = useRef(null);
  const dessin = useRef(dessiner);
  dessin.current = dessiner;
  useEffect(() => {
    const c = ref.current;
    if (!c) return undefined;
    let image = 0;
    let avant = performance.now();
    const boucle = (t) => {
      const r = window.devicePixelRatio || 1;
      const lw = c.clientWidth || w;
      if (c.width !== Math.round(lw * r)) { c.width = Math.round(lw * r); c.height = Math.round((lw * h / w) * r); }
      const ctx = c.getContext("2d");
      const s = (lw * r) / w;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      const dt = Math.min(0.033, (t - avant) / 1000);
      avant = t;
      dessin.current(ctx, dt, t);
      image = requestAnimationFrame(boucle);
    };
    image = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(image);
  }, [w, h]);
  const point = (e) => {
    const b = ref.current.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * w, y: ((e.clientY - b.top) / b.height) * h };
  };
  return { ref, point };
}

/** Bille dessinée (ombre légère, reflet). */
export function dessinerBille(ctx, b, couleur, bord = "rgba(0,0,0,.35)") {
  ctx.beginPath(); ctx.arc(b.x + 1.5, b.y + 2, b.r, 0, 7); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fill();
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fillStyle = couleur; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = bord; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, 7); ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fill();
}

/** Tir « tirer vers l'arrière puis lâcher » : vecteur de vitesse depuis le glisser (longueur plafonnée). */
export function vitesseTir(depart, actuel, max = 110, puissance = 9) {
  let dx = depart.x - actuel.x; let dy = depart.y - actuel.y;
  const l = Math.hypot(dx, dy);
  if (l > max) { dx = (dx / l) * max; dy = (dy / l) * max; }
  return { vx: dx * puissance, vy: dy * puissance, force: Math.min(1, l / max) };
}
