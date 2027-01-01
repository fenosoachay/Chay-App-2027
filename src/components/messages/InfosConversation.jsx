import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ban, ChevronLeft, ExternalLink, Flag, Image as ImageIcon, Link2, LogOut, Search, Trash2, UserRound, Users, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import GroupeMembres, { EnteteGroupe } from "@/components/messages/GroupeMembres";
import { useBackHandler } from "@/hooks/useBackHandler";
import { confirmFr } from "@/lib/confirmFr";
import { openExternal } from "@/lib/openExternal";
import { COULEURS, cleCouleur } from "@/lib/couleursConversation";

// Bouton « i » d'une conversation (façon Messenger) : profil de la personne, recherche dans la conversation,
// photos échangées, liens échangés. Plein écran, au-dessus de la conversation ; retour = conversation.
// Groupe (1.3.27) : `groupe` = { conversation, user, profiles, peutGerer, onUpdated } : nom et photo du groupe,
// onglet « Membres » (liste pour tous ; ajout et retrait par l'admin du groupe).
const LIEN = /((?:https?:\/\/|www\.)[^\s<>"]+)/gi;
const simplifier = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const dateCourte = (d) => {
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? "" : x.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
};

/**
 * 1.4.22 (lot 3) : quitter le groupe / supprimer pour moi / supprimer pour tous (admin), chacun confirmé.
 * Les actions passent par le serveur (groupes.pb.js), qui note l'événement dans la conversation.
 */
/**
 * 1.4.22 (lot 5) : conversation directe — bloquer / débloquer et signaler la personne (blocages.pb.js).
 * Bloquée : plus de message, d'appel ni de notification entre vous (vérifié par le serveur).
 */
function BlocageSignalement({ autreId }) {
  const [bloque, setBloque] = useState(null);
  const [signaler, setSignaler] = useState(false);
  const [motif, setMotif] = useState("");
  const [info, setInfo] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    let actif = true;
    base44.functions.invoke("mesBlocages", {})
      .then((r) => { if (actif) setBloque((r?.data?.ids || r?.ids || []).includes(autreId)); })
      .catch(() => { if (actif) setBloque(false); });
    return () => { actif = false; };
  }, [autreId]);
  const basculer = async () => {
    const oui = !bloque;
    const ok = await confirmFr(oui
      ? "Bloquer cette personne ? Vous ne pourrez plus vous écrire ni vous appeler, et vous ne recevrez plus ses notifications. Elle n'est pas prévenue."
      : "Débloquer cette personne ? Vous pourrez de nouveau vous écrire et vous appeler.");
    if (!ok) return;
    setEnCours(true); setErreur(""); setInfo("");
    try {
      await base44.functions.invoke("bloquerMembre", { user_id: autreId, bloquer: oui });
      setBloque(oui);
      setInfo(oui ? "Personne bloquée." : "Personne débloquée.");
    } catch (e) {
      setErreur(e?.message || "Action impossible. Réessayez.");
    } finally {
      setEnCours(false);
    }
  };
  const envoyer = async () => {
    if (!motif.trim()) { setErreur("Expliquez en quelques mots ce qui ne va pas."); return; }
    setEnCours(true); setErreur(""); setInfo("");
    try {
      await base44.functions.invoke("signalerMembre", { user_id: autreId, motif: motif.trim() });
      setSignaler(false); setMotif("");
      setInfo("Signalement envoyé aux responsables. Merci.");
    } catch (e) {
      setErreur(e?.message || "Signalement non envoyé. Réessayez.");
    } finally {
      setEnCours(false);
    }
  };
  if (!autreId) return null;
  const bouton = "flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-bold hover:bg-muted disabled:opacity-50";
  return (
    <>
      <button type="button" disabled={enCours || bloque === null} className={`${bouton} text-red-600`} onClick={basculer}>
        <Ban className="h-5 w-5" /> {bloque ? "Débloquer" : "Bloquer"}
      </button>
      <button type="button" disabled={enCours} className={`${bouton} text-red-600`} onClick={() => { setSignaler((v) => !v); setErreur(""); }}>
        <Flag className="h-5 w-5" /> Signaler
      </button>
      {signaler && (
        <div className="px-3 pb-2">
          <textarea value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={1000} rows={3}
            placeholder="Que s'est-il passé ? (message déplacé, harcèlement…)"
            className="w-full rounded-xl border border-border bg-background p-2 text-sm" />
          <button type="button" disabled={enCours} onClick={envoyer} className="mt-2 rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            Envoyer le signalement
          </button>
        </div>
      )}
      {info && <p role="status" className="px-3 pt-1 text-sm text-emerald-700">{info}</p>}
      {erreur && <p role="alert" className="px-3 pt-1 text-sm text-red-600">{erreur}</p>}
    </>
  );
}

function ActionsConversation({ actions, groupe, autreId, onFermer }) {
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  if (!actions) return null;
  const { conversation, user, onQuitte } = actions;
  const supprime = Boolean(conversation.supprime);
  const membre = (conversation.participant_ids || []).includes(user.id);
  const lancer = async (question, route) => {
    if (!(await confirmFr(question))) return;
    setEnCours(true);
    setErreur("");
    try {
      await base44.functions.invoke(route, { conversation_id: conversation.id });
      onFermer();
      onQuitte?.();
    } catch (e) {
      setErreur(e?.message || "Action impossible. Réessayez.");
    } finally {
      setEnCours(false);
    }
  };
  const bouton = "flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-bold hover:bg-muted disabled:opacity-50";
  return (
    <div className="border-t border-border px-4 py-4">
      {groupe && membre && !supprime && (
        <button type="button" disabled={enCours} className={bouton} onClick={() => lancer("Quitter ce groupe ? Les autres membres le verront dans la conversation.", "groupeQuitter")}>
          <LogOut className="h-5 w-5 text-foreground/60" /> Quitter le groupe
        </button>
      )}
      <button type="button" disabled={enCours} className={bouton} onClick={() => lancer(groupe ? "Supprimer ce groupe de VOTRE liste ? Les autres membres le gardent. Il réapparaîtra si un nouveau message arrive." : "Supprimer cette conversation de VOTRE liste ? L'autre personne la garde. Elle réapparaîtra si un nouveau message arrive.", "groupeMasquer")}>
        <Trash2 className="h-5 w-5 text-foreground/60" /> Supprimer pour moi
      </button>
      {groupe && groupe.peutGerer && !supprime && (
        <button type="button" disabled={enCours} className={`${bouton} text-red-600`} onClick={() => lancer("Supprimer ce groupe POUR TOUS les membres ? Plus personne ne pourra y écrire ni y appeler. Cette action est définitive.", "groupeSupprimer")}>
          <Trash2 className="h-5 w-5" /> Supprimer le groupe pour tous
        </button>
      )}
      {!groupe && <BlocageSignalement autreId={autreId} />}
      {erreur && <p role="alert" className="px-3 pt-1 text-sm text-red-600">{erreur}</p>}
    </div>
  );
}

/** 1.4.25 (lot D) : couleur des bulles de la conversation, la même pour tous les membres. */
function ChoixCouleur({ conversationId, actuelle }) {
  const [choisie, setChoisie] = useState(cleCouleur(actuelle));
  const [erreur, setErreur] = useState("");
  useEffect(() => { setChoisie(cleCouleur(actuelle)); }, [actuelle]);
  const choisir = async (cle) => {
    if (cle === choisie) return;
    const avant = choisie;
    setChoisie(cle);
    setErreur("");
    try {
      await base44.functions.invoke("couleurConversation", { conversation_id: conversationId, couleur: cle });
    } catch (e) {
      setChoisie(avant);
      setErreur(e?.message || "Couleur non changée.");
    }
  };
  return (
    <div className="px-4 pb-3">
      <div className="text-xs font-semibold text-foreground/55">Couleur de la conversation</div>
      <div className="mt-2 flex flex-wrap gap-2.5" role="radiogroup" aria-label="Couleur de la conversation">
        {COULEURS.map((c) => (
          <button
            key={c.cle}
            type="button"
            role="radio"
            aria-checked={choisie === c.cle}
            aria-label={c.nom}
            onClick={() => choisir(c.cle)}
            className={`h-9 w-9 rounded-full ${c.fond ? "" : "brand-gradient"} ${choisie === c.cle ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""}`}
            style={c.fond ? { backgroundImage: c.fond } : undefined}
          />
        ))}
      </div>
      <p className="mt-1.5 text-[0.72rem] text-foreground/45">Visible par tous les membres de la conversation.</p>
      {erreur && <p className="mt-1 text-xs text-red-600">{erreur}</p>}
    </div>
  );
}

export default function InfosConversation({ titre, avatar, autreId, messages, nomDe, onFermer, onAllerAuMessage, onVoirPhoto, groupe = null, actions = null, couleur = null }) {
  const navigate = useNavigate();
  const [onglet, setOnglet] = useState(groupe ? "membres" : "photos");
  const [recherche, setRecherche] = useState("");
  useBackHandler(true, onFermer);

  const photos = useMemo(() => messages.filter((m) => m.image_url), [messages]);
  const liens = useMemo(() => messages.flatMap((m) =>
    (String(m.text || "").match(LIEN) || []).map((l, i) => {
      const propre = l.replace(/[.,;:!?)»\]]+$/, "");
      return { cle: `${m.id}-${i}`, url: /^https?:\/\//i.test(propre) ? propre : `https://${propre}`, texte: propre, m };
    })).reverse(), [messages]);
  const resultats = useMemo(() => {
    const mots = simplifier(recherche).trim().split(/\s+/).filter(Boolean);
    if (!mots.length) return [];
    return messages.filter((m) => m.text && mots.every((w) => simplifier(m.text).includes(w))).reverse();
  }, [messages, recherche]);

  const ouvrirLien = async (url) => {
    if (await confirmFr({ title: "Ouvrir ce lien ?", message: url, confirmLabel: "Ouvrir" })) {
      openExternal(url).catch(() => {});
    }
  };

  const Onglet = ({ id, label, Icone, n }) => (
    <button
      type="button"
      onClick={() => setOnglet(id)}
      className={`flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-2 text-sm font-bold transition ${onglet === id ? "bg-primary text-primary-foreground" : "text-foreground/70"}`}
    >
      <Icone className="h-4 w-4" /> {label}{n ? ` (${n})` : ""}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-background" style={{ paddingTop: "var(--sa-top)", paddingBottom: "var(--sa-bottom)" }}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <button type="button" onClick={onFermer} aria-label="Retour" className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="font-display text-lg font-bold">Infos</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {groupe ? (
          <EnteteGroupe conversation={groupe.conversation} peutGerer={groupe.peutGerer} onUpdated={groupe.onUpdated} />
        ) : (
        /* Personne */
        <div className="flex flex-col items-center gap-2 px-4 pb-4 pt-6 text-center">
          {avatar ? (
            <img src={avatar} alt="" className="h-24 w-24 rounded-full object-cover ring-2 ring-border" />
          ) : (
            <div className="grid h-24 w-24 place-items-center rounded-full brand-gradient text-3xl font-bold text-white">
              {String(titre || "?").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="max-w-full truncate font-display text-xl font-extrabold">{titre}</div>
          {autreId && (
            <button
              type="button"
              onClick={() => { onFermer(); navigate(`/profile/${autreId}`); }}
              className="mt-1 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold hover:bg-muted"
            >
              <UserRound className="h-4 w-4" /> Voir le profil
            </button>
          )}
        </div>
        )}

        {couleur && <ChoixCouleur conversationId={couleur.conversationId} actuelle={couleur.actuelle} />}

        {/* Recherche dans la conversation */}
        <div className="px-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher dans la conversation"
              aria-label="Rechercher dans la conversation"
              className="w-full rounded-full border border-border bg-card py-2.5 pl-9 pr-9 text-sm outline-none focus:border-primary [&::-webkit-search-cancel-button]:hidden"
            />
            {recherche && (
              <button type="button" onClick={() => setRecherche("")} aria-label="Effacer" className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-foreground/50 hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {recherche.trim() ? (
          <div className="px-4 py-3">
            <p className="mb-2 text-xs font-semibold text-foreground/50">
              {resultats.length ? `${resultats.length} message${resultats.length > 1 ? "s" : ""}` : "Aucun message trouvé."}
            </p>
            <div className="divide-y divide-border overflow-hidden rounded-[12px] border border-border">
              {resultats.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => { onFermer(); onAllerAuMessage(m.id); }}
                  className="block w-full bg-card px-3 py-2.5 text-left hover:bg-muted"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-foreground/50">
                    <span className="truncate font-semibold">{nomDe(m)}</span>
                    <span className="shrink-0">{dateCourte(m.created_date)}</span>
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-sm">{m.text}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="px-4 py-4">
            <div className="mb-3 flex gap-1 rounded-full border border-border bg-card p-1">
              {groupe && <Onglet id="membres" label="Membres" Icone={Users} n={(groupe.conversation?.participant_ids || []).length} />}
              <Onglet id="photos" label="Photos" Icone={ImageIcon} n={photos.length} />
              <Onglet id="liens" label="Liens" Icone={Link2} n={liens.length} />
            </div>

            {onglet === "membres" && groupe && (
              <GroupeMembres
                conversation={groupe.conversation}
                user={groupe.user}
                profiles={groupe.profiles}
                peutGerer={groupe.peutGerer}
                onUpdated={groupe.onUpdated}
              />
            )}

            {onglet === "photos" && (
              photos.length ? (
                <div className="grid grid-cols-3 gap-1">
                  {photos.slice().reverse().map((m) => (
                    <button key={m.id} type="button" onClick={() => onVoirPhoto(m)} aria-label="Voir la photo" className="aspect-square overflow-hidden rounded-[6px] bg-muted">
                      <img src={m.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : <p className="py-8 text-center text-sm text-foreground/50">Aucune photo échangée.</p>
            )}

            {onglet === "liens" && (
              liens.length ? (
                <div className="divide-y divide-border overflow-hidden rounded-[12px] border border-border">
                  {liens.map((l) => (
                    <button key={l.cle} type="button" onClick={() => ouvrirLien(l.url)} className="flex w-full items-center gap-3 bg-card px-3 py-2.5 text-left hover:bg-muted">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-primary/10 text-primary"><Link2 className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-primary">{l.texte}</span>
                        <span className="block truncate text-xs text-foreground/50">{nomDe(l.m)} · {dateCourte(l.m.created_date)}</span>
                      </span>
                      <ExternalLink className="h-4 w-4 shrink-0 text-foreground/40" />
                    </button>
                  ))}
                </div>
              ) : <p className="py-8 text-center text-sm text-foreground/50">Aucun lien échangé.</p>
            )}
          </div>
        )}
        <ActionsConversation actions={actions} groupe={groupe} autreId={autreId} onFermer={onFermer} />
      </div>
    </div>
  );
}
