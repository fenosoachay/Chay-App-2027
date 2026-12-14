import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

// 1.4.20 — Admin : nombre d'inscriptions à valider (pastille d'Administration). Relu toutes les 60 s et au retour
// dans l'app ; `refresh` après une décision.
export function useInscriptionsEnAttente(enabled) {
  const [nombre, setNombre] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const r = await base44.functions.invoke("inscriptionsEnAttente", {});
      setNombre(Number(r?.data?.total) || 0);
    } catch {
      /* serveur pas encore à jour : pas de pastille */
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    refresh();
    const t = setInterval(refresh, 60000);
    const retour = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", retour);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", retour); };
  }, [enabled, refresh]);

  return { nombre, refresh };
}
