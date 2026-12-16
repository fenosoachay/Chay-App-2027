// 1.4.22 (lot 4) — Transférer un ou plusieurs messages vers 1 à 5 conversations (route serveur transfererMessages :
// le texte, la photo et la pièce jointe sont recopiés depuis le message d'origine, marqué « Transféré »).
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Forward, Loader2, Search, Users, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import Avatar from "@/components/messages/Avatar";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { useBackHandler } from "@/hooks/useBackHandler";
import { plier } from "@/lib/rechercheGlobale";

const MAX = 5;

export default function TransfertSheet({ messageIds, user, onClose, onDone }) {
  useBackHandler(true, onClose);
  const { nameOf, avatarOf } = useMemberDirectory();
  const [convs, setConvs] = useState(null);
  const [q, setQ] = useState("");
  const [choix, setChoix] = useState([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    base44.entities.Conversation.list("-updated_date", 300)
      .then((l) => setConvs((l || []).filter((c) => (c.participant_ids || []).includes(user.id) && !c.supprime)))
      .catch(() => setConvs([]));
  }, [user.id]);

  const nom = (c) => {
    if (c.type === "group") return String(c.name || "Groupe");
    const autre = (c.participant_ids || []).find((id) => id !== user.id);
    return autre ? nameOf(autre) : "Moi (notes)";
  };
  const photo = (c) => {
    if (c.type === "group") return c.photo_url || "";
    const autre = (c.participant_ids || []).find((id) => id !== user.id);
    return autre ? avatarOf(autre) : "";
  };
  const liste = useMemo(() => {
    const t = plier(q.trim());
    return (convs || []).filter((c) => !t || plier(nom(c)).includes(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convs, q]);

  const envoyer = async () => {
    if (!choix.length) return;
    setEnvoi(true);
    setErreur("");
    try {
      const r = await base44.functions.invoke("transfererMessages", { message_ids: messageIds, conversation_ids: choix });
      onDone?.(r?.data?.transferes || 0, choix.length);
      onClose();
    } catch (e) {
      setErreur(e?.message || "Transfert impossible. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose} role="presentation">
      <div role="dialog" aria-label="Transférer" className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-[1.75rem] bg-card p-5 shadow-2xl sm:rounded-[1.75rem]" style={{ paddingBottom: "calc(var(--sa-bottom, 0px) + 1.25rem)" }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-extrabold">Transférer {messageIds.length > 1 ? `${messageIds.length} messages` : "le message"}</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-full bg-muted"><X className="h-4 w-4" /></button>
        </div>
        <div className="mb-2 flex items-center gap-2 rounded-full border border-border px-3 py-2">
          <Search className="h-4 w-4 text-foreground/40" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une conversation" className="flex-1 bg-transparent text-sm outline-none" />
        </div>
        <p className="mb-2 text-xs text-foreground/50">Jusqu'à {MAX} conversations.</p>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {convs === null && <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}
          {liste.map((c) => {
            const coche = choix.includes(c.id);
            const plein = !coche && choix.length >= MAX;
            return (
              <button key={c.id} type="button" disabled={plein} onClick={() => setChoix((l) => (coche ? l.filter((x) => x !== c.id) : [...l, c.id]))} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-muted disabled:opacity-40">
                {c.type === "group" && !photo(c) ? <span className="grid h-10 w-10 place-items-center rounded-full brand-gradient text-white"><Users className="h-4 w-4" /></span> : <Avatar name={nom(c)} src={photo(c)} size={40} />}
                <span className="min-w-0 flex-1 truncate font-semibold">{nom(c)}</span>
                <span className={`grid h-6 w-6 place-items-center rounded-full border ${coche ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{coche && <Check className="h-4 w-4" />}</span>
              </button>
            );
          })}
        </div>
        {erreur && <p role="alert" className="mt-2 text-sm text-red-600">{erreur}</p>}
        <button type="button" disabled={!choix.length || envoi} onClick={envoyer} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full brand-gradient py-3 text-sm font-bold text-white disabled:opacity-50">
          {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Forward className="h-4 w-4" />} Envoyer{choix.length ? ` (${choix.length})` : ""}
        </button>
      </div>
    </div>,
    document.body,
  );
}
