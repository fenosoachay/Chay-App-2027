// 1.4.22 (lot 4) — Séparateurs par jour dans une conversation : « Aujourd'hui », « Hier », « lundi 14 décembre »,
// « 3 mars 2025 » (autre année). Règles pures testées : joursMessages.test.js.
const cle = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

export function memeJour(a, b) {
  return Boolean(a) && Boolean(b) && cle(a) === cle(b);
}

export function libelleJour(t, maintenant = Date.now()) {
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return "";
  if (memeJour(d, maintenant)) return "Aujourd'hui";
  if (memeJour(d, maintenant - 86400000)) return "Hier";
  const n = new Date(maintenant);
  if (d.getFullYear() !== n.getFullYear()) return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

/** Distribué : un autre participant a eu l'app ouverte après l'envoi (présence), sans être encore « vu ». */
export function estDistribue(message, autres) {
  const t = new Date(message?.created_date || 0).getTime();
  return Boolean(t) && (autres || []).some((p) => p && new Date(p.last_seen_at || 0).getTime() > t);
}
