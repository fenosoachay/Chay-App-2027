import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { cssFond, ligneActive } from "@/lib/karaoke";

/** Temps de lecture lissé (le lecteur ne donne la position que quelques fois par seconde). */
function useTempsLisse(actif) {
  const { currentTime, isPlaying } = useAudioPlayer();
  const repere = useRef({ t: 0, a: 0 });
  const [t, setT] = useState(currentTime || 0);
  useEffect(() => { repere.current = { t: currentTime || 0, a: performance.now() }; setT(currentTime || 0); }, [currentTime]);
  useEffect(() => {
    if (!actif || !isPlaying) return undefined;
    let id;
    const tour = () => {
      setT(repere.current.t + (performance.now() - repere.current.a) / 1000);
      id = requestAnimationFrame(tour);
    };
    id = requestAnimationFrame(tour);
    return () => cancelAnimationFrame(id);
  }, [actif, isPlaying]);
  return t;
}
export { useTempsLisse };

// Place de chaque ligne autour de la phrase chantée (d = écart) : celle d'avant s'efface en douceur, celle d'après
// apparaît en douceur ; les autres sont invisibles.
const PLACE = (d) => ({
  y: d * 4.6, // rem
  o: d === 0 ? 1 : d === -1 ? 0.35 : d === 1 ? 0.5 : 0,
  s: d === 0 ? 1 : 0.84,
});

// 1.4.15 : karaoké (Admin › Karaoké) dans le lecteur plein écran : fond en dégradé, titre fixe en haut, et trois
// phrases au centre : celle d'avant (qui s'efface), la phrase chantée, celle d'après (qui apparaît). Web Animations :
// jouées aussi avec « moins d'animations ». Toucher une phrase y amène la musique.
export default function KaraokeParoles({ karaoke, titre, sousTitre, className = "" }) {
  const { seek } = useAudioPlayer();
  const lignes = karaoke.lignes;
  const t = useTempsLisse(true);
  const active = ligneActive(lignes.map((l) => l.t), t);
  const refs = useRef(new Map());
  const avant = useRef(new Map());

  useLayoutEffect(() => {
    refs.current.forEach((el, i) => {
      if (!el) return;
      const p = PLACE(i - active);
      const fin = { transform: `translateY(${p.y}rem) scale(${p.s})`, opacity: p.o };
      // Départ : là où la phrase se trouve vraiment à cet instant (même au milieu d'un glissement), pour ne jamais sauter.
      let debut = avant.current.get(i) || { transform: `translateY(${p.y + 4.6}rem) scale(0.84)`, opacity: 0 };
      if (el.getAnimations?.().length) {
        const cs = getComputedStyle(el);
        debut = { transform: cs.transform === "none" ? debut.transform : cs.transform, opacity: Number(cs.opacity) };
        el.getAnimations().forEach((a) => a.cancel());
      }
      el.style.transform = fin.transform;
      el.style.opacity = String(fin.opacity);
      // Glissement long et doux (accélère puis ralentit), fondu un peu plus lent que le glissement.
      if (debut.transform !== fin.transform || debut.opacity !== fin.opacity) {
        el.animate?.([{ transform: debut.transform }, { transform: fin.transform }], { duration: 1100, easing: "cubic-bezier(.45,.05,.25,1)" });
        el.animate?.([{ opacity: debut.opacity }, { opacity: fin.opacity }], { duration: 1400, easing: "ease-in-out" });
      }
      avant.current.set(i, fin);
    });
  }, [active]);

  const visibles = [];
  for (let i = Math.max(0, active - 2); i <= Math.min(lignes.length - 1, active + 2); i++) visibles.push(i);
  return (
    <div className={`relative flex flex-col overflow-hidden rounded-3xl text-white ${className}`} style={{ background: cssFond(karaoke.fond) }}>
      <div className="shrink-0 px-5 pt-5 text-center">
        <p className="truncate font-display text-lg font-extrabold">{karaoke.titre || titre}</p>
        {sousTitre && <p className="truncate text-sm text-white/70">{sousTitre}</p>}
      </div>
      <div className="relative min-h-[15rem] flex-1" aria-live="polite">
        {visibles.map((i) => (
          <p
            key={i}
            ref={(el) => { if (el) refs.current.set(i, el); else { refs.current.delete(i); avant.current.delete(i); } }}
            onClick={() => seek(lignes[i].t)}
            aria-current={i === active ? "true" : undefined}
            className="absolute inset-x-5 top-[calc(50%-1.7rem)] origin-center cursor-pointer text-center font-display text-[1.6rem] font-extrabold leading-tight drop-shadow"
          >
            {lignes[i].texte}
          </p>
        ))}
      </div>
    </div>
  );
}
