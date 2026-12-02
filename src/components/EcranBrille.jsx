import React, { useEffect, useState } from "react";
import { EVENEMENT_ECRAN_BRILLE } from "@/lib/ecranBrille";

// Cadre or autour de tout l'écran (au-dessus du lecteur et des fenêtres), sans gêner les doigts.
export default function EcranBrille() {
  const [tour, setTour] = useState(0);
  useEffect(() => {
    const brille = () => setTour((n) => n + 1);
    window.addEventListener(EVENEMENT_ECRAN_BRILLE, brille);
    return () => window.removeEventListener(EVENEMENT_ECRAN_BRILLE, brille);
  }, []);
  useEffect(() => {
    if (!tour) return undefined;
    const t = setTimeout(() => setTour(0), 4200);
    return () => clearTimeout(t);
  }, [tour]);
  if (!tour) return null;
  return <div key={tour} className="chay-ecran-brille pointer-events-none fixed inset-0 z-[2147483000]" aria-hidden="true" />;
}
