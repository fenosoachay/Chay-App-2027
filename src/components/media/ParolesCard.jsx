import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLectureMinimale } from "@/hooks/useCompteurVues";
import CompteurVues from "@/components/media/CompteurVues";
import { ChevronRight, Music, Music2 } from "lucide-react";
import AccordsParole from "./AccordsParole";

// Bouton 🎵 (notes pour les musiciens) : 1.4.19 : chaque parole s'ouvre SANS les notes ; le bouton les montre
// pour cette lecture seulement (plus retenu sur l'appareil).
import TexteRiche from "./TexteRiche";
import LecteurParole from "./LecteurParole";
import BadgeNotification from "@/components/BadgeNotification";


function Body({ body }) {
  if (!body) return null;
  return <TexteRiche html={body} />;
}

// `variante="ligne"` : ligne de liste (icône, titre, flèche), utilisée dans la section Paroles groupée par lettre.
export default function ParolesCard({ texte, variante = "carte" }) {
  const [searchParams, setSearchParams] = useSearchParams();
  // Ouverture gardée ici (et non dans l'adresse) : changer l'adresse rechargeait la page Multimédia, et la
  // fenêtre des paroles s'ouvrait puis se refermait aussitôt (clignotement). Un lien ?parole= (ancien partage)
  // ouvre encore la fenêtre une fois, puis l'adresse est nettoyée.
  const [open, setOpenLocal] = useState(() => searchParams.get("parole") === texte.id);
  const [depuisNotif] = useState(() => searchParams.get("parole") === texte.id);
  const [loading] = useState(false);
  const [notes, setNotes] = useState(false);

  const aNotes = Boolean(String(texte.accords || "").trim());
  const voirNotes = aNotes && notes;

  const setOpen = (v) => {
    setOpenLocal(Boolean(v));
    if (!v && searchParams.get("parole")) {
      const next = new URLSearchParams(searchParams);
      next.delete("parole");
      setSearchParams(next, { replace: true });
    }
  };

  // Compteur de vues : +1 à chaque ouverture (1.4.15)
  const vue = { type: "parole", id: texte.id };
  useLectureMinimale(vue, open);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={loading}
        aria-label={`Lire : ${texte.title || "sans titre"}`}
        className={variante === "ligne"
          ? "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          : "flex min-w-0 flex-1 flex-col gap-1 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-muted/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"}
      >
        {variante === "ligne" && <Music className="h-5 w-5 shrink-0 text-foreground/70" aria-hidden="true" />}
        <span className="min-w-0 flex-1">
          <h3 className="break-words font-display font-bold text-base leading-snug text-foreground">
            {texte.title || "Sans titre"}
          </h3>
          <CompteurVues vue={vue} base={texte.view_count} />
        </span>
        {variante === "ligne" && <ChevronRight className="h-5 w-5 shrink-0 text-foreground/50" aria-hidden="true" />}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        {/* 1.4.28 : hauteur fixe (avant : la fenêtre se recentrait — elle « bougeait » — dès que son contenu changeait :
            musique chargée, notes affichées) ; titre à gauche avec la place de la croix ; boutons Écouter / Notes
            en dessous (avant : collés sous la croix de fermeture). */}
        <DialogContent className={`max-w-2xl h-[88dvh] max-h-[88dvh] content-start overflow-y-auto sm:rounded-3xl ${depuisNotif ? "chay-brille" : ""}`}>
          <div>
            {depuisNotif && <BadgeNotification className="mb-3" />}
            <DialogHeader className="space-y-0 pr-10">
              <DialogTitle className="font-display text-2xl md:text-3xl font-extrabold leading-[1.15] tracking-normal text-foreground">
                {texte.title}
              </DialogTitle>
            </DialogHeader>
            {(aNotes || texte.musique_id) && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {texte.musique_id && <LecteurParole musiqueId={texte.musique_id} titreParole={texte.title} libelle />}
                {aNotes && (
                  <button
                    type="button"
                    onClick={() => setNotes(!notes)}
                    aria-pressed={voirNotes}
                    aria-label={voirNotes ? "Masquer les notes des musiciens" : "Afficher les notes des musiciens"}
                    title="Notes pour les musiciens"
                    className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-bold transition active:scale-95 ${voirNotes ? "bg-[#f5b93a] text-[#1a1206]" : "border border-border bg-muted text-foreground/70"}`}
                  >
                    <Music2 className="h-4 w-4" /> {voirNotes ? "Paroles seules" : "Notes"}
                  </button>
                )}
              </div>
            )}

            <div className="my-5 h-px bg-border" />

            {voirNotes ? <AccordsParole texte={texte} /> : <Body body={texte.body} />}

            {!texte.body && !voirNotes && (
              <p className="text-sm text-foreground/50 italic">Ce texte ne contient pas encore de contenu.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}