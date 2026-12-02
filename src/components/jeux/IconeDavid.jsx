import React, { useId } from "react";

// La vie de David (1.4.8) : tête de David couronnée (icône du jeu) et l'Arbre de vie (racine, tronc, couronne).

/** Tête de David avec couronne d'or. */
export default function IconeDavid({ className = "h-10 w-10", ...props }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="9 7 46 46" className={className} aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={`or${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset="1" stopColor="#D4A72C" />
        </linearGradient>
      </defs>
      <path d="M14 40c0-12 8-21 18-21s18 9 18 21c0 3-1 6-3 8H17c-2-2-3-5-3-8z" fill="#4A2C1A" />
      <ellipse cx="32" cy="36" rx="12" ry="13" fill="#E9B48A" />
      <path d="M20 38c1 9 6 15 12 15s11-6 12-15c-2 3-5 4-7 3-2 2-8 2-10 0-2 1-5 0-7-3z" fill="#5A3520" />
      <path d="M27 43c3 1.6 7 1.6 10 0" stroke="#3A2214" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="27.5" cy="35" r="1.6" fill="#2A1A10" />
      <circle cx="36.5" cy="35" r="1.6" fill="#2A1A10" />
      <path d="M24.5 31.5c1.6-1 3.4-1 5 0M34.5 31.5c1.6-1 3.4-1 5 0" stroke="#4A2C1A" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <path d="M19 26l4-12 5 7 4-10 4 10 5-7 4 12z" fill={`url(#or${id})`} stroke="#A47A12" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="19" y="24.5" width="26" height="4" rx="1.5" fill={`url(#or${id})`} stroke="#A47A12" strokeWidth="1" />
      <circle cx="32" cy="18.5" r="1.8" fill="#E0338F" />
      <circle cx="24" cy="21" r="1.4" fill="#4A6CFE" />
      <circle cx="40" cy="21" r="1.4" fill="#4A6CFE" />
    </svg>
  );
}

/** L'Arbre de vie : f1 racine, f2 tronc, f3 couronne (fragments gagnés). `clair` : sur parchemin. */
export function ArbreDeVie({ f1, f2, f3, className = "h-40 w-40", clair = false }) {
  const id = useId().replace(/:/g, "");
  const vide = clair ? "rgba(90,60,20,.22)" : "rgba(255,255,255,.2)";
  return (
    <svg viewBox="0 0 170 180" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`lueur${id}`}>
          <stop offset="0" stopColor="#FFD24D" stopOpacity=".45" />
          <stop offset="1" stopColor="#FFD24D" stopOpacity="0" />
        </radialGradient>
      </defs>
      {f1 && f2 && f3 && <circle cx="85" cy="90" r="80" fill={`url(#lueur${id})`} />}
      <path
        d="M85 150c-10 8-26 10-40 6M85 150c10 8 26 10 40 6M85 150c-4 10-12 16-22 20M85 150c4 10 12 16 22 20"
        stroke={f1 ? "#D4A72C" : vide} strokeWidth="5" fill="none" strokeLinecap="round"
      />
      <path
        d="M78 150c2-20 0-40-6-58l13 6 13-6c-6 18-8 38-6 58z"
        fill={f2 ? "#8B5A2B" : clair ? "rgba(90,60,20,.08)" : "rgba(255,255,255,.1)"} stroke={f2 ? "#D4A72C" : vide} strokeWidth="2"
      />
      {f3 ? (
        <g>
          <circle cx="85" cy="62" r="44" fill="#6B8F3A" />
          <circle cx="58" cy="72" r="24" fill="#7FA845" />
          <circle cx="112" cy="72" r="24" fill="#7FA845" />
          <circle cx="85" cy="40" r="26" fill="#8DB850" />
          {[[66, 58], [98, 48], [110, 80], [76, 84], [88, 30]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" fill="#E0338F" />)}
          <path d="M66 18l6-10 6 7 7-11 7 11 6-7 6 10z" fill="#FFD24D" stroke="#A47A12" strokeWidth="1.5" />
        </g>
      ) : (
        <circle cx="85" cy="58" r="44" fill="none" stroke={vide} strokeWidth="2" strokeDasharray="5 6" />
      )}
    </svg>
  );
}
