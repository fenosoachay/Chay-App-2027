import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { base44 } from "@/api/base44Client";
import { chargerJusquaReussir, lireOuNull } from "@/lib/cibleMedia";
import ChargementChay from "@/components/ChargementChay";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import ContentDetailDialog from "./ContentDetailDialog";
import { cibleAccueil, libelleAnnonce, reunionPassee } from "@/lib/cibleAccueil";
import { formatHeure, heureReunion } from "@/lib/upcomingEvents";
import { toast } from "@/components/ui/use-toast";
import { routeContenu } from "@/lib/routesNotification";
import BadgeNotification from "@/components/BadgeNotification";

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
// Le commentaire du verset reprend souvent le verset lui-même : on ne l'affiche pas deux fois.
const sansMarques = (s) => String(s || "").toLowerCase().replace(/[«»"“”*_>#\s.,;:!?'’-]+/g, "");
const memeTexte = (a, b) => { const x = sansMarques(a); const y = sansMarques(b); return Boolean(x) && Boolean(y) && (x === y || y.includes(x)); };

export default function CibleNotificationAccueil() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const cibleAdresse = cibleAccueil(searchParams);
  // La cible est gardée ici et l'adresse est nettoyée TOUT DE SUITE : avant, la fenêtre se refermait puis
  // revenait à chaque retour sur l'accueil (le retour retombait sur l'adresse « ?contenu= »).
  const [cible, setCible] = useState(null);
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
    // 1.4.35 : réseau lent ou coupé : on réessaie (logo qui clignote) ; « introuvable » seulement si le serveur le dit.
    chargerJusquaReussir(() => lireOuNull(base44.entities[cible.collection].get(cible.id)).then((r) => ({ r })), { actif: () => actif })
      .then((res) => {
        if (!actif || !res) return;
        const { r } = res;
        if (!actif) return;
        if (!r) { setIntrouvable(true); return; }
        // Contenu publié (paroles, verset, chanson, vidéo, article…) : on va directement sur le contenu.
        if (cible.collection === "Content") {
          const route = routeContenu(r);
          if (route && !route.startsWith("/?contenu=")) {
            setCible(null);
            navigate(route);
            return;
          }
        }
        if (cible.collection === "Announcement" && reunionPassee(r)) {
          setCible(null);
          toast({ title: "Cette réunion est terminée", description: [r.title, dateFr(r.event_date || r.date)].filter(Boolean).join(" · ") });
          return;
        }
        setFiche(r);
      });
    return () => { actif = false; };
  }, [cible?.collection, cible?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const fermer = () => setCible(null);

  if (!cible) return null;
  if (cible.collection === "Content" && fiche) {
    return <ContentDetailDialog item={fiche} open brille onOpenChange={(v) => !v && fermer()} />;
  }
  // 1.4.35 : en route vers le contenu (connexion lente) : logo Chay qui clignote, au-dessus de l'accueil.
  if (cible.collection === "Content" && !introuvable) {
    return (
      <div className="fixed inset-0 z-[120] grid place-items-center bg-background/80 backdrop-blur-sm">
        <ChargementChay />
      </div>
    );
  }

  let titre = "Chargement…";
  let sousTitre = "";
  let corps = <ChargementChay className="py-6" taille="h-10 w-10" />; // 1.4.35 : connexion lente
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
        {fiche.content && !memeTexte(fiche.content, fiche.verse_text) && (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown>{fiche.content}</ReactMarkdown>
          </div>
        )}
      </div>
    );
  } else if (fiche && cible.collection === "Announcement") {
    titre = fiche.title || libelleAnnonce(fiche);
    const quand = dateFr(fiche.event_date || fiche.date);
    // 1.4.18 : l'heure de la réunion aussi (« 10:30 » -> « à 10 h 30 »).
    const heure = heureReunion(fiche) ? `à ${formatHeure(heureReunion(fiche))}` : "";
    // 1.4.18 : l'heure sur sa propre ligne, sous la date.
    sousTitre = (
      <>
        {libelleAnnonce(fiche)}{quand ? ` · ${quand}` : ""}
        {heure && <span className="mt-1 block font-semibold text-foreground">{heure}</span>}
      </>
    );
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
          <BadgeNotification className="mx-auto sm:mx-0" />
          <DialogTitle className="text-2xl">{titre}</DialogTitle>
          {sousTitre ? <DialogDescription>{sousTitre}</DialogDescription> : null}
        </DialogHeader>
        {corps}
      </DialogContent>
    </Dialog>
  );
}
