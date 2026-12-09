// 1.4.15 : karaoké des chants liés à une parole. Les temps (en secondes, un par ligne non vide de la parole)
// sont enregistrés par un admin au doigt (Paroles › « Synchroniser le karaoké ») dans le champ `synchro`.

/** Champ `synchro` (texte JSON) → tableau de secondes croissantes, ou [] s'il est vide ou abîmé. */
export function lireSynchro(v) {
  let t = v;
  if (typeof v === "string") { try { t = JSON.parse(v || "[]"); } catch { return []; } }
  if (!Array.isArray(t)) return [];
  const res = [];
  for (const x of t) {
    const n = Number(x);
    if (!Number.isFinite(n) || n < 0 || (res.length && n < res[res.length - 1])) break;
    res.push(Math.round(n * 100) / 100);
  }
  return res;
}

/** Ligne chantée au temps `t` : index de la dernière ligne déjà commencée, -1 avant la première. */
export function ligneActive(temps, t) {
  let i = -1;
  for (let k = 0; k < temps.length; k++) {
    if (temps[k] <= t + 0.05) i = k; else break;
  }
  return i;
}

/** Secondes → « m:ss » (dixièmes s'il y en a) : 65.5 → « 1:05.5 ». */
export function enMinutes(s) {
  const v = Math.max(0, Number(s) || 0);
  const m = Math.floor(v / 60);
  const r = Math.round((v - m * 60) * 10) / 10;
  const [ent, dec] = String(r).split(".");
  return `${m}:${ent.padStart(2, "0")}${dec ? `.${dec}` : ""}`;
}

/** « 1:05 », « 1:05.5 », « 65 » → secondes, ou null si illisible. */
export function depuisMinutes(texte) {
  const m = /^\s*(?:(\d+)\s*[:'h]\s*)?(\d+(?:[.,]\d+)?)\s*$/.exec(String(texte || ""));
  if (!m) return null;
  const sec = Number(m[2].replace(",", "."));
  if (m[1] !== undefined && sec >= 60) return null;
  return Math.round(((Number(m[1] || 0) * 60) + sec) * 10) / 10;
}

/**
 * Temps proposés : les lignes réparties entre `debut` et `fin` (secondes), chacune selon sa longueur
 * (une ligne longue dure plus longtemps). L'admin corrige ensuite ligne par ligne.
 */
export function proposerTemps(lignes, duree, { debut, fin } = {}) {
  const d = Number(duree) || 0;
  if (!lignes.length || d <= 0) return [];
  const a = debut ?? Math.min(15, d * 0.06);
  const b = fin ?? d * 0.95;
  const poids = lignes.map((l) => Math.max(8, String(l).length));
  const total = poids.reduce((x, y) => x + y, 0);
  let cumul = 0;
  return poids.map((p) => {
    const t = a + ((b - a) * cumul) / total;
    cumul += p;
    return Math.round(t * 10) / 10;
  });
}

/** Champ `lignes` d'un Karaoke (JSON [{ t, texte }]) → lignes triées par temps, sans les lignes vides. */
export function lireLignes(v) {
  let l = v;
  if (typeof v === "string") { try { l = JSON.parse(v || "[]"); } catch { return []; } }
  if (!Array.isArray(l)) return [];
  return l
    .map((x) => ({ t: Number.isFinite(Number(x?.t)) && x?.t !== null && x?.t !== "" ? Math.max(0, Number(x.t)) : null, texte: String(x?.texte ?? "").trim() }))
    .filter((x) => x.texte && x.t !== null)
    .sort((a, b) => a.t - b.t);
}

/** Dégradés prêts à choisir (Admin › Karaoké). */
export const FONDS_KARAOKE = [
  { nom: "Chay", couleurs: ["#6B2D6B", "#3a1a5c"] },
  { nom: "Aube dorée", couleurs: ["#f5b93a", "#e0613a", "#7a1f4f"] },
  { nom: "Océan", couleurs: ["#0f4c81", "#1e88a8", "#3fc1c9"] },
  { nom: "Forêt", couleurs: ["#14532d", "#2f7d4f", "#9bc53d"] },
  { nom: "Nuit", couleurs: ["#0b1026", "#2b2f77", "#6247aa"] },
  { nom: "Rose", couleurs: ["#ff57b2", "#9b5cf6", "#4a6cfe"] },
];

/** Champ `fond` (« #aaa,#bbb,#ccc ») → couleurs valides (2 ou 3), ou null. */
export function lireFond(v) {
  const c = String(v || "").split(",").map((x) => x.trim()).filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 3);
  return c.length >= 2 ? c : null;
}

/** Couleurs → dégradé CSS (de haut en bas). */
export const cssFond = (couleurs) => `linear-gradient(160deg, ${(couleurs || FONDS_KARAOKE[0].couleurs).join(", ")})`;
