// 1.4.18 — Appels audio / vidéo (Messages), façon Messenger. Routes serveur : pocketbase/pb_hooks/appels.pb.js.
import { base44 } from "@/api/base44Client";

const fn = async (nom, data) => (await base44.functions.invoke(nom, data))?.data;

export const demarrerAppel = (conversationId, type) => fn("appelDemarrer", { conversation_id: conversationId, type });
// 1.4.25 (lot A) : on ne « décroche » qu'une fois vraiment connecté à la salle (connecteAppel, ou le webhook LiveKit).
export const rejoindreAppel = (appelId) => fn("appelRejoindre", { appel_id: appelId, connexion_differee: true });
export const quitterAppel = (appelId, raison) => fn("appelQuitter", raison ? { appel_id: appelId, raison } : { appel_id: appelId }).catch(() => null);
export async function connecteAppel(appelId) {
  for (let essai = 0; essai < 3; essai++) {
    try { return await fn("appelConnecte", { appel_id: appelId }); } catch (e) {
      if ([403, 404, 410].includes(e?.status)) return null; // appel fini, refusé, ou serveur pas encore à jour
      await new Promise((r) => setTimeout(r, 1500 * (essai + 1)));
    }
  }
  return null;
}
/** Sonnerie sortante : au bout de 50 s sans réponse, l'appel est « manqué » (comme sur le serveur). */
export const SONNERIE_MS = 50 * 1000;
/** Délai laissé à l'autre pour revenir après une coupure (1 à 1), avant de raccrocher. */
export const ATTENTE_RETOUR_MS = 20 * 1000;

/**
 * 1.4.25 (lot B) : vidéo HD (720p) en Wi-Fi ou connexion inconnue ; 360p en données mobiles, connexion lente ou
 * « économie de données ». `connexion` = navigator.connection (absent sur certains navigateurs).
 */
export function videoHd(connexion) {
  if (!connexion) return true;
  if (connexion.saveData) return false;
  if (connexion.type) return connexion.type !== "cellular";
  return !["slow-2g", "2g", "3g"].includes(connexion.effectiveType);
}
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

