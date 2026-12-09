// Plugin natif ChayConversation (android/…/ChayConversationPlugin.java), partagé par l'app :
//  - « reponse » : réponse rapide d'une notification de message privé (usePushNotifications) ;
//  - « ouvrir » : toucher la notification de lecture -> route du titre en cours (useOuvrirDepuisLecture).
import { Capacitor, registerPlugin } from "@capacitor/core";

export const ChayConversation = registerPlugin("ChayConversation");

// Mise à jour de l'application depuis l'application (ChayMiseAJourPlugin.java, voir src/lib/miseAJour.js).
export const ChayMiseAJour = registerPlugin("ChayMiseAJour");

// Diffusion sur TV par DLNA (ChayTvPlugin.java, voir src/lib/tv.js).
export const ChayTv = registerPlugin("ChayTv");

// 1.4.16 : plugins Chay écrits pour Android seulement ; sur iPhone, l'app utilise les équivalents web.
export function estNatif() {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}
