// 1.4.18 — Slogan « The Path of Perfection. » (Great Vibes, écrit de gauche à droite comme une signature) et
// arabesque « luxe vintage » (deux lignes courbées, volutes, petit losange) qui se dessine du centre vers les côtés.
// Styles et animations : src/index.css (.chay-slogan, .chay-orn). Mouvement réduit : affichage direct.
import React, { useEffect, useId } from "react";
import "@fontsource/great-vibes";

export const SLOGAN = "The Path of Perfection.";

// Animations déjà jouées depuis l'ouverture de l'app (accueil : une seule fois, pas à chaque retour).
const joues = new Set();

function useUneFois(cle) {
  const deja = !!cle && joues.has(cle);
  useEffect(() => { if (cle) joues.add(cle); }, [cle]);
  return !deja;
}

/**
 * @param couleur  couleur du texte (par défaut : jaune or brillant)
 * @param taille   taille de police (px)
 * @param delai    départ de l'écriture (s)
 * @param duree    durée de l'écriture (s)
 * @param cle      si donnée : animation jouée une seule fois par ouverture de l'app
 */
export default function Slogan({ couleur, taille = 40, delai = 0, duree = 2.8, cle, className = "" }) {
  const animer = useUneFois(cle);
  // Sans `couleur` : jaune or du badge « Voici le contenu de la notification », avec une légère brillance (index.css).
  return (
    <span
      className={`chay-slogan ${couleur ? "" : "chay-slogan-or"} ${animer ? "chay-slogan-anim" : ""} ${className}`}
      style={{ color: couleur, fontSize: taille, animationDelay: `${delai}s`, animationDuration: `${duree}s` }}
    >
      {SLOGAN}
    </span>
  );
}

/**
 * Arabesque A : deux lignes courbées symétriques (volutes) et un petit losange au centre.
 * @param degrade  true : dégradé jaune doré au lieu de `couleur`
 */
export function Arabesque({ couleur = "#fff", degrade = false, largeur = 260, delai = 0, cle, className = "" }) {
  const animer = useUneFois(cle);
  const id = `chay-orn-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const trait = degrade ? { stroke: `url(#${id})` } : undefined;
  const plein = degrade ? { fill: `url(#${id})` } : undefined;
  return (
    <svg
      viewBox="0 0 300 40"
      width={largeur}
      aria-hidden="true"
      className={`chay-orn ${animer ? "chay-orn-anim" : ""} ${className}`}
      style={{ color: couleur, "--chay-orn-delai": `${delai}s` }}
    >
      {degrade && (
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#F5D27A" />
            <stop offset="0.5" stopColor="#E0A82E" />
            <stop offset="1" stopColor="#F5D27A" />
          </linearGradient>
        </defs>
      )}
      <path style={trait} d="M150 22 C130 22 118 12 100 14 C84 16 80 28 66 27 C56 26 54 18 60 15 C66 12 70 20 64 22" />
      <path style={trait} d="M150 22 C170 22 182 12 200 14 C216 16 220 28 234 27 C244 26 246 18 240 15 C234 12 230 20 236 22" />
      <path style={trait} d="M112 26 C126 31 138 28 150 22 C162 28 174 31 188 26" />
      <path style={plein} className="chay-orn-pt" d="M150 17 L153 22 L150 27 L147 22 Z" />
    </svg>
  );
}
