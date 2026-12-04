import React, { useState } from "react";
import DOMPurify from "dompurify";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useBackHandler } from "@/hooks/useBackHandler";
import { lignesVides } from "@/components/media/TexteRiche";
import { decouperTitre } from "@/lib/pagesEglise";
import "./eglise.css";

// 1.4.13 : cadre commun des pages de l'Église (Histoire, Vision, But, Confession de foi, En service), dessiné
// comme le site chay.fr : fond nuit (mode sombre) ou crème (mode clair), surtitre entre deux traits dorés,
// grand titre avec un dégradé, introduction en italique.
const ETOILES = [[82, 9, 1], [8, 34, 0.6], [92, 52, 0.5], [14, 78, 0.7]];

export default function PageEglise({ surtitre, titre, intro, children }) {
  const [avant, degrade, apres] = decouperTitre(titre);
  return (
    <div className="eglise">
      <div className="eglise-fond" aria-hidden="true">
        {ETOILES.map(([x, y, o]) => <span key={`${x}-${y}`} className="eglise-etoile" style={{ left: `${x}%`, top: `${y}%`, opacity: o }} />)}
      </div>
      <div className="eglise-col" style={{ paddingTop: "0.6rem" }}>
        {surtitre && <p className="eglise-surtitre">{surtitre}</p>}
        <h1 className="eglise-titre">{avant}<span className="eglise-degrade">{degrade}</span>{apres}</h1>
        {intro && <p className="eglise-intro">{intro}</p>}
        {children}
      </div>
    </div>
  );
}

const ressembleHtml = (s) => /<[a-z][^>]*>/i.test(s || "");

/** Texte riche de l'admin, mis en page comme « À propos » du site (chapitres numérotés, lettrine, citations). */
export function TexteEglise({ html }) {
  if (!html) return null;
  if (!ressembleHtml(html)) return <div className="eglise-texte whitespace-pre-wrap">{html}</div>;
  return <div className="eglise-texte" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(lignesVides(html)) }} />;
}

/** Photos de la page (agrandies au toucher). */
export function PhotosEglise({ photos }) {
  const [photo, setPhoto] = useState(null);
  useBackHandler(photo !== null, () => setPhoto(null));
  if (!photos?.length) return null;
  return (
    <section className="eglise-photos" aria-label="Photos">
      {photos.map((url, i) => (
        <button key={`${url}-${i}`} type="button" onClick={() => setPhoto(i)} className="eglise-photo" aria-label={`Agrandir la photo ${i + 1}`}>
          <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
        </button>
      ))}
      <Dialog open={photo !== null} onOpenChange={(v) => !v && setPhoto(null)}>
        <DialogContent className="max-w-3xl p-2">
          <DialogTitle className="sr-only">Photo {photo !== null ? photo + 1 : ""} sur {photos.length}</DialogTitle>
          {photo !== null && <img src={photos[photo]} alt="" className="max-h-[75vh] w-full rounded-lg object-contain" />}
          {photos.length > 1 && (
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setPhoto((i) => (i - 1 + photos.length) % photos.length)} className="grid h-11 w-11 place-items-center rounded-full border border-border" aria-label="Photo précédente">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="text-sm text-foreground/60">{photo + 1} / {photos.length}</span>
              <button type="button" onClick={() => setPhoto((i) => (i + 1) % photos.length)} className="grid h-11 w-11 place-items-center rounded-full border border-border" aria-label="Photo suivante">
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Attente et page vide, dans le même cadre. */
export function AttenteEglise() {
  return <div className="mt-10 flex justify-center"><span className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--eg-or)] border-t-transparent" aria-label="Chargement" /></div>;
}
export function VideEglise({ children }) {
  return <p className="eglise-intro" style={{ marginTop: "2rem" }}>{children}</p>;
}
