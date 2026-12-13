// 1.4.18 : sur le téléphone, un lien vers un autre site touché n'importe où dans l'app (article, annonce, paroles…)
// s'ouvre dans l'onglet intégré (openExternal) au lieu de faire sortir de l'app. Les liens internes, les
// téléchargements (attribut download) et les liens déjà gérés par l'app (preventDefault) ne sont pas touchés.
import { Capacitor } from "@capacitor/core";
import { openExternal } from "@/lib/openExternal";

/** Adresse à ouvrir dans l'onglet intégré pour ce clic, ou null. */
export function lienExterne(lien, origine) {
  if (!lien || lien.hasAttribute?.("download")) return null;
  const href = lien.getAttribute?.("href") || "";
  if (!/^https?:\/\//i.test(href)) return null;
  try { return new URL(href).origin === origine ? null : href; } catch { return null; }
}

let installe = false;
export function ouvrirLiensDansApp() {
  if (installe || !Capacitor.isNativePlatform() || typeof document === "undefined") return;
  installe = true;
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const url = lienExterne(e.target?.closest?.("a[href]"), window.location.origin);
    if (!url) return;
    e.preventDefault();
    openExternal(url).catch(() => {});
  });
}
