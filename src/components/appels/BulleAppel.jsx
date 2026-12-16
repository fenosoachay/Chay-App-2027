// 1.4.22 (lot 1) — Appel réduit (comme Messenger), visible sur toutes les pages de l'app :
//  - une miniature flottante (vidéo de l'autre, sinon sa photo) que l'on déplace au doigt ; lâchée, elle se range
//    dans le coin le plus proche, sans cacher l'en-tête ni la barre du bas ; un simple toucher rouvre l'appel ;
//  - un bouton vert en haut « Revenir à l'appel » avec la durée.
// Les deux rouvrent la MÊME session (rien n'est relancé).
// 1.4.24 : rectangle plus grand rempli par l'autre (vidéo ou photo), et MOI en petite incrustation : on voit
// les deux personnes de l'appel.
// 1.4.27 (maquette E) : vignette rectangle aux coins peu arrondis (12 px, comme les livres de la Bible), un peu plus
// grande, en pixels (avant : en rem, elle grossissait et s'arrondissait en ovale avec une grande taille de texte) ;
// barre verte sur toute la largeur, sur une ligne ; le haut de l'app est décalé d'autant, pour ne rien cacher.
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Phone } from "lucide-react";
import { useDeplacable } from "@/components/appels/deplacable";

const memoire = { coin: "bd" }; // b/h (bas/haut) + d/g (droite/gauche) : gardé tant que l'app est ouverte
const HAUT = 180;
const LARGE = 128;
const BARRE = 40; // hauteur de la barre « Revenir à l'appel » (px)

/** Hauteur actuelle de la marge du haut (barre d'état), en px. */
function margeHaut() {
  const sonde = document.createElement("div");
  sonde.style.cssText = "position:fixed;top:0;left:0;width:1px;visibility:hidden;pointer-events:none;height:var(--sa-top)";
  document.body.appendChild(sonde);
  const h = sonde.offsetHeight || 0;
  sonde.remove();
  return h;
}

export default function BulleAppel({ children, moi = null, statut, onRevenir }) {
  // La barre se place sous la barre d'état ; tout ce qui suit --sa-top (en-têtes, pages) descend de sa hauteur.
  const [haut, setHaut] = useState(0);
  useEffect(() => {
    const racine = document.documentElement;
    const base = margeHaut();
    const avant = racine.style.getPropertyValue("--chay-barre-etat");
    racine.style.setProperty("--chay-barre-etat", `${base + BARRE}px`);
    setHaut(base);
    return () => {
      if (avant) racine.style.setProperty("--chay-barre-etat", avant);
      else racine.style.removeProperty("--chay-barre-etat");
    };
  }, []);
  const { style, handlers } = useDeplacable({
    largeur: LARGE, hauteur: HAUT, memoire, onToucher: onRevenir,
    coins: { haut: "calc(var(--sa-top, 0px) + 7.5rem)", bas: "calc(var(--sa-bottom, 0px) + 6.5rem)" },
  });

  return createPortal(
    <>
      <button
        type="button"
        onClick={onRevenir}
        className="chay-retour-appel fixed inset-x-0 z-[101] flex items-center gap-2 whitespace-nowrap bg-[#2BB673] px-4 text-[15px] font-bold text-white active:bg-[#25a265]"
        style={{ top: haut, height: BARRE }}
      >
        <Phone className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">Revenir à l'appel</span>
        <span className="shrink-0 tabular-nums font-semibold">{statut}</span>
      </button>
      <div
        role="button"
        tabIndex={0}
        aria-label="Revenir à l'appel (déplaçable)"
        {...handlers}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onRevenir(); }}
        className="chay-bulle-appel fixed z-[100] touch-none select-none overflow-hidden rounded-[12px] bg-neutral-900 text-white shadow-2xl ring-2 ring-[#2BB673]"
        style={{ ...style, width: LARGE, height: HAUT }}
      >
        {children}
        {moi && (
          <div className="pointer-events-none absolute right-1.5 top-1.5 overflow-hidden rounded-[8px] bg-neutral-800 shadow-lg ring-1 ring-white/70" style={{ width: 42, height: 60 }}>
            {moi}
          </div>
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 whitespace-nowrap bg-black/55 py-1 text-center text-[11px] font-semibold tabular-nums">{statut}</span>
      </div>
    </>,
    document.body,
  );
}
