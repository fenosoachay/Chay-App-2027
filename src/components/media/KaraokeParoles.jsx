import React, { useEffect, useMemo, useRef, useState } from "react";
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

// 1.4.15 : paroles façon karaoké (comme Spotify) pendant que le chant lié joue : la ligne chantée s'allume et
// reste au centre ; toucher une ligne y amène la musique. Sans synchronisation : les paroles, simplement.
export default function KaraokeParoles({ body, synchro, trackId, className = "" }) {
  const { currentTrack, seek } = useAudioPlayer();
  const lignes = useMemo(() => lignesParole(body), [body]);
  const temps = useMemo(() => lireSynchro(synchro), [synchro]);
  const actuel = Boolean(trackId) && currentTrack?.id === trackId;
  const t = useTempsLisse(actuel && temps.length > 0);
  const active = actuel ? ligneActive(temps, t) : -1;
  const boite = useRef(null);

  useEffect(() => {
    const el = boite.current?.querySelector(`[data-ligne="${active}"]`);
    const b = boite.current;
    if (!el || !b) return;
    b.scrollTo({ top: el.offsetTop - b.clientHeight / 2 + el.clientHeight / 2, behavior: "smooth" });
  }, [active]);

  if (!lignes.length) return null;
  return (
    <div ref={boite} className={`relative overflow-y-auto rounded-3xl bg-gradient-to-b from-[#6B2D6B] to-[#3a1a5c] px-5 py-6 text-white ${className}`}>
      {!temps.length && <p className="mb-3 text-xs font-bold uppercase tracking-wide text-white/60">Paroles</p>}
      {lignes.map((l, i) => {
        const touchable = actuel && temps[i] !== undefined;
        const etat = !temps.length ? "neutre" : i === active ? "active" : i < active ? "passee" : "avenir";
        return (
          <p
            key={i}
            data-ligne={i}
            onClick={touchable ? () => seek(temps[i]) : undefined}
            className={`my-2 font-display font-extrabold leading-snug transition-all duration-300 ${touchable ? "cursor-pointer" : ""} ${
              etat === "active" ? "text-[1.6rem] text-white" : etat === "passee" ? "text-[1.35rem] text-white/45" : etat === "avenir" ? "text-[1.35rem] text-white/70" : "text-[1.2rem] text-white/90"
            }`}
          >
            {l}
          </p>
        );
      })}
    </div>
  );
}
