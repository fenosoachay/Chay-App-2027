import React, { useState } from "react";
import { MessageCircle, PenSquare, Phone, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { isOnline } from "@/hooks/usePresence";
import { usePreferences } from "@/lib/PreferencesContext";
import PullToRefresh from "@/components/PullToRefresh";
import ConversationItem from "@/components/messages/ConversationItem";
import ActiveMembersRow from "@/components/messages/ActiveMembersRow";
import {
  countUnreadMessages,
  isRenderableMessage,
} from "@/lib/messageNotifications";
import { apercuPiece } from "@/lib/piecesJointes";
import { prenomDe } from "@/hooks/useMemberDirectory";
import { vuParDernier } from "@/lib/vuParDernier";
import { estSoi } from "@/lib/conversations";
import { plier } from "@/lib/rechercheGlobale"; // 1.4.21 : recherche sans accents (ç, é, œ…)

const FILTER_KEY = "chay_msg_filter";

export default function ConversationList({
  user,
  conversations,
  messagesByConv,
  profiles,
  loading,
  onOpen,
  onNew,
  onRefresh,
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(
    () => localStorage.getItem(FILTER_KEY) || "all"
  );
  const { prefs } = usePreferences();
  const showPresence = prefs.presence_visible !== false;
  const profileOf = (uid) => profiles.find((p) => p.created_by_id === uid);

  const items = conversations.map((c) => {
    const isGroup = c.type === "group";
    const msgs = messagesByConv[c.id] || [];
    const last = [...msgs].reverse().find(isRenderableMessage);
    const otherId = !isGroup ? c.participant_ids?.find((id) => id !== user?.id) : null;
    // 1.4.10 : conversation avec soi-même : « Moi (vous) », ma photo, jamais « en ligne ».
    const soi = estSoi(c, user?.id);
    const otherProfile = profileOf(soi ? user?.id : otherId);
    const title = isGroup ? c.name || "Groupe" : soi ? "Moi (vous)" : otherProfile?.display_name || "Membre";
    const avatar = isGroup ? c.photo_url : otherProfile?.avatar_url;
    const online = showPresence && !isGroup && !soi && isOnline(otherProfile?.last_seen_at);
    const unread = countUnreadMessages(msgs, user?.id);
    const preview =
      (last
        ? (last.sender_id === user?.id
            ? "Vous : "
            : last.courriel?.sens === "entrant"
            ? "" // 1.4.22 : e-mail reçu : le nom du correspondant est déjà le titre
            : isGroup
            ? `${prenomDe(profileOf(last.sender_id)?.display_name || last.sender_name || "")} : ` // 1.3.35 : prénom seul
            : "") + (last.text || (last.image_url ? "📷 Photo" : apercuPiece(last.piece_jointe)))
        : "") ||
      (isRenderableMessage({ text: c.last_message_text })
        ? c.last_message_text
        : "") ||
      "Démarrez la conversation";
    const time = last?.created_date || c.last_message_at || c.updated_date;
    const pinned = (c.pinned_by || []).includes(user?.id);
    const muted = (c.muted_by || []).includes(user?.id);
    // 1.3.43 : « Vu » comme Messenger : photo de ceux qui ont lu mon dernier message.
    const vus = vuParDernier(last, user?.id, c.participant_ids).map((id) => {
      const p = profileOf(id);
      return { id, nom: p?.display_name || "Membre", photo: p?.avatar_url || "" };
    });
    const echange = isGroup || !!last || !!c.last_message_text;
    return { c, isGroup, title, avatar, online, unread, preview, time, pinned, muted, msgs, vus, echange, otherId };
  // 1.4.9 : plus de « Démarrez la conversation » : seules les conversations où l'on a déjà échangé
  // apparaissent (les groupes restent). Pour écrire à quelqu'un de nouveau : le bouton ✏️.
  }).filter((it) => it.echange);
  // Rangée « en ligne » : seulement les personnes avec qui on a déjà échangé.
  const contacts = new Set(items.filter((it) => !it.isGroup).map((it) => it.otherId));

  const unreadConvCount = items.filter((it) => it.unread > 0).length;

  const q = query.trim().toLowerCase(); // surlignage dans la liste
  const qp = plier(query.trim());
  let filtered = qp
    ? items.filter(
        (it) =>
          plier(it.title).includes(qp) ||
          plier(it.preview).includes(qp)
      )
    : items;
  if (filter === "unread") filtered = filtered.filter((it) => it.unread > 0);
  if (filter === "group") filtered = filtered.filter((it) => it.isGroup);

  filtered.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime();
  });

  const setF = (f) => {
    setFilter(f);
    localStorage.setItem(FILTER_KEY, f);
  };

  const Pill = ({ id, label, count }) => (
    <button
      onClick={() => setF(id)}
      className={`px-4 h-9 rounded-full text-sm font-semibold whitespace-nowrap transition ${
        filter === id
          ? "brand-gradient text-white"
          : "border border-border bg-card text-foreground/70"
      } ${id === "unread" && count === 0 ? "opacity-40" : ""}`}
      role="tab"
      aria-selected={filter === id}
    >
      {label}
      {id === "unread" && count > 0 ? ` (${count})` : ""}
    </button>
  );

  return (
    <PullToRefresh mode="window" onRefresh={onRefresh}>
      <div>
        <header className="flex items-center justify-between mb-5">
          <h1 className="font-display font-extrabold text-3xl">
            <span className="brand-gradient-text">Discussions</span>
          </h1>
          <div className="flex items-center gap-2">
            {/* 1.4.22 (lot 2) : historique des appels */}
            <Link
              to="/appels"
              className="h-11 w-11 rounded-full border border-border bg-card text-primary grid place-items-center hover:scale-105 transition"
              aria-label="Historique des appels"
            >
              <Phone className="h-5 w-5" />
            </Link>
            <button
              onClick={onNew}
              className="h-11 w-11 rounded-full border border-border bg-card text-primary grid place-items-center hover:scale-105 transition"
              aria-label="Nouvelle conversation"
            >
              <PenSquare className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 mb-3">
          <Search className="h-4 w-4 text-foreground/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une conversation ou un message…"
            className="bg-transparent outline-none text-sm font-medium flex-1"
            aria-label="Rechercher une conversation ou un message"
          />
        </div>

        <div className="flex gap-2 mb-3" role="tablist" aria-label="Filtres de conversations">
          <Pill id="all" label="Tout" />
          <Pill id="unread" label="Non lus" count={unreadConvCount} />
          <Pill id="group" label="Groupe" />
        </div>

        {showPresence && (
          <ActiveMembersRow user={user} profiles={profiles.filter((p) => contacts.has(p.created_by_id))} onOpen={onOpen} />
        )}

        {loading ? (
          <div className="space-y-2">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-2.5">
                <div className="h-12 w-12 rounded-full bg-muted animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/2 bg-muted rounded animate-pulse" />
                  <div className="h-3 w-3/4 bg-muted rounded animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <MessageCircle className="h-10 w-10 mx-auto text-foreground/30 mb-3" />
            <p className="text-foreground/50">
              Aucune conversation. Touchez ✏️ pour démarrer un échange.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {filtered.map((it) => (
              <ConversationItem
                key={it.c.id}
                conv={it.c}
                messages={it.msgs}
                user={user}
                title={it.title}
                avatar={it.avatar}
                online={it.online}
                unread={it.unread}
                preview={it.preview}
                query={q}
                time={it.time}
                pinned={it.pinned}
                muted={it.muted}
                vus={it.vus}
                onOpen={onOpen}
                onRefresh={onRefresh}
              />
            ))}
          </div>
        )}
      </div>
    </PullToRefresh>
  );
}