// 1.4.19 — Écran d'appel (audio / vidéo, 1 à 1 et groupes) avec LiveKit (rtc.chay.fr).
// 1 à 1 en vidéo : l'autre en grand, soi en vignette. Groupe : grille de 2 colonnes qui défile s'il y a du monde.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Room, RoomEvent, Track } from "livekit-client";
import { Mic, MicOff, Video, VideoOff, SwitchCamera, PhoneOff } from "lucide-react";
import Avatar from "@/components/messages/Avatar";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { useBackHandler } from "@/hooks/useBackHandler";
import { quitterAppel, chrono } from "@/lib/appels";
import { sonnerieSortante, arreterSonnerie } from "@/lib/sonnerie";

const EVENEMENTS = [
  RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackSubscribed,
  RoomEvent.TrackUnsubscribed, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished,
  RoomEvent.LocalTrackUnpublished, RoomEvent.ActiveSpeakersChanged,
];

function Tuile({ p, local, grand, miroir, nom, photo }) {
  const videoRef = useRef(null);
  const cam = p.getTrackPublication(Track.Source.Camera);
  const video = cam && !cam.isMuted ? cam.track : null;
  const mic = p.getTrackPublication(Track.Source.Microphone);
  const muet = !mic || mic.isMuted;
  useEffect(() => {
    const el = videoRef.current;
    if (!video || !el) return undefined;
    video.attach(el);
    return () => { video.detach(el); };
  }, [video]);
  return (
    <div className={`relative overflow-hidden bg-neutral-800 ${grand ? "w-full h-full" : "rounded-2xl aspect-[3/4]"} ${p.isSpeaking && !grand ? "ring-2 ring-emerald-400" : ""}`}>
      {video ? (
        <video ref={videoRef} autoPlay playsInline muted={local} className={`w-full h-full object-cover ${miroir ? "-scale-x-100" : ""}`} />
      ) : (
        <div className="w-full h-full grid place-items-center">
          <Avatar name={nom} src={photo} size={grand ? 96 : 64} />
        </div>
      )}
      {!grand && (
        <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center gap-1 text-[11px] font-semibold text-white">
          <span className="truncate rounded-full bg-black/45 px-2 py-0.5">{local ? "Moi" : nom}</span>
          {muet && <MicOff className="h-3.5 w-3.5 shrink-0" aria-label="Micro coupé" />}
        </div>
      )}
    </div>
  );
}

// Voix d'une personne : toujours jouée, que sa vignette (vidéo) soit affichée ou non.
function Voix({ p }) {
  const ref = useRef(null);
  const mic = p.getTrackPublication(Track.Source.Microphone);
  const piste = mic ? mic.track : null;
  useEffect(() => {
    const el = ref.current;
    if (!piste || !el) return undefined;
    piste.attach(el);
    return () => { piste.detach(el); };
  }, [piste]);
  return <audio ref={ref} autoPlay />;
}

function Bouton({ onClick, actif = true, rouge, label, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`h-14 w-14 rounded-full grid place-items-center transition active:scale-95 ${rouge ? "bg-red-600" : actif ? "bg-white/15" : "bg-white text-neutral-900"}`}
    >
      {children}
    </button>
  );
}

export default function AppelEcran({ session, user, sortant, titre, onFin }) {
  const { appel } = session;
  const { nameOf, avatarOf } = useMemberDirectory();
  const [room] = useState(() => new Room({ adaptiveStream: true, dynacast: true }));
  const [, setVersion] = useState(0);
  const [erreur, setErreur] = useState("");
  const [micro, setMicro] = useState(true);
  const [camera, setCamera] = useState(appel.type === "video");
  const [face, setFace] = useState("user");
  const [debut, setDebut] = useState(null);
  const [, setTic] = useState(0);
  const fini = useRef(false);
  const connecte = useRef(false);

  const raccrocher = useRef(null);
  raccrocher.current = () => {
    if (fini.current) return;
    fini.current = true;
    arreterSonnerie();
    quitterAppel(appel.id);
    room.disconnect();
    onFin();
  };
  useBackHandler(true, () => raccrocher.current());

  useEffect(() => {
    const maj = () => setVersion((v) => v + 1);
    EVENEMENTS.forEach((ev) => room.on(ev, maj));
    room.on(RoomEvent.ParticipantConnected, () => { arreterSonnerie(); setDebut((d) => d || Date.now()); });
    // 1 à 1 : l'autre a raccroché.
    room.on(RoomEvent.ParticipantDisconnected, () => {
      if (!appel.groupe && room.remoteParticipants.size === 0) raccrocher.current();
    });
    // Déconnexion après une vraie connexion (réseau perdu, serveur) : fin de l'appel. Échec de la première
    // connexion : l'erreur reste affichée, on raccroche avec le bouton rouge.
    room.on(RoomEvent.Disconnected, () => { if (connecte.current) raccrocher.current(); });
    let verrou = null;
    (async () => {
      try {
        await room.connect(session.url, session.token);
        connecte.current = true;
      } catch {
        setErreur("Connexion à l'appel impossible. Vérifiez Internet et réessayez.");
        return;
      }
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
      } catch {
        setMicro(false);
        setErreur("Micro refusé : autorisez-le dans les réglages du téléphone.");
      }
      if (appel.type === "video") {
        try { await room.localParticipant.setCameraEnabled(true, { facingMode: "user" }); } catch { setCamera(false); }
      }
      await room.startAudio().catch(() => {});
      if (room.remoteParticipants.size > 0) setDebut(Date.now());
      else if (sortant) sonnerieSortante();
      try { verrou = await navigator.wakeLock?.request("screen"); } catch { /* écran peut s'éteindre */ }
      maj();
    })();
    const t = setInterval(() => setTic((x) => x + 1), 1000);
    return () => {
      clearInterval(t);
      arreterSonnerie();
      verrou?.release?.().catch(() => {});
      room.removeAllListeners();
      room.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const basculerMicro = async () => {
    const v = !micro;
    try { await room.localParticipant.setMicrophoneEnabled(v); setMicro(v); } catch { /* refusé */ }
  };
  const basculerCamera = async () => {
    const v = !camera;
    try { await room.localParticipant.setCameraEnabled(v, { facingMode: face }); setCamera(v); } catch { /* refusé */ }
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
  const videoQuelquePart = camera || autres.some((p) => {
    const c = p.getTrackPublication(Track.Source.Camera);
    return c && !c.isMuted;
  });
  const enTete = debut ? chrono((Date.now() - debut) / 1000) : sortant ? "Ça sonne…" : "Connexion…";
  const unAUn = !appel.groupe && autres.length <= 1;

  let contenu;
  if (unAUn && autres.length === 1 && videoQuelquePart) {
    contenu = (
      <div className="relative flex-1 min-h-0">
        <Tuile p={autres[0]} grand nom={nomDe(autres[0])} photo={photoDe(autres[0])} />
        <div className="absolute top-3 right-3 w-28">
          <Tuile p={moi} local miroir={face === "user"} nom="Moi" />
        </div>
      </div>
    );
  } else if (unAUn) {
    const autreId = autres[0]?.identity || (appel.participant_ids || []).find((id) => id !== user.id);
    contenu = (
      <div className="flex-1 grid place-items-center">
        <div className="text-center">
          <div className="inline-block"><Avatar name={nameOf(autreId, titre)} src={avatarOf(autreId)} size={110} /></div>
          <div className="mt-4 text-xl font-bold">{titre || nameOf(autreId)}</div>
          <div className="mt-1 text-sm text-white/60">{enTete}</div>
        </div>
        {camera && <div className="absolute top-20 right-3 w-28"><Tuile p={moi} local miroir={face === "user"} nom="Moi" /></div>}
      </div>
    );
  } else {
    contenu = (
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">
        <div className="grid grid-cols-2 gap-2">
          {autres.map((p) => <Tuile key={p.identity} p={p} nom={nomDe(p)} photo={photoDe(p)} />)}
          <Tuile p={moi} local miroir={face === "user"} nom="Moi" />
        </div>
      </div>
    );
  }


  return createPortal(
    <div className="fixed inset-0 z-[100] bg-neutral-900 text-white flex flex-col" style={{ paddingTop: "var(--sa-top)", paddingBottom: "var(--sa-bottom, 0px)" }}>
      <div className="px-4 py-3 flex items-center justify-between text-sm">
        <span className="font-semibold truncate">{titre || (appel.type === "video" ? "Appel vidéo" : "Appel vocal")}</span>
        <span className="text-white/70 tabular-nums shrink-0 ml-3">{appel.groupe ? `${autres.length + 1} · ` : ""}{enTete}</span>
      </div>
      {erreur && <div className="mx-4 mb-2 rounded-xl bg-red-600/80 px-3 py-2 text-sm">{erreur}</div>}
      {contenu}
      {autres.map((p) => <Voix key={`voix-${p.identity}`} p={p} />)}
      <div className="flex items-center justify-center gap-4 py-5">
        <Bouton onClick={basculerMicro} actif={micro} label={micro ? "Couper le micro" : "Activer le micro"}>
          {micro ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
        </Bouton>
        <Bouton onClick={basculerCamera} actif={camera} label={camera ? "Couper la caméra" : "Activer la caméra"}>
          {camera ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}
        </Bouton>
        {camera && (
          <Bouton onClick={retourner} label="Changer de caméra"><SwitchCamera className="h-6 w-6" /></Bouton>
        )}
        <Bouton onClick={() => raccrocher.current()} rouge label="Raccrocher"><PhoneOff className="h-6 w-6" /></Bouton>
      </div>
    </div>,
    document.body,
  );
}
