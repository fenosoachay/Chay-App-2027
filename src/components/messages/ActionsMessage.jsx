import React, { useState } from "react";
import { Forward } from "lucide-react";
import { NOMS_REACTIONS, REACTIONS } from "@/lib/reactionsMessages";

// 1.4.30 : deux boutons à côté de chaque message (toujours visibles, mêmes style et couleur) :
//  - 🙂 Réagir : un simple toucher ouvre le choix des réactions (plus besoin de maintenir le message) ;
//  - ↪ Transférer : ouvre la feuille de transfert.
// `mine` : message de l'utilisateur (les boutons passent à gauche). `maReaction` : réaction déjà posée.
export default function ActionsMessage({ mine, maReaction, onReact, onForward }) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = "grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full border border-border bg-muted text-foreground/70 transition active:scale-90";
  return (
    <div className="relative flex shrink-0 items-end gap-1.5 pb-0.5">
      <button
        type="button"
        aria-label={maReaction ? "Changer ou retirer ma réaction" : "Réagir"}
        aria-haspopup="true"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
        className={`${bouton} text-[15px] leading-none ${maReaction ? "border-primary/50 bg-primary/10" : ""}`}
      >
        <span aria-hidden="true">{maReaction || "🙂"}</span>
      </button>
      {onForward && (
        <button type="button" aria-label="Transférer" onClick={onForward} className={bouton}>
          <Forward className="h-4 w-4" />
        </button>
      )}
      {ouvert && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOuvert(false)} aria-hidden="true" />
          <div
            role="group"
            aria-label="Choisir une réaction"
            className="absolute bottom-full z-50 mb-2 flex items-center gap-1 rounded-full border border-border bg-popover p-1.5 shadow-xl"
            style={mine ? { right: 0 } : { left: 0 }}
          >
            {REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={NOMS_REACTIONS[e] || "Réagir"}
                aria-pressed={maReaction === e}
                onClick={() => { onReact(e); setOuvert(false); }}
                className={`grid h-9 w-9 place-items-center rounded-full text-[1.4rem] leading-none transition active:scale-90 ${maReaction === e ? "bg-primary/20" : "hover:bg-muted"}`}
              >
                {e}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
