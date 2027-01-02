import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useCibleMedia } from "@/lib/cibleMedia";
import ChargementChay from "@/components/ChargementChay";
import { useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  Play,
  Pause,
  Star,
  Lock,
  Unlock,
  Headphones,
  Search,
  X,
  Music,
} from "lucide-react";
import { chercherMedia } from "@/lib/rechercheMedia";
import AffichesFilms from "@/components/media/AffichesFilms";
import PlaylistCover from "@/components/media/PlaylistCover";
import ClassementMusique from "@/components/media/ClassementMusique";
import { classerMusiques } from "@/lib/classementMusique";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { formatVues } from "@/lib/vues";
import { useCompteur } from "@/hooks/useCompteurVues";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { filePlaylist } from "@/lib/fileLecture";
import InterrupteurNonStop from "@/components/media/InterrupteurNonStop";
import ListeTriable from "@/components/media/ListeTriable";
import GrillePlaylists from "@/components/media/GrillePlaylists";
import { arbrePlaylists, liensDe, noeudPlaylist, rangOrdre, remplacerSous } from "@/lib/playlistsArbre";
import { requestOpenAudioPlayer } from "@/lib/playerUi";
import Description from "@/components/media/Description";
import VideosVerticales from "@/components/media/VideosVerticales";
import { estVerticale } from "@/lib/affichagePlaylist";
import BadgeAudience from "@/components/media/BadgeAudience";
import { useBackHandler } from "@/hooks/useBackHandler";

// Entité d'où vient la description d'un titre (champ « Description » de l'admin), par section.
// 1.4.8 : aussi la musique (champ MusicTrack.description ajouté par la migration 1.4.8).
const ENTITE_DESCRIPTION = { music: "MusicTrack", films: "Video", enfants: "VideoEnfant", sermons: "Sermon" };

/** Compteur discret (écoutes ou vues) d'un titre : PlaylistTrack.listen_count, mis à jour pendant la session. */
function CompteurPiste({ piste, unite, Icone }) {
  const n = useCompteur({ type: "piste", id: piste.track_id }, piste.listen_count);
  const texte = formatVues(n, unite) || `0 ${unite}`; // tous les contenus ont un compteur, même à 0
  return (
    <span className="inline-flex items-center gap-1 text-[0.75rem] font-semibold text-foreground/70 bg-foreground/[0.07] px-2 py-0.5 rounded-full">
      {Icone && <Icone className="h-3 w-3" aria-hidden="true" />}
      {texte}
    </span>
  );
}

function LockToggle({ locked, onToggle }) {
  return (
    <button
      onClick={onToggle}
      title={locked ? "Déverrouiller pour réorganiser" : "Verrouiller l'ordre"}
      aria-label={locked ? "Déverrouiller pour réorganiser" : "Verrouiller l'ordre"}
      aria-pressed={!locked}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
        locked
          ? "border-border bg-card text-muted-foreground hover:bg-muted"
          : "border-primary bg-primary/10 text-primary hover:bg-primary/20"
      }`}
    >
      {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
    </button>
  );
}

// 1.4.32 : miniature d'un résultat de recherche ; sans image (ou image cassée) : note de musique sur le dégradé de
// l'app, pas « Image indisponible ».
function MiniatureResultat({ url }) {
  const [cassee, setCassee] = useState(false);
  useEffect(() => setCassee(false), [url]);
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-muted">
      {url && !cassee
        ? <img src={url} alt="" loading="lazy" onError={() => setCassee(true)} className="h-full w-full object-cover" />
        : <span className="grid h-full w-full place-items-center brand-gradient"><Music className="h-5 w-5 text-white/90" /></span>}
    </span>
  );
}

export default function PlaylistCategoryView({
  category,
  kind = "audio",
  playlists = [],
  playlistTracks = [],
  currentTrack,
  isPlaying,
  playQueue,
  toggle,
  isAdmin,
  onToggleFavorite,
  isFavorite,
  favoriteCategory,
  intro = "", // phrase sous l'en-tête : seulement si la section en donne une (Vidéo)
}) {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(null);
  // Section > Playlist (parent, grille de ses sous-playlists) > Sous-playlist (open, ses contenus).
  const [parent, setParent] = useState(null);
  const [targetUnavailable, setTargetUnavailable] = useState(false);
  const { enCours: cibleEnCours } = useCibleMedia(); // 1.4.35 : cible encore en chargement (connexion lente)
  const trackNodes = useRef(new Map());
  const targetTrackId = searchParams.get("track");
  const targetPlaylistId = searchParams.get("playlist");

  /* Cadenas réorganisation admin */
  const [playlistsLocked, setPlaylistsLocked] = useState(true);
  const [tracksLocked, setTracksLocked] = useState(true);
  // 1.4.1 : Musique : « Les musiques les plus écoutées » (parmi les titres que ce membre peut écouter), sous les playlists.
  const classement = useMemo(
    () => (category === "music" ? classerMusiques(playlists, playlistTracks) : []),
    [category, playlists, playlistTracks]
  );

  // 1.4.32 : barre de recherche (Musique, Prédication) : playlists et titres.
  const avecRecherche = category === "music" || category === "sermons";
  const [recherche, setRecherche] = useState("");
  const resultats = useMemo(
    // Seulement les playlists de cette section (la liste reçue contient aussi celles des autres sections).
    () => (avecRecherche ? chercherMedia(recherche, playlists.filter((p) => (p.category || "music") === category), playlistTracks) : null),
    [avecRecherche, category, recherche, playlists, playlistTracks]
  );
  const rechercheActive = avecRecherche && recherche.trim().length > 0;

  /* États locaux ordonnables */
  const [orderedPlaylists, setOrderedPlaylists] = useState([]);
  const [orderedTracks, setOrderedTracks] = useState([]);

  const isVideo = kind === "video";
  const { reorderQueue } = useAudioPlayer();

  // Descriptions des titres (vidéos, prédications), affichées seulement quand l'admin les a remplies.
  const [descriptions, setDescriptions] = useState(() => new Map());
  const [datesVideos, setDatesVideos] = useState(() => new Map()); // 1.4.37 : date de publication (« Publié le 01.01.27 · Titre »)
  useEffect(() => {
    const entite = ENTITE_DESCRIPTION[category];
    if (!entite) return undefined;
    let vivant = true;
    base44.entities[entite].list("-created_date", 1000)
      .then((rows) => {
        if (!vivant) return;
        setDescriptions(new Map((rows || []).filter((r) => String(r?.description || "").trim()).map((r) => [r.id, r.description])));
        if (entite === "Video" || entite === "VideoEnfant") setDatesVideos(new Map((rows || []).map((r) => [r.id, r.created_date])));
      })
      .catch(() => {});
    return () => { vivant = false; };
  }, [category]);

  useEffect(() => {
    // Premier niveau seulement : les sous-playlists s'affichent dans leur playlist.
    setOrderedPlaylists(arbrePlaylists(playlists, category));
  }, [playlists, category]);

  useEffect(() => {
    if (!open) {
      setOrderedTracks([]);
      return;
    }
    const filtered = playlistTracks
      .filter((t) => t.playlist_id === open.id)
      .sort((a, b) => rangOrdre(a.order) - rangOrdre(b.order));
    setOrderedTracks(filtered);
  }, [open, playlistTracks]);

  const handleReorderPlaylists = useCallback(
    async (next) => {
      // Premier niveau : les sous-playlists de chaque playlist sont gardées (champ `sous`).
      setOrderedPlaylists(next);
      const results = await Promise.all(
        next.map((p, i) =>
          base44.entities.Playlist.update(p.id, { order: i }).then(
            () => true,
            () => false
          )
        )
      );
      if (results.includes(false)) {
        setOrderedPlaylists(arbrePlaylists(playlists, category));
        toast({
          title: "Réorganisation non enregistrée",
          description: "La mise à jour de l'ordre de certaines playlists a échoué.",
          variant: "destructive",
        });
      }
    },
    [category, playlists, toast]
  );

  /** Ordre des sous-playlists d'une playlist (champ `order` de chaque sous-playlist). */
  const handleReorderSous = useCallback(
    async (parentId, next) => {
      setOrderedPlaylists((list) => remplacerSous(list, parentId, next)); // 1.4.35 : n'importe quel niveau
      const results = await Promise.all(
        next.map((p, i) => base44.entities.Playlist.update(p.id, { order: i }).then(() => true, () => false))
      );
      if (results.includes(false)) {
        setOrderedPlaylists(arbrePlaylists(playlists, category));
        toast({ title: "Réorganisation non enregistrée", variant: "destructive" });
      }
    },
    [category, playlists, toast]
  );

  const handleReorderTracks = useCallback(
    async (next) => {
      setOrderedTracks(next);
      // Lecture en cours dans cette playlist : la file suit le nouvel ordre, sans couper le titre.
      if (!isVideo) reorderQueue(filePlaylist(next, category));
      const results = await Promise.all(
        next.map((t, i) =>
          base44.entities.PlaylistTrack.update(t.id, { order: i }).then(
            () => true,
            () => false
          )
        )
      );
      if (results.includes(false)) {
        setOrderedTracks(
          playlistTracks
            .filter((track) => track.playlist_id === open?.id)
            .sort((a, b) => rangOrdre(a.order) - rangOrdre(b.order))
        );
        toast({
          title: "Réorganisation non enregistrée",
          description: "La mise à jour de l'ordre de certains morceaux a échoué.",
          variant: "destructive",
        });
      }
    },
    [open, playlistTracks, toast, isVideo, reorderQueue, category]
  );


  const cats = orderedPlaylists;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  const tracks = open ? orderedTracks : [];

  useEffect(() => {
    if (!targetTrackId) {
      setTargetUnavailable(false);
      return;
    }

    const target = playlistTracks.find(
      (track) =>
        track.track_id === targetTrackId &&
        (!targetPlaylistId || track.playlist_id === targetPlaylistId)
    );
    const targetPlaylistIdForTrack = targetPlaylistId || target?.playlist_id;
    const targetPlaylist = playlists.find(
      (playlist) => playlist.id === targetPlaylistIdForTrack
    );

    const mediaUrl = isVideo ? target?.video_url : target?.audio_url;
    // 1.4.35 : pas encore chargée (réseau lent) : on attend, logo qui clignote ; pas « plus disponible ».
    if (!target && cibleEnCours) {
      setTargetUnavailable(false);
      return;
    }
    if (
      !target ||
      !targetPlaylist ||
      target.playlist_id !== targetPlaylist.id ||
      (targetPlaylist.category || "music") !== category ||
      !mediaUrl
    ) {
      setOpen(null);
      setTargetUnavailable(true);
      return;
    }

    setTargetUnavailable(false);
    setParent(targetPlaylist.parent_id ? playlists.find((p) => p.id === targetPlaylist.parent_id) || null : null);
    setOpen(targetPlaylist);
  }, [category, isVideo, targetTrackId, targetPlaylistId, playlistTracks, playlists, cibleEnCours]);

  useEffect(() => {
    if (!targetTrackId || !open) return undefined;
    const frame = window.requestAnimationFrame(() => {
      trackNodes.current.get(targetTrackId)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [targetTrackId, open, tracks]);

  const closePlaylist = () => {
    // Retour d'une sous-playlist : grille des sous-playlists de sa playlist.
    if (open?.parent_id && !parent) setParent(playlists.find((p) => p.id === open.parent_id) || null);
    setOpen(null);
    if (targetTrackId || targetPlaylistId) {
      const next = new URLSearchParams(searchParams);
      next.delete("track");
      next.delete("playlist");
      setSearchParams(next, { replace: true });
    }
  };

  // Bouton retour du téléphone : un niveau à la fois (sous-playlist -> playlist -> liste des playlists -> Multimédia).
  // 1.4.35 : 3 niveaux : retour d'un niveau à la fois (sous-sous-playlist -> sous-playlist -> playlist).
  const parentDe = (p) => (p?.parent_id ? noeudPlaylist(orderedPlaylists, p.parent_id) || playlists.find((x) => x.id === p.parent_id) || null : null);
  useBackHandler(Boolean(parent), () => { setOpen(null); setParent(parentDe(parent)); });
  useBackHandler(Boolean(open), closePlaylist);

  /** Playlist avec sous-playlists : on affiche ses sous-playlists ; sinon directement ses contenus. */
  const ouvrirPlaylist = (p) => {
    const n = noeudPlaylist(orderedPlaylists, p.id) || p;
    if ((n.sous || []).length) setParent(n);
    else setOpen(n);
  };
  // Résultat de recherche : un titre ouvre sa playlist et y est mis en avant (même chemin qu'un lien partagé).
  const ouvrirResultat = (t) => {
    // 1.4.33 : clavier fermé avant l'ouverture (sinon la vidéo s'ouvre dans un écran réduit, puis se décale).
    document.activeElement?.blur?.();
    setRecherche("");
    const next = new URLSearchParams(searchParams);
    next.set("playlist", t.playlist_id);
    next.set("track", t.track_id);
    setSearchParams(next, { replace: true });
  };
  const ouvrirPlaylistTrouvee = (p) => {
    setRecherche("");
    const avecSous = noeudPlaylist(orderedPlaylists, p.id);
    if (avecSous && (avecSous.sous || []).length) ouvrirPlaylist(avecSous);
    else {
      setParent(p.parent_id ? playlists.find((x) => x.id === p.parent_id) || null : null);
      setOpen(p);
    }
  };

  const favItem = (t) => ({
    id: t.track_id,
    title: t.title,
    artist: t.artist,
    audio_url: t.audio_url,
    video_url: t.video_url,
    cover_url: t.cover_url,
    kind: t.kind,
    source_playlist_id: open?.id,
    source_playlist_name: open?.name,
  });

  // Playlist ouverte : ses sous-playlists (même style que la grille), et ses titres non classés s'il en reste.
  if (parent && !open) {
    const sous = noeudPlaylist(orderedPlaylists, parent.id)?.sous || [];
    const directs = liensDe(parent.id, playlistTracks).length;
    return (
      <div>
        <div className="flex items-center gap-3 mb-5">
          <button
            onClick={() => setParent(parentDe(parent))}
            aria-label={parent.parent_id ? "Retour à la playlist" : "Retour aux playlists"}
            className="h-9 w-9 grid place-items-center rounded-full border border-border hover:bg-muted"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="font-display font-extrabold text-2xl truncate flex-1">{parent.name}</h2>
          {isAdmin && sous.length > 1 && (
            <LockToggle locked={playlistsLocked} onToggle={() => setPlaylistsLocked((v) => !v)} />
          )}
        </div>
        <Description texte={parent.description} className="-mt-2 mb-5" />
        {sous.length ? (
          <GrillePlaylists
            id={`sous-${parent.id}`}
            items={sous}
            reorganiser={!playlistsLocked && isAdmin}
            onReorder={(next) => handleReorderSous(parent.id, next)}
            onOuvrir={(sp) => ouvrirPlaylist(sp)}
          />
        ) : (
          <p className="text-foreground/50 text-sm">Aucune sous-playlist pour le moment.</p>
        )}
        {directs > 0 && (
          <button
            type="button"
            onClick={() => setOpen(parent)}
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold hover:bg-muted"
          >
            Non classés ({directs})
          </button>
        )}
      </div>
    );
  }

  if (open) {
    const audioTracks = tracks.filter((t) => !isVideo && t.audio_url);
    return (
      <div>
        <div className="flex items-center gap-3 mb-5">
          <button
            type="button"
            onClick={closePlaylist}
            aria-label="Retour aux playlists"
            title="Retour"
            className="h-9 w-9 grid place-items-center rounded-full border border-border hover:bg-muted"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="font-display font-extrabold text-2xl truncate flex-1">
            {open.name}
          </h2>
          {category === "music" && <InterrupteurNonStop cle={`playlist:${open.id}`} />}
          {isAdmin && tracks.length > 1 && (
            <LockToggle
              locked={tracksLocked}
              onToggle={() => setTracksLocked((v) => !v)}
            />
          )}
        </div>
        <Description texte={open.description} className="-mt-2 mb-5" />

        {tracks.length && !tracksLocked && isAdmin ? (
          <ListeTriable
            id={`pistes-${open.id}`}
            items={tracks}
            onReorder={handleReorderTracks}
            renderRow={(t) => (
              <>
                <PlaylistCover playlist={{ cover_url: t.cover_url, name: t.title }} className="h-10 w-10 shrink-0 rounded-[10px]" />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{t.title}</span>
              </>
            )}
          />
        ) : tracks.length && isVideo && estVerticale(open) ? ( /* défilement façon TikTok (Drôle, Mindset…) */
          <VideosVerticales pistes={tracks} descriptions={descriptions} dates={datesVideos} titre={open.name} cibleId={targetTrackId} avecCommentaires={category === "films" && !open.sans_reactions} />
        ) : tracks.length && isVideo ? ( /* liste de films : affiches ; chaque vidéo se lit à son format */
          <AffichesFilms pistes={tracks} descriptions={descriptions} dates={datesVideos} titre={open.name} cibleId={targetTrackId} avecCommentaires={category === "films" && !open.sans_reactions} />
        ) : tracks.length ? (
          <div className="space-y-3">
            {tracks.map((t) => (
                <div
                  key={t.id}
                  ref={(node) => {
                    if (node) trackNodes.current.set(t.track_id, node);
                    else trackNodes.current.delete(t.track_id);
                  }}
                  data-track-id={t.track_id}
                  // 1.4.9 : carte « en verre » (plus de bloc noir), bouton de lecture en dégradé doré.
                  className={`flex items-center gap-3 rounded-[1.25rem] border border-border bg-white/70 p-3.5 shadow-[0_8px_24px_-12px_rgba(5,2,20,0.35)] backdrop-blur-md transition-transform duration-150 select-none dark:border-white/15 dark:bg-transparent dark:bg-gradient-to-br dark:from-white/[0.11] dark:to-white/[0.04] ${
                    targetTrackId === t.track_id ? "chay-brille-ligne" : ""
                  }`}
                >
                  <div
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                    onClick={() => {
                      const i = audioTracks.findIndex((a) => a.id === t.id);
                      if (currentTrack?.id === t.track_id) {
                        // Décembre 2026 : en pause aussi, la lecture reprend ET le lecteur s'ouvre.
                        if (!isPlaying) toggle();
                        requestOpenAudioPlayer();
                      } else if (i >= 0) {
                        playQueue(filePlaylist(tracks, category), i);
                      }
                    }}
                  >
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FFD24D] to-[#FF8A3D] text-[#2a1500] shadow-[0_6px_18px_rgba(255,160,60,0.45)]">
                      {currentTrack?.id === t.track_id && isPlaying ? (
                        <Pause className="h-4 w-4" fill="currentColor" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      {/* 1.4.10 : titre plus grand, description plus petite (ex. « Miova Fo » / « Fampianarana mitohy 1/2 »). */}
                      <div className="truncate text-base font-extrabold">{t.title}</div>
                      {t.artist && <div className="text-xs text-foreground/55">{t.artist}</div>}
                      <Description texte={descriptions.get(t.track_id)} className="mt-0.5" petite />
                      <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                        <CompteurPiste piste={t} unite="écoute" Icone={Headphones} />
                        <BadgeAudience audience={t.audience} />
                        {currentTrack?.id === t.track_id && isPlaying && (
                          <span className="ml-auto flex h-4 items-end gap-[2px]" aria-hidden="true">
                            {[0, 1, 2, 3, 4].map((i) => (
                              <i key={i} className="chay-en-lecture-barre block w-[3px] rounded-sm bg-gradient-to-b from-[#FF57B2] to-[#8A56E2]" style={{ animationDelay: `${i * 0.12}s` }} />
                            ))}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {favoriteCategory === "music" && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onToggleFavorite?.(favItem(t), favoriteCategory); }}
                      className={`h-9 w-9 grid place-items-center rounded-full hover:bg-muted ${isFavorite?.(t.track_id, open?.id) ? "text-primary" : "text-foreground/40 hover:text-primary"}`}
                      title="Ajouter aux favoris"
                      aria-label={isFavorite?.(t.track_id, open?.id) ? "Déjà dans vos favoris" : "Ajouter aux favoris"}
                    >
                      <Star className="h-4 w-4" fill={isFavorite?.(t.track_id, open?.id) ? "currentColor" : "none"} />
                    </button>
                  )}
                </div>
              ))}
          </div>
        ) : (
          <p className="text-foreground/50 text-sm">
            Aucun titre dans cette playlist pour le moment.
          </p>
        )}

      </div>
    );
  }

  if (targetTrackId && cibleEnCours && !open) return <ChargementChay />;

  return (
    <div>
      {targetUnavailable && (
        <p role="status" className="mb-4 text-sm text-foreground/60">
          Ce contenu n'est plus disponible dans cette playlist.
        </p>
      )}
      {avecRecherche && (
        <label className="mb-4 flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 focus-within:ring-2 focus-within:ring-primary">
          <Search className="h-4 w-4 shrink-0 text-foreground/50" aria-hidden="true" />
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder={category === "music" ? "Rechercher un titre, un artiste…" : "Rechercher une prédication, un prédicateur…"}
            aria-label={category === "music" ? "Rechercher dans la musique" : "Rechercher dans les prédications"}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-foreground/45 [&::-webkit-search-cancel-button]:hidden"
          />
          {recherche && (
            <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche" className="grid h-6 w-6 place-items-center rounded-full text-foreground/60 hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
      )}
      {rechercheActive ? (
        <div className="space-y-5">
          {resultats.playlists.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-foreground/50">Playlists</p>
              <div className="space-y-1">
                {resultats.playlists.map((p) => (
                  <button key={p.id} type="button" onClick={() => ouvrirPlaylistTrouvee(p)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted">
                    <MiniatureResultat url={p.cover_url} />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold">{p.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {resultats.pistes.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-foreground/50">Titres</p>
              <div className="space-y-1">
                {resultats.pistes.map((t) => (
                  <button key={t.id} type="button" onClick={() => ouvrirResultat(t)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted">
                    <MiniatureResultat url={t.cover_url} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{t.title || "Sans titre"}</span>
                      <span className="block truncate text-xs text-foreground/55">{[t.artist, t.playlist_name].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {!resultats.playlists.length && !resultats.pistes.length && (
            <p className="text-sm text-foreground/55">Aucun résultat pour « {recherche.trim()} ».</p>
          )}
        </div>
      ) : (
      <>
      <div className={`flex items-center gap-3 ${intro ? "mb-5 justify-between" : "mb-3 justify-end"}`}>
        {intro && <p className="text-sm text-foreground/55">{intro}</p>}
        {isAdmin && cats.length > 1 && (
          <LockToggle
            locked={playlistsLocked}
            onToggle={() => setPlaylistsLocked((v) => !v)}
          />
        )}
      </div>

      {cats.length ? (
        <GrillePlaylists
          id={`playlists-${category}`}
          items={cats}
          reorganiser={!playlistsLocked && isAdmin}
          onReorder={handleReorderPlaylists}
          onOuvrir={ouvrirPlaylist}
        />
      ) : (
        <p className="text-foreground/50 text-sm">
          Aucune playlist pour le moment
          {isAdmin
            ? ". Créez-en une depuis le panneau d'administration."
            : "."}
        </p>
      )}

      {category === "music" && (
        <ClassementMusique pistes={classement} currentTrack={currentTrack} isPlaying={isPlaying} playQueue={playQueue} toggle={toggle} />
      )}
      </>
      )}
    </div>
  );
}