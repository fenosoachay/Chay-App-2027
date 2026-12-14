// 1.4.18 — Texte qui défile d'une annonce fête (une ligne par langue, séparées par ✦), en boucle sans trou.
import React from "react";
import { lignesTexte } from "@/lib/fetes";

const DUREES = { lente: 60, normale: 40, rapide: 24 }; // secondes pour une moitié de la piste

export default function TexteFete({ fete, className = "", style: styleExterne }) {
  const lignes = lignesTexte(fete);
  if (!lignes.length) return null;
  const style = fete.style_texte || "or";
  const groupe = Array.from({ length: 3 }, () => lignes).flat();
  const piste = (cle) => (
    <span className="chay-fete-groupe" key={cle} aria-hidden={cle === "b"}>
      {groupe.map((l, i) => <span key={i} className="chay-fete-ligne">{l}<span className="chay-fete-sep" aria-hidden="true">✦</span></span>)}
    </span>
  );
  return (
    <div className={`chay-fete-texte chay-fete-${style} ${className}`} style={styleExterne} role="marquee" aria-label={lignes.join(" · ")}>
      <div className="chay-fete-piste" style={{ animationDuration: `${DUREES[fete.vitesse] || DUREES.normale}s` }}>
        {piste("a")}{piste("b")}
      </div>
    </div>
  );
}
