// 1.4.24 — Miniature déplaçable au doigt (comme Messenger) : suit le doigt, puis se range dans le coin le plus
// proche ; un simple toucher (sans glisser) appelle `onToucher`. Utilisé par la bulle d'appel réduit et par la
// miniature « Moi » de l'écran d'appel.
import { useRef, useState } from "react";

const MARGE = 12;

/**
 * coins : { haut, bas } = décalages CSS (ex. "calc(var(--sa-top) + 7.5rem)") pour ne cacher ni l'en-tête ni
 * les boutons ; memoire : { coin } partagé (garde le coin choisi tant que l'app est ouverte).
 */
export function useDeplacable({ largeur, hauteur, coins, memoire, onToucher }) {
  const [coin, setCoin] = useState(memoire.coin);
  const [glisse, setGlisse] = useState(null);
  const depart = useRef(null);
  const bouge = useRef(false);

  const onPointerDown = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    depart.current = { px: e.clientX, py: e.clientY, x: r.left, y: r.top };
    bouge.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ancien navigateur */ }
  };
  const onPointerMove = (e) => {
    const d = depart.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!bouge.current && Math.hypot(dx, dy) < 8) return;
    bouge.current = true;
    setGlisse({
      x: Math.min(Math.max(MARGE, d.x + dx), window.innerWidth - largeur - MARGE),
      y: Math.min(Math.max(MARGE, d.y + dy), window.innerHeight - hauteur - MARGE),
    });
  };
  const onPointerUp = (e) => {
    const d = depart.current;
    depart.current = null;
    if (!d) return;
    if (!bouge.current) { setGlisse(null); onToucher?.(); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const nouveau = `${r.top + hauteur / 2 > window.innerHeight / 2 ? "b" : "h"}${r.left + largeur / 2 > window.innerWidth / 2 ? "d" : "g"}`;
    memoire.coin = nouveau;
    setCoin(nouveau);
    setGlisse(null);
  };
  const onPointerCancel = () => { depart.current = null; setGlisse(null); };

  let style;
  if (glisse) style = { left: glisse.x, top: glisse.y, transition: "none" };
  else {
    style = { transition: "left .3s cubic-bezier(.2,.9,.3,1.2), right .3s, top .3s, bottom .3s" };
    if (coin[1] === "d") style.right = MARGE; else style.left = MARGE;
    if (coin[0] === "b") style.bottom = coins.bas; else style.top = coins.haut;
  }
  return { style, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}
