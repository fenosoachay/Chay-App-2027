import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import DOMPurify from "dompurify";
import { BookOpen, ChevronLeft, Download, ExternalLink, Library, Loader2 } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { useBackHandler } from "@/hooks/useBackHandler";
import { faireBrillerEcran } from "@/lib/ecranBrille";
import { openExternal } from "@/lib/openExternal";
import { formatLivre, LISIBLE_DANS_APP } from "@/lib/liseuse";
import { arbrePlaylists, liensDe } from "@/lib/playlistsArbre";
import LiseuseLivre from "./LiseuseLivre";

// 1.4.17 : Multimédia › Article › Livres : livres recommandés par les admins (Admin › Multimédia › Article › Livres).
// Une fiche par livre : couverture, pourquoi le lire, « Lire » (liseuse de l'app, PDF compris)
// et « Télécharger ». Ouvert depuis une notification (?livre=…) : la fiche s'ouvre et l'écran brille en or.
// Style bibliothèque : une étagère par playlist « livres » (créées par les admins, chacune avec son « C'est pour »,
// comme les livres : le serveur ne renvoie que ce que le membre peut voir). Un livre sans étagère visible (étagère
// réservée Membre / VIP, ou supprimée) n'est pas montré ; les admins le voient dans « Sans étagère ».

const NOMS_FORMAT = { epub: "EPUB", docx: "Word", odt: "LibreOffice", txt: "Texte", pdf: "PDF", autre: "Fichier" };

async function telecharger(livre, toast) {
  if (!livre?.fichier_url) return;
  if (Capacitor.isNativePlatform()) { await openExternal(livre.fichier_url).catch(() => {}); return; }
  try {
    const r = await fetch(livre.fichier_url);
    const blob = await r.blob();
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = livre.fichier_nom || `${livre.title || "livre"}.${formatLivre(livre.fichier_url)}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 10000);
  } catch {
    window.open(livre.fichier_url, "_blank", "noopener,noreferrer");
  }
  toast?.({ title: "Téléchargement lancé" });
}

function Couverture({ livre, className = "" }) {
  return livre.image_url ? (
    <img src={livre.image_url} alt="" loading="lazy" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`grid h-full w-full place-items-center bg-gradient-to-br from-[#4a2c7a] to-[#c0782e] p-3 text-center font-[Poppins] text-sm font-bold text-white ${className}`}>{livre.title}</div>
  );
}

function Fiche({ livre, onBack, onLire }) {
  const { toast } = useToast();
  useBackHandler(true, onBack);
  const format = formatLivre(livre.fichier_nom || livre.fichier_url);
  const pourquoi = useMemo(() => DOMPurify.sanitize(livre.pourquoi || ""), [livre.pourquoi]);
  // 1.4.17 : tout se lit dans l'app (PDF compris) ; seul un format inconnu s'ouvre à part.
  const dansApp = LISIBLE_DANS_APP.has(format) || format === "pdf";
  const lire = () => {
    if (dansApp) onLire(livre);
    else openExternal(livre.fichier_url).catch(() => window.open(livre.fichier_url, "_blank", "noopener,noreferrer"));
  };
  return (
    <div>
      <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-primary hover:bg-primary/10">
        <ChevronLeft className="h-5 w-5" /> Livres
      </button>
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="mx-auto aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-2xl shadow-xl sm:mx-0 sm:w-48"><Couverture livre={livre} /></div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-2xl font-extrabold leading-tight">{livre.title}</h3>
          {livre.auteur && <p className="mt-1 text-sm text-foreground/60">{livre.auteur}</p>}
          {livre.fichier_url && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={lire} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#1E90FF] via-[#8A56E2] to-[#FF57B2] px-5 py-2.5 text-sm font-bold text-white shadow-lg">
                {dansApp ? <BookOpen className="h-4 w-4" /> : <ExternalLink className="h-4 w-4" />} Lire
              </button>
              <button type="button" onClick={() => telecharger(livre, toast)} className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-bold">
                <Download className="h-4 w-4" /> Télécharger
              </button>
              <span className="self-center text-xs text-foreground/50">{NOMS_FORMAT[format]}</span>
            </div>
          )}
          {pourquoi && (
            <section className="mt-6 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 backdrop-blur-md">
              <p className="mb-1 font-[Poppins] text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Pourquoi le lire</p>
              <div className="chay-conseil font-lecture text-[0.98rem] leading-relaxed text-foreground/85" dangerouslySetInnerHTML={{ __html: pourquoi }} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/** Une étagère : titre, couvertures côte à côte (on glisse sur le côté), planche en bois dessous. */
function Etagere({ titre, livres, onOuvrir }) {
  return (
    <section className="mb-8">
      <div className="mb-2 flex items-baseline gap-2 px-1">
        <h4 className="min-w-0 flex-1 truncate font-display text-lg font-extrabold">{titre}</h4>
        <span className="shrink-0 text-xs text-foreground/50">{livres.length} livre{livres.length > 1 ? "s" : ""}</span>
      </div>
      <div className="relative">
        <div className="flex snap-x gap-3 overflow-x-auto px-2 pb-3 pt-1 [scrollbar-width:none]">
          {livres.map((l) => (
            <button key={l.id} type="button" onClick={() => onOuvrir(l)} className="group w-24 shrink-0 snap-start text-left sm:w-28" title={l.title}>
              <div className="aspect-[2/3] overflow-hidden rounded-r-md rounded-l-sm shadow-[4px_4px_10px_rgba(0,0,0,0.35)] ring-1 ring-black/10 transition group-hover:-translate-y-1.5">
                <Couverture livre={l} />
              </div>
            </button>
          ))}
        </div>
        {/* planche */}
        <div className="h-3 rounded-sm bg-gradient-to-b from-[#a2703f] to-[#6b4423] shadow-[0_6px_10px_rgba(0,0,0,0.35)]" aria-hidden="true" />
      </div>
    </section>
  );
}

export default function LivresView({ playlists = null, playlistTracks = null }) {
  const { toast } = useToast();
  const [livres, setLivres] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [lecture, setLecture] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const cible = searchParams.get("livre");
  const dejaBrille = useRef(null);
  const { user } = useAuth();
  const estAdmin = user?.role === "admin";
  // Étagères : données du Multimédia si elles sont passées, sinon chargées ici (lien direct /media?cat=livres).
  const [pl, setPl] = useState(playlists);
  const [liens, setLiens] = useState(playlistTracks);
  useEffect(() => {
    if (playlists && playlistTracks) { setPl(playlists); setLiens(playlistTracks); return undefined; }
    let actif = true;
    Promise.all([
      base44.entities.Playlist.filter({ category: "livres" }, "order", 500).catch(() => []),
      base44.entities.PlaylistTrack.list("-created_date", 20000).catch(() => []),
    ]).then(([p, t]) => { if (actif) { setPl(p || []); setLiens(t || []); } });
    return () => { actif = false; };
  }, [playlists, playlistTracks]);
  const etageres = useMemo(() => {
    if (!livres) return [];
    const parId = new Map(livres.map((l) => [l.id, l]));
    const ranges = new Set();
    const liste = [];
    for (const p of arbrePlaylists(pl || [], "livres")) {
      const ids = [p, ...(p.sous || [])].flatMap((x) => liensDe(x.id, liens || []).map((t) => t.track_id));
      const dedans = [...new Set(ids)].map((id) => parId.get(id)).filter(Boolean);
      dedans.forEach((l) => ranges.add(l.id));
      if (dedans.length) liste.push({ id: p.id, titre: p.name || "Livres", livres: dedans });
    }
    const autres = livres.filter((l) => !ranges.has(l.id));
    if (autres.length && estAdmin) liste.push({ id: "_autres", titre: "Sans étagère (visible par les admins seulement)", livres: autres });
    return liste;
  }, [livres, pl, liens, estAdmin]);

  useEffect(() => {
    let actif = true;
    base44.entities.Livre.list("order", 300)
      .then((rows) => { if (actif) setLivres(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (actif) setLivres([]); });
    return () => { actif = false; };
  }, []);

  useEffect(() => {
    if (!cible || !livres || dejaBrille.current === cible) return;
    const l = livres.find((x) => x.id === cible);
    if (!l) return;
    dejaBrille.current = cible;
    setOuvert(l);
    faireBrillerEcran();
  }, [cible, livres]);

  const fermerFiche = () => {
    setOuvert(null);
    if (cible) {
      const next = new URLSearchParams(searchParams);
      next.delete("livre");
      setSearchParams(next, { replace: true });
    }
  };

  if (livres === null) return <Loader2 className="h-6 w-6 animate-spin text-primary" />;
  return (
    <>
      {ouvert ? (
        <Fiche livre={ouvert} onBack={fermerFiche} onLire={setLecture} />
      ) : !etageres.length ? (
        <div className="rounded-[1.5rem] border border-dashed border-border p-8 text-center">
          <Library className="mx-auto mb-3 h-8 w-8 text-foreground/40" aria-hidden="true" />
          <p className="font-semibold">Les livres recommandés arrivent bientôt.</p>
        </div>
      ) : (
        <>
          <p className="mb-5 text-foreground/70">Des livres choisis par les responsables de l'Église, à lire ici ou à télécharger.</p>
          {etageres.map((e) => <Etagere key={e.id} titre={e.titre} livres={e.livres} onOuvrir={setOuvert} />)}
        </>
      )}
      {lecture && <LiseuseLivre livre={lecture} onClose={() => setLecture(null)} onTelecharger={() => telecharger(lecture, toast)} />}
    </>
  );
}
