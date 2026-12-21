// 1.4.17 : fichiers lus seulement avec Internet (1.4.31 : seulement les données Strong ; les Bibles sont dans l'app).
// Sur le site : même adresse que le site. Dans l'app Android / iPhone (fichiers retirés par scripts/alleger-app.mjs) :
// membres.chay.fr, par le client HTTP natif de Capacitor (pas de blocage CORS entre l'app et le site).
import { Capacitor, CapacitorHttp } from "@capacitor/core";

export const SITE = "https://membres.chay.fr";
export const MESSAGE_HORS_LIGNE = "Cette version de la Bible demande une connexion Internet.";

export async function chargerJsonEnLigne(chemin) {
  if (globalThis.navigator?.onLine === false) throw new Error(MESSAGE_HORS_LIGNE);
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.get({ url: `${SITE}${chemin}`, responseType: "json" });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      return typeof r.data === "string" ? JSON.parse(r.data) : r.data;
    }
    const r = await fetch(chemin, { cache: "default" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    throw new Error(globalThis.navigator?.onLine === false ? MESSAGE_HORS_LIGNE : `Chargement impossible (${e?.message || e}). Vérifiez la connexion.`);
  }
}
