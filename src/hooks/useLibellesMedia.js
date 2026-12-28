import { useEffect, useReducer } from "react";
import { base44 } from "@/api/base44Client";

// Noms des sections du multimédia choisis par l'admin (Radio, Musique, Prédications…), vus par tous les membres.
// Rangés dans MediaOrder (déjà en place depuis la 1.3.9), ligne « libelles:sections », champ `ids` = { id: nom }.
// Un nom vide ou absent : le nom d'origine (src/lib/mediaConstants.js).
// 1.4.33 : même chose pour la petite phrase sous le nom (ligne « descriptions:sections », 120 caractères au plus) ;
// vide : la phrase d'origine (SOUS_TITRES dans CategoryGrid.jsx). Modifiable dans l'admin › Multimédia › Sections.
export const CLE_LIBELLES = "libelles:sections";
export const CLE_DESCRIPTIONS = "descriptions:sections";
export const MAX_LIBELLE = 40;
export const MAX_DESCRIPTION = 120;

/** Garde seulement des textes propres : texte, sans espaces en trop, `max` caractères au plus. */
export function nettoyerTextes(v, max) {
  const out = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [id, texte] of Object.entries(v)) {
    const propre = typeof texte === "string" ? texte.replace(/\s+/g, " ").trim().slice(0, max) : "";
    if (/^[a-z0-9_-]{1,30}$/.test(id) && propre) out[id] = propre;
  }
  return out;
}

export const nettoyerLibelles = (v) => nettoyerTextes(v, MAX_LIBELLE);

function creerTextesSections(cle, max, quoi) {
  let textes = {};
  let ligneId = null;
  let chargement = null;
  const abonnes = new Set();
  const prevenir = () => abonnes.forEach((f) => f());

  const charger = () => {
    if (!chargement) {
      chargement = base44.entities.MediaOrder.filter({ key: cle }, "-created_date", 1)
        .then((rows) => {
          const r = Array.isArray(rows) ? rows[0] : null;
          ligneId = r?.id || null;
          textes = nettoyerTextes(r?.ids, max);
        })
        .catch(() => {})
        .finally(prevenir);
    }
    return chargement;
  };

  const useTextes = () => {
    const [, rafraichir] = useReducer((x) => x + 1, 0);
    useEffect(() => {
      abonnes.add(rafraichir);
      charger();
      return () => abonnes.delete(rafraichir);
    }, []);
    return textes;
  };

  const enregistrer = async (id, texte) => {
    await charger();
    const avant = textes;
    const suivant = { ...textes };
    const propre = String(texte || "").replace(/\s+/g, " ").trim().slice(0, max);
    if (propre) suivant[id] = propre; else delete suivant[id];
    textes = suivant;
    prevenir();
    try {
      const rec = ligneId
        ? await base44.entities.MediaOrder.update(ligneId, { ids: suivant })
        : await base44.entities.MediaOrder.create({ key: cle, ids: suivant });
      if (rec?.id) ligneId = rec.id;
    } catch (err) {
      textes = avant;
      prevenir();
      throw new Error(`${quoi} non enregistré${quoi === "Nom" ? "" : "e"} : ${err?.message || err}`);
    }
  };

  return { useTextes, enregistrer };
}

const libelles = creerTextesSections(CLE_LIBELLES, MAX_LIBELLE, "Nom");
const descriptions = creerTextesSections(CLE_DESCRIPTIONS, MAX_DESCRIPTION, "Description");

/** { id: nom } choisi par l'admin. */
export const useLibellesMedia = libelles.useTextes;
/** Admin : nouveau nom d'une section (vide = nom d'origine). Lève une erreur lisible. */
export const enregistrerLibelle = libelles.enregistrer;
/** { id: phrase } choisie par l'admin (1.4.33). */
export const useDescriptionsMedia = descriptions.useTextes;
/** Admin : nouvelle phrase d'une section (vide = phrase d'origine). Lève une erreur lisible. */
export const enregistrerDescription = descriptions.enregistrer;
