import React, { useState, useEffect, useMemo } from "react";
import { BookOpen, Calendar, ChevronLeft } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { enregistrerReglage, useReglageMedia } from "@/hooks/useReglageMedia";
import { useToast } from "@/components/ui/use-toast";
import TexteRiche from "./TexteRiche";
import CompteurVues from "@/components/media/CompteurVues";
import { useLectureMinimale } from "@/hooks/useCompteurVues";
import BadgeNotification from "@/components/BadgeNotification";
import GrillePlaylists from "@/components/media/GrillePlaylists";
import ChargementChay from "@/components/ChargementChay";
import { useBackHandler } from "@/hooks/useBackHandler";
import { arbrePlaylists, liensDe } from "@/lib/playlistsArbre";

// Décembre 2026 (style « A · Calendrier ») : la date du culte en page de calendrier (mois, jour, jour de semaine).
export function partiesDate(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const court = (o) => d.toLocaleDateString("fr-FR", o).replace(".", "").toUpperCase();
  return { mois: court({ month: "short" }), jour: d.getDate(), semaine: court({ weekday: "short" }), annee: d.getFullYear() };
}

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

// Section « Verset » : versets prêchés, du plus récent au plus ancien ou l'inverse (ordre choisi par l'admin,
// le même pour tous les membres).
const CLE_REGLAGE = "reglage:verset";
const dateDe = (v) => new Date(v.date || v.created_date || 0).getTime() || 0;

// 1.4.35 : playlists de versets (Admin › Versets › Playlist, facultative). S'il y en a : on choisit d'abord la
// playlist, puis on voit ses versets ; les versets sans playlist sont dans « Autres versets ». Sinon : comme avant.
// Lien d'une notification (?verset=) : on ouvre directement la playlist du verset.
export default function VersetCategoryView({ playlists = [], playlistTracks = [] }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";
  const [items, setItems] = useState(null);
  const reglage = useReglageMedia(CLE_REGLAGE);
  const ancienDabord = reglage.ordre === "ancien";

  useEffect(() => {
    let actif = true;
    base44.entities.Verset.list("-created_date", 500)
      .then((rows) => { if (actif) setItems(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (actif) setItems([]); });
    return () => { actif = false; };
  }, []);

  const [searchParams] = useSearchParams();
  const cibleVerset = searchParams.get("verset");
  const racines = useMemo(() => arbrePlaylists(playlists, "versets"), [playlists]);
  const rangs = useMemo(() => {
    const parPlaylist = new Map(racines.map((p) => [p.id, new Set(liensDe(p.id, playlistTracks).map((t) => t.track_id))]));
    const ranges = new Set([...parPlaylist.values()].flatMap((set) => [...set]));
    return { parPlaylist, ranges };
  }, [racines, playlistTracks]);
  const [ouverte, setOuverte] = useState(null); // null | playlist | "autres"
  // Notification : la playlist qui contient le verset visé (sinon « Autres versets »).
  useEffect(() => {
    if (!cibleVerset || !racines.length) return;
    const p = racines.find((r) => rangs.parPlaylist.get(r.id)?.has(cibleVerset));
    setOuverte(p || "autres");
  }, [cibleVerset, racines, rangs]);
  useBackHandler(Boolean(ouverte), () => setOuverte(null));

  const sortedItems = useMemo(() => {
    let l = [...(items || [])];
    if (racines.length && ouverte === "autres") l = l.filter((v) => !rangs.ranges.has(v.id));
    else if (racines.length && ouverte) l = l.filter((v) => rangs.parPlaylist.get(ouverte.id)?.has(v.id));
    return l.sort((a, b) => (ancienDabord ? dateDe(a) - dateDe(b) : dateDe(b) - dateDe(a)));
  }, [items, ancienDabord, racines, ouverte, rangs]);
  const nbAutres = useMemo(() => (items || []).filter((v) => !rangs.ranges.has(v.id)).length, [items, rangs]);

  const changerOrdre = (ordre) => {
    enregistrerReglage(CLE_REGLAGE, { ordre })
      .catch((e) => toast({ title: "Ordre non enregistré", description: e.message, variant: "destructive" }));
  };

  if (items === null) return <ChargementChay />;

  // Des playlists de versets et aucune ouverte : on choisit d'abord la playlist.
  if (racines.length && !ouverte) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="font-display font-bold text-xl flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" /> Versets du dimanche
        </h2>
        <GrillePlaylists id="versets" items={racines} onOuvrir={(p) => setOuverte(p)} />
        {nbAutres > 0 && (
          <button
            type="button"
            onClick={() => setOuverte("autres")}
            className="self-start rounded-full border border-border bg-card px-4 py-2 text-sm font-bold hover:bg-muted"
          >
            Autres versets ({nbAutres})
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {racines.length > 0 && ouverte && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setOuverte(null)}
            aria-label="Retour aux playlists de versets"
            className="h-9 w-9 grid place-items-center rounded-full border border-border hover:bg-muted"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h3 className="font-display font-extrabold text-2xl truncate flex-1">{ouverte === "autres" ? "Autres versets" : ouverte.name}</h3>
        </div>
      )}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-display font-bold text-xl flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" /> Versets du dimanche
        </h2>
        {isAdmin && (
          <label className="flex items-center gap-2 text-sm text-foreground/70">
            Ordre pour tous :
            <select
              value={ancienDabord ? "ancien" : "recent"}
              onChange={(e) => changerOrdre(e.target.value)}
              className="rounded-xl border border-border bg-background px-2 py-1 text-sm"
            >
              <option value="recent">Plus récents d'abord</option>
              <option value="ancien">Plus anciens d'abord</option>
            </select>
          </label>
        )}
      </div>

      <div className="space-y-3">
        {sortedItems.map((t) => (
          <VersetCard key={t.id} verset={t} />
        ))}
      </div>

      {racines.length > 0 && ouverte && !sortedItems.length && (
        <p className="text-sm text-foreground/50">Aucun verset dans cette playlist pour le moment.</p>
      )}
      {!items.length && (
        <div className="rounded-[1.5rem] border border-dashed border-border p-8 text-center">
          <p className="font-semibold">Aucun verset pour le moment.</p>
          {isAdmin && <p className="text-sm text-foreground/60 mt-1">Créez le premier depuis l'admin.</p>}
        </div>
      )}
    </div>
  );
}

// Carte pour un verset
function VersetCard({ verset }) {
  const [searchParams, setSearchParams] = useSearchParams();
  // Ouverture gardée ici (et non dans l'adresse) : changer l'adresse rechargeait la page Multimédia et la fenêtre
  // s'ouvrait puis se refermait aussitôt (clignotement). Un lien ?verset= (notification) l'ouvre une fois.
  const [open, setOpenLocal] = useState(() => searchParams.get("verset") === verset.id);
  const [depuisNotif] = useState(() => searchParams.get("verset") === verset.id);
  const date = formatDate(verset.date);
  const parties = partiesDate(verset.date);
  // Compteur de vues : +1 après 10 secondes de lecture (verset ouvert)
  const vue = { type: "verset", id: verset.id };
  useLectureMinimale(vue, open);

  const setOpen = (v) => {
    setOpenLocal(Boolean(v));
    if (!v && searchParams.get("verset")) {
      const next = new URLSearchParams(searchParams);
      next.delete("verset");
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Lire le verset : ${verset.title || "sans titre"}${date ? `, ${date}` : ""}`}
        className="chay-aurore-carte flex w-full min-w-0 items-center gap-4 rounded-2xl border border-border p-3 text-left transition-colors hover:bg-muted/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {parties ? (
          <span className="flex w-[5.5rem] shrink-0 flex-col overflow-hidden rounded-xl bg-white text-center shadow-lg" aria-hidden="true">
            <span className="brand-gradient py-0.5 font-display text-sm font-extrabold tracking-wider text-white">{parties.mois}</span>
            <span className="font-display text-[2rem] font-extrabold leading-tight text-[#14112b]">{parties.jour}</span>
            <span className="whitespace-nowrap px-1 pb-1 text-[0.75rem] font-bold leading-tight text-[#14112b]/60">{parties.semaine} · {parties.annee}</span>
          </span>
        ) : (
          <span className="flex h-[5.5rem] w-[5.5rem] shrink-0 items-center justify-center rounded-xl bg-muted" aria-hidden="true">
            <Calendar className="h-7 w-7 text-foreground/40" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="w-full break-words font-display font-bold text-base leading-snug text-foreground">
            {verset.title || "Sans titre"}
          </span>
          {verset.reference && (
            <span className="flex items-center gap-1 text-sm font-bold text-primary">
              <BookOpen className="h-4 w-4 shrink-0" /> {verset.reference}
            </span>
          )}
          <CompteurVues vue={vue} base={verset.view_count} />
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`w-[calc(100%-1.5rem)] max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl ${depuisNotif ? "chay-brille" : ""}`}>
          <DialogTitle className="sr-only">{verset.title}</DialogTitle>
          {depuisNotif && <BadgeNotification />}
          {date && (
            <p className="flex items-center gap-2 pr-7 font-display text-sm font-extrabold uppercase tracking-wide text-primary">
              <Calendar className="h-4 w-4" /> Culte du {date}
            </p>
          )}
          <div className="pr-7">
            {verset.body ? (
              <TexteRiche html={verset.body} />
            ) : (
              <p className="text-sm text-foreground/50 italic">Ce verset ne contient pas encore de contenu.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}