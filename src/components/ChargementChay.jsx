// 1.4.35 : attente d'un contenu (connexion lente, clic sur une notification…) : 1.4.37 : CHAY.FR en vague dorée (VagueChay) ; on reste
// sur la page. Après quelques secondes, une phrase rassure ; jamais « contenu introuvable » tant que l'on attend.
import React, { useEffect, useState } from "react";
import VagueChay from "@/components/VagueChay";

export default function ChargementChay({ className = "py-16", taille = "md", texte = "Chargement…", hors = false }) {
  const [lent, setLent] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLent(true), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-3 text-center ${className}`}>
      <VagueChay taille={taille} />
      <p className="text-sm text-foreground/60">
        {hors ? "Pas de connexion pour le moment, on réessaie…" : lent ? "La connexion est lente, on continue…" : texte}
      </p>
    </div>
  );
}
