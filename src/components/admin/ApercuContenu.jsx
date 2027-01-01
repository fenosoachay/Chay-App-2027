// 1.4.37 : aperçu d'un contenu dans le panneau admin : vignette à gauche de la ligne + fenêtre « Aperçu » où l'on
// regarde la vidéo, écoute la musique ou la prédication, voit la photo, lit la vidéo YouTube ou ouvre le fichier.
import React, { useState } from "react";
import { Eye, FileText, Film, Headphones, Image as ImageIcon, Youtube } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { apercuMedia } from "@/lib/apercuAdmin";
import { Capacitor } from "@capacitor/core";
import { lecteurYoutube, YOUTUBE_REFERRER_POLICY } from "@/lib/youtubeEmbed";
import { openExternal } from "@/lib/openExternal";
import { PB_PUBLIC_APP_URL } from "@/api/backendConfig";

const ICONES = { video: Film, audio: Headphones, youtube: Youtube, image: ImageIcon, fichier: FileText };

/** Vignette (avecVignette) ou bouton œil : les deux ouvrent l'aperçu ; rien si l'élément n'a pas de média. */
export function VignetteApercu({ item, fields, titre, avecVignette = true }) {
  const [ouvert, setOuvert] = useState(false);
  const a = apercuMedia(item, fields);
  if (!a) return null;
  const Icone = ICONES[a.genre] || Eye;
  return (
    <>
      {avecVignette && (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={`Aperçu de ${titre || "ce contenu"}`}
          className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-muted ring-1 ring-border"
        >
          {a.affiche ? <img src={a.affiche} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Icone className="h-5 w-5 text-foreground/50" />}
          {(a.genre === "video" || a.genre === "youtube" || a.genre === "audio") && (
            <span className="absolute bottom-0.5 right-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white"><Icone className="h-3 w-3" /></span>
          )}
        </button>
      )}
      {!avecVignette && <button
        type="button"
        onClick={() => setOuvert(true)}
        onPointerDown={(e) => e.stopPropagation()}
        className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted shrink-0"
        title="Aperçu"
        aria-label={`Aperçu de ${titre || "ce contenu"}`}
      >
        <Eye className="h-4 w-4" />
      </button>}
      {ouvert && <FenetreApercu apercu={a} titre={titre} onFermer={() => setOuvert(false)} />}
    </>
  );
}

function FenetreApercu({ apercu: a, titre, onFermer }) {
  // Comme le lecteur de l'appli : iframe directe sur le site, page relais (membres.chay.fr) dans l'APK Android.
  const lecteur = lecteurYoutube({ platform: Capacitor.getPlatform(), pageOrigin: typeof window !== "undefined" ? window.location.origin : "", relaisBase: PB_PUBLIC_APP_URL });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer(); }}>
      <DialogContent className="max-w-2xl p-4 sm:p-5">
        <DialogTitle className="pr-8 text-base font-extrabold break-words">{titre || "Aperçu"}</DialogTitle>
        <DialogDescription className="sr-only">Aperçu du contenu</DialogDescription>
        {a.genre === "video" && (
          <video src={a.src} poster={a.affiche || undefined} controls playsInline preload="metadata" className="max-h-[70dvh] w-full rounded-xl bg-black" />
        )}
        {a.genre === "audio" && (
          <div className="space-y-3">
            {a.affiche && <img src={a.affiche} alt="" className="mx-auto max-h-56 rounded-xl object-contain" />}
            <audio src={a.src} controls preload="metadata" className="w-full" />
          </div>
        )}
        {a.genre === "image" && <img src={a.src} alt={titre || ""} className="max-h-[70dvh] w-full rounded-xl object-contain" />}
        {a.genre === "youtube" && (
          <div className="space-y-2">
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
              <iframe
                title={titre || "YouTube"}
                src={lecteur.url(a.src) || undefined}
                referrerPolicy={YOUTUBE_REFERRER_POLICY}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
            <button type="button" onClick={() => openExternal(`https://www.youtube.com/watch?v=${a.src}`)} className="text-sm font-bold text-primary underline">Ouvrir dans YouTube</button>
          </div>
        )}
        {a.genre === "fichier" && (
          <div className="space-y-3">
            {a.affiche && <img src={a.affiche} alt="" className="mx-auto max-h-56 rounded-xl object-contain" />}
            <a href={a.src} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-primary-foreground">
              <FileText className="h-4 w-4" /> Ouvrir {a.nom || "le fichier"}
            </a>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
