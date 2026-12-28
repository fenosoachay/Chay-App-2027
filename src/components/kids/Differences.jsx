// 1.4.33 — Trouve les différences (Chay Enfants › Jeux) : deux images presque pareilles, l'une au-dessus de l'autre ;
// toucher chaque différence (sur l'une ou l'autre image). « Aide » fait briller une différence (moins d'étoiles).
// 3, 5 puis 7 différences. Logique : src/lib/differences.js.
import React, { useMemo, useRef, useState } from "react";
import { Lightbulb } from "lucide-react";
import JeuANiveaux from "@/components/kids/JeuANiveaux";
import { HAUTEUR, LARGEUR, differenceTouchee, partieDifferences } from "@/lib/differences";
import { etoilesErreurs } from "@/lib/jeuxNiveaux";
import { jouerSon } from "@/lib/sonsJeu";

// Attributs SVG des scènes (« stroke-width ») en noms React (« strokeWidth »).
const enReact = (a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k.replace(/-([a-z])/g, (_, l) => l.toUpperCase()), v]));

function Element({ e }) {
  if (e.t === "text") return <text {...enReact(e.a)}>{e.txt}</text>;
  const T = e.t;
  return <T {...enReact(e.a)} />;
}

function Image({ elements, trouves, choisis, aide, onToucher, label }) {
  const ref = useRef(null);
  const toucher = (ev) => {
    const b = ref.current.getBoundingClientRect();
    onToucher(((ev.clientX - b.left) / b.width) * LARGEUR, ((ev.clientY - b.top) / b.height) * HAUTEUR);
  };
  return (
    <svg ref={ref} viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} onPointerDown={toucher} className="w-full touch-none select-none overflow-hidden rounded-2xl" role="img" aria-label={label}>
      {elements.map((e) => <Element key={e.id} e={e} />)}
      {choisis.filter((c) => trouves.includes(c.id)).map((c) => (
        <circle key={c.id} cx={c.zone[0]} cy={c.zone[1]} r={c.zone[2]} fill="none" stroke="#2BB673" strokeWidth="1.2" />
      ))}
      {aide && (
        <circle cx={aide.zone[0]} cy={aide.zone[1]} r={aide.zone[2]} fill="#FFB400" opacity="0.35">
          <animate attributeName="opacity" values="0.15;0.55;0.15" dur="1s" repeatCount="indefinite" />
        </circle>
      )}
    </svg>
  );
}

function Plateau({ niveau, partie: graine, onGagne, fini }) {
  const p = useMemo(() => partieDifferences(niveau, graine), [niveau, graine]);
  const [trouves, setTrouves] = useState([]);
  const [erreurs, setErreurs] = useState(0);
  const [aide, setAide] = useState(null);
  const total = p.choisis.length;

  const toucher = (x, y) => {
    if (fini) return;
    const c = differenceTouchee(p.choisis, trouves, x, y);
    if (!c) { setErreurs((e) => e + 0.5); jouerSon("refus"); return; } // un toucher à côté compte peu
    const suivant = [...trouves, c.id];
    setTrouves(suivant);
    if (aide?.id === c.id) setAide(null);
    jouerSon("bon");
    if (suivant.length === total) setTimeout(() => onGagne(etoilesErreurs(Math.floor(erreurs))), 700);
  };
  const demanderAide = () => {
    const reste = p.choisis.find((c) => !trouves.includes(c.id));
    if (!reste || fini) return;
    setAide(reste);
    setErreurs((e) => e + 1);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-foreground/70">{p.scene.nom} : {trouves.length} / {total} trouvées</span>
        <button type="button" onClick={demanderAide} className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1.5 text-sm font-bold">
          <Lightbulb className="h-4 w-4 text-[#FFB400]" /> Aide
        </button>
      </div>
      <div className="space-y-2">
        <Image elements={p.elementsA} trouves={trouves} choisis={p.choisis} aide={aide} onToucher={toucher} label="Image du haut" />
        <Image elements={p.elementsB} trouves={trouves} choisis={p.choisis} aide={aide} onToucher={toucher} label="Image du bas" />
      </div>
    </div>
  );
}

export default function Differences({ profil = null }) {
  return (
    <JeuANiveaux jeu="differences" profil={profil} consigne="Trouve les différences entre les deux images !" couleur="from-[#2BB6C4] to-[#4A6CFE]">
      {(props) => <Plateau key={`${props.niveau}-${props.partie}`} {...props} />}
    </JeuANiveaux>
  );
}
