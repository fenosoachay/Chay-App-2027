import React, { useEffect, useRef, useState } from "react";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { avancementLigne, ligneActive } from "@/lib/karaoke";
import KaraokeScene from "@/components/media/KaraokeScene";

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

// 1.4.15 : karaoké (Admin › Karaoké) dans le lecteur plein écran. 1.4.16 : affichage dans KaraokeScene (carré aux
// coins arrondis, animation choisie par les admins). Toucher une phrase y amène la musique.
export default function KaraokeParoles({ karaoke, titre, sousTitre, className = "" }) {
  const { seek } = useAudioPlayer();
  const lignes = karaoke.lignes;
  const t = useTempsLisse(true);
  const temps = lignes.map((l) => l.t);
  const active = ligneActive(temps, t);
  return (
    <KaraokeScene lignes={lignes} active={active} rempli={avancementLigne(temps, active, t)} animation={karaoke.animation}
      fond={karaoke.fond} titre={karaoke.titre || titre} sousTitre={sousTitre} onSeek={seek} className={className} />
  );
}
