// 1.4.13 : section « En service » (message de Chay, cartes des personnes). Fonctions pures, testées.
// Léger exprès : importé par la messagerie.

// Message de « Chay » qui demande à une personne d'En service si on peut la contacter
// (écrit par pocketbase/pb_hooks/lib/enService.js) : l'appli ajoute dessous les deux boutons.
export const MARQUE_SERVICE = "la section « En service »";
export function estDemandeService(texte) {
  const t = String(texte || "");
  return t.startsWith("Shalom") && t.includes(MARQUE_SERVICE);
}

/** Le profil d'une personne d'En service s'ouvre-t-il ? (le serveur ne donne user_id qu'aux lecteurs autorisés) */
export const profilOuvrable = (fiche) => Boolean(fiche?.user_id) && fiche?.disponibilite === "disponible";

/** Ce qu'affiche la carte : « disponible », « indisponible » (choix de la personne ou pas de compte associé). */
export function etatFiche(fiche) {
  return profilOuvrable(fiche) ? "disponible" : "indisponible";
}
