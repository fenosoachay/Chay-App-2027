import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

// 1.4.15 : parole liée au titre en lecture (Paroles.musique_id = id du titre), pour le karaoké du lecteur.
// Gardée en mémoire et sur l'appareil : disponible hors connexion une fois vue.
const CLE = "chay_paroles_titres";
const memoire = new Map();
const lireCache = () => { try { return JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch { return {}; } };

export function useParoleDuTitre(trackId) {
  const [parole, setParole] = useState(() => (trackId ? memoire.get(trackId) ?? lireCache()[trackId] ?? null : null));
  useEffect(() => {
    if (!trackId) { setParole(null); return undefined; }
    let vivant = true;
    const connue = memoire.get(trackId) ?? lireCache()[trackId];
    setParole(connue ?? null);
    base44.entities.Paroles.filter({ musique_id: trackId }, "-created_date", 1)
      .then((rows) => {
        const p = rows?.[0];
        const v = p?.body ? { id: p.id, title: p.title, body: p.body, synchro: p.synchro || "", musique_id: trackId } : false;
        memoire.set(trackId, v);
        try {
          const c = lireCache();
          if (v) c[trackId] = v; else delete c[trackId];
          localStorage.setItem(CLE, JSON.stringify(c));
        } catch { /* stockage plein : tant pis */ }
        if (vivant) setParole(v || null);
      })
      .catch(() => {});
    return () => { vivant = false; };
  }, [trackId]);
  return parole || null;
}
