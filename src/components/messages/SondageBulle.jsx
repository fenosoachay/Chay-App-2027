// 1.4.25 (lot D) — Sondage dans un groupe : on touche une réponse pour voter (ou retirer son vote), les barres et les
// pourcentages se mettent à jour pour tous en direct. L'auteur peut clore le sondage. Votes enregistrés par le serveur.
import React, { useState } from "react";
import { BarChart3, Check, Lock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import useMemberDirectory from "@/hooks/useMemberDirectory";

export default function SondageBulle({ message, userId, onErreur }) {
  const { nameOf } = useMemberDirectory();
  const [local, setLocal] = useState(null); // sondage affiché tout de suite, avant la réponse du serveur
  const [voirVotants, setVoirVotants] = useState(null);
  const majServeur = Date.parse(String(message.updated || message.updated_date || "").replace(" ", "T")) || 0;
  // La version locale (vote qui part) reste affichée jusqu'à ce que le serveur renvoie une version plus récente.
  const s = local && local.at > majServeur - 1000 ? local.s : message.sondage;
  if (!s || !Array.isArray(s.options)) return null;
  const votes = s.votes || {};
  const mesChoix = votes[userId] || [];
  const total = Object.keys(votes).length;
  const compte = (id) => Object.values(votes).filter((l) => Array.isArray(l) && l.includes(id)).length;
  const votants = (id) => Object.keys(votes).filter((u) => (votes[u] || []).includes(id));

  const appeler = async (nom, data, suivant) => {
    const avant = s;
    if (suivant) setLocal({ s: suivant, at: Date.now() });
    try {
      const r = await base44.functions.invoke(nom, data);
      if (r?.data?.sondage) setLocal({ s: r.data.sondage, at: Date.now() });
    } catch (e) {
      setLocal({ s: avant, at: Date.now() });
      onErreur?.(e?.message || "Action impossible.");
    }
  };
  const choisir = (id) => {
    if (s.ferme) return;
    const deja = mesChoix.includes(id);
    const choix = s.multiple ? (deja ? mesChoix.filter((x) => x !== id) : [...mesChoix, id]) : (deja ? [] : [id]);
    const v = { ...votes };
    if (choix.length) v[userId] = choix; else delete v[userId];
    appeler("voterSondage", { message_id: message.id, choix }, { ...s, votes: v });
  };

  return (
    <div className="w-[16.5rem] max-w-full rounded-2xl border border-border bg-card p-3 text-foreground shadow-sm">
      <div className="flex items-start gap-2">
        <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 text-sm font-bold leading-snug break-words">{s.question}</div>
      </div>
      <div className="mt-1 text-[0.72rem] text-foreground/50">
        {s.ferme ? "Sondage clos" : s.multiple ? "Plusieurs réponses possibles" : "Une seule réponse"} · {total} participant{total > 1 ? "s" : ""}
      </div>
      <div className="mt-2.5 space-y-1.5">
        {s.options.map((o) => {
          const n = compte(o.id);
          const pct = total ? Math.round((n / total) * 100) : 0;
          const moi = mesChoix.includes(o.id);
          return (
            <div key={o.id} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => choisir(o.id)}
                disabled={s.ferme}
                aria-pressed={moi}
                className={`relative min-w-0 flex-1 overflow-hidden rounded-xl border px-2.5 py-2 text-left text-sm transition ${moi ? "border-primary" : "border-border"} disabled:cursor-default`}
              >
                <span className="absolute inset-y-0 left-0 bg-primary/15 transition-[width] duration-300" style={{ width: `${pct}%` }} aria-hidden="true" />
                <span className="relative flex items-center gap-2">
                  <span className={`grid h-4 w-4 shrink-0 place-items-center ${s.multiple ? "rounded" : "rounded-full"} border ${moi ? "border-primary bg-primary text-primary-foreground" : "border-foreground/30"}`}>
                    {moi && <Check className="h-3 w-3" />}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{o.texte}</span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground/60">{pct} %</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setVoirVotants(voirVotants === o.id ? null : o.id)}
                disabled={!n}
                className="w-7 shrink-0 text-center text-xs font-semibold tabular-nums text-foreground/55 disabled:opacity-40"
                aria-label={`${n} vote${n > 1 ? "s" : ""} pour « ${o.texte} » : voir qui`}
              >
                {n}
              </button>
            </div>
          );
        })}
      </div>
      {voirVotants && (
        <div className="mt-2 rounded-xl bg-muted/70 px-2.5 py-1.5 text-xs text-foreground/70">
          {votants(voirVotants).map((u) => (u === userId ? "Vous" : nameOf(u))).join(", ") || "Personne"}
        </div>
      )}
      {s.par === userId && !s.ferme && (
        <button
          type="button"
          onClick={() => appeler("cloreSondage", { message_id: message.id }, { ...s, ferme: true })}
          className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-foreground/55 hover:text-foreground"
        >
          <Lock className="h-3.5 w-3.5" /> Clore le sondage
        </button>
      )}
    </div>
  );
}
