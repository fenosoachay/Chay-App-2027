// Avant le premier rendu (chargé en <head> par index.html, sans attendre) : thème et taille de police.
// Fichier séparé et non script dans la page : la protection CSP de membres.chay.fr interdit les scripts écrits
// dans la page (seuls les fichiers du site sont autorisés).
// Anti-flash : applique le thème AVANT le premier rendu React.
//
// Règle : la préférence enregistrée ("chay-theme") est prioritaire ;
// sans préférence (nouvelle installation), le mode SOMBRE est le défaut.
// Ce script est en LECTURE SEULE — il n'écrase jamais la préférence.
(function () {
  var KEY = "chay-theme"; // doit rester synchronisé avec src/lib/theme.js
  var theme = null;
  try {
    theme = localStorage.getItem(KEY);
  } catch (e) {}
  if (theme !== "light" && theme !== "dark" && theme !== "auto") {
    theme = "dark"; // aucune préférence / valeur invalide => défaut sombre
  }
  var dark =
    theme === "dark" ||
    (theme === "auto" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
})();
// Taille du texte réglée sur cet appareil (src/lib/taillePolice.js), avant le premier rendu.
// 1.4.38 : seulement le texte de lecture (.texte-lecture) ; le reste de l'appli reste comme à 100 %.
(function () {
  try {
    var t = Number(localStorage.getItem("chay-taille-police"));
    if (!(t > 100)) return;
    t = t >= 150 ? 150 : Math.round(t / 5) * 5;
    document.documentElement.style.setProperty("--chay-lecture", String(t / 100));
    document.documentElement.setAttribute("data-police", String(t));
  } catch (e) {}
})();
// 1.4.38 : « Taille de l'affichage » du téléphone agrandie (Android) : annulée, l'appli reste comme à 100 %.
// L'échelle (densité actuelle / densité d'origine) est donnée par l'appli (MainActivity.java) et gardée pour
// le prochain démarrage ; la page est mise en page à la largeur d'origine puis réduite à l'écran.
(function () {
  var BASE = "width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content";
  window.chayEchelleAffichage = function (r) {
    try {
      r = Number(r);
      if (!(r > 0.5 && r < 3)) r = 1;
      localStorage.setItem("chay-echelle-affichage", String(r));
      var meta = document.querySelector('meta[name="viewport"]');
      if (!meta) return;
      meta.setAttribute("content", BASE);
      if (r <= 1.02) return; // pas agrandi (ou réduit) : rien à faire
      var l = window.innerWidth;
      var w = Math.round(l * r);
      var s = Math.round((1 / r) * 1000) / 1000;
      meta.setAttribute("content", "width=" + w + ", initial-scale=" + s + ", minimum-scale=" + s + ", maximum-scale=" + s + ", user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content");
      if (Math.abs(window.innerWidth - w) > 3) meta.setAttribute("content", BASE); // non suivi : on n'insiste pas
    } catch (e) {}
  };
  try { var r = Number(localStorage.getItem("chay-echelle-affichage")); if (r > 1.02) window.chayEchelleAffichage(r); } catch (e) {}
  try {
    window.addEventListener("orientationchange", function () {
      setTimeout(function () { try { window.chayEchelleAffichage(localStorage.getItem("chay-echelle-affichage") || 1); } catch (e) {} }, 350);
    });
  } catch (e) {}
})();
