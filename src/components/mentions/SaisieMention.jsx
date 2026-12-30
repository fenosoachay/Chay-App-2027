// 1.4.35 : en tapant « @ » dans un message de groupe ou un commentaire, la liste des personnes s'ouvre ; toucher un
// nom l'écrit (« @Prénom Nom »). Utilisation : const m = useSaisieMention(valeur, setValeur, refChamp, candidats) ;
// sur le champ : onChange (après setValeur) et onSelect -> m.maj ; onKeyDown -> m.onKeyDown ; à côté :
// <ListeMentions mention={m} /> dans un parent « relative ».
import React, { useCallback, useState } from "react";
import { decouperMentions, insererMention, requeteMention, suggestionsMention } from "@/lib/mentions";

export function useSaisieMention(valeur, setValeur, refChamp, candidats) {
  const [req, setReq] = useState(null);
  const [indice, setIndice] = useState(0);
  const maj = useCallback(() => {
    const el = refChamp.current;
    if (!el) return;
    const pos = typeof el.selectionStart === "number" ? el.selectionStart : String(el.value || "").length;
    setReq(requeteMention(String(el.value || "").slice(0, pos)));
    setIndice(0);
  }, [refChamp]);
  const suggestions = req ? suggestionsMention(req.q, candidats) : [];
  const choisir = (c) => {
    const el = refChamp.current;
    const courant = el ? String(el.value || "") : String(valeur || "");
    const pos = el && typeof el.selectionStart === "number" ? el.selectionStart : courant.length;
    const r = insererMention(courant, pos, req?.debut ?? pos, c.nom);
    setValeur(r.valeur);
    setReq(null);
    requestAnimationFrame(() => { try { el?.focus(); el?.setSelectionRange(r.curseur, r.curseur); } catch { /* champ fermé */ } });
  };
  const onKeyDown = (e) => {
    if (!suggestions.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setIndice((i) => (i + 1) % suggestions.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndice((i) => (i - 1 + suggestions.length) % suggestions.length); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choisir(suggestions[indice] || suggestions[0]); }
    else if (e.key === "Escape") { e.preventDefault(); setReq(null); }
  };
  return { suggestions, choisir, maj, onKeyDown, indice, fermer: () => setReq(null) };
}

export function ListeMentions({ mention, className = "" }) {
  if (!mention?.suggestions?.length) return null;
  return (
    <ul
      role="listbox"
      aria-label="Mentionner quelqu'un"
      className={`absolute bottom-full left-0 z-40 mb-2 max-h-60 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-border bg-popover p-1 text-popover-foreground shadow-xl ${className}`}
    >
      {mention.suggestions.map((c, i) => (
        <li key={c.id} role="option" aria-selected={i === mention.indice}>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()} // le clavier reste ouvert
            onClick={() => mention.choisir(c)}
            className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm ${i === mention.indice ? "bg-muted" : "hover:bg-muted"}`}
          >
            {c.avatar ? <img src={c.avatar} alt="" className="h-7 w-7 rounded-full object-cover" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{String(c.nom).slice(0, 1)}</span>}
            <span className="truncate font-semibold">{c.nom}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Texte avec les mentions en couleur ; `arobase` faux (commentaires) : le « @ » n'est pas affiché. */
export function TexteMentions({ texte, noms, arobase = false, clair = false }) {
  return decouperMentions(texte, noms).map((m, i) => (m.mention
    ? <span key={i} className={`font-bold ${clair ? "text-white underline underline-offset-2" : "text-primary"}`}>{arobase ? m.texte : m.texte.slice(1)}</span>
    : <React.Fragment key={i}>{m.texte}</React.Fragment>));
}
