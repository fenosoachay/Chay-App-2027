// 1.4.18 — Gestionnaire global des appels (monté dans Layout), façon Messenger :
// - appel lancé depuis une conversation (lancerAppel) -> appelDemarrer -> écran d'appel ;
// - appel entrant (temps réel sur la collection Appel, ou ouverture par la notification) -> écran « Accepter / Refuser » ;
// - 2e appel pendant un appel : bandeau « Appel en attente » ; un 3e est refusé comme « occupé » ;
// - fin d'appel (raccroché, manqué, refusé, occupé) : l'écran d'appel affiche la fin, avec « Rappeler ».
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Phone, PhoneOff, Video } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import Avatar from "@/components/messages/Avatar";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import {
  EVENEMENT_APPEL, demarrerAppel, rejoindreAppel, refuserAppel, quitterAppel, estEntrant, estActif, lancerAppel,
} from "@/lib/appels";
import { sonnerieEntrante, arreterSonnerie, bipsAttente, arreterAttente } from "@/lib/sonnerie";

// LiveKit (≈ 500 Ko) chargé seulement au moment d'un appel, pas au démarrage de l'app.
const AppelEcran = lazy(() => import("@/components/appels/AppelEcran"));

function AppelEntrant({ appel, onRepondre, onRefuser }) {
  const { nameOf, avatarOf } = useMemberDirectory();
  const nom = nameOf(appel.initiateur_id);
  const photo = avatarOf(appel.initiateur_id);
  const video = appel.type === "video";
  return createPortal(
    <div className="chay-appel-entree fixed inset-0 z-[100] flex flex-col items-center overflow-hidden bg-[#121019] text-white">
      <div className="chay-appel-fond" style={photo ? { backgroundImage: `url("${photo}")` } : { background: "radial-gradient(80% 60% at 50% 30%, #3b2f80, #121019)" }} />
      <div className="chay-appel-voile" />
      <div className="relative z-[1] flex flex-1 flex-col items-center px-6 text-center" style={{ paddingTop: "calc(var(--sa-top) + 4.5rem)" }}>
        <div className="relative" style={{ width: 128, height: 128 }}>
          <span className="chay-onde" /><span className="chay-onde" /><span className="chay-onde" />
          <div className="relative"><Avatar name={nom} src={photo} size={128} /></div>
        </div>
        <div className="mt-7 text-[28px] font-bold leading-tight">{nom}</div>
        <div className="mt-2 text-[15px] text-white/75">
          {appel.groupe ? "Appel de groupe Chay…" : video ? "Appel vidéo Chay…" : "Appel vocal Chay…"}
        </div>
      </div>
      <div className="relative z-[1] flex w-full max-w-xs justify-between px-6" style={{ paddingBottom: "calc(var(--sa-bottom, 0px) + 3.5rem)" }}>
        <div className="flex flex-col items-center gap-2">
          <button type="button" onClick={onRefuser} aria-label="Refuser" className="grid h-[68px] w-[68px] place-items-center rounded-full bg-[#E5383B] shadow-lg active:scale-90 transition">
            <PhoneOff className="h-7 w-7" />
          </button>
          <span className="text-sm text-white/80">Refuser</span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <button type="button" onClick={onRepondre} aria-label="Accepter" className="grid h-[68px] w-[68px] place-items-center rounded-full bg-[#2BB673] shadow-lg active:scale-90 transition">
            <span className="chay-decrocher inline-flex">{video ? <Video className="h-7 w-7" /> : <Phone className="h-7 w-7" />}</span>
          </button>
          <span className="text-sm text-white/80">Accepter</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function AppelsGestionnaire({ user }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [session, setSession] = useState(null); // { appel, url, token, sortant, occupe }
  const [entrant, setEntrant] = useState(null);
  const [attente, setAttente] = useState(null);
  const refuses = useRef(new Set());
  const etat = useRef({ session: null, entrant: null, attente: null });
  etat.current = { session, entrant, attente };
  const uid = user?.id;

  const proposer = useCallback((a) => {
    const { session: s, entrant: en, attente: at } = etat.current;
    if (refuses.current.has(a.id) || en?.id === a.id || at?.id === a.id || s?.appel.id === a.id) return;
    if (s || en) {
      // Déjà en appel (ou un appel sonne déjà) : 1er en attente, les suivants « occupé ».
      if (s && !at) { setAttente(a); bipsAttente(); return; }
      refuses.current.add(a.id);
      refuserAppel(a.id, "occupe");
      return;
    }
    setEntrant(a);
    sonnerieEntrante();
    // Sans réponse : la sonnerie s'arrête au bout de 50 s (le serveur déclare l'appel manqué).
    setTimeout(() => {
      if (etat.current.entrant?.id === a.id) { arreterSonnerie(); setEntrant(null); }
    }, 50000);
  }, []);

  // Temps réel : appels qui sonnent / changent / se terminent.
  useEffect(() => {
    if (!uid) return undefined;
    const suivre = (a) => {
      if (!a) return;
      const { session: s, entrant: en, attente: at } = etat.current;
      // Groupe : ça continue de sonner chez les autres quand quelqu'un a répondu (jusqu'à 50 s).
      const plusPourMoi = !estActif(a) || (a.presents || []).includes(uid) || (!a.groupe && a.statut !== "sonne");
      if (en && a.id === en.id && plusPourMoi) { arreterSonnerie(); setEntrant(null); }
      if (at && a.id === at.id && plusPourMoi) { arreterAttente(); setAttente(null); }
      if (s && a.id === s.appel.id) setSession((x) => (x && x.appel.id === a.id ? { ...x, appel: { ...x.appel, ...a } } : x));
      if (estEntrant(a, uid)) proposer(a);
    };
    const unsub = base44.entities.Appel.subscribe((ev) => {
      if (ev && (ev.type === "create" || ev.type === "update")) suivre(ev.data);
    });
    // Ouverture de l'app (notification touchée) : un appel sonne peut-être déjà.
    base44.entities.Appel.filter({ statut: "sonne" }, undefined, 10)
      .then((rows) => (rows || []).filter((a) => estEntrant(a, uid)).slice(-1).forEach(proposer))
      .catch(() => {});
    return () => { if (typeof unsub === "function") unsub(); arreterSonnerie(); arreterAttente(); };
  }, [uid, proposer]);

  // Appel lancé depuis une conversation (ou « Rappeler »).
  useEffect(() => {
    const surAppel = async (ev) => {
      if (etat.current.session) {
        toast({ title: "Vous êtes déjà en appel", description: "Raccrochez d'abord pour appeler quelqu'un d'autre." });
        return;
      }
      const { conversationId, type } = ev.detail || {};
      try {
        const r = await demarrerAppel(conversationId, type);
        if (!r?.token) throw new Error("Appel impossible");
        setSession({ ...r, conversationId, sortant: r.appel.statut === "sonne" && r.appel.initiateur_id === uid });
      } catch (e) {
        toast({ title: "Appel impossible", description: e?.message || "Réessayez dans un instant.", variant: "destructive" });
      }
    };
    window.addEventListener(EVENEMENT_APPEL, surAppel);
    return () => window.removeEventListener(EVENEMENT_APPEL, surAppel);
  }, [uid, toast]);

  const entrer = async (a) => {
    try {
      const r = await rejoindreAppel(a.id);
      if (!r?.token) throw new Error("Appel impossible");
      setSession({ ...r, conversationId: a.conversation_id, sortant: false });
    } catch (e) {
      toast({ title: "Appel terminé", description: e?.message || "L'appel n'est plus disponible." });
    }
  };
  const repondre = () => { const a = entrant; arreterSonnerie(); setEntrant(null); entrer(a); };
  const refuser = () => { const a = entrant; refuses.current.add(a.id); arreterSonnerie(); setEntrant(null); refuserAppel(a.id); };
  const refuserAttente = () => { const a = attente; refuses.current.add(a.id); arreterAttente(); setAttente(null); refuserAppel(a.id, "occupe"); };
  const repondreAttente = async () => {
    const a = attente;
    const s = session;
    arreterAttente();
    setAttente(null);
    if (s) await quitterAppel(s.appel.id);
    setSession(null);
    entrer(a);
  };
  const finir = (suite) => {
    const s = etat.current.session;
    const at = etat.current.attente;
    setSession(null);
    // Un appel attendait : il sonne maintenant normalement.
    if (at) { arreterAttente(); setAttente(null); setEntrant(at); sonnerieEntrante(); }
    if (suite === "message" && s?.conversationId) navigate(`/messages?c=${encodeURIComponent(s.conversationId)}`);
  };
  const rappeler = (type) => {
    const s = etat.current.session;
    setSession(null);
    if (s?.conversationId) setTimeout(() => lancerAppel(s.conversationId, type), 50);
  };

  if (!uid) return null;
  if (session) {
    return (
      <Suspense fallback={null}>
        <AppelEcran
          key={session.appel.id}
          session={session}
          user={user}
          attente={attente}
          onRepondreAttente={repondreAttente}
          onRefuserAttente={refuserAttente}
          onFin={finir}
          onRappeler={rappeler}
        />
      </Suspense>
    );
  }
  if (entrant) return <AppelEntrant appel={entrant} onRepondre={repondre} onRefuser={refuser} />;
  return null;
}
