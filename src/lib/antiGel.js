// 1.4.27 — « L'écran se fige parfois » : deux protections, installées au démarrage (main.jsx).
//
// 1. Page bloquée au toucher. Les fenêtres (dialogues Radix, tiroirs) mettent « pointer-events: none » et un verrou de
//    défilement sur la page tant qu'elles sont ouvertes. Fermées brutalement (changement de page, bouton retour pendant
//    l'animation), elles laissent parfois ce blocage : plus rien ne répond au doigt, la page ne défile plus, alors que
//    l'app tourne. Quand aucune fenêtre n'est ouverte, le blocage est retiré.
// 2. Vrai gel (le téléphone ne répond plus plusieurs secondes) : noté dans les journaux du serveur (route signalerGel)
//    avec l'écran, la durée et la version, pour trouver la cause. Rien n'est envoyé sur le contenu de l'utilisateur.

const MODAUX_OUVERTS = [
  '[role="dialog"][data-state="open"]', '[role="alertdialog"][data-state="open"]', '[data-vaul-drawer][data-state="open"]',
  '[role="menu"][data-state="open"]', '[role="listbox"][data-state="open"]',
].join(", ");
export const SEUIL_GEL_MS = 4000;

/** Faut-il lever le blocage ? (fonction pure, testée) */
export function doitDebloquer({ pointerEventsBody, defilementVerrouille, modalOuvert }) {
  if (modalOuvert) return false;
  return pointerEventsBody === "none" || Boolean(defilementVerrouille);
}

/** Retard de la minuterie = durée pendant laquelle le téléphone n'a pas répondu (fonction pure, testée). */
export function dureeGel(attenduMs, constateMs) {
  const retard = constateMs - attenduMs;
  return retard >= SEUIL_GEL_MS ? Math.round(retard) : 0;
}

function verifier() {
  const b = document.body;
  if (!b) return;
  const etat = {
    pointerEventsBody: b.style.pointerEvents,
    defilementVerrouille: b.hasAttribute("data-scroll-locked"),
    modalOuvert: Boolean(document.querySelector(MODAUX_OUVERTS)),
  };
  if (!doitDebloquer(etat)) return;
  if (etat.pointerEventsBody === "none") b.style.pointerEvents = "";
  if (etat.defilementVerrouille) b.removeAttribute("data-scroll-locked");
  console.warn("[antiGel] page débloquée (fenêtre fermée sans libérer la page)");
}

export function installerAntiGel({ signaler, surGel } = {}) {
  if (typeof window === "undefined" || typeof document === "undefined" || window.__chayAntiGel) return;
  window.__chayAntiGel = true;

  // 1. Blocage laissé par une fenêtre : vérifié 600 ms après chaque changement (le temps de l'animation).
  let minuteur = 0;
  const plusTard = () => { clearTimeout(minuteur); minuteur = setTimeout(verifier, 600); };
  try {
    const Observateur = globalThis.MutationObserver;
    if (Observateur) new Observateur(plusTard).observe(document.body, { attributes: true, attributeFilter: ["style", "data-scroll-locked"], childList: true });
  } catch { /* très vieux navigateur : seulement les vérifications ci-dessous */ }
  window.addEventListener("popstate", plusTard);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") plusTard(); });
  document.addEventListener("pointerdown", plusTard, { capture: true, passive: true });

  // 2. Gel : une minuterie d'1 s qui arrive avec plusieurs secondes de retard alors que l'app est visible.
  let attendu = Date.now() + 1000;
  let derniersEnvois = 0;
  setInterval(() => {
    const maintenant = Date.now();
    const gel = document.visibilityState === "visible" ? dureeGel(attendu, maintenant) : 0;
    attendu = maintenant + 1000;
    if (!gel) return;
    try { surGel?.(gel); } catch { /* jamais bloquant */ }
    if (typeof signaler !== "function" || derniersEnvois >= 3) return;
    derniersEnvois++;
    try { signaler({ duree_ms: gel, ecran: window.location.pathname.slice(0, 120) }); } catch { /* jamais bloquant */ }
  }, 1000);
}
