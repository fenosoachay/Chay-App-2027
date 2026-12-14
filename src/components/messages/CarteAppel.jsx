// 1.4.18 — Carte d'appel dans une conversation, façon Messenger : icône (rouge si manqué ou refusé), titre adapté
// à celui qui lit (« Appel vidéo manqué » / « Pas de réponse »…), heure ou durée, et « Rappeler ».
import React from "react";
import { Phone, PhoneMissed, PhoneOff, Video, VideoOff } from "lucide-react";
import { carteAppel } from "@/lib/cartesAppel";

const ICONES = { phone: Phone, "phone-missed": PhoneMissed, "phone-off": PhoneOff, video: Video, "video-off": VideoOff };

export default function CarteAppel({ appel, moi, heure, onRappeler }) {
  const c = carteAppel(appel, moi);
  const Icone = ICONES[c.icone] || Phone;
  return (
    <div className="w-[248px] max-w-full rounded-[20px] border border-border bg-card p-3 text-foreground shadow-sm">
      <div className="flex items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${c.rouge ? "bg-[#E5383B] text-white" : "bg-muted text-foreground"}`}>
          <Icone className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-bold leading-tight">{c.titre}</div>
          <div className="truncate text-xs text-foreground/60">{[c.detail, heure].filter(Boolean).join(" · ")}</div>
        </div>
      </div>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onRappeler(); }}
        onPointerDown={(e) => e.stopPropagation()}
        className="mt-3 w-full rounded-xl bg-muted py-2.5 text-sm font-bold transition hover:bg-muted/70 active:scale-[0.98]"
      >
        Rappeler
      </button>
    </div>
  );
}
