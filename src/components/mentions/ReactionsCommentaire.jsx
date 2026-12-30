// 1.4.35 : réagir à un commentaire (mêmes 6 réactions que les messages ; une par personne ; même emoji = retirée).
// Enregistré par le serveur (route reagirCommentaire) ; affiché tout de suite à l'écran.
import React, { useState } from "react";
import { SmilePlus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { NOMS_REACTIONS, REACTIONS, appliquer, resume } from "@/lib/reactionsMessages";

export default function ReactionsCommentaire({ commentaire, sombre = false }) {
  const { user } = useAuth();
  const [locales, setLocales] = useState(null);
  const [choix, setChoix] = useState(false);
  const reactions = locales || commentaire?.reactions || {};
  if (!commentaire?.id || String(commentaire.id).startsWith("tmp-")) return null;
  const { emojis, total } = resume(reactions);
  const mienne = user?.id ? reactions[user.id] : null;
  const reagir = async (emoji) => {
    if (!user?.id) return;
    setChoix(false);
    const apres = appliquer(reactions, user.id, emoji);
    setLocales(apres);
    try {
      const res = await base44.functions.invoke("reagirCommentaire", { comment_id: commentaire.id, emoji: apres[user.id] ? emoji : "" });
      const r = res?.data?.reactions || res?.reactions;
      if (r && typeof r === "object") setLocales(r);
    } catch {
      setLocales(reactions); // pas enregistrée : on revient en arrière
    }
  };
  return (
    <div className="relative mt-1 flex items-center gap-1.5">
      {total > 0 && (
        <button
          type="button"
          onClick={() => reagir(mienne || emojis[0])}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${mienne ? "border-primary/50 bg-primary/10" : sombre ? "border-white/20 bg-white/10" : "border-border bg-card"}`}
          aria-label={mienne ? `Retirer ma réaction (${NOMS_REACTIONS[mienne]})` : `Réagir ${NOMS_REACTIONS[emojis[0]]}`}
        >
          <span aria-hidden="true">{emojis.join("")}</span>
          <span className={`font-bold ${sombre ? "text-white/80" : "text-foreground/70"}`}>{total}</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setChoix((v) => !v)}
        aria-label="Réagir à ce commentaire"
        aria-expanded={choix}
        className={`grid h-6 w-6 place-items-center rounded-full ${sombre ? "text-white/50 hover:bg-white/10 hover:text-white" : "text-foreground/50 hover:bg-muted hover:text-foreground"}`}
      >
        <SmilePlus className="h-4 w-4" />
      </button>
      {choix && (
        <div role="menu" className="absolute bottom-full left-0 z-30 mb-1 flex gap-0.5 rounded-full border border-border bg-popover p-1 shadow-lg">
          {REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              role="menuitem"
              onClick={() => reagir(e)}
              aria-label={NOMS_REACTIONS[e]}
              className={`grid h-9 w-9 place-items-center rounded-full text-xl transition-transform hover:scale-125 ${mienne === e ? "bg-primary/15" : ""}`}
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
