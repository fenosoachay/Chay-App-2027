// 1.4.18 — Son des appels sur Android (plugin natif ChayAppelAudio) : mode « communication », haut-parleur ou
// écouteur. Ailleurs (site, iPhone) : sans effet, le navigateur gère seul.
import { Capacitor, registerPlugin } from "@capacitor/core";

const ChayAppelAudio = registerPlugin("ChayAppelAudio");
export const audioNatif = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export const debutAudioAppel = (hautParleur) => (audioNatif() ? ChayAppelAudio.debut({ hautParleur }).catch(() => null) : Promise.resolve(null));
export const hautParleurAppel = (actif) => (audioNatif() ? ChayAppelAudio.hautParleur({ actif }).catch(() => null) : Promise.resolve(null));
export const finAudioAppel = () => (audioNatif() ? ChayAppelAudio.fin().catch(() => null) : Promise.resolve(null));

// 1.4.29 : panneau « Son » de l'appel (téléphone, tablette) : volume de l'appel et sortie du son.
// Ancienne APK sans ces fonctions : null / [] (le panneau garde le réglage du navigateur).
export const volumeAppel = (niveau) => (audioNatif()
  ? ChayAppelAudio.volume(niveau == null ? {} : { niveau }).then((r) => (typeof r?.niveau === "number" ? r.niveau : null)).catch(() => null)
  : Promise.resolve(null));
export const sortiesAppel = () => (audioNatif()
  ? ChayAppelAudio.sorties().then((r) => ({ sorties: Array.isArray(r?.sorties) ? r.sorties : [], actuelle: r?.actuelle || null })).catch(() => ({ sorties: [], actuelle: null }))
  : Promise.resolve({ sorties: [], actuelle: null }));
export const choisirSortieAppel = (type) => (audioNatif() ? ChayAppelAudio.choisirSortie({ type }).then((r) => Boolean(r?.ok)).catch(() => false) : Promise.resolve(false));

// Appel reçu app fermée (notification plein écran, AppelNotifier) : action choisie dans la notification.
export const actionAppelEnAttente = () => (audioNatif() ? ChayAppelAudio.actionEnAttente().catch(() => ({})) : Promise.resolve({}));
export const fermerNotificationAppel = (appelId) => (audioNatif() && appelId ? ChayAppelAudio.fermerNotification({ appel_id: appelId }).catch(() => null) : Promise.resolve(null));
export const appEnArrierePlan = () => (audioNatif() ? ChayAppelAudio.arrierePlan().catch(() => null) : Promise.resolve(null));
export const pleinEcranAutorise = () => (audioNatif() ? ChayAppelAudio.pleinEcranAutorise().then((r) => r?.autorise !== false).catch(() => true) : Promise.resolve(true));
export const ouvrirReglagePleinEcran = () => (audioNatif() ? ChayAppelAudio.reglagePleinEcran().catch(() => null) : Promise.resolve(null));
// 1.4.33 : « Afficher par-dessus les autres applis » : appel entrant en plein écran même téléphone déverrouillé.
export const superpositionAutorisee = () => (audioNatif() ? ChayAppelAudio.superpositionAutorisee().then((r) => r?.autorise !== false).catch(() => true) : Promise.resolve(true));
export const ouvrirReglageSuperposition = () => (audioNatif() ? ChayAppelAudio.reglageSuperposition().catch(() => null) : Promise.resolve(null));

// 1.4.22 (lot 1) — appel en cours hors de l'écran d'appel.
// Notification permanente « Appel avec X » (Revenir / Raccrocher) + service qui garde l'appel vivant en arrière-plan.
export const serviceAppelDebut = (nom, video, debut) => (audioNatif() ? ChayAppelAudio.serviceDebut({ nom: nom || "", video: Boolean(video), debut: debut || 0 }).catch(() => null) : Promise.resolve(null));
export const serviceAppelFin = () => (audioNatif() ? ChayAppelAudio.serviceFin().catch(() => null) : Promise.resolve(null));
// Image dans l'image (petite fenêtre vidéo quand on quitte l'app pendant un appel vidéo).
export const pipAppel = (actif) => (audioNatif() ? ChayAppelAudio.pip({ actif: Boolean(actif) }).catch(() => null) : Promise.resolve(null));
export const retourAppelEnAttente = () => (audioNatif() ? ChayAppelAudio.retourEnAttente().then((r) => Boolean(r?.retour)).catch(() => false) : Promise.resolve(false));
/** Événements natifs : « raccrocher », « revenir », « pip » ({ actif }). Renvoie une fonction pour arrêter d'écouter. */
export function ecouterAppelNatif(nom, rappel) {
  if (!audioNatif()) return () => {};
  let poignee = null;
  let fini = false;
  Promise.resolve(ChayAppelAudio.addListener(nom, rappel)).then((h) => { if (fini) h?.remove?.(); else poignee = h; }).catch(() => {});
  return () => { fini = true; poignee?.remove?.(); };
}

// Autorisations micro / caméra.
// Résultat : "accorde" | "a_demander" | "refuse" (refus définitif ou bloqué : il faut passer par les réglages).
const etatNatif = (v) => (v === "granted" ? "accorde" : v === "denied" ? "refuse" : "a_demander");
export async function etatAutorisations(video) {
  if (audioNatif()) {
    try {
      const r = await ChayAppelAudio.checkPermissions();
      return { micro: etatNatif(r?.micro), camera: video ? etatNatif(r?.camera) : "accorde" };
    } catch { return { micro: "a_demander", camera: video ? "a_demander" : "accorde" }; }
  }
  const lire = async (nom) => {
    try { const s = await navigator.permissions?.query({ name: nom }); return s?.state === "granted" ? "accorde" : s?.state === "denied" ? "refuse" : "a_demander"; } catch { return "a_demander"; }
  };
  return { micro: await lire("microphone"), camera: video ? await lire("camera") : "accorde" };
}
/** Demande ce qui manque (une seule fois : Android et le navigateur retiennent la réponse). */
export async function demanderAutorisations(video) {
  if (audioNatif()) {
    try {
      const r = await ChayAppelAudio.requestPermissions({ permissions: video ? ["micro", "camera"] : ["micro"] });
      return { micro: etatNatif(r?.micro), camera: video ? etatNatif(r?.camera) : "accorde" };
    } catch { return etatAutorisations(video); }
  }
  // 1.4.26 : micro et caméra demandés SÉPARÉMENT (avant : ensemble ; une caméra absente ou occupée faisait croire
  // que le micro était refusé). La raison exacte est gardée : refusé, absent, occupé par une autre application.
  if (!navigator.mediaDevices?.getUserMedia) return { micro: "absent", camera: video ? "absent" : "accorde", detail: "getUserMedia" };
  const essayer = async (contraintes) => {
    try {
      const flux = await navigator.mediaDevices.getUserMedia(contraintes);
      flux.getTracks().forEach((t) => t.stop());
      return { etat: "accorde", detail: "" };
    } catch (e) {
      // Nom ET message du navigateur (« Permission denied by system » = bloqué par Windows / macOS, pas par le site).
      return { etat: etatErreurMedia(e), detail: `${e?.name || "Erreur"}${e?.message ? ` : ${e.message}` : ""}`.slice(0, 160) };
    }
  };
  const m = await essayer({ audio: true });
  const c = video ? await essayer({ video: true }) : { etat: "accorde" };
  return { micro: m.etat, camera: c.etat, detail: m.detail };
}

/** Erreur du navigateur (getUserMedia) -> "refuse" | "absent" | "occupe" | "erreur". */
export function etatErreurMedia(e) {
  const n = e?.name || "";
  if (n === "NotAllowedError" || n === "SecurityError" || n === "PermissionDeniedError") return "refuse";
  if (n === "NotFoundError" || n === "DevicesNotFoundError" || n === "OverconstrainedError" || n === "ConstraintNotSatisfiedError") return "absent";
  if (n === "NotReadableError" || n === "TrackStartError" || n === "AbortError") return "occupe";
  return "erreur";
}
export const ouvrirReglagesApp = () => (audioNatif() ? ChayAppelAudio.ouvrirReglagesApp().catch(() => null) : Promise.resolve(null));
