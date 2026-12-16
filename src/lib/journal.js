// 1.4.26 — Journal du profil (comme « créer une publication » de Facebook, sans réactions, commentaires ni partage).
// Règles appliquées par le serveur (pocketbase/pb_hooks/lib/journal.js) ; ici : libellés et appels.
import { base44 } from "@/api/base44Client";

export const VISIBILITES = {
  moi: { label: "Moi uniquement", court: "Moi uniquement", aide: "Personne d'autre ne la voit." },
  tous: { label: "Tous les utilisateurs", court: "Tous", aide: "Tous les utilisateurs de l'app." },
  membre: { label: "Membres", court: "Membres", aide: "Les membres et les VIP." },
  vip: { label: "VIP", court: "VIP", aide: "Les VIP seulement." },
};

/** Choix proposés à l'auteur (même règle que le serveur, qui la vérifie). */
export function choixPour(user) {
  const admin = user?.role === "admin";
  const n = user?.niveau;
  const l = ["moi", "tous"];
  if (admin || n === "membre" || n === "vip") l.push("membre");
  if (admin || n === "vip") l.push("vip");
  return l;
}

/** Date courte : « aujourd'hui à 14:05 », « hier à 9:30 », « 12 déc. 2026 ». */
export function dateJournal(iso, maintenant = Date.now()) {
  const d = new Date(String(iso || "").replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return "";
  const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const jour = (x) => new Date(x).toDateString();
  if (jour(d) === jour(maintenant)) return `Aujourd'hui à ${heure}`;
  if (jour(d) === jour(maintenant - 86400000)) return `Hier à ${heure}`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

const fn = async (nom, data) => (await base44.functions.invoke(nom, data))?.data;
export const listerJournal = (userId, avant) => fn("journalListe", avant ? { user_id: userId, avant } : { user_id: userId });
export const publierJournal = (texte, medias, visibilite) => fn("journalPublier", { texte, medias, visibilite });
export const modifierJournal = (id, texte, medias, visibilite) => fn("journalModifier", { id, texte, medias, visibilite });
export const supprimerJournal = (id) => fn("journalSupprimer", { id });
export const signalerJournal = (id, raison) => fn("journalSignaler", { id, raison });
