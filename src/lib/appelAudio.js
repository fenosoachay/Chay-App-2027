// 1.4.18 — Son des appels sur Android (plugin natif ChayAppelAudio) : mode « communication », haut-parleur ou
// écouteur. Ailleurs (site, iPhone) : sans effet, le navigateur gère seul.
import { Capacitor, registerPlugin } from "@capacitor/core";

const ChayAppelAudio = registerPlugin("ChayAppelAudio");
export const audioNatif = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export const debutAudioAppel = (hautParleur) => (audioNatif() ? ChayAppelAudio.debut({ hautParleur }).catch(() => null) : Promise.resolve(null));
export const hautParleurAppel = (actif) => (audioNatif() ? ChayAppelAudio.hautParleur({ actif }).catch(() => null) : Promise.resolve(null));
export const finAudioAppel = () => (audioNatif() ? ChayAppelAudio.fin().catch(() => null) : Promise.resolve(null));

// Appel reçu app fermée (notification plein écran, AppelNotifier) : action choisie dans la notification.
export const actionAppelEnAttente = () => (audioNatif() ? ChayAppelAudio.actionEnAttente().catch(() => ({})) : Promise.resolve({}));
export const fermerNotificationAppel = (appelId) => (audioNatif() && appelId ? ChayAppelAudio.fermerNotification({ appel_id: appelId }).catch(() => null) : Promise.resolve(null));
export const appEnArrierePlan = () => (audioNatif() ? ChayAppelAudio.arrierePlan().catch(() => null) : Promise.resolve(null));
export const pleinEcranAutorise = () => (audioNatif() ? ChayAppelAudio.pleinEcranAutorise().then((r) => r?.autorise !== false).catch(() => true) : Promise.resolve(true));
export const ouvrirReglagePleinEcran = () => (audioNatif() ? ChayAppelAudio.reglagePleinEcran().catch(() => null) : Promise.resolve(null));
