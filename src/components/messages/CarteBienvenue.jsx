import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BookOpen, CalendarDays, ChevronRight, CircleHelp, UserRound } from "lucide-react";
import GuideDemarrage from "@/components/messages/GuideDemarrage";

// 1.4.9 : boutons sous le message de bienvenue de « Chay ».
export default function CarteBienvenue({ userId }) {
  const navigate = useNavigate();
  const [guide, setGuide] = useState(false);
  const BOUTONS = [
    { cle: "guide", Icone: BookOpen, teinte: "#7c9bff", titre: "Guide de démarrage", sous: "Découvrir l'appli en 2 minutes", action: () => setGuide(true) },
    { cle: "faq", Icone: CircleHelp, teinte: "#E0A92E", titre: "Questions fréquentes (FAQ)", sous: "Les réponses aux questions courantes", action: () => navigate("/settings?section=help") },
    { cle: "profil", Icone: UserRound, teinte: "#FF57B2", titre: "Compléter mon profil", sous: "Photo, présentation", action: () => navigate(userId ? `/profile/${userId}` : "/settings?section=account") },
    { cle: "notif", Icone: Bell, teinte: "#2fbf9f", titre: "Activer les notifications", sous: "Ne manquez aucune réunion", action: () => navigate("/settings?section=notifications") },
    { cle: "reunions", Icone: CalendarDays, teinte: "#a77bff", titre: "Voir les prochaines réunions", sous: "Culte, prière, jeunesse…", action: () => navigate("/#reunions") },
  ];
  return (
    <div className="mt-2 grid w-full gap-2">
      {BOUTONS.map(({ cle, Icone, teinte, titre, sous, action }) => (
        <button
          key={cle}
          type="button"
          onClick={action}
          className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card/80 px-3.5 py-3 text-left transition hover:bg-muted active:scale-[0.99]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${teinte}2e`, color: teinte }}>
            <Icone className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold">{titre}</span>
            <span className="block text-xs text-foreground/60">{sous}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-foreground/40" aria-hidden="true" />
        </button>
      ))}
      <GuideDemarrage open={guide} onOpenChange={setGuide} />
    </div>
  );
}
