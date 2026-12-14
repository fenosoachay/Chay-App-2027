// 1.4.18 — Annonces fête (Administration › Annonce fête) : période, texte qui défile, décorations.
// Même règle que le site chay.fr (www/site/chay.js) : la fête affichée est celle en cours (début ≤ maintenant
// ≤ fin, active), la plus récemment commencée s'il y en a plusieurs.
import { nettoyerDecorations } from "./decorationsFete.js";

export const POSITIONS_TEXTE = [
  ["haut", "Accueil · en haut"],
  ["bas", "Accueil · en bas, sous les réseaux"],
  ["connexion", "Écran Se connecter"],
  ["site", "Site chay.fr · bande du haut"],
];
export const LIEUX_DECO = [
  ["accueil", "App · Accueil"],
  ["partout", "App · Partout"],
  ["connexion", "App · Se connecter"],
  ["site", "Site chay.fr"],
];
export const STYLES_TEXTE = [["or", "Doré"], ["blanc", "Blanc"], ["marque", "Couleurs de la marque"]];

const temps = (v) => {
  const t = new Date(String(v || "").replace(" ", "T")).getTime();
  return Number.isFinite(t) ? t : NaN;
};
const liste = (v) => (Array.isArray(v) ? v : []);

/** Fête en cours à `maintenant` (ms), ou null. */
export function feteActive(fetes, maintenant = Date.now()) {
  const enCours = liste(fetes).filter((f) => f && f.actif !== false && temps(f.debut) <= maintenant && maintenant <= temps(f.fin));
  enCours.sort((a, b) => temps(b.debut) - temps(a.debut));
  return enCours[0] || null;
}

/** État d'une fête pour la liste de l'admin. */
export function etatFete(f, maintenant = Date.now()) {
  if (!f || f.actif === false) return "desactivee";
  if (maintenant < temps(f.debut)) return "programmee";
  if (maintenant > temps(f.fin)) return "terminee";
  return "en_cours";
}

/** Lignes du texte qui défile (une par langue), sans lignes vides. */
export const lignesTexte = (f) => String(f?.texte || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6);

export const texteA = (f, position) => !!f && liste(f.positions_texte).includes(position) && lignesTexte(f).length > 0;

/** Décorations à afficher à cet endroit ([] si aucune). « partout » couvre aussi l'accueil. */
export function decorationsA(f, lieu) {
  if (!f) return [];
  const lieux = liste(f.lieux_deco);
  const ok = lieux.includes(lieu) || (lieu === "accueil" && lieux.includes("partout"));
  return ok ? nettoyerDecorations(f.decorations) : [];
}
