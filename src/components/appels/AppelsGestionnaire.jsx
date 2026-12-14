// 1.4.19 — Gestionnaire global des appels (monté dans Layout) :
// - appel lancé depuis une conversation (lancerAppel) -> appelDemarrer -> écran d'appel ;
// - appel entrant (temps réel sur la collection Appel, ou ouverture par la notification) -> écran « Répondre / Refuser » ;
// - appel terminé ailleurs (raccroché, manqué) -> fermeture.
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Phone, PhoneOff, Video } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import Avatar from "@/components/messages/Avatar";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import {
  EVENEMENT_APPEL, demarrerAppel, rejoindreAppel, refuserAppel, estEntrant, estActif,
} from "@/lib/appels";
import { sonnerieEntrante, arreterSonnerie } from "@/lib/sonnerie";

// LiveKit (≈ 500 Ko) chargé seulement au moment d'un appel, pas au démarrage de l'app.
const AppelEcran = lazy(() => import("@/components/appels/AppelEcran"));

function AppelEntrant({ appel, onRepondre, onRefuser }) {
  const { nameOf, avatarOf } = useMemberDirectory();
  const nom = nameOf(appel.initiateur_id);
  const video = appel.type === "video";
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-neutral-900 text-white flex flex-col items-center" style={{ paddingTop: "var(--sa-top)" }}>
      <div className="mt-16 text-sm text-white/60">{appel.groupe ? "Appel de groupe" : video ? "Appel vidéo Chay…" : "Appel vocal Chay…"}</div>
      <div className="mt-8"><Avatar name={nom} src={avatarOf(appel.initiateur_id)} size={110} /></div>
      <div className="mt-4 text-2xl font-bold">{nom}</div>
      <div className="mt-auto mb-16 flex gap-20">
        <div className="text-center">
          <button type="button" onClick={onRefuser} aria-label="Refuser" className="h-16 w-16 rounded-full bg-red-600 grid place-items-center active:scale-95">
            <PhoneOff className="h-7 w-7" />
          </button>
          <div className="mt-2 text-sm text-white/70">Refuser</div>
        </div>
        <div className="text-center">
          <button type="button" onClick={onRepondre} aria-label="Répondre" className="h-16 w-16 rounded-full bg-emerald-600 grid place-items-center active:scale-95 animate-pulse">
            {video ? <Video className="h-7 w-7" /> : <Phone className="h-7 w-7" />}
          </button>
          <div className="mt-2 text-sm text-white/70">Répondre</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function AppelsGestionnaire({ user }) {
  const { toast } = useToast();
  const [session, setSession] = useState(null); // { appel, url, token, sortant, titre }
  const [entrant, setEntrant] = useState(null);
  const refuses = useRef(new Set());
  const etat = useRef({ session: null, entrant: null });
  etat.current = { session, entrant };
  const uid = user?.id;

  const proposer = useCallback((a) => {
    if (etat.current.session || etat.current.entrant || refuses.current.has(a.id)) return;
    setEntrant(a);
    sonnerieEntrante();
    // Sans réponse : la sonnerie s'arrête au bout de 50 s (le serveur déclare l'appel manqué).
    setTimeout(() => {
      if (etat.current.entrant?.id === a.id) { arreterSonnerie(); setEntrant(null); }
    }, 50000);
  }, []);

  // Temps réel : appels qui sonnent / se terminent.
  useEffect(() => {
    if (!uid) return undefined;
    const suivre = (a) => {
      if (!a) return;
      const { session: s, entrant: en } = etat.current;
      // Groupe : ça continue de sonner chez les autres quand quelqu'un a répondu (jusqu'à 50 s).
      const fini = !estActif(a) || (a.presents || []).includes(uid) || (!a.groupe && a.statut !== "sonne");
      if (en && a.id === en.id && fini) { arreterSonnerie(); setEntrant(null); }
      if (s && a.id === s.appel.id && !estActif(a)) setSession(null);
      if (estEntrant(a, uid)) proposer(a);
    };
    const unsub = base44.entities.Appel.subscribe((ev) => {
      if (ev && (ev.type === "create" || ev.type === "update")) suivre(ev.data);
    });
    // Ouverture de l'app (notification touchée) : un appel sonne peut-être déjà.
    base44.entities.Appel.filter({ statut: "sonne" }, undefined, 10)
      .then((rows) => (rows || []).filter((a) => estEntrant(a, uid)).slice(-1).forEach(proposer))
      .catch(() => {});
    return () => { if (typeof unsub === "function") unsub(); arreterSonnerie(); };
  }, [uid, proposer]);

  // Appel lancé depuis une conversation.
  useEffect(() => {
    const surAppel = async (ev) => {
      if (etat.current.session) return;
      const { conversationId, type } = ev.detail || {};
      try {
        const r = await demarrerAppel(conversationId, type);
        if (!r?.token) throw new Error("Appel impossible");
        setSession({ ...r, sortant: r.appel.statut === "sonne" && r.appel.initiateur_id === uid });
      } catch (e) {
        toast({ title: "Appel impossible", description: e?.message || "Réessayez dans un instant.", variant: "destructive" });
      }
    };
    window.addEventListener(EVENEMENT_APPEL, surAppel);
    return () => window.removeEventListener(EVENEMENT_APPEL, surAppel);
  }, [uid, toast]);

  const repondre = async () => {
    const a = entrant;
    arreterSonnerie();
    setEntrant(null);
    try {
      const r = await rejoindreAppel(a.id);
      if (!r?.token) throw new Error("Appel impossible");
      setSession({ ...r, sortant: false });
    } catch (e) {
      toast({ title: "Appel terminé", description: e?.message || "L'appel n'est plus disponible." });
    }
  };
  const refuser = () => {
    const a = entrant;
    refuses.current.add(a.id);
    arreterSonnerie();
    setEntrant(null);
    refuserAppel(a.id);
  };

  if (!uid) return null;
  if (session) {
    return (
      <Suspense fallback={null}>
        <AppelEcran key={session.appel.id} session={session} user={user} sortant={session.sortant} onFin={() => setSession(null)} />
      </Suspense>
    );
  }
  if (entrant) return <AppelEntrant appel={entrant} onRepondre={repondre} onRefuser={refuser} />;
  return null;
}
