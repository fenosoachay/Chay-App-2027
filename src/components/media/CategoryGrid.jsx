import React, { useState } from "react";
import { CATEGORIES } from "@/lib/mediaConstants";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { CLE_SECTIONS, appliquerOrdre } from "@/lib/ordreMedia";
import { enregistrerOrdreMedia, useOrdreMedia } from "@/hooks/useOrdreMedia";
import CadenasOrdre from "@/components/media/CadenasOrdre";
import ListeTriable from "@/components/media/ListeTriable";
import { enregistrerLibelle, useDescriptionsMedia, useLibellesMedia } from "@/hooks/useLibellesMedia";

// Petite description sous le nom de chaque section (design Aurore, décembre 2026).
export const SOUS_TITRES = {
  radio: "Radio Chay en direct", music: "Louange et chants", sermons: "Messages et enseignements", films: "Films chrétiens",
  youtube: "Cultes et vidéos", articles: "À lire", gallery: "Photos de l'église", paroles: "Paroles des chants",
  verset: "Références des versets de nos cultes dominicaux", playlist: "Vos favoris",
};

/** Sections du multimédia dans l'ordre et avec les noms choisis par l'admin (nouvelles sections à la fin). */
export function useSectionsOrdonnees() {
  const ids = useOrdreMedia(CLE_SECTIONS);
  const libelles = useLibellesMedia();
  return appliquerOrdre(CATEGORIES, ids, { nouveauxEnTete: false })
    .map((c) => (libelles[c.id] ? { ...c, label: libelles[c.id], labelOrigine: c.label } : c));
}

/** Champ du nom d'une section (admin) : enregistré quand on quitte le champ ou appuie sur Entrée. */
function NomSection({ section, onErreur }) {
  const [valeur, setValeur] = useState(section.label);
  const enregistrer = () => {
    const v = valeur.trim();
    if (v === section.label) return;
    // Nom remis à celui d'origine (ou vidé) : on efface le nom personnalisé.
    const origine = section.labelOrigine || section.label;
    enregistrerLibelle(section.id, !v || v === origine ? "" : v).catch(onErreur);
    if (!v) setValeur(origine);
  };
  return (
    <input
      value={valeur}
      maxLength={40}
      onChange={(e) => setValeur(e.target.value)}
      onBlur={enregistrer}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={`Nom de la section ${section.labelOrigine || section.label}`}
      className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1 font-bold"
    />
  );
}

export default function CategoryGrid({ onOpen, radioPlaying, onToggleRadio: _onToggleRadio }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";
  const sections = useSectionsOrdonnees();
  const descriptions = useDescriptionsMedia(); // 1.4.33 : phrase choisie dans l'admin, sinon celle d'origine
  const [verrouille, setVerrouille] = useState(true);

  const reordonner = (next) => {
    enregistrerOrdreMedia(CLE_SECTIONS, next.map((c) => c.id))
      .catch((e) => toast({ title: "Ordre non enregistré", description: e.message, variant: "destructive" }));
  };

  // Admin, cadenas ouvert : sections en liste, glisser-déposer au doigt (même mécanisme que YouTube).
  if (isAdmin && !verrouille) {
    return (
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-primary">Glissez les sections pour changer leur ordre, et touchez un nom pour le modifier (vu par tous les membres).</p>
          <CadenasOrdre verrouille={false} onBascule={() => setVerrouille(true)} libelle="les sections" />
        </div>
        <ListeTriable
          id="sections-multimedia"
          items={sections}
          onReorder={reordonner}
          renderRow={(c) => (
            <>
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${c.tone} text-white`}>
                <c.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <NomSection section={c} onErreur={(e) => toast({ title: "Nom non enregistré", description: e.message, variant: "destructive" })} />
            </>
          )}
        />
      </div>
    );
  }

  return (
    <div>
    {isAdmin && (
      <div className="mb-3 flex justify-end">
        <CadenasOrdre verrouille onBascule={() => setVerrouille(false)} libelle="les sections" />
      </div>
    )}
    {/* Décembre 2026 : design « Aurore » : cartes en verre sur 2 colonnes (3 à 4 sur tablette et ordinateur),
        icône aux couleurs de la section, nom et petite description. */}
    {/* 1.4.31 : toutes les cases ont la même taille (la hauteur de la plus haute, ex. « Verset »). */}
    <div className="grid auto-rows-fr grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
      {/* « Votre Playlist » est visible pour TOUS les utilisateurs, admins inclus. */}
      {sections.map((c) => {
        const Icon = c.icon;
        const isRadio = c.id === "radio";
        return (
          <button
            key={c.id}
            onClick={() => onOpen(c.id)}
            className="chay-aurore-carte group flex min-h-[5.5rem] min-w-0 items-center gap-2.5 rounded-[1.25rem] px-3 py-3.5 text-left transition-transform duration-200 active:scale-[0.97] md:min-h-[6.5rem] md:p-5"
          >
            <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-[0.9rem] bg-gradient-to-br ${c.tone} text-white shadow-md md:h-16 md:w-16 md:rounded-[1rem]`}>
              <Icon className="h-6 w-6 md:h-8 md:w-8" />
              {isRadio && radioPlaying && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-red-500 animate-pulse" aria-label="En direct" />}
            </span>
            <span className="min-w-0">
              <span className="block break-words text-base font-extrabold leading-tight md:text-lg">{c.label}</span>
              <span className="mt-0.5 line-clamp-3 text-[0.8125rem] leading-snug text-foreground/60 md:text-sm">
                {isRadio && radioPlaying ? "En direct maintenant" : descriptions[c.id] || SOUS_TITRES[c.id] || ""}
              </span>
            </span>
          </button>
        );
      })}
    </div>
    </div>
  );
}