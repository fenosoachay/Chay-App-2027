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
import KaraokeParoles from "./KaraokeParoles";
import SynchroKaraoke from "./SynchroKaraoke";
import { useAuth } from "@/lib/AuthContext";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";

// 1.4.15 : bouton 🎵 (notes pour les musiciens) retenu sur l'appareil.
const CLE_NOTES = "chay_paroles_notes";
const lireNotes = () => { try { return localStorage.getItem(CLE_NOTES) === "1"; } catch { return false; } };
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
  const [notes, setNotesLocal] = useState(lireNotes);
  // 1.4.15 : karaoké quand le chant lié est en lecture ; les admins le synchronisent au doigt.
  const { user } = useAuth();
  const { currentTrack } = useAudioPlayer();
  const [synchro, setSynchro] = useState(texte.synchro || "");
  const [reglage, setReglage] = useState(false);
  const chantEnCours = Boolean(texte.musique_id) && currentTrack?.id === texte.musique_id;
  const aNotes = Boolean(String(texte.accords || "").trim());
  const voirNotes = aNotes && notes;
  const setNotes = (v) => { setNotesLocal(v); try { localStorage.setItem(CLE_NOTES, v ? "1" : "0"); } catch { /* rien */ } };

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
        <DialogContent className={`max-w-2xl max-h-[88vh] overflow-y-auto sm:rounded-3xl ${depuisNotif ? "chay-brille" : ""}`}>
          <div className="pr-7">
            {depuisNotif && <BadgeNotification className="mb-3" />}
            <DialogHeader className="flex-row items-start gap-3 space-y-0">
              <DialogTitle className="min-w-0 flex-1 font-display text-2xl md:text-3xl font-extrabold leading-[1.15] tracking-normal text-foreground">
                {texte.title}
              </DialogTitle>
              {aNotes && (
                <button
                  type="button"
                  onClick={() => setNotes(!notes)}
                  aria-pressed={voirNotes}
                  aria-label={voirNotes ? "Masquer les notes des musiciens" : "Afficher les notes des musiciens"}
                  title="Notes pour les musiciens"
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-95 ${voirNotes ? "bg-[#f5b93a] text-[#1a1206] shadow-[0_4px_14px_rgba(245,180,40,0.45)]" : "bg-muted text-foreground/45"}`}
                >
                  <Music2 className="h-5 w-5" />
                </button>
              )}
              {texte.musique_id && <LecteurParole musiqueId={texte.musique_id} titreParole={texte.title} />}
            </DialogHeader>

            <div className="my-5 h-px bg-border" />

            {user?.role === "admin" && texte.musique_id && texte.body && (
              <button type="button" onClick={() => setReglage((v) => !v)} className="mb-3 text-xs font-bold text-primary underline">
                {reglage ? "Fermer la synchronisation" : "Synchroniser le karaoké (admin)"}
              </button>
            )}
            {reglage && <div className="mb-4"><SynchroKaraoke parole={{ ...texte, synchro }} onEnregistre={setSynchro} /></div>}
            {voirNotes ? <AccordsParole texte={texte} />
              : chantEnCours && !reglage ? <KaraokeParoles body={texte.body} synchro={synchro} trackId={texte.musique_id} className="max-h-[60vh]" />
                : <Body body={texte.body} />}

            {!texte.body && !voirNotes && (
              <p className="text-sm text-foreground/50 italic">Ce texte ne contient pas encore de contenu.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}