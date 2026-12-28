// 1.4.33 — Points à relier (Chay Enfants › Jeux) : toucher les points dans l'ordre 1, 2, 3… ; le dessin apparaît
// et se colorie à la fin. Le prochain point clignote pour les 3-4 ans. Un mauvais point : petite secousse (moins
// d'étoiles). Logique : src/lib/pointsARelier.js.
import React, { useMemo, useRef, useState } from "react";
import JeuANiveaux from "@/components/kids/JeuANiveaux";
import { partiePoints, placeNumero, pointTouche } from "@/lib/pointsARelier";
import { ageDe, etoilesErreurs } from "@/lib/jeuxNiveaux";
import { jouerSon } from "@/lib/sonsJeu";

function Plateau({ niveau, onGagne, fini }) {
  const { dessin, points } = useMemo(() => partiePoints(niveau), [niveau]);
  const [fait, setFait] = useState(1); // nombre de points déjà touchés (le 1 est donné)
  const [erreurs, setErreurs] = useState(0);
  const [secousse, setSecousse] = useState(false);
  const svgRef = useRef(null);
  const guide = ageDe(niveau) === 0;
  const termine = fait >= points.length;
  const petit = points.length > 20;

  const toucher = (e) => {
    if (termine || fini) return;
    const b = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * 110 - 5;
    const y = ((e.clientY - b.top) / b.height) * 110 - 5;
    const i = pointTouche(points, x, y, petit ? 4.5 : 7);
    if (i < 0) return;
    if (i === fait) {
      const suivant = fait + 1;
      setFait(suivant);
      jouerSon(suivant >= points.length ? "bon" : "pose");
      if (suivant >= points.length) setTimeout(() => onGagne(etoilesErreurs(erreurs)), 900);
    } else if (i >= fait) {
      setErreurs((n) => n + 1);
      jouerSon("refus");
      setSecousse(true);
      setTimeout(() => setSecousse(false), 300);
    }
  };

  const trace = points.slice(0, fait).map((p) => p.join(",")).join(" ");
  return (
    <div>
      <p className="mb-2 text-center text-sm font-semibold text-foreground/70">
        {termine ? `${dessin.nom} !` : `Touche le ${fait + 1}`}
      </p>
      <svg
        ref={svgRef}
        viewBox="-5 -5 110 110"
        onPointerDown={toucher}
        className={`aspect-square w-full touch-none select-none rounded-3xl bg-white ${secousse ? "animate-[chay-secousse_0.3s]" : ""}`}
        role="img"
        aria-label={`Points à relier : ${points.length} points`}
      >
        {termine && <polygon points={points.map((p) => p.join(",")).join(" ")} fill={dessin.couleur} opacity="0.85" style={{ transition: "opacity .6s" }} />}
        <polyline points={termine ? `${trace} ${points[0].join(",")}` : trace} fill="none" stroke="#8A56E2" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round" />
        {points.map(([x, y], i) => {
          const [nx, ny] = placeNumero(points, i, petit ? 3.6 : 5);
          const prochain = i === fait && !termine;
          return (
            <g key={i}>
              {prochain && guide && <circle cx={x} cy={y} r="4" fill="#FFB400" opacity="0.45"><animate attributeName="r" values="2.5;5;2.5" dur="1.2s" repeatCount="indefinite" /></circle>}
              <circle cx={x} cy={y} r={petit ? 1.1 : 1.6} fill={i < fait ? "#8A56E2" : "#333"} />
              {!termine && <text x={nx} y={ny} fontSize={petit ? 3 : 4.2} textAnchor="middle" dominantBaseline="central" fill={i < fait ? "#8A56E2" : "#333"} fontWeight="700">{i + 1}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function PointsARelier({ profil = null }) {
  return (
    <JeuANiveaux jeu="points" profil={profil} consigne="Relie les points dans l'ordre pour découvrir le dessin !" couleur="from-[#8A56E2] to-[#FF57B2]">
      {(props) => <Plateau key={`${props.niveau}-${props.partie}`} {...props} />}
    </JeuANiveaux>
  );
}
