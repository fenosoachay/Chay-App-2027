// 1.4.22 — iPhone : appels dans l'écran d'appel d'Apple (CallKit) et réveil par push VoIP (PushKit).
// Plugin natif « ChayCallKit » : ios/App/App/AppDelegate.swift. Sur Android et sur le site, tout est sans effet.
//
//  - jetonVoip()            : jeton PushKit de l'iPhone (enregistré dans DeviceToken, plateforme "ios-voip") ;
//  - callkitDebut(...)      : l'appel affiché dans Chay est aussi déclaré à iOS (sortant, ou répondu ici) ;
//  - callkitConnecte(id)    : l'autre a décroché (la durée commence dans l'écran d'Apple) ;
//  - callkitFin(id)         : l'appel est fini (sans renvoyer « raccrocher » à l'app) ;
//  - actionCallKitEnAttente : réponse choisie dans l'écran d'Apple (« repondre » / « refuser »), lue une fois ;
//  - ecouterCallKit(nom, f) : événements « action », « raccrocher », « micro », « jetonVoip ».
import { Capacitor, registerPlugin } from "@capacitor/core";

const ChayCallKit = registerPlugin("ChayCallKit");

export const callkitActif = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";

const appeler = (methode, args) => (callkitActif()
  ? Promise.resolve(ChayCallKit[methode](args || {})).catch(() => null)
  : Promise.resolve(null));

export const jetonVoip = () => appeler("jetonVoip").then((r) => (typeof r?.jeton === "string" ? r.jeton : ""));

export const callkitDebut = (appelId, nom, video, sortant) => (appelId
  ? appeler("debut", { appel_id: appelId, nom: nom || "Chay", video: Boolean(video), sortant: Boolean(sortant) })
  : Promise.resolve(null));

export const callkitConnecte = (appelId) => (appelId ? appeler("connecte", { appel_id: appelId }) : Promise.resolve(null));

export const callkitFin = (appelId) => (appelId ? appeler("fin", { appel_id: appelId }) : Promise.resolve(null));

/** L'écran d'appel d'Apple sonne-t-il pour cet appel ? (le push VoIP peut arriver un peu après le temps réel) */
export async function callkitSonne(appelId, essais = 5) {
  if (!callkitActif() || !appelId) return false;
  for (let i = 0; i < essais; i++) {
    const r = await appeler("etat", { appel_id: appelId });
    if (r?.sonne) return true;
    await new Promise((ok) => setTimeout(ok, 500));
  }
  return false;
}

export const actionCallKitEnAttente = () => appeler("actionEnAttente").then((r) => r || {});

export function ecouterCallKit(nom, rappel) {
  if (!callkitActif()) return () => {};
  let poignee = null;
  let fini = false;
  Promise.resolve(ChayCallKit.addListener(nom, rappel)).then((h) => { if (fini) h?.remove?.(); else poignee = h; }).catch(() => {});
  return () => { fini = true; poignee?.remove?.(); };
}
