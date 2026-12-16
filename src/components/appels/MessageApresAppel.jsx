// 1.4.25 (lot B) — Personne n'a répondu : laisser un message vocal sans quitter l'écran d'appel (comme Messenger).
// L'enregistrement démarre tout de suite ; « Envoyer » le dépose dans la conversation, comme un message vocal normal
// (même envoi vers R2, même message, même notification). « Supprimer » revient à l'écran de fin d'appel.
import React, { useEffect, useRef, useState } from "react";
import { Check, RefreshCw, Send, Trash2 } from "lucide-react";
import { useEnregistreur } from "@/components/messages/EnregistreurVocal";
import { envoyerPieceJointe } from "@/lib/upload";
import { base44 } from "@/api/base44Client";
import { apercuPiece, formatDuree } from "@/lib/piecesJointes";

export default function MessageApresAppel({ conversationId, nom, onEnvoye, onAnnuler }) {
  const [etat, setEtat] = useState("enregistre"); // enregistre | envoi | envoye | erreur
  const [progres, setProgres] = useState(0);
  const [erreur, setErreur] = useState("");
  const dernier = useRef(null);
  const ferme = useRef(false);

  const envoyer = async (fichier, duree) => {
    dernier.current = { fichier, duree };
    setEtat("envoi");
    setErreur("");
    setProgres(0);
    try {
      const url = await envoyerPieceJointe(fichier, { onProgress: setProgres });
      const r = await base44.functions.invoke("createMessage", { conversation_id: conversationId, text: "", piece_jointe: { url, vocal: true, duree } });
      const pj = r?.data?.piece_jointe || { genre: "vocal" };
      await base44.entities.Conversation.update(conversationId, {
        last_message_text: apercuPiece(pj),
        last_message_at: r?.data?.created_date || new Date().toISOString(),
      }).catch(() => {});
      setEtat("envoye");
      setTimeout(() => { if (!ferme.current) onEnvoye(); }, 1200);
    } catch (e) {
      setEtat("erreur");
      setErreur(e?.message || "Échec de l'envoi.");
    }
  };

  const enr = useEnregistreur({
    onTermine: envoyer,
    onErreur: (message) => { setEtat("erreur"); setErreur(message); },
  });
  const demarrerRef = useRef(enr.demarrer);
  demarrerRef.current = enr.demarrer;
  useEffect(() => {
    demarrerRef.current();
    return () => { ferme.current = true; };
  }, []);

  const supprimer = () => { enr.arreter(false); onAnnuler(); };

  return (
    <div className="flex w-full max-w-sm flex-col items-center text-center">
      <div className="text-base font-semibold">Message pour {nom}</div>
      {etat === "enregistre" && (
        <>
          <div className="mt-4 flex w-full items-center gap-3 rounded-full bg-white/10 px-4 py-3" role="status" aria-label="Enregistrement du message vocal">
            <span className="animate-pulse h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" aria-hidden="true" />
            <span className="shrink-0 text-sm font-semibold tabular-nums">{formatDuree(enr.secondes)}</span>
            <span ref={enr.niveaux} className="flex h-6 min-w-0 flex-1 items-center gap-[2px] overflow-hidden" aria-hidden="true">
              {Array.from({ length: 28 }, (_, i) => (
                <span key={i} className="h-full flex-1 rounded-full bg-white/80" style={{ transform: "scaleY(0.15)", transition: "transform 80ms linear" }} />
              ))}
            </span>
          </div>
          <div className="mt-6 flex items-start justify-center gap-10">
            <button type="button" onClick={supprimer} className="flex flex-col items-center gap-1.5 text-xs font-medium" aria-label="Supprimer le message">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-white/15"><Trash2 className="h-6 w-6" /></span>
              Supprimer
            </button>
            <button type="button" onClick={() => enr.arreter(true)} disabled={!enr.actif || enr.secondes < 1} className="flex flex-col items-center gap-1.5 text-xs font-medium disabled:opacity-50" aria-label="Envoyer le message vocal">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-[#2BB673]"><Send className="ml-0.5 h-6 w-6" /></span>
              Envoyer
            </button>
          </div>
        </>
      )}
      {etat === "envoi" && <div className="mt-5 text-sm text-white/80">Envoi… {Math.round(progres)} %</div>}
      {etat === "envoye" && <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#7BE0A8]"><Check className="h-4 w-4" /> Message envoyé</div>}
      {etat === "erreur" && (
        <>
          <div className="mt-4 rounded-xl bg-red-600/80 px-3 py-2 text-sm">{erreur}</div>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={onAnnuler} className="rounded-full bg-white/15 px-4 py-2 text-sm font-bold">Fermer</button>
            {dernier.current && (
              <button type="button" onClick={() => envoyer(dernier.current.fichier, dernier.current.duree)} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-neutral-900">
                <RefreshCw className="h-4 w-4" /> Réessayer
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
