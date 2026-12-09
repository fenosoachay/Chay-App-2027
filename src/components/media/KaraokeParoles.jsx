import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { ligneActive, lireSynchro } from "@/lib/karaoke";
import { lignesParole } from "@/lib/texteHtml";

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

// Place de chaque ligne autour de la ligne chantée (d = écart) : la ligne passée s'efface en fondu.
const PLACE = (d) => ({
  y: d * 4.2, // rem
  o: d === 0 ? 1 : d === -1 ? 0 : d === 1 ? 0.55 : d === 2 ? 0.3 : 0,
  s: d === 0 ? 1 : 0.86,
});

// 1.4.15 : paroles façon karaoké (comme Spotify) pendant que le chant lié joue. Avec les temps réglés par un admin
// (Admin › Karaoké) : quelques lignes seulement, la ligne chantée au centre, la suivante arrive, celle qui est
// passée disparaît en fondu (Web Animations : jouées aussi avec « moins d'animations »). Toucher une ligne y amène
// la musique. Sans temps réglés : les paroles en entier, à faire défiler.
export default function KaraokeParoles({ body, synchro, trackId, className = "" }) {
  const { currentTrack, seek } = useAudioPlayer();
  const lignes = useMemo(() => lignesParole(body), [body]);
  const temps = useMemo(() => lireSynchro(synchro), [synchro]);
  const actuel = Boolean(trackId) && currentTrack?.id === trackId;
  const t = useTempsLisse(actuel && temps.length > 0);
  const active = actuel ? ligneActive(temps, t) : -1;
  const refs = useRef(new Map());
  const avant = useRef(new Map());

  // Glissement et fondu de chaque ligne quand la ligne chantée change.
  useLayoutEffect(() => {
    refs.current.forEach((el, i) => {
      if (!el) return;
      const p = PLACE(i - active);
      const fin = { transform: `translateY(${p.y}rem) scale(${p.s})`, opacity: p.o };
      const debut = avant.current.get(i) || { transform: `translateY(${p.y + 4.2}rem) scale(0.86)`, opacity: 0 };
      el.style.transform = fin.transform;
      el.style.opacity = String(fin.opacity);
      if (debut.transform !== fin.transform || debut.opacity !== fin.opacity) el.animate?.([debut, fin], { duration: 450, easing: "cubic-bezier(.2,.8,.2,1)" });
      avant.current.set(i, fin);
    });
  }, [active]);

  if (!lignes.length) return null;
  const cadre = `relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#6B2D6B] to-[#3a1a5c] text-white ${className}`;

  if (!temps.length) {
    return (
      <div className={`${cadre} overflow-y-auto px-5 py-6`}>
        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-white/60">Paroles</p>
        {lignes.map((l, i) => <p key={i} className="my-2 font-display text-[1.2rem] font-extrabold leading-snug text-white/90">{l}</p>)}
      </div>
    );
  }

  const visibles = [];
  for (let i = Math.max(0, active - 1); i <= Math.min(lignes.length - 1, active + 2); i++) visibles.push(i);
  return (
    <div className={`${cadre} min-h-[16rem]`} aria-live="polite">
      {visibles.map((i) => (
        <p
          key={i}
          ref={(el) => { if (el) refs.current.set(i, el); else { refs.current.delete(i); avant.current.delete(i); } }}
          onClick={actuel ? () => seek(temps[i] ?? 0) : undefined}
          aria-current={i === active ? "true" : undefined}
          className={`absolute inset-x-5 top-[calc(50%-1.6rem)] origin-center cursor-pointer text-center font-display text-[1.55rem] font-extrabold leading-tight ${i === active ? "text-white" : "text-white/90"}`}
        >
          {lignes[i]}
        </p>
      ))}
    </div>
  );
}
