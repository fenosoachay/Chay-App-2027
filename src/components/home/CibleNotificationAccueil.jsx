import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { base44 } from "@/api/base44Client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import ContentDetailDialog from "./ContentDetailDialog";
import { cibleAccueil, libelleAnnonce } from "@/lib/cibleAccueil";
import { routeContenu } from "@/lib/routesNotification";

const dateFr = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

// Écran précis d'une notification sur l'accueil : annonce ou réunion (?annonce=),
// autre contenu publié (?contenu=). Chargé par son id.
// Décembre 2026 : verset du jour (?verset=) aussi dans une fenêtre ; toutes ces fenêtres ont le bord qui brille.
let cibleMemoire = null;

export default function CibleNotificationAccueil() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const cibleAdresse = cibleAccueil(searchParams);
  // La cible est gardée ici et l'adresse est nettoyée TOUT DE SUITE : avant, la fenêtre se refermait puis
  // revenait à chaque retour sur l'accueil (le retour retombait sur l'adresse « ?contenu= »).
  // Décembre 2026 : l'accueil peut être remonté juste après l'ouverture (chargement du compte) ; l'adresse
  // étant déjà nettoyée, la cible était perdue et la fenêtre ne s'ouvrait jamais. On la garde 8 s en mémoire,
  // et on l'oublie dès que la fenêtre s'affiche (sinon elle revenait en repassant par l'accueil).
  const [cible, setCibleEtat] = useState(() => (cibleMemoire && Date.now() - cibleMemoire.t < 8000 ? cibleMemoire.c : null));
  const setCible = (c) => { cibleMemoire = c ? { c, t: Date.now() } : null; setCibleEtat(c); };
  // Quitter l'accueil (autre onglet) oublie aussi la cible : seul un remontage immédiat (< 2 s) la reprend.
  useEffect(() => {
    const debut = Date.now();
    return () => { if (Date.now() - debut > 2000) cibleMemoire = null; };
  }, []);
  const [fiche, setFiche] = useState(null);
  const [introuvable, setIntrouvable] = useState(false);

  useEffect(() => {
    if (!cibleAdresse) return;
    setCible(cibleAdresse);
    const next = new URLSearchParams(searchParams);
    ["verset", "annonce", "contenu"].forEach((k) => next.delete(k));
    setSearchParams(next, { replace: true });
  }, [cibleAdresse?.collection, cibleAdresse?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setFiche(null);
    setIntrouvable(false);
    if (!cible) return undefined;
    let actif = true;
    base44.entities[cible.collection]
      .get(cible.id)
      .then((r) => {
        if (!actif) return;
        if (!r) { cibleMemoire = null; setIntrouvable(true); return; }
        // Contenu publié (paroles, verset, chanson, vidéo, article…) : on va directement sur le contenu.
        if (cible.collection === "Content") {
          const route = routeContenu(r);
          if (route && !route.startsWith("/?contenu=")) {
            setCible(null);
            navigate(route);
            return;
          }
        }
        cibleMemoire = null;
        setFiche(r);
      })
      .catch(() => { if (actif) setIntrouvable(true); });
    return () => { actif = false; };
  }, [cible?.collection, cible?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const fermer = () => setCible(null);

  if (!cible) return null;
  if (cible.collection === "Content" && fiche) {
    return <ContentDetailDialog item={fiche} open brille onOpenChange={(v) => !v && fermer()} />;
  }
  if (cible.collection === "Content" && !introuvable) return null; // en route vers le contenu

  let titre = "Chargement…";
  let sousTitre = "";
  let corps = null;
  if (introuvable) {
    titre = "Contenu introuvable";
    corps = <p className="text-sm text-foreground/60">Ce contenu n'est plus disponible.</p>;
  } else if (fiche && cible.collection === "Devotional") {
    titre = "Verset du jour";
    sousTitre = [fiche.scripture_reference, dateFr(fiche.reading_date)].filter(Boolean).join(" · ");
    corps = (
      <div className="space-y-4">
        {fiche.verse_text && (
          <blockquote className="rounded-2xl bg-gradient-to-br from-[#4A6CFE]/15 via-[#8A56E2]/15 to-[#FF52B4]/15 p-4 font-display text-lg font-bold leading-snug">
            « {fiche.verse_text} »
            {fiche.scripture_reference && <span className="mt-2 block text-sm font-extrabold text-primary">— {fiche.scripture_reference}</span>}
          </blockquote>
        )}
        {fiche.content && (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown>{fiche.content}</ReactMarkdown>
          </div>
        )}
      </div>
    );
  } else if (fiche && cible.collection === "Announcement") {
    titre = fiche.title || libelleAnnonce(fiche);
    const quand = dateFr(fiche.event_date || fiche.date);
    sousTitre = `${libelleAnnonce(fiche)}${quand ? ` · ${quand}` : ""}`;
    corps = fiche.body ? (
      <div className="prose prose-sm dark:prose-invert max-w-none">
        <ReactMarkdown>{fiche.body}</ReactMarkdown>
      </div>
    ) : null;
  }

  return (
    <Dialog open onOpenChange={(v) => !v && fermer()}>
      <DialogContent className="chay-brille w-[calc(100%-1.5rem)] max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">{titre}</DialogTitle>
          {sousTitre ? <DialogDescription>{sousTitre}</DialogDescription> : null}
        </DialogHeader>
        {corps}
      </DialogContent>
    </Dialog>
  );
}
