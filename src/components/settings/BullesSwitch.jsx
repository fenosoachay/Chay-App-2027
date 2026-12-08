import React, { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import PrefSwitch from "@/components/settings/PrefSwitch";
import { ChayConversation } from "@/lib/chayConversation";

// 1.4.15 : les bulles de conversation (messages privés) ne s'affichent que si l'utilisateur le choisit.
export default function BullesSwitch() {
  const android = Capacitor.getPlatform?.() === "android";
  const [actif, setActif] = useState(false);
  const [pret, setPret] = useState(false);
  useEffect(() => {
    if (!android) return;
    ChayConversation.bulles({}).then((r) => setActif(Boolean(r?.actif))).catch(() => {}).finally(() => setPret(true));
  }, [android]);
  if (!android) return null;
  const changer = (v) => {
    setActif(v);
    ChayConversation.bulles({ actif: v }).then((r) => setActif(Boolean(r?.actif))).catch(() => setActif(!v));
  };
  return (
    <PrefSwitch
      id="bulles-conversation"
      label="Bulles de conversation"
      description="Les messages privés s'ouvrent dans une bulle flottante. Désactivé par défaut."
      checked={actif}
      disabled={!pret}
      onChange={changer}
    />
  );
}
