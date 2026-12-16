import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CLE_VERSION_VUE, VERSION_ACTUELLE, comparerVersions, nouveautesDepuis, versionVue } from "@/lib/nouveautes";
import { useAuth } from "@/lib/AuthContext";
import { usePreferences } from "@/lib/PreferencesContext";
import ElementNouveaute from "@/components/nouveautes/ElementNouveaute";
import { useBackHandler } from "@/hooks/useBackHandler";

// 1.4.12 : « Quoi de neuf » juste après une mise à jour (première ouverture de la nouvelle version, APK ou site).
// Seulement s'il y a du nouveau pour les membres depuis la version déjà vue sur cet appareil ; première
// installation : rien (la version est notée). Attend la fin de l'écran de démarrage (`pret`).
function lire(cle) {
  try { return globalThis.localStorage?.getItem(cle) || null; } catch { return null; }
}
function ecrire(cle, v) {
  try { globalThis.localStorage?.setItem(cle, v); } catch { /* navigation privée : tant pis */ }
}
function dejaUtilise() {
  try {
    const ls = globalThis.localStorage;
    for (let i = 0; i < (ls?.length || 0); i++) {
      const k = ls.key(i) || "";
      if (k !== CLE_VERSION_VUE && (k.startsWith("chay") || k.startsWith("pocketbase_auth"))) return true;
    }
  } catch { /* rien */ }
  return false;
}

export default function QuoiDeNeuf({ pret = true }) {
  const [versions, setVersions] = useState(null); // null : pas encore calculé ; [] : rien à montrer
  const feuille = useRef(null);

  // 1.4.15 : la version vue est aussi gardée dans le compte (réglages) : vue sur le téléphone = pas remontrée
  // sur la tablette. On attend donc que le compte soit chargé.
  const { user, isLoadingAuth } = useAuth();
  const { prefs, setPref, compteCharge } = usePreferences();
  const compteVu = user ? prefs?.version_vue : null;
  useEffect(() => {
    if (!pret || versions !== null || isLoadingAuth || (user && !compteCharge)) return;
    const locale = lire(CLE_VERSION_VUE);
    const gardee = [locale, compteVu].filter(Boolean).sort(comparerVersions).pop() || null;
    const vue = versionVue(gardee, dejaUtilise());
    const liste = nouveautesDepuis(vue, undefined, undefined, user?.role === "admin"); // 1.4.24 : nouveautés admin pour les admins seulement
    ecrire(CLE_VERSION_VUE, VERSION_ACTUELLE); // montré une seule fois
    if (user && comparerVersions(compteVu || "0", VERSION_ACTUELLE) < 0) setPref("version_vue", VERSION_ACTUELLE, { silencieux: true });
    setVersions(liste);
  }, [pret, versions, isLoadingAuth, user, compteCharge, compteVu, setPref]);

  // Montée de la feuille (Web Animations : jouée même quand les animations sont réduites).
  useEffect(() => {
    if (!versions?.length || !feuille.current?.animate) return;
    feuille.current.animate(
      [{ transform: "translateY(40px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }],
      { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  }, [versions]);

  const ouvert = Boolean(versions?.length);
  const fermer = () => setVersions([]);
  useBackHandler(ouvert, fermer); // bouton retour d'Android : ferme la liste

  if (!ouvert) return null;
  const plusieurs = versions.length > 1; // plusieurs versions sautées : une rubrique par version
  const titre = `Quoi de neuf dans la ${versions[0].version}`;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={titre}>
      <button type="button" aria-label="Fermer" onClick={fermer} className="absolute inset-0 bg-[#140e28]/50" />
      <div
        ref={feuille}
        className="relative flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[26px] bg-background px-[18px] pb-[calc(18px+var(--sa-bottom,0px))] pt-2.5 shadow-2xl sm:rounded-[26px]"
      >
        <span className="mx-auto mb-3 block h-[5px] w-[42px] rounded-full bg-foreground/15 sm:hidden" />
        <div className="rounded-[20px] bg-gradient-to-r from-[#4A6CFE] via-[#9B5CF6] to-[#FF57B2] p-4 text-white">
          <p className="text-[0.65rem] font-black uppercase tracking-[0.14em] opacity-85">Mise à jour installée</p>
          <h2 className="mt-1 font-display text-xl font-black leading-tight">{titre}</h2>
          <p className="mt-0.5 text-xs opacity-90">Voici ce qui change pour vous.</p>
        </div>
        <ul className="-mx-1 mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
          {versions.map((v) => (
            <React.Fragment key={v.version}>
              {plusieurs && <li className="pt-3 text-[0.7rem] font-black uppercase tracking-wider text-foreground/50">Version {v.version}</li>}
              {v.items.map((it, i) => <ElementNouveaute key={i} item={it} />)}
            </React.Fragment>
          ))}
        </ul>
        <button
          type="button"
          onClick={fermer}
          className="mt-3 w-full rounded-full bg-gradient-to-r from-[#4A6CFE] to-[#FF57B2] py-3 text-base font-black text-white"
        >
          C'est parti
        </button>
      </div>
    </div>,
    document.body,
  );
}
