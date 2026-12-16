// 1.4.25 (lot D) — Créer un sondage dans un groupe : une question, 2 à 10 réponses, une ou plusieurs réponses permises.
import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Plus, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useBackHandler } from "@/hooks/useBackHandler";

const MAX = 10;

export default function CreerSondage({ conversationId, onFermer, onCree }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  useBackHandler(true, onFermer);

  const remplies = options.map((o) => o.trim()).filter(Boolean);
  const pret = question.trim() && new Set(remplies.map((o) => o.toLowerCase())).size >= 2 && !envoi;

  const creer = async () => {
    if (!pret) return;
    setEnvoi(true);
    setErreur("");
    try {
      await base44.functions.invoke("creerSondage", { conversation_id: conversationId, question: question.trim(), options: remplies, multiple });
      onCree?.();
      onFermer();
    } catch (e) {
      setErreur(e?.message || "Sondage non créé.");
      setEnvoi(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 sm:items-center" onClick={onFermer}>
      <div
        className="w-full max-w-md rounded-t-3xl bg-card p-4 shadow-2xl sm:rounded-3xl"
        style={{ paddingBottom: "calc(var(--sa-bottom, 0px) + 1rem)" }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Nouveau sondage"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Nouveau sondage</h2>
          <button type="button" onClick={onFermer} className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted" aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>
        <label className="mt-3 block text-xs font-semibold text-foreground/60" htmlFor="sondage-question">Question</label>
        <input
          id="sondage-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={200}
          autoFocus
          placeholder="Ex. : Quel jour pour la sortie ?"
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary selectable"
        />
        <div className="mt-3 text-xs font-semibold text-foreground/60">Réponses</div>
        <div className="mt-1 max-h-64 space-y-1.5 overflow-y-auto">
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input
                value={o}
                onChange={(e) => setOptions((l) => l.map((x, j) => (j === i ? e.target.value : x)))}
                maxLength={80}
                placeholder={`Réponse ${i + 1}`}
                aria-label={`Réponse ${i + 1}`}
                className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary selectable"
              />
              {options.length > 2 && (
                <button type="button" onClick={() => setOptions((l) => l.filter((_, j) => j !== i))} className="grid h-9 w-9 place-items-center rounded-full text-foreground/50 hover:bg-muted" aria-label={`Retirer la réponse ${i + 1}`}>
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
        {options.length < MAX && (
          <button type="button" onClick={() => setOptions((l) => [...l, ""])} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary">
            <Plus className="h-4 w-4" /> Ajouter une réponse
          </button>
        )}
        <label className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
          <span>Plusieurs réponses possibles</span>
          <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} className="h-5 w-5 accent-[hsl(var(--primary))]" />
        </label>
        {erreur && <div className="mt-2 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600">{erreur}</div>}
        <button type="button" disabled={!pret} onClick={creer} className="mt-4 w-full rounded-full brand-gradient py-3 text-sm font-bold text-white disabled:opacity-50">
          {envoi ? "Envoi…" : "Envoyer le sondage"}
        </button>
      </div>
    </div>,
    document.body,
  );
}
