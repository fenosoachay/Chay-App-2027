// 1.4.18 — Écran d'appel façon Messenger (audio / vidéo, 1 à 1 et groupes), avec LiveKit (rtc.chay.fr).
// - fond flouté avec la photo de l'autre, ondes pendant la sonnerie, chrono, « Reconnexion… » ;
// - son : activé au premier toucher si le téléphone l'a bloqué, haut-parleur / écouteur sur Android ;
// - bouton retour ou ⌄ : l'appel est RÉDUIT en bulle (jamais raccroché par erreur) ;
// - fin : « Appel terminé », ou « Pas de réponse » / « … n'est pas disponible » / « … est occupé » avec Rappeler ;
// - 2e appel pendant un appel : bandeau « Appel en attente » (Refuser / Raccrocher et répondre).
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Room, RoomEvent, Track } from "livekit-client";
import { ChevronDown, Mic, MicOff, PhoneOff, RefreshCw, SwitchCamera, Video, VideoOff, Volume2, VolumeX, Phone, MessageCircle, X } from "lucide-react";
import Avatar from "@/components/messages/Avatar";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { useBackHandler } from "@/hooks/useBackHandler";
import { quitterAppel, chrono } from "@/lib/appels";
import { sonnerieSortante, arreterSonnerie, sonConnecte, sonFin, sonOccupe } from "@/lib/sonnerie";
import { audioNatif, debutAudioAppel, finAudioAppel, hautParleurAppel } from "@/lib/appelAudio";

const EVENEMENTS = [
  RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackSubscribed,
  RoomEvent.TrackUnsubscribed, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished,
  RoomEvent.LocalTrackUnpublished, RoomEvent.ActiveSpeakersChanged,
];
const FINS_SANS_REPONSE = { manque: "Pas de réponse", refuse: "n'est pas disponible", occupe: "est déjà en appel" };

function Tuile({ p, local, grand, miroir, nom, photo }) {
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
    <div className={`relative overflow-hidden bg-neutral-800/80 ${grand ? "h-full w-full" : "aspect-[3/4] rounded-2xl"} ${p.isSpeaking && !grand ? "ring-2 ring-emerald-400" : ""}`}>
      {video ? (
        <video ref={ref} autoPlay playsInline muted className={`h-full w-full object-cover ${miroir ? "-scale-x-100" : ""}`} />
      ) : (
        <div className="grid h-full w-full place-items-center"><Avatar name={nom} src={photo} size={grand ? 96 : 60} /></div>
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
    el.play?.().catch(() => {});
    return () => { piste.detach(el); };
  }, [piste]);
  return <audio ref={ref} autoPlay />;
}

function Rond({ onClick, actif = true, rouge, vert, label, children, grand }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={`${grand ? "h-16 w-16" : "h-14 w-14"} grid place-items-center rounded-full transition active:scale-90 ${rouge ? "bg-[#E5383B] text-white" : vert ? "bg-[#2BB673] text-white" : actif ? "bg-white/15 text-white backdrop-blur" : "bg-white text-neutral-900"}`}
      >
        {children}
      </button>
      <span className="text-[11px] text-white/75">{label}</span>
    </div>
  );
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
  const [room] = useState(() => new Room({ adaptiveStream: true, dynacast: true }));
  const [, setVersion] = useState(0);
  const [erreur, setErreur] = useState("");
  const [micro, setMicro] = useState(true);
  const [camera, setCamera] = useState(appel.type === "video");
  const [face, setFace] = useState("user");
  const [hp, setHp] = useState(appel.type === "video");
  const [debut, setDebut] = useState(null);
  const [reconnexion, setReconnexion] = useState(false);
  const [sonBloque, setSonBloque] = useState(false);
  const [reduit, setReduit] = useState(false);
  const [fin, setFin] = useState(null); // null | "termine" | "manque" | "refuse" | "occupe"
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
    finAudioAppel();
    if (statut === "termine") sonFin(); else sonOccupe();
    setFin(statut);
    if (statut === "termine") setTimeout(() => onFin(), 1100);
  };
  const raccrocher = () => { if (!fini.current) quitterAppel(appel.id); fermer.current("termine"); };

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
      setDebut((d) => d || Date.now());
    });
    room.on(RoomEvent.ParticipantDisconnected, () => {
      if (!appel.groupe && room.remoteParticipants.size === 0) raccrocher();
    });
    room.on(RoomEvent.AudioPlaybackStatusChanged, () => setSonBloque(!room.canPlaybackAudio));
    room.on(RoomEvent.Reconnecting, () => setReconnexion(true));
    room.on(RoomEvent.Reconnected, () => setReconnexion(false));
    let connecte = false;
    room.on(RoomEvent.Disconnected, () => { if (connecte) fermer.current("termine"); });
    let verrou = null;
    (async () => {
      try {
        await room.connect(session.url, session.token);
        connecte = true;
      } catch {
        setErreur("Connexion à l'appel impossible. Vérifiez Internet et réessayez.");
        return;
      }
      await debutAudioAppel(appel.type === "video");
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
      setSonBloque(!room.canPlaybackAudio);
      if (room.remoteParticipants.size > 0) { aEuQuelquUn.current = true; setDebut(Date.now()); sonConnecte(); }
      else if (session.sortant) sonnerieSortante();
      try { verrou = await navigator.wakeLock?.request("screen"); } catch { /* l'écran peut s'éteindre */ }
      maj();
    })();
    const t = setInterval(() => setTic((x) => x + 1), 1000);
    return () => {
      clearInterval(t);
      arreterSonnerie();
      verrou?.release?.().catch(() => {});
      room.removeAllListeners();
      room.disconnect();
      finAudioAppel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tout toucher débloque le son si le téléphone l'avait bloqué (lecture automatique refusée).
  const debloquer = () => { if (!room.canPlaybackAudio) room.startAudio().then(() => setSonBloque(!room.canPlaybackAudio)).catch(() => {}); };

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
  const basculerHp = () => { const v = !hp; setHp(v); hautParleurAppel(v); };

  const autres = [...room.remoteParticipants.values()];
  const nomDe = (p) => nameOf(p.identity, p.name);
  const photoDe = (p) => avatarOf(p.identity, p.name);
  const moi = room.localParticipant;
  const videoAutre = autres.find((p) => { const c = p.getTrackPublication(Track.Source.Camera); return c && !c.isMuted; });
  const autreMuet = autres.length === 1 && (() => { const m = autres[0].getTrackPublication(Track.Source.Microphone); return m && m.isMuted; })();
  const sonne = !debut && !fin && session.sortant;
  const statut = fin ? "" : reconnexion ? "Reconnexion…" : debut ? chrono((Date.now() - debut) / 1000)
    : session.occupe ? "En ligne sur un autre appel…" : session.sortant ? "Sonnerie…" : "Connexion…";
  const unAUn = !appel.groupe && autres.length <= 1;

  // ── Bulle (appel réduit) ──
  if (reduit && !fin) {
    return createPortal(
      <button
        type="button"
        onClick={() => setReduit(false)}
        aria-label="Revenir à l'appel"
        className="chay-bulle-appel fixed bottom-24 right-4 z-[100] h-32 w-24 overflow-hidden rounded-2xl bg-neutral-900 text-white shadow-2xl ring-2 ring-[#2BB673]"
      >
        {videoAutre ? <Tuile p={videoAutre} grand nom={nomDe(videoAutre)} /> : <div className="grid h-full place-items-center"><Avatar name={nomAutre} src={photoAutre} size={52} /></div>}
        <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-[11px] font-semibold tabular-nums">{statut}</span>
        {autres.map((p) => <Voix key={`voix-${p.identity}`} p={p} />)}
      </button>,
      document.body,
    );
  }

  let centre;
  if (fin && fin !== "termine") {
    const texte = fin === "manque" ? FINS_SANS_REPONSE.manque : `${nomAutre} ${FINS_SANS_REPONSE[fin]}`;
    centre = (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <Avatar name={nomAutre} src={photoAutre} size={110} />
        <div className="mt-5 text-2xl font-bold">{nomAutre}</div>
        <div className="mt-2 text-base text-white/75">{texte}</div>
      </div>
    );
  } else if (unAUn && videoAutre && !fin) {
    centre = (
      <div className="absolute inset-0">
        <Tuile p={videoAutre} grand nom={nomDe(videoAutre)} photo={photoDe(videoAutre)} />
        {camera && <div className="absolute right-3 top-[calc(var(--sa-top)+4.5rem)] w-28 overflow-hidden rounded-2xl shadow-xl"><Tuile p={moi} local miroir={face === "user"} nom="Moi" /></div>}
      </div>
    );
  } else if (unAUn || fin) {
    centre = (
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Ondes actives={sonne}><Avatar name={nomAutre} src={photoAutre} size={120} /></Ondes>
        <div className="mt-6 text-[26px] font-bold leading-tight">{nomAutre}</div>
        <div className="mt-1.5 text-[15px] tabular-nums text-white/75">{fin === "termine" ? "Appel terminé" : statut}</div>
        {autreMuet && !fin && <div className="mt-2 inline-flex items-center gap-1 text-xs text-white/70"><MicOff className="h-3.5 w-3.5" /> Micro coupé</div>}
        {camera && !fin && <div className="absolute right-3 top-[calc(var(--sa-top)+4.5rem)] w-28 overflow-hidden rounded-2xl shadow-xl"><Tuile p={moi} local miroir={face === "user"} nom="Moi" /></div>}
      </div>
    );
  } else {
    centre = (
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2">
        <div className="grid grid-cols-2 gap-2">
          {autres.map((p) => <Tuile key={p.identity} p={p} nom={nomDe(p)} photo={photoDe(p)} />)}
          <Tuile p={moi} local miroir={face === "user"} nom="Moi" />
        </div>
      </div>
    );
  }

  const enVideoPleine = unAUn && videoAutre && !fin;

  return createPortal(
    <div className="chay-appel-entree fixed inset-0 z-[100] flex flex-col overflow-hidden bg-[#121019] text-white" onPointerDown={debloquer}>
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
        {fin && fin !== "termine" ? (
          <div className="flex items-start justify-center gap-6">
            <Rond onClick={onFin} label="Fermer"><X className="h-6 w-6" /></Rond>
            <Rond onClick={() => onFin("message")} label="Message"><MessageCircle className="h-6 w-6" /></Rond>
            <Rond vert onClick={() => onRappeler(appel.type)} label="Rappeler">{appel.type === "video" ? <Video className="h-6 w-6" /> : <Phone className="h-6 w-6" />}</Rond>
          </div>
        ) : !fin ? (
          <div className="mx-auto flex max-w-sm items-start justify-between gap-1 rounded-[2rem] bg-black/25 px-3 py-3 backdrop-blur-md">
            <Rond onClick={basculerCamera} actif={camera} label={camera ? "Caméra" : "Caméra"}>{camera ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}</Rond>
            {camera
              ? <Rond onClick={retourner} label="Retourner"><SwitchCamera className="h-6 w-6" /></Rond>
              : audioNatif() && <Rond onClick={basculerHp} actif={!hp} label="Haut-parleur">{hp ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}</Rond>}
            <Rond onClick={basculerMicro} actif={micro} label={micro ? "Micro" : "Muet"}>{micro ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}</Rond>
            <Rond rouge onClick={raccrocher} label="Raccrocher"><PhoneOff className="h-6 w-6" /></Rond>
          </div>
        ) : (
          <div className="h-16" />
        )}
        {reconnexion && !fin && <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-white/75"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Reconnexion…</div>}
      </div>
      {autres.map((p) => <Voix key={`voix-${p.identity}`} p={p} />)}
    </div>,
    document.body,
  );
}
