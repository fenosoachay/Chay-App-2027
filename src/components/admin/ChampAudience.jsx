// 1.4.36 : « C'est pour » en une seule liste : Utilisateur, Membre, VIP, Spécialement pour. Un seul choix.
// « Spécialement pour » ouvre le choix des personnes (champ pour_qui) ; le niveau est alors « tous » (ce sont les
// personnes choisies qui comptent, règle du serveur). Tant qu'aucune personne n'est choisie, le champ reste vide,
// donc « obligatoire » : on ne peut pas enregistrer un contenu « spécial » pour personne.
import React, { useState } from "react";
import { AUDIENCES } from "@/lib/audience";
import ChoixPersonnes from "@/components/admin/ChoixPersonnes";

export const SPECIAL = "__special";

export default function ChampAudience({ value, onChange, donnees, onChangeChamp }) {
  const personnes = Array.isArray(donnees?.pour_qui) ? donnees.pour_qui.filter(Boolean) : [];
  const [special, setSpecial] = useState(personnes.length > 0);
  const choix = special ? SPECIAL : value || "";
  const choisir = (v) => {
    if (v === SPECIAL) {
      setSpecial(true);
      onChange(personnes.length ? "tous" : "");
      return;
    }
    setSpecial(false);
    onChangeChamp?.("pour_qui", []);
    onChange(v);
  };
  const changerPersonnes = (liste) => {
    onChangeChamp?.("pour_qui", liste);
    onChange(liste.length ? "tous" : "");
  };
  return (
    <div className="space-y-2">
      <select
        value={choix}
        onChange={(e) => choisir(e.target.value)}
        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
      >
        <option value="">— Choisir —</option>
        {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        <option value={SPECIAL}>Spécialement pour…</option>
      </select>
      {special && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
          <p className="mb-2 text-xs font-bold text-foreground/70">Seules ces personnes (et les admins) verront ce contenu et recevront sa notification.</p>
          <ChoixPersonnes value={personnes} onChange={changerPersonnes} />
          {!personnes.length && <p className="mt-2 text-xs font-semibold text-destructive">Choisissez au moins une personne.</p>}
        </div>
      )}
    </div>
  );
}
