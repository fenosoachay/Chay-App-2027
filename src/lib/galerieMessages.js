// 1.4.30 — Galerie intégrée aux messages (grille des photos/vidéos du téléphone) : plugin natif ChayGalerie.
// Réservée à l'app Android 13+ (le plugin renvoie disponible:false ailleurs) ; sinon l'app garde le sélecteur
// de fichiers du système. preparerEnvoi() copie les médias choisis dans le cache et les relit en File à envoyer.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { estNatif } from "./chayConversation.js";

const ChayGalerie = registerPlugin("ChayGalerie");

// 1.4.31 : la version Google Play n'a pas la permission photos (refusée par Google pour cet usage) : elle garde le
// sélecteur du téléphone. L'APK des membres a la grille. On le demande une fois au plugin, au démarrage.
let grilleNative = null;
if (estNatif() && Capacitor.getPlatform?.() === "android") {
  ChayGalerie.capacites().then((r) => { grilleNative = Boolean(r?.grille); }).catch(() => { grilleNative = false; });
}

/** L'app peut-elle ouvrir la grille native ? (APK Android 10+, pas la version Google Play) */
export function galerieNativePossible() {
  return estNatif() && Capacitor.getPlatform?.() === "android" && grilleNative === true;
}

/** { disponible, refuse, medias:[{ id, uri, type:"image"|"video", duree, apercu }] }. */
export async function listerMedias({ limite = 60, decalage = 0 } = {}) {
  const r = await ChayGalerie.listerRecents({ limite, decalage });
  return {
    disponible: r?.disponible !== false,
    refuse: Boolean(r?.refuse),
    medias: Array.isArray(r?.medias) ? r.medias : [],
  };
}

/** Prépare les médias choisis et les renvoie en objets File prêts à envoyer. hd=false : photos allégées. */
export async function preparerEnvoi(uris, hd) {
  const r = await ChayGalerie.preparerEnvoi({ uris, hd: Boolean(hd) });
  const fichiers = Array.isArray(r?.fichiers) ? r.fichiers : [];
  const out = [];
  for (const f of fichiers) {
    try {
      const rep = await window.fetch(Capacitor.convertFileSrc(`file://${f.chemin}`));
      const blob = await rep.blob();
      out.push(new File([blob], f.nom || "media", { type: f.type || blob.type || "application/octet-stream" }));
    } catch {
      // un média illisible est simplement ignoré
    }
  }
  return out;
}

/**
 * 1.4.34 : vidéo d'un message -> galerie du téléphone (Movies/Chay) dans l'app Android ; ailleurs, téléchargement
 * par le navigateur. Renvoie « galerie » ou « telechargement ». Lève une erreur au message lisible.
 */
export async function enregistrerVideoGalerie(url, nom = "video", { natif = estNatif(), plugin = ChayGalerie, doc = globalThis.document } = {}) {
  const adresse = String(url || "");
  if (!/^https?:\/\//i.test(adresse)) throw new Error("Vidéo indisponible.");
  const base = String(nom || "video").replace(/\.[a-z0-9]{2,5}$/i, "") || "video";
  if (natif && Capacitor.getPlatform?.() === "android") {
    await plugin.enregistrerVideo({ url: adresse, nom: base });
    return "galerie";
  }
  const lien = doc.createElement("a");
  lien.href = adresse;
  lien.download = String(nom || "video.mp4");
  lien.rel = "noopener";
  doc.body.appendChild(lien);
  lien.click();
  lien.remove();
  return "telechargement";
}

/** 1.4.36 : photo d'un message -> galerie du téléphone (dossier « Chay ») ; ailleurs, téléchargement. */
export async function enregistrerPhotoGalerie(url, nom = "photo", { natif = estNatif(), plugin = ChayGalerie, doc = globalThis.document } = {}) {
  const adresse = String(url || "");
  if (!/^https?:\/\//i.test(adresse)) throw new Error("Photo indisponible.");
  if (natif && Capacitor.getPlatform?.() === "android") {
    await plugin.enregistrerImage({ url: adresse, nom: String(nom || "photo").replace(/\.[a-z0-9]{2,5}$/i, "") || "photo" });
    return "galerie";
  }
  const lien = doc.createElement("a");
  lien.href = adresse;
  lien.download = String(nom || "photo.jpg");
  lien.rel = "noopener";
  doc.body.appendChild(lien);
  lien.click();
  lien.remove();
  return "telechargement";
}

/**
 * 1.4.36 : copier une photo d'un message. Android : l'image elle-même (presse-papiers du téléphone). Navigateur :
 * l'image si le navigateur le permet, sinon son lien. Renvoie « image » ou « lien ».
 */
export async function copierPhoto(url, { natif = estNatif(), plugin = ChayGalerie, nav = globalThis.navigator, ClipItem = globalThis.ClipboardItem } = {}) {
  const adresse = String(url || "");
  if (!/^https?:\/\//i.test(adresse)) throw new Error("Photo indisponible.");
  if (natif && Capacitor.getPlatform?.() === "android") {
    await plugin.copierImage({ url: adresse });
    return "image";
  }
  try {
    if (!ClipItem || !nav?.clipboard?.write) throw new Error("non pris en charge");
    // Le presse-papiers des navigateurs n'accepte que le PNG : l'image est redessinée en PNG.
    const png = (async () => {
      const blob = await (await fetch(adresse, { mode: "cors" })).blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement("canvas");
      c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d").drawImage(bmp, 0, 0);
      return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("image"))), "image/png"));
    })();
    await nav.clipboard.write([new ClipItem({ "image/png": png })]);
    return "image";
  } catch {
    await nav.clipboard.writeText(adresse);
    return "lien";
  }
}
