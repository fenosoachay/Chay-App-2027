// Couleurs de surlignage (highlight). Chaque couleur définit une paire :
//   - `light` : teinte appliquée en mode bright (clair)
//   - `dark`  : teinte appliquée en mode dark (sombre)
// L'ordre est conservé : la ième couleur bright correspond à la ième dark.
// Les ids historiques sont gardés pour rester compatibles avec les
// annotations déjà enregistrées (highlight_color stocké = id).
export const HIGHLIGHT_COLORS = [
  { id: "yellow", light: "#FFFF00", dark: "#6B5500" }, // jaune
  { id: "green", light: "#00FF00", dark: "#205C3B" },  // vert
  { id: "cyan", light: "#00FFFF", dark: "#155E68" },   // cyan
  { id: "purple", light: "#FF00FF", dark: "#713B79" }, // violet
  { id: "red", light: "#FF0000", dark: "#862D35" },    // rouge
  { id: "gray", light: "#C0C0C0", dark: "#454B54" },   // gris
];

// 1.4.15 : couleur libre choisie au cercle chromatique, enregistrée telle quelle (« #3fa7ff ») dans highlight_color.
export const estCouleurLibre = (id) => /^#[0-9a-f]{6}$/i.test(String(id || ""));
/** Couleur de surlignage d'un identifiant : une des couleurs prêtes, ou une couleur libre (un peu transparente). */
export function couleurSurlignage(id) {
  if (!id) return null;
  const pret = HIGHLIGHT_COLORS.find((c) => c.id === id);
  if (pret) return pret;
  if (!estCouleurLibre(id)) return null;
  const hex = String(id).toLowerCase();
  return { id: hex, light: `${hex}99`, dark: `${hex}66`, libre: true };
}

/** Teinte (0-360°) et saturation (0-1) au cercle chromatique → couleur « #rrggbb » (luminosité 50 %). */
export function couleurDuCercle(teinte, saturation) {
  const h = ((Number(teinte) % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, Number(saturation) || 0));
  const l = 0.5;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const hex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

// Retourne la couleur hexadécimale adaptée au mode courant ("bright" | "dark").
export function highlightHex(color, isDark) {
  if (!color) return undefined;
  return isDark ? color.dark : color.light;
}

// Langues proposées dans le lecteur (étiquettes courtes, sans drapeau).
export const LANGUAGES = [
  { id: "fr", label: "FR" },
  { id: "mg", label: "MG" },
];

// Textes bibliques : toujours lus depuis les fichiers locaux
// (public/data/bibles, voir src/lib/localBible.js). L'`id` est l'identifiant
// de traduction stocké avec les annotations (surlignages / notes) : il reste
// inchangé pour conserver celles déjà enregistrées.
export const VERSIONS = {
  fr: [
    {
      id: "fra_lsg",
      lang: "fr",
      label: "Louis Segond 1910 (LSG)",
      attribution: "Texte Louis Segond 1910 (domaine public).",
    },
    // 1.4.15 : versions du domaine public ; `fichier` = clé de LOCAL_BIBLES (localBible.js), `court` = sigle.
    { id: "fra_darby", lang: "fr", fichier: "fr_darby", court: "Darby", label: "Bible Darby (1885)", attribution: "Bible J.N. Darby 1885 (domaine public)." },
    { id: "fra_martin", lang: "fr", fichier: "fr_martin", court: "Martin", label: "Bible David Martin (1744)", attribution: "Bible David Martin 1744 (domaine public)." },
    { id: "fra_crampon", lang: "fr", fichier: "fr_crampon", court: "Crampon", label: "Bible Crampon (1923)", attribution: "Bible Augustin Crampon 1923 (domaine public), sans les livres deutérocanoniques." },
    { id: "fra_pgr", lang: "fr", fichier: "fr_pgr", court: "Perret-Gentil", label: "Bible Perret-Gentil et Rilliet", attribution: "Bible Perret-Gentil (1847) et Rilliet (1858), domaine public." },
  ],
  mg: [
    {
      id: "mg",
      lang: "mg",
      label: "Bible Malgache (Baiboly Masina)",
      attribution: "Baiboly Malagasy 1865.",
    },
  ],
};
// 1.4.15 : anglais (King James 1769, domaine public), choisi dans la liste des versions du lecteur.
VERSIONS.en = [{ id: "eng_kjv", lang: "en", fichier: "en", court: "KJV", label: "King James Version (1769)", attribution: "King James Version 1769 (domaine public)." }];

/** Toutes les versions, dans l'ordre du sélecteur. */
export const TOUTES_VERSIONS = [...VERSIONS.fr, ...VERSIONS.mg, ...VERSIONS.en];
/** Clé du fichier local (LOCAL_BIBLES) d'une version. */
export const fichierVersion = (id) => {
  const v = TOUTES_VERSIONS.find((x) => x.id === id);
  return v?.fichier || v?.lang || "fr";
};
/** Sigle court d'une version (« LSG », « Darby »…). */
export const sigleVersion = (id) => {
  const v = TOUTES_VERSIONS.find((x) => x.id === id);
  return v?.court || (v?.id === "fra_lsg" ? "LSG" : v?.lang === "mg" ? "Malagasy" : v?.label || "");
};
