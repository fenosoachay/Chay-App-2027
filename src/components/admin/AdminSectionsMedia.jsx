// 1.4.33 — Admin › Multimédia › Sections : nom et petite phrase de chaque section (tuiles du multimédia et bandeau
// en haut de la section). Enregistré en quittant le champ (ou Entrée) ; vu aussitôt par tous les membres, sans mise
// à jour de l'appli. Champ vidé : le texte d'origine revient.
import React, { useState } from "react";
import { useToast } from "@/components/ui/use-toast";
import { SOUS_TITRES, useSectionsOrdonnees } from "@/components/media/CategoryGrid";
import {
  enregistrerDescription, enregistrerLibelle, useDescriptionsMedia, MAX_DESCRIPTION, MAX_LIBELLE,
} from "@/hooks/useLibellesMedia";

function Champ({ valeurInitiale, origine, max, label, onEnregistrer }) {
  const [valeur, setValeur] = useState(valeurInitiale);
  const [etat, setEtat] = useState(""); // "" | "ok" | "erreur"
  const enregistrer = async () => {
    const v = valeur.replace(/\s+/g, " ").trim();
    if (v === valeurInitiale) return;
    try {
      await onEnregistrer(!v || v === origine ? "" : v);
      if (!v) setValeur(origine);
      setEtat("ok");
      setTimeout(() => setEtat(""), 1500);
    } catch {
      setEtat("erreur");
    }
  };
  return (
    <label className="block min-w-0">
      <span className="sr-only">{label}</span>
      <input
        value={valeur}
        maxLength={max}
        placeholder={origine}
        onChange={(e) => { setValeur(e.target.value); setEtat(""); }}
        onBlur={enregistrer}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        aria-label={label}
        className={`w-full rounded-xl border bg-background px-3 py-2 text-sm ${etat === "ok" ? "border-emerald-500" : etat === "erreur" ? "border-destructive" : "border-border focus:border-primary"}`}
      />
    </label>
  );
}

export default function AdminSectionsMedia() {
  const { toast } = useToast();
  const sections = useSectionsOrdonnees();
  const descriptions = useDescriptionsMedia();
  const erreur = (e) => { toast({ title: "Non enregistré", description: e.message, variant: "destructive" }); throw e; };
  return (
    <div className="space-y-2">
      <p className="mb-3 text-sm text-foreground/60">
        Le nom et la petite phrase affichés sur chaque tuile du multimédia et en haut de la section. Champ vidé : le texte d'origine revient.
        La description d'une playlist ou d'un contenu se change avec son crayon (Musique, Vidéo, Playlists…).
      </p>
      {sections.map((c) => {
        const Icone = c.icon;
        const origineNom = c.labelOrigine || c.label;
        const origineDesc = SOUS_TITRES[c.id] || "";
        return (
          <div key={c.id} className="grid items-center gap-2 rounded-2xl border border-border p-3 md:grid-cols-[9rem_1fr_1.6fr]">
            <div className="flex items-center gap-2 font-bold text-primary">
              {Icone && <Icone className="h-4 w-4 shrink-0" />}
              <span className="truncate">{origineNom}</span>
            </div>
            <Champ
              key={`nom-${c.label}`}
              valeurInitiale={c.label}
              origine={origineNom}
              max={MAX_LIBELLE}
              label={`Nom de la section ${origineNom}`}
              onEnregistrer={(v) => enregistrerLibelle(c.id, v).catch(erreur)}
            />
            <Champ
              key={`desc-${descriptions[c.id] || ""}`}
              valeurInitiale={descriptions[c.id] || origineDesc}
              origine={origineDesc}
              max={MAX_DESCRIPTION}
              label={`Description de la section ${origineNom}`}
              onEnregistrer={(v) => enregistrerDescription(c.id, v).catch(erreur)}
            />
          </div>
        );
      })}
    </div>
  );
}
