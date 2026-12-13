// 1.4.16 : quelles versions de la Bible chaque niveau de compte voit, dans la liste de lecture (versions principale
// et seconde) et dans le comparateur. Réglé par les admins dans Admin › Multimédia › Verset › Versions de la Bible
// (collection BibleReglage, fiche cle « versions »). Valeurs : « tous » (Utilisateur), « membre », « vip », « masquee ».
// La Louis Segond reste visible pour tous, partout. Sans réglage : toutes les versions pour tous (comme avant).
// Les textes sont dans l'app : ce réglage masque les versions dans les listes, il ne les verrouille pas.
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { getCachedJson, setCachedJson } from "@/lib/offlineCache";

import { NIVEAUX_VERSION, VERSION_TOUJOURS, lireAcces, versionProposee, versionVisible } from "@/lib/bibleAccesRegles";

export { NIVEAUX_VERSION, VERSION_TOUJOURS, lireAcces, versionVisible };
const CLE = "versions";
const CACHE = "bible-acces-versions";

export async function chargerAcces() {
  const rows = await base44.entities.BibleReglage.filter({ cle: CLE }, "-updated_date", 1);
  const fiche = (Array.isArray(rows) && rows[0]) || null;
  return { fiche, acces: lireAcces(fiche?.valeur) };
}

/** Réglage courant (gardé hors connexion) + compte connecté. */
export function useAccesVersions() {
  const { user, isLocalMode } = useAuth();
  const [acces, setAcces] = useState({});
  useEffect(() => {
    let actif = true;
    getCachedJson(CACHE).then((c) => { if (actif && c && typeof c === "object") setAcces((a) => (Object.keys(a).length ? a : c)); }).catch(() => {});
    chargerAcces()
      .then(({ acces: a }) => { if (actif) { setAcces(a); setCachedJson(CACHE, a); } })
      .catch(() => {});
    return () => { actif = false; };
  }, []);
  // 1.4.17 : hors connexion (et 1.4.18 : sans compte connecté), seules Louis Segond et malgache sont proposées.
  const [enLigne, setEnLigne] = useState(() => globalThis.navigator?.onLine !== false);
  useEffect(() => {
    const maj = () => setEnLigne(globalThis.navigator?.onLine !== false);
    globalThis.addEventListener?.("online", maj);
    globalThis.addEventListener?.("offline", maj);
    return () => { globalThis.removeEventListener?.("online", maj); globalThis.removeEventListener?.("offline", maj); };
  }, []);
  const compte = { role: user?.role, niveau: user?.niveau };
  return {
    acces,
    enLigne,
    visible: (id, mode) => versionProposee(id, { enLigne, connecte: Boolean(user?.id) && !isLocalMode }) && versionVisible(acces, id, mode, compte),
  };
}
