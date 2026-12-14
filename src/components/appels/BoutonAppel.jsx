// 1.4.20 — Boutons ronds des appels, animés façon Messenger.
//   BoutonGlisse : Accepter / Refuser — on touche OU on glisse vers le haut ; le bouton suit le doigt,
//                  grossit, revient en ressort si on lâche trop tôt, puis « éclate » (onde) quand c'est validé.
//   Rond         : boutons pendant l'appel — rebond au toucher + onde à chaque appui.
import React, { useEffect, useRef, useState } from "react";

const SEUIL = 70; // px glissés vers le haut pour valider
const DELAI = 230; // ms d'animation avant l'action

export function BoutonGlisse({ couleur, label, onValider, onPresse, children, indice = true, taille = 68 }) {
  const [dy, setDy] = useState(0);
  const [etat, setEtat] = useState("repos"); // repos | tire | valide
  const depart = useRef(null);
  const bouge = useRef(false);
  const minuteur = useRef(null);
  useEffect(() => () => clearTimeout(minuteur.current), []);

  const valider = () => {
    if (etat === "valide") return;
    setEtat("valide");
    setDy(0);
    try { navigator.vibrate?.(18); } catch { /* sans vibreur */ }
    onPresse?.();
    minuteur.current = setTimeout(() => onValider?.(), DELAI);
  };
  const down = (e) => {
    if (etat === "valide") return;
    depart.current = e.clientY;
    bouge.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ancien navigateur */ }
    setEtat("tire");
  };
  const move = (e) => {
    if (depart.current == null) return;
    const d = Math.max(-140, Math.min(0, e.clientY - depart.current));
    if (d < -6) bouge.current = true;
    setDy(d);
  };
  const up = () => {
    if (depart.current == null) return;
    depart.current = null;
    if (!bouge.current || dy <= -SEUIL) valider();
    else { setDy(0); setEtat("repos"); }
  };
  const annuler = () => { depart.current = null; if (etat !== "valide") { setDy(0); setEtat("repos"); } };

  const progres = Math.min(1, -dy / SEUIL);
  const echelle = etat === "valide" ? 1.18 : etat === "tire" ? 1.06 + progres * 0.1 : 1;
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`chay-chevrons ${indice && etat !== "valide" ? "" : "opacity-0"}`} style={{ opacity: indice && etat !== "valide" ? 1 - progres : 0 }} aria-hidden="true">
        <span /><span /><span />
      </div>
      <button
        type="button"
        aria-label={label}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={annuler}
        onClick={(e) => { if (e.detail === 0) valider(); }}
        className="relative grid touch-none select-none place-items-center rounded-full text-white"
        style={{
          width: taille,
          height: taille,
          background: couleur,
          transform: `translateY(${dy}px) scale(${echelle})`,
          transition: etat === "tire" ? "transform 40ms linear, box-shadow .2s" : "transform .45s cubic-bezier(.3,1.6,.5,1), box-shadow .3s",
          boxShadow: `0 10px 30px -8px ${couleur}, 0 0 0 ${Math.round(progres * 14)}px ${couleur}33`,
        }}
      >
        {etat === "valide" && <span className="chay-eclat" style={{ borderColor: couleur }} />}
        <span className="relative">{children}</span>
      </button>
      <span className="text-sm text-white/80">{label}</span>
    </div>
  );
}

export function Rond({ onClick, actif = true, rouge, vert, label, children, grand }) {
  const [vague, setVague] = useState(0);
  const fond = rouge ? "bg-[#E5383B] text-white" : vert ? "bg-[#2BB673] text-white" : actif ? "bg-white/15 text-white backdrop-blur" : "bg-white text-neutral-900";
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={(e) => { setVague((v) => v + 1); onClick?.(e); }}
        aria-label={label}
        className={`chay-rond ${grand ? "h-16 w-16" : "h-14 w-14"} relative grid place-items-center rounded-full ${fond}`}
      >
        {vague > 0 && <span key={vague} className="chay-vague" />}
        <span key={`i${actif}`} className="chay-icone relative">{children}</span>
      </button>
      <span className="text-[11px] text-white/75">{label}</span>
    </div>
  );
}
