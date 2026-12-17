// 1.4.22 (lot 2) — Historique des appels : entrants, sortants, manqués, refusés, audio / vidéo, durée, participants.
// Actions : rappeler, ouvrir la conversation, détails, supprimer de MON historique (les autres le gardent).
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Loader2, MessageCircle, Phone, PhoneMissed, Trash2, Users, Video, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import Avatar from "@/components/messages/Avatar";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { lancerAppel, masquerAppels } from "@/lib/appels";
import { dateAppel, historique } from "@/lib/historiqueAppels";
import { dureeAppel } from "@/lib/cartesAppel";

export default function Appels() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const { nameOf, avatarOf } = useMemberDirectory();
  const [appels, setAppels] = useState(null);
  const [groupes, setGroupes] = useState({});
  const [filtre, setFiltre] = useState("tous");
  const [detail, setDetail] = useState(null);
  const uid = user?.id;

  const charger = useCallback(async () => {
    try {
      const l = await base44.entities.Appel.list("-created", 150);
      setAppels(Array.isArray(l) ? l : []);
    } catch {
      setAppels([]);
    }
  }, []);

  useEffect(() => {
    charger();
    const unsub = base44.entities.Appel.subscribe?.(() => charger());
    return () => { if (typeof unsub === "function") unsub(); };
  }, [charger]);

  // Noms des groupes (les appels 1 à 1 prennent le nom de l'autre personne).
  useEffect(() => {
    base44.entities.Conversation.list("-updated_date", 300)
      .then((l) => setGroupes(Object.fromEntries((l || []).filter((c) => c.type === "group").map((c) => [c.id, c]))))
      .catch(() => {});
  }, []);

  const lignes = useMemo(() => (uid && appels ? historique(appels, uid, filtre) : []), [appels, uid, filtre]);
  const nom = (l) => (l.groupe ? String(groupes[l.conversationId]?.name || "Groupe") : nameOf(l.autreId));
  const photo = (l) => (l.groupe ? groupes[l.conversationId]?.image_url || "" : avatarOf(l.autreId));

  const supprimer = async (l) => {
    setDetail(null);
    setAppels((a) => (a || []).map((x) => (x.id === l.id ? { ...x, masque_pour: [...(x.masque_pour || []), uid] } : x)));
    try {
      await masquerAppels([l.id]);
      toast({ title: "Supprimé de votre historique" });
    } catch (e) {
      toast({ title: "Suppression impossible", description: e?.message || "Réessayez.", variant: "destructive" });
      charger();
    }
  };
  const rappeler = (l, type) => { setDetail(null); lancerAppel(l.conversationId, type || l.type); };
  const ouvrir = (l) => navigate(`/messages?c=${encodeURIComponent(l.conversationId)}`);

  return (
    <div className="mx-auto max-w-3xl px-4 py-4 md:px-6 md:py-8">
      <div className="mb-4 flex items-center gap-3">
        <button type="button" onClick={() => navigate("/messages")} aria-label="Retour aux messages" className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-3xl font-extrabold brand-gradient-text">Appels</h1>
      </div>
      <div className="mb-4 flex gap-2">
        {[["tous", "Tous"], ["manques", "Manqués"]].map(([v, t]) => (
          <button key={v} type="button" onClick={() => setFiltre(v)} className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${filtre === v ? "brand-gradient text-white" : "bg-card text-foreground/70 border border-border"}`}>{t}</button>
        ))}
      </div>

      {appels === null && <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
      {appels !== null && !lignes.length && (
        <div className="rounded-[1.5rem] border border-border bg-card p-8 text-center">
          <Phone className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-2 font-bold">{filtre === "manques" ? "Aucun appel manqué" : "Aucun appel pour le moment"}</p>
          <p className="text-sm text-foreground/60">Appelez quelqu'un depuis une conversation.</p>
        </div>
      )}

      <ul className="space-y-1">
        {lignes.map((l) => {
          const Sens = l.sortant ? ArrowUpRight : l.manque ? PhoneMissed : ArrowDownLeft;
          return (
            <li key={l.id} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-muted/60">
              <button type="button" onClick={() => setDetail(l)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                {l.groupe && !photo(l) ? <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full brand-gradient text-white"><Users className="h-5 w-5" /></span> : <Avatar name={nom(l)} src={photo(l)} size={48} />}
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-bold ${l.rouge ? "text-red-500" : ""}`}>{nom(l)}</span>
                  <span className="flex items-center gap-1 text-sm text-foreground/60">
                    <Sens className={`h-3.5 w-3.5 shrink-0 ${l.rouge ? "text-red-500" : l.sortant ? "text-primary" : "text-emerald-500"}`} />
                    {l.video ? <Video className="h-3.5 w-3.5 shrink-0" /> : <Phone className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate">{l.titre}{l.detail ? ` · ${l.detail}` : ""} · {dateAppel(l.date)}</span>
                  </span>
                </span>
              </button>
              <button type="button" onClick={() => rappeler(l)} aria-label={`Rappeler ${nom(l)}`} disabled={l.enCours} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10 disabled:opacity-40">
                {l.video ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
              </button>
            </li>
          );
        })}
      </ul>

      {detail && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 sm:items-center" onClick={() => setDetail(null)} role="presentation">
          <div role="dialog" aria-label="Détails de l'appel" className="w-full max-w-md rounded-t-[1.75rem] bg-card p-5 shadow-2xl sm:rounded-[1.75rem]" style={{ paddingBottom: "calc(var(--sa-bottom, 0px) + 1.25rem)" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3">
              <Avatar name={nom(detail)} src={photo(detail)} size={56} userId={detail.groupe ? undefined : detail.autreId} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-extrabold">{nom(detail)}</p>
                <p className={`text-sm ${detail.rouge ? "text-red-500" : "text-foreground/60"}`}>{detail.sortant ? "Appel sortant" : "Appel entrant"} · {detail.video ? "vidéo" : "vocal"}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-full bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-foreground/60">État</dt><dd className="font-semibold">{detail.titre}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-foreground/60">Date</dt><dd className="font-semibold">{dateAppel(detail.date)}</dd></div>
              {detail.duree > 0 && <div className="flex justify-between gap-3"><dt className="text-foreground/60">Durée</dt><dd className="font-semibold">{dureeAppel(detail.duree)}</dd></div>}
              {detail.groupe && (
                <div className="pt-1">
                  <dt className="text-foreground/60">Participants</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">{detail.participants.map((id) => <span key={id} className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{id === uid ? "Vous" : nameOf(id)}</span>)}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" disabled={detail.enCours} onClick={() => rappeler(detail, "audio")} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2BB673] py-2.5 text-sm font-bold text-white disabled:opacity-50"><Phone className="h-4 w-4" /> Appel vocal</button>
              <button type="button" disabled={detail.enCours} onClick={() => rappeler(detail, "video")} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2BB673] py-2.5 text-sm font-bold text-white disabled:opacity-50"><Video className="h-4 w-4" /> Appel vidéo</button>
              <button type="button" onClick={() => ouvrir(detail)} className="inline-flex items-center justify-center gap-2 rounded-full border border-border py-2.5 text-sm font-bold"><MessageCircle className="h-4 w-4" /> Conversation</button>
              <button type="button" disabled={detail.enCours} onClick={() => supprimer(detail)} className="inline-flex items-center justify-center gap-2 rounded-full border border-red-500/40 py-2.5 text-sm font-bold text-red-600 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Supprimer</button>
            </div>
            <p className="mt-3 text-center text-xs text-foreground/50">« Supprimer » l'enlève seulement de votre historique.</p>
          </div>
        </div>
      )}
    </div>
  );
}
