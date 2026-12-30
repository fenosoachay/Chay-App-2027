import React, { useState, useEffect, useRef } from "react";
import { ListeMentions, TexteMentions, useSaisieMention } from "@/components/mentions/SaisieMention";
import ReactionsCommentaire from "@/components/mentions/ReactionsCommentaire";
import { useNomsMembres } from "@/hooks/useNomsMembres";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { X, Send, Loader2, Pencil, Trash2, Check, MessageCircle, RectangleHorizontal, RectangleVertical, Eye } from "lucide-react";
import { compterVue, useCompteur } from "@/hooks/useCompteurVues";
import { formatVues } from "@/lib/vues";
import { useJaimes } from "@/hooks/useJaimes";
import { REACTIONS } from "@/lib/reactions";
import { useBackHandler } from "@/hooks/useBackHandler";
import useKeyboardShortcuts from "@/hooks/useKeyboardShortcuts";
import { parseWixMediaUrl, buildTransformUrl } from "@/components/ui/image-helpers";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { uploadToBase44 } from "@/lib/upload";
import { useToast } from "@/components/ui/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatTimestamp } from "@/lib/formatTimestamp";
import { GALLERY_SECTIONS } from "@/lib/mediaConstants";
import { confirmFr } from "@/lib/confirmFr";
import { ZoomImage } from "@/components/VisionneusePhoto";

// Les commentaires de photo réutilisent l'entité Comment (déjà utilisée par
// la Communauté). Le champ `post_id` reçoit un préfixe « gallery: » pour ne
// jamais entrer en collision avec l'identifiant d'un vrai post.
const commentKey = (id) => `gallery:${id}`;

// Options (Fond d'écran) : `sansCommentaires` retire les commentaires, `sansGestion` les boutons Modifier/Supprimer
// de la Galerie, `actionsHaut(photo)` ajoute des boutons en haut à droite (ex. Télécharger), pour la photo affichée.
// Transition entre deux photos (1.3.43).
const RESSORT = { type: "spring", stiffness: 260, damping: 32, mass: 0.9 };
// Décembre 2026 : vrai fondu enchaîné, bien visible : l'ancienne photo s'efface pendant que la nouvelle apparaît
// (0,7 s), avec un léger glissement dans le sens du passage et un petit zoom.
const FONDU = { duration: 0.7, ease: [0.22, 1, 0.36, 1] };
const TRANSITION_PHOTO = {
  entree: (s) => ({ x: `${s * 10}%`, opacity: 0, scale: 1.04, filter: "blur(6px)" }),
  centre: { x: 0, opacity: 1, scale: 1, filter: "blur(0px)", transition: { x: RESSORT, scale: FONDU, opacity: FONDU, filter: FONDU } },
  sortie: (s) => ({ x: `${s * -10}%`, opacity: 0, scale: 0.97, filter: "blur(6px)", transition: { x: RESSORT, scale: FONDU, opacity: FONDU, filter: FONDU } }),
};

export default function GalleryViewer({ items = [], index, onClose, onItemUpdated, onItemDeleted, sansCommentaires = false, sansGestion = false, actionsHaut = null }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [i, setI] = useState(index || 0);
  // Synchronisation de l'index pendant le rendu (et non dans un useEffect) :
  // l'état `i` est corrigé AVANT le premier rendu, donc toucher la photo n°3
  // n'affiche jamais la photo n°0 pendant une frame. Avec `key={i}` sur l'image,
  // un rendu « faux » forçait un remontage + un rechargement du fichier —
  // c'était le petit clignotement à la touche. À la fermeture (index = null)
  // on ne réinitialise PAS `i` : la photo affichée reste stable pendant
  // l'animation de sortie au lieu de basculer sur la première.
  const [prevIndex, setPrevIndex] = useState(index);
  if (index !== prevIndex) {
    setPrevIndex(index);
    if (index !== null && index !== undefined) setI(index);
  }
  const [showComments, setShowComments] = useState(false);
  // 1.4.28 : réactions 👍 ❤️ 😂 sur la photo (même système que les vidéos verticales : une réaction par membre).
  const jaimes = useJaimes(items[i]?.id ? [items[i].id] : []);
  // 1.4.28 : plein écran (rien que la photo). Automatique à l'horizontale ; un simple toucher l'active ou le retire.
  const paysage = () => typeof window !== "undefined" && window.matchMedia?.("(orientation: landscape)").matches;
  const [pleinEcran, setPleinEcran] = useState(() => Boolean(paysage()) && typeof window !== "undefined" && window.innerHeight < 600);
  useEffect(() => {
    const mq = typeof window !== "undefined" ? window.matchMedia?.("(orientation: landscape)") : null;
    if (!mq) return undefined;
    // Téléphone tourné : à l'horizontale, plein écran ; revenu à la verticale, boutons de nouveau visibles.
    // (innerHeight < 600 : un ordinateur, toujours « horizontal », garde ses boutons.)
    const changer = () => setPleinEcran(mq.matches && window.innerHeight < 600);
    mq.addEventListener?.("change", changer);
    return () => mq.removeEventListener?.("change", changer);
  }, []);
  const [comments, setComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  // 1.4.35 : mentions « @ » (tout membre) et réactions aux commentaires.
  const champCommentaire = useRef(null);
  const membres = useNomsMembres(showComments);
  const nomsMembres = membres.map((m) => m.nom);
  const mention = useSaisieMention(draft, setDraft, champCommentaire, membres.filter((m) => m.id !== user?.id));
  const [editingItem, setEditingItem] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [deletingItem, setDeletingItem] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState(""); // 1.4.15 : description affichée en haut de la photo
  const [replacementFile, setReplacementFile] = useState(null);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editCommentText, setEditCommentText] = useState("");
  const [busyCommentId, setBusyCommentId] = useState(null);

  // ── Anti-clignotement ──────────────────────────────────────────────────
  // 1. On ne montre l'image qu'une fois entièrement téléchargée : un gros
  //    JPEG se peint par à-coups (progressif) et la photo « clignote »
  //    plusieurs secondes au moment du toucher.
  // 2. On demande une version à la taille de l'écran plutôt que l'original
  //    (souvent plusieurs Mo) : le chargement devient instantané.
  const imgRef = useRef(null);
  const [loadedSrc, setLoadedSrc] = useState(null);
  const [failedTransform, setFailedTransform] = useState(null);
  const [viewWidth] = useState(() =>
    Math.min(
      2400,
      Math.max(1200, Math.round((window.innerWidth || 1200) * Math.min(window.devicePixelRatio || 1, 2)))
    )
  );

  const touch = useRef(null);
  const [zoome, setZoome] = useState(false);
  const swiped = useRef(false);
  const swipeTimer = useRef(null);

  const isOpen = index !== null && index !== undefined && items.length > 0;
  const current = isOpen ? items[i] : null;
  // 1.4.34 : vues de la photo (œil à gauche des commentaires) ; +1 à chaque photo affichée.
  const vuesPhoto = useCompteur(current?.id ? { type: "photo", id: current.id } : null, current?.view_count);
  useEffect(() => { if (current?.id) compterVue({ type: "photo", id: current.id }); }, [current?.id]);
  const key = !sansCommentaires && current && current.id ? commentKey(current.id) : null;
  const canManageItem = Boolean(
    !sansGestion && current && (current.created_by_id === user?.id || user?.role === "admin")
  );

  const sourceUrl = (current && current.image_url) || null;
  const parsedUrl = sourceUrl ? parseWixMediaUrl(sourceUrl) : null;
  const transformSrc = parsedUrl
    ? buildTransformUrl(parsedUrl, {
        width: viewWidth,
        height: undefined,
        crop: undefined,
        focalPoint: undefined,
        quality: 85,
      })
    : null;
  const displaySrc =
    transformSrc && failedTransform !== transformSrc ? transformSrc : sourceUrl;
  const isLoaded = Boolean(displaySrc && loadedSrc === displaySrc);

  // Double tampon (plus de flash noir) : la photo AFFICHÉE reste la dernière entièrement chargée ;
  // la suivante se charge dans une image cachée (imgRef) et ne la remplace qu'une fois prête.
  const [shownSrc, setShownSrc] = useState(null);
  useEffect(() => { if (isLoaded) setShownSrc(displaySrc); }, [isLoaded, displaySrc]);
  useEffect(() => { if (!isOpen) setShownSrc(null); }, [isOpen]);
  const visibleSrc = isLoaded ? displaySrc : shownSrc;

  // Une photo déjà en cache peut avoir fini de charger avant que React
  // n'ait pu capter onLoad : on vérifie l'état réel de l'élément.
  useEffect(() => {
    const el = imgRef.current;
    if (displaySrc && el && el.complete && el.naturalWidth > 0) setLoadedSrc(displaySrc);
  }, [displaySrc, i]);

  // Retour matériel : on ferme d'abord les commentaires, puis la photo.
  // (Le viewer n'est plus « toujours ouvert » : sinon il empilait une entrée
  // d'historique fantôme à chaque ouverture de la catégorie Galerie.)
  useBackHandler(isOpen, onClose);
  useBackHandler(showComments && isOpen, () => setShowComments(false));

  // Chargement des commentaires de la photo affichée.
  useEffect(() => {
    if (!key) {
      setComments([]);
      return;
    }
    let alive = true;
    setLoadingComments(true);
    base44.entities.Comment
      .filter({ post_id: key }, "-created_date", 50)
      .then((res) => { if (alive) setComments(Array.isArray(res) ? res : []); })
      .catch(() => { if (alive) setComments([]); })
      .finally(() => { if (alive) setLoadingComments(false); });
    return () => { alive = false; };
  }, [key]);

  useEffect(() => () => window.clearTimeout(swipeTimer.current), []);

  // Nom d'un commentateur → son profil (la visionneuse se ferme d'abord).
  const navigate = useNavigate();
  const { nameOf } = useMemberDirectory();
  const openProfile = (userId) => {
    onClose?.();
    setTimeout(() => navigate(`/profile/${userId}`), 0);
  };

  // 1.3.43 : sens du passage d'une photo à l'autre (1 = suivante, -1 = précédente), pour la transition.
  const [sens, setSens] = useState(1);
  const go = (delta) => {
    setSens(delta > 0 ? 1 : -1);
    setI((v) => (v + delta + items.length) % items.length);
  };

  // 1.4.31 : « Regarder en horizontal » : la photo tourne d'un quart de tour et remplit l'écran (on tourne le
  // téléphone), sans rien d'autre à l'écran. Toucher l'écran montre (3 s) le bouton pour revenir en vertical.
  const [horizontal, setHorizontal] = useState(false);
  const [retourVisible, setRetourVisible] = useState(false);
  const retourTimer = useRef(null);
  const montrerRetour = () => {
    setRetourVisible(true);
    window.clearTimeout(retourTimer.current);
    retourTimer.current = window.setTimeout(() => setRetourVisible(false), 3000);
  };
  const quitterHorizontal = () => { window.clearTimeout(retourTimer.current); setRetourVisible(false); setHorizontal(false); };
  useEffect(() => () => window.clearTimeout(retourTimer.current), []);
  useEffect(() => { if (!isOpen) { setHorizontal(false); setRetourVisible(false); } }, [isOpen]);
  const cache = pleinEcran || horizontal; // contrôles cachés

  // Clavier de l'ordinateur : ← → changent de photo, Échap ferme les
  // commentaires puis la visionneuse (sans interférer avec la frappe).
  useKeyboardShortcuts(isOpen && !editingItem, {
    ArrowLeft: () => { if (items.length > 1) go(-1); },
    ArrowRight: () => { if (items.length > 1) go(1); },
    Escape: () => (horizontal ? quitterHorizontal() : showComments ? setShowComments(false) : onClose?.()),
  });

  // ── Glissement horizontal au doigt ──────────────────────────────────────
  const onTouchStart = (e) => {
    // Un glissement commencé dans le panneau de commentaires ne doit pas
    // faire changer de photo (surtout pendant la frappe).
    if (e.target?.closest?.("[data-comments-panel]")) {
      touch.current = null;
      return;
    }
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  };

  const onTouchEnd = (e) => {
    const start = touch.current;
    touch.current = null;
    if (!start || items.length < 2 || zoome) return; // photo zoomée : le doigt déplace la photo

    const t = e.changedTouches[0];
    // En horizontal, la photo est tournée d'un quart de tour : le « gauche-droite » de la photo est le haut-bas
    // de l'écran.
    const dx = horizontal ? t.clientY - start.y : t.clientX - start.x;
    const dy = horizontal ? t.clientX - start.x : t.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy)) return;

    // On empêche le « clic » de fond (qui fermerait la visionneuse)
    // de se déclencher juste après le glissement.
    swiped.current = true;
    window.clearTimeout(swipeTimer.current);
    swipeTimer.current = window.setTimeout(() => { swiped.current = false; }, 400);

    if (dx < 0) go(1);
    else go(-1);
  };

  const onBackdropClick = () => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    if (horizontal) { montrerRetour(); return; }
    onClose?.();
  };

  // ── Commentaires ────────────────────────────────────────────────────────
  const authorName =
    user?.full_name ||
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    "Membre";

  const send = async (e) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !key || sending) return;

    setSending(true);
    try {
      const created = await base44.entities.Comment.create({
        post_id: key,
        text,
        author_name: authorName,
      });
      setComments((prev) => [
        created || {
          id: `tmp-${Date.now()}`,
          post_id: key,
          text,
          author_name: authorName,
          created_date: new Date().toISOString(),
        },
        ...prev,
      ]);
      setDraft("");
    } catch {
      // Le brouillon reste en place : l'utilisateur peut réessayer.
    } finally {
      setSending(false);
    }
  };

  const beginEditItem = () => {
    setEditTitle(current?.title || "");
    setEditCategory(current?.category || "");
    setEditDescription(current?.description || "");
    setReplacementFile(null);
    setEditingItem(true);
  };

  const saveItem = async (event) => {
    event.preventDefault();
    if (!current || savingItem) return;
    setSavingItem(true);
    try {
      const image_url = replacementFile ? await uploadToBase44(replacementFile) : current.image_url;
      const patch = {
        title: editTitle.trim(),
        category: editCategory.trim() || null,
        description: editDescription.trim().slice(0, 1000),
        image_url,
      };
      const updated = await base44.entities.GalleryImage.update(current.id, patch);
      onItemUpdated?.({ ...current, ...updated, ...patch });
      setEditingItem(false);
      toast({ title: "Photo mise à jour" });
      if (patch.category !== current.category) onClose?.();
    } catch (error) {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
    } finally {
      setSavingItem(false);
    }
  };

  const deleteItem = async () => {
    if (!current || deletingItem) return;
    if (!(await confirmFr({ title: "Supprimer la photo ?", message: "Cette action est irréversible.", confirmLabel: "Supprimer" }))) return;
    setDeletingItem(true);
    try {
      await base44.entities.GalleryImage.delete(current.id);
      onItemDeleted?.(current.id);
      onClose?.();
      toast({ title: "Photo supprimée" });
    } catch (error) {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
    } finally {
      setDeletingItem(false);
    }
  };

  const saveComment = async (comment) => {
    const text = editCommentText.trim();
    if (!text || busyCommentId) return;
    setBusyCommentId(comment.id);
    try {
      const updated = await base44.entities.Comment.update(comment.id, { text });
      setComments((prev) => prev.map((item) => item.id === comment.id ? { ...item, ...updated, text } : item));
      setEditingCommentId(null);
      toast({ title: "Commentaire modifié" });
    } catch (error) {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
    } finally {
      setBusyCommentId(null);
    }
  };

  const deleteComment = async (comment) => {
    if (busyCommentId || !(await confirmFr({ title: "Supprimer le commentaire ?", message: "Cette action est irréversible.", confirmLabel: "Supprimer" }))) return;
    setBusyCommentId(comment.id);
    try {
      await base44.entities.Comment.delete(comment.id);
      setComments((prev) => prev.filter((item) => item.id !== comment.id));
      toast({ title: "Commentaire supprimé" });
    } catch (error) {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
    } finally {
      setBusyCommentId(null);
    }
  };

  // 1.3.43 : rendue directement dans <body> : à l'intérieur de la page, la visionneuse restait SOUS la barre du
  // haut de l'appli (sur ordinateur, les boutons Fermer, Supprimer et Modifier ne répondaient pas au clic).
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-black grid place-items-center"
          onClick={onBackdropClick}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {/* Contrôles haut : commentaires + fermeture (cachés en plein écran et en horizontal) */}
          {!cache && (
          <div className="absolute top-[calc(var(--sa-top)+1rem)] right-4 z-20 flex items-center gap-2">
            <button
              onClick={(e) => { e.stopPropagation(); setShowComments(false); setHorizontal(true); }}
              className="h-10 w-10 grid place-items-center rounded-full bg-white/10 text-primary hover:bg-white/20"
              aria-label="Regarder en horizontal"
              title="Regarder en horizontal"
            >
              <RectangleHorizontal className="h-5 w-5" />
            </button>
            {current && actionsHaut?.(current)}
            {canManageItem && (
              <>
                <button
                  onClick={(e) => { e.stopPropagation(); beginEditItem(); }}
                  className="h-10 w-10 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                  aria-label="Modifier la photo"
                >
                  <Pencil className="h-5 w-5" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteItem(); }}
                  disabled={deletingItem}
                  className="h-10 w-10 grid place-items-center rounded-full bg-white/10 text-white hover:bg-red-500/70 disabled:opacity-50"
                  aria-label="Supprimer la photo"
                >
                  {deletingItem ? <Loader2 className="h-5 w-5 animate-spin" /> : <Trash2 className="h-5 w-5" />}
                </button>
              </>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); onClose?.(); }}
              className="h-10 w-10 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              aria-label="Fermer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          )}

          {/* 1.4.15 : description de la photo, en haut (modifiable par les admins : crayon). */}
          {current?.description && !showComments && !cache && (
            <div className="pointer-events-none absolute left-4 right-[9.5rem] top-[calc(var(--sa-top)+1rem)] z-20 max-h-[22vh] overflow-hidden rounded-2xl bg-black/55 px-3.5 py-2.5 text-sm leading-snug text-white backdrop-blur-sm">
              <p className="line-clamp-4 whitespace-pre-line">{current.description}</p>
            </div>
          )}

          {/* 1.4.31 : plus de flèches ni de compteur (1/8) : on glisse le doigt (ou ← → au clavier). */}
          {horizontal && retourVisible && (
            <button
              onClick={(e) => { e.stopPropagation(); quitterHorizontal(); }}
              className="absolute top-[calc(var(--sa-top)+1rem)] right-4 z-30 h-11 w-11 grid place-items-center rounded-full bg-white/15 text-primary hover:bg-white/25"
              aria-label="Revenir en vertical"
              title="Revenir en vertical"
            >
              <RectangleVertical className="h-5 w-5" />
            </button>
          )}

          {/* Commentaires : bandeau sous la photo */}
          {/* 1.4.28 : J'aime 👍, Cœur ❤️, Haha 😂 et Commentaires (1.4.29 : icône seule), chacun dans un carré aux coins arrondis.
              Toucher une réaction la choisit ; toucher de nouveau la même la retire ; une autre la remplace. */}
          {!showComments && !sansCommentaires && !cache && (
            <div className="absolute bottom-[calc(var(--sa-bottom)+1rem)] left-1/2 z-20 flex -translate-x-1/2 items-start gap-2 text-white">
              {current?.id && REACTIONS.map((x) => {
                const mienne = jaimes.maReaction(current.id) === x.value;
                const n = jaimes.resume(current.id).find((r) => r.value === x.value)?.n || 0;
                return (
                  <button
                    key={x.value}
                    onClick={(e) => { e.stopPropagation(); jaimes.reagir(current.id, x.value); }}
                    aria-pressed={mienne}
                    aria-label={mienne ? `Retirer ma réaction ${x.label}` : `Réagir : ${x.label}`}
                    title={x.label}
                    className="flex w-12 flex-col items-center gap-1"
                  >
                    <span className={`grid h-11 w-11 place-items-center rounded-[13px] border text-[1.35rem] leading-none transition active:scale-90 ${mienne ? "border-white/70 bg-white/25" : "border-white/25 bg-white/10"}`}>
                      <span aria-hidden="true">{x.emoji}</span>
                    </span>
                    <span className="h-4 text-[11px] font-bold leading-4 drop-shadow">{n || ""}</span>
                  </button>
                );
              })}
              <div className="flex w-12 flex-col items-center gap-1" aria-label={`${formatVues(vuesPhoto) || "0 vue"}`} role="img">
                <span className="grid h-11 w-11 place-items-center rounded-[13px] border border-white/25 bg-white/10">
                  <Eye className="h-5 w-5" />
                </span>
                <span className="h-4 text-[11px] font-bold leading-4 drop-shadow">{vuesPhoto ? (formatVues(vuesPhoto) || "").replace(/ vues?$/, "") : ""}</span>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); setShowComments(true); }}
                aria-label={comments.length > 0 ? `Voir les ${comments.length} commentaires` : "Commenter"}
                title="Commentaires"
                className="flex w-12 flex-col items-center gap-1"
              >
                <span className="grid h-11 w-11 place-items-center rounded-[13px] border border-white/25 bg-white/10 transition active:scale-90">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <span className="h-4 text-[11px] font-bold leading-4 drop-shadow">{comments.length || ""}</span>
              </button>
            </div>
          )}

          {/* Indicateur seulement tant qu'AUCUNE photo n'est affichée (première ouverture) */}
          {!visibleSrc && (
            <div className="absolute inset-0 grid place-items-center pointer-events-none z-10">
              <Loader2 className="h-8 w-8 animate-spin text-white/50" />
            </div>
          )}

          {/* Chargement de la photo demandée, invisible : elle ne remplace l'affichée qu'une fois prête. */}
          {displaySrc && !isLoaded && (
            <img
              ref={imgRef}
              src={displaySrc}
              alt=""
              aria-hidden="true"
              data-gallery-preload="true"
              style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
              onLoad={() => setLoadedSrc(displaySrc)}
              onError={() => {
                // 1re erreur = transform refusée → on retente l'original ;
                // 2e erreur = fichier réellement cassé → on affiche quand même
                // (image en erreur du navigateur) plutôt qu'une rotation infinie.
                if (transformSrc && failedTransform !== transformSrc) {
                  setFailedTransform(transformSrc);
                } else if (sourceUrl) {
                  setLoadedSrc(sourceUrl);
                }
              }}
            />
          )}

          {/* 1.3.43 : passage d'une photo à l'autre en douceur : la nouvelle glisse depuis le côté (selon le sens),
              l'ancienne s'efface de l'autre côté, avec un léger zoom. La nouvelle n'arrive qu'une fois chargée
              (jamais d'écran noir). Fondu simple à la toute première photo. */}
          {/* 1.3.34 : on zoome directement sur la photo (pincer, double-toucher), sans la toucher d'abord. */}
          <div
            className={horizontal ? "absolute left-1/2 top-1/2 h-[100vw] w-[100dvh] -translate-x-1/2 -translate-y-1/2 rotate-90" : "absolute inset-0"}
          >
          <AnimatePresence initial={false} custom={sens}>
            {visibleSrc && (
              <motion.div
                key={visibleSrc}
                custom={sens}
                variants={TRANSITION_PHOTO}
                initial="entree"
                animate="centre"
                exit="sortie"
                className="absolute inset-0"
              >
                <ZoomImage
                  src={visibleSrc}
                  onZoom={setZoome}
                  onToucherSimple={() => { if (horizontal) montrerRetour(); else if (!showComments) setPleinEcran((v) => !v); }}
                  classeImage={`select-none transition-[max-height] duration-200 ${horizontal ? "max-h-[100vw] max-w-[100dvh]" : pleinEcran ? "max-h-[100dvh] max-w-[100vw]" : `max-w-[92vw] ${showComments ? "max-h-[52vh]" : "max-h-[88vh]"}`}`}
                />
              </motion.div>
            )}
          </AnimatePresence>
          </div>

          {/* Panneau de commentaires */}
          {showComments && (
            <div
              data-comments-panel
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-x-0 bottom-0 z-30 flex max-h-[58vh] flex-col pb-[var(--sa-bottom)] border-t border-white/15 bg-black/92 backdrop-blur-xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <span className="text-sm font-bold text-white">
                  Commentaires
                  {comments.length > 0 && (
                    <span className="ml-1.5 font-medium text-white/50">
                      ({comments.length})
                    </span>
                  )}
                </span>
                <button
                  onClick={() => setShowComments(false)}
                  className="h-8 w-8 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                  aria-label="Masquer les commentaires"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-[72px] flex-1 space-y-3 overflow-y-auto px-4 py-3">
                {loadingComments ? (
                  <div className="flex justify-center py-4">
                    <Loader2 className="h-5 w-5 animate-spin text-white/70" />
                  </div>
                ) : comments.length ? (
                  comments.map((c) => (
                    <div key={c.id} className="text-sm leading-relaxed text-white/90">
                      {c.created_by_id ? (
                        <button
                          type="button"
                          onClick={() => openProfile(c.created_by_id)}
                          className="mr-2 font-bold text-white hover:underline"
                        >
                          {nameOf(c.created_by_id, c.author_name)}
                        </button>
                      ) : (
                        <span className="mr-2 font-bold text-white">
                          {c.author_name || "Membre"}
                        </span>
                      )}
                      {editingCommentId !== c.id && (
                        <span className="whitespace-pre-wrap break-words"><TexteMentions texte={c.text} noms={nomsMembres} clair /></span>
                      )}
                      {editingCommentId !== c.id && <ReactionsCommentaire commentaire={c} sombre />}
                      {formatTimestamp(c.created_date, { time: false }) && (
                        <div className="mt-0.5 text-[0.75rem] text-white/40">
                          {formatTimestamp(c.created_date, { time: false })}
                        </div>
                      )}
                      {(c.created_by_id === user?.id || user?.role === "admin") && (
                        <div className="mt-1 flex gap-3">
                          <button
                            type="button"
                            onClick={() => { setEditingCommentId(c.id); setEditCommentText(c.text || ""); }}
                            className="text-[0.75rem] text-white/50 hover:text-white"
                          >Modifier</button>
                          <button
                            type="button"
                            disabled={busyCommentId === c.id}
                            onClick={() => deleteComment(c)}
                            className="text-[0.75rem] text-white/50 hover:text-red-300 disabled:opacity-50"
                          >Supprimer</button>
                        </div>
                      )}
                      {editingCommentId === c.id && (
                        <div className="mt-2 flex gap-2">
                          <input
                            value={editCommentText}
                            onChange={(event) => setEditCommentText(event.target.value)}
                            className="min-w-0 flex-1 rounded-lg bg-white/10 px-2 py-1 text-sm text-white"
                          />
                          <button onClick={() => saveComment(c)} disabled={busyCommentId === c.id} aria-label="Enregistrer le commentaire" className="text-white">
                            {busyCommentId === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          </button>
                          <button onClick={() => setEditingCommentId(null)} aria-label="Annuler" className="text-white/60">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-white/50">
                    Aucun commentaire pour le moment.
                  </p>
                )}
              </div>

              <form
                onSubmit={send}
                className="relative flex items-center gap-2 border-t border-white/10 px-4 py-3"
              >
                <ListeMentions mention={mention} className="left-4" />
                <input
                  ref={champCommentaire}
                  value={draft}
                  onChange={(e) => { setDraft(e.target.value); mention.maj(); }}
                  onSelect={mention.maj}
                  onKeyDown={mention.onKeyDown}
                  placeholder="Écrire un commentaire…"
                  className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:bg-white/15"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-white transition disabled:opacity-40"
                  aria-label="Envoyer le commentaire"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </div>
          )}
        </motion.div>
      )}
      <Dialog open={editingItem} onOpenChange={setEditingItem}>
        <DialogContent className="z-[70]">
          <DialogHeader>
            <DialogTitle>Modifier la photo</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveItem} className="space-y-4">
            <label className="block text-sm font-medium">
              Titre
              <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2" />
            </label>
            <label className="block text-sm font-medium">
              Description (en haut de la photo)
              <textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={3} maxLength={1000} placeholder="Ex. : Moment fort de l'Église" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2" />
            </label>
            <label className="block text-sm font-medium">
              Section
              <select value={editCategory} onChange={(event) => setEditCategory(event.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2">
                <option value="">Non classée</option>
                {editCategory && !GALLERY_SECTIONS.some((section) => section.id === editCategory) && (
                  <option value={editCategory}>{editCategory}</option>
                )}
                {GALLERY_SECTIONS.map((section) => (
                  <option key={section.id} value={section.id}>{section.label}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Remplacer l’image (facultatif)
              <input type="file" accept="image/*" onChange={(event) => setReplacementFile(event.target.files?.[0] || null)} className="mt-1 block w-full text-sm" />
            </label>
            <button type="submit" disabled={savingItem} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
              {savingItem ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Enregistrer
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </AnimatePresence>,
    document.body,
  );
}
