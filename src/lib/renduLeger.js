// 1.4.27 — Rendu allégé : sur un téléphone modeste, ou dès qu'un vrai gel a été vu (src/lib/antiGel.js), les fonds
// animés s'arrêtent (ils restent affichés, immobiles), les flous derrière les cartes (backdrop-filter) et le flou
// d'apparition des photos sont retirés. Ces effets, ensemble, saturaient le moteur graphique de certains Android :
// carrés blancs ou gris qui clignotent, grand rectangle blanc, écran flou pendant un changement de page.
const CLE = "chay_rendu_leger";

/**
 * Téléphone modeste ? (4 Go de mémoire ou moins, ou 4 cœurs ou moins) — fonction pure, testée.
 * 1.4.31 : aussi Android 9 ou plus ancien, et les Huawei / Honor (moteur graphique qui clignote sur l'accueil et
 * partout, même avec 6 Go et 8 cœurs : ces téléphones-là n'étaient pas reconnus comme modestes).
 */
export function appareilModeste(nav) {
  const memoire = nav?.deviceMemory;
  const coeurs = nav?.hardwareConcurrency;
  const ua = String(nav?.userAgent || "");
  const android = /Android (\d+)/i.exec(ua);
  return (typeof memoire === "number" && memoire > 0 && memoire <= 4)
    || (typeof coeurs === "number" && coeurs > 0 && coeurs <= 4)
    || (android != null && Number(android[1]) <= 9)
    || /HUAWEI|HONOR/i.test(ua);
}

/** Le rendu allégé est-il actif ? (les décorations animées s'en servent pour ne pas démarrer) */
export function renduLegerActif() {
  try { return document.documentElement.classList.contains("rendu-leger"); } catch { return false; }
}

function appliquer(actif) {
  try { document.documentElement.classList.toggle("rendu-leger", Boolean(actif)); } catch { /* pas de page */ }
}

export function installerRenduLeger() {
  let deja = false;
  try { deja = localStorage.getItem(CLE) === "1"; } catch { deja = false; }
  appliquer(deja || appareilModeste(globalThis.navigator));
}

/** Un gel a été vu sur ce téléphone : rendu allégé, gardé pour les prochaines ouvertures. */
export function activerRenduLeger() {
  try { localStorage.setItem(CLE, "1"); } catch { /* gardé pour cette ouverture seulement */ }
  appliquer(true);
}
