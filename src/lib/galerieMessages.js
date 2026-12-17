// 1.4.30 — Galerie intégrée aux messages (grille des photos/vidéos du téléphone) : plugin natif ChayGalerie.
// Réservée à l'app Android 13+ (le plugin renvoie disponible:false ailleurs) ; sinon l'app garde le sélecteur
// de fichiers du système. preparerEnvoi() copie les médias choisis dans le cache et les relit en File à envoyer.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { estNatif } from "./chayConversation.js";

const ChayGalerie = registerPlugin("ChayGalerie");

/** L'app peut-elle tenter la grille native ? (Android seulement ; le plugin tranche ensuite selon la version.) */
export function galerieNativePossible() {
  return estNatif() && Capacitor.getPlatform?.() === "android";
}

/** { disponible, refuse, medias:[{ id, uri, type:"image"|"video", duree, apercu }] }. */
export async function listerMedias({ limite = 60, decalage = 0 } = {}) {
  const r = await ChayGalerie.listerRecents({ limite, decalage });
  return {
    disponible: r?.disponible !== false,
    refuse: Boolean(r?.refuse),
    medias: Array.isArray(r?.medias) ? r.medias : [],
  };
}

/** Prépare les médias choisis et les renvoie en objets File prêts à envoyer. hd=false : photos allégées. */
export async function preparerEnvoi(uris, hd) {
  const r = await ChayGalerie.preparerEnvoi({ uris, hd: Boolean(hd) });
  const fichiers = Array.isArray(r?.fichiers) ? r.fichiers : [];
  const out = [];
  for (const f of fichiers) {
    try {
      const rep = await window.fetch(Capacitor.convertFileSrc(`file://${f.chemin}`));
      const blob = await rep.blob();
      out.push(new File([blob], f.nom || "media", { type: f.type || blob.type || "application/octet-stream" }));
    } catch {
      // un média illisible est simplement ignoré
    }
  }
  return out;
}
