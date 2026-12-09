// 1.4.15 : Multimédia ne doit jamais se vider à cause d'un réseau lent ou d'une erreur passagère.
// Chaque liste est demandée (avec un 2e essai) ; réussie, elle est gardée sur l'appareil (par compte) ;
// en échec, on reprend la dernière copie gardée au lieu d'une liste vide (avant : sections disparues).
import { getCachedJson, setCachedJson } from "./offlineCache.js";

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const cleDe = (userId, nom) => `media-repli-v1:${userId || "visiteur"}:${nom}`;

export async function chargerAvecRepli(nom, userId, demander, { lire = getCachedJson, ecrire = setCachedJson, pause = 1500 } = {}) {
  for (let essai = 0; essai < 2; essai++) {
    try {
      const liste = await demander();
      if (Array.isArray(liste)) {
        ecrire(cleDe(userId, nom), liste).catch?.(() => {});
        return liste;
      }
    } catch {
      // réseau ou serveur : 2e essai, puis la copie gardée
    }
    if (essai === 0 && pause) await attendre(pause);
  }
  try {
    const copie = await lire(cleDe(userId, nom));
    return Array.isArray(copie) ? copie : [];
  } catch {
    return [];
  }
}
