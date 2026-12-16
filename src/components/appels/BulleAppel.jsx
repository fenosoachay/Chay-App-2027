// 1.4.22 (lot 1) — Appel réduit (comme Messenger), visible sur toutes les pages de l'app :
//  - une miniature flottante (vidéo de l'autre, sinon sa photo) que l'on déplace au doigt ; lâchée, elle se range
//    dans le coin le plus proche, sans cacher l'en-tête ni la barre du bas ; un simple toucher rouvre l'appel ;
//  - un bouton vert en haut « Revenir à l'appel » avec la durée.
// Les deux rouvrent la MÊME session (rien n'est relancé).
import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Phone } from "lucide-react";

let coinMemorise = "bd"; // b/h (bas/haut) + d/g (droite/gauche) : gardé tant que l'app est ouverte

const MARGE = 12;
const HAUT = 128; // hauteur de la bulle (h-32)
const LARGE = 96; // largeur (w-24)

function positionCoin(coin) {
  const s = {};
  if (coin[1] === "d") s.right = MARGE; else s.left = MARGE;
  if (coin[0] === "b") s.bottom = `calc(var(--sa-bottom, 0px) + 6.5rem)`; else s.top = `calc(var(--sa-top, 0px) + 7.5rem)`;
  return s;
}

export default function BulleAppel({ children, statut, onRevenir }) {
  const [coin, setCoin] = useState(coinMemorise);
  const [glisse, setGlisse] = useState(null); // { x, y } pendant le déplacement
  const depart = useRef(null);
  const bouge = useRef(false);

  const down = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    depart.current = { px: e.clientX, py: e.clientY, x: r.left, y: r.top };
    bouge.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ancien navigateur */ }
  };
  const move = (e) => {
    const d = depart.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!bouge.current && Math.hypot(dx, dy) < 8) return;
    bouge.current = true;
    const x = Math.min(Math.max(MARGE, d.x + dx), window.innerWidth - LARGE - MARGE);
    const y = Math.min(Math.max(MARGE, d.y + dy), window.innerHeight - HAUT - MARGE);
    setGlisse({ x, y });
  };
  const up = (e) => {
    const d = depart.current;
    depart.current = null;
    if (!d) return;
    if (!bouge.current) { setGlisse(null); onRevenir(); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const nouveau = `${r.top + HAUT / 2 > window.innerHeight / 2 ? "b" : "h"}${r.left + LARGE / 2 > window.innerWidth / 2 ? "d" : "g"}`;
    coinMemorise = nouveau;
    setCoin(nouveau);
    setGlisse(null);
  };

  const style = glisse
    ? { left: glisse.x, top: glisse.y, transition: "none" }
    : { ...positionCoin(coin), transition: "left .3s cubic-bezier(.2,.9,.3,1.2), right .3s, top .3s, bottom .3s" };

  return createPortal(
    <>
      <button
        type="button"
        onClick={onRevenir}
        className="chay-retour-appel fixed left-1/2 z-[101] inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#2BB673] px-4 py-2 text-sm font-bold text-white shadow-lg shadow-[#2BB673]/40 transition active:scale-95"
        style={{ top: "calc(var(--sa-top, 0px) + 4.6rem)" }}
      >
        <Phone className="h-4 w-4" /> Revenir à l'appel
        <span className="tabular-nums font-semibold text-white/90">{statut}</span>
      </button>
      <div
        role="button"
        tabIndex={0}
        aria-label="Revenir à l'appel (déplaçable)"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { depart.current = null; setGlisse(null); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onRevenir(); }}
        className="chay-bulle-appel fixed z-[100] h-32 w-24 touch-none select-none overflow-hidden rounded-2xl bg-neutral-900 text-white shadow-2xl ring-2 ring-[#2BB673]"
        style={style}
      >
        {children}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/55 py-1 text-center text-[0.6875rem] font-semibold tabular-nums">{statut}</span>
      </div>
    </>,
    document.body,
  );
}
