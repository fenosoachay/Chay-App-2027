// 1.4.22 (lot 2) — Historique des appels (page Appels) : une ligne par appel, vue par `uid`.
// Règles pures (testées : historiqueAppels.test.js). Libellés partagés avec les cartes d'appel des conversations.
import { carteAppel } from "./cartesAppel.js";

const quand = (v) => {
  const t = Date.parse(String(v || "").replace(" ", "T"));
  return Number.isFinite(t) ? t : 0;
};

export function ligneHistorique(a, uid) {
  const sortant = a.initiateur_id === uid;
  const debut = quand(a.debut);
  const fin = quand(a.fin);
  const duree = debut && fin ? Math.max(0, Math.round((fin - debut) / 1000)) : 0;
  const enCours = a.statut === "sonne" || a.statut === "en_cours";
  const c = carteAppel({ type: a.type, groupe: a.groupe, statut: a.statut, duree }, sortant);
  const manque = !sortant && ["manque", "annule", "occupe"].includes(a.statut);
  return {
    id: a.id,
    conversationId: a.conversation_id,
    type: a.type,
    video: a.type === "video",
    groupe: Boolean(a.groupe),
    sortant,
    manque,
    refuse: a.statut === "refuse",
    enCours,
    titre: enCours ? "Appel en cours" : c.titre,
    detail: enCours ? "" : c.detail,
    rouge: !enCours && c.rouge,
    duree,
    date: quand(a.created_date || a.created), // l'adaptateur renvoie created_date
    participants: Array.isArray(a.participant_ids) ? a.participant_ids : [],
    autreId: (a.participant_ids || []).find((id) => id !== uid) || "",
  };
}

/** Appels de `uid` (sauf ceux qu'il a supprimés de son historique), du plus récent au plus ancien. */
export function historique(appels, uid, filtre = "tous") {
  return (appels || [])
    .filter((a) => a && (a.participant_ids || []).includes(uid) && !(a.masque_pour || []).includes(uid))
    .map((a) => ligneHistorique(a, uid))
    .filter((l) => (filtre === "manques" ? l.manque : true))
    .sort((x, y) => y.date - x.date);
}

/** « Aujourd'hui 14:05 », « Hier 09:12 », « 12 déc. 18:40 ». */
export function dateAppel(ms, maintenant = Date.now()) {
  if (!ms) return "";
  const d = new Date(ms);
  const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const jour = (x) => new Date(x).toDateString();
  if (jour(ms) === jour(maintenant)) return `Aujourd'hui ${heure}`;
  if (jour(ms) === jour(maintenant - 86400000)) return `Hier ${heure}`;
  return `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} ${heure}`;
}
