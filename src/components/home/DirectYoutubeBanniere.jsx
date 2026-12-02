import React, { useEffect, useState } from "react";
import { Radio, ChevronRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ExternalLink from "@/components/ExternalLink";
import { youtubeWatchUrl } from "@/lib/mediaSurfaceRules";
import { lireEtatDirect } from "@/lib/etatDirect";

// Décembre 2026 : quand la chaîne YouTube de l'église est en direct, un bandeau « EN DIRECT » apparaît en haut
// de l'accueil (le site l'affiche au même moment au-dessus du texte qui défile). Même source que le site :
// SiteEtat (cle « direct »), écrit toutes les 2 minutes par la tâche site_direct du serveur.
const INTERVALLE_MS = 2 * 60 * 1000;

export default function DirectYoutubeBanniere() {
  const [direct, setDirect] = useState(null);

  useEffect(() => {
    let actif = true;
    const verifier = () => {
      base44.entities.SiteEtat.filter({ cle: "direct" }, "-updated", 1)
        .then((rows) => { if (actif) setDirect(lireEtatDirect(rows?.[0]?.valeur)); })
        .catch(() => {});
    };
    verifier();
    const id = setInterval(verifier, INTERVALLE_MS);
    const auRetour = () => { if (document.visibilityState === "visible") verifier(); };
    document.addEventListener("visibilitychange", auRetour);
    return () => { actif = false; clearInterval(id); document.removeEventListener("visibilitychange", auRetour); };
  }, []);

  if (!direct) return null;
  return (
    <ExternalLink
      href={youtubeWatchUrl(direct.video_id)}
      label="Culte en direct sur YouTube : regarder"
      className="chay-direct-banniere mt-5 flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-lg"
    >
      <span className="chay-direct-point relative flex h-3 w-3 shrink-0 rounded-full bg-white" aria-hidden="true" />
      <Radio className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-sm font-extrabold uppercase tracking-wide">En direct</span>
        <span className="block text-xs text-white/90">Le culte est en direct sur YouTube, touchez pour regarder</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
    </ExternalLink>
  );
}
