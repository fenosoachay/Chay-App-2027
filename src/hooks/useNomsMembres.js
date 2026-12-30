// 1.4.35 : noms des membres (profils publics), chargés une fois et gardés en mémoire : mentions des commentaires.
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { dedupeProfiles } from "@/hooks/usePresence";

let cache = null;
let enCours = null;
const charger = () => {
  if (cache) return Promise.resolve(cache);
  if (!enCours) {
    enCours = base44.entities.MemberProfile.list("display_name", 2000)
      .then((rows) => {
        cache = dedupeProfiles((Array.isArray(rows) ? rows : []).filter((p) => p.created_by_id && p.display_name && !p.systeme))
          .map((p) => ({ id: p.created_by_id, nom: String(p.display_name).trim(), avatar: p.avatar_url || "" }));
        return cache;
      })
      .catch(() => [])
      .finally(() => { enCours = null; });
  }
  return enCours;
};

/** [{ id, nom, avatar }] de tous les membres (vide tant que ce n'est pas chargé). `actif` faux : rien n'est chargé. */
export function useNomsMembres(actif = true) {
  const [l, setL] = useState(() => cache || []);
  useEffect(() => {
    if (!actif || cache) return undefined;
    let vivant = true;
    charger().then((r) => { if (vivant) setL(r); });
    return () => { vivant = false; };
  }, [actif]);
  return l;
}
