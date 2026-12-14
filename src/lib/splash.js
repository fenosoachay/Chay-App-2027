// Animation de départ (SplashScreen) : 5,6 secondes, lente ; un toucher la passe.
// Le MÊME dégradé est affiché du lancement natif Android (res/drawable/splash_gradient.xml) à index.html
// (#chay-boot-splash) puis au splash React : plus de clignotement (bleu -> noir -> dégradé).

export const SPLASH_GRADIENT = "linear-gradient(135deg, #4A6CFE 0%, #8A56E2 50%, #FF57B2 100%)";
export const SPLASH_COLORS = ["#4A6CFE", "#8A56E2", "#FF57B2"];
export const SPLASH_DURATION_MS = 5600;
export const SPLASH_EXIT_S = 0.6;

// 1.4.18 : EGC, trait, citation, puis l'arabesque dorée (2,2 s) et le slogan « The Path of Perfection. » écrit
// lentement comme une signature (2,8 s). La dernière apparition se termine à 5,2 s, l'écran reste 0,4 s, puis fondu.
export const SPLASH_STEPS = {
  sigle: { delay: 0.2, duration: 0.8 },
  ligne: { delay: 0.7, duration: 0.8 },
  citation: { delay: 1.1, duration: 0.8 },
  arabesque: { delay: 1.6, duration: 2.2 },
  slogan: { delay: 2.4, duration: 2.8 },
};

export const BOOT_SPLASH_ID = "chay-boot-splash";

/** Retire le fond de démarrage d'index.html (affiché avant le chargement du code). */
export function removeBootSplash(doc = typeof document === "undefined" ? null : document) {
  doc?.getElementById?.(BOOT_SPLASH_ID)?.remove?.();
}
