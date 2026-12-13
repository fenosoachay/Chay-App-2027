import { Capacitor, registerPlugin } from "@capacitor/core";
import { Browser } from "@capacitor/browser";

const AndroidExternalLink = registerPlugin("AndroidExternalLink");

// 1.4.18 : un lien s'ouvre DANS l'app (onglet intégré : Chrome Custom Tabs sur Android, Safari intégré sur iPhone),
// avec la barre du site et le menu « Ouvrir dans le navigateur » pour en sortir. Les réseaux sociaux (Facebook,
// Instagram, WhatsApp, TikTok, YouTube) gardent leur application : on demande avant de quitter Chay.
const APPLIS = /(^|\.)(facebook\.com|fb\.me|fb\.watch|instagram\.com|wa\.me|whatsapp\.com|tiktok\.com|youtube\.com|youtu\.be)$/i;

/** Lien vers l'application d'un réseau social (true) ou page à lire dans l'app (false). */
export function ouvreUneAppli(url) {
  try { return APPLIS.test(new URL(url).hostname); } catch { return false; }
}

export async function openExternal(url) {
  const natif = Capacitor.isNativePlatform();
  if (natif && /^https?:\/\//i.test(String(url)) && !ouvreUneAppli(url)) {
    await Browser.open({ url, presentationStyle: "fullscreen", toolbarColor: "#14111c" });
    return;
  }
  if (Capacitor.getPlatform() === "android") {
    await AndroidExternalLink.open({ url });
    return;
  }

  window.open(url, natif ? "_system" : "_blank", "noopener,noreferrer");
}
