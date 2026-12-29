// 1.4.34 : paillettes de victoire des jeux. La fonction par défaut de canvas-confetti dessine dans un worker
// (OffscreenCanvas) ; sur certains téléphones Android, ce calque n'est plus rafraîchi et les paillettes restaient
// figées au milieu de l'écran. Ici : un seul calque à nous, dessiné sans worker, et TOUJOURS effacé et retiré
// après l'animation (minuterie de sécurité, et aussi si l'app passe en arrière-plan).
import creerConfettis from "canvas-confetti";

const DUREE_MAX_MS = 4500;
let calque = null;
let tirer = null;
let minuterie = null;
let tir = 0; // numéro du dernier lancer : seul le dernier peut effacer le calque à sa fin

function nettoyer() {
  clearTimeout(minuterie);
  minuterie = null;
  try { tirer?.reset(); } catch (_) { /* déjà arrêté */ }
  calque?.remove();
  calque = null;
  tirer = null;
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.hidden) nettoyer(); });
}

/** Lance des paillettes (mêmes options que canvas-confetti). Sans effet hors navigateur. */
export function lancerConfettis(options = {}) {
  if (typeof document === "undefined" || !document.body) return;
  try {
    if (!calque || !calque.isConnected) {
      calque = document.createElement("canvas");
      calque.setAttribute("aria-hidden", "true");
      calque.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000";
      document.body.appendChild(calque);
      // Pas de disableForReducedMotion : avec « Supprimer les animations » (Pixel…), il n'y avait plus aucune paillette.
      tirer = creerConfettis.create(calque, { resize: true, useWorker: false });
    }
    clearTimeout(minuterie);
    minuterie = setTimeout(nettoyer, DUREE_MAX_MS);
    const numero = ++tir;
    const fin = tirer({ ticks: 180, ...options });
    fin?.then?.(() => { if (numero === tir) nettoyer(); }).catch?.(() => {});
  } catch (_) {
    nettoyer();
  }
}

export default lancerConfettis;
