// 1.4.38 — Jeux en ligne : Fléchettes et Tir à l'arc. Le viseur bouge tout seul : touchez l'écran au bon moment.
import React, { useRef, useState } from "react";
import { aleatoire, useCanvas } from "./commun";
import { Bandeau } from "./JeuxBilles";
import { jouerSon } from "@/lib/sonsJeu";

// Cible de fléchettes : 20 secteurs (ordre officiel), double (bord), triple (milieu), bull 25 / 50.
const SECTEURS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export function pointsFlechette(dx, dy, R) {
  const d = Math.hypot(dx, dy) / R;
  if (d <= 0.05) return 50;
  if (d <= 0.11) return 25;
  if (d > 1) return 0;
  let a = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0° en haut, sens horaire
  if (a < 0) a += 360;
  const n = SECTEURS[Math.floor(((a + 9) % 360) / 18)];
  if (d >= 0.58 && d <= 0.65) return n * 3;
  if (d >= 0.93) return n * 2;
  return n;
}

export function Flechettes({ graine, onScore, onFin }) {
  const W = 360; const H = 420; const C = { x: 180, y: 200 }; const R = 150;
  const etat = useRef(null);
  const [info, setInfo] = useState({ reste: 9, total: 0, dernier: "" });
  if (!etat.current) { const rnd = aleatoire(graine); etat.current = { t: 0, phase: rnd() * 6, impacts: [], reste: 9, total: 0, fin: false, vitesse: 1 + rnd() * 0.3 }; }
  const e = etat.current;
  const viseur = () => ({ x: C.x + Math.sin(e.t * 1.7 * e.vitesse + e.phase) * 120, y: C.y + Math.sin(e.t * 2.3 * e.vitesse + e.phase * 1.3) * 110 });
  const lancer = () => {
    if (e.fin || e.reste <= 0) return;
    const v = viseur();
    const p = pointsFlechette(v.x - C.x, v.y - C.y, R);
    e.impacts.push(v); e.reste -= 1; e.total += p; e.vitesse += 0.08;
    jouerSon(p >= 40 ? "bon" : "clic");
    const s = Math.round(Math.min(1000, (e.total / 300) * 1000));
    onScore?.(s);
    setInfo({ reste: e.reste, total: e.total, dernier: p === 50 ? "Dans le mille : 50 !" : `${p} point${p > 1 ? "s" : ""}` });
    if (e.reste <= 0) { e.fin = true; onFin?.(s); }
  };
  const { ref } = useCanvas(W, H, (ctx, dt) => {
    e.t += dt;
    ctx.fillStyle = "#0b1020"; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 20; i++) {
      const a0 = ((i * 18 - 9 - 90) * Math.PI) / 180; const a1 = a0 + (18 * Math.PI) / 180;
      for (const [r0, r1, c] of [[0, 1, i % 2 ? "#f5f0e1" : "#111"], [0.58, 0.65, i % 2 ? "#15803d" : "#b91c1c"], [0.93, 1, i % 2 ? "#15803d" : "#b91c1c"]]) {
        ctx.beginPath(); ctx.moveTo(C.x + Math.cos(a0) * R * r0, C.y + Math.sin(a0) * R * r0);
        ctx.arc(C.x, C.y, R * r1, a0, a1); ctx.arc(C.x, C.y, R * r0, a1, a0, true); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
      }
    }
    ctx.beginPath(); ctx.arc(C.x, C.y, R * 0.11, 0, 7); ctx.fillStyle = "#15803d"; ctx.fill();
    ctx.beginPath(); ctx.arc(C.x, C.y, R * 0.05, 0, 7); ctx.fillStyle = "#b91c1c"; ctx.fill();
    ctx.fillStyle = "#e5e7eb"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    SECTEURS.forEach((n, i) => { const a = ((i * 18 - 90) * Math.PI) / 180; ctx.fillText(String(n), C.x + Math.cos(a) * (R + 12), C.y + Math.sin(a) * (R + 12)); });
    for (const p of e.impacts) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fillStyle = "#facc15"; ctx.fill(); ctx.strokeStyle = "#000"; ctx.stroke(); }
    if (!e.fin) {
      const v = viseur();
      ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(v.x, v.y, 12, 0, 7); ctx.moveTo(v.x - 18, v.y); ctx.lineTo(v.x + 18, v.y); ctx.moveTo(v.x, v.y - 18); ctx.lineTo(v.x, v.y + 18); ctx.stroke();
    }
  });
  return (
    <div>
      <Bandeau gauche={`${info.total} points`} droite={`${info.reste} fléchette${info.reste > 1 ? "s" : ""}`} aide={info.dernier || "Touchez l'écran quand le viseur bleu est sur la case voulue. Triple 20 = 60."} />
      <canvas ref={ref} onPointerDown={lancer} className="block w-full touch-none select-none rounded-2xl" style={{ aspectRatio: `${W} / ${H}`, maxHeight: "62dvh" }} aria-label="Cible de fléchettes" />
    </div>
  );
}

export function TirArc({ graine, onScore, onFin }) {
  const W = 360; const H = 460; const C = { x: 180, y: 190 }; const R = 140;
  const etat = useRef(null);
  const [info, setInfo] = useState({ reste: 6, total: 0, dernier: "" });
  if (!etat.current) {
    const rnd = aleatoire(graine);
    etat.current = { t: 0, vents: Array.from({ length: 6 }, () => Math.round((rnd() * 2 - 1) * 10) / 10), fleches: [], reste: 6, total: 0, fin: false, phase: rnd() * 6 };
  }
  const e = etat.current;
  const vent = () => e.vents[6 - e.reste] || 0;
  const viseur = () => ({ x: C.x + Math.sin(e.t * 1.4 + e.phase) * 70 + Math.sin(e.t * 3.1) * 12, y: C.y + Math.cos(e.t * 1.9 + e.phase) * 60 });
  const tirer = () => {
    if (e.fin || e.reste <= 0) return;
    const v = viseur();
    const impact = { x: v.x + vent() * 22, y: v.y + 8 };
    const d = Math.hypot(impact.x - C.x, impact.y - C.y) / R;
    const p = d > 1 ? 0 : Math.max(1, 10 - Math.floor(d * 10));
    e.fleches.push(impact); e.reste -= 1; e.total += p;
    jouerSon(p >= 8 ? "bon" : "clic");
    const s = Math.round((e.total / 60) * 1000);
    onScore?.(s);
    setInfo({ reste: e.reste, total: e.total, dernier: p === 10 ? "Dans le 10 !" : `${p} point${p > 1 ? "s" : ""}` });
    if (e.reste <= 0) { e.fin = true; onFin?.(s); }
  };
  const { ref } = useCanvas(W, H, (ctx, dt) => {
    e.t += dt;
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#7dd3fc"); g.addColorStop(1, "#bbf7d0");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const couleurs = ["#f8fafc", "#f8fafc", "#111827", "#111827", "#2563eb", "#2563eb", "#dc2626", "#dc2626", "#facc15", "#facc15"];
    for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.arc(C.x, C.y, R * (1 - i / 10), 0, 7); ctx.fillStyle = couleurs[i]; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.stroke(); }
    for (const f of e.fleches) { ctx.fillStyle = "#7c2d12"; ctx.beginPath(); ctx.arc(f.x, f.y, 4, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + 10, f.y + 14); ctx.stroke(); }
    if (!e.fin) {
      const v = viseur();
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(v.x, v.y, 14, 0, 7); ctx.moveTo(v.x - 20, v.y); ctx.lineTo(v.x + 20, v.y); ctx.moveTo(v.x, v.y - 20); ctx.lineTo(v.x, v.y + 20); ctx.stroke();
      // Vent : flèche en bas
      const vt = vent();
      ctx.fillStyle = "#0f172a"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`Vent ${vt === 0 ? "nul" : `${Math.abs(vt).toFixed(1)} ${vt > 0 ? "→" : "←"}`}`, W / 2, H - 24);
    }
  });
  return (
    <div>
      <Bandeau gauche={`${info.total} points`} droite={`${info.reste} flèche${info.reste > 1 ? "s" : ""}`} aide={info.dernier || "Touchez l'écran pour tirer. Le vent pousse la flèche : visez un peu à côté."} />
      <canvas ref={ref} onPointerDown={tirer} className="block w-full touch-none select-none rounded-2xl" style={{ aspectRatio: `${W} / ${H}`, maxHeight: "62dvh" }} aria-label="Cible de tir à l'arc" />
    </div>
  );
}
