// 1.4.20 — Écoute les partages reçus d'autres apps et ouvre Messages pour choisir la conversation.
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ChayPartage } from "@/lib/partage";
import { estNatif } from "@/lib/chayConversation";
import { lirePartageNatif } from "@/lib/partageEntrant";

export default function PartageEntrantGestion() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!estNatif()) return undefined;
    let actif = true;
    const lire = async () => {
      const p = await lirePartageNatif();
      if (actif && p) navigate("/messages");
    };
    let poignee = null;
    // Écoute d'abord, puis lecture : rien n'est perdu si la copie se termine entre les deux.
    Promise.resolve(ChayPartage.addListener("partageRecu", lire)).then((h) => { poignee = h; }).catch(() => {});
    lire();
    return () => { actif = false; poignee?.remove?.(); };
  }, [navigate]);
  return null;
}
