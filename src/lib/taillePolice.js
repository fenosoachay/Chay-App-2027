// Taille de police de l'app, réglée par chaque membre (Paramètres > Affichage) et enregistrée SUR L'APPAREIL
// (localStorage, jamais envoyée au serveur). Appliquée à la racine (font-size de <html>) : tout ce qui est en
// rem (textes, marges, boutons) suit. Le même calcul est fait avant le premier rendu par index.html (anti-saut).

export const CLE_TAILLE_POLICE = "chay-taille-police"; // synchronisée avec le script de index.html
export const TAILLES_POLICE = [100, 105, 110, 115, 120, 125, 130, 135, 140, 145, 150];
/**
 * À partir de cette taille, les titres et textes tronqués passent à la ligne et les rangées se replient
 * (styles de src/index.css). 1.4.37 : dès 105 % (avant : 150 %) : entre 105 et 145 %, les boutons gardaient
 * leur taille et écrasaient le texte (libellés coupés lettre par lettre, titres réduits à une lettre).
 */
export const SEUIL_GRANDE_POLICE = 105;

/** Taille retenue : un palier de 5 entre 100 et 150 (une ancienne taille 175 ou 200 devient 150). */
export function normaliserTaille(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 100) return 100;
  if (n >= 150) return 150;
  return Math.round(n / 5) * 5;
}

export function lireTaillePolice(storage = globalThis.localStorage) {
  try {
    return normaliserTaille(storage?.getItem(CLE_TAILLE_POLICE));
  } catch {
    return 100;
  }
}

/**
 * 1.4.37 : agrandissement du texte par le TÉLÉPHONE (Android : Paramètres > Affichage > Taille de la police) : la
 * WebView grossit le texte sans que l'app le sache. On le mesure (un « M » de 20 px, interligne 1) : 1 = normal.
 */
export function zoomTexteSysteme(doc = globalThis.document) {
  try {
    const racine = doc?.documentElement;
    if (!racine?.appendChild) return 1;
    const m = doc.createElement("span");
    m.setAttribute("aria-hidden", "true");
    m.style.cssText = "position:absolute;left:-9999px;top:0;visibility:hidden;font-size:20px;line-height:1;font-family:sans-serif;white-space:nowrap";
    m.textContent = "M";
    racine.appendChild(m);
    const h = m.getBoundingClientRect?.().height || 20;
    m.remove?.();
    const z = h / 20;
    return Number.isFinite(z) && z > 0.5 && z < 4 ? z : 1;
  } catch {
    return 1;
  }
}

/** Applique la taille (document de l'app) ; renvoie la valeur retenue. */
export function appliquerTaillePolice(v, doc = globalThis.document) {
  const t = normaliserTaille(v);
  const html = doc?.documentElement;
  if (!html) return t;
  // Base réduite sur écran étroit (html de src/index.css), multipliée par la taille choisie.
  html.style.fontSize = t === 100 ? "" : `calc(var(--chay-base, 16px) * ${t / 100})`;
  // Les boutons annulent cet agrandissement (src/index.css) : ils gardent leur taille.
  if (t === 100) html.style.removeProperty?.("--chay-zoom");
  else html.style.setProperty?.("--chay-zoom", String(t / 100));
  html.dataset.police = String(t);
  // Taille choisie dans l'app × agrandissement du téléphone (1.4.37).
  if (t * zoomTexteSysteme(doc) >= SEUIL_GRANDE_POLICE) html.dataset.policeGrande = "";
  else delete html.dataset.policeGrande;
  return t;
}

export function enregistrerTaillePolice(v, storage = globalThis.localStorage, doc = globalThis.document) {
  const t = appliquerTaillePolice(v, doc);
  try {
    storage?.setItem(CLE_TAILLE_POLICE, String(t));
  } catch {
    /* stockage indisponible : réglage appliqué pour cette session seulement */
  }
  return t;
}
