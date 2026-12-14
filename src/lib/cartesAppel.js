// 1.4.18 — Cartes d'appel dans les conversations, façon Messenger (fonctions pures, testées).
/** « 35 s », « 2 min », « 1 h 05 » (durée d'un appel terminé). */
export function dureeAppel(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

// Anciennes cartes (avant Message.appel) : « 📞 Appel vocal · 2 min », « 🎥 Appel vidéo manqué »…
const ANCIEN = /^(?:📞|🎥)\s*Appel (vocal|vidéo)(?:\s*·\s*(.+)|\s+(manqué|refusé))$/u;
const versSecondes = (t) => {
  const h = /(\d+)\s*h\s*(\d+)?/.exec(t); if (h) return Number(h[1]) * 3600 + Number(h[2] || 0) * 60;
  const m = /(\d+)\s*min/.exec(t); if (m) return Number(m[1]) * 60;
  const s = /(\d+)\s*s/.exec(t); return s ? Number(s[1]) : 0;
};

/** Infos d'appel d'un message (champ `appel`, ou ancien texte reconnu), sinon null. */
export function appelDuMessage(m) {
  if (m && m.appel && typeof m.appel === "object" && m.appel.statut) return m.appel;
  const r = ANCIEN.exec(String(m?.text || "").trim());
  if (!r) return null;
  const type = r[1] === "vidéo" ? "video" : "audio";
  if (r[3]) return { type, statut: r[3] === "refusé" ? "refuse" : "manque", duree: 0 };
  const duree = versSecondes(r[2]);
  return { type, statut: duree > 0 ? "termine" : "annule", duree };
}

/**
 * Carte d'appel vue par `uid` (Messenger) : titre, sous-titre, rouge (manqué/refusé), icône.
 * @param a      infos d'appel (appelDuMessage)
 * @param moi    true si c'est moi qui ai appelé
 */
export function carteAppel(a, moi) {
  const video = a.type === "video";
  const genre = a.groupe ? "Appel de groupe" : video ? "Appel vidéo" : "Appel vocal";
  switch (a.statut) {
    case "termine": return { titre: genre, detail: dureeAppel(a.duree), rouge: false, icone: video ? "video" : "phone" };
    case "refuse": return { titre: moi ? "Appel refusé" : `${genre} refusé`, detail: "", rouge: true, icone: video ? "video-off" : "phone-off" };
    case "occupe": return moi ? { titre: "Occupé", detail: "La personne était déjà en appel", rouge: true, icone: "phone-off" } : { titre: `${genre} manqué`, detail: "Pendant un autre appel", rouge: true, icone: video ? "video-off" : "phone-missed" };
    case "annule": return moi ? { titre: "Appel annulé", detail: "", rouge: false, icone: video ? "video" : "phone" } : { titre: `${genre} manqué`, detail: "", rouge: true, icone: video ? "video-off" : "phone-missed" };
    default: return moi ? { titre: "Pas de réponse", detail: "", rouge: false, icone: video ? "video" : "phone" } : { titre: `${genre} manqué`, detail: "", rouge: true, icone: video ? "video-off" : "phone-missed" };
  }
}
