// 1.4.18 — Écran d'appel façon Messenger (audio / vidéo, 1 à 1 et groupes), avec LiveKit (rtc.chay.fr).
// - fond flouté avec la photo de l'autre, ondes pendant la sonnerie, chrono, « Reconnexion… » ;
// - son : activé au premier toucher si le téléphone l'a bloqué, haut-parleur / écouteur sur Android ;
// - bouton retour ou ⌄ : l'appel est RÉDUIT en bulle (jamais raccroché par erreur) ;
// - fin : « Appel terminé », ou « Pas de réponse » / « … n'est pas disponible » / « … est occupé » avec Rappeler ;
// - 2e appel pendant un appel : bandeau « Appel en attente » (Refuser / Raccrocher et répondre).
// 1.4.22 (lot 1) :
// - autorisations micro / caméra vérifiées AVANT de rejoindre (demandées une seule fois ; refusées : explication et
//   bouton « Ouvrir les réglages » ; jamais d'appel affiché comme actif sans micro) ;
// - appel réduit : bulle déplaçable + bouton vert « Revenir à l'appel » (BulleAppel), même session ;
// - Android : notification « appel en cours » (Revenir / Raccrocher) et service qui garde l'appel vivant hors de
//   l'app ; image dans l'image en appel vidéo ; volume de l'appel réglé par les boutons du téléphone.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AudioPresets, DisconnectReason, Room, RoomEvent, Track, VideoPresets } from "livekit-client";
import { Capacitor } from "@capacitor/core";
import { ChevronDown, Check, UserPlus, Mic, MicOff, PhoneOff, RefreshCw, SwitchCamera, Video, VideoOff, Volume2, Phone, MessageCircle, X } from "lucide-react";
import SonAppel from "@/components/appels/SonAppel";
import Avatar from "@/components/messages/Avatar";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { useBackHandler } from "@/hooks/useBackHandler";
import { quitterAppel, chrono, inviterAppel, connecteAppel, videoHd, SONNERIE_MS, ATTENTE_RETOUR_MS } from "@/lib/appels";
import MessageApresAppel from "@/components/appels/MessageApresAppel";
import { sonnerieSortante, arreterSonnerie, sonConnecte, sonFin, sonOccupe } from "@/lib/sonnerie";
import {
  audioNatif, debutAudioAppel, demanderAutorisations, ecouterAppelNatif, etatAutorisations, finAudioAppel, hautParleurAppel,
  ouvrirReglagesApp, pipAppel, retourAppelEnAttente, serviceAppelDebut, serviceAppelFin, etatErreurMedia,
} from "@/lib/appelAudio";
import { Rond } from "@/components/appels/BoutonAppel";
import BulleAppel from "@/components/appels/BulleAppel";
import { useDeplacable } from "@/components/appels/deplacable";
import { callkitConnecte, callkitDebut, callkitFin, ecouterCallKit } from "@/lib/callkit";
import { nouvelEtatParole, ordonnerAppel, suivreParole } from "@/lib/ordreAppel";

const EVENEMENTS = [
  RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackSubscribed,
  RoomEvent.TrackUnsubscribed, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished,
  RoomEvent.LocalTrackUnpublished, RoomEvent.ActiveSpeakersChanged,
];
const FINS_SANS_REPONSE = { manque: "Pas de réponse", refuse: "n'est pas disponible", occupe: "est déjà en appel", echec: "Connexion à l'appel impossible. Vérifiez Internet et réessayez." };
// 1.4.25 (lot B) : après ces fins, l'appelant peut laisser un message vocal.
const FINS_MESSAGE = ["manque", "refuse", "occupe"];

// 1.4.33 : vedette = grande vignette du haut en appel de groupe (appelant), badge = étiquette en haut à gauche.
function Tuile({ p, local, grand, miroir, nom, photo, pause = false, remplir = false, vedette = false, badge = "" }) {
  const ref = useRef(null);
  const cam = p.getTrackPublication(Track.Source.Camera);
  const video = cam && !cam.isMuted ? cam.track : null;
  const mic = p.getTrackPublication(Track.Source.Microphone);
  const muet = !mic || mic.isMuted;
  useEffect(() => {
    const el = ref.current;
    if (!video || !el) return undefined;
    video.attach(el);
    return () => { video.detach(el); };
  }, [video]);
  return (
    <div className={`relative overflow-hidden bg-neutral-800/80 ${vedette ? "h-full w-full rounded-2xl" : grand || remplir ? "h-full w-full" : "aspect-[3/4] rounded-2xl"} ${p.isSpeaking && !grand && !remplir ? "ring-2 ring-emerald-400" : ""}`}>
      {video ? (
        <video ref={ref} autoPlay playsInline muted className={`h-full w-full object-cover ${miroir ? "-scale-x-100" : ""}`} />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5">
          <Avatar name={nom} src={photo} size={grand || vedette ? 96 : 60} />
          {pause && <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[0.6875rem] font-semibold text-white"><VideoOff className="h-3 w-3" /> Caméra en pause</span>}
        </div>
      )}
      {badge && (
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#F5C451] px-2 py-0.5 text-[0.6875rem] font-bold text-[#412402]"><Phone className="h-3 w-3" /> {badge}</span>
      )}
      {!grand && !remplir && (
        <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center gap-1 text-[0.6875rem] font-semibold text-white">
          <span className="truncate rounded-full bg-black/45 px-2 py-0.5">{local ? "Moi" : nom}</span>
          {muet && <MicOff className="h-3.5 w-3.5 shrink-0" aria-label="Micro coupé" />}
        </div>
      )}
    </div>
  );
}

// 1.4.24 : photo qui remplit un rectangle (bulle d'appel), sinon les initiales sur un dégradé.
function PhotoPleine({ src, nom }) {
  if (src) return <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />;
  return (
    <div className="grid h-full w-full place-items-center bg-gradient-to-br from-[#6d5dfc] to-[#2BB673]">
      <Avatar name={nom} size={44} />
    </div>
  );
}

// 1.4.24 : ma miniature dans l'écran d'appel : rectangle aux coins arrondis, déplaçable au doigt (coin le plus
// proche), au-dessus des boutons, comme dans Messenger.
const memoireMoi = { coin: "hd" };
// 1.4.27 (maquettes C et D) : rectangle aux coins peu arrondis (12 px), en pixels (avant : en rem, ovale avec une
// grande taille de texte) ; déplaçable ; un simple toucher échange qui est en grand (onToucher).
const MINI_L = 104;
const MINI_H = 148;
function MiniatureMoi({ children, onToucher, label = "Ma caméra (déplaçable)" }) {
  const { style, handlers } = useDeplacable({
    largeur: MINI_L, hauteur: MINI_H, memoire: memoireMoi, onToucher,
    coins: { haut: "calc(var(--sa-top, 0px) + 4.5rem)", bas: "calc(var(--sa-bottom, 0px) + 9rem)" },
  });
  return (
    <div {...handlers} role={onToucher ? "button" : undefined} style={{ ...style, width: MINI_L, height: MINI_H }}
      className="fixed z-[105] touch-none select-none overflow-hidden rounded-[12px] shadow-xl ring-1 ring-white/40" aria-label={label}>
      {children}
    </div>
  );
}

// 1.4.28 : voix des autres dans des lecteurs PERMANENTS, hors de l'affichage, pour toute la durée de l'appel.
// Avant : un lecteur dans chaque affichage (plein écran, appel réduit, miniature système) : à chaque changement il
// était détruit puis recréé, et Android pouvait refuser de le relancer sans toucher (erreur ignorée) -> plus de son.
// Un lecteur en pause est relancé (toutes les 3 s, et au retour dans l'app) ; si Android refuse, « Activer le son ».
function useVoixDistantes(room, surBlocage) {
  const elements = useRef(new Map()); // sid de la piste -> <audio>
  const pistes = useRef(new Map()); // sid -> piste (pour rebrancher)
  const rebrancherRef = useRef(() => {});
  const alerter = useRef(surBlocage);
  alerter.current = surBlocage;
  useEffect(() => {
    const boite = document.createElement("div");
    boite.style.display = "none";
    boite.setAttribute("data-chay-voix", "");
    document.body.appendChild(boite);
    const els = elements.current;
    const pis = pistes.current;
    const jouer = (el) => el.play?.()?.catch?.(() => alerter.current?.());
    const brancher = (track) => {
      if (!track || track.kind !== Track.Kind.Audio || els.has(track.sid)) return;
      const el = track.attach();
      el.autoplay = true;
      // 1.4.29 : volume choisi dans le panneau « Son » (navigateur).
      const vol = Number(boite.dataset.volume);
      if (Number.isFinite(vol) && vol >= 0 && vol <= 1) el.volume = vol;
      el.setAttribute("playsinline", "");
      boite.appendChild(el);
      els.set(track.sid, el);
      pis.set(track.sid, track);
      jouer(el);
    };
    const debrancher = (track) => {
      const el = track && els.get(track.sid);
      if (!el) return;
      try { track.detach(el); } catch { /* déjà détachée */ }
      el.remove();
      els.delete(track.sid);
      pis.delete(track.sid);
    };
    // 1.4.33 : refait chaque lecteur (nouvelle sortie son choisie par le téléphone en mode appel).
    rebrancherRef.current = () => {
      [...pis.values()].forEach((t) => { debrancher(t); brancher(t); });
    };
    room.remoteParticipants.forEach((p) => p.trackPublications.forEach((pub) => brancher(pub.track)));
    room.on(RoomEvent.TrackSubscribed, brancher);
    room.on(RoomEvent.TrackUnsubscribed, debrancher);
    const relancer = () => els.forEach((el) => { if (el.paused) jouer(el); });
    const garde = setInterval(relancer, 3000);
    const auRetour = () => { if (document.visibilityState === "visible") relancer(); };
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      clearInterval(garde);
      document.removeEventListener("visibilitychange", auRetour);
      room.off(RoomEvent.TrackSubscribed, brancher);
      room.off(RoomEvent.TrackUnsubscribed, debrancher);
      els.forEach((el) => { el.pause?.(); el.srcObject = null; el.remove(); });
      els.clear();
      pis.clear();
      rebrancherRef.current = () => {};
      boite.remove();
    };
  }, [room]);
  // Après un toucher (« Activer le son ») : relance de tous les lecteurs ; rebrancher : lecteurs refaits.
  return {
    rejouer: () => elements.current.forEach((el) => el.play?.()?.catch?.(() => {})),
    rebrancher: () => rebrancherRef.current(),
  };
}

function Ondes({ actives, children, taille = 120 }) {
  return (
    <div className="relative" style={{ width: taille, height: taille }}>
      {actives && <><span className="chay-onde" /><span className="chay-onde" /><span className="chay-onde" /></>}
      <div className="relative">{children}</div>
    </div>
  );
}

export default function AppelEcran({ session, user, attente, onRepondreAttente, onRefuserAttente, onFin, onRappeler }) {
  const { appel } = session;
  const { nameOf, avatarOf } = useMemberDirectory();
  // 1.4.25 (lot B) : réduction du bruit, isolation de la voix (si le téléphone la propose), vidéo HD en Wi-Fi.
  const [room] = useState(() => new Room({
    adaptiveStream: true,
    dynacast: true,
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, voiceIsolation: true },
    videoCaptureDefaults: { resolution: (videoHd(typeof navigator !== "undefined" ? navigator.connection : null) ? VideoPresets.h720 : VideoPresets.h360).resolution },
    // 1.4.33 : appels plus solides sur une mauvaise connexion (4G faible, wifi chargé ; serveur au Canada) :
    // voix en qualité « parole » avec redondance (RED : un paquet perdu est rattrapé par le suivant), silence non
    // envoyé (DTX) ; vidéo en 3 qualités (180p, 360p, 720p) : chacun reçoit celle que sa connexion supporte, et la
    // fluidité passe avant la netteté.
    publishDefaults: {
      simulcast: true,
      videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      audioPreset: AudioPresets.speech,
      red: true,
      dtx: true,
      degradationPreference: "maintain-framerate",
    },
  }));
  const [, setVersion] = useState(0);
  const [erreur, setErreur] = useState("");
  const [micro, setMicro] = useState(true);
  const [camera, setCamera] = useState(appel.type === "video");
  const [face, setFace] = useState("user");
  const [hp, setHp] = useState(appel.type === "video");
  const [sonOuvert, setSonOuvert] = useState(false); // 1.4.29 : panneau « Son » (volume, sortie, micro)
  const [debut, setDebut] = useState(null);
  const [reconnexion, setReconnexion] = useState(false);
  const [moiEnGrand, setMoiEnGrand] = useState(false); // 1.4.27 : toucher la vignette échange les deux vidéos
  const [attenteAutre, setAttenteAutre] = useState(false); // 1.4.25 : l'autre a coupé, on l'attend 20 s
  const [laisserMessage, setLaisserMessage] = useState(false); // 1.4.25 (lot B) : message vocal après « pas de réponse »
  const minuteurRetour = useRef(0);
  const minuteurSonnerie = useRef(0);
  const [sonBloque, setSonBloque] = useState(false);
  const { rejouer: rejouerVoix, rebrancher: rebrancherVoix } = useVoixDistantes(room, () => setSonBloque(true));
  const [reduit, setReduit] = useState(false);
  const [fin, setFin] = useState(null); // null | "termine" | "manque" | "refuse" | "occupe"
  const [bloque, setBloque] = useState(null); // autorisations refusées : { micro, camera }
  const [pip, setPip] = useState(false); // Android : fenêtre « image dans l'image »
  const [pauses, setPauses] = useState({}); // identité -> caméra en pause (son app est passée en arrière-plan)
  const camPausee = useRef(false);
  const parole = useRef(nouvelEtatParole()); // 1.4.33 : qui a parlé en dernier (ordre des vignettes en groupe)
  const [ajout, setAjout] = useState(false); // 1.4.22 (lot 2) : inviter des membres (appel de groupe)
  const [choix, setChoix] = useState([]);
  const [envoiInvit, setEnvoiInvit] = useState("");
  const demarrer = useRef(null);
  const [, setTic] = useState(0);
  const fini = useRef(false);
  const aEuQuelquUn = useRef(false);
  const autreId = (appel.participant_ids || []).find((id) => id !== user.id);
  const nomAutre = appel.groupe ? "Appel de groupe" : nameOf(autreId);
  const photoAutre = appel.groupe ? "" : avatarOf(autreId);

  const fermer = useRef(null);
  fermer.current = (statut) => {
    if (fini.current) return;
    fini.current = true;
    arreterSonnerie();
    room.disconnect();
    callkitFin(appel.id);
    // Le son de fin est joué une fois le téléphone sorti du mode « appel » (sinon il part dans l'écouteur).
    Promise.resolve(finAudioAppel()).finally(() => { if (statut === "termine") sonFin(); else sonOccupe(); });
    setFin(statut);
    if (statut === "termine") setTimeout(() => onFin(), 1000);
  };
  const raccrocher = () => { if (!fini.current) quitterAppel(appel.id); fermer.current("termine"); };
  const raccrocherRef = useRef(raccrocher);
  raccrocherRef.current = raccrocher;

  // Retour : réduit l'appel (comme Messenger) ; quand il est réduit, le retour reprend son rôle normal.
  useBackHandler(!reduit && !fin, () => setReduit(true));

  // Le serveur a clos l'appel (l'autre a raccroché, n'a pas répondu, a refusé, était occupé).
  useEffect(() => {
    if (appel.statut === "sonne" || appel.statut === "en_cours") return;
    const moi = appel.initiateur_id === user.id;
    if (moi && !aEuQuelquUn.current && FINS_SANS_REPONSE[appel.statut]) fermer.current(appel.statut);
    else fermer.current("termine");
  }, [appel.statut, appel.initiateur_id, user.id]);

  useEffect(() => {
    const maj = () => setVersion((v) => v + 1);
    EVENEMENTS.forEach((ev) => room.on(ev, maj));
    room.on(RoomEvent.ParticipantConnected, () => {
      if (!aEuQuelquUn.current) sonConnecte();
      aEuQuelquUn.current = true;
      arreterSonnerie();
      clearTimeout(minuteurSonnerie.current);
      clearTimeout(minuteurRetour.current);
      setAttenteAutre(false);
      setDebut((d) => d || Date.now());
    });
    // 1.4.25 (lot A) : 1 à 1, l'autre a quitté la salle. S'il a raccroché, le serveur clôt l'appel aussitôt (voir
    // plus haut) ; sinon (coupure réseau, app fermée) : « Reconnexion de X… » pendant 20 s avant de raccrocher.
    room.on(RoomEvent.ParticipantDisconnected, () => {
      if (appel.groupe || room.remoteParticipants.size > 0 || fini.current) return;
      setAttenteAutre(true);
      clearTimeout(minuteurRetour.current);
      minuteurRetour.current = setTimeout(() => {
        if (!fini.current && room.remoteParticipants.size === 0) raccrocherRef.current();
      }, ATTENTE_RETOUR_MS);
    });
    // 1.4.33 : son refusé par le téléphone : nouvel essai tout seul (avant : il fallait toucher l'écran).
    room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      setSonBloque(!room.canPlaybackAudio);
      if (!room.canPlaybackAudio) setTimeout(() => { room.startAudio().then(() => setSonBloque(!room.canPlaybackAudio)).catch(() => {}); }, 500);
    });
    // Caméra mise en pause par l'app de l'autre (arrière-plan) : « Caméra en pause » au lieu d'une image figée.
    room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
      if (topic !== "chay-camera" || !participant) return;
      let pause = false;
      try { pause = Boolean(JSON.parse(new TextDecoder().decode(payload)).pause); } catch { pause = false; }
      setPauses((x) => ({ ...x, [participant.identity]: pause }));
    });
    room.on(RoomEvent.TrackUnmuted, (pub, participant) => {
      if (pub?.source === Track.Source.Camera && participant) setPauses((x) => (x[participant.identity] ? { ...x, [participant.identity]: false } : x));
    });
    room.on(RoomEvent.Reconnecting, () => setReconnexion(true));
    room.on(RoomEvent.Reconnected, () => setReconnexion(false));
    let connecte = false;
    // 1.4.25 (lot A) : connexion perdue pour de bon -> le serveur est prévenu (avant : l'appel restait « en cours »).
    // Même compte connecté ailleurs (DUPLICATE_IDENTITY) : l'appel continue là-bas, on ne le termine pas.
    room.on(RoomEvent.Disconnected, (raison) => {
      if (!connecte) return;
      if (!fini.current && raison !== DisconnectReason.DUPLICATE_IDENTITY) quitterAppel(appel.id);
      fermer.current("termine");
    });
    let verrou = null;
    demarrer.current = async () => {
      // Autorisations d'abord : demandées une seule fois (le téléphone retient la réponse).
      const video = appel.type === "video";
      let a = await etatAutorisations(video);
      // 1.4.26 : micro pas accordé -> on essaie quand même (le navigateur répond tout de suite s'il est bloqué, avec la
      // raison exacte, affichée sur l'écran « Micro… »).
      if (a.micro !== "accorde" || a.camera === "a_demander") a = await demanderAutorisations(video);
      if (a.micro !== "accorde") { setBloque(a); return; }
      setBloque(null);
      if (video && a.camera !== "accorde") {
        setCamera(false);
        setErreur(a.camera === "refuse" ? "Caméra refusée : appel sans vidéo. Vous pouvez l'autoriser dans les réglages." : "Caméra indisponible (absente ou utilisée par une autre application) : appel sans vidéo.");
      }
      // 1.4.33 : téléphone passé en « mode appel » (et priorité du son) AVANT la connexion : la voix de l'autre
      // arrive déjà sur la bonne sortie (avant : selon qui était le plus rapide, le son marchait ou pas).
      await debutAudioAppel(appel.type === "video");
      try {
        await room.connect(session.url, session.token);
        connecte = true;
      } catch {
        // 1.4.25 (lot A) : l'appel est annulé sur le serveur (avant : l'autre téléphone sonnait pour rien).
        if (!fini.current) quitterAppel(appel.id);
        fermer.current("echec");
        return;
      }
      connecteAppel(appel.id); // décroché seulement maintenant (durée exacte)
      // 1.4.26 : si le micro refuse les réglages avancés (isolation de la voix…), on réessaie avec les réglages simples.
      let erreurMicro = null;
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
      } catch {
        try { await room.localParticipant.setMicrophoneEnabled(true, { echoCancellation: true, noiseSuppression: true, autoGainControl: true, voiceIsolation: false }); } catch (e2) { erreurMicro = e2 || new Error("micro"); }
      }
      if (erreurMicro) {
        // 1.4.25 (lot A) : on sort de la salle (l'autre ne voit plus quelqu'un de présent mais muet) ; « Réessayer »
        // reconnecte, « Raccrocher » quitte l'appel.
        connecte = false;
        room.disconnect();
        setMicro(false);
        setBloque({ micro: etatErreurMedia(erreurMicro), camera: a.camera, detail: `${erreurMicro?.name || "Erreur"}${erreurMicro?.message ? ` : ${erreurMicro.message}` : ""}`.slice(0, 160) });
        return;
      }
      if (video && a.camera === "accorde") {
        try { await room.localParticipant.setCameraEnabled(true, { facingMode: "user" }); } catch { setCamera(false); }
      }
      await room.startAudio().catch(() => {});
      rebrancherVoix(); // 1.4.33 : lecteurs refaits une fois le son du téléphone réglé
      setSonBloque(!room.canPlaybackAudio);
      if (room.remoteParticipants.size > 0) { aEuQuelquUn.current = true; setDebut(Date.now()); sonConnecte(); }
      else if (session.sortant) {
        sonnerieSortante();
        // 1.4.25 (lot A) : 50 s de sonnerie exactement (1 à 1), puis « Pas de réponse ».
        if (!appel.groupe) {
          const cree = new Date(String(appel.created || appel.created_date || "").replace(" ", "T")).getTime();
          const reste = Number.isFinite(cree) ? SONNERIE_MS - (Date.now() - cree) : SONNERIE_MS;
          clearTimeout(minuteurSonnerie.current);
          minuteurSonnerie.current = setTimeout(() => {
            if (aEuQuelquUn.current || fini.current) return;
            quitterAppel(appel.id, "sans_reponse");
            fermer.current("manque");
          }, Math.max(5000, Math.min(SONNERIE_MS, reste)));
        }
      }
      try { verrou = await navigator.wakeLock?.request("screen"); } catch { /* l'écran peut s'éteindre */ }
      maj();
    };
    demarrer.current();
    const t = setInterval(() => setTic((x) => x + 1), 1000);
    return () => {
      clearInterval(t);
      clearTimeout(minuteurRetour.current);
      clearTimeout(minuteurSonnerie.current);
      arreterSonnerie();
      verrou?.release?.().catch(() => {});
      room.removeAllListeners();
      room.disconnect();
      finAudioAppel();
      serviceAppelFin();
      callkitFin(appel.id);
      pipAppel(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Notification « appel en cours » (Android) : dès que l'appel est connecté ; la durée part de la mise en relation.
  const connecteAuServeur = room.state === "connected";
  useEffect(() => {
    if (fin || !connecteAuServeur) return;
    serviceAppelDebut(nomAutre, appel.type === "video", debut || 0);
  }, [connecteAuServeur, debut, fin, nomAutre, appel.type]);

  // iPhone (CallKit) : l'appel apparaît dans le système (écran verrouillé, pastille verte) et garde l'app active.
  useEffect(() => {
    if (fin || !connecteAuServeur) return;
    callkitDebut(appel.id, nomAutre, appel.type === "video", Boolean(session.sortant));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecteAuServeur, fin]);
  useEffect(() => { if (debut && !fin) callkitConnecte(appel.id); }, [debut, fin, appel.id]);

  // App en arrière-plan sans fenêtre vidéo (téléphone) : la caméra est mise en pause, l'autre voit « Caméra en
  // pause » ; elle reprend toute seule au retour. Rien sur ordinateur (on change d'onglet en plein appel).
  const etatCam = useRef({});
  etatCam.current = { camera, pip, face };
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    const signaler = (pause) => {
      try {
        Promise.resolve(room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ pause })), { reliable: true, topic: "chay-camera" })).catch(() => {});
      } catch { /* pas encore connecté */ }
    };
    let minuteur = null;
    const surVisibilite = () => {
      clearTimeout(minuteur);
      if (document.hidden) {
        // Laisse le temps à la fenêtre « image dans l'image » de s'ouvrir (elle garde la vidéo).
        minuteur = setTimeout(() => {
          const { camera: c, pip: p } = etatCam.current;
          if (!document.hidden || !c || p || fini.current || camPausee.current || room.state !== "connected") return;
          camPausee.current = true;
          signaler(true);
          room.localParticipant.setCameraEnabled(false).catch(() => {});
        }, 700);
      } else if (camPausee.current) {
        camPausee.current = false;
        const { camera: c, face: f } = etatCam.current;
        if (c && !fini.current) room.localParticipant.setCameraEnabled(true, { facingMode: f }).catch(() => {});
        signaler(false);
      }
    };
    document.addEventListener("visibilitychange", surVisibilite);
    return () => { clearTimeout(minuteur); document.removeEventListener("visibilitychange", surVisibilite); };
  }, [room]);

  // Boutons de la notification et fenêtre « image dans l'image ».
  useEffect(() => {
    const stops = [
      ecouterAppelNatif("raccrocher", () => raccrocherRef.current()),
      ecouterAppelNatif("revenir", () => setReduit(false)),
      ecouterAppelNatif("pip", (d) => setPip(Boolean(d?.actif))),
      // iPhone : raccrocher ou couper le micro depuis l'écran d'appel d'Apple.
      ecouterCallKit("raccrocher", (d) => { if (!d?.appel_id || d.appel_id === appel.id) raccrocherRef.current(); }),
      ecouterCallKit("micro", (d) => {
        const v = !d?.muet;
        room.localParticipant.setMicrophoneEnabled(v).then(() => setMicro(v)).catch(() => {});
      }),
    ];
    retourAppelEnAttente().then((r) => { if (r) setReduit(false); });
    return () => stops.forEach((f) => f());
  }, []);

  // 1.4.33 : suivi de la parole (au moins 1 s d'affilée) pour remonter la personne qui parle, en appel de groupe.
  useEffect(() => {
    const id = setInterval(() => {
      if (room.state !== "connected") return;
      const ids = (room.activeSpeakers || []).map((p) => p.identity);
      if (suivreParole(parole.current, ids, Date.now())) setVersion((v) => v + 1);
    }, 250);
    return () => clearInterval(id);
  }, [room]);

  // Tout toucher débloque le son si le téléphone l'avait bloqué (lecture automatique refusée).
  const debloquer = () => {
    rejouerVoix();
    if (!room.canPlaybackAudio) room.startAudio().then(() => setSonBloque(!room.canPlaybackAudio)).catch(() => {});
    else setSonBloque(false);
  };

  const basculerMicro = async () => { const v = !micro; try { await room.localParticipant.setMicrophoneEnabled(v); setMicro(v); } catch { /* refusé */ } };
  const basculerCamera = async () => {
    const v = !camera;
    try { await room.localParticipant.setCameraEnabled(v, { facingMode: face }); setCamera(v); if (v && !hp) { setHp(true); hautParleurAppel(true); } } catch { /* refusé */ }
  };
  const retourner = async () => {
    const suivant = face === "user" ? "environment" : "user";
    const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    try { await pub?.track?.restartTrack({ facingMode: suivant }); setFace(suivant); } catch { /* une seule caméra */ }
  };

  const autres = [...room.remoteParticipants.values()];
  const nomDe = (p) => nameOf(p.identity, p.name);
  const photoDe = (p) => avatarOf(p.identity, p.name);
  const moi = room.localParticipant;
  const videoAutre = autres.find((p) => { const c = p.getTrackPublication(Track.Source.Camera); return c && !c.isMuted; });
  const autreMuet = autres.length === 1 && (() => { const m = autres[0].getTrackPublication(Track.Source.Microphone); return m && m.isMuted; })();
  const sonne = !debut && !fin && session.sortant;
  const statut = fin ? "" : attenteAutre ? `Reconnexion de ${nomAutre}…` : reconnexion ? "Reconnexion…" : debut ? chrono((Date.now() - debut) / 1000)
    : session.occupe ? "En ligne sur un autre appel…" : session.sortant ? "Sonnerie…" : "Connexion…";
  const unAUn = !appel.groupe && autres.length <= 1;
  const enVideo = Boolean(camera || videoAutre);
  useEffect(() => { pipAppel(enVideo && !fin); }, [enVideo, fin]);

  // ── Fenêtre « image dans l'image » (Android, appel vidéo, app quittée) : seulement la vidéo ──
  // 1.4.28 : miniature système (app quittée pendant l'appel) : les deux personnes, comme la miniature dans l'app :
  // l'autre en grand (vidéo, sinon sa photo), moi en petit dans le coin (caméra, sinon ma photo).
  if (pip && !fin) {
    return createPortal(
      <div className="fixed inset-0 z-[120] overflow-hidden bg-black text-white">
        {videoAutre ? <Tuile p={videoAutre} grand nom={nomDe(videoAutre)} /> : <PhotoPleine src={photoAutre} nom={nomAutre} />}
        <div className="absolute right-[4%] top-[4%] h-[34%] w-[26%] overflow-hidden rounded-[8px] bg-neutral-800 shadow-lg ring-1 ring-white/70">
          {camera ? <Tuile p={moi} local remplir miroir={face === "user"} nom="Moi" /> : <PhotoPleine src={avatarOf(user.id)} nom={nameOf(user.id)} />}
        </div>
      </div>,
      document.body,
    );
  }

  // ── Autorisations refusées : explication claire, réglages, réessayer ──
  if (bloque && !fin) {
    const sansMicro = bloque.micro !== "accorde";
    return createPortal(
      <div className="chay-appel-entree fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#121019] px-6 text-center text-white" style={{ paddingTop: "var(--sa-top)", paddingBottom: "var(--sa-bottom)" }}>
        <div className="grid h-20 w-20 place-items-center rounded-full bg-white/10"><MicOff className="h-9 w-9" /></div>
        {/* 1.4.26 : la vraie raison (micro refusé, absent, déjà utilisé par une autre application). */}
        {sansMicro && bloque.micro === "absent" ? (
          <>
            <h2 className="mt-5 text-xl font-bold">Aucun micro trouvé</h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/80">Branchez un micro ou un casque, ou vérifiez qu'il est activé dans les réglages de l'appareil, puis réessayez.</p>
          </>
        ) : sansMicro && bloque.micro === "occupe" ? (
          <>
            <h2 className="mt-5 text-xl font-bold">Micro déjà utilisé</h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/80">Une autre application ou un autre onglet utilise le micro (Teams, Zoom, Messenger, enregistreur…). Fermez-la, puis réessayez.</p>
          </>
        ) : sansMicro && bloque.micro === "erreur" ? (
          <>
            <h2 className="mt-5 text-xl font-bold">Le micro n'a pas pu démarrer</h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/80">Réessayez. Si cela continue, fermez et rouvrez {audioNatif() ? "l'application" : "le navigateur"}.</p>
          </>
        ) : (
          <>
            <h2 className="mt-5 text-xl font-bold">{sansMicro ? "Micro nécessaire pour appeler" : "Caméra nécessaire pour la vidéo"}</h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/80">
              {sansMicro
                ? "Pour que votre correspondant vous entende, Chay a besoin du micro. Il n'est utilisé que pendant les appels et les messages vocaux."
                : "Pour que votre correspondant vous voie, Chay a besoin de la caméra pendant les appels vidéo."}
              {" "}{audioNatif() ? "Autorisez-le dans les réglages du téléphone (Autorisations), puis revenez ici." : "Autorisez-le dans les réglages du navigateur (icône à gauche de l'adresse), puis réessayez. Sur Windows, vérifiez aussi Paramètres › Confidentialité › Microphone : « Autoriser les applications de bureau à accéder au microphone » doit être activé."}
            </p>
          </>
        )}
        {bloque.detail && <p className="mt-2 text-xs text-white/45">Code : {bloque.detail}</p>}
        <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
          {audioNatif() && <button type="button" onClick={ouvrirReglagesApp} className="rounded-full bg-white py-3 text-sm font-bold text-neutral-900">Ouvrir les réglages</button>}
          <button type="button" onClick={() => demarrer.current?.()} className="rounded-full bg-[#2BB673] py-3 text-sm font-bold">Réessayer</button>
          <button type="button" onClick={raccrocher} className="rounded-full bg-[#E5383B] py-3 text-sm font-bold">Raccrocher</button>
        </div>
      </div>,
      document.body,
    );
  }

  // ── Bulle (appel réduit) ──
  if (reduit && !fin) {
    return (
      <BulleAppel
        statut={statut}
        onRevenir={() => setReduit(false)}
        moi={camera ? <Tuile p={moi} local remplir miroir={face === "user"} nom="Moi" /> : <PhotoPleine src={avatarOf(user.id)} nom={nameOf(user.id)} />}
      >
        {videoAutre ? <Tuile p={videoAutre} grand nom={nomDe(videoAutre)} /> : <PhotoPleine src={photoAutre} nom={nomAutre} />}
      </BulleAppel>
    );
  }

  // 1.4.33 : appel de groupe : l'appelant en grand en haut, puis les micros ouverts (dernière parole d'abord), puis
  // les micros coupés. Voir src/lib/ordreAppel.js.
  const tous = [...autres, moi];
  const parId = new Map(tous.map((p) => [p.identity, p]));
  const ordreIds = ordonnerAppel({
    participants: tous.map((p) => { const m = p.getTrackPublication(Track.Source.Microphone); return { id: p.identity, micOuvert: Boolean(m && !m.isMuted) }; }),
    initiateurId: appel.initiateur_id, moiId: moi.identity, derniereParole: parole.current.derniereParole,
  });
  const vedette = ordreIds.haut ? parId.get(ordreIds.haut) : null;
  const ordre = { reste: ordreIds.reste.map((id) => parId.get(id)).filter(Boolean) };
  const tuileGroupe = (p, enHaut) => (p === moi
    ? <Tuile key={p.identity} p={p} local miroir={face === "user"} nom="Moi" vedette={enHaut} />
    : <Tuile key={p.identity} p={p} nom={nomDe(p)} photo={photoDe(p)} pause={Boolean(pauses[p.identity])} vedette={enHaut} badge={enHaut && p.identity === appel.initiateur_id ? "Appelant" : ""} />);

  let centre;
  if (fin && fin !== "termine") {
    const texte = fin === "manque" || fin === "echec" ? FINS_SANS_REPONSE[fin] : `${nomAutre} ${FINS_SANS_REPONSE[fin]}`;
    centre = (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <Avatar name={nomAutre} src={photoAutre} size={110} />
        <div className="mt-5 text-2xl font-bold">{nomAutre}</div>
        {laisserMessage ? (
          <div className="mt-6 w-full flex justify-center">
            <MessageApresAppel conversationId={appel.conversation_id} nom={nomAutre} onEnvoye={() => onFin()} onAnnuler={() => setLaisserMessage(false)} />
          </div>
        ) : <div className="mt-2 text-base text-white/75">{texte}</div>}
      </div>
    );
  } else if (unAUn && videoAutre && !fin) {
    centre = (
      <div className="absolute inset-0">
        {camera && moiEnGrand
          ? <Tuile p={moi} grand local miroir={face === "user"} nom="Moi" />
          : <Tuile p={videoAutre} grand nom={nomDe(videoAutre)} photo={photoDe(videoAutre)} />}
        {camera && (
          <MiniatureMoi
            onToucher={() => setMoiEnGrand((v) => !v)}
            label={moiEnGrand ? `Vidéo de ${nomDe(videoAutre)} : toucher pour l'afficher en grand` : "Ma caméra : toucher pour l'afficher en grand"}
          >
            {moiEnGrand
              ? <Tuile p={videoAutre} remplir nom={nomDe(videoAutre)} photo={photoDe(videoAutre)} />
              : <Tuile p={moi} local remplir miroir={face === "user"} nom="Moi" />}
          </MiniatureMoi>
        )}
      </div>
    );
  } else if (unAUn || fin) {
    centre = (
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Ondes actives={sonne}><Avatar name={nomAutre} src={photoAutre} size={120} /></Ondes>
        <div className="mt-6 text-[1.625rem] font-bold leading-tight">{nomAutre}</div>
        <div className="mt-1.5 text-[0.9375rem] tabular-nums text-white/75">{fin === "termine" ? "Appel terminé" : statut}</div>
        {autreMuet && !fin && <div className="mt-2 inline-flex items-center gap-1 text-xs text-white/70"><MicOff className="h-3.5 w-3.5" /> Micro coupé</div>}
        {!fin && autres.length === 1 && pauses[autres[0].identity] && <div className="mt-2 inline-flex items-center gap-1 text-xs text-white/70"><VideoOff className="h-3.5 w-3.5" /> Caméra en pause</div>}
        {camera && !fin && <MiniatureMoi><Tuile p={moi} local remplir miroir={face === "user"} nom="Moi" /></MiniatureMoi>}
      </div>
    );
  } else {
    centre = (
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2">
        {vedette && <div className="mb-2 h-[34vh] min-h-[180px]">{tuileGroupe(vedette, true)}</div>}
        <div className="grid grid-cols-2 gap-2">
          {ordre.reste.map((p) => tuileGroupe(p, false))}
        </div>
      </div>
    );
  }

  const enVideoPleine = unAUn && videoAutre && !fin;

  return createPortal(
    <div className={`${fin === "termine" ? "chay-appel-sortie" : "chay-appel-entree"} fixed inset-0 z-[100] flex flex-col overflow-hidden bg-[#121019] text-white`} onPointerDown={debloquer}>
      {!enVideoPleine && (
        <>
          <div className="chay-appel-fond" style={photoAutre ? { backgroundImage: `url("${photoAutre}")` } : { background: "radial-gradient(80% 60% at 50% 30%, #3b2f80, #121019)" }} />
          <div className="chay-appel-voile" />
        </>
      )}
      {enVideoPleine && centre}

      <div className="relative z-[2] flex items-center gap-2 px-3 pb-2" style={{ paddingTop: "calc(var(--sa-top) + 0.75rem)", background: enVideoPleine ? "linear-gradient(180deg, rgba(0,0,0,.55), transparent)" : undefined }}>
        {!fin && (
          <button type="button" onClick={() => setReduit(true)} aria-label="Réduire l'appel" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 backdrop-blur">
            <ChevronDown className="h-6 w-6" />
          </button>
        )}
        {appel.groupe && !fin && (
          <button type="button" onClick={() => { setAjout(true); setChoix([]); setEnvoiInvit(""); }} aria-label="Ajouter des participants" className="order-last grid h-10 w-10 place-items-center rounded-full bg-white/10 backdrop-blur">
            <UserPlus className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          {(enVideoPleine || appel.groupe) && <div className="truncate text-sm font-bold">{nomAutre}</div>}
          {(enVideoPleine || appel.groupe) && <div className="text-xs tabular-nums text-white/75">{appel.groupe && !fin ? `${autres.length + 1} participant${autres.length ? "s" : ""} · ` : ""}{statut}</div>}
        </div>
      </div>

      {attente && !fin && (
        <div className="chay-bandeau-attente relative z-[3] mx-3 rounded-2xl bg-neutral-900/95 p-3 shadow-2xl ring-1 ring-white/10">
          <div className="flex items-center gap-3">
            <Avatar name={nameOf(attente.initiateur_id)} src={avatarOf(attente.initiateur_id)} size={40} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold">{nameOf(attente.initiateur_id)} vous appelle</div>
              <div className="text-xs text-white/65">Appel en attente · {attente.type === "video" ? "vidéo" : "vocal"}</div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={onRefuserAttente} className="flex-1 rounded-xl bg-[#E5383B] py-2.5 text-sm font-bold">Refuser</button>
            <button type="button" onClick={onRepondreAttente} className="flex-[1.6] rounded-xl bg-[#2BB673] py-2.5 text-sm font-bold">Raccrocher et répondre</button>
          </div>
        </div>
      )}

      {erreur && !fin && <div className="relative z-[3] mx-4 mt-2 rounded-xl bg-red-600/85 px-3 py-2 text-sm">{erreur}</div>}
      {sonBloque && !fin && (
        <button type="button" onClick={debloquer} className="relative z-[3] mx-auto mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-neutral-900 shadow-lg">
          <Volume2 className="h-4 w-4" /> Touchez pour activer le son
        </button>
      )}

      <div className="relative z-[1] flex min-h-0 flex-1 flex-col">{!enVideoPleine && centre}</div>

      <div className="relative z-[2] px-4 pt-3" style={{ paddingBottom: "calc(var(--sa-bottom, 0px) + 1.25rem)", background: enVideoPleine ? "linear-gradient(0deg, rgba(0,0,0,.6), transparent)" : undefined }}>
        {fin && fin !== "termine" && laisserMessage ? null : fin && fin !== "termine" ? (
          <div className="flex items-start justify-center gap-6">
            <Rond onClick={onFin} label="Fermer"><X className="h-6 w-6" /></Rond>
            <Rond onClick={() => onFin("message")} label="Message"><MessageCircle className="h-6 w-6" /></Rond>
            {session.sortant && !appel.groupe && FINS_MESSAGE.includes(fin) && (
              <Rond onClick={() => setLaisserMessage(true)} label="Message vocal"><Mic className="h-6 w-6" /></Rond>
            )}
            <Rond vert onClick={() => onRappeler(appel.type)} label="Rappeler">{appel.type === "video" ? <Video className="h-6 w-6" /> : <Phone className="h-6 w-6" />}</Rond>
          </div>
        ) : !fin ? (
          <div className="mx-auto flex max-w-sm items-start justify-between gap-1 rounded-[2rem] bg-black/25 px-3 py-3 backdrop-blur-md">
            <Rond onClick={basculerCamera} actif={camera} label={camera ? "Caméra" : "Caméra"}>{camera ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}</Rond>
            {camera && <Rond onClick={retourner} label="Retourner"><SwitchCamera className="h-6 w-6" /></Rond>}
            {/* 1.4.29 : « Son » remplace le bouton haut-parleur : volume, sortie (haut-parleur, oreille, casque,
                Bluetooth, haut-parleurs de l'ordinateur) et micro — téléphone, tablette et ordinateur. */}
            <Rond onClick={() => setSonOuvert(true)} label="Son"><Volume2 className="h-6 w-6" /></Rond>
            <Rond onClick={basculerMicro} actif={micro} label={micro ? "Micro" : "Muet"}>{micro ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}</Rond>
            <Rond rouge onClick={raccrocher} label="Raccrocher"><PhoneOff className="h-6 w-6" /></Rond>
          </div>
        ) : (
          <div className="flex justify-center">
            <div className="grid h-14 w-14 place-items-center rounded-full bg-[#E5383B] text-white"><PhoneOff className="chay-raccroche h-6 w-6" /></div>
          </div>
        )}
        {reconnexion && !fin && <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-white/75"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Reconnexion…</div>}
      </div>
      {sonOuvert && !fin && <SonAppel room={room} onFermer={() => setSonOuvert(false)} onSortie={(t) => setHp(t === "hautparleur")} />}
      {ajout && !fin && (() => {
        const connectes = new Set([user.id, ...autres.map((p) => p.identity)]);
        const invites = new Set((appel.invites || []).filter((x) => x && Date.now() - Number(x.at || 0) < 60000).map((x) => x.id));
        const membres = (appel.participant_ids || []).filter((id) => !connectes.has(id));
        const inviter = async () => {
          if (!choix.length) return;
          setEnvoiInvit("envoi");
          try { await inviterAppel(appel.id, choix); setEnvoiInvit("ok"); setChoix([]); } catch (e) { setEnvoiInvit(e?.message || "Invitation impossible"); }
        };
        return (
          <div className="absolute inset-0 z-[5] flex items-end bg-black/50" onClick={() => setAjout(false)} role="presentation">
            <div role="dialog" aria-label="Ajouter des participants" className="max-h-[75vh] w-full overflow-y-auto rounded-t-[1.75rem] bg-neutral-900 p-5" style={{ paddingBottom: "calc(var(--sa-bottom, 0px) + 1.25rem)" }} onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-bold">Ajouter à l'appel</h3>
                <button type="button" onClick={() => setAjout(false)} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><X className="h-4 w-4" /></button>
              </div>
              {!membres.length && <p className="py-6 text-center text-sm text-white/70">Tous les membres du groupe sont déjà dans l'appel.</p>}
              <ul className="space-y-1">
                {membres.map((id) => {
                  const coche = choix.includes(id);
                  return (
                    <li key={id}>
                      <button type="button" onClick={() => setChoix((c) => (coche ? c.filter((x) => x !== id) : [...c, id]))} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/5">
                        <Avatar name={nameOf(id)} src={avatarOf(id)} size={40} />
                        <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(id)}</span>
                        {invites.has(id) && <span className="text-xs text-emerald-400">Invité · sonne…</span>}
                        <span className={`grid h-6 w-6 place-items-center rounded-full border ${coche ? "border-[#2BB673] bg-[#2BB673]" : "border-white/40"}`}>{coche && <Check className="h-4 w-4" />}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {envoiInvit === "ok" && <p className="mt-3 text-center text-sm text-emerald-400" role="status">Invitation envoyée : leur téléphone sonne.</p>}
              {envoiInvit && envoiInvit !== "ok" && envoiInvit !== "envoi" && <p className="mt-3 text-center text-sm text-red-400" role="alert">{envoiInvit}</p>}
              {membres.length > 0 && (
                <button type="button" disabled={!choix.length || envoiInvit === "envoi"} onClick={inviter} className="mt-4 w-full rounded-full bg-[#2BB673] py-3 text-sm font-bold disabled:opacity-50">
                  {envoiInvit === "envoi" ? "Envoi…" : `Inviter${choix.length ? ` (${choix.length})` : ""}`}
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </div>,
    document.body,
  );
}
