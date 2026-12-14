// 1.4.18 — Son des appels sur Android (plugin natif ChayAppelAudio) : mode « communication », haut-parleur ou
// écouteur. Ailleurs (site, iPhone) : sans effet, le navigateur gère seul.
import { Capacitor, registerPlugin } from "@capacitor/core";

const ChayAppelAudio = registerPlugin("ChayAppelAudio");
export const audioNatif = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export const debutAudioAppel = (hautParleur) => (audioNatif() ? ChayAppelAudio.debut({ hautParleur }).catch(() => null) : Promise.resolve(null));
export const hautParleurAppel = (actif) => (audioNatif() ? ChayAppelAudio.hautParleur({ actif }).catch(() => null) : Promise.resolve(null));
export const finAudioAppel = () => (audioNatif() ? ChayAppelAudio.fin().catch(() => null) : Promise.resolve(null));
