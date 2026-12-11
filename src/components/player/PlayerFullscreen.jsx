import React from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  ChevronDown,
  Loader2,
  Square,
  X,
  Mic2,
} from "lucide-react";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { useKaraokeDuTitre } from "@/hooks/useKaraokeDuTitre";
import KaraokeParoles from "@/components/media/KaraokeParoles";
import SeekBar from "./SeekBar";
import { useBackHandler } from "@/hooks/useBackHandler";
import BoutonTv from "@/components/tv/BoutonTv";
import TexteDefilantCouverture from "@/components/player/TexteDefilantCouverture";
import BoutonFavoriLecteur from "@/components/player/BoutonFavoriLecteur";
import ImagesDefilantes from "@/components/player/ImagesDefilantes";

export default function PlayerFullscreen({ onCollapse }) {
  useBackHandler(true, onCollapse);
  const {
    currentTrack,
    isPlaying,
    toggle,
    next,
    prev,
    shuffle,
    loop,
    toggleShuffle,
    toggleLoop,
    currentTime,
    duration,
    seek,
    playerState,
    bufferedRatio,
    pause,
    stop,
    titreSuivant,
  } = useAudioPlayer();

  if (!currentTrack) return null;
  return <PleinEcran {...{ onCollapse, currentTrack, isPlaying, toggle, next, prev, shuffle, loop, toggleShuffle, toggleLoop, currentTime, duration, seek, playerState, bufferedRatio, pause, stop, titreSuivant }} />;
}

// 1.4.15 : partie affichée, séparée pour pouvoir utiliser des hooks après le « pas de titre » ci-dessus.
function PleinEcran({ onCollapse, currentTrack, isPlaying, toggle, next, prev, shuffle, loop, toggleShuffle, toggleLoop, currentTime, duration, seek, playerState, bufferedRatio, pause, stop, titreSuivant }) {
  const karaokeDuTitre = useKaraokeDuTitre(currentTrack?.id);
  const [voirParoles, setVoirParoles] = React.useState(() => { try { return localStorage.getItem("chay_lecteur_paroles") !== "0"; } catch { return true; } });
  const basculerParoles = () => setVoirParoles((v) => { try { localStorage.setItem("chay_lecteur_paroles", v ? "0" : "1"); } catch { /* rien */ } return !v; });
  const karaoke = Boolean(karaokeDuTitre) && voirParoles;
  const LoopIcon = loop === "one" ? Repeat1 : Repeat;
  const buffering = playerState === "connecting" || playerState === "buffering";

  return (
    <div
      className="fixed inset-0 z-[60] bg-background flex flex-col animate-float-in"
      // 1.4.0 (Android 16, bord à bord) : rien sous l'heure ni sous les boutons d'Android.
      style={{ paddingTop: "var(--sa-top)", paddingBottom: "var(--sa-bottom)" }}
    >
      <div className="flex items-center justify-between p-4">
        <button
          onClick={onCollapse}
          className="h-10 w-10 grid place-items-center rounded-full hover:bg-muted"
          aria-label="Réduire"
        >
          <ChevronDown className="h-6 w-6" />
        </button>
        <span className="text-xs font-semibold uppercase tracking-wide text-foreground/50">
          En lecture
        </span>
        <div className="flex items-center">
        {karaokeDuTitre && (
          <button
            type="button"
            onClick={basculerParoles}
            aria-pressed={karaoke}
            aria-label={karaoke ? "Masquer le karaoké" : "Afficher le karaoké"}
            className={`grid h-10 w-10 place-items-center rounded-full ${karaoke ? "bg-[#f5b93a] text-[#1a1206]" : "text-foreground/60 hover:bg-muted"}`}
          >
            <Mic2 className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        {/* Diffusion sur TV (app Android) : le téléphone devient la télécommande. */}
        <BoutonTv
          className="hover:bg-muted"
          media={() => ({ url: currentTrack.audio_url, titre: currentTrack.title, video: false, direct: false, position: currentTime, duree: duration })}
          onAvantEnvoi={() => pause?.()}
        />
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Réduire le lecteur et continuer la lecture"
          className="grid h-10 w-10 place-items-center rounded-full text-foreground/60 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6 overflow-y-auto">
        {/* 1.4.16 : karaoké dans un carré aux coins arrondis, comme les photos qui défilent. */}
        {karaoke ? (
          <KaraokeParoles karaoke={karaokeDuTitre} titre={currentTrack.title} sousTitre={currentTrack.artist || currentTrack.speaker || "Chay"} className="w-full max-w-sm aspect-square shrink-0 shadow-2xl" />
        ) : (
        <div className="relative w-full max-w-sm aspect-square rounded-3xl overflow-hidden shadow-2xl bg-white dark:bg-black">
          {/* Décembre 2026 : plus d'image par défaut (pochette ou dégradé) : seulement les photos qui défilent, ou
              l'image Chay quand ce titre n'en a pas (ImagesDefilantes). */}
          {/* Image qui défile (1.3.34), puis le texte par-dessus (Admin › Multimédia › Lecteur audio). */}
          <ImagesDefilantes piste={currentTrack} />
          <TexteDefilantCouverture piste={currentTrack} />
        </div>
        )}
        <div className="text-center w-full max-w-sm">
          {/* En karaoké, le titre est déjà en haut du fond coloré. */}
          {!karaoke && (<>
          <div className="font-display font-extrabold text-2xl truncate">
            {currentTrack.title}
          </div>
          <div className="text-foreground/60 mt-1 truncate">
            {currentTrack.artist || currentTrack.speaker || "Chay"}
          </div>
          </>)}
          {/* Décembre 2026 : « Musique suivante », selon ce que la personne écoute (sa playlist, une playlist, le
              classement…). Toucher : passe au titre suivant. */}
          <button
            type="button"
            onClick={titreSuivant && titreSuivant !== currentTrack ? next : undefined}
            disabled={!titreSuivant}
            className="mx-auto mt-3 flex max-w-full items-center gap-2 rounded-full border border-border bg-muted/60 px-3 py-1.5 text-left disabled:opacity-60"
            aria-label={titreSuivant ? `Musique suivante : ${titreSuivant.title}` : "Pas de musique suivante"}
          >
            <SkipForward className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-primary">Musique suivante</span>
            <span className="min-w-0 truncate text-sm text-foreground/75">
              {titreSuivant ? (titreSuivant === currentTrack ? "le même titre (boucle)" : titreSuivant.title) : "fin de la liste"}
            </span>
          </button>
        </div>
      </div>

      <div className="px-4 pb-10 max-w-md mx-auto w-full">
        <SeekBar currentTime={currentTime} duration={duration} onSeek={seek} bufferedRatio={bufferedRatio} className="mb-6" />
        {/* 1.3.34 : de gauche à droite : Arrêter · Aléatoire · Précédent · Lecture/Pause · Suivant · Boucle · Favori.
            Arrêter coupe la lecture ET le téléchargement (pause seule continue de charger sur certains téléphones). */}
        <div className="flex items-center justify-between gap-0.5">
          <button
            type="button"
            onClick={stop}
            className="h-11 w-11 grid place-items-center rounded-full text-foreground/45 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Arrêter la lecture"
          >
            <Square className="h-4 w-4" fill="currentColor" aria-hidden="true" />
          </button>
          <button
            onClick={toggleShuffle}
            className={`h-11 w-11 grid place-items-center rounded-full transition ${
              shuffle ? "text-primary bg-primary/10" : "text-foreground/60 hover:text-foreground"
            }`}
            aria-label="Lecture aléatoire"
          >
            <Shuffle className="h-5 w-5" />
          </button>
          <button
            onClick={prev}
            className="h-12 w-12 grid place-items-center text-foreground hover:text-primary"
            aria-label="Précédent"
          >
            <SkipBack className="h-7 w-7" />
          </button>
          <button
            onClick={toggle}
            className="h-16 w-16 shrink-0 rounded-full bg-primary text-primary-foreground grid place-items-center shadow-lg"
            aria-label={isPlaying ? "Pause" : "Lecture"}
          >
            {buffering ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-7 w-7" />
            ) : (
              <Play className="h-7 w-7" />
            )}
          </button>
          <button
            onClick={next}
            className="h-12 w-12 grid place-items-center text-foreground hover:text-primary"
            aria-label="Suivant"
          >
            <SkipForward className="h-7 w-7" />
          </button>
          <button
            onClick={toggleLoop}
            className={`h-11 w-11 grid place-items-center rounded-full transition relative ${
              loop !== "off" ? "text-primary bg-primary/10" : "text-foreground/60 hover:text-foreground"
            }`}
            aria-label="Lecture en boucle"
          >
            <LoopIcon className="h-5 w-5" />
            {loop === "all" && (
              <span className="absolute -bottom-0.5 text-[0.625rem] font-extrabold leading-none">∞</span>
            )}
          </button>
          <BoutonFavoriLecteur piste={currentTrack} />
        </div>
      </div>
    </div>
  );
}
