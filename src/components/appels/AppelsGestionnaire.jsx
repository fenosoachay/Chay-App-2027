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
import { sonnerieEntrante, arreterSonnerie, bipsAttente, arreterAttente, sonFin } from "@/lib/sonnerie";
import { BoutonGlisse } from "@/components/appels/BoutonAppel";
import { App as CapacitorApp } from "@capacitor/app";
import { ToastAction } from "@/components/ui/toast";
import {
  actionAppelEnAttente, appEnArrierePlan, audioNatif, fermerNotificationAppel, ouvrirReglagePleinEcran, pleinEcranAutorise,
  ouvrirReglageSuperposition, superpositionAutorisee,
} from "@/lib/appelAudio";
import { actionCallKitEnAttente, callkitActif, callkitFin, callkitSonne, ecouterCallKit } from "@/lib/callkit";

// LiveKit (≈ 500 Ko) chargé seulement au moment d'un appel, pas au démarrage de l'app.
const AppelEcran = lazy(() => import("@/components/appels/AppelEcran"));

function AppelEntrant({ appel, onRepondre, onRefuser }) {
  const { nameOf, avatarOf } = useMemberDirectory();
  const nom = nameOf(appel.initiateur_id);
  const photo = avatarOf(appel.initiateur_id);
  const video = appel.type === "video";
  const [sortie, setSortie] = useState(false);
  return createPortal(
    <div className={`${sortie ? "chay-appel-sortie-vite" : "chay-appel-entree"} fixed inset-0 z-[100] flex flex-col items-center overflow-hidden bg-[#121019] text-white`}>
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
        <BoutonGlisse couleur="#E5383B" label="Refuser" onPresse={() => setSortie(true)} onValider={onRefuser}>
          <PhoneOff className="h-7 w-7" />
        </BoutonGlisse>
        <BoutonGlisse couleur="#2BB673" label="Accepter" onPresse={() => setSortie(true)} onValider={onRepondre}>
          <span className="chay-decrocher inline-flex">{video ? <Video className="h-7 w-7" /> : <Phone className="h-7 w-7" />}</span>
        </BoutonGlisse>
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
  const parCallKit = useRef(new Set()); // iPhone : appels qui sonnent dans l'écran d'appel d'Apple
  const proposerRef = useRef(null);
  const etat = useRef({ session: null, entrant: null, attente: null });
  etat.current = { session, entrant, attente };
  const uid = user?.id;

  const proposer = useCallback((a, sansCallKit = false) => {
    const { session: s, entrant: en, attente: at } = etat.current;
    if (refuses.current.has(a.id) || en?.id === a.id || at?.id === a.id || s?.appel.id === a.id) return;
    if (s || en) {
      // Déjà en appel (ou un appel sonne déjà) : 1er en attente, les suivants « occupé ».
      if (s && !at) { setAttente(a); bipsAttente(); return; }
      refuses.current.add(a.id);
      refuserAppel(a.id, "occupe");
      return;
    }
    // iPhone : si l'écran d'appel d'Apple sonne déjà (push VoIP), pas de 2e sonnerie dans l'app ; la réponse
    // arrive par l'événement « action ». Sinon (push VoIP pas reçu), l'écran de Chay sonne comme d'habitude.
    if (!sansCallKit && callkitActif()) {
      if (parCallKit.current.has(a.id)) return;
      parCallKit.current.add(a.id);
      callkitSonne(a.id).then((oui) => { if (!oui) proposerRef.current?.(a, true); });
      return;
    }
    setEntrant(a);
    sonnerieEntrante();
    fermerNotificationAppel(a.id);
    // Sans réponse : la sonnerie s'arrête au bout de 50 s (le serveur déclare l'appel manqué).
    setTimeout(() => {
      if (etat.current.entrant?.id === a.id) { arreterSonnerie(); setEntrant(null); }
    }, 50000);
  }, []);
  proposerRef.current = proposer;

  // Temps réel : appels qui sonnent / changent / se terminent.
  useEffect(() => {
    if (!uid) return undefined;
    const suivre = (a) => {
      if (!a) return;
      const { session: s, entrant: en, attente: at } = etat.current;
      // Groupe : ça continue de sonner chez les autres quand quelqu'un a répondu (jusqu'à 50 s).
      const plusPourMoi = !estActif(a) || (a.presents || []).includes(uid) || (!a.groupe && a.statut !== "sonne");
      if (en && a.id === en.id && plusPourMoi) { arreterSonnerie(); setEntrant(null); }
      // iPhone : appel fini, ou pris sur un autre appareil : l'écran d'Apple arrête de sonner.
      if (callkitActif() && (!estActif(a) || (plusPourMoi && !(s && s.appel.id === a.id)))) callkitFin(a.id);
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

  // Appel reçu app fermée : action choisie dans la notification plein écran (Accepter / Refuser / ouvrir).
  useEffect(() => {
    if (!uid || (!audioNatif() && !callkitActif())) return undefined;
    const lire = async () => {
      const { appel_id: id, action } = (audioNatif() ? await actionAppelEnAttente() : await actionCallKitEnAttente()) || {};
      if (!id || action === "ouvrir") return; // « ouvrir » : l'appel qui sonne s'affiche tout seul
      let a = null;
      try { a = (await base44.entities.Appel.filter({ id }, undefined, 1))?.[0] || null; } catch { a = null; }
      if (action === "refuser") {
        refuses.current.add(id);
        if (etat.current.entrant?.id === id) { arreterSonnerie(); setEntrant(null); }
        await refuserAppel(id);
        appEnArrierePlan();
        return;
      }
      if (action === "repondre" && a && estEntrant(a, uid)) {
        if (etat.current.entrant?.id === id) { arreterSonnerie(); setEntrant(null); }
        refuses.current.add(id); // ne plus le proposer
        entrer(a);
      } else if (action === "repondre") {
        callkitFin(id); // appel déjà fini : l'écran d'Apple se ferme
        toast({ title: "Appel terminé", description: "L'appel n'est plus disponible." });
      }
    };
    lire();
    let poignee = null;
    CapacitorApp.addListener("resume", lire).then((h) => { poignee = h; }).catch(() => {});
    // iPhone : réponse choisie dans l'écran d'appel d'Apple pendant que Chay est ouverte.
    const arreterCallKit = ecouterCallKit("action", () => { lire(); });
    if (!audioNatif()) return () => { poignee?.remove?.(); arreterCallKit(); };
    // Une fois : Android 14+ peut bloquer les appels en plein écran ; on propose d'ouvrir le réglage.
    const CLE = "chay_plein_ecran_demande";
    // 1.4.33 : puis, une fois, « Afficher par-dessus les autres applis » (plein écran même téléphone déverrouillé).
    const CLE_SUPERPOSITION = "chay_superposition_demande";
    const proposerSuperposition = () => superpositionAutorisee().then((ok) => {
      let deja = false;
      try { deja = localStorage.getItem(CLE_SUPERPOSITION) === "1"; } catch { deja = false; }
      if (ok || deja) return;
      try { localStorage.setItem(CLE_SUPERPOSITION, "1"); } catch { /* stockage indisponible */ }
      toast({
        title: "Appels en plein écran",
        description: "Pour voir les appels en grand même quand vous utilisez le téléphone, autorisez « Afficher par-dessus les autres applis ».",
        action: <ToastAction altText="Autoriser" onClick={ouvrirReglageSuperposition}>Autoriser</ToastAction>,
      });
    });
    pleinEcranAutorise().then((ok) => {
      let deja = false;
      try { deja = localStorage.getItem(CLE) === "1"; } catch { deja = false; }
      if (ok || deja) { proposerSuperposition(); return; }
      try { localStorage.setItem(CLE, "1"); } catch { /* stockage indisponible */ }
      toast({
        title: "Appels en plein écran",
        description: "Autorisez Chay à afficher les appels en plein écran, même téléphone verrouillé.",
        action: <ToastAction altText="Autoriser" onClick={ouvrirReglagePleinEcran}>Autoriser</ToastAction>,
      });
    });
    return () => { poignee?.remove?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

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
    fermerNotificationAppel(a.id);
    try {
      const r = await rejoindreAppel(a.id);
      if (!r?.token) throw new Error("Appel impossible");
      setSession({ ...r, conversationId: a.conversation_id, sortant: false });
    } catch (e) {
      callkitFin(a.id);
      toast({ title: "Appel terminé", description: e?.message || "L'appel n'est plus disponible." });
    }
  };
  const repondre = () => { const a = etat.current.entrant; if (!a) return; arreterSonnerie(); setEntrant(null); entrer(a); };
  const refuser = () => { const a = etat.current.entrant; if (!a) return; refuses.current.add(a.id); arreterSonnerie(); sonFin(); setEntrant(null); fermerNotificationAppel(a.id); callkitFin(a.id); refuserAppel(a.id); };
  const refuserAttente = () => { const a = attente; refuses.current.add(a.id); arreterAttente(); setAttente(null); callkitFin(a.id); refuserAppel(a.id, "occupe"); };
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
