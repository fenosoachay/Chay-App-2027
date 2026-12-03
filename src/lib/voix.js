// 1.4.13 : lecture à voix haute (assistant biblique), avec la voix du téléphone.
//  - app Android : plugin natif ChayVoix (synthèse vocale d'Android ; la WebView n'a pas speechSynthesis) ;
//  - navigateur : speechSynthesis.
// Une seule lecture à la fois ; `onFin` est appelé quand elle se termine ou est arrêtée.
import { registerPlugin } from "@capacitor/core";
import { estNatif } from "./chayConversation.js";

const ChayVoix = registerPlugin("ChayVoix");
const LOCALES = { fr: "fr-FR", en: "en-US", es: "es-ES" };

let finEnCours = null;
let ecoute = null;
let generationWeb = 0;
let numeroNatif = -1;
let ecouteDebut = null;
let surveillance = null; // le son n'a pas commencé après quelques secondes : on le dit
let debutVu = false; // lecture native en cours : la « fin » d'une lecture remplacée est ignorée

function terminer() {
  const f = finEnCours;
  finEnCours = null;
  try { f?.(); } catch { /* rien */ }
}

/** Morceaux de 220 signes au plus, coupés en fin de phrase (les navigateurs coupent les longues lectures). */
export function morceaux(texte, max = 220) {
  const phrases = String(texte || "").replace(/\s+/g, " ").trim().match(/[^.!?;:]+[.!?;:]*\s*/g) || [];
  const out = [];
  let cur = "";
  for (const p of phrases) {
    if ((cur + p).length > max && cur) { out.push(cur.trim()); cur = ""; }
    if (p.length > max) {
      for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max).trim());
    } else cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

/** Lit le texte. Renvoie true si la lecture a démarré, sinon un message d'erreur. */
export async function parler(texte, langue = "fr", onFin, onErreur) {
  await arreter();
  finEnCours = onFin || null;
  if (estNatif()) {
    try {
      if (!ecoute) ecoute = await ChayVoix.addListener("fin", (e) => {
        if (Number(e?.numero) !== numeroNatif) return;
        clearTimeout(surveillance);
        terminer();
      });
      if (!ecouteDebut) ecouteDebut = await ChayVoix.addListener("debut", (e) => { if (Number(e?.numero) === numeroNatif) { debutVu = true; clearTimeout(surveillance); } });
      numeroNatif = -1;
      debutVu = false;
      const r = await ChayVoix.parler({ texte, langue: LOCALES[langue] || "fr-FR" });
      numeroNatif = Number(r?.numero);
      // Le moteur a accepté mais rien ne commence (voix en cours de téléchargement, moteur bloqué) : on arrête et
      // on explique, au lieu de laisser le bouton « Arrêter » sans son.
      clearTimeout(surveillance);
      surveillance = setTimeout(() => {
        if (debutVu || numeroNatif !== Number(r?.numero)) return;
        arreter();
        onErreur?.(`Le téléphone n'a pas lu le texte${r?.moteur ? ` (moteur : ${r.moteur})` : ""}. Vérifiez Paramètres › Synthèse vocale : moteur Google et voix française téléchargée.`);
      }, 7000);
      return true;
    } catch (e) {
      finEnCours = null;
      // Message du téléphone (voix non installée…) ; « not implemented » : APK d'avant la 1.4.13.
      return /not implemented/i.test(e?.message || "") || !e?.message ? "Lecture à voix haute indisponible : mettez l'application à jour." : e.message;
    }
  }
  const synth = globalThis.speechSynthesis;
  const Enonce = globalThis.SpeechSynthesisUtterance;
  if (!synth || !Enonce) { finEnCours = null; return "Lecture à voix haute indisponible sur cet appareil."; }
  const parts = morceaux(texte);
  const g = ++generationWeb;
  const fin = () => { if (g === generationWeb) terminer(); };
  parts.forEach((p, i) => {
    const u = new Enonce(p);
    u.lang = LOCALES[langue] || "fr-FR";
    if (i === parts.length - 1) u.onend = fin;
    u.onerror = fin;
    synth.speak(u);
  });
  return true;
}

export async function arreter() {
  clearTimeout(surveillance);
  const avait = finEnCours;
  if (estNatif()) {
    numeroNatif = -1;
    try { await ChayVoix.arreter(); } catch { /* ancienne APK */ }
  } else {
    generationWeb += 1;
    try { globalThis.speechSynthesis?.cancel(); } catch { /* rien */ }
  }
  if (avait && finEnCours === avait) terminer();
}
