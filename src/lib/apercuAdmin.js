// 1.4.37 : aperçu des contenus dans le panneau admin (vidéo, musique, prédication, galerie, YouTube, images…) :
// quel média montrer pour un élément, d'après ses champs.
import { idYoutube, miniatureYoutube } from "./youtubeEmbed.js";

const url = (v) => (typeof v === "string" && /^(https?:|blob:|data:|\/)/.test(v.trim()) ? v.trim() : "");

/**
 * { genre: "video" | "audio" | "youtube" | "image" | "fichier", src, affiche } ou null.
 * `fields` : champs de la section (adminSections) ; les fichiers image/vidéo/audio y sont repérés par `accept`.
 */
export function apercuMedia(item, fields = []) {
  if (!item) return null;
  const image = url(item.cover_url) || url(item.thumbnail_url) || url(item.thumb_url) || url(item.image_url) || "";
  if (url(item.video_url)) return { genre: "video", src: url(item.video_url), affiche: image };
  if (url(item.audio_url)) return { genre: "audio", src: url(item.audio_url), affiche: image };
  const yt = item.youtube_id ? idYoutube(item.youtube_id) : null;
  if (yt) return { genre: "youtube", src: yt, affiche: miniatureYoutube(item) };
  for (const f of fields) {
    if (f?.type !== "file" || !url(item[f.name])) continue;
    const a = String(f.accept || "");
    if (/video/.test(a)) return { genre: "video", src: url(item[f.name]), affiche: image };
    if (/audio/.test(a)) return { genre: "audio", src: url(item[f.name]), affiche: image };
    if (/image/.test(a)) return { genre: "image", src: url(item[f.name]), affiche: url(item[f.name]) };
  }
  for (const f of fields) {
    if (f?.type === "file" && url(item[f.name])) return { genre: "fichier", src: url(item[f.name]), affiche: image, nom: item[f.nomField] || "" };
  }
  return image ? { genre: "image", src: image, affiche: image } : null;
}
