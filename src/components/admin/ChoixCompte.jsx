import React, { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { initiales } from "@/lib/menuEglise";
import { plier } from "@/lib/rechercheGlobale"; // 1.4.21 : recherche sans accents (ç, é, œ…)

// 1.4.13 : Admin › Personnel : associer la fiche au compte de la personne (champ user_id). À l'enregistrement, Chay
// lui demande si les membres peuvent la contacter depuis « En service » ; elle seule choisit.
const ETATS = {
  disponible: ["Disponible", "#14876c", "#e3f8f2"],
  indisponible: ["Pas disponible", "#a1325e", "#fde8f1"],
  "": ["Pas encore répondu", "#a66b00", "#fff4dc"],
};

export default function ChoixCompte({ value, onChange, onChangeChamp, donnees, cls }) {
  const [profils, setProfils] = useState(null);
  const [cherche, setCherche] = useState("");
  useEffect(() => {
    base44.entities.MemberProfile.list("display_name", 2000)
      .then((rows) => setProfils((Array.isArray(rows) ? rows : []).filter((p) => p.created_by_id && !p.systeme)))
      .catch(() => setProfils([]));
  }, []);
  const choisi = useMemo(() => profils?.find((p) => p.created_by_id === value) || null, [profils, value]);
  const trouves = useMemo(() => {
    const q = plier(cherche.trim());
    if (!q || !profils) return [];
    return profils.filter((p) => plier(p.display_name).includes(q)).slice(0, 8);
  }, [profils, cherche]);
  const [libelle, couleur, fond] = ETATS[donnees?.disponibilite || ""] || ETATS[""];
  const avatar = (p) => (
    <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 text-xs font-bold text-primary">
      {p.avatar_url ? <img src={p.avatar_url} alt="" className="h-full w-full object-cover" /> : initiales(p.display_name)}
    </span>
  );

  if (value) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2.5 rounded-xl border-2 border-primary/50 bg-primary/5 px-3 py-2">
          {choisi ? avatar(choisi) : null}
          <span className="min-w-0 flex-1 truncate text-sm font-bold">{choisi?.display_name || "Compte associé"}</span>
          <button type="button" onClick={() => onChange("")} className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" aria-label="Retirer le compte">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="rounded-full px-2 py-1 font-bold" style={{ color: couleur, background: fond }}>● {libelle}</span>
          <span>choisi par la personne</span>
          {choisi?.avatar_url && choisi.avatar_url !== donnees?.photo_url && (
            <button type="button" onClick={() => onChangeChamp?.("photo_url", choisi.avatar_url)} className="font-bold text-primary underline">
              Reprendre la photo du profil
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={cherche} onChange={(e) => setCherche(e.target.value)} placeholder={profils === null ? "Chargement des membres…" : "Chercher un membre par son nom"} className={`${cls} pl-9`} />
      </div>
      {trouves.length > 0 && (
        <div className="max-h-64 overflow-y-auto rounded-xl border border-border">
          {trouves.map((p) => (
            <button key={p.id} type="button" onClick={() => { onChange(p.created_by_id); setCherche(""); }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-muted">
              {avatar(p)}<span className="truncate font-semibold">{p.display_name}</span>
            </button>
          ))}
        </div>
      )}
      {cherche.trim() && profils && !trouves.length && <p className="text-xs text-muted-foreground">Aucun membre trouvé.</p>}
    </div>
  );
}
