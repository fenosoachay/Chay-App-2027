import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";

// Parole liée à une musique (1.3.25) : petit rond lecture/pause, en haut à droite de la parole (comme le bouton de
// la Webradio du site). La musique passe par le lecteur de l'app : barre de notification pendant la lecture, et
// elle continue si on ferme la parole. Pas de plein écran (piste « discrète »).
// 1.4.18 (Les chants) : `onFin` appelé quand la musique se termine ; `lancer` = démarrer dès qu'elle est prête.
export default function LecteurParole({ musiqueId, titreParole, onFin, lancer = false, libelle = false }) {
  const { currentTrack, isPlaying, play, toggle } = useAudioPlayer();
  const [piste, setPiste] = useState(null);

  useEffect(() => {
    if (!musiqueId) return undefined;
    let vivant = true;
    base44.entities.MusicTrack.filter({ id: musiqueId }, "-created_date", 1)
      .then((rows) => { if (vivant && rows?.[0]?.audio_url) setPiste(rows[0]); })
      .catch(() => {});
    return () => { vivant = false; };
  }, [musiqueId]);

  const finRef = useRef(onFin);
  finRef.current = onFin;
  const jouer = (p) => play({ ...p, discret: true, subtitle: p.artist || titreParole || "Paroles", ...(onFin ? { onEnded: () => finRef.current?.() } : {}) });
  const dejaLance = useRef(false);
  useEffect(() => {
    if (!lancer || !piste || dejaLance.current) return;
    dejaLance.current = true;
    jouer(piste);
  }, [lancer, piste]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!piste) return null;
  const actuelle = currentTrack?.id === piste.id;
  const joue = actuelle && isPlaying;
  const appuyer = () => {
    if (actuelle) toggle();
    else jouer(piste);
  };

  // 1.4.28 : plus de halo qui pulse (la fenêtre des paroles semblait bouger) ; en lecture, un anneau fixe.
  // `libelle` : bouton large « Écouter » / « Pause » (fenêtre des paroles) ; sinon bouton rond (chants de l'accueil).
  const couleur = joue ? "bg-gradient-to-br from-[#ffd66b] to-[#f0a81c] ring-2 ring-[#f5b93a]/60 ring-offset-2 ring-offset-background" : "bg-gradient-to-br from-[#ffe08a] to-[#f5b93a]";
  return (
    <button
      type="button"
      onClick={appuyer}
      aria-label={joue ? "Pause" : `Écouter ${piste.title || "la musique"}`}
      title={piste.title || "Écouter"}
      className={`relative inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full text-[#1a1206] shadow-[0_4px_14px_rgba(245,180,40,0.35)] transition active:scale-95 ${libelle ? "px-4 text-sm font-bold" : "w-10"} ${couleur}`}
    >
      {joue ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className={`h-4 w-4 ${libelle ? "" : "ml-0.5"}`} fill="currentColor" />}
      {libelle && <span>{joue ? "Pause" : "Écouter"}</span>}
    </button>
  );
}
