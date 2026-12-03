import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { confirmFr } from "@/lib/confirmFr";
import { openExternal } from "@/lib/openExternal";
import { premierLien } from "@/components/messages/TexteAvecLiens";

// 1.4.10 : aperçu du premier lien d'un message ou d'une publication (image, titre, résumé du site), lu par
// le serveur (POST /api/fn/apercuLien). Hors connexion ou sans aperçu : rien, le lien reste cliquable.
const memoire = new Map(); // url → aperçu | null (pas d'aperçu) | Promise

function charger(url) {
  if (memoire.has(url)) return Promise.resolve(memoire.get(url));
  const p = base44.functions
    .invoke("apercuLien", { url })
    .then((r) => r?.data || null)
    .catch(() => null)
    .then((v) => {
      memoire.set(url, v && (v.titre || v.description || v.image) ? v : null);
      return memoire.get(url);
    });
  memoire.set(url, p);
  return p;
}

export default function ApercuLien({ texte, clair = false, className = "" }) {
  const url = premierLien(texte);
  const [ap, setAp] = useState(() => {
    const m = memoire.get(url);
    return m && !(m instanceof Promise) ? m : null;
  });
  const [sansImage, setSansImage] = useState(false);

  useEffect(() => {
    let actif = true;
    if (!url || (typeof navigator !== "undefined" && navigator.onLine === false)) return undefined;
    Promise.resolve(memoire.get(url) instanceof Promise ? memoire.get(url) : charger(url)).then((v) => {
      if (actif) setAp(v || null);
    });
    return () => { actif = false; };
  }, [url]);

  if (!url || !ap) return null;
  const ouvrir = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await confirmFr({ title: "Ouvrir ce lien dans le navigateur ?", message: url, confirmLabel: "Ouvrir" });
    if (ok) openExternal(url).catch(() => {});
  };
  return (
    <a
      href={url}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={ouvrir}
      className={`mt-2 block overflow-hidden rounded-[12px] border text-left no-underline ${
        clair ? "border-white/20 bg-black/20 text-white" : "border-border bg-background/60 text-foreground"
      } ${className}`}
    >
      {ap.image && !sansImage && (
        <img
          src={ap.image}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setSansImage(true)}
          className="block aspect-[1.91/1] max-h-44 w-full bg-black/20 object-cover"
        />
      )}
      <span className="block px-3 py-2">
        <span className={`block text-[0.7rem] uppercase tracking-wide ${clair ? "text-white/70" : "text-foreground/55"}`}>{ap.site || ap.domaine}</span>
        {ap.titre && <span className="mt-0.5 line-clamp-2 block text-sm font-bold leading-snug">{ap.titre}</span>}
        {ap.description && (
          <span className={`mt-0.5 line-clamp-2 block text-xs leading-snug ${clair ? "text-white/80" : "text-foreground/65"}`}>{ap.description}</span>
        )}
      </span>
    </a>
  );
}
