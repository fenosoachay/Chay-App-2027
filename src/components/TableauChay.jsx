// 1.4.36 : animation de chargement « tableau d'aéroport » : chaque case de CHAY.FR fait défiler des lettres puis
// s'arrête sur la bonne, de gauche à droite ; ça recommence en boucle. Sans plugin (React + CSS).
// Réglage « moins d'animations » du téléphone : le mot reste affiché, sans défilement.
import React, { useEffect, useState } from "react";

const MOT = "CHAY.FR";
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ.#@";
const reduit = () => {
  try {
    return document.documentElement.hasAttribute("data-reduce-motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

export default function TableauChay({ taille = "md" }) {
  const [cases, setCases] = useState(() => MOT.split("").map((c) => ({ c, ok: true })));
  useEffect(() => {
    if (reduit()) return undefined;
    let tick = 0;
    const t = setInterval(() => {
      tick = (tick + 1) % 48; // 48 × 55 ms ≈ 2,6 s par tour
      setCases(MOT.split("").map((c, i) => {
        const fin = 6 + i * 3;
        if (tick >= fin) return { c, ok: true };
        return { c: ALPHABET[Math.floor(Math.random() * ALPHABET.length)], ok: false };
      }));
    }, 55);
    return () => clearInterval(t);
  }, []);
  const dim = taille === "sm" ? "h-7 w-5 text-base" : taille === "lg" ? "h-12 w-9 text-3xl" : "h-9 w-7 text-xl";
  return (
    <div className="flex gap-1" aria-hidden="true">
      {cases.map((k, i) => (
        <span
          key={i}
          className={`relative grid place-items-center rounded-md bg-[#2a1650] font-mono font-bold shadow-inner ${dim} ${k.ok ? "text-[#f9a8d4]" : "text-white"}`}
        >
          {k.c}
          <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/50" />
        </span>
      ))}
    </div>
  );
}
