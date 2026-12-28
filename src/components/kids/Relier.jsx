// 1.4.33 — Relie par des flèches (Chay Enfants › Jeux) : toucher un élément à gauche, puis son partenaire à droite
// (ou l'inverse). Bonne paire : une flèche verte ; mauvaise : petite secousse (moins d'étoiles, jamais perdu).
// 3-4 ans : chiffre ↔ points ; 5-6 ans : chiffre ↔ mot ; 7 ans et + : image ↔ première lettre. Logique : src/lib/relier.js.
import React, { useMemo, useState } from "react";
import JeuANiveaux from "@/components/kids/JeuANiveaux";
import { partieRelier } from "@/lib/relier";
import { etoilesErreurs } from "@/lib/jeuxNiveaux";
import { jouerSon } from "@/lib/sonsJeu";

const PAS = 22;
const LARG = 32;

function Plateau({ niveau, partie: graine, onGagne, fini }) {
  const { gauche, droite } = useMemo(() => partieRelier(niveau, graine), [niveau, graine]);
  const [choix, setChoix] = useState(null); // { cote: "g" | "d", id }
  const [faits, setFaits] = useState([]);
  const [erreurs, setErreurs] = useState(0);
  const [secousse, setSecousse] = useState(null); // id qui tremble
  const n = gauche.length;
  const H = n * PAS + 6;
  const yDe = (cote, id) => 3 + PAS / 2 + (cote === "g" ? gauche : droite).findIndex((x) => x.id === id) * PAS;

  const toucher = (cote, id) => {
    if (fini || faits.includes(id)) return;
    if (!choix || choix.cote === cote) { setChoix({ cote, id }); jouerSon("clic"); return; }
    if (choix.id === id) {
      const suivant = [...faits, id];
      setFaits(suivant);
      setChoix(null);
      jouerSon("bon");
      if (suivant.length === n) setTimeout(() => onGagne(etoilesErreurs(erreurs)), 700);
    } else {
      setErreurs((e) => e + 1);
      jouerSon("refus");
      setSecousse(id);
      setTimeout(() => setSecousse(null), 300);
      setChoix(null);
    }
  };

  const caseDe = (cote, item, x) => {
    const y = yDe(cote, item.id);
    const fait = faits.includes(item.id);
    const choisi = choix?.cote === cote && choix.id === item.id;
    const long = item.texte.length;
    const taille = /^●+$/.test(item.texte) ? 5 : long > 5 ? 5.5 : 8;
    return (
      <g
        key={`${cote}-${item.id}`}
        onPointerDown={() => toucher(cote, item.id)}
        style={{ cursor: "pointer", transformBox: "fill-box", transformOrigin: "center" }}
        className={secousse === item.id ? "animate-[chay-secousse_0.3s]" : ""}
        role="button"
        aria-label={item.mot || item.texte}
      >
        <rect x={x} y={y - 8.5} width={LARG} height="17" rx="5" fill={fait ? "#DFF7E9" : choisi ? "#FFF1C2" : "#FFFFFF"} stroke={fait ? "#2BB673" : choisi ? "#FFB400" : "#C9C3E8"} strokeWidth={choisi ? 1.2 : 0.7} />
        <text x={x + LARG / 2} y={y + 0.5} fontSize={taille} textAnchor="middle" dominantBaseline="central" fill="#2A2350" fontWeight="800">{item.texte}</text>
        {fait && item.mot && <text x={x + LARG / 2} y={y + 6.3} fontSize="3" textAnchor="middle" fill="#2BB673" fontWeight="700">{item.mot}</text>}
      </g>
    );
  };

  return (
    <div>
      <p className="mb-2 text-center text-sm font-semibold text-foreground/70">Touche un élément à gauche, puis son partenaire à droite.</p>
      <svg viewBox={`0 0 100 ${H}`} className="w-full touch-none select-none rounded-3xl bg-[#F4F1FF]" role="group" aria-label="Relie les paires">
        <defs>
          <marker id="chay-fleche" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 Z" fill="#2BB673" />
          </marker>
        </defs>
        {faits.map((id) => (
          <line key={id} x1={2 + LARG + 1} y1={yDe("g", id)} x2={100 - 2 - LARG - 1.5} y2={yDe("d", id)} stroke="#2BB673" strokeWidth="1.3" markerEnd="url(#chay-fleche)" />
        ))}
        {gauche.map((it) => caseDe("g", it, 2))}
        {droite.map((it) => caseDe("d", it, 100 - 2 - LARG))}
      </svg>
    </div>
  );
}

export default function Relier({ profil = null }) {
  return (
    <JeuANiveaux jeu="relier" profil={profil} consigne="Relie chaque élément à son partenaire avec une flèche !" couleur="from-[#FF8A3D] to-[#FF57B2]">
      {(props) => <Plateau key={`${props.niveau}-${props.partie}`} {...props} />}
    </JeuANiveaux>
  );
}
