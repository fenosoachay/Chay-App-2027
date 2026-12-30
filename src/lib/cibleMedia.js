// 1.4.35 : contenu visé par une notification ou un lien (Multimédia) encore en cours de chargement. Tant que c'est
// le cas, les vues n'affichent PAS « plus disponible » mais le logo Chay qui clignote (ChargementChay).
import { createContext, useContext } from "react";

export const CibleMediaContext = createContext({ enCours: false, horsLigne: false });
export const useCibleMedia = () => useContext(CibleMediaContext);

/**
 * Charge la cible jusqu'à réussir : une erreur réseau n'est pas « introuvable ». `charger` renvoie une promesse ;
 * en échec, nouvel essai après 2 s, 4 s, 8 s… (max 15 s). `actif()` faux : on arrête (page quittée, autre cible).
 */
export async function chargerJusquaReussir(charger, { actif = () => true, surEchec = () => {}, attendre = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let delai = 2000;
  for (let essai = 1; actif(); essai++) {
    try {
      return await charger();
    } catch (err) {
      surEchec(err, essai);
      await attendre(delai);
      delai = Math.min(delai * 2, 15000);
    }
  }
  return null;
}

/** Le serveur dit vraiment « n'existe pas / pas pour vous » (404, 403) ; le reste (réseau, 5xx) se réessaie. */
export const estIntrouvable = (err) => [403, 404].includes(err?.status);

/** Lecture d'un enregistrement par id : null s'il n'existe pas ; les erreurs réseau se réessaient (voir ci-dessus). */
export const lireOuNull = (promesse) => promesse.catch((err) => { if (estIntrouvable(err)) return null; throw err; });
