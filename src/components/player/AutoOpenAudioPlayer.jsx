import React, { useEffect, useRef, useState } from "react";
import { subscribeMediaControl } from "@/lib/mediaControl";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import PlayerFullscreen from "@/components/player/PlayerFullscreen";
import { OPEN_PLAYER_EVENT } from "@/lib/playerUi";
import { chargerImages } from "@/components/player/ImagesDefilantes";

const AUDIO_TYPES = new Set(["audio", "music", "sermon", "sermons", "predication", "bible"]);

// Ouvre directement le lecteur plein écran quand l'utilisateur lance une musique / prédication
// (plus de mini-lecteur). Réduire le lecteur ne coupe pas la lecture.
// 1.4.24 : le titre SUIVANT qui démarre tout seul (fin de chanson, fondu, « suivant » de la notification) ne
// rouvre plus le lecteur par-dessus ce qu'on fait : seul un lancement par l'utilisateur (compteur `ouverture`).
// Décembre 2026 : le lecteur doit TOUJOURS pouvoir se rouvrir pendant l'écoute : un petit bouton rond
// « En lecture » (barres qui dansent) reste en bas à droite tant qu'un titre est chargé et le lecteur fermé ;
// toucher la notification de lecture d'Android le rouvre aussi (MainActivity, événement chay-open-audio-player).
export default function AutoOpenAudioPlayer() {
  const [control, setControl] = useState(null);
  const [open, setOpen] = useState(false);
  const { currentTrack, isPlaying, ouverture = 0 } = useAudioPlayer();
  const ouvertureVue = useRef(ouverture);
  const lastKeyRef = useRef(null);

  useEffect(() => subscribeMediaControl(setControl), []);

  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_PLAYER_EVENT, reopen);
    return () => window.removeEventListener(OPEN_PLAYER_EVENT, reopen);
  }, []);

  const isAudio = Boolean(control) && (AUDIO_TYPES.has(control.type) || control.engine === "audio");
  const trackKey = isAudio ? String(currentTrack?.id ?? control.title) : null;

  useEffect(() => {
    if (!isAudio || !currentTrack) {
      lastKeyRef.current = null;
      setOpen(false);
      return;
    }
    if (lastKeyRef.current !== trackKey) {
      lastKeyRef.current = trackKey;
      chargerImages().catch(() => {}); // photos prêtes avant l'ouverture du lecteur
    }
    if (ouvertureVue.current !== ouverture) {
      ouvertureVue.current = ouverture;
      // Musique lancée depuis une parole (petit lecteur discret) : pas de plein écran, seulement la notification.
      if (!currentTrack.discret) setOpen(true);
    }
  }, [isAudio, trackKey, currentTrack, ouverture]);

  if (!isAudio || !currentTrack) return null;
  if (!open) {
    // Musique d'une parole (petit lecteur discret dans la page) : pas de bouton flottant.
    if (currentTrack.discret) return null;
    return <BoutonEnLecture enLecture={isPlaying} titre={currentTrack.title} onOuvrir={() => setOpen(true)} />;
  }
  return <PlayerFullscreen onCollapse={() => setOpen(false)} />;
}

function BoutonEnLecture({ enLecture, titre, onOuvrir }) {
  return (
    <button
      type="button"
      onClick={onOuvrir}
      aria-label={`Ouvrir le lecteur : ${titre || "en lecture"}`}
      className="chay-en-lecture fixed right-4 z-[55] grid h-14 w-14 place-items-center rounded-full text-white shadow-xl md:right-6"
      style={{ bottom: "calc(var(--sa-bottom) + 5.5rem)" }}
    >
      <span className="flex h-5 items-end gap-[3px]" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={`chay-en-lecture-barre w-[3px] rounded-full bg-white ${enLecture ? "" : "chay-en-lecture-pause"}`} style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </span>
    </button>
  );
}