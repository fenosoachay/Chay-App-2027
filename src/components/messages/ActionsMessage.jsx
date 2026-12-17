import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Forward, SmilePlus } from "lucide-react";
import { NOMS_REACTIONS, REACTIONS } from "@/lib/reactionsMessages";

// 1.4.30 : deux boutons sur chaque message (toujours visibles) :
//  - Réagir : un simple toucher ouvre le choix des réactions (plus besoin de maintenir le message) ;
//  - Transférer : ouvre la feuille de transfert.
// 1.4.31 : façon Messenger — Réagir est accroché sous le coin de la bulle (à droite pour les messages reçus, à
// gauche pour les miens), de la même couleur que la bulle ; Transférer est un rond à part, à côté de la bulle
// (BoutonTransfert, ci-dessous). Le choix des réactions s'affiche au-dessus de tout
// (portail) et reste dans l'écran.
// `mine` : message de l'utilisateur. `maReaction` : réaction déjà posée.
const LARGEUR_CHOIX = 6 * 40 + 12;

export default function ActionsMessage({ mine, maReaction, resume, onReact }) {
  const [ouvert, setOuvert] = useState(false);
  const [pos, setPos] = useState(null);
  const ancre = useRef(null);

  useLayoutEffect(() => {
    if (!ouvert || !ancre.current) return;
    const r = ancre.current.getBoundingClientRect();
    const larg = window.innerWidth;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - LARGEUR_CHOIX / 2, larg - LARGEUR_CHOIX - 8));
    const top = r.top - 56 < 64 ? r.bottom + 8 : r.top - 56;
    setPos({ left, top });
  }, [ouvert]);

  const pastille = "grid h-[26px] min-w-[34px] shrink-0 place-items-center rounded-full border border-border bg-card px-2 text-foreground/70 ring-2 ring-background transition active:scale-90";
  return (
    <div
      ref={ancre}
      className={`absolute -bottom-[18px] z-[2] flex ${mine ? "-left-1" : "-right-1"}`}
    >
      <button
        type="button"
        aria-label={maReaction ? "Changer ou retirer ma réaction" : "Réagir"}
        aria-haspopup="true"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
        className={`${pastille} ${maReaction ? "border-primary/50" : ""}`}
      >
        {/* 1.4.31 : une seule pastille : les réactions déjà posées, sinon le bouton 😊+. */}
        {resume?.total > 0 ? (
          <span className="flex items-center gap-0.5 text-[0.8125rem] leading-none" aria-hidden="true">
            {resume.emojis.map((e) => <span key={e}>{e}</span>)}
            {resume.total > 1 && <span className="ml-0.5 text-[0.75rem] font-semibold tabular-nums text-foreground/60">{resume.total}</span>}
          </span>
        ) : maReaction
          ? <span aria-hidden="true" className="text-[14px] leading-none">{maReaction}</span>
          : <SmilePlus className="h-4 w-4" aria-hidden="true" />}
      </button>
      {ouvert && createPortal(
        <>
          {/* Au-dessus de la conversation (fixe, z-[55]) : avant, le choix s'ouvrait dessous, invisible. */}
          <div className="fixed inset-0 z-[70]" onClick={() => setOuvert(false)} aria-hidden="true" />
          <div
            role="group"
            aria-label="Choisir une réaction"
            className="fixed z-[71] flex items-center gap-1 rounded-full border border-border bg-popover p-1.5 shadow-xl"
            style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}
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
        </>,
        document.body,
      )}
    </div>
  );
}

/** 1.4.31 : Transférer, rond à côté de la bulle (comme Messenger). */
export function BoutonTransfert({ onForward }) {
  return (
    <button
      type="button"
      aria-label="Transférer"
      onClick={onForward}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground/70 transition active:scale-90"
    >
      <Forward className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
