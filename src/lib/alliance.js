// 1.4.18 : vocabulaire de l'Église Chay : « Ancienne Alliance » et « Nouvelle Alliance » (fr), « Old/New Covenant »
// (en), « Antiguo/Nuevo Pacto » (es), « Fanekena Taloha/Vaovao » (mg). Règle du projet (README, CLAUDE.md).
// Ce module est l'outil de conversion des anciens textes (données des Bibles, dictionnaire, base) : il est donc le
// seul endroit, avec la reconnaissance de ce que tape l'utilisateur, qui contient l'ancien mot.
// Le texte même des Écritures n'est jamais modifié (ex. Hébreux 9.16, où le mot appartient à la traduction).

const ANCIEN = "Testament";

/** Remplacements français, du plus précis au plus général (accord : « le Nouveau » -> « la Nouvelle »). */
const FR = [
  [`Du Nouveau ${ANCIEN}`, "De la Nouvelle Alliance"],
  [`du Nouveau ${ANCIEN}`, "de la Nouvelle Alliance"],
  [`Au Nouveau ${ANCIEN}`, "À la Nouvelle Alliance"],
  [`au Nouveau ${ANCIEN}`, "à la Nouvelle Alliance"],
  [`Le Nouveau ${ANCIEN}`, "La Nouvelle Alliance"],
  [`le Nouveau ${ANCIEN}`, "la Nouvelle Alliance"],
  [`Nouveau ${ANCIEN}`, "Nouvelle Alliance"],
  [`nouveau ${ANCIEN.toLowerCase()}`, "nouvelle alliance"],
  [`Ancien ${ANCIEN}`, "Ancienne Alliance"],
  [`ancien ${ANCIEN.toLowerCase()}`, "ancienne alliance"],
  [`deux ${ANCIEN}s`, "deux Alliances"],
];
const EN = [[`New ${ANCIEN}`, "New Covenant"], [`Old ${ANCIEN}`, "Old Covenant"], [`new ${ANCIEN.toLowerCase()}`, "new covenant"], [`old ${ANCIEN.toLowerCase()}`, "old covenant"]];
const ES = [[`Nuevo ${ANCIEN}o`, "Nuevo Pacto"], [`Antiguo ${ANCIEN}o`, "Antiguo Pacto"]];
const MG = [[`${ANCIEN}a Taloha`, "Fanekena Taloha"], [`${ANCIEN}a Vaovao`, "Fanekena Vaovao"]];

const appliquer = (texte, liste) => liste.reduce((t, [a, b]) => t.split(a).join(b), String(texte));

/** Texte (français par défaut) avec le vocabulaire de l'Alliance. */
export function versAlliance(texte, langue = "fr") {
  const liste = langue === "en" ? EN : langue === "es" ? ES : langue === "mg" ? MG : [...FR, ...EN, ...ES, ...MG];
  return appliquer(texte, liste);
}

/** Le texte contient-il encore l'ancien mot (hors Écritures) ? */
export const contientAncienMot = (texte) => String(texte).toLowerCase().includes(ANCIEN.toLowerCase());

/** Clé de structure des fichiers Bible : avant -> après (« OT » / « NT » à l'intérieur ne changent pas). */
export const CLE_AVANT = ANCIEN.toLowerCase();
export const CLE_APRES = "alliance";
