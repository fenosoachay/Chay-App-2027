import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { lireAnimation, lireFond, lireLignes } from "@/lib/karaoke";

// 1.4.15 : karaoké du titre en lecture (Admin › Karaoké) et fond par défaut (musique_id « defaut »).
// Gardés en mémoire et sur l'appareil : disponibles hors connexion une fois vus.
const CLE = "chay_karaoke";
const memoire = new Map();
const lireCache = () => { try { return JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch { return {}; } };
const garder = (id, v) => {
  memoire.set(id, v);
  try {
    const c = lireCache();
    if (v) c[id] = v; else delete c[id];
    localStorage.setItem(CLE, JSON.stringify(c));
  } catch { /* stockage plein : tant pis */ }
};
const connu = (id) => (memoire.has(id) ? memoire.get(id) : lireCache()[id]);
const simplifier = (r) => (r ? { titre: r.titre || "", lignes: r.lignes || "", fond: r.fond || "", animation: r.animation || "" } : false);

export function useKaraokeDuTitre(trackId) {
  const calculer = () => {
    const k = trackId ? connu(trackId) : null;
    if (!k) return null;
    const lignes = lireLignes(k.lignes);
    if (!lignes.length) return null;
    const defaut = connu("defaut");
    // 1.4.16 : animation du chant, sinon celle par défaut (enregistrement « defaut »), sinon le fondu.
    return { titre: k.titre, lignes, fond: lireFond(k.fond) || lireFond(defaut?.fond), animation: lireAnimation(k.animation) || lireAnimation(defaut?.animation) };
  };
  const [karaoke, setKaraoke] = useState(calculer);
  useEffect(() => {
    setKaraoke(calculer());
    if (!trackId) return undefined;
    let vivant = true;
    Promise.all([
      base44.entities.Karaoke.filter({ musique_id: trackId }, "-updated_date", 1).then((r) => garder(trackId, simplifier(r?.[0]))),
      base44.entities.Karaoke.filter({ musique_id: "defaut" }, "-updated_date", 1).then((r) => garder("defaut", simplifier(r?.[0]))),
    ]).catch(() => {}).finally(() => { if (vivant) setKaraoke(calculer()); });
    return () => { vivant = false; };
  }, [trackId]); // eslint-disable-line react-hooks/exhaustive-deps
  return karaoke;
}
