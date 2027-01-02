// 1.4.38 — Jeux en ligne : Billard, Carrom, Mini-golf, Bowling (physique commune : commun.js). Viser : poser le
// doigt, tirer vers l'arrière, lâcher (plus on tire, plus c'est fort). Score de 0 à 1 000.
import React, { useRef, useState } from "react";
import { aleatoire, auRepos, avancerMonde, borne, dessinerBille, useCanvas, vitesseTir } from "./commun";
import { jouerSon } from "@/lib/sonsJeu";

export function Bandeau({ gauche, droite, aide }) {
  return (
    <div className="mb-2 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-extrabold">
        <span className="min-w-0">{gauche}</span>
        <span className="shrink-0 tabular-nums">{droite}</span>
      </div>
      {aide && <p className="text-xs text-foreground/60">{aide}</p>}
    </div>
  );
}

// Dessin de la visée : ligne pointillée dans la direction du tir, longueur = force.
function dessinerVisee(ctx, b, v) {
  if (!v) return;
  const l = Math.hypot(v.vx, v.vy) || 1;
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + (v.vx / l) * (60 + 140 * v.force), b.y + (v.vy / l) * (60 + 140 * v.force)); ctx.stroke();
  ctx.restore();
}

/** Logique commune : un tir à la fois (quand tout est arrêté), visée au doigt, fin quand les tirs sont épuisés. */
function useTir({ monde, bille, peutTirer, surTir }) {
  const visee = useRef(null);
  const handlers = (point) => ({
    onPointerDown: (e) => { if (!peutTirer()) return; e.currentTarget.setPointerCapture?.(e.pointerId); visee.current = { depart: point(e), v: null }; },
    onPointerMove: (e) => { if (!visee.current) return; visee.current.v = vitesseTir(visee.current.depart, point(e)); },
    onPointerUp: () => {
      const v = visee.current?.v; visee.current = null;
      if (!v || v.force < 0.08 || !peutTirer()) return;
      const b = bille();
      b.vx = v.vx; b.vy = v.vy;
      jouerSon("clic");
      surTir();
    },
    onPointerCancel: () => { visee.current = null; },
  });
  return { visee, handlers, monde };
}

// ─────────────────────────────── Billard ───────────────────────────────
export function Billard({ graine, onScore, onFin }) {
  const W = 360; const H = 600; const R = 11;
  const etat = useRef(null);
  const [info, setInfo] = useState({ tirs: 8, empochees: 0, fin: false });
  if (!etat.current) {
    const rnd = aleatoire(graine);
    const billes = [{ id: "blanche", x: W / 2, y: H * 0.78, vx: 0, vy: 0, r: R }];
    const couleurs = ["#f5c84c", "#3b82f6", "#ef4444", "#7c3aed", "#f97316", "#10b981", "#111827"];
    let k = 0;
    for (let rang = 0; rang < 4; rang++) for (let i = 0; i <= rang && k < 7; i++) {
      billes.push({ id: `b${k}`, couleur: couleurs[k++], x: W / 2 + (i - rang / 2) * (2 * R + 1) + (rnd() - 0.5) * 0.6, y: H * 0.3 - rang * (2 * R - 2), vx: 0, vy: 0, r: R });
    }
    const p = 20;
    etat.current = { m: { w: W, h: H, billes, frottement: 0.5, rebond: 0.82, trous: [[p, p], [W - p, p], [p, H / 2], [W - p, H / 2], [p, H - p], [W - p, H - p]].map(([x, y]) => ({ x, y, r: 19 })) }, enCours: false, tirs: 8, empochees: 0, fin: false };
  }
  const e = etat.current;
  const blanche = () => e.m.billes[0];
  const { visee, handlers } = useTir({ monde: e.m, bille: blanche, peutTirer: () => !e.enCours && !e.fin && e.tirs > 0, surTir: () => { e.enCours = true; e.tirs -= 1; setInfo((x) => ({ ...x, tirs: e.tirs })); } });
  const { ref, point } = useCanvas(W, H, (ctx, dt) => {
    if (e.enCours) {
      const ev = avancerMonde(e.m, dt);
      for (const b of ev.tombees) {
        if (b.id === "blanche") { jouerSon("pose"); b.horsJeu = false; b.x = W / 2; b.y = H * 0.78; b.vx = 0; b.vy = 0; e.empochees = Math.max(0, e.empochees - 0.5); }
        else { jouerSon("bon"); e.empochees += 1; }
      }
      if (auRepos(e.m)) {
        e.enCours = false;
        const s = Math.round(Math.min(1000, (e.empochees / 7) * 1000));
        onScore?.(s);
        setInfo({ tirs: e.tirs, empochees: e.empochees, fin: false });
        if (e.tirs <= 0 || e.m.billes.slice(1).every((b) => b.horsJeu)) { e.fin = true; setInfo((x) => ({ ...x, fin: true })); onFin?.(s); }
      }
    }
    ctx.fillStyle = "#5b3a1e"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#0f6b45"; ctx.fillRect(8, 8, W - 16, H - 16);
    for (const t of e.m.trous) { ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fillStyle = "#0a0a0a"; ctx.fill(); }
    for (const b of e.m.billes) if (!b.horsJeu) dessinerBille(ctx, b, b.id === "blanche" ? "#f8fafc" : b.couleur);
    if (!e.enCours) dessinerVisee(ctx, blanche(), visee.current?.v);
  });
  return (
    <div>
      <Bandeau gauche={`Billes empochées : ${Math.floor(info.empochees)} / 7`} droite={`${info.tirs} tirs`} aide="Tirez la blanche vers l'arrière puis lâchez. Blanche dans un trou : une demi-bille en moins." />
      <canvas ref={ref} {...handlers(point)} className="block w-full touch-none select-none rounded-2xl" style={{ aspectRatio: `${W} / ${H}`, maxHeight: "68dvh", objectFit: "contain" }} aria-label="Table de billard" />
    </div>
  );
}

// ─────────────────────────────── Carrom ───────────────────────────────
export function Carrom({ graine, onScore, onFin }) {
  const W = 360; const H = 360; const R = 9;
  const etat = useRef(null);
  const [info, setInfo] = useState({ tirs: 8, pions: 0 });
  if (!etat.current) {
    const rnd = aleatoire(graine);
    const billes = [{ id: "palet", x: W / 2, y: H - 46, vx: 0, vy: 0, r: 13, masse: 1.6 }];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rnd() * 0.2;
      const d = i === 0 ? 0 : 22 + (i % 2) * 6;
      billes.push({ id: `p${i}`, couleur: i % 2 ? "#1f2937" : "#f5e6c8", x: W / 2 + Math.cos(a) * d, y: H / 2 + Math.sin(a) * d, vx: 0, vy: 0, r: R });
    }
    billes[1].couleur = "#dc2626";
    etat.current = { m: { w: W, h: H, billes, frottement: 0.42, rebond: 0.7, trous: [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]].map(([x, y]) => ({ x, y, r: 16 })) }, enCours: false, tirs: 8, pions: 0, fin: false };
  }
  const e = etat.current;
  const palet = () => e.m.billes[0];
  const { visee, handlers } = useTir({ monde: e.m, bille: palet, peutTirer: () => !e.enCours && !e.fin && e.tirs > 0, surTir: () => { e.enCours = true; e.tirs -= 1; setInfo((x) => ({ ...x, tirs: e.tirs })); } });
  const replacer = (x) => { if (!e.enCours) { const p = palet(); p.x = borne(x, 40, W - 40); p.y = H - 46; } };
  const { ref, point } = useCanvas(W, H, (ctx, dt) => {
    if (e.enCours) {
      const ev = avancerMonde(e.m, dt);
      for (const b of ev.tombees) {
        if (b.id === "palet") { jouerSon("pose"); b.horsJeu = false; }
        else { jouerSon("bon"); e.pions += b.couleur === "#dc2626" ? 2 : 1; }
      }
      if (auRepos(e.m)) {
        e.enCours = false;
        const p = palet(); p.x = W / 2; p.y = H - 46; p.vx = 0; p.vy = 0;
        const s = Math.round(Math.min(1000, (e.pions / 10) * 1000));
        onScore?.(s);
        setInfo({ tirs: e.tirs, pions: e.pions });
        if (e.tirs <= 0 || e.m.billes.slice(1).every((b) => b.horsJeu)) { e.fin = true; onFin?.(s); }
      }
    }
    ctx.fillStyle = "#7c4a1f"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f3d9a4"; ctx.fillRect(10, 10, W - 20, H - 20);
    ctx.strokeStyle = "#a0522d"; ctx.lineWidth = 2; ctx.strokeRect(34, H - 60, W - 68, 28);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 46, 0, 7); ctx.stroke();
    for (const t of e.m.trous) { ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fillStyle = "#1a1a1a"; ctx.fill(); }
    for (const b of e.m.billes) if (!b.horsJeu) dessinerBille(ctx, b, b.id === "palet" ? "#e0e7ff" : b.couleur);
    if (!e.enCours) dessinerVisee(ctx, palet(), visee.current?.v);
  });
  return (
    <div>
      <Bandeau gauche={`Pions : ${info.pions} pts (reine rouge = 2)`} droite={`${info.tirs} tirs`} aide="Glissez le palet sur la ligne du bas avec le curseur, puis tirez vers l'arrière et lâchez." />
      <canvas ref={ref} {...handlers(point)} className="block w-full touch-none select-none rounded-2xl" style={{ aspectRatio: "1 / 1", maxHeight: "60dvh" }} aria-label="Plateau de carrom" />
      <label className="mt-2 block text-xs font-bold text-foreground/70" htmlFor="carrom-palet">Position du palet</label>
      <input id="carrom-palet" type="range" min="40" max={W - 40} defaultValue={W / 2} onChange={(ev) => replacer(Number(ev.target.value))} className="w-full" />
    </div>
  );
}

// ─────────────────────────────── Mini-golf ───────────────────────────────
const TROUS_GOLF = [
  { par: 2, depart: [180, 540], trou: [180, 90], murs: [[90, 300, 270, 300]] },
  { par: 3, depart: [70, 540], trou: [290, 80], murs: [[0, 380, 240, 380], [120, 220, 360, 220]] },
  { par: 3, depart: [290, 540], trou: [70, 90], murs: [[130, 420, 360, 420], [0, 280, 230, 280], [130, 150, 130, 280]] },
];
export function MiniGolf({ onScore, onFin }) {
  const W = 360; const H = 600;
  const etat = useRef(null);
  const [info, setInfo] = useState({ trou: 0, coups: 0, total: 0 });
  const nouveauTrou = (i) => {
    const t = TROUS_GOLF[i];
    return { w: W, h: H, frottement: 0.38, rebond: 0.75, murs: t.murs, billes: [{ id: "balle", x: t.depart[0], y: t.depart[1], vx: 0, vy: 0, r: 8 }], trous: [{ x: t.trou[0], y: t.trou[1], r: 12, vmax: 420 }] };
  };
  if (!etat.current) etat.current = { i: 0, m: nouveauTrou(0), coups: 0, scores: [], enCours: false, fin: false };
  const e = etat.current;
  const balle = () => e.m.billes[0];
  const scoreTotal = () => e.scores.reduce((s, x) => s + x, 0);
  const finirTrou = (dans) => {
    const par = TROUS_GOLF[e.i].par;
    const pts = dans ? Math.round(333 * borne((par + 1) / (e.coups + 1), 0, 1.2) / 1.2) : 0;
    e.scores.push(pts);
    onScore?.(scoreTotal());
    if (e.i + 1 >= TROUS_GOLF.length) { e.fin = true; onFin?.(Math.min(1000, scoreTotal())); }
    else { e.i += 1; e.m = nouveauTrou(e.i); e.coups = 0; }
    setInfo({ trou: e.i, coups: e.coups, total: scoreTotal() });
  };
  const { visee, handlers } = useTir({ monde: e.m, bille: balle, peutTirer: () => !e.enCours && !e.fin, surTir: () => { e.enCours = true; e.coups += 1; setInfo((x) => ({ ...x, coups: e.coups })); } });
  const { ref, point } = useCanvas(W, H, (ctx, dt) => {
    if (e.enCours) {
      const ev = avancerMonde(e.m, dt);
      if (ev.tombees.length) { jouerSon("bon"); e.enCours = false; finirTrou(true); }
      else if (auRepos(e.m)) { e.enCours = false; if (e.coups >= 6) finirTrou(false); }
    }
    ctx.fillStyle = "#166534"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#22c55e"; ctx.fillRect(6, 6, W - 12, H - 12);
    ctx.strokeStyle = "#7c2d12"; ctx.lineWidth = 8; ctx.lineCap = "round";
    for (const [x1, y1, x2, y2] of e.m.murs) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    const t = e.m.trous[0];
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fillStyle = "#052e16"; ctx.fill();
    ctx.fillStyle = "#ef4444"; ctx.fillRect(t.x, t.y - 34, 14, 10); ctx.fillStyle = "#111"; ctx.fillRect(t.x - 1, t.y - 34, 2, 34);
    if (!balle().horsJeu) dessinerBille(ctx, balle(), "#ffffff");
    if (!e.enCours) dessinerVisee(ctx, balle(), visee.current?.v);
  });
  return (
    <div>
      <Bandeau gauche={`Trou ${Math.min(info.trou + 1, 3)} / 3 · par ${TROUS_GOLF[Math.min(info.trou, 2)].par}`} droite={`${info.coups} coup${info.coups > 1 ? "s" : ""} · ${info.total} pts`} aide="Tirez la balle vers l'arrière puis lâchez. 6 coups au plus par trou." />
      <canvas ref={ref} {...handlers(point)} className="block w-full touch-none select-none rounded-2xl" style={{ aspectRatio: `${W} / ${H}`, maxHeight: "68dvh" }} aria-label="Parcours de mini-golf" />
    </div>
  );
}

// ─────────────────────────────── Bowling ───────────────────────────────
export function Bowling({ onScore, onFin }) {
  const W = 300; const H = 620;
  const etat = useRef(null);
  const [info, setInfo] = useState({ carreau: 0, lancer: 0, total: 0, dernier: "" });
  const quilles = () => {
    const out = []; let k = 0;
    for (let rang = 0; rang < 4; rang++) for (let i = 0; i <= rang; i++) out.push({ id: `q${k++}`, x: W / 2 + (i - rang / 2) * 34, y: 110 - rang * 28, vx: 0, vy: 0, r: 9, masse: 0.6 });
    return out;
  };
  const nouveauMonde = (restantes) => ({ w: W, h: H, frottement: 0.82, rebond: 0.3, murs: [[30, 0, 30, H], [W - 30, 0, W - 30, H]], billes: [{ id: "boule", x: W / 2, y: H - 60, vx: 0, vy: 0, r: 15, masse: 5 }, ...restantes] });
  if (!etat.current) etat.current = { m: nouveauMonde(quilles()), carreau: 0, lancer: 0, total: 0, enCours: false, fin: false, temps: 0 };
  const e = etat.current;
  const boule = () => e.m.billes[0];
  const { visee, handlers } = useTir({ monde: e.m, bille: boule, peutTirer: () => !e.enCours && !e.fin, surTir: () => { e.enCours = true; e.temps = 0; } });
  const { ref, point } = useCanvas(W, H, (ctx, dt) => {
    if (e.enCours) {
      e.temps += dt;
      avancerMonde(e.m, dt);
      for (const q of e.m.billes.slice(1)) if (!q.tombee && (Math.hypot(q.vx, q.vy) > 25 || q.y > 160 || q.x < 20 || q.x > W - 20)) q.tombee = true;
      const b = boule();
      if ((auRepos(e.m) && e.temps > 0.6) || b.y < 0 || e.temps > 6) {
        e.enCours = false;
        const restantes = e.m.billes.slice(1).filter((q) => !q.tombee);
        const tombees = 10 - restantes.length - (e.lancer === 1 ? e.avant : 0);
        e.total += tombees;
        jouerSon(tombees >= 5 ? "bon" : "pose");
        const strike = e.lancer === 0 && restantes.length === 0;
        if (strike) e.total += 5; // bonus
        let dernier = strike ? "Strike ! +5" : `${tombees} quille${tombees > 1 ? "s" : ""}`;
        if (e.lancer === 0 && !strike) { e.lancer = 1; e.avant = 10 - restantes.length; e.m = nouveauMonde(restantes.map((q) => ({ ...q, vx: 0, vy: 0 }))); }
        else {
          if (e.lancer === 1 && restantes.length === 0) { e.total += 2; dernier = "Spare ! +2"; }
          e.carreau += 1; e.lancer = 0;
          if (e.carreau >= 3) e.fin = true; else e.m = nouveauMonde(quilles());
        }
        const s = Math.round(Math.min(1000, (e.total / 30) * 1000));
        onScore?.(s);
        setInfo({ carreau: e.carreau, lancer: e.lancer, total: e.total, dernier });
        if (e.fin) onFin?.(s);
      }
    }
    ctx.fillStyle = "#3f2a14"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#e9c88f"; ctx.fillRect(30, 0, W - 60, H);
    ctx.fillStyle = "rgba(0,0,0,.08)"; for (let x = 40; x < W - 30; x += 22) ctx.fillRect(x, 0, 2, H);
    for (const q of e.m.billes.slice(1)) if (!q.tombee || Math.hypot(q.vx, q.vy) > 0) dessinerBille(ctx, q, q.tombee ? "#d1d5db" : "#fafafa", "#b91c1c");
    dessinerBille(ctx, boule(), "#1e3a8a");
    if (!e.enCours) dessinerVisee(ctx, boule(), visee.current?.v);
  });
  return (
    <div>
      <Bandeau gauche={`Carreau ${Math.min(info.carreau + 1, 3)} / 3 · lancer ${info.lancer + 1}`} droite={`${info.total} pts`} aide={info.dernier || "Tirez la boule vers l'arrière puis lâchez. Strike : +5 ; spare : +2."} />
      <canvas ref={ref} {...handlers(point)} className="mx-auto block w-full max-w-sm touch-none select-none rounded-2xl" style={{ aspectRatio: `${W} / ${H}`, maxHeight: "68dvh" }} aria-label="Piste de bowling" />
    </div>
  );
}
