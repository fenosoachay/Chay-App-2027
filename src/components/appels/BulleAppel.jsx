// 1.4.22 (lot 1) — Appel réduit (comme Messenger), visible sur toutes les pages de l'app :
//  - une miniature flottante (vidéo de l'autre, sinon sa photo) que l'on déplace au doigt ; lâchée, elle se range
//    dans le coin le plus proche, sans cacher l'en-tête ni la barre du bas ; un simple toucher rouvre l'appel ;
//  - un bouton vert en haut « Revenir à l'appel » avec la durée.
// Les deux rouvrent la MÊME session (rien n'est relancé).
// 1.4.24 : rectangle plus grand rempli par l'autre (vidéo ou photo), et MOI en petite incrustation : on voit
// les deux personnes de l'appel.
import React from "react";
import { createPortal } from "react-dom";
import { Phone } from "lucide-react";
import { useDeplacable } from "@/components/appels/deplacable";

const memoire = { coin: "bd" }; // b/h (bas/haut) + d/g (droite/gauche) : gardé tant que l'app est ouverte
const HAUT = 160; // h-40
const LARGE = 112; // w-28

export default function BulleAppel({ children, moi = null, statut, onRevenir }) {
  const { style, handlers } = useDeplacable({
    largeur: LARGE, hauteur: HAUT, memoire, onToucher: onRevenir,
    coins: { haut: "calc(var(--sa-top, 0px) + 7.5rem)", bas: "calc(var(--sa-bottom, 0px) + 6.5rem)" },
  });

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
        {...handlers}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onRevenir(); }}
        className="chay-bulle-appel fixed z-[100] h-40 w-28 touch-none select-none overflow-hidden rounded-2xl bg-neutral-900 text-white shadow-2xl ring-2 ring-[#2BB673]"
        style={style}
      >
        {children}
        {moi && (
          <div className="pointer-events-none absolute right-1.5 top-1.5 h-14 w-10 overflow-hidden rounded-lg bg-neutral-800 shadow-lg ring-1 ring-white/70">
            {moi}
          </div>
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/55 py-1 text-center text-[0.6875rem] font-semibold tabular-nums">{statut}</span>
      </div>
    </>,
    document.body,
  );
}
