import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, ImageDown, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { enregistrerFond, trierFonds, vignetteFond } from "@/lib/fondsEcran";
import GalleryViewer from "./GalleryViewer";
import { useBackHandler } from "@/hooks/useBackHandler";
import { faireBrillerEcran } from "@/lib/ecranBrille";

// Multimédia › « Fond d'écran » : grille de vignettes (format téléphone) ; un toucher ouvre l'aperçu
// dans la visionneuse partagée GalleryViewer (glissement gauche/droite, plein écran).
// Différences avec la Galerie : bouton « Télécharger » (image d'origine, pleine qualité) en haut à droite,
// pas de commentaires, pas de boutons Modifier/Supprimer de la Galerie (les fonds se gèrent dans l'admin).
// Phrase d'accueil affichée au-dessus des fonds d'écran.
const PHRASE = "Emporte la Parole de Dieu partout avec toi ! Découvre et télécharge des fonds d'écran inspirants pour garder les promesses de Dieu sous tes yeux chaque jour. ✨";

export default function FondsEcran() {
  const { toast } = useToast();
  const [liste, setListe] = useState(null);
  const [viewerItem, setViewerItem] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let actif = true;
    base44.entities.Wallpaper.list("-created_date", 500)
      .then((rows) => { if (actif) setListe(trierFonds(rows)); })
      .catch(() => { if (actif) setListe([]); });
    return () => { actif = false; };
  }, []);

  // Ouvert depuis une notification (?fond=…) : 1.4.18 : toute la grille des fonds s'affiche (plus d'ouverture
  // directe), le fond visé clignote en or et vient à l'écran ; l'écran brille.
  const [searchParams, setSearchParams] = useSearchParams();
  const cible = searchParams.get("fond");
  const dejaBrille = useRef(null);
  useEffect(() => {
    if (!cible || !liste || dejaBrille.current === cible) return;
    const f = liste.find((x) => x.id === cible);
    if (!f) return;
    dejaBrille.current = cible;
    faireBrillerEcran();
    requestAnimationFrame(() => document.getElementById(`fond-${cible}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, [cible, liste]);
  const fermer = () => {
    setViewerItem(null);
    if (cible) {
      const next = new URLSearchParams(searchParams);
      next.delete("fond");
      setSearchParams(next, { replace: true });
    }
  };

  useBackHandler(viewerItem !== null, fermer);

  const enregistrer = async (fond) => {
    setEnvoi(true);
    try {
      const ou = await enregistrerFond(fond);
      toast({ title: ou === "galerie" ? "Enregistré dans la galerie (Images › Chay)" : "Téléchargement lancé" });
    } catch (e) {
      toast({ title: "Enregistrement impossible", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setEnvoi(false);
    }
  };

  const intro = <p className="mb-4 text-foreground/70">{PHRASE}</p>;

  if (liste === null) return <>{intro}<Loader2 className="h-6 w-6 animate-spin text-primary" /></>;
  if (!liste.length) {
    return (
      <>
      {intro}
      <div className="rounded-[1.5rem] border border-dashed border-border p-8 text-center">
        <ImageDown className="mx-auto mb-3 h-8 w-8 text-foreground/40" aria-hidden="true" />
        <p className="font-semibold">Aucun fond d'écran pour le moment.</p>
      </div>
      </>
    );
  }

  // Adapter les items Wallpaper au format attendu par GalleryViewer (image_url, id, title, category, created_by_id)
  const itemsForViewer = liste.map((f) => ({
    ...f,
    image_url: vignetteFond(f),
    created_by_id: f.created_by_id,
  }));

  return (
    <>
      {intro}
      <div className="grid grid-cols-3 gap-3 md:grid-cols-5">
        {liste.map((f) => (
          <button
            key={f.id}
            id={`fond-${f.id}`}
            type="button"
            onClick={() => setViewerItem(f)}
            className={`block aspect-[9/16] overflow-hidden rounded-2xl bg-muted shadow-sm ${f.id === cible ? "chay-brille-tuile" : ""}`}
            aria-label={`Fond d'écran ${f.title || ""}`.trim()}
          >
            <img src={vignetteFond(f)} alt="" loading="lazy" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>

      <GalleryViewer
        items={itemsForViewer}
        index={viewerItem ? itemsForViewer.findIndex((i) => i.id === viewerItem.id) : null}
        onClose={fermer}
        sansCommentaires
        sansGestion
        actionsHaut={(photo) => {
          // Fichier d'origine (pleine qualité), pas la vignette affichée dans la grille.
          const original = liste.find((f) => f.id === photo.id) || photo;
          return (
            <button
              type="button"
              disabled={envoi}
              onClick={(e) => { e.stopPropagation(); enregistrer(original); }}
              className="h-10 w-10 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"
              aria-label={`Télécharger ${original.title || "ce fond d'écran"}`}
            >
              {envoi ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
            </button>
          );
        }}
      />
    </>
  );
}