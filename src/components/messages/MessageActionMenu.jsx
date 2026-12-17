import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Reply, Copy, Trash2, Pencil, Forward, CheckSquare, Pin, PinOff } from "lucide-react";
import { motion } from "framer-motion";
import { useBackHandler } from "@/hooks/useBackHandler";
import { NOMS_REACTIONS, REACTIONS } from "@/lib/reactionsMessages";

export default function MessageActionMenu({
  position,
  mine,
  canEdit,
  onReply,
  onEdit,
  onCopy,
  onDelete,
  onForward,
  onSelect,
  onPin,
  epingle = false,
  onClose,
  onReact,
  maReaction,
}) {
  useBackHandler(true, onClose);
  // 1.3.39 : sur certains Android (Pixel…), l'appui long envoie aussi un « clic droit » et un clic juste
  // APRÈS l'ouverture du menu : ils tombaient sur le fond et refermaient aussitôt le menu (il clignotait).
  // Le fond ne ferme le menu qu'une fois le doigt levé (et au moins 400 ms après l'ouverture).
  const pret = useRef(false);
  useEffect(() => {
    const debut = Date.now();
    let leve = false;
    const t = setTimeout(() => { if (leve) pret.current = true; }, 400);
    const surLeve = () => {
      leve = true;
      const reste = 400 - (Date.now() - debut);
      if (reste <= 0) pret.current = true;
      else setTimeout(() => { pret.current = true; }, reste);
    };
    window.addEventListener("pointerup", surLeve, true);
    window.addEventListener("pointercancel", surLeve, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerup", surLeve, true);
      window.removeEventListener("pointercancel", surLeve, true);
    };
  }, []);
  const fermerSiPret = () => { if (pret.current) onClose(); };
  // 1.3.36 : la barre des 6 réactions (comme Messenger) au-dessus du menu : un peu plus large.
  // 1.4.31 : la place se calcule sur la VRAIE taille du menu (grande police, 7 actions…) : sur les derniers
  // messages, il remonte au lieu de sortir sous l'écran / sous la barre de navigation du téléphone.
  const boite = useRef(null);
  const [place, setPlace] = useState(null);
  useLayoutEffect(() => {
    const el = boite.current;
    if (!el) return;
    const { width: w, height: h } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    // --sa-bottom vaut « max(env(…), var(…)) » : getPropertyValue rend ce texte, pas une hauteur (0 avant :
    // le menu passait sous les boutons d'Android). On mesure donc vraiment la barre du bas.
    const sonde = document.createElement("div");
    sonde.style.cssText = "position:fixed;left:0;bottom:0;width:1px;height:var(--sa-bottom);visibility:hidden;pointer-events:none";
    document.body.appendChild(sonde);
    const barre = sonde.getBoundingClientRect().height || 0;
    sonde.remove();
    const bas = Math.max(barre, 16) + 8;
    const haut = 8;
    const left = Math.max(8, Math.min(position.x - 40, vw - w - 8));
    let top = Math.min(position.y - 64, vh - bas - h);
    top = Math.max(haut, top);
    const maxHeight = h > vh - bas - haut ? vh - bas - haut : undefined;
    setPlace({ left, top, maxHeight });
  }, [position.x, position.y]);

  return (
    <div
      className="fixed inset-0 z-50"
      onClick={fermerSiPret}
      onContextMenu={(e) => {
        e.preventDefault();
        fermerSiPret();
      }}
    >
      <div
        ref={boite}
        className="absolute overflow-y-auto"
        style={place
          ? { left: place.left, top: place.top, maxHeight: place.maxHeight }
          : { left: 8, top: 8, visibility: "hidden" }}
        onClick={(e) => e.stopPropagation()}
        // Le clic du doigt qui se lève après l'appui long ne choisit rien par accident.
        onClickCapture={(e) => { if (!pret.current) { e.preventDefault(); e.stopPropagation(); } }}
      >
      {onReact && (
        <motion.div
          className="mb-2 flex w-fit items-center gap-0.5 rounded-full border border-border bg-popover px-1.5 py-1 shadow-xl"
          initial={{ opacity: 0, scale: 0.6, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 520, damping: 30 }}
          style={{ transformOrigin: "20% 100%" }}
          role="toolbar"
          aria-label="Réagir"
        >
          {REACTIONS.map((e, i) => (
            <motion.button
              key={e}
              type="button"
              onClick={() => { onReact(e); onClose(); }}
              initial={{ opacity: 0, y: 14, scale: 0.4 }}
              animate={{ opacity: 1, y: 0, scale: maReaction === e ? 1.12 : 1 }}
              transition={{ type: "spring", stiffness: 600, damping: 22, delay: 0.03 + i * 0.035 }}
              whileHover={{ scale: 1.35, y: -6 }}
              whileTap={{ scale: 1.5, y: -10 }}
              className={`grid h-11 w-11 place-items-center rounded-full text-[1.75rem] leading-none ${maReaction === e ? "bg-primary/20" : ""}`}
              aria-label={NOMS_REACTIONS[e]}
              aria-pressed={maReaction === e}
            >
              <span aria-hidden="true">{e}</span>
            </motion.button>
          ))}
        </motion.div>
      )}
      <div
        className="rounded-2xl border border-border bg-popover shadow-xl p-1 min-w-[190px] w-fit animate-float-in"
        role="menu"
      >
        <button
          onClick={() => {
            onReply();
            onClose();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-muted text-left"
          role="menuitem"
        >
          <Reply className="h-4 w-4" /> Répondre
        </button>
        <button
          onClick={() => {
            onCopy();
            onClose();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-muted text-left"
          role="menuitem"
        >
          <Copy className="h-4 w-4" /> Copier
        </button>
        {/* 1.4.22 (lot 4) : transférer, sélectionner plusieurs messages */}
        {onForward && (
          <button
            onClick={() => {
              onForward();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-muted text-left"
            role="menuitem"
          >
            <Forward className="h-4 w-4" /> Transférer
          </button>
        )}
        {onSelect && (
          <button
            onClick={() => {
              onSelect();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-muted text-left"
            role="menuitem"
          >
            <CheckSquare className="h-4 w-4" /> Sélectionner
          </button>
        )}
        {/* 1.4.25 (lot C) : épingler en haut de la conversation (un message à la fois) */}
        {onPin && (
          <button
            onClick={() => {
              onPin();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-muted text-left"
            role="menuitem"
          >
            {epingle ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />} {epingle ? "Désépingler" : "Épingler"}
          </button>
        )}
        {canEdit && (
          <button
            onClick={() => {
              onEdit();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-muted text-left"
            role="menuitem"
          >
            <Pencil className="h-4 w-4" /> Modifier
          </button>
        )}
        {mine && (
          <button
            onClick={() => {
              onDelete();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-destructive/10 text-destructive text-left"
            role="menuitem"
          >
            <Trash2 className="h-4 w-4" /> Supprimer
          </button>
        )}
      </div>
      </div>
    </div>
  );
}