// État « direct YouTube » (SiteEtat cle « direct », écrit par la tâche serveur site_direct toutes les 2 minutes).
const ID_VIDEO = /^[A-Za-z0-9_-]{6,20}$/;
// Au-delà, la vérification est trop ancienne (serveur arrêté…) : on n'affiche plus le bandeau.
export const ETAT_PERIME_MS = 15 * 60 * 1000;

/** valeur JSON -> { video_id } si en direct et vérifié récemment, sinon null. */
export function lireEtatDirect(valeur, maintenant = Date.now()) {
  let v = valeur;
  if (typeof v === "string") {
    try { v = JSON.parse(v); } catch { return null; }
  }
  if (!v || v.en_direct !== true || !ID_VIDEO.test(String(v.video_id || ""))) return null;
  const t = Date.parse(v.verifie || "");
  if (!Number.isFinite(t) || maintenant - t > ETAT_PERIME_MS) return null;
  return { video_id: String(v.video_id) };
}
