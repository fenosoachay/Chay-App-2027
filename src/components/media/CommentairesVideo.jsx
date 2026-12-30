import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Loader2, Send, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { useBackHandler } from "@/hooks/useBackHandler";
import { toast } from "@/components/ui/use-toast";
import { confirmFr } from "@/lib/confirmFr";
import { formatTimestamp } from "@/lib/formatTimestamp";
import { ListeMentions, TexteMentions, useSaisieMention } from "@/components/mentions/SaisieMention";
import ReactionsCommentaire from "@/components/mentions/ReactionsCommentaire";
import { useNomsMembres } from "@/hooks/useNomsMembres";

// 1.4.32 : commentaires des vidéos de la section Vidéo (playlist « Avec commentaires »), en format short (bulle sous
// « J'aime ») comme en format film (petite icône en bas du lecteur). Même entité que les commentaires de la Galerie :
// Comment, avec post_id = « video:<track_id> » (jamais confondu avec un vrai post).
export const cleCommentairesVideo = (trackId) => (trackId ? `video:${trackId}` : null);

/** Nombre de commentaires d'une vidéo (null tant qu'il n'est pas connu). */
export function useNombreCommentaires(cle, actif = true) {
  const [n, setN] = useState(null);
  useEffect(() => {
    if (!cle || !actif) { setN(null); return undefined; }
    let vivant = true;
    base44.entities.Comment.filter({ post_id: cle }, "-created_date", 100)
      .then((l) => { if (vivant) setN(Array.isArray(l) ? l.length : 0); })
      .catch(() => { if (vivant) setN(null); });
    return () => { vivant = false; };
  }, [cle, actif]);
  return [n, setN];
}

/** Volet du bas : liste des commentaires et « Écrire un commentaire… ». onCompte(n) : nouveau nombre. */
export default function CommentairesVideo({ cle, ouvert, onFermer, onCompte }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { nameOf } = useMemberDirectory();
  const [liste, setListe] = useState([]);
  const [charge, setCharge] = useState(false);
  const [brouillon, setBrouillon] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [occupe, setOccupe] = useState(null);
  // 1.4.35 : mentions « @ » (tout membre) et réactions aux commentaires.
  const champRef = useRef(null);
  const membres = useNomsMembres(ouvert);
  const noms = membres.map((m) => m.nom);
  const mention = useSaisieMention(brouillon, setBrouillon, champRef, membres.filter((m) => m.id !== user?.id));

  useBackHandler(ouvert, onFermer);

  useEffect(() => {
    if (!ouvert || !cle) return undefined;
    let vivant = true;
    setCharge(true);
    base44.entities.Comment.filter({ post_id: cle }, "-created_date", 100)
      .then((l) => { if (vivant) setListe(Array.isArray(l) ? l : []); })
      .catch(() => { if (vivant) setListe([]); })
      .finally(() => { if (vivant) setCharge(false); });
    return () => { vivant = false; };
  }, [ouvert, cle]);

  const nomAuteur = user?.full_name || [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Membre";

  const envoyer = async (e) => {
    e?.preventDefault();
    const texte = brouillon.trim().slice(0, 1000);
    if (!texte || !cle || envoi) return;
    setEnvoi(true);
    try {
      const cree = await base44.entities.Comment.create({ post_id: cle, text: texte, author_name: nomAuteur });
      const nouvelle = [cree || { id: `tmp-${Date.now()}`, post_id: cle, text: texte, author_name: nomAuteur, created_by_id: user?.id, created_date: new Date().toISOString() }, ...liste];
      setListe(nouvelle);
      onCompte?.(nouvelle.length);
      setBrouillon("");
    } catch (error) {
      toast({ title: "Commentaire non envoyé", description: error?.message || "Réessayez.", variant: "destructive" });
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = async (c) => {
    if (occupe || !(await confirmFr({ title: "Supprimer le commentaire ?", message: "Cette action est irréversible.", confirmLabel: "Supprimer" }))) return;
    setOccupe(c.id);
    try {
      await base44.entities.Comment.delete(c.id);
      const reste = liste.filter((x) => x.id !== c.id);
      setListe(reste);
      onCompte?.(reste.length);
    } catch (error) {
      toast({ title: "Erreur", description: error?.message, variant: "destructive" });
    } finally {
      setOccupe(null);
    }
  };

  if (!ouvert || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col justify-end bg-black/40" onClick={onFermer}>
      <div
        role="dialog"
        aria-label="Commentaires de la vidéo"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        className="flex max-h-[62vh] flex-col rounded-t-2xl border-t border-white/15 bg-black/95 pb-[var(--sa-bottom)] text-white backdrop-blur-xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <span className="text-sm font-bold">
            Commentaires{liste.length > 0 && <span className="ml-1.5 font-medium text-white/50">({liste.length})</span>}
          </span>
          <button type="button" onClick={onFermer} aria-label="Fermer les commentaires" className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-[72px] flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {charge ? (
            <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-white/70" /></div>
          ) : liste.length ? (
            liste.map((c) => (
              <div key={c.id} className="text-sm leading-relaxed text-white/90">
                {c.created_by_id ? (
                  <button type="button" onClick={() => { onFermer?.(); setTimeout(() => navigate(`/profile/${c.created_by_id}`), 0); }} className="mr-2 font-bold text-white hover:underline">
                    {nameOf(c.created_by_id, c.author_name)}
                  </button>
                ) : (
                  <span className="mr-2 font-bold text-white">{c.author_name || "Membre"}</span>
                )}
                <span className="whitespace-pre-wrap break-words"><TexteMentions texte={c.text} noms={noms} clair /></span>
                <ReactionsCommentaire commentaire={c} sombre />
                <div className="mt-0.5 flex gap-3 text-[0.75rem] text-white/40">
                  {formatTimestamp(c.created_date, { time: false }) && <span>{formatTimestamp(c.created_date, { time: false })}</span>}
                  {(c.created_by_id === user?.id || user?.role === "admin") && (
                    <button type="button" disabled={occupe === c.id} onClick={() => supprimer(c)} className="text-white/50 hover:text-red-300 disabled:opacity-50">Supprimer</button>
                  )}
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-white/50">Aucun commentaire pour le moment. Soyez le premier !</p>
          )}
        </div>
        <form onSubmit={envoyer} className="relative flex items-center gap-2 border-t border-white/10 px-4 py-3">
          <ListeMentions mention={mention} className="left-4" />
          <input
            ref={champRef}
            value={brouillon}
            onChange={(e) => { setBrouillon(e.target.value); mention.maj(); }}
            onSelect={mention.maj}
            onKeyDown={mention.onKeyDown}
            placeholder="Écrire un commentaire…"
            aria-label="Écrire un commentaire"
            maxLength={1000}
            className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:bg-white/15"
          />
          <button type="submit" disabled={envoi || !brouillon.trim()} aria-label="Envoyer le commentaire" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-white transition disabled:opacity-40">
            {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
