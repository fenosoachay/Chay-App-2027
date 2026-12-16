// 1.4.25 (lot C) — Glisser un message vers la droite pour y répondre (comme Messenger) : la bulle suit le doigt,
// une flèche apparaît, une petite vibration au seuil ; en relâchant après le seuil, la réponse s'ouvre.
// Seulement au doigt (souris : appui long / clic droit -> « Répondre », inchangé). Le défilement vertical reste libre.
import { useRef, useState } from "react";

import { SEUIL_REPONSE, decalage, sensDuGeste } from "@/lib/glisser";

const ZONES_EXCLUES = "video, input, textarea, select, [data-pas-glisser]";

export function useGlisserRepondre(onRepondre) {
  const [etat, setEtat] = useState({ id: null, x: 0 });
  const g = useRef(null);
  const fin = (repondre) => {
    const s = g.current;
    g.current = null;
    setEtat({ id: null, x: 0 });
    if (repondre && s && s.sens === "h" && s.x >= SEUIL_REPONSE) onRepondre(s.m);
  };
  /** Gestionnaires à poser sur la ligne du message `m` (rien si `actif` est faux). */
  const props = (m, actif) => (!actif ? {} : {
    onTouchStart: (e) => {
      if (e.touches.length !== 1 || e.target.closest?.(ZONES_EXCLUES)) { g.current = null; return; }
      const t = e.touches[0];
      g.current = { m, x0: t.clientX, y0: t.clientY, sens: null, x: 0, vibre: false };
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
      setEtat({ id: m.id, x: s.x });
    },
    onTouchEnd: () => fin(true),
    onTouchCancel: () => fin(false),
  });
  const x = (m) => (etat.id === m.id ? etat.x : 0);
  return { props, x, enCours: (m) => etat.id === m.id };
}
