// 1.4.37 : animation de chargement « vague dorée » : les lettres de CHAY.FR (Playfair Display italique, police
// embarquée) sautent l'une après l'autre, avec un reflet d'or qui glisse. Sans plugin (CSS, voir index.css).
// Réglage « moins d'animations » du téléphone : le mot doré reste affiché, immobile.
import React from "react";

const MOT = "CHAY.FR";
const TAILLES = { sm: "text-2xl", md: "text-4xl", lg: "text-5xl" };

export default function VagueChay({ taille = "md" }) {
  return (
    <div className={`vague-chay whitespace-nowrap ${TAILLES[taille] || TAILLES.md}`} aria-hidden="true">
      {MOT.split("").map((l, i) => (
        <span key={i} style={{ animationDelay: `${i * 0.1}s, ${i * 0.1}s` }}>{l}</span>
      ))}
    </div>
  );
}
