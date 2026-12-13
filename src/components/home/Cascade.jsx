import React, { createContext, useContext, useEffect, useRef, useState } from "react";

// 1.4.18 : l'accueil apparaît une chose à la fois, de haut en bas. Chaque bloc attend son tour : pas avant
// `PAS` × son rang depuis l'ouverture, pas avant d'avoir du contenu (sections qui se chargent), et toujours
// `ECART` après le bloc précédent. Un bloc vide (rien à afficher) ne retient pas les suivants.
const PAS = 140;
const ECART = 130;
const Ctx = createContext(null);

export function CascadeAccueil({ children }) {
  const etat = useRef({ debut: Date.now(), dernier: 0 });
  return <Ctx.Provider value={etat.current}>{children}</Ctx.Provider>;
}

export default function Cascade({ rang, className = "", children }) {
  const seq = useContext(Ctx);
  const ref = useRef(null);
  const [visible, setVisible] = useState(() => !seq || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (visible || !seq || !ref.current) return undefined;
    const el = ref.current;
    let minuterie = null;
    const essayer = () => {
      if (minuterie || el.offsetHeight === 0) return;
      const maintenant = Date.now();
      const quand = Math.max(maintenant, seq.debut + rang * PAS, seq.dernier + ECART);
      seq.dernier = quand;
      minuterie = setTimeout(() => setVisible(true), quand - maintenant);
      obs?.disconnect();
    };
    const obs = typeof ResizeObserver === "function" ? new ResizeObserver(essayer) : null;
    obs?.observe(el);
    essayer();
    if (!obs && !minuterie) setVisible(true);
    return () => { obs?.disconnect(); if (minuterie) clearTimeout(minuterie); };
  }, [visible, seq, rang]);
  return (
    <div ref={ref} className={`${className} ${visible ? "animate-float-in" : "opacity-0"}`}>
      {children}
    </div>
  );
}
