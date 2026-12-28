import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Film, Pause, Play, Radio, SkipBack, SkipForward, Square, X, Loader2, Maximize, Minimize, RotateCcw, RotateCw, MessageCircle } from "lucide-react";
import CommentairesVideo, { useNombreCommentaires } from "@/components/media/CommentairesVideo";
import BoutonTv from "@/components/tv/BoutonTv";
import { Image } from "@/components/ui/image";
import { useBackHandler } from "@/hooks/useBackHandler";
import { useKeepAwake } from "@/hooks/useKeepAwake";
import { useBackgroundPlayback } from "@/hooks/useBackgroundPlayback";
import { useNetwork } from "@/lib/NetworkContext";
import { toast } from "@/components/ui/use-toast";
import PlayerQueueList from "@/components/player/PlayerQueueList";
import OfflinePlayerNotice from "@/components/player/OfflinePlayerNotice";
import {
  DELAI_RELAIS_MS,
  idYoutube,
  lecteurYoutube,
  messageErreurYoutube,
  YOUTUBE_ORIGIN,
  YOUTUBE_REFERRER_POLICY,
} from "@/lib/youtubeEmbed";
import { PB_PUBLIC_APP_URL } from "@/api/backendConfig";
import {
  clearMediaControl,
  subscribeMediaControl,
  subscribeMediaPlaybackRequests,
  surfaceHandlersMissing,
  updateMediaControl,
} from "@/lib/mediaControl";
import {
  isAndroidExoPlayerAvailable,
  pauseAndroidExoPlayer,
  playWithAndroidExoPlayer,
  resumeAndroidExoPlayer,
  seekAndroidExoPlayer,
  setAndroidExoPlayerFullscreen,
  setAndroidImmersif,
  setAndroidExoPlayerVideoBounds,
  stopAndroidExoPlayer,
  subscribeAndroidExoPlayer,
  subscribeAndroidExoPlayerFullscreen,
} from "@/lib/androidExoPlayer";
import { isActiveVideoEvent, videoQueueId } from "@/lib/videoPlaybackEvent";
import {
  allowsFullPlayer,
  classeVideoLecteur,
  doitArreterYoutubeReduit,
  isAudioControl,
  opensFullPlayerOnRequest,
  youtubeWatchUrl,
} from "@/lib/mediaSurfaceRules";
import { Capacitor } from "@capacitor/core";
import { openExternal } from "@/lib/openExternal";
import { IMAGE_ATTENTE } from "@/lib/attenteMedia";

// YouTube : iframe directe sur le site ; dans l'APK Android, page relais sur membres.chay.fr (vrai domaine).
const LECTEUR_YT = lecteurYoutube({
  platform: Capacitor.getPlatform(),
  pageOrigin: typeof window !== "undefined" ? window.location.origin : "",
  relaisBase: PB_PUBLIC_APP_URL,
});
// Relais mal configuré : origine de repli (les messages vers une iframe vide sont simplement ignorés).
const ORIGINE_YT = LECTEUR_YT.origin || YOUTUBE_ORIGIN;


// Part du média déjà téléchargée (0 → 1), pour la barre de progression.
const computeBufferedRatio = (el) => {
  try {
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return 0;
    const buffered = el.buffered;
    if (!buffered || !buffered.length) return 0;
    return Math.max(0, Math.min(1, buffered.end(buffered.length - 1) / el.duration));
  } catch {
    return 0;
  }
};

// Décembre 2026 : heures pour les films (« 2:25:24 » au lieu de « 145:24 »).
const formatTime = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

export default function UniversalMediaSurface() {
  const isNativeAndroidPlayer = isAndroidExoPlayerAvailable();
  const [control, setControl] = useState(null);
  const [expanded, setExpanded] = useState(false);
  // Buffering natif (<video>) : suivi via les événements waiting / playing.
  // `videoWaiting` ne concerne QUE la balise <video>, ce qui évite qu'un
  // contrôle lancé avec `isBuffering: true` affiche un spinner avant même que
  // le lecteur ait commencé à charger (double indicateur de chargement).
  const [videoWaiting, setVideoWaiting] = useState(false);
  // Premières images réellement décodées : sert à retirer le poster de
  // couverture (évite un flash de poster sur une vidéo déjà prête).
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef(null);
  const iframeRef = useRef(null);
  const controlRef = useRef(null);
  const playVideoRef = useRef(null); // 1.4.33 : dernière version de playVideo (relance après erreur)
  const dejaReessaye = useRef(null); // 1.4.33 : source déjà relancée une fois après une erreur du lecteur natif
  const previousControlRef = useRef(null);
  controlRef.current = control;
  const youtubePlayingRef = useRef(false);
  const ytAttenteDelaiRef = useRef(null);
  // Échec de lecture intégrée ({ source, code }) : message + « Ouvrir dans YouTube ».
  const [erreurYoutube, setErreurYoutube] = useState(null);
  // 1.3.28 : image d'attente Chay au-dessus du lecteur YouTube jusqu'à la lecture (source en cours de chargement).
  const [ytEnAttente, setYtEnAttente] = useState(null);
  const relaisDelaiRef = useRef(null);
  useEffect(() => () => clearTimeout(relaisDelaiRef.current), []);
  // Source réellement chargée dans <video> : sert d'idempotence pour éviter
  // deux rechargements consécutifs de la même vidéo.
  const loadedSrcRef = useRef(null);

  useEffect(() => subscribeMediaControl(setControl), []);

  const playYouTube = (source) => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    const url = LECTEUR_YT.url(source);
    clearTimeout(relaisDelaiRef.current);
    if (!url) {
      const active = controlRef.current;
      if (active?.type === "youtube") {
        updateMediaControl(active.id, { isPlaying: false, isBuffering: false });
        if (LECTEUR_YT.relais && source) setErreurYoutube({ source, code: "relais" });
      }
      return;
    }
    setErreurYoutube(null);
    if (iframe.src !== url) {
      iframe.src = url;
      setYtEnAttente(source);
      clearTimeout(ytAttenteDelaiRef.current);
      // Jamais bloquée : si YouTube ne dit rien (lecture auto refusée), l'image s'efface après 8 s.
      ytAttenteDelaiRef.current = setTimeout(() => setYtEnAttente(null), 8000);
    }
    youtubePlayingRef.current = true;
    // APK : si la page relais ne répond pas (hors ligne, page absente, en-têtes bloquants) -> repli.
    if (LECTEUR_YT.relais) {
      relaisDelaiRef.current = setTimeout(() => {
        if (controlRef.current?.type !== "youtube") return;
        setErreurYoutube({ source, code: "delai" });
        updateMediaControl(controlRef.current.id, { isPlaying: false, isBuffering: false });
      }, DELAI_RELAIS_MS);
    }
  };

// Charge et lit une vidéo dans l'élément <video> persistant.
// Contraintes corrigées ici :
//  - pas de `setTimeout` : le chargement démarre immédiatement (le délai
//    artificiel de 100 ms ajoutait 100 ms à CHAQUE démarrage, et faisait
//    courir la course avec l'autre appel de playVideo → deux « loading ») ;
//  - idempotence stricte : rejouer la même source ne provoque AUCUN
//    rechargement réseau (il suffit de reprendre la lecture) ;
//  - `preload="auto"` + `play()` appelé tout de suite : le navigateur peut
//    démarrer le décodage dès les premières bytes, au lieu d'attendre
//    `metadata` comme avant.
const playVideo = (source) => {
  if (isNativeAndroidPlayer) {
    const active = controlRef.current;
    if (!active || active.type !== "video" || !source) return;
    setVideoWaiting(true);
    playWithAndroidExoPlayer({
      url: source,
      mediaType: "video",
      // Identifiant transmis par la session média même quand l'adresse ne l'est pas (événements à source vide).
      queueId: videoQueueId(active.id),
      title: active.title || "Film",
      artist: active.subtitle || "Film",
    }).catch((error) => {
    if (controlRef.current?.source !== source) return;
    console.error("[MediaPlayer] Unable to start ExoPlayer video.", error);
      setVideoWaiting(false);
      updateMediaControl(active.id, { isPlaying: false, isBuffering: false });
      toast({
        title: "Lecture impossible",
        description: error?.message || "Cette vidéo n'a pas pu être ouverte.",
        variant: "destructive",
      });
    });
    return;
  }

  const video = videoRef.current;
  if (!video || !source) return;

  const sameSource = loadedSrcRef.current === source && Boolean(video.currentSrc);

  if (!sameSource) {
    loadedSrcRef.current = source;
    setVideoWaiting(true);
    // Changement de média : on remplace la source sans passer par
    // `removeAttribute("src") + load()`, qui annule le téléchargement en
    // cours puis repart de zéro.
    video.src = source;
    video.load();
  }

  if (video.paused) {
    video.play().catch(() => {
      // Échec de lecture auto (politique navigateur / réseau) : on repart sur
      // un état propre pour que le bouton ▶ du lecteur reste cohérent.
      setVideoWaiting(false);
      const active = controlRef.current;
      if (active?.type === "video") {
        updateMediaControl(active.id, { isPlaying: false, isBuffering: false });
      }
    });
  }
};

  playVideoRef.current = playVideo;

  useEffect(() => subscribeMediaPlaybackRequests((requested) => {
    if (requested.type === "video") playVideo(requested.source);
    else if (requested.type === "youtube") playYouTube(requested.source);
    // La radio se joue sur sa page : pas de plein écran (voir mediaSurfaceRules).
    if (opensFullPlayerOnRequest(requested.type)) setExpanded(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }), []);

  useEffect(() => {
    if (!isNativeAndroidPlayer) return undefined;
    let subscription;
    let isSubscribed = true;
    subscribeAndroidExoPlayer((event) => {
      const activeControl = controlRef.current;
      // Vidéo reconnue par son queueId (la source peut arriver vide via la session média) ou par sa source.
      if (!isActiveVideoEvent(event, activeControl)) return;
      setVideoWaiting(Boolean(event.isBuffering));
      updateMediaControl(activeControl.id, {
        isPlaying: Boolean(event.isPlaying),
        isBuffering: Boolean(event.isBuffering),
        currentTime: Number(event.currentTime) || 0,
        duration: Number(event.duration) || 0,
        bufferedRatio: Number(event.bufferedRatio) || 0,
      });
      if (event.isPlaying) dejaReessaye.current = null;
      if (event.error) {
        // 1.4.33 : premier échec d'une vidéo (décodeur du téléphone pas prêt) : 2e essai tout seul, sans message
        // (avant : « Lecture impossible », puis ça marchait en touchant une 2e fois).
        const source = activeControl.source;
        if (source && dejaReessaye.current !== source) {
          dejaReessaye.current = source;
          setTimeout(() => { if (controlRef.current?.source === source) playVideoRef.current?.(source); }, 700);
          return;
        }
        setVideoWaiting(false);
        toast({
          title: "Lecture impossible",
          description: event.error,
          variant: "destructive",
        });
      }
      if (event.isEnded) {
        setVideoWaiting(false);
        activeControl.next?.();
      }
    }).then((handle) => {
      if (isSubscribed) subscription = handle;
      else handle.remove();
    }).catch((error) => {
      console.error("[MediaPlayer] Unable to subscribe to ExoPlayer state.", error);
    });
    return () => {
      isSubscribed = false;
      subscription?.remove();
    };
  }, [isNativeAndroidPlayer]);

  useEffect(() => {
    if (!control) {
      if (isNativeAndroidPlayer && previousControlRef.current?.type === "video") {
        stopAndroidExoPlayer(previousControlRef.current.source, "video")
          .catch((error) => console.error("[MediaPlayer] Unable to stop ExoPlayer video.", error));
      }
      videoRef.current?.pause();
      if (videoRef.current) {
        videoRef.current.removeAttribute("src");
        videoRef.current.load();
      }
      loadedSrcRef.current = null;
      if (iframeRef.current) iframeRef.current.src = "about:blank";
      youtubePlayingRef.current = false;
      setExpanded(false);
      setVideoWaiting(false);
      previousControlRef.current = control;
      return;
    }

    if (control.type === "video") {
      playVideo(control.source);
      setExpanded(true);
    } else {
      videoRef.current?.pause();
      if (control.type === "youtube") {
        playYouTube(control.source);
        setExpanded(true);
      } else if (iframeRef.current) {
        iframeRef.current.src = "about:blank";
        youtubePlayingRef.current = false;
      }
    }
    previousControlRef.current = control;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [control?.id, control?.source, control?.type, isNativeAndroidPlayer]);

  const handlersMissing = surfaceHandlersMissing(control);
  useEffect(() => {
    if (!control || isAudioControl(control)) return undefined;
    const id = control.id;
    const currentControl = control;
    const toggle = () => {
      const active = controlRef.current;
      if (!active || active.id !== id) return;
      if (active.type === "video") {
        if (isNativeAndroidPlayer) {
          const command = active.isPlaying ? pauseAndroidExoPlayer : resumeAndroidExoPlayer;
          command().catch((error) => console.error("[MediaPlayer] Unable to toggle ExoPlayer video.", error));
          return;
        }
        const video = videoRef.current;
        if (video?.paused) video.play().catch(() => {});
        else video?.pause();
      } else if (active.type === "youtube") {
        const command = youtubePlayingRef.current ? "pauseVideo" : "playVideo";
        youtubePlayingRef.current = !youtubePlayingRef.current;
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: "command", func: command, args: [] }),
          ORIGINE_YT
        );
        updateMediaControl(id, { isPlaying: youtubePlayingRef.current });
      } else {
        active.toggle?.();
      }
    };
    const stop = () => {
      if (currentControl.type === "video") {
        if (isNativeAndroidPlayer) {
          stopAndroidExoPlayer(currentControl.source, "video")
            .catch((error) => console.error("[MediaPlayer] Unable to stop ExoPlayer video.", error));
        }
        const video = videoRef.current;
        video?.pause();
        if (video) {
          video.removeAttribute("src");
          video.load();
        }
      } else if (currentControl.type === "youtube") {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: "command", func: "stopVideo", args: [] }),
          ORIGINE_YT
        );
        if (iframeRef.current) iframeRef.current.src = "about:blank";
        youtubePlayingRef.current = false;
      } else {
        currentControl.stop?.();
      }
      clearMediaControl(id);
    };
    const seek = (time) => {
      if (currentControl.type === "video" && isNativeAndroidPlayer) {
        seekAndroidExoPlayer(time).catch((error) => console.error("[MediaPlayer] Unable to seek ExoPlayer video.", error));
      } else if (currentControl.type === "video" && videoRef.current) {
        videoRef.current.currentTime = time;
      } else if (currentControl.type === "youtube") {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: "command", func: "seekTo", args: [time, true] }),
          ORIGINE_YT
        );
      }
    };
    updateMediaControl(id, {
      toggle,
      stop,
      minimize: () => setExpanded(false),
      open: () => setExpanded(true),
      seek: currentControl.type === "video" || currentControl.type === "youtube" ? seek : null,
    });
    // La page Films republie le même contrôle (même identifiant) avec toggle / seek à null : sans cette
    // dépendance, les commandes ne seraient pas remises et le bouton lecture/pause ne ferait plus rien.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [control?.id, control?.type, isNativeAndroidPlayer, handlersMissing]);

  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== ORIGINE_YT) return;
      let data = event.data;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch { return; }
      }
      const active = controlRef.current;
      if (active?.type !== "youtube") return;
      if (data?.event === "ready") {
        clearTimeout(relaisDelaiRef.current);
        return;
      }
      if (data?.event === "onError") {
        clearTimeout(relaisDelaiRef.current);
        setYtEnAttente(null);
        setErreurYoutube({ source: active.source, code: data.info });
        updateMediaControl(active.id, { isPlaying: false, isBuffering: false });
        return;
      }
      if (data?.event === "onStateChange") {
        clearTimeout(relaisDelaiRef.current);
        const playerState = Number(data.info);
        if ([0, 1, 2, 5].includes(playerState)) setYtEnAttente(null);
        updateMediaControl(active.id, {
          ...(playerState === 1 ? { isPlaying: true, isBuffering: false } : {}),
          ...(playerState === 2 || playerState === 0 ? { isPlaying: false, isBuffering: false } : {}),
          ...(playerState === 3 ? { isBuffering: true } : {}),
        });
        if (playerState === 0) active.next?.();
        return;
      }
      if (data?.event !== "infoDelivery" || !data.info) return;
      const currentTime = Number(data.info.currentTime);
      const duration = Number(data.info.duration);
      const playerState = data.info.playerState;
      if (playerState === 1 || currentTime > 0) setYtEnAttente(null);
      updateMediaControl(active.id, {
        ...(Number.isFinite(currentTime) ? { currentTime } : {}),
        ...(Number.isFinite(duration) ? { duration } : {}),
        ...(playerState === 1 ? { isPlaying: true, isBuffering: false } : {}),
        ...(playerState === 2 ? { isPlaying: false } : {}),
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const isFullPlayer = expanded && allowsFullPlayer(control);

  // YouTube réduit (croix, retour) : arrêt, au lieu d'un lecteur caché qui continue de jouer le son.
  const youtubeAfficheRef = useRef(false);
  useEffect(() => {
    if (doitArreterYoutubeReduit(control, youtubeAfficheRef.current, isFullPlayer)) {
      if (typeof control.stop === "function") control.stop();
      else clearMediaControl(control.id);
    }
    youtubeAfficheRef.current = Boolean(isFullPlayer && control?.type === "youtube");
  }, [isFullPlayer, control]);

  const isVideo = control?.type === "video";
  const isYouTube = control?.type === "youtube";
  // 1.4.32 : commentaires du film (playlist « Avec commentaires ») : petite icône en bas du lecteur.
  const cleCommentaires = isVideo && typeof control?.commentaires === "string" ? control.commentaires : null;
  const [commentairesOuverts, setCommentairesOuverts] = useState(false);
  const [nbCommentaires, setNbCommentaires] = useNombreCommentaires(cleCommentaires, Boolean(cleCommentaires));
  useEffect(() => { if (!cleCommentaires || !isFullPlayer) setCommentairesOuverts(false); }, [cleCommentaires, isFullPlayer]);
  const isRadio = control?.type === "radio";

  // ── Plein écran vidéo (téléphone Android) : paysage, commandes du lecteur Android. ──
  const [pleinEcran, setPleinEcran] = useState(false);
  const basculerPleinEcran = (actif) => {
    setPleinEcran(actif);
    setAndroidExoPlayerFullscreen(actif).catch((error) => {
      console.error("[MediaPlayer] Unable to toggle fullscreen.", error);
      setPleinEcran(false);
    });
  };
  useEffect(() => {
    if (!isNativeAndroidPlayer) return undefined;
    const abonnement = subscribeAndroidExoPlayerFullscreen((e) => {
      if (!e?.active) setPleinEcran(false);
    });
    return () => { Promise.resolve(abonnement).then((a) => a?.remove?.()).catch(() => {}); };
  }, [isNativeAndroidPlayer]);
  // Bouton retour : quitte le plein écran (avant de fermer le lecteur).
  useBackHandler(pleinEcran, () => basculerPleinEcran(false));
  // Lecteur réduit ou autre média : on sort du plein écran.
  useEffect(() => {
    if (pleinEcran && (!isFullPlayer || !isVideo)) basculerPleinEcran(false);
  }, [isFullPlayer, isVideo]); // eslint-disable-line react-hooks/exhaustive-deps
  // ── Plein écran sur ordinateur : tout le lecteur (vidéo + boutons), pas seulement la vidéo du navigateur. ──
  const racineRef = useRef(null);
  const [pleinEcranWeb, setPleinEcranWeb] = useState(false);
  useEffect(() => {
    if (isNativeAndroidPlayer) return undefined;
    const suivre = () => setPleinEcranWeb(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", suivre);
    return () => document.removeEventListener("fullscreenchange", suivre);
  }, [isNativeAndroidPlayer]);
  // En plein écran : boutons visibles quand la souris bouge, cachés après 3 s d'immobilité.
  const [commandesVisibles, setCommandesVisibles] = useState(true);
  const inactiviteRef = useRef(null);
  useEffect(() => () => clearTimeout(inactiviteRef.current), []);
  const reveillerCommandes = () => {
    setCommandesVisibles(true);
    clearTimeout(inactiviteRef.current);
    inactiviteRef.current = setTimeout(() => setCommandesVisibles(false), 3000);
  };
  useEffect(() => { if (pleinEcranWeb) reveillerCommandes(); else setCommandesVisibles(true); }, [pleinEcranWeb]);
  // YouTube sur téléphone : plein écran de la page (paysage, barres masquées) ; le lecteur couvre l'écran.
  const [pleinEcranAppli, setPleinEcranAppli] = useState(false);
  const basculerPleinEcranAppli = (actif) => {
    setPleinEcranAppli(actif);
    setAndroidImmersif(actif).catch(() => {});
  };
  useBackHandler(pleinEcranAppli, () => basculerPleinEcranAppli(false));
  useEffect(() => {
    if (pleinEcranAppli && (!isFullPlayer || !isYouTube)) basculerPleinEcranAppli(false);
  }, [isFullPlayer, isYouTube]); // eslint-disable-line react-hooks/exhaustive-deps
  const pleinEcranFilm = (pleinEcranWeb && (isVideo || isYouTube)) || (pleinEcranAppli && isYouTube);
  // YouTube : les boutons sont en haut à droite (les commandes de YouTube sont en bas). Décembre 2026 : ils
  // s'effacent 3 s après le début de la lecture et restent visibles en pause. La vidéo capte les touchers : une
  // zone invisible en haut à droite les fait réapparaître d'un toucher.
  const commandesYoutubeFixes = pleinEcranFilm && isYouTube;
  const youtubeEnLecture = Boolean(control?.isPlaying);
  useEffect(() => {
    if (!commandesYoutubeFixes) return;
    if (youtubeEnLecture) reveillerCommandes();
    else { clearTimeout(inactiviteRef.current); setCommandesVisibles(true); }
  }, [commandesYoutubeFixes, youtubeEnLecture]);
  const reveillerSiLecture = () => {
    if (youtubeEnLecture) reveillerCommandes();
    else setCommandesVisibles(true);
  };
  const basculerPleinEcranWeb = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else racineRef.current?.requestFullscreen?.().catch(() => {});
  };
  useEffect(() => {
    if (pleinEcranWeb && (!isFullPlayer || !(isVideo || isYouTube))) document.exitFullscreen?.().catch(() => {});
  }, [isFullPlayer, isVideo, isYouTube, pleinEcranWeb]);

  // Repère « −10 s / +10 s » affiché un instant sur la vidéo (ordinateur).
  const [repere, setRepere] = useState(null); // { ecart, n }
  const repereDelaiRef = useRef(null);
  useEffect(() => () => clearTimeout(repereDelaiRef.current), []);
  const montrerRepere = (ecart) => {
    clearTimeout(repereDelaiRef.current);
    setRepere((r) => ({ ecart, n: (r?.n || 0) + 1 }));
    repereDelaiRef.current = setTimeout(() => setRepere(null), 700);
  };

  const deplacerVideo = (ecart) => {
    if (!control) return;
    montrerRepere(ecart);
    // Web : lecteur <video> de la page.
    if (!isNativeAndroidPlayer) {
      const v = videoRef.current;
      if (!v) return;
      const fin = Number.isFinite(v.duration) ? v.duration : Infinity;
      v.currentTime = Math.max(0, Math.min(fin, (v.currentTime || 0) + ecart));
      return;
    }
    const fin = Math.max(0, Number(control.duration) || 0);
    const position = Math.max(0, Math.min(fin || Infinity, (Number(control.currentTime) || 0) + ecart));
    updateMediaControl(control.id, { currentTime: position });
    seekAndroidExoPlayer(position).catch((error) => console.error("[MediaPlayer] Unable to seek ExoPlayer video.", error));
  };
  // Clavier (ordinateur) : ← recule et → avance de 10 secondes pendant un film.
  const deplacerRef = useRef(null);
  deplacerRef.current = deplacerVideo;
  useEffect(() => {
    if (isNativeAndroidPlayer || !(isFullPlayer && isVideo)) return undefined;
    const touche = (e) => {
      const cible = e.target;
      if (cible && (cible.tagName === "INPUT" || cible.tagName === "TEXTAREA" || cible.isContentEditable)) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); deplacerRef.current?.(-10); }
      if (e.key === "ArrowRight") { e.preventDefault(); deplacerRef.current?.(10); }
    };
    window.addEventListener("keydown", touche, true);
    return () => window.removeEventListener("keydown", touche, true);
  }, [isNativeAndroidPlayer, isFullPlayer, isVideo]);

  const { isOnline } = useNetwork();
  const [retryTick, setRetryTick] = useState(0);
  const blockedOffline = Boolean(isYouTube && !isOnline);
  const showEmbeddedPlayer = Boolean(isFullPlayer && (isVideo || isYouTube) && !blockedOffline);

  useEffect(() => {
    if (!isNativeAndroidPlayer) return undefined;
    const updateBounds = () => {
      const rect = videoRef.current?.getBoundingClientRect();
      const visible = Boolean(showEmbeddedPlayer && isVideo && rect && rect.width > 0 && rect.height > 0);
      setAndroidExoPlayerVideoBounds({
        visible,
        left: visible ? rect.left : 0,
        top: visible ? rect.top : 0,
        width: visible ? rect.width : 0,
        height: visible ? rect.height : 0,
        viewportWidth: window.innerWidth,
      }).catch((error) => console.error("[MediaPlayer] Unable to position ExoPlayer video.", error));
    };
    let frame = window.requestAnimationFrame(updateBounds);
    const observer = videoRef.current && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          window.cancelAnimationFrame(frame);
          frame = window.requestAnimationFrame(updateBounds);
        })
      : null;
    if (videoRef.current) observer?.observe(videoRef.current);
    window.addEventListener("resize", updateBounds);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", updateBounds);
      setAndroidExoPlayerVideoBounds({
        visible: false,
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        viewportWidth: window.innerWidth,
      }).catch((error) => console.error("[MediaPlayer] Unable to hide ExoPlayer video.", error));
    };
  }, [control?.id, control?.source, expanded, isNativeAndroidPlayer, isVideo, showEmbeddedPlayer]);

  // ── Indicateur de chargement UNIQUE pour la vidéo ────────────────────────
  // Source de vérité : les événements natifs de <video> (`waiting` / `playing`
  // / `canplay`), et non plus le champ `isBuffering` posé par l'appelant.
  // L'ancien calcul superposait deux spinners (celui-ci, jamais câblé, et celui
  // branché sur `control.isBuffering`) et pouvait rester bloqué si un média
  // était publié avec `isBuffering: true` sans événement vidéo correspondant.
  const showVideoSpinner = Boolean(isVideo && videoWaiting);
  useBackHandler(Boolean(isFullPlayer), () => setExpanded(false));
  // L'écran doit rester allumé dès qu'un film est en cours (et pas seulement
  // pour YouTube) : sinon la vidéo se met en pause au bout de 30 s d'écran éteint.
  useKeepAwake(Boolean((isVideo || isYouTube) && control?.isPlaying && (isNativeAndroidPlayer || isOnline)));

  useBackgroundPlayback({
    active: Boolean(control && (isVideo || isYouTube) && !isNativeAndroidPlayer),
    getVideo: () => videoRef.current,
    getIframe: () => iframeRef.current,
    isPlaying: () => Boolean(controlRef.current?.isPlaying),
  });

  useEffect(() => {
    if (isOnline && isYouTube && control?.source) playYouTube(control.source);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [isOnline, retryTick]); 

  return (
    <motion.div
      initial={false}
      animate={{ opacity: isFullPlayer ? 1 : 0 }}
      transition={{ duration: 0.18 }}
      role="dialog"
      aria-modal={Boolean(isFullPlayer)}
      aria-label={control ? `Lecteur : ${control.title}` : "Lecteur multimédia"}
      aria-hidden={!isFullPlayer}
      ref={racineRef}
      onMouseMove={pleinEcranFilm ? reveillerCommandes : undefined}
      // 1.4.0 (Android 16, bord à bord) : marges sous l'heure et au-dessus des boutons d'Android (sauf film plein écran).
      style={{
        pointerEvents: isFullPlayer ? "auto" : "none",
        cursor: pleinEcranFilm && !commandesVisibles ? "none" : undefined,
        ...(pleinEcranFilm ? {} : { paddingTop: "calc(var(--sa-top) + 1rem)", paddingBottom: "calc(var(--sa-bottom) + 1rem)" }),
      }}
      className={`fixed inset-0 z-[65] flex flex-col text-white ${pleinEcranFilm ? "bg-black p-0" : "bg-black/95 p-4"}`}
    >
      {control && !pleinEcranFilm && (
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="truncate text-base font-bold">{control.title}</p>
            <p className="text-xs text-white/60">
              {isRadio ? "Radio · En direct" : control.subtitle || "Lecture"}
            </p>
            {/* 1.4.15 : description de la vidéo (Admin › Vidéo › Description). */}
            {control.description && <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-white/85">{control.description}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {/* Diffusion sur TV (app Android) : vidéo et radio par le relais du téléphone ; YouTube par l'app YouTube. */}
            {(isVideo || isRadio) && control.source && (
              <BoutonTv
                media={() => ({ url: control.source, titre: control.title, video: isVideo, direct: isRadio, position: control.currentTime, duree: control.duration })}
                onAvantEnvoi={() => {
                  if (isRadio || control.isPlaying) control.toggle?.();
                  setExpanded(false);
                }}
              />
            )}
            {/* 1.4.28 : YouTube directement sur la TV (la TV ouvre son app YouTube) ; secours : app YouTube du téléphone. */}
            {isYouTube && control.source && idYoutube(control.source) && (
              <BoutonTv
                youtube={() => ({ id: idYoutube(control.source), position: control.currentTime })}
                onOuvrirYoutube={() => {
                  if (control.isPlaying) control.toggle?.();
                  openExternal(youtubeWatchUrl(control.source)).catch((error) => {
                    console.error("[MediaPlayer] Impossible d'ouvrir la vidéo dans YouTube.", error);
                  });
                }}
                onAvantEnvoi={() => {
                  if (control.isPlaying) control.toggle?.();
                  setExpanded(false);
                }}
              />
            )}
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Réduire le lecteur"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {blockedOffline && (
        <OfflinePlayerNotice onRetry={() => setRetryTick((t) => t + 1)} />
      )}

      {control && !isVideo && !isYouTube && (
        <div className="flex flex-1 items-center justify-center py-5">
          <div className="text-center">
            {control.artwork ? (
              <Image src={control.artwork} alt="" fittingType="fill" className="mx-auto mb-5 aspect-square w-56 rounded-2xl object-cover" />
            ) : isRadio ? (
              <Radio className="mx-auto mb-5 h-24 w-24 text-white/80" aria-hidden="true" />
            ) : (
              <Film className="mx-auto mb-5 h-24 w-24 text-white/80" aria-hidden="true" />
            )}
            <p className="font-bold">{isRadio ? "EN DIRECT" : "En lecture"}</p>
          </div>
        </div>
      )}

      <div
        className={`mx-auto w-full overflow-hidden rounded-xl bg-black ${
          showEmbeddedPlayer
            ? pleinEcranFilm
              ? "absolute inset-0 h-full rounded-none"
              : "relative my-auto aspect-video max-w-5xl"
            : "max-w-5xl pointer-events-none fixed bottom-0 right-0 h-[200px] w-[320px] opacity-0"
        }`}
        aria-hidden={!showEmbeddedPlayer}
      >
        {/* Conteneur positionné : permet de superposer le poster custom et
            l'indicateur de buffering custom au-dessus des contrôles natifs. */}
        {/* 1.3.28 : application Android, la vidéo est dessinée par ExoPlayer par-dessus ; en attendant qu'il
            apparaisse, l'image d'attente Chay (ou la couverture) au lieu d'un fond noir. 1.3.33 : seulement avant la
            première image ; dès que la lecture a commencé, fond noir (sinon l'affiche dépasse au-dessus et en
            dessous d'un film plus large que l'écran). */}
        <div
          className={`relative h-full w-full bg-cover bg-center ${isNativeAndroidPlayer && isVideo ? "bg-black" : ""}`}
          style={isNativeAndroidPlayer && isVideo && !(Number(control?.currentTime) > 0) ? { backgroundImage: `url("${control?.artwork || IMAGE_ATTENTE}")` } : undefined}
        >
        <video
  ref={videoRef}
          className={`h-full w-full bg-black object-contain ${classeVideoLecteur({ isNativeAndroidPlayer, isVideo })}`}
  playsInline
          controls={showEmbeddedPlayer && isVideo && !isNativeAndroidPlayer}
  controlsList="nodownload nofullscreen"
  disablePictureInPicture
  // Chargement immédiat : "metadata" faisait attendre le navigateur avant
  // d'amorcer le téléchargement des premières images → démarrage perçu lent.
  preload="auto"
  // Image de couverture native : masque le fond noir pendant le chargement.
  // 1.3.27 : sans couverture, image d'attente Chay (jamais d'écran noir pendant le chargement).
  poster={!videoReady && isVideo ? control?.artwork || IMAGE_ATTENTE : undefined}
  onPlay={() => {
    const active = controlRef.current;
    if (active?.type === "video") updateMediaControl(active.id, { isPlaying: true });
  }}
  onPause={() => {
    const active = controlRef.current;
    if (active?.type === "video") updateMediaControl(active.id, { isPlaying: false, isBuffering: false });
  }}
  onWaiting={() => {
    setVideoWaiting(true);
    const active = controlRef.current;
    if (active?.type === "video") updateMediaControl(active.id, { isBuffering: true });
  }}
  onPlaying={() => {
    // La lecture reprend réellement : plus aucun indicateur de chargement.
    setVideoReady(true);
    setVideoWaiting(false);
    const active = controlRef.current;
    if (active?.type === "video") updateMediaControl(active.id, { isBuffering: false, isPlaying: true });
  }}
  onCanPlay={() => {
    setVideoWaiting(false);
    const active = controlRef.current;
    if (active?.type === "video") updateMediaControl(active.id, { isBuffering: false });
  }}
  onLoadedData={() => {
    setVideoReady(true);
    setVideoWaiting(false);
    const active = controlRef.current;
    if (active?.type === "video") updateMediaControl(active.id, { isBuffering: false });
  }}
  onError={() => {
    // Source injoignable / format non supporté : on stoppe net au lieu de
    // laisser tourner un spinner éternel.
    setVideoWaiting(false);
    setVideoReady(false);
    const active = controlRef.current;
    if (active?.type === "video") {
      updateMediaControl(active.id, { isPlaying: false, isBuffering: false });
      toast({
        title: "Lecture impossible",
        description: "Cette vidéo n'a pas pu être chargée. Vérifiez votre connexion et réessayez.",
        variant: "destructive",
      });
    }
  }}
  onStalled={() => {
    setVideoWaiting(true);
    const active = controlRef.current;
    if (active?.type === "video") updateMediaControl(active.id, { isBuffering: true });
  }}
  onTimeUpdate={(event) => {
    const active = controlRef.current;
    if (active?.type !== "video") return;
    const el = event.currentTarget;
    if (Number.isFinite(el.currentTime) && el.currentTime > 0) setVideoReady(true);
    updateMediaControl(active.id, {
      currentTime: el.currentTime,
      duration: Number.isFinite(el.duration) ? el.duration : active.duration || 0,
      bufferedRatio: computeBufferedRatio(el),
    });
  }}
  onEnded={() => {
    const active = controlRef.current;
    if (!active || active.type !== "video") return;
    updateMediaControl(active.id, { isPlaying: false, isBuffering: false });
    setVideoWaiting(false);
    setVideoReady(false);
    loadedSrcRef.current = null;
    active.next?.();
  }}
  style={{ 
    WebkitUserSelect: 'none',
    userSelect: 'none'
  }}
/>
        
        {repere && isVideo && (
          <div
            key={repere.n}
            aria-live="polite"
            className={`pointer-events-none absolute inset-y-0 z-20 flex items-center ${repere.ecart < 0 ? "left-[12%]" : "right-[12%]"}`}
          >
            <span className="flex items-center gap-2 rounded-full bg-black/60 px-5 py-3 text-lg font-bold animate-in fade-in zoom-in-95">
              {repere.ecart < 0 ? <RotateCcw className="h-5 w-5" /> : <RotateCw className="h-5 w-5" />}
              {repere.ecart < 0 ? "−10 s" : "+10 s"}
            </span>
          </div>
        )}

        {/* INDICATEUR DE BUFFERING : source unique (events natifs <video>). */}
        {showVideoSpinner && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40">
            <Loader2 className="h-12 w-12 animate-spin text-white" aria-hidden="true" />
            <span className="sr-only">Chargement de la vidéo…</span>
          </div>
        )}

        <iframe
          ref={iframeRef}
          className={`h-full w-full ${isYouTube ? "block" : "hidden"}`}
          title={control?.title || "Lecteur YouTube"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          referrerPolicy={YOUTUBE_REFERRER_POLICY}
          allowFullScreen
          onLoad={() => {
            const active = controlRef.current;
            if (active?.type !== "youtube") return;
            updateMediaControl(active.id, { isPlaying: true, isBuffering: false });
            iframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({ event: "listening", id: "chay-player", channel: "chay" }),
              ORIGINE_YT
            );
            iframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }),
              ORIGINE_YT
            );
          }}
        />

        {isYouTube && ytEnAttente && ytEnAttente === control?.source && (
          <img src={IMAGE_ATTENTE} alt="" aria-hidden="true" data-sans-attente className="pointer-events-none absolute inset-0 z-10 h-full w-full object-cover" />
        )}

        {/* Lecture intégrée impossible (intégration interdite par la chaîne, vidéo absente, relais injoignable). */}
        {isYouTube && erreurYoutube && erreurYoutube.source === control?.source && (
          <div role="alert" className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black px-6 text-center text-white">
            <p className="max-w-sm text-sm text-white/85">{messageErreurYoutube(erreurYoutube.code)}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => playYouTube(control.source)}
                className="rounded-full border border-white/40 px-4 py-2 text-sm font-semibold"
              >
                Réessayer
              </button>
              <button
                type="button"
                onClick={() => {
                  openExternal(youtubeWatchUrl(control.source)).catch((error) => {
                    console.error("[MediaPlayer] Impossible d'ouvrir la vidéo dans YouTube.", error);
                  });
                }}
                className="rounded-full bg-red-600 px-4 py-2 text-sm font-bold"
              >
                Ouvrir dans YouTube
              </button>
            </div>
          </div>
        )}
      </div>
      </div>

      {control && (
        <>
          {isNativeAndroidPlayer && isVideo && showEmbeddedPlayer && (
            // Décembre 2026 : temps en petit, sur une seule ligne (ils passaient sur deux lignes, trop grands).
            <div className="mx-auto flex w-full max-w-5xl items-center gap-2.5 px-1 text-white/70" style={{ fontSize: "0.6875rem" }}>
              <span className="shrink-0 whitespace-nowrap text-right font-semibold tabular-nums">{formatTime(control.currentTime)}</span>
              <input
                type="range"
                min="0"
                max={Math.max(1, Number(control.duration) || 0)}
                step="1"
                value={Math.min(Number(control.currentTime) || 0, Math.max(1, Number(control.duration) || 0))}
                aria-label="Position de la vidéo"
                className="h-1 min-w-0 flex-1 accent-white"
                onChange={(event) => {
                  const position = Number(event.target.value);
                  updateMediaControl(control.id, { currentTime: position });
                  seekAndroidExoPlayer(position).catch((error) => {
                    console.error("[MediaPlayer] Unable to seek ExoPlayer video.", error);
                  });
                }}
              />
              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">{formatTime(control.duration)}</span>
            </div>
          )}
          {commandesYoutubeFixes && !commandesVisibles && (
            <button
              type="button"
              onClick={reveillerSiLecture}
              aria-label="Afficher les boutons du lecteur"
              className="absolute right-0 top-0 z-30 h-24 w-56 bg-transparent"
            />
          )}
          {isYouTube && !pleinEcranFilm && <PlayerQueueList queue={control.queue} index={control.queueIndex} onSelect={control.playAt} />}
          <div
            onPointerDown={commandesYoutubeFixes ? reveillerSiLecture : undefined}
            className={commandesYoutubeFixes
              ? `absolute right-3 top-3 z-30 flex items-center gap-2 rounded-full bg-black/50 px-2 py-1 backdrop-blur transition-opacity duration-300 ${commandesVisibles ? "opacity-100" : "pointer-events-none opacity-0"}`
              : pleinEcranFilm
              ? `absolute inset-x-0 bottom-16 z-30 flex items-center justify-center gap-5 transition-opacity duration-300 ${commandesVisibles ? "opacity-100" : "pointer-events-none opacity-0"}`
              : "flex items-center justify-center gap-5 pb-[max(0.5rem,var(--sa-bottom))]"}
          >
            {isVideo && showEmbeddedPlayer && (
              <button type="button" onClick={() => deplacerVideo(-10)} aria-label="Reculer de 10 secondes" className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><RotateCcw /></button>
            )}
            {control.previous && (
              <button type="button" onClick={control.previous} aria-label="Précédent" className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><SkipBack /></button>
            )}
            <button type="button" onClick={control.toggle} aria-label={isRadio ? "Arrêter la radio" : control.isPlaying ? "Pause" : "Lecture"} className="grid h-14 w-14 place-items-center rounded-full bg-white text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              {isRadio ? <Square /> : control.isPlaying ? <Pause /> : <Play />}
            </button>
            {control.next && (
              <button type="button" onClick={control.next} aria-label="Suivant" className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><SkipForward /></button>
            )}
            {isVideo && showEmbeddedPlayer && (
              <button type="button" onClick={() => deplacerVideo(10)} aria-label="Avancer de 10 secondes" className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><RotateCw /></button>
            )}
            {isYouTube && showEmbeddedPlayer && (
              <button
                type="button"
                onClick={() => (isNativeAndroidPlayer ? basculerPleinEcranAppli(!pleinEcranAppli) : basculerPleinEcranWeb())}
                aria-label={pleinEcranFilm ? "Quitter le plein écran" : "Plein écran"}
                className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {pleinEcranFilm ? <Minimize /> : <Maximize />}
              </button>
            )}
            {!isNativeAndroidPlayer && isVideo && showEmbeddedPlayer && (
              <button type="button" onClick={basculerPleinEcranWeb} aria-label={pleinEcranWeb ? "Quitter le plein écran" : "Plein écran"} className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{pleinEcranWeb ? <Minimize /> : <Maximize />}</button>
            )}
            {isNativeAndroidPlayer && isVideo && showEmbeddedPlayer && (
              <>
                <button type="button" onClick={() => basculerPleinEcran(true)} aria-label="Plein écran" className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Maximize /></button>
              </>
            )}
            {cleCommentaires && (
              <button type="button" onClick={() => setCommentairesOuverts(true)} aria-label="Commentaires" title="Commentaires" className="relative grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                <MessageCircle className="h-5 w-5" />
                {nbCommentaires > 0 && <span className="absolute right-0.5 top-0.5 min-w-[1.1rem] rounded-full bg-white px-1 text-[0.6875rem] font-bold leading-[1.1rem] text-black">{nbCommentaires > 99 ? "99+" : nbCommentaires}</span>}
              </button>
            )}
            {/* Arrêter : coupe la vidéo ET son téléchargement (économise les données mobiles). */}
            {!isRadio && typeof control.stop === "function" && (
              <button type="button" onClick={() => control.stop()} aria-label="Arrêter la lecture" title="Arrêter la lecture" className="grid h-12 w-12 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Square fill="currentColor" className="h-5 w-5" /></button>
            )}
            {/* 1.3.34 : plus de seconde croix ici ; « Réduire » reste en haut à droite. */}
          </div>
          {cleCommentaires && (
            <CommentairesVideo cle={cleCommentaires} ouvert={commentairesOuverts} onFermer={() => setCommentairesOuverts(false)} onCompte={setNbCommentaires} />
          )}
        </>
      )}
    </motion.div>
  );
}
