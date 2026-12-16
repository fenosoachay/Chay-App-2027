// 1.4.25 (lot C) — Glisser un message vers la droite pour y répondre (comme Messenger) : la bulle suit le doigt,
// une flèche apparaît, une petite vibration au seuil ; en relâchant après le seuil, la réponse s'ouvre.
// Seulement au doigt (souris : appui long / clic droit -> « Répondre », inchangé). Le défilement vertical reste libre.
import { useRef } from "react";

import { SEUIL_REPONSE, decalage, sensDuGeste } from "@/lib/glisser";

const ZONES_EXCLUES = "video, input, textarea, select, [data-pas-glisser]";

// 1.4.27 : la bulle est déplacée directement (style), sans redessiner toute la conversation à chaque mouvement du
// doigt (avant : saccades, voire écran qui semblait figé, sur une longue conversation).
export function useGlisserRepondre(onRepondre) {
  const g = useRef(null);
  const placer = (s, x, anime) => {
    if (!s?.el) return;
    s.el.style.transition = anime ? "transform 180ms ease-out" : "none";
    s.el.style.transform = x ? `translateX(${x}px)` : "";
    const icone = s.el.querySelector("[data-icone-reponse]");
    if (icone) icone.style.opacity = String(Math.min(1, x / SEUIL_REPONSE));
  };
  const fin = (repondre) => {
    const s = g.current;
    g.current = null;
    if (!s) return;
    placer(s, 0, true);
    if (repondre && s.sens === "h" && s.x >= SEUIL_REPONSE) onRepondre(s.m);
  };
  /** Gestionnaires à poser sur la ligne du message `m` (rien si `actif` est faux). */
  const props = (m, actif) => (!actif ? {} : {
    onTouchStart: (e) => {
      if (e.touches.length !== 1 || e.target.closest?.(ZONES_EXCLUES)) { g.current = null; return; }
      const t = e.touches[0];
      g.current = { m, el: e.currentTarget, x0: t.clientX, y0: t.clientY, sens: null, x: 0, vibre: false };
    },
    onTouchMove: (e) => {
      const s = g.current;
      if (!s || s.m.id !== m.id) return;
      const t = e.touches[0];
      const dx = t.clientX - s.x0;
      if (!s.sens) s.sens = sensDuGeste(dx, t.clientY - s.y0);
      if (s.sens !== "h") return;
      s.x = decalage(dx);
      if (!s.vibre && s.x >= SEUIL_REPONSE) { s.vibre = true; try { navigator.vibrate?.(10); } catch { /* pas de vibreur */ } }
      placer(s, s.x, false);
    },
    onTouchEnd: () => fin(true),
    onTouchCancel: () => fin(false),
  });
  return { props };
}
