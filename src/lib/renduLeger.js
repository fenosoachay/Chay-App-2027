// 1.4.27 — Rendu allégé : sur un téléphone modeste, ou dès qu'un vrai gel a été vu (src/lib/antiGel.js), les fonds
// animés s'arrêtent (ils restent affichés, immobiles), les flous derrière les cartes (backdrop-filter) et le flou
// d'apparition des photos sont retirés. Ces effets, ensemble, saturaient le moteur graphique de certains Android :
// carrés blancs ou gris qui clignotent, grand rectangle blanc, écran flou pendant un changement de page.
const CLE = "chay_rendu_leger";
// 1.4.37 : un gel vu n'allège plus le rendu pour toujours : 7 jours (l'ancienne valeur « 1 » est oubliée).
export const DUREE_GEL_MS = 7 * 24 * 3600 * 1000;

/** Gel encore récent ? (valeur gardée : date du gel en ms) — fonction pure, testée. */
export function gelRecent(valeur, maintenant = Date.now()) {
  const t = Number(valeur);
  return Number.isFinite(t) && t > 1e12 && maintenant - t < DUREE_GEL_MS;
}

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

/**
 * 1.4.31 : écran qui clignote avec une animation plein écran (Huawei / Honor, Android 9 ou plus ancien) :
 * seuls ces téléphones-là n'affichent pas les décorations de fête. Fonction pure, testée.
 */
export function ecranFragile(nav) {
  const ua = String(nav?.userAgent || "");
  const android = /Android (\d+)/i.exec(ua);
  return (android != null && Number(android[1]) <= 9) || /HUAWEI|HONOR/i.test(ua);
}

function appliquer(actif) {
  try {
    const h = document.documentElement;
    h.classList.toggle("rendu-leger", Boolean(actif));
    // 1.4.37 : fonds animés arrêtés seulement sur les écrans fragiles (Huawei / Honor, Android 9 ou plus ancien) ;
    // ailleurs, en rendu allégé, les fonds bougent (transform et opacité seulement) : les flous restent retirés.
    h.classList.toggle("ecran-fragile", ecranFragile(globalThis.navigator));
  } catch { /* pas de page */ }
}

export function installerRenduLeger() {
  let deja = false;
  try { deja = gelRecent(localStorage.getItem(CLE)); } catch { deja = false; }
  appliquer(deja || appareilModeste(globalThis.navigator));
}

/** Un gel a été vu sur ce téléphone : rendu allégé, gardé pour les prochaines ouvertures. */
export function activerRenduLeger() {
  try { localStorage.setItem(CLE, String(Date.now())); } catch { /* gardé pour cette ouverture seulement */ }
  appliquer(true);
}
