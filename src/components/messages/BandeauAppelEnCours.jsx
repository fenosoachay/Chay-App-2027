// 1.4.18 — Conversation de groupe : un appel est en cours sans moi -> bandeau « Appel en cours · Rejoindre »
// (comme Messenger). Suivi en temps réel ; disparaît quand l'appel se termine ou quand on le rejoint.
import React, { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { base44 } from "@/api/base44Client";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { estActif, lancerAppel } from "@/lib/appels";

export default function BandeauAppelEnCours({ conversationId, userId }) {
  const [appel, setAppel] = useState(null);
  const { prenomOf } = useMemberDirectory();
  useEffect(() => {
    if (!conversationId) return undefined;
    let vivant = true;
    base44.entities.Appel.filter({ conversation_id: conversationId }, undefined, 10)
      .then((l) => { if (vivant) setAppel((l || []).filter((a) => a.groupe && estActif(a)).pop() || null); })
      .catch(() => {});
    const unsub = base44.entities.Appel.subscribe((ev) => {
      const a = ev?.data;
      if (!a || a.conversation_id !== conversationId || !a.groupe) return;
      setAppel(estActif(a) ? a : null);
    });
    return () => { vivant = false; if (typeof unsub === "function") unsub(); };
  }, [conversationId]);
  const presents = appel?.presents || [];
  if (!appel || presents.includes(userId) || !presents.length) return null;
  const noms = presents.slice(0, 3).map((id) => prenomOf(id)).join(", ");
  return (
    <div className="relative z-[2] mx-3 mt-2 flex items-center gap-3 rounded-2xl bg-[#2BB673] px-3 py-2.5 text-white shadow-lg">
      <Users className="h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold leading-tight">Appel {appel.type === "video" ? "vidéo" : "vocal"} en cours</div>
        <div className="truncate text-xs text-white/85">{noms}{presents.length > 3 ? ` +${presents.length - 3}` : ""}</div>
      </div>
      <button type="button" onClick={() => lancerAppel(conversationId, appel.type)} className="rounded-full bg-white px-4 py-1.5 text-sm font-bold text-[#0F6E56] active:scale-95 transition">
        Rejoindre
      </button>
    </div>
  );
}
