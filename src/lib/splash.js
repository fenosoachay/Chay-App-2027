// Animation de départ (SplashScreen) : 5 secondes, lente ; un toucher la passe.
// Le MÊME dégradé est affiché du lancement natif Android (res/drawable/splash_gradient.xml) à index.html
// (#chay-boot-splash) puis au splash React : plus de clignotement (bleu -> noir -> dégradé).

export const SPLASH_GRADIENT = "linear-gradient(135deg, #4A6CFE 0%, #8A56E2 50%, #FF57B2 100%)";
export const SPLASH_COLORS = ["#4A6CFE", "#8A56E2", "#FF57B2"];
export const SPLASH_DURATION_MS = 5000;
export const SPLASH_EXIT_S = 0.6;

// 1.4.18 : EGC, trait, citation, puis l'arabesque et le slogan « The Path of Perfection. » écrit comme une signature.
// Apparitions successives (secondes) : la dernière se termine à 4,5 s, l'écran reste 0,5 s, puis fondu.
export const SPLASH_STEPS = {
  sigle: { delay: 0.2, duration: 0.9 },
  ligne: { delay: 0.9, duration: 0.8 },
  citation: { delay: 1.4, duration: 0.9 },
  arabesque: { delay: 2.1, duration: 1.0 },
  slogan: { delay: 2.7, duration: 1.8 },
};

export const BOOT_SPLASH_ID = "chay-boot-splash";

/** Retire le fond de démarrage d'index.html (affiché avant le chargement du code). */
export function removeBootSplash(doc = typeof document === "undefined" ? null : document) {
  doc?.getElementById?.(BOOT_SPLASH_ID)?.remove?.();
}
