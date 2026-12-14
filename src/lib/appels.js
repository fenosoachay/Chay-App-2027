// 1.4.18 — Appels audio / vidéo (Messages), façon Messenger. Routes serveur : pocketbase/pb_hooks/appels.pb.js.
import { base44 } from "@/api/base44Client";

const fn = async (nom, data) => (await base44.functions.invoke(nom, data))?.data;

export const demarrerAppel = (conversationId, type) => fn("appelDemarrer", { conversation_id: conversationId, type });
export const rejoindreAppel = (appelId) => fn("appelRejoindre", { appel_id: appelId });
export const quitterAppel = (appelId) => fn("appelQuitter", { appel_id: appelId }).catch(() => null);
export const refuserAppel = (appelId, motif) => fn("appelRefuser", { appel_id: appelId, motif }).catch(() => null);

/** Appel qui sonne pour `uid` (il n'en est pas l'auteur et n'y est pas encore). */
export function estEntrant(appel, uid) {
  return !!appel && !!uid && appel.statut === "sonne" && appel.initiateur_id !== uid
    && (appel.participant_ids || []).includes(uid) && !(appel.presents || []).includes(uid);
}

export const estActif = (appel) => !!appel && (appel.statut === "sonne" || appel.statut === "en_cours");

/** « 04:12 » / « 1:02:03 ». */
export function chrono(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${m}:${r}` : `${m}:${r}`;
}

// Lancer un appel depuis n'importe quel écran (la conversation) : le gestionnaire global (Layout) l'ouvre.
export const EVENEMENT_APPEL = "chay-appel";
export function lancerAppel(conversationId, type) {
  window.dispatchEvent(new CustomEvent(EVENEMENT_APPEL, { detail: { conversationId, type } }));
}

