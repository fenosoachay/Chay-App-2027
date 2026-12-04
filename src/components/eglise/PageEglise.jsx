import React, { useEffect, useRef, useState } from "react";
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
// Petites boules dorées qui flottent et scintillent : [x %, y %, taille px, opacité, durée s, déplacement px].
// Animées en JS (WAAPI) : elles bougent aussi quand le téléphone réduit les animations.
const ETOILES = [
  [82, 9, 5, 1, 7, 26], [8, 34, 4, 0.6, 9, 34], [92, 52, 5, 0.55, 8, 30], [14, 78, 4, 0.7, 10, 38],
  [46, 22, 3, 0.5, 11, 22], [64, 68, 4, 0.6, 9.5, 32], [30, 58, 3, 0.45, 12, 28], [74, 88, 5, 0.65, 8.5, 36],
  [55, 42, 3, 0.4, 13, 24], [22, 14, 3, 0.5, 10.5, 30],
];

function useEtoilesAnimees(ref) {
  useEffect(() => {
    const boules = [...(ref.current?.querySelectorAll(".eglise-etoile") || [])];
    const anims = boules.map((el, i) => {
      if (!el.animate) return null;
      const [, , , o, duree, d] = ETOILES[i];
      const sens = i % 2 ? -1 : 1;
      return el.animate([
        { transform: "translate(0, 0) scale(1)", opacity: o },
        { transform: `translate(${sens * d * 0.6}px, ${-d}px) scale(1.35)`, opacity: Math.min(1, o + 0.35), offset: 0.35 },
        { transform: `translate(${-sens * d * 0.4}px, ${-d * 0.4}px) scale(0.8)`, opacity: o * 0.35, offset: 0.7 },
        { transform: "translate(0, 0) scale(1)", opacity: o },
      ], { duration: duree * 1000, iterations: Infinity, easing: "ease-in-out", delay: -i * 900 });
    });
    return () => anims.forEach((a) => a?.cancel());
  }, [ref]);
}

export default function PageEglise({ surtitre, titre, intro, children }) {
  const [avant, degrade, apres] = decouperTitre(titre);
  const fond = useRef(null);
  useEtoilesAnimees(fond);
  return (
    <div className="eglise">
      <div ref={fond} className="eglise-fond" aria-hidden="true">
        {ETOILES.map(([x, y, t, o]) => <span key={`${x}-${y}`} className="eglise-etoile" style={{ left: `${x}%`, top: `${y}%`, width: t, height: t, opacity: o }} />)}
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
