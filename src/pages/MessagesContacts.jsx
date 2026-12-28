// 1.4.33 — Messages › Contacts : mes contacts (personnes avec qui j'ai une conversation), ceux en ligne d'abord ;
// recherche de tout membre (2 lettres au moins, comme « Nouvelle conversation » ; 1 lettre suffit aux admins).
// Sans recherche : seulement mes contacts, pour tout le monde (admins compris).
// Boutons : écrire, appeler.
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, MessageCircle, Phone, Search } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import Avatar from "@/components/messages/Avatar";
import { isOnline, lastSeenLabel, useProfiles } from "@/hooks/usePresence";
import { findOrCreateDirect } from "@/lib/conversations";
import { lancerAppel } from "@/lib/appels";

const sansAccents = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default function MessagesContacts() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const profiles = useProfiles();
  const [contacts, setContacts] = useState(null); // Set des identifiants
  const [q, setQ] = useState("");
  const [enCours, setEnCours] = useState(null);
  const estAdmin = user?.role === "admin";

  useEffect(() => {
    if (!user?.id) return;
    base44.entities.Conversation.filter({ type: "direct" }, "-updated_date", 300)
      .then((l) => setContacts(new Set((l || []).flatMap((c) => c.participant_ids || []).filter((id) => id !== user.id))))
      .catch(() => setContacts(new Set()));
  }, [user?.id]);

  const autres = useMemo(() => profiles.filter((p) => p.created_by_id && p.created_by_id !== user?.id && !p.systeme), [profiles, user?.id]);
  const termes = sansAccents(q).trim();
  const liste = useMemo(() => {
    let l;
    if (termes) {
      const ok = autres.filter((p) => sansAccents(p.display_name).includes(termes));
      l = estAdmin ? ok : termes.length < 2 ? [] : ok.slice(0, 30);
    } else {
      l = autres.filter((p) => contacts?.has(p.created_by_id));
    }
    return [...l].sort((a, b) => Number(isOnline(b.last_seen_at)) - Number(isOnline(a.last_seen_at))
      || String(a.display_name || "").localeCompare(String(b.display_name || ""), "fr"));
  }, [autres, contacts, termes, estAdmin]);
  const enLigne = liste.filter((p) => isOnline(p.last_seen_at));
  const horsLigne = liste.filter((p) => !isOnline(p.last_seen_at));

  const agir = async (p, quoi) => {
    setEnCours(`${p.created_by_id}-${quoi}`);
    try {
      const id = await findOrCreateDirect(user, p.created_by_id);
      if (quoi === "ecrire") navigate(`/messages?c=${id}`);
      else lancerAppel(id, "audio");
    } catch (e) {
      toast({ title: "Impossible pour le moment", description: e?.message || "Réessayez.", variant: "destructive" });
    } finally {
      setEnCours(null);
    }
  };

  const Ligne = (p) => (
    <li key={p.id} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-muted/60">
      <Avatar name={p.display_name} src={p.avatar_url} size={44} online={isOnline(p.last_seen_at)} userId={p.created_by_id} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">{p.display_name || "Membre"}</div>
        <div className="truncate text-xs text-foreground/55">{lastSeenLabel(p.last_seen_at)}</div>
      </div>
      <button type="button" onClick={() => agir(p, "ecrire")} aria-label={`Écrire à ${p.display_name || "ce membre"}`} className="grid h-10 w-10 place-items-center rounded-full bg-muted">
        {enCours === `${p.created_by_id}-ecrire` ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-[18px] w-[18px]" />}
      </button>
      <button type="button" onClick={() => agir(p, "appel")} aria-label={`Appeler ${p.display_name || "ce membre"}`} className="grid h-10 w-10 place-items-center rounded-full bg-muted">
        {enCours === `${p.created_by_id}-appel` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-[18px] w-[18px]" />}
      </button>
    </li>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-4 md:px-6 md:py-8">
      <h1 className="mb-4 font-display text-3xl font-extrabold brand-gradient-text">Contacts</h1>
      <label className="mb-4 flex items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2.5">
        <Search className="h-4 w-4 text-foreground/50" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un membre" aria-label="Rechercher un membre" className="min-w-0 flex-1 bg-transparent outline-none" />
      </label>
      {contacts === null && !termes ? (
        <div className="grid place-items-center py-10"><Loader2 className="h-6 w-6 animate-spin text-foreground/50" /></div>
      ) : !liste.length ? (
        <p className="py-8 text-center text-sm text-foreground/60">
          {termes && termes.length < 2 && !estAdmin ? "Tapez au moins 2 lettres du nom." : termes ? "Aucun membre trouvé." : "Pas encore de contact : cherchez un membre pour lui écrire."}
        </p>
      ) : (
        <>
          {enLigne.length > 0 && (
            <section className="mb-4">
              <h2 className="mb-1 px-2 text-xs font-bold uppercase tracking-wide text-foreground/50">En ligne</h2>
              <ul>{enLigne.map(Ligne)}</ul>
            </section>
          )}
          {horsLigne.length > 0 && (
            <section>
              <h2 className="mb-1 px-2 text-xs font-bold uppercase tracking-wide text-foreground/50">{termes ? "Résultats" : "Mes contacts"}</h2>
              <ul>{horsLigne.map(Ligne)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
