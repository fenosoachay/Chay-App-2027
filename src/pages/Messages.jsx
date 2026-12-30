import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { IS_POCKETBASE } from "@/api/backendConfig";
import { useProfiles } from "@/hooks/usePresence";
import ChargementChay from "@/components/ChargementChay";
import { setActiveChat } from "@/lib/activeChat";
import { hasNavigationOrigin } from "@/lib/backNavigation";
import { MessageCircle, Share2, X } from "lucide-react";
import { abonnerPartage, annulerPartage, partageEnCours, resumePartage } from "@/lib/partageEntrant";
import { reprendreConversation } from "@/lib/conversationReprise";
import ConversationList from "@/components/messages/ConversationList";
import ConversationView from "@/components/messages/ConversationView";
import NewChatSheet from "@/components/messages/NewChatSheet";
import {
  fusionMessages,
  groupMessagesByConversation,
  isRenderableMessage,
} from "@/lib/messageNotifications";

export default function Messages() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // 1.4.20 : contenu partagé depuis une autre app, en attente du choix de la conversation.
  const [partage, setPartage] = useState(partageEnCours);
  useEffect(() => abonnerPartage(setPartage), []);
  const activeId = searchParams.get("c");
  const [conversations, setConversations] = useState([]);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [loading, setLoading] = useState(true);
  // Reprise d'une conversation ?c= absente de la liste : { id, etat: chargement | ok | introuvable | erreur, conversation }.
  const [reprise, setReprise] = useState({ id: null, etat: null, conversation: null });
  const [essaiReprise, setEssaiReprise] = useState(0);
  const [newOpen, setNewOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(
    () => localStorage.getItem("chay_chat_banner") === "1"
  );

  // 1.4.35 : signal de présence envoyé une seule fois, par Layout (même réglage).
  const profiles = useProfiles();
  // Mode PocketBase : les règles laissent un admin lire toutes les conversations ; la messagerie
  // n'affiche que celles où l'on participe (boîte de réception d'un membre comme d'un admin).
  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;
  const isMine = (item) =>
    !IS_POCKETBASE || (Array.isArray(item?.participant_ids) && item.participant_ids.includes(userIdRef.current));

  // 1.4.21 : messages de la conversation ouverte, chargés pour elle seule. Avant, seuls les 500 derniers messages de
  // toute l'app étaient chargés : une conversation plus ancienne s'ouvrait vide (« Aucun message pour le moment »),
  // surtout chez les admins, qui reçoivent les messages de toute l'église.
  const [historique, setHistorique] = useState({});
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const chargerConversation = async (id) => {
    if (!id) return;
    try {
      const l = await base44.entities.Message.filter({ conversation_id: id }, "-created_date", 300);
      if (Array.isArray(l)) setHistorique((h) => ({ ...h, [id]: l.filter(isMine) }));
    } catch (error) {
      console.warn("[Messages] Messages de la conversation indisponibles.", error);
    }
  };
  useEffect(() => { chargerConversation(activeId); }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps
  // 1.4.22 (lot 3) : conversation « supprimée pour moi » cachée, jusqu'à un message plus récent.
  const conversationsVisibles = useMemo(() => conversations.filter((c) => {
    const at = c.masques && user?.id ? c.masques[user.id] : null;
    if (!at) return true;
    const l = messagesByConv[c.id] || [];
    const dernier = l.length ? l[l.length - 1].created_date : c.last_message_at;
    return Boolean(dernier) && new Date(dernier).getTime() > new Date(at).getTime();
  }), [conversations, messagesByConv, user?.id]);
  const messagesActifs = useMemo(
    () => fusionMessages(messagesByConv[activeId], historique[activeId]),
    [messagesByConv, historique, activeId],
  );

  const loadAll = async () => {
    const [convos, msgs] = await Promise.all([
      base44.entities.Conversation.list("-updated_date", 100).catch((error) => {
        console.warn("[Messages] Liste des conversations indisponible.", error);
        return null;
      }),
      base44.entities.Message.list("-created_date", 500).catch((error) => {
        console.error("[Messages] Impossible de charger les messages récents.", error);
        return null;
      }),
    ]);
    // Échec (réseau, 429, 5xx) : on garde les dernières données au lieu de vider la liste.
    if (Array.isArray(convos)) setConversations(convos.filter(isMine));
    if (Array.isArray(msgs)) setMessagesByConv(groupMessagesByConversation(msgs.filter(isMine)));
    setLoading(false);
    chargerConversation(activeIdRef.current);
  };

  // 1.3.35 : le temps réel apporte déjà les nouveaux messages ; le rechargement complet n'est qu'un filet de
  // sécurité : toutes les 30 s (au lieu de 5 s), seulement écran visible, et aussitôt au retour dans l'appli.
  useEffect(() => {
    loadAll();
    const visible = () => typeof document === "undefined" || document.visibilityState !== "hidden";
    const t = setInterval(() => { if (visible()) loadAll(); }, 30000);
    const retour = () => { if (visible()) loadAll(); };
    document.addEventListener("visibilitychange", retour);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", retour); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Realtime updates
  useEffect(() => {
    const unsubC = base44.entities.Conversation.subscribe((event) => {
      if (event.type !== "delete" && !isMine(event.data)) return;
      setConversations((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        if (event.type === "delete") map.delete(event.data.id);
        else map.set(event.data.id, event.data);
        return Array.from(map.values()).sort(
          (a, b) =>
            new Date(b.last_message_at || b.updated_date || 0).getTime() -
            new Date(a.last_message_at || a.updated_date || 0).getTime()
        );
      });
    });
    const unsubM = base44.entities.Message.subscribe((event) => {
      const m = event.data;
      if (!m?.conversation_id) return;
      if (event.type !== "delete" && !isMine(m)) return;
      if (event.type === "delete" || !isRenderableMessage(m)) {
        setHistorique((h) => (h[m.conversation_id] ? { ...h, [m.conversation_id]: h[m.conversation_id].filter((x) => x.id !== m.id) } : h));
      } else {
        setHistorique((h) => (h[m.conversation_id] ? { ...h, [m.conversation_id]: h[m.conversation_id].map((x) => (x.id === m.id ? m : x)) } : h));
      }
      if (event.type !== "delete" && !isRenderableMessage(m)) {
        setMessagesByConv((prev) => {
          const existing = prev[m.conversation_id] || [];
          return {
            ...prev,
            [m.conversation_id]: existing.filter((message) => message.id !== m.id),
          };
        });
        return;
      }
      setMessagesByConv((prev) => {
        const list = prev[m.conversation_id] ? [...prev[m.conversation_id]] : [];
        const idx = list.findIndex((x) => x.id === m.id);
        if (event.type === "delete") {
          if (idx >= 0) list.splice(idx, 1);
        } else if (idx >= 0) {
          list[idx] = m;
        } else {
          list.push(m);
          list.sort(
            (a, b) => new Date(a.created_date).getTime() - new Date(b.created_date).getTime()
          );
        }
        return { ...prev, [m.conversation_id]: list };
      });
    });
    return () => {
      unsubC();
      unsubM();
    };
  }, []);

  const activeConv =
    conversations.find((c) => c.id === activeId) ||
    (reprise.id === activeId ? reprise.conversation : null) ||
    null;

  const convVisible = Boolean(activeConv);
  // ?c= absent de la liste (notification, liste en retard ou en erreur) : lecture directe avec nouveaux essais.
  useEffect(() => {
    if (!activeId || loading || convVisible) return undefined;
    let annule = false;
    setReprise({ id: activeId, etat: "chargement", conversation: null });
    reprendreConversation({
      id: activeId,
      lire: (id) => base44.entities.Conversation.get(id),
      estAMoi: isMine,
      annule: () => annule,
    }).then((r) => {
      if (annule || r.etat === "annule") return;
      setReprise({ id: activeId, etat: r.etat, conversation: r.etat === "ok" ? r.conversation : null });
    });
    return () => {
      annule = true;
    };
  }, [activeId, loading, convVisible, essaiReprise]);

  const etatReprise = !activeId || activeConv ? null : loading || reprise.id !== activeId ? "chargement" : reprise.etat;
  // 1.4.35 : échec réseau : nouvel essai tout seul toutes les 5 s (plus besoin de toucher « Réessayer »).
  useEffect(() => {
    if (etatReprise !== "erreur") return undefined;
    const t = setTimeout(() => setEssaiReprise((n) => n + 1), 5000);
    return () => clearTimeout(t);
  }, [etatReprise]);

  useEffect(() => {
    if (activeConv && user) {
      const isGroup = activeConv.type === "group";
      const otherId = !isGroup
        ? activeConv.participant_ids?.find((id) => id !== user.id)
        : null;
      const otherProfile = profiles.find((p) => p.created_by_id === otherId);
      setActiveChat({
        id: activeConv.id,
        title: isGroup ? activeConv.name || "Groupe" : otherProfile?.display_name || "Membre",
        avatar: isGroup ? activeConv.photo_url : otherProfile?.avatar_url,
        isGroup,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [activeConv?.id, user?.id, profiles]);

  const openConversation = (id) =>
    setSearchParams({ c: id }, { state: { chayConversation: true } });
  const goBack = () => {
    if (hasNavigationOrigin(window.history.state, "chayConversation")) navigate(-1);
    else setSearchParams({}, { replace: true });
  };

  return (
    <div className="mx-auto max-w-3xl px-4 md:px-6 py-4 md:py-8">
      {!activeId && partage && (
        <div className="chay-bandeau-attente mb-4 flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-4" role="status">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full brand-gradient text-white"><Share2 className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-foreground">Envoyer {resumePartage(partage) || "le partage"}</p>
            <p className="text-xs text-foreground/70">Touchez la conversation où l'envoyer, ou créez-en une.</p>
          </div>
          <button type="button" onClick={annulerPartage} aria-label="Annuler le partage" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-foreground/10 text-foreground/80 transition active:scale-90">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!activeId && !bannerDismissed && !partage && (
        <div className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 p-4 flex items-start gap-3">
          <MessageCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <p className="text-sm text-foreground/80 flex-1">
            Le chat public a été remplacé par les Messages. Retrouvez vos
            conversations privées et vos groupes ici.
          </p>
          <button
            onClick={() => {
              localStorage.setItem("chay_chat_banner", "1");
              setBannerDismissed(true);
            }}
            className="shrink-0 rounded-full brand-gradient text-white px-4 py-1.5 text-xs font-bold"
          >
            J'ai compris
          </button>
        </div>
      )}
      {etatReprise === "chargement" ? (
        <ChargementChay className="py-20" />
      ) : etatReprise === "erreur" ? (
        // 1.4.35 : connexion lente ou coupée : on reste ici, logo qui clignote, nouvel essai automatique.
        <div className="py-16 text-center text-foreground/70 space-y-2">
          <ChargementChay className="py-4" hors />
          <button
            type="button"
            onClick={() => setEssaiReprise((n) => n + 1)}
            className="rounded-full brand-gradient text-white px-5 py-2 text-sm font-bold"
          >
            Réessayer
          </button>
        </div>
      ) : etatReprise === "introuvable" ? (
        <div className="py-20 text-center text-foreground/50">
          Conversation introuvable.
        </div>
      ) : activeId ? (
        <ConversationView
          key={activeId}
          conversation={activeConv}
          messages={messagesActifs}
          user={user}
          profiles={profiles}
          onBack={goBack}
          onRefresh={loadAll}
        />
      ) : (
        <ConversationList
          user={user}
          conversations={conversationsVisibles}
          messagesByConv={messagesByConv}
          profiles={profiles}
          loading={loading}
          onOpen={openConversation}
          onNew={() => setNewOpen(true)}
          onRefresh={loadAll}
        />
      )}

      <NewChatSheet
        open={newOpen}
        onOpenChange={setNewOpen}
        user={user}
        profiles={profiles}
        conversations={conversations}
        onCreated={openConversation}
      />
    </div>
  );
}