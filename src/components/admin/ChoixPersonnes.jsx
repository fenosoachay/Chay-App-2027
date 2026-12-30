// 1.4.35 : Admin › « Spécialement pour » : choisir une ou plusieurs personnes, une par une (recherche par nom).
// Rempli : seules ces personnes (et les admins) voient le contenu et reçoivent sa notification (règle du serveur).
import React, { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { dedupeProfiles } from "@/hooks/usePresence";
import { plier } from "@/lib/rechercheGlobale";

export default function ChoixPersonnes({ value, onChange }) {
  const choisis = useMemo(() => (Array.isArray(value) ? value.filter(Boolean) : []), [value]);
  const [profils, setProfils] = useState(null);
  const [cherche, setCherche] = useState("");
  useEffect(() => {
    base44.entities.MemberProfile.list("display_name", 2000)
      .then((rows) => setProfils(dedupeProfiles((Array.isArray(rows) ? rows : []).filter((p) => p.created_by_id && !p.systeme))))
      .catch(() => setProfils([]));
  }, []);
  const parId = useMemo(() => new Map((profils || []).map((p) => [p.created_by_id, p])), [profils]);
  const trouves = useMemo(() => {
    const q = plier(cherche.trim());
    if (!q || !profils) return [];
    return profils.filter((p) => !choisis.includes(p.created_by_id) && plier(p.display_name).includes(q)).slice(0, 8);
  }, [profils, cherche, choisis]);
  const ajouter = (id) => { onChange([...choisis, id]); setCherche(""); };
  const retirer = (id) => onChange(choisis.filter((x) => x !== id));

  return (
    <div className="space-y-2">
      {choisis.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {choisis.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-sm font-bold text-primary">
              {parId.get(id)?.display_name || "Membre"}
              <button type="button" onClick={() => retirer(id)} className="grid h-6 w-6 place-items-center rounded-full hover:bg-primary/20" aria-label={`Retirer ${parId.get(id)?.display_name || "ce membre"}`}>
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" aria-hidden="true" />
        <input
          type="search"
          value={cherche}
          onChange={(e) => setCherche(e.target.value)}
          placeholder="Ajouter une personne (tapez son nom)…"
          aria-label="Ajouter une personne"
          className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>
      {trouves.length > 0 && (
        <ul className="overflow-hidden rounded-xl border border-border">
          {trouves.map((p) => (
            <li key={p.created_by_id}>
              <button type="button" onClick={() => ajouter(p.created_by_id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
                {p.avatar_url ? <img src={p.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" /> : <span className="h-7 w-7 rounded-full bg-primary/10" />}
                <span className="truncate">{p.display_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {cherche.trim().length > 0 && profils && !trouves.length && <p className="text-xs text-foreground/60">Personne de ce nom.</p>}
    </div>
  );
}
