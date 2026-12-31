import React, { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, FileText, File as FichierIcone, Film, Music, Pause, Play } from "lucide-react";
import { formatBytes } from "@/lib/upload";
import { formatDuree, ondeDe } from "@/lib/piecesJointes";
import { openExternal } from "@/lib/openExternal";
import { copierPhoto, enregistrerPhotoGalerie, enregistrerVideoGalerie } from "@/lib/galerieMessages";
import { toast } from "@/components/ui/use-toast";

// Pièces jointes des messages (1.3.35) : message vocal et audio (lecteur avec onde, vitesse 1× / 1,5× / 2×),
// vidéo (lecture dans la bulle), photo, document et fichier (ouvrir / télécharger).

/** Un seul audio à la fois : en lancer un met les autres en pause. */
let enCours = null;

export function LecteurVocal({ pj, mine, graine }) {
  const audio = useRef(null);
  const [lecture, setLecture] = useState(false);
  const [temps, setTemps] = useState(0);
  const [duree, setDuree] = useState(Number(pj.duree) || 0);
  const [vitesse, setVitesse] = useState(1);
  const onde = useMemo(() => ondeDe(graine || pj.url, 30), [graine, pj.url]);

  useEffect(() => () => { if (enCours === audio.current) enCours = null; }, []);

  const basculer = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      if (enCours && enCours !== a) enCours.pause();
      enCours = a;
      a.playbackRate = vitesse;
      a.play().catch(() => setLecture(false));
    } else a.pause();
  };
  const changerVitesse = () => {
    const v = vitesse === 1 ? 1.5 : vitesse === 1.5 ? 2 : 1;
    setVitesse(v);
    if (audio.current) audio.current.playbackRate = v;
  };
  const chercher = (e) => {
    const a = audio.current;
    if (!a || !duree) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(duree, ((e.clientX - r.left) / r.width) * duree));
    setTemps(a.currentTime);
  };
  const part = duree ? Math.min(1, temps / duree) : 0;
  const fort = mine ? "#ffffff" : "hsl(var(--primary))";
  const pale = mine ? "rgba(255,255,255,0.4)" : "hsl(var(--foreground) / 0.22)";

  return (
    <div className="flex w-[15.5rem] max-w-full items-center gap-2.5 py-0.5">
      <audio
        ref={audio}
        src={pj.url}
        preload="metadata"
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDuree(d); }}
        onTimeUpdate={(e) => setTemps(e.currentTarget.currentTime)}
        onPlay={() => setLecture(true)}
        onPause={() => setLecture(false)}
        onEnded={(e) => { setLecture(false); setTemps(0); e.currentTarget.currentTime = 0; }}
      />
      <button
        type="button"
        onClick={basculer}
        aria-label={lecture ? "Pause" : pj.genre === "vocal" ? "Écouter le message vocal" : "Écouter"}
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition active:scale-90 ${mine ? "bg-white text-primary" : "bg-primary text-primary-foreground"}`}
      >
        {lecture ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="ml-0.5 h-4 w-4" fill="currentColor" />}
      </button>
      <div className="min-w-0 flex-1">
        {pj.genre === "audio" && <div className={`mb-0.5 truncate text-xs font-semibold ${mine ? "text-white/90" : "text-foreground/75"}`}>{pj.nom}</div>}
        <button type="button" onClick={chercher} className="flex h-7 w-full items-center gap-[2px]" aria-label="Avancer dans l'audio">
          {onde.map((h, i) => {
            const passe = (i + 0.5) / onde.length <= part;
            const ici = lecture && Math.abs((i + 0.5) / onde.length - part) < 0.05;
            return (
              <span
                key={i}
                className="w-[3px] flex-1 rounded-full transition-colors duration-150"
                style={{
                  height: `${Math.round(h * 100)}%`, background: passe ? fort : pale,
                  animation: ici ? "chay-onde .5s ease-in-out infinite" : undefined, transformOrigin: "50% 50%",
                }}
              />
            );
          })}
        </button>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <span className={`text-[0.75rem] tabular-nums ${mine ? "text-white/85" : "text-foreground/55"}`}>{formatDuree(lecture || temps ? temps : duree)}</span>
        <button type="button" onClick={changerVitesse} className={`rounded-full px-1.5 text-[0.75rem] font-bold ${mine ? "bg-white/20 text-white" : "bg-muted text-foreground/70"}`} aria-label={`Vitesse ${vitesse}×`}>
          {String(vitesse).replace(".", ",")}×
        </button>
      </div>
    </div>
  );
}

function CarteFichier({ pj, mine }) {
  const Icone = pj.genre === "document" ? FileText : pj.genre === "audio" ? Music : FichierIcone;
  const ext = (/\.([a-z0-9]{1,5})$/i.exec(pj.nom || "") || [])[1]?.toUpperCase();
  return (
    <a
      href={pj.url}
      target="_blank"
      rel="noopener noreferrer"
      download={pj.nom}
     
      className={`flex w-[15.5rem] max-w-full items-center gap-3 py-0.5 ${mine ? "text-white" : "text-foreground"}`}
      aria-label={`Ouvrir ${pj.nom}`}
    >
      <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl ${mine ? "bg-white/20" : "bg-primary/15 text-primary"}`}>
        <Icone className="h-5 w-5" />
        {ext && <span className={`absolute -bottom-1 rounded px-1 text-[0.625rem] font-extrabold ${mine ? "bg-white text-primary" : "bg-primary text-primary-foreground"}`}>{ext}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{pj.nom}</span>
        <span className={`block text-[0.75rem] ${mine ? "text-white/75" : "text-foreground/50"}`}>{formatBytes(pj.taille || 0)}</span>
      </span>
      <Download className={`h-4 w-4 shrink-0 ${mine ? "text-white/80" : "text-foreground/45"}`} />
    </a>
  );
}

// Décembre 2026 : les vidéos des messages ne se lisaient pas (lecteur intégré de la WebView : formats des
// téléphones, HEVC ou .mov, souvent refusés). Dans la bulle : une image de la vidéo et un grand bouton Lecture ;
// toucher ouvre le lecteur vidéo de l'app (ExoPlayer sur Android : bien plus de formats, plein écran).
// Décembre 2026 : comme Messenger, la vidéo se lit DANS la bulle (plus dans le lecteur des films). Une vidéo que
// le téléphone ne sait pas décoder (ex. iPhone HDR : HEVC 10 bits HLG) affiche une carte claire avec
// « Ouvrir avec une autre application » et « Télécharger » au lieu d'une erreur technique.
// 1.4.34 : « Télécharger » enregistre la vidéo dans la galerie du téléphone, avec un message quand c'est fait.
function BoutonTelechargerVideo({ pj, className = "", texte = false }) {
  const [enCours, setEnCours] = useState(false);
  const telecharger = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (enCours) return;
    setEnCours(true);
    toast({ title: "Téléchargement de la vidéo…", description: "Elle arrivera dans la galerie." });
    try {
      const ou = await enregistrerVideoGalerie(pj.url, pj.nom || "video.mp4");
      toast({ title: ou === "galerie" ? "Vidéo enregistrée dans la galerie" : "Téléchargement lancé", description: ou === "galerie" ? "Retrouvez-la dans la galerie, dossier « Chay »." : undefined });
    } catch (err) {
      toast({ title: "Téléchargement impossible", description: err?.message || "Réessayez dans un instant.", variant: "destructive" });
    } finally {
      setEnCours(false);
    }
  };
  return (
    <button type="button" onClick={telecharger} disabled={enCours} className={className} aria-label="Télécharger la vidéo dans la galerie">
      <Download className={`h-4 w-4 ${enCours ? "animate-pulse" : ""}`} aria-hidden="true" />{texte ? " Télécharger" : null}
    </button>
  );
}

function VideoMessage({ pj, date }) {
  const video = useRef(null);
  const [lecture, setLecture] = useState(false);
  const [apercu, setApercu] = useState(true);
  const [illisible, setIllisible] = useState(false);
  const [ratio, setRatio] = useState(null);

  useEffect(() => () => { if (enCours === video.current) enCours = null; }, []);

  const lancer = () => {
    setLecture(true);
    requestAnimationFrame(() => {
      const v = video.current;
      if (!v) return;
      if (enCours && enCours !== v) enCours.pause?.();
      enCours = v;
      v.play?.().catch(() => {});
    });
  };
  const surMeta = (e) => {
    const { videoWidth: w, videoHeight: h } = e.currentTarget;
    if (w > 0 && h > 0) setRatio(w / h);
  };
  const surErreur = () => { if (lecture) setIllisible(true); else setApercu(false); };
  const cadre = { aspectRatio: ratio ? String(Math.min(Math.max(ratio, 0.56), 1.78)) : "4 / 3" };

  // 1.4.6 : le serveur convertit les vidéos (conversion_video.pb.js) ; en attendant, « en préparation ».
  const recente = Date.now() - (Date.parse(String(date || "").replace(" ", "T")) || 0) < 7 * 24 * 3600 * 1000;
  const preparation = pj.conversion === "en_cours" || (!pj.conversion && recente);
  if (illisible) {
    return (
      <div className="w-[15.5rem] max-w-full rounded-[10px] bg-gradient-to-br from-[#1e1640] to-[#0e0c22] p-4 text-white">
        <Film className="h-8 w-8 text-white/60" aria-hidden="true" />
        {preparation ? (
          <>
            <p className="mt-2 text-sm font-bold">Vidéo en préparation</p>
            <p className="mt-1 text-xs text-white/70">Elle est convertie pour se lire sur tous les téléphones. Elle se relancera toute seule dans un instant.</p>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm font-bold">Vidéo non lisible sur ce téléphone</p>
            <p className="mt-1 text-xs text-white/70">Son format (souvent une vidéo HDR d'iPhone) n'est pas pris en charge par ce téléphone.</p>
          </>
        )}
        <div className="mt-3 flex flex-col gap-2">
          <button type="button" onClick={() => openExternal(pj.url).catch(() => {})} className="rounded-full bg-white px-3 py-2 text-xs font-bold text-black">
            Ouvrir avec une autre application
          </button>
          <BoutonTelechargerVideo pj={pj} texte className="flex items-center justify-center gap-1.5 rounded-full border border-white/30 px-3 py-2 text-xs font-bold" />
        </div>
      </div>
    );
  }

  if (lecture) {
    return (
      <div className="relative w-[15.5rem] max-w-full overflow-hidden rounded-[10px] bg-black" style={cadre}>
        <BoutonTelechargerVideo pj={pj} className="absolute right-1.5 top-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white" />
        <video
          ref={video}
          src={pj.url}
          controls
          autoPlay
          playsInline
          preload="auto"
          onLoadedMetadata={surMeta}
          onPlay={(e) => { if (enCours && enCours !== e.currentTarget) enCours.pause?.(); enCours = e.currentTarget; }}
          onError={surErreur}
          className="h-full w-full bg-black object-contain"
        />
      </div>
    );
  }

  return (
    <div className="relative w-[15.5rem] max-w-full">
    <BoutonTelechargerVideo pj={pj} className="absolute right-1.5 top-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white" />
    <button
      type="button"
      onClick={lancer}
      className="relative block w-[15.5rem] max-w-full overflow-hidden rounded-[10px] bg-black"
      style={cadre}
      aria-label="Lire la vidéo"
    >
      {apercu ? (
        <video
          src={`${pj.url}#t=0.5`}
          muted
          playsInline
          preload="metadata"
          onLoadedMetadata={surMeta}
          onError={surErreur}
          className="pointer-events-none h-full w-full object-cover"
          aria-hidden="true"
        />
      ) : (
        <span className="grid h-full w-full place-items-center bg-gradient-to-br from-[#1e1640] to-[#0e0c22]">
          <Film className="h-10 w-10 text-white/40" aria-hidden="true" />
        </span>
      )}
      <span className="absolute inset-0 grid place-items-center bg-black/25">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-white/90 text-black shadow-lg">
          <Play className="ml-0.5 h-6 w-6" fill="currentColor" />
        </span>
      </span>
      {Number(pj.duree) > 0 && (
        <span className="absolute bottom-1.5 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[0.75rem] font-semibold text-white">{formatDuree(pj.duree)}</span>
      )}
    </button>
    </div>
  );
}

// 1.4.36 : photo d'un message : « Copier » et « Télécharger » (dans la galerie) en un toucher.
function BoutonsPhoto({ pj }) {
  const [occupe, setOccupe] = useState("");
  const agir = async (e, quoi) => {
    e.stopPropagation();
    e.preventDefault();
    if (occupe) return;
    setOccupe(quoi);
    try {
      if (quoi === "copier") {
        const r = await copierPhoto(pj.url);
        toast({ title: r === "image" ? "Photo copiée" : "Lien de la photo copié", description: r === "image" ? "Collez-la où vous voulez." : undefined });
      } else {
        const r = await enregistrerPhotoGalerie(pj.url, pj.nom || "photo.jpg");
        toast({ title: r === "galerie" ? "Photo enregistrée dans la galerie" : "Téléchargement lancé", description: r === "galerie" ? "Retrouvez-la dans la galerie, dossier « Chay »." : undefined });
      }
    } catch (err) {
      toast({ title: quoi === "copier" ? "Copie impossible" : "Téléchargement impossible", description: err?.message || "Réessayez dans un instant.", variant: "destructive" });
    } finally {
      setOccupe("");
    }
  };
  const cls = "grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white";
  return (
    <div className="absolute right-1.5 top-1.5 z-10 flex gap-1.5">
      <button type="button" onClick={(e) => agir(e, "copier")} disabled={Boolean(occupe)} className={cls} aria-label="Copier la photo">
        <Copy className={`h-4 w-4 ${occupe === "copier" ? "animate-pulse" : ""}`} aria-hidden="true" />
      </button>
      <button type="button" onClick={(e) => agir(e, "telecharger")} disabled={Boolean(occupe)} className={cls} aria-label="Télécharger la photo dans la galerie">
        <Download className={`h-4 w-4 ${occupe === "telecharger" ? "animate-pulse" : ""}`} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function PieceJointeBulle({ pj, mine, graine, date, onVoirPhoto }) {
  if (!pj?.url) return null;
  if (pj.genre === "vocal" || pj.genre === "audio") return <LecteurVocal pj={pj} mine={mine} graine={graine} />;
  if (pj.genre === "video") return <VideoMessage key={pj.url} pj={pj} date={date} />; // nouvelle adresse (vidéo convertie) : relue
  if (pj.genre === "image") {
    return (
      <div className="relative w-[15rem] max-w-full">
        <button type="button" onClick={() => onVoirPhoto?.(pj.url)} className="block overflow-hidden rounded-[10px]" aria-label="Agrandir la photo">
          <img src={pj.url} alt="" loading="lazy" className="block max-h-72 w-[15rem] max-w-full object-cover" />
        </button>
        <BoutonsPhoto pj={pj} />
      </div>
    );
  }
  return <CarteFichier pj={pj} mine={mine} />;
}
