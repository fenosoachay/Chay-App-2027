// 1.4.37 : interrupteur « Non-stop » en haut d'une playlist de musique ou de « Votre Playlist » : chaque utilisateur
// l'active pour lui (retenu sur l'appareil, par playlist) ; désactivé par défaut (src/lib/nonStop.js).
import React, { useEffect, useId, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { EVENEMENT_NON_STOP, ecrireNonStop, lireNonStop } from "@/lib/nonStop";

export default function InterrupteurNonStop({ cle, className = "" }) {
  const id = useId();
  const [actif, setActif] = useState(() => lireNonStop(cle));
  useEffect(() => {
    setActif(lireNonStop(cle));
    const maj = () => setActif(lireNonStop(cle));
    window.addEventListener(EVENEMENT_NON_STOP, maj);
    return () => window.removeEventListener(EVENEMENT_NON_STOP, maj);
  }, [cle]);
  if (!cle) return null;
  return (
    <div className={`inline-flex shrink-0 items-center gap-2 ${className}`}>
      <label htmlFor={id} className="cursor-pointer text-sm font-bold">Non-stop</label>
      <Switch id={id} checked={actif} onCheckedChange={(v) => { setActif(v); ecrireNonStop(cle, v); }} aria-label="Lecture non-stop" />
    </div>
  );
}
