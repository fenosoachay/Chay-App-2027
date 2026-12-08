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
