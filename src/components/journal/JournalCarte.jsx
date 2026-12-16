// 1.4.26 — Une publication du journal (maquette C) : auteur, date, confidentialité, texte, photos ou vidéo.
// Pas de « J'aime », de réactions, de commentaires ni de partage. Menu ⋯ : modifier / supprimer (auteur),
// signaler (autres), supprimer (admins).
import React, { useEffect, useRef, useState } from "react";
import { Flag, Globe, Lock, MoreHorizontal, Pencil, Star, Trash2, Users } from "lucide-react";
import Avatar from "@/components/messages/Avatar";
import PhotoViewer from "@/components/messages/PhotoViewer";
import { VISIBILITES, dateJournal } from "@/lib/journal";

const ICONES = { moi: Lock, tous: Globe, membre: Users, vip: Star };

export default function JournalCarte({ pub, nom, photo, estAuteur, estAdmin, surligne, onModifier, onSupprimer, onSignaler }) {
  const [menu, setMenu] = useState(false);
  const [viewer, setViewer] = useState(null);
  const boite = useRef(null);
  useEffect(() => {
    if (!menu) return undefined;
    const dehors = (e) => { if (boite.current && !boite.current.contains(e.target)) setMenu(false); };
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [menu]);

  const Icone = ICONES[pub.visibilite] || Globe;
  const images = (pub.medias || []).filter((m) => m.genre === "image");
  const video = (pub.medias || []).find((m) => m.genre === "video");
  const actions = [
    estAuteur && { cle: "modifier", label: "Modifier", icone: Pencil, faire: onModifier },
    (estAuteur || estAdmin) && { cle: "supprimer", label: "Supprimer", icone: Trash2, faire: onSupprimer, danger: true },
    !estAuteur && { cle: "signaler", label: "Signaler", icone: Flag, faire: onSignaler },
  ].filter(Boolean);

  return (
    <article
      id={`publication-${pub.id}`}
      className={`rounded-2xl border bg-card p-4 transition-colors ${surligne ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
    >
      <header className="flex items-start gap-3">
        <Avatar name={nom} src={photo} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{nom}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-foreground/55">
            <span>{dateJournal(pub.created)}</span>
            {pub.modifie && <span>· modifié</span>}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1" title={VISIBILITES[pub.visibilite]?.label}>
              <Icone className="h-3.5 w-3.5" aria-hidden="true" /> {VISIBILITES[pub.visibilite]?.court}
            </span>
          </div>
        </div>
        {actions.length > 0 && (
          <div className="relative shrink-0" ref={boite}>
            <button type="button" onClick={() => setMenu((m) => !m)} className="grid h-9 w-9 place-items-center rounded-full text-foreground/60 hover:bg-muted" aria-label="Actions sur la publication" aria-expanded={menu}>
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menu && (
              <div className="absolute right-0 top-10 z-20 min-w-[11rem] rounded-2xl border border-border bg-popover p-1 shadow-xl" role="menu">
                {actions.map((a) => {
                  const I = a.icone;
                  return (
                    <button key={a.cle} type="button" role="menuitem" onClick={() => { setMenu(false); a.faire?.(); }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${a.danger ? "text-destructive hover:bg-destructive/10" : "hover:bg-muted"}`}>
                      <I className="h-4 w-4" /> {a.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </header>

      {pub.texte && <p className="mt-3 whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed">{pub.texte}</p>}

      {images.length > 0 && (
        <div className={`mt-3 grid gap-1 overflow-hidden rounded-xl ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {images.slice(0, 4).map((m, i) => (
            <button key={m.url} type="button" onClick={() => setViewer(i)} className="relative block bg-muted" aria-label={`Agrandir la photo ${i + 1}`}>
              <img src={m.url} alt="" loading="lazy" decoding="async" className={`block w-full object-cover ${images.length === 1 ? "max-h-[28rem]" : "aspect-square"}`} />
              {i === 3 && images.length > 4 && (
                <span className="absolute inset-0 grid place-items-center bg-black/50 text-xl font-bold text-white">+{images.length - 4}</span>
              )}
            </button>
          ))}
        </div>
      )}
      {video && (
        <video src={video.url} controls preload="metadata" playsInline className="mt-3 block max-h-[28rem] w-full rounded-xl bg-black" />
      )}
      {viewer !== null && <PhotoViewer images={images.map((m) => m.url)} index={viewer} onClose={() => setViewer(null)} />}
    </article>
  );
}
