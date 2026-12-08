import React, { useRef, useState } from "react";
import { couleurDuCercle } from "@/lib/bibleConstants";

// 1.4.15 : cercle chromatique pour surligner avec n'importe quelle couleur : on touche ou on glisse sur le cercle
// (l'angle donne la teinte, la distance au centre la vivacité), puis « Surligner ».
export default function CercleChromatique({ onChoisir, taille = 168 }) {
  const ref = useRef(null);
  const [choix, setChoix] = useState({ couleur: "#f5c518", x: 0.5, y: 0.08 });
  const lire = (e) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = (e.touches?.[0]?.clientX ?? e.clientX) - r.left;
    const py = (e.touches?.[0]?.clientY ?? e.clientY) - r.top;
    const dx = px - r.width / 2;
    const dy = py - r.height / 2;
    const rayon = r.width / 2;
    const d = Math.min(1, Math.hypot(dx, dy) / rayon);
    const teinte = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    const a = Math.atan2(dy, dx);
    setChoix({ couleur: couleurDuCercle(teinte, d), x: 0.5 + (Math.cos(a) * d) / 2, y: 0.5 + (Math.sin(a) * d) / 2 });
  };
  return (
    <div className="flex items-center gap-4">
      <div
        ref={ref}
        role="slider"
        aria-label="Cercle chromatique : choisir une couleur"
        aria-valuetext={choix.couleur}
        tabIndex={0}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); lire(e); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") lire(e); }}
        className="relative shrink-0 touch-none rounded-full shadow-inner"
        style={{
          width: taille,
          height: taille,
          background: "radial-gradient(circle closest-side, #fff 0%, rgba(255,255,255,0) 100%), conic-gradient(from 0deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35),0_2px_6px_rgba(0,0,0,0.35)]"
          style={{ left: `${choix.x * 100}%`, top: `${choix.y * 100}%`, background: choix.couleur }}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="h-10 w-full rounded-xl border border-border" style={{ background: `${choix.couleur}99` }} aria-hidden="true" />
        <button type="button" onClick={() => onChoisir(choix.couleur)} className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
          Surligner
        </button>
      </div>
    </div>
  );
}
