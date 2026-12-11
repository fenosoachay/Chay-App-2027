import React, { useLayoutEffect, useRef, useState } from "react";
import { ANIMATION_DEFAUT, cssFond } from "@/lib/karaoke";

// 1.4.16 : affichage du karaoké (lecteur plein écran et démonstrations de l'Admin) : fond en dégradé, titre fixe en
// haut, et au centre la phrase d'avant, la phrase chantée et celle d'après. Le passage d'une phrase à l'autre suit
// l'animation choisie par les admins (ANIMATIONS_KARAOKE). Web Animations : jouées aussi avec « moins d'animations ».
// `pas` : écart entre deux phrases (rem) ; `taille` : taille du texte (rem).

const OPACITE = { [-1]: 0.35, 0: 1, 1: 0.5 };

// Entrée et sortie d'un groupe de trois phrases (toutes les animations sauf « glisse »).
const EFFETS = {
  fondu: {
    entree: [{ opacity: 0 }, { opacity: 1 }],
    sortie: [{ opacity: 1 }, { opacity: 0 }],
    duree: 1300,
  },
  zoom: {
    entree: [{ opacity: 0, transform: "scale(0.9)" }, { opacity: 1, transform: "scale(1)" }],
    sortie: [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.06)" }],
    duree: 1100,
  },
  flou: {
    entree: [{ opacity: 0, filter: "blur(10px)" }, { opacity: 1, filter: "blur(0px)" }],
    sortie: [{ opacity: 1, filter: "blur(0px)" }, { opacity: 0, filter: "blur(10px)" }],
    duree: 1200,
  },
  remplissage: {
    entree: [{ opacity: 0 }, { opacity: 1 }],
    sortie: [{ opacity: 1 }, { opacity: 0 }],
    duree: 800,
  },
};

function Phrase({ texte, d, pas, taille, rempli, onClick }) {
  if (!texte) return null;
  const style = {
    top: `calc(50% - ${taille * 0.6}rem)`,
    transform: `translateY(${d * pas}rem) scale(${d === 0 ? 1 : 0.84})`,
    opacity: OPACITE[d],
    fontSize: `${taille}rem`,
  };
  if (d === 0 && rempli !== undefined) {
    const p = Math.round(rempli * 1000) / 10;
    Object.assign(style, {
      backgroundImage: `linear-gradient(90deg, #ffffff ${p}%, rgba(255,255,255,0.42) ${p}%)`,
      WebkitBackgroundClip: "text",
      backgroundClip: "text",
      color: "transparent",
    });
  }
  return (
    <p onClick={onClick} aria-current={d === 0 ? "true" : undefined} style={style}
      className={`absolute inset-x-4 origin-center text-center font-display font-extrabold leading-tight ${d === 0 && rempli !== undefined ? "" : "drop-shadow"} ${onClick ? "cursor-pointer" : ""}`}>
      {texte}
    </p>
  );
}

/** Un groupe : phrase d'avant, phrase chantée, phrase d'après, figées ; il entre puis sort selon l'effet. */
function Groupe({ lignes, active, sortie, effet, onFini, ...reste }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.animate) { if (sortie) onFini(); return undefined; }
    // L'ancien groupe s'efface d'abord, le nouveau apparaît un peu après : les phrases ne se superposent pas.
    const a = sortie
      ? el.animate(effet.sortie, { duration: effet.duree * 0.55, easing: "ease-in", fill: "forwards" })
      : el.animate(effet.entree, { duration: effet.duree * 0.7, delay: effet.duree * 0.4, easing: "ease-out", fill: "both" });
    if (sortie) a.onfinish = onFini;
    return () => a.cancel();
  }, [sortie]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="absolute inset-0" aria-hidden={sortie ? "true" : undefined}>
      {[-1, 0, 1].map((d) => (
        <Phrase key={d} d={d} texte={lignes[active + d]?.texte} onClick={reste.onSeek ? () => reste.onSeek(lignes[active + d].t) : undefined}
          pas={reste.pas} taille={reste.taille} rempli={d === 0 && !sortie ? reste.rempli : undefined} />
      ))}
    </div>
  );
}

function ScenePlans({ lignes, active, animation, rempli, onSeek, pas, taille }) {
  const effet = EFFETS[animation] || EFFETS[ANIMATION_DEFAUT];
  const [couches, setCouches] = useState(() => [{ cle: active, sortie: false }]);
  const [derniere, setDerniere] = useState(active);
  if (derniere !== active) {
    // Nouvelle phrase : l'ancien groupe sort, le nouveau entre (au plus 2 groupes qui sortent à la fois).
    setDerniere(active);
    setCouches((c) => [...c.filter((x) => x.cle !== active).map((x) => ({ ...x, sortie: true })).slice(-2), { cle: active, sortie: false }]);
  }
  return couches.map((c) => (
    <Groupe key={c.cle} lignes={lignes} active={c.cle} sortie={c.sortie} effet={effet} pas={pas} taille={taille}
      rempli={animation === "remplissage" ? rempli : undefined} onSeek={c.sortie ? undefined : onSeek}
      onFini={() => setCouches((l) => l.filter((x) => !(x.cle === c.cle && x.sortie)))} />
  ));
}

// « Glissement » (animation de la 1.4.15, plus lente) : chaque phrase glisse jusqu'à sa nouvelle place.
function SceneGlisse({ lignes, active, onSeek, pas, taille }) {
  const refs = useRef(new Map());
  const avant = useRef(new Map());
  useLayoutEffect(() => {
    refs.current.forEach((el, i) => {
      if (!el) return;
      const d = i - active;
      const fin = { transform: `translateY(${d * pas}rem) scale(${d === 0 ? 1 : 0.84})`, opacity: OPACITE[d] ?? 0 };
      let debut = avant.current.get(i) || { transform: `translateY(${(d + 1) * pas}rem) scale(0.84)`, opacity: 0 };
      if (el.getAnimations?.().length) {
        const cs = getComputedStyle(el);
        debut = { transform: cs.transform === "none" ? debut.transform : cs.transform, opacity: Number(cs.opacity) };
        el.getAnimations().forEach((a) => a.cancel());
      }
      el.style.transform = fin.transform;
      el.style.opacity = String(fin.opacity);
      if (debut.transform !== fin.transform || debut.opacity !== fin.opacity) {
        el.animate?.([{ transform: debut.transform }, { transform: fin.transform }], { duration: 1400, easing: "cubic-bezier(.45,.05,.25,1)" });
        el.animate?.([{ opacity: debut.opacity }, { opacity: fin.opacity }], { duration: 1700, easing: "ease-in-out" });
      }
      avant.current.set(i, fin);
    });
  }, [active, pas]);
  const visibles = [];
  for (let i = Math.max(0, active - 2); i <= Math.min(lignes.length - 1, active + 2); i++) visibles.push(i);
  return visibles.map((i) => (
    <p key={i} ref={(el) => { if (el) refs.current.set(i, el); else { refs.current.delete(i); avant.current.delete(i); } }}
      onClick={onSeek ? () => onSeek(lignes[i].t) : undefined} aria-current={i === active ? "true" : undefined}
      style={{ top: `calc(50% - ${taille * 0.6}rem)`, fontSize: `${taille}rem` }}
      className={`absolute inset-x-4 origin-center text-center font-display font-extrabold leading-tight drop-shadow ${onSeek ? "cursor-pointer" : ""}`}>
      {lignes[i].texte}
    </p>
  ));
}

export default function KaraokeScene({ lignes, active, rempli = 0, animation, fond, titre, sousTitre, onSeek, pas = 4.4, taille = 1.35, className = "" }) {
  const choix = animation || ANIMATION_DEFAUT;
  return (
    <div className={`relative flex flex-col overflow-hidden rounded-3xl text-white ${className}`} style={{ background: cssFond(fond) }}>
      {titre !== undefined && (
        <div className="shrink-0 px-5 pt-5 text-center">
          <p className="truncate font-display text-lg font-extrabold">{titre}</p>
          {sousTitre && <p className="truncate text-sm text-white/70">{sousTitre}</p>}
        </div>
      )}
      <div className="relative min-h-0 flex-1" aria-live="polite">
        {choix === "glisse"
          ? <SceneGlisse lignes={lignes} active={active} onSeek={onSeek} pas={pas} taille={taille} />
          : <ScenePlans key={choix} lignes={lignes} active={active} animation={choix} rempli={rempli} onSeek={onSeek} pas={pas} taille={taille} />}
      </div>
    </div>
  );
}
