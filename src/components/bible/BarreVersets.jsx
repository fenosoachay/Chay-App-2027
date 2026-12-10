import React, { useEffect, useRef } from "react";
import { Columns2, Copy, Highlighter, Link2, Sparkles, StickyNote, X } from "lucide-react";

// 1.4.15 : barre de sélection des versets en icônes seules (le nom s'affiche au survol et est lu par TalkBack),
// avec l'assistant biblique juste à côté, en doré. Entrée animée en JS (WAAPI) : elle joue aussi en mouvement réduit.
const BOUTON = "grid h-11 w-11 place-items-center rounded-full transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-40";

export default function BarreVersets({ isLocalMode, onSurligner, onReferences, onCopier, onComparer, onAnnuler, onAssistant }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.animate?.(
      [{ opacity: 0, transform: "translateY(16px) scale(0.96)" }, { opacity: 1, transform: "translateY(0) scale(1)" }],
      { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  }, []);
  const connexion = isLocalMode ? " (connexion requise)" : "";
  const actions = [
    { nom: `Surligner${connexion}`, Icone: Highlighter, onClick: onSurligner, off: isLocalMode, style: "brand-gradient text-white shadow-sm" },
    { nom: "Références", Icone: Link2, onClick: onReferences, style: "text-primary hover:bg-muted" },
    { nom: "Copier", Icone: Copy, onClick: onCopier, style: "text-primary hover:bg-muted" },
    ...(onComparer ? [{ nom: "Comparer les versions", Icone: Columns2, onClick: onComparer, style: "text-primary hover:bg-muted" }] : []),
    { nom: `Note${connexion}`, Icone: StickyNote, onClick: onSurligner, off: isLocalMode, style: "text-primary hover:bg-muted" },
  ];
  // 1.4.16 : au-dessus du menu du bas ET de la barre de navigation d'Android (--sa-bottom), avec un vrai espace.
  return (
    <div className="fixed left-0 right-0 z-30 flex justify-center px-4 bottom-[calc(var(--sa-bottom)_+_78px)] md:bottom-6">
      <div ref={ref} role="toolbar" aria-label="Actions sur les versets choisis" className="flex items-center gap-1 rounded-full border border-border bg-background/95 p-1.5 shadow-lg backdrop-blur-xl">
        {actions.map(({ nom, Icone, onClick, off, style }) => (
          <button key={nom} type="button" onClick={onClick} disabled={off} title={nom} aria-label={nom} className={`${BOUTON} ${style}`}>
            <Icone className="h-5 w-5" />
          </button>
        ))}
        {onAssistant && (
          <>
            <span className="mx-0.5 h-7 w-px bg-border" aria-hidden="true" />
            <button type="button" onClick={onAssistant} title="Demander à l'assistant biblique" aria-label="Demander à l'assistant biblique" className={`${BOUTON} border border-[#d6aa5a]/70 bg-[#fff6e0] text-[#8a5d0e] dark:bg-[#2a1f12] dark:text-[#FFD66E]`}>
              <Sparkles className="h-5 w-5" />
            </button>
          </>
        )}
        <span className="mx-0.5 h-7 w-px bg-border" aria-hidden="true" />
        <button type="button" onClick={onAnnuler} title="Annuler la sélection" aria-label="Annuler la sélection" className={`${BOUTON} text-foreground/60 hover:bg-muted`}>
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
