import React, { createContext, useContext, useRef, useState, useEffect, useCallback } from "react";
import { useMediaPlayerState } from "@/hooks/useMediaPlayerState";
import { toast } from "@/components/ui/use-toast";
import { clearMediaControl, publishMediaControl } from "@/lib/mediaControl";
import {
  isAndroidExoPlayerAvailable,
  pauseAndroidExoPlayer,
  playWithAndroidExoPlayer,
  resumeAndroidExoPlayer,
  seekAndroidExoPlayer,
  setAndroidExoPlayerRepeatMode,
  stopAndroidExoPlayer,
  subscribeAndroidExoPlayer,
  reorderAndroidExoPlayerQueue,
  setAndroidFondu,
} from "@/lib/androidExoPlayer";
import { CHEVAUCHEMENT_S, DUREE_FONDU_S, EVENEMENT_NON_STOP, doitFondre, nonStopActif } from "@/lib/nonStop";
import { cleFile, reordonnerFile } from "@/lib/fileLecture";
import { EVENEMENT_ARRET } from "@/lib/arretLectures";

// Valeur par défaut : après une mise à jour de l'app, un composant peut être
// évalué avant que le fournisseur soit monté (ou avec un module de contexte
// périmé). Sans valeur par défaut, `useAudioPlayer()` renvoyait `undefined` et
// faisait planter tout l'écran. Ce repli neutre évite le crash : aucune lecture,
// aucun état, mais l'interface reste utilisable.
const AudioPlayerFallback = {
  currentTrack: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  play: () => {},
  playQueue: () => {},
  reorderQueue: () => false,
  toggle: () => {},
  seek: () => false,
  stop: () => {},
  next: () => {},
  prev: () => {},
  shuffle: false,
  loop: "off",
  toggleShuffle: () => {},
  toggleLoop: () => {},
  playerState: "idle",
  bufferedRatio: 0,
  hasPrevious: false,
  hasNext: false,
};

const AudioPlayerContext = createContext(AudioPlayerFallback);

/** Titre qui suivra le titre en cours (même règle que next() et la fin d'un titre). */
export function titreSuivantDe({ currentTrack, queue = [], order = [], orderIndex = -1, loop = "off", nonStop = false }) {
  if (!currentTrack) return null;
  if (loop === "one") return currentTrack;
  if (orderIndex + 1 < order.length) return queue[order[orderIndex + 1]] || null;
  if ((loop === "all" || nonStop) && order.length > 1) return queue[order[0]] || null;
  return null;
}

function shuffledIndices(n, startAt = 0) {
  if (n <= 0) return [];
  const rest = Array.from({ length: n }, (_, i) => i).filter((i) => i !== startAt);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [startAt, ...rest];
}

export function AudioPlayerProvider({ children }) {
  const isNativeAndroidPlayer = isAndroidExoPlayerAvailable();
  const audioRef = useRef(null);
  const [queue, setQueue] = useState([]);
  const [order, setOrder] = useState([]);
  const [orderIndex, setOrderIndex] = useState(0);
  const [currentTrack, setCurrentTrack] = useState(null);
  // 1.4.15 : chaque lancement (clic sur un titre, suivant, précédent, même titre relancé) = une ouverture : +1 vue.
  const [demarrage, setDemarrage] = useState(0);
  // 1.4.24 : +1 quand l'utilisateur lance lui-même une musique ou une liste (pas au titre suivant automatique).
  const [ouverture, setOuverture] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [nativePlayerState, setNativePlayerState] = useState("idle");
  const [nativeBufferedRatio, setNativeBufferedRatio] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [loop, setLoop] = useState("off"); // "off" | "all" | "one"
  const mediaControlIdRef = useRef(null);
  // Lecture non-stop (Votre Playlist et playlists de musique ; 1.4.25 : toujours active) : 1.4.21 — le titre baisse
  // jusqu'au silence pendant ses 5 dernières secondes ; 3 s avant la fin, le suivant démarre directement à plein
  // volume (les deux se superposent) ; retour au début après le dernier titre.
  // 1.4.37 : seulement si l'utilisateur a activé l'interrupteur « Non-stop » de cette playlist (désactivé par défaut).
  const [, setVersionNonStop] = useState(0);
  useEffect(() => {
    const maj = () => setVersionNonStop((v) => v + 1);
    window.addEventListener(EVENEMENT_NON_STOP, maj);
    return () => window.removeEventListener(EVENEMENT_NON_STOP, maj);
  }, []);
  const fonduFavoris = nonStopActif(currentTrack);
  const fonduRef = useRef(null); // navigateur : { timer, phase: "sortie" | "relais", a2 (titre suivant), index }

  const stateRef = useRef({});
  stateRef.current = { queue, order, orderIndex, loop, shuffle, currentTrack, currentTime, fonduFavoris };
  const handleEndedRef = useRef(null);

  // Machine à états partagée (tamponnage) — musique & prédications.
  const { state: webPlayerState, bufferedRatio: webBufferedRatio, seek: optimisticSeek } =
    useMediaPlayerState(audioRef, { isLive: false });

  // Dernier titre lancé par l'appli sur ExoPlayer (voir l'écoute des événements ci-dessous).
  const demandeNativeRef = useRef(null);

  useEffect(() => {
    if (!isNativeAndroidPlayer) return undefined;
    let subscription;
    let isSubscribed = true;
    subscribeAndroidExoPlayer((event) => {
      const current = stateRef.current;
      const queueIndex = current.order.findIndex((index) => {
        const track = current.queue[index];
        return (
          (event.queueId && String(track.queueId || track.id) === event.queueId) ||
          track.audio_url === event.source
        );
      });
      // Décembre 2026 : juste après un changement de titre demandé dans l'appli (« Musique suivante », suivant…),
      // ExoPlayer envoie encore quelques événements de l'ANCIEN titre : ils remettaient l'ancien titre à l'écran et
      // relançaient sa lecture (clignotement avant que le bon titre ne joue). On les ignore pendant 2,5 s.
      const demande = demandeNativeRef.current;
      if (queueIndex >= 0 && demande && Date.now() - demande.t < 2500) {
        const t = current.queue[current.order[queueIndex]];
        if (String(t?.queueId || t?.id) !== demande.id) return;
      }
      if (queueIndex >= 0) {
        const track = current.queue[current.order[queueIndex]];
        if (
          track?.audio_url === event.source &&
          (track.queueId || track.id) !==
            (current.currentTrack?.queueId || current.currentTrack?.id)
        ) {
          setOrderIndex(queueIndex);
          setCurrentTrack(track);
        }
      }
      const matchesCurrent =
        event.source === current.currentTrack?.audio_url ||
        queueIndex >= 0;
      if (!matchesCurrent) return;
      setIsPlaying(Boolean(event.isPlaying));
      setCurrentTime(Number(event.currentTime) || 0);
      setDuration(Number(event.duration) || 0);
      setNativeBufferedRatio(Number(event.bufferedRatio) || 0);
      setNativePlayerState(
        event.error ? "error" : event.isBuffering ? "buffering" : event.isPlaying ? "playing" : "paused"
      );
      if (event.error) {
        console.error("[AudioPlayer] ExoPlayer playback error:", event.error);
        toast({
          title: "Lecture impossible",
          description: event.error,
          variant: "destructive",
        });
      }
      if (event.isEnded) handleEndedRef.current?.();
    }).then((handle) => {
      if (isSubscribed) subscription = handle;
      else handle.remove();
    }).catch((error) => {
      console.error("[AudioPlayer] Unable to subscribe to ExoPlayer state.", error);
    });
    return () => {
      isSubscribed = false;
      subscription?.remove();
    };
  }, [isNativeAndroidPlayer]);

  // Titre réellement lancé : un simple changement de file (réorganisation, aléatoire) ne relance pas la lecture.
  const pisteLanceeRef = useRef(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!currentTrack || (!isNativeAndroidPlayer && !audio)) return;
    pisteLanceeRef.current = currentTrack;
    // File lue au moment du lancement (stateRef est à jour : même rendu que currentTrack).
    const { queue, order, orderIndex } = stateRef.current;
    if (!currentTrack.audio_url) {
      console.warn("[AudioPlayer] piste sans audio_url :", currentTrack?.title, currentTrack?.id);
      return;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (isNativeAndroidPlayer) {
      demandeNativeRef.current = { id: String(currentTrack.queueId || currentTrack.id), t: Date.now() };
      setNativePlayerState("connecting");
      setNativeBufferedRatio(0);
      playWithAndroidExoPlayer({
        url: currentTrack.audio_url,
        mediaType: "audio",
        title: currentTrack.title || "Média",
        artist: currentTrack.artist || currentTrack.speaker || currentTrack.subtitle || "CHAY",
        artworkUrl: currentTrack.cover_url || currentTrack.artwork || "",
        initialPositionSeconds: Number(currentTrack.initialTime) || 0,
        queue: order.map((queueIndex) => {
          const track = queue[queueIndex];
          return {
            ...track,
            queueId: track.queueId || String(track.id),
            url: track.audio_url,
            artworkUrl: track.cover_url || track.artwork || "",
          };
        }),
        queueIndex: orderIndex,
        queueId: currentTrack.queueId || String(currentTrack.id),
        route: currentTrack.route || "",
      }).catch((error) => {
        console.error("[AudioPlayer] Unable to start ExoPlayer playback.", error);
        if (stateRef.current.currentTrack?.audio_url !== currentTrack.audio_url) return;
        setNativePlayerState("error");
        setIsPlaying(false);
        toast({
          title: "Lecture impossible",
          description: error?.message || "Ce média n'a pas pu être ouvert.",
          variant: "destructive",
        });
      });
      return;
    }
    audio.volume = 1;
    // Relais (Votre Playlist) : le titre suivant, déjà en cours dans le second lecteur, s'arrête dès que le lecteur
    // principal le reprend à la même position.
    const relais = fonduRef.current?.phase === "relais" ? fonduRef.current : null;
    if (relais) {
      audio.addEventListener("playing", () => {
        setTimeout(() => {
          try { relais.a2.pause(); relais.a2.removeAttribute("src"); } catch { /* ignore */ }
          if (fonduRef.current === relais) fonduRef.current = null;
        }, 120);
      }, { once: true });
    }
    audio.src = currentTrack.audio_url;
    audio.play().then(() => setIsPlaying(true)).catch((e) => {
      console.warn("[AudioPlayer] lecture impossible (URL media invalide ou bloquée) :", currentTrack.audio_url, e?.name, e?.message);
    });
    // Dépend du titre seulement : changer l'ordre de la file ne coupe pas le titre en cours.
  }, [currentTrack, isNativeAndroidPlayer]); // eslint-disable-line react-hooks/exhaustive-deps

  // File réordonnée pendant la lecture (même titre) : ExoPlayer garde sa propre file (titre suivant
  // automatique, boutons de la notification) ; elle est réordonnée sans interrompre le titre.
  useEffect(() => {
    if (!isNativeAndroidPlayer || !currentTrack || pisteLanceeRef.current !== currentTrack || !queue.length) return;
    reorderAndroidExoPlayerQueue(order.map((i) => cleFile(queue[i])).filter(Boolean))
      .catch((error) => console.error("[AudioPlayer] Unable to reorder ExoPlayer queue.", error));
  }, [order, queue]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Nouvel ordre affiché (favoris, playlist) appliqué à la file en cours, sans couper le titre. */
  const reorderQueue = useCallback((tracks) => {
    const r = reordonnerFile(stateRef.current, tracks);
    if (!r) return false;
    setQueue(r.queue);
    setOrder(r.order);
    setOrderIndex(r.orderIndex);
    return true;
  }, []);

  useEffect(() => {
    if (!isNativeAndroidPlayer) return;
    // Non-stop : après le dernier titre, la playlist recommence au début.
    setAndroidExoPlayerRepeatMode(fonduFavoris && loop === "off" ? "all" : loop).catch((error) => {
      console.error("[AudioPlayer] Unable to update ExoPlayer repeat mode.", error);
    });
  }, [isNativeAndroidPlayer, loop, fonduFavoris]);

  // Erreur de chargement du média (404/403/format non supporté) → log explicite.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onError = () => {
      const e = audio.error;
      console.error("[AudioPlayer] erreur média:", e ? `code ${e.code} (${e.message || ""})` : "inconnue", "src:", audio.src);
    };
    audio.addEventListener("error", onError);
    return () => audio.removeEventListener("error", onError);
  }, []);

  // Toute autre lecture (radio, vidéo) démarrée dans l'app met la musique en pause.
  useEffect(() => {
    const onOtherPlay = (e) => {
      const el = e.target;
      if (!el || el === audioRef.current || el.dataset?.chayAnchor) return;
      if (el.tagName === "AUDIO" || el.tagName === "VIDEO") {
        const a = audioRef.current;
        if (a && !a.paused) a.pause();
      }
    };
    document.addEventListener("play", onOtherPlay, true);
    return () => document.removeEventListener("play", onOtherPlay, true);
  }, []);

  /** Navigateur : arrête un fondu en cours (pause, autre titre, avance…) ; le titre revient à plein volume. */
  const annulerFondu = useCallback(() => {
    const f = fonduRef.current;
    if (!f) return;
    clearInterval(f.timer);
    try { f.a2?.pause(); f.a2?.removeAttribute("src"); } catch { /* ignore */ }
    fonduRef.current = null;
    if (audioRef.current) audioRef.current.volume = 1;
  }, []);

  // Navigateur : 5 dernières secondes d'un titre de Votre Playlist (non-stop) -> son volume baisse jusqu'au silence ;
  // 3 s avant la fin, le titre suivant démarre à plein volume dans un second lecteur.
  useEffect(() => {
    if (isNativeAndroidPlayer) return;
    const s = stateRef.current;
    if (s.loop === "one" || s.order.length < 2) return;
    if (!s.fonduFavoris || !doitFondre({ origine: currentTrack?.origine, temps: currentTime, duree: duration, fonduEnCours: Boolean(fonduRef.current) })) return;
    const audio = audioRef.current;
    if (!audio) return;
    const index = s.orderIndex + 1 < s.order.length ? s.orderIndex + 1 : 0;
    const track = s.queue[s.order[index]];
    const f = { timer: null, phase: "sortie", a2: null, index };
    f.timer = setInterval(() => {
      const d = audio.duration || duration;
      const reste = d - audio.currentTime;
      const r = Math.max(0, Math.min(1, reste / DUREE_FONDU_S));
      audio.volume = r * r;
      if (!f.a2 && reste <= CHEVAUCHEMENT_S && track?.audio_url) {
        const a2 = new globalThis.Audio(track.audio_url);
        a2.preload = "auto";
        a2.volume = 1;
        a2.dataset.chayAnchor = "1";
        a2.play().catch(() => {});
        f.a2 = a2;
      }
    }, 50);
    fonduRef.current = f;
  }, [currentTime]); // eslint-disable-line react-hooks/exhaustive-deps

  // APK : le fondu est fait par le lecteur Android (ChayMediaSessionService) ; la file recommence au début.
  useEffect(() => {
    if (!isNativeAndroidPlayer) return;
    setAndroidFondu(fonduFavoris).catch(() => {});
  }, [isNativeAndroidPlayer, fonduFavoris]);

  const playAt = useCallback((newIndex) => {
    annulerFondu();
    const { order, queue } = stateRef.current;
    if (!order.length) return;
    const wrapped = ((newIndex % order.length) + order.length) % order.length;
    setOrderIndex(wrapped);
    setCurrentTrack(queue[order[wrapped]]);
    setDemarrage((n) => n + 1);
  }, []);

  const playQueue = useCallback((tracks, startIndex = 0) => {
    const list = (tracks || []).filter((t) => t?.audio_url);
    if (!list.length) return;
    const idx = Math.max(0, Math.min(startIndex, list.length - 1));
    setQueue(list);
    let ord, start;
    if (stateRef.current.shuffle) {
      ord = shuffledIndices(list.length, idx);
      start = 0;
    } else {
      ord = Array.from({ length: list.length }, (_, i) => i);
      start = idx;
    }
    setOrder(ord);
    setOrderIndex(start);
    setCurrentTrack(list[ord[start]]);
    setDemarrage((n) => n + 1);
    setOuverture((n) => n + 1); // lancé par l'utilisateur : le lecteur plein écran s'ouvre
  }, []);

  const play = useCallback((track) => {
    if (!track?.audio_url) return;
    setDemarrage((n) => n + 1);
    if (currentTrack?.id === track.id) {
      if (isNativeAndroidPlayer) {
        resumeAndroidExoPlayer().catch((error) => console.error("[AudioPlayer] Unable to resume ExoPlayer.", error));
        return;
      }
      audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
      return;
    }
    setQueue([track]);
    setOrder([0]);
    setOrderIndex(0);
    setCurrentTrack(track);
    setOuverture((n) => n + 1); // lancé par l'utilisateur : le lecteur plein écran s'ouvre
  }, [currentTrack?.id, isNativeAndroidPlayer]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!currentTrack) return;
    if (isNativeAndroidPlayer) {
      const command = isPlaying ? pauseAndroidExoPlayer : resumeAndroidExoPlayer;
      command().catch((error) => console.error("[AudioPlayer] Unable to toggle ExoPlayer.", error));
      return;
    }
    if (!audio) return;
    if (audio.paused) audio.play().then(() => setIsPlaying(true)).catch(() => {});
    else {
      annulerFondu();
      audio.pause();
      setIsPlaying(false);
    }
  };

  const next = useCallback(() => {
    const { order, orderIndex, loop, fonduFavoris: nonStopActif } = stateRef.current;
    if (orderIndex + 1 < order.length) playAt(orderIndex + 1);
    else if ((loop === "all" || nonStopActif) && order.length > 0) playAt(0);
  }, [playAt]);
  const prev = useCallback(() => {
    const audio = audioRef.current;
    const { currentTime, order, orderIndex, loop } = stateRef.current;
    if (orderIndex > 0) {
      playAt(orderIndex - 1);
      return;
    }
    if (audio && currentTime > 3) {
      if (isNativeAndroidPlayer) {
        seekAndroidExoPlayer(0).catch((error) => console.error("[AudioPlayer] Unable to seek ExoPlayer.", error));
      } else {
        audio.currentTime = 0;
      }
      return;
    }
    if (loop === "all" && order.length > 0) playAt(order.length - 1);
    else if (isNativeAndroidPlayer) {
      seekAndroidExoPlayer(0).catch((error) => console.error("[AudioPlayer] Unable to seek ExoPlayer.", error));
    } else if (audio) audio.currentTime = 0;
  }, [isNativeAndroidPlayer, playAt]);

  const seek = (t) => {
    if (isNativeAndroidPlayer) {
      const requested = Math.max(0, Number(t) || 0);
      const target = duration > 0 ? Math.min(duration, requested) : requested;
      setCurrentTime(target);
      seekAndroidExoPlayer(target).catch((error) => console.error("[AudioPlayer] Unable to seek ExoPlayer.", error));
      return true;
    }
    annulerFondu();
    return optimisticSeek(t);
  };

  // 1.4.8 : déconnexion : tout s'arrête (arretLectures.js).
  const stopRef = useRef(null);
  useEffect(() => {
    const arreter = () => stopRef.current?.();
    window.addEventListener(EVENEMENT_ARRET, arreter);
    return () => window.removeEventListener(EVENEMENT_ARRET, arreter);
  }, []);

  const stop = () => {
    annulerFondu();
    const audio = audioRef.current;
    currentTrack?.onStop?.(currentTime);
    if (isNativeAndroidPlayer) {
      stopAndroidExoPlayer(currentTrack?.audio_url, "audio")
        .catch((error) => console.error("[AudioPlayer] Unable to stop ExoPlayer.", error));
      setNativePlayerState("idle");
      setNativeBufferedRatio(0);
    } else if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setQueue([]);
    setOrder([]);
    setOrderIndex(0);
    setCurrentTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  };
  stopRef.current = stop;

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => {
      const ns = !s;
      const { queue, currentTrack } = stateRef.current;
      if (queue.length) {
        const curIdx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
        if (ns) {
          const ord = shuffledIndices(queue.length, Math.max(0, curIdx));
          setOrder(ord);
          setOrderIndex(0);
        } else {
          const ord = Array.from({ length: queue.length }, (_, i) => i);
          setOrder(ord);
          setOrderIndex(Math.max(0, curIdx));
        }
      }
      return ns;
    });
  }, []);

  const toggleLoop = useCallback(
    () => setLoop((l) => (l === "off" ? "all" : l === "all" ? "one" : "off")),
    []
  );

  const isBibleTrack = currentTrack?.mediaType === "bible";
  const hasPrevious = currentTrack?.hasPrevious ?? (
    isBibleTrack
      ? orderIndex > 0 || currentTime > 3 || (loop === "all" && order.length > 0)
      : Boolean(currentTrack)
  );
  const hasNext = currentTrack?.hasNext ?? (orderIndex < order.length - 1 || loop === "all");

  const playerState = isNativeAndroidPlayer ? nativePlayerState : webPlayerState;
  const bufferedRatio = isNativeAndroidPlayer ? nativeBufferedRatio : webBufferedRatio;

  useEffect(() => {
    if (!currentTrack) {
      if (mediaControlIdRef.current) {
        clearMediaControl(mediaControlIdRef.current);
        mediaControlIdRef.current = null;
      }
      return;
    }
    mediaControlIdRef.current = publishMediaControl({
      type: currentTrack.mediaType || currentTrack.category || currentTrack.kind || "audio",
      engine: "audio",
      title: currentTrack.title || "Média",
      subtitle: currentTrack.artist || currentTrack.speaker || currentTrack.subtitle || "",
      artwork: currentTrack.cover_url || currentTrack.artwork || null,
      source: currentTrack.audio_url,
      route: currentTrack.route || "",
      isPlaying,
      currentTime,
      duration,
      bufferedRatio,
      isLive: false,
      hasPrevious,
      hasNext,
      queue: order.map((index) => queue[index]),
      queueIndex: orderIndex,
      toggle,
      play: () => isNativeAndroidPlayer
        ? resumeAndroidExoPlayer().catch((error) => console.error("[AudioPlayer] Unable to resume ExoPlayer.", error))
        : audioRef.current?.play().catch(() => {}),
      pause: () => isNativeAndroidPlayer
        ? pauseAndroidExoPlayer().catch((error) => console.error("[AudioPlayer] Unable to pause ExoPlayer.", error))
        : audioRef.current?.pause(),
      previous: currentTrack.previousAction || (hasPrevious ? prev : null),
      next: currentTrack.nextAction || (hasNext ? next : null),
      seek,
      stop,
      isBuffering: playerState === "connecting" || playerState === "buffering",
      open: () => {},
    });
  }, [
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    bufferedRatio,
    hasPrevious,
    hasNext,
    order,
    orderIndex,
    queue,
    playerState,
    isNativeAndroidPlayer,
    toggle,
    prev,
    next,
    seek,
    stop,
  ]);

  useEffect(() => () => {
    if (mediaControlIdRef.current) clearMediaControl(mediaControlIdRef.current);
  }, []);

  const handleEnded = () => {
    const { loop, order, orderIndex, queue: file, fonduFavoris: nonStopActif } = stateRef.current;
    // Fin d'un titre qui baissait (Votre Playlist, navigateur) : le titre suivant, déjà en cours dans le second
    // lecteur, est repris par le lecteur principal à sa position.
    const f = !isNativeAndroidPlayer && fonduRef.current?.phase === "sortie" ? fonduRef.current : null;
    if (f) {
      clearInterval(f.timer);
      if (f.a2) {
        f.phase = "relais";
        setOrderIndex(f.index);
        setCurrentTrack({ ...file[order[f.index]], initialTime: (f.a2.currentTime || 0) + 0.25 });
        return;
      }
      fonduRef.current = null;
    }
    if (typeof stateRef.current.currentTrack?.onEnded === "function") {
      stateRef.current.currentTrack.onEnded();
      return;
    }
    if (loop === "one") {
      if (isNativeAndroidPlayer) {
        seekAndroidExoPlayer(0)
          .then(() => resumeAndroidExoPlayer())
          .catch((error) => console.error("[AudioPlayer] Unable to repeat the ExoPlayer track.", error));
        return;
      }
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        audio.play().then(() => setIsPlaying(true)).catch(() => {});
      }
      return;
    }
    if (orderIndex + 1 < order.length) {
      playAt(orderIndex + 1);
      return;
    }
    // loop "all" (ou lecture non-stop) : retour au début de la file
    if ((loop === "all" || nonStopActif) && order.length > 0) {
      playAt(0);
      return;
    }
    // no loop, end of list → stop cleanly, no auto-restart
    setIsPlaying(false);
  };
  handleEndedRef.current = handleEnded;

  return (
    <AudioPlayerContext.Provider
      value={{
        ouverture,
        // Décembre 2026 : titre qui suivra, selon la file en cours (playlist, Votre Playlist, classement…),
        // l'ordre aléatoire et la boucle ; null en fin de liste. Affiché sous le titre dans le lecteur.
        titreSuivant: titreSuivantDe({ currentTrack, queue, order, orderIndex, loop, nonStop: fonduFavoris }),
        currentTrack,
        demarrage,
        isPlaying,
        currentTime,
        duration,
        play,
        playQueue,
        reorderQueue,
        toggle,
        seek,
        stop,
        next,
        prev,
        shuffle,
        loop,
        toggleShuffle,
        toggleLoop,
        playerState,
        bufferedRatio,
        hasPrevious,
        hasNext,
      }}
    >
      <audio
        ref={audioRef}
        preload="auto"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)}
        onLoadedMetadata={(e) => {
          const audio = e.currentTarget;
          const initialTime = Math.max(0, Number(currentTrack?.initialTime) || 0);
          if (initialTime > 0 && initialTime < audio.duration) audio.currentTime = initialTime;
          setDuration(audio.duration);
        }}
        onEnded={handleEnded}
      />
      {children}
    </AudioPlayerContext.Provider>
  );
}

export const useAudioPlayer = () => useContext(AudioPlayerContext) || AudioPlayerFallback;