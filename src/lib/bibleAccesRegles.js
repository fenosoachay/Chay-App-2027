// 1.4.16 : règles (sans dépendance) des versions de la Bible visibles selon le niveau du compte : voir bibleAcces.js.
export const VERSION_TOUJOURS = "fra_lsg";
export const NIVEAUX_VERSION = [
  { value: "tous", label: "Utilisateur" },
  { value: "membre", label: "Membre" },
  { value: "vip", label: "VIP" },
  { value: "masquee", label: "Masquée" },
];

/** Lit la valeur JSON enregistrée ; ignore ce qui n'est pas un niveau connu. */
export function lireAcces(valeur) {
  let brut = {};
  try { brut = typeof valeur === "string" ? JSON.parse(valeur || "{}") : (valeur || {}); } catch { brut = {}; }
  const ok = new Set(NIVEAUX_VERSION.map((n) => n.value));
  const r = {};
  for (const [id, v] of Object.entries(brut || {})) {
    if (!v || typeof v !== "object") continue;
    r[id] = {
      lecture: ok.has(v.lecture) ? v.lecture : "tous",
      comparateur: ok.has(v.comparateur) ? v.comparateur : "tous",
    };
  }
  return r;
}

/** Ce compte voit-il cette version, en « lecture » ou au « comparateur » ? (les admins voient tout) */
export function versionVisible(acces, versionId, mode, { role, niveau } = {}) {
  if (versionId === VERSION_TOUJOURS || role === "admin") return true;
  const n = acces?.[versionId]?.[mode] || "tous";
  if (n === "masquee") return false;
  if (n === "membre") return niveau === "membre" || niveau === "vip";
  if (n === "vip") return niveau === "vip";
  return true;
}

// 1.4.18 : sans compte connecté (déconnexion, mode local) : seulement Louis Segond et malgache.
// (Avant : le filtre comparait l'identifiant de version au nom de fichier et laissait passer les autres versions.)
// 1.4.31 : toutes les Bibles sont dans l'app : un membre connecté les garde aussi sans Internet.
export const VERSIONS_TOUJOURS_LA = new Set(["fra_lsg", "mg"]);
export const versionProposee = (id, { enLigne, connecte }) => VERSIONS_TOUJOURS_LA.has(id) || Boolean(connecte);
