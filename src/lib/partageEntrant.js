// 1.4.20 — Partage reçu d'une autre app (fenêtre « Partager » d'Android, Chay choisi) : texte, lien, photos,
// vidéos, audio, fichiers. Le natif (PartageRecu.java) copie les fichiers dans le cache de l'app ; on les relit ici
// en File, puis l'utilisateur choisit la conversation (page Messages) où ils sont envoyés.
import { Capacitor } from "@capacitor/core";
import { ChayPartage } from "./partage.js";
import { estNatif } from "./chayConversation.js";

let attente = null; // { texte, fichiers: File[], refuses }
const abonnes = new Set();
const signaler = () => abonnes.forEach((f) => { try { f(attente); } catch { /* abonné défaillant */ } });

export const partageEnCours = () => attente;
export function abonnerPartage(fn) { abonnes.add(fn); return () => { abonnes.delete(fn); }; }
export function annulerPartage() { attente = null; signaler(); }
/** La conversation ouverte prend le partage (une seule fois). */
export function prendrePartage() { const p = attente; attente = null; if (p) signaler(); return p; }

/** Lit le partage déposé par le natif ; null s'il n'y en a pas. */
export async function lirePartageNatif() {
  if (!estNatif()) return null;
  let r = null;
  try { r = await ChayPartage.partageEnAttente(); } catch { return null; }
  const liste = Array.isArray(r?.fichiers) ? r.fichiers : [];
  const texte = String(r?.texte || "").trim();
  const refuses = Number(r?.refuses) || 0;
  if (!texte && !liste.length && !refuses) return null;
  const fichiers = [];
  for (const f of liste) {
    try {
      const rep = await window.fetch(Capacitor.convertFileSrc(`file://${f.chemin}`));
      if (!rep.ok) continue;
      const blob = await rep.blob();
      fichiers.push(new window.File([blob], f.nom || "fichier", { type: f.type || blob.type || "application/octet-stream" }));
    } catch { /* fichier illisible : ignoré */ }
  }
  const echecs = refuses + (liste.length - fichiers.length);
  attente = { texte, fichiers, refuses: echecs };
  signaler();
  return attente;
}

/** « 1 lien », « 2 photos et 1 vidéo »… */
export function resumePartage(p) {
  if (!p) return "";
  const n = { image: 0, video: 0, audio: 0, fichier: 0 };
  for (const f of p.fichiers || []) {
    const t = String(f.type || "");
    if (t.startsWith("image/")) n.image += 1;
    else if (t.startsWith("video/")) n.video += 1;
    else if (t.startsWith("audio/")) n.audio += 1;
    else n.fichier += 1;
  }
  const mots = [];
  const ajoute = (k, un, plusieurs) => { if (n[k]) mots.push(`${n[k]} ${n[k] > 1 ? plusieurs : un}`); };
  ajoute("image", "photo", "photos");
  ajoute("video", "vidéo", "vidéos");
  ajoute("audio", "audio", "audios");
  ajoute("fichier", "fichier", "fichiers");
  if (p.texte) mots.unshift(/^https?:\/\/\S+$/i.test(p.texte) ? "un lien" : "un texte");
  if (!mots.length) return "";
  return mots.length === 1 ? mots[0] : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`;
}
