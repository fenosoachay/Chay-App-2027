// 1.4.18 — Décorations d'une annonce fête sur un <canvas> (moteur : src/lib/decorationsFete.js).
// Jamais de toucher capté ; rien si le téléphone demande de réduire les animations.
// 1.4.31 : rien non plus sur les écrans qui clignotaient (Huawei / Honor, Android 9 ou plus ancien) ;
// les autres appareils (même en rendu allégé) gardent les décorations.
import React, { useEffect, useRef } from "react";
import { demarrerDecorations } from "@/lib/decorationsFete";
import { ecranFragile } from "@/lib/renduLeger";

const reduit = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function DecorationsFete({ types = [], intensite = "moyenne", vitesse = "normale", className = "", style }) {
  const ref = useRef(null);
  const cle = types.join(",");
  const leger = typeof navigator !== "undefined" && ecranFragile(navigator);
  useEffect(() => {
    if (!ref.current || !types.length || reduit() || leger) return undefined;
    return demarrerDecorations(ref.current, { types, intensite, vitesse });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, intensite, vitesse]);
  if (!types.length || leger) return null;
  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none ${className}`} style={style} />;
}
