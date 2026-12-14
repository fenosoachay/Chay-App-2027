// 1.4.18 — Fête en cours (Administration › Annonce fête), partagée par tous les écrans : chargée une fois,
// rechargée toutes les 10 minutes ; la fête active est recalculée chaque minute (début et fin à l'heure près).
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { feteActive } from "@/lib/fetes";

let fetes = [];
let charge = null;
let dernier = 0;
const abonnes = new Set();

function charger(force = false) {
  if (charge && !force) return charge;
  if (!force && Date.now() - dernier < 10 * 60 * 1000 && dernier) return Promise.resolve(fetes);
  charge = base44.entities.AnnonceFete.filter({ actif: true }, "-debut", 30)
    .then((l) => { fetes = Array.isArray(l) ? l : []; })
    .catch(() => { /* hors connexion ou serveur indisponible : pas de fête */ })
    .finally(() => { dernier = Date.now(); charge = null; abonnes.forEach((f) => f()); });
  return charge;
}

/** Recharge tout de suite (après un enregistrement dans l'admin). */
export const rechargerFetes = () => charger(true);

export default function useFete() {
  const [fete, setFete] = useState(() => feteActive(fetes));
  useEffect(() => {
    const maj = () => setFete(feteActive(fetes));
    abonnes.add(maj);
    charger();
    const minute = setInterval(maj, 60 * 1000);
    const dix = setInterval(() => charger(), 10 * 60 * 1000);
    return () => { abonnes.delete(maj); clearInterval(minute); clearInterval(dix); };
  }, []);
  return fete;
}
