// 1.4.18 — Appels audio / vidéo (Messages), façon Messenger. Routes serveur : pocketbase/pb_hooks/appels.pb.js.
import { base44 } from "@/api/base44Client";

const fn = async (nom, data) => (await base44.functions.invoke(nom, data))?.data;

export const demarrerAppel = (conversationId, type) => fn("appelDemarrer", { conversation_id: conversationId, type });
export const rejoindreAppel = (appelId) => fn("appelRejoindre", { appel_id: appelId });
export const quitterAppel = (appelId) => fn("appelQuitter", { appel_id: appelId }).catch(() => null);
export const refuserAppel = (appelId, motif) => fn("appelRefuser", { appel_id: appelId, motif }).catch(() => null);
// 1.4.22 (lot 2) : inviter des membres pendant un appel de groupe ; supprimer des appels de MON historique.
export const inviterAppel = (appelId, userIds) => fn("appelInviter", { appel_id: appelId, user_ids: userIds });
export const masquerAppels = (appelIds) => fn("appelMasquer", { appel_ids: appelIds });
const INVITATION_MS = 60 * 1000;
const inviteRecent = (appel, uid) => (appel.invites || []).some((x) => x && x.id === uid && Date.now() - Number(x.at || 0) < INVITATION_MS);

/** Appel qui sonne pour `uid` (il n'en est pas l'auteur et n'y est pas encore), ou invitation à un appel de groupe. */
export function estEntrant(appel, uid) {
  if (!appel || !uid || !(appel.participant_ids || []).includes(uid) || (appel.presents || []).includes(uid)) return false;
  if (appel.statut === "sonne" && appel.initiateur_id !== uid) return true;
  return appel.statut === "en_cours" && Boolean(appel.groupe) && inviteRecent(appel, uid);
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

