import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Music2, X } from "lucide-react";
import { useBackHandler } from "@/hooks/useBackHandler";
import TexteRiche from "@/components/media/TexteRiche";
import AccordsParole from "@/components/media/AccordsParole";
import LecteurParole from "@/components/media/LecteurParole";
import { couleurChant } from "@/lib/chants";

// 1.4.18 : « Les chants », lus comme des stories : barre de progression en haut, on glisse (ou flèches, ou
// télécommande) pour passer au chant suivant, gros bouton « Suivant » en bas. Quand la musique d'un chant se
// termine, on passe tout seul au suivant et sa musique démarre : personne n'a à chercher la chanson suivante.
const CLE_NOTES = "chay_paroles_notes";
const lireNotes = () => { try { return localStorage.getItem(CLE_NOTES) === "1"; } catch { return false; } };
// « Tout voir » : la chanson entière tient dans l'écran (texte réduit, jusqu'à la moitié), retenu sur ce téléphone.
const CLE_ENTIER = "chay_chants_entier";
const lireEntier = () => { try { return localStorage.getItem(CLE_ENTIER) !== "0"; } catch { return true; } };

export default function ChantsStories({ chants, depart = 0, onClose }) {
  const [i, setI] = useState(depart);
  const [enchainer, setEnchainer] = useState(false); // la musique du chant précédent s'est finie : lancer la suivante
  const [notes, setNotes] = useState(lireNotes);
  const zone = useRef(null);
  const contenu = useRef(null);
  const [entier, setEntier] = useState(lireEntier);
  const [echelle, setEchelle] = useState(1);
  const toucher = useRef(null);
  useBackHandler(true, onClose);

  const n = chants.length;
  const chant = chants[i];
  const suivant = chants[i + 1];
  const aller = (k, auto = false) => {
    if (k < 0 || k >= n) return;
    setEnchainer(auto);
    setI(k);
  };
  useEffect(() => { zone.current?.scrollTo({ top: 0 }); }, [i]);
  // Mesure à taille normale, puis réduit juste assez pour que toute la chanson soit visible.
  useLayoutEffect(() => {
    const ajuster = () => {
      const z = zone.current;
      const c = contenu.current;
      if (!z || !c) return;
      if (!entier) { setEchelle(1); return; }
      const avant = c.style.zoom;
      c.style.zoom = "1";
      const h = c.scrollHeight;
      const dispo = z.clientHeight - 24;
      c.style.zoom = avant;
      setEchelle(h > dispo ? Math.max(0.5, dispo / h) : 1);
    };
    ajuster();
    window.addEventListener("resize", ajuster);
    return () => window.removeEventListener("resize", ajuster);
  }, [i, entier, notes]);
  useEffect(() => {
    const touche = (e) => {
      if (e.key === "ArrowRight") aller(i + 1);
      else if (e.key === "ArrowLeft") aller(i - 1);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!chant) return null;
  const p = chant.parole;
  const aNotes = Boolean(String(p.accords || "").trim());
  const voirNotes = aNotes && notes;
  const basculerNotes = () => {
    const v = !notes;
    setNotes(v);
    try { localStorage.setItem(CLE_NOTES, v ? "1" : "0"); } catch { /* ce téléphone seulement */ }
  };

  // Glisser à gauche / à droite (un défilement vertical des paroles ne compte pas).
  const debut = (e) => { const t = e.touches[0]; toucher.current = { x: t.clientX, y: t.clientY }; };
  const fin = (e) => {
    const d = toucher.current;
    toucher.current = null;
    if (!d) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - d.x;
    const dy = t.clientY - d.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) aller(dx < 0 ? i + 1 : i - 1);
  };

  // 1.4.18 : affiché directement dans la page (portail) : l'animation de l'accueil (transform) enfermait l'écran des
  // chants dans la carte de la réunion ; il prend maintenant tout l'écran et montre la chanson en entier.
  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col bg-background text-foreground" role="dialog" aria-label="Les chants">
      <div className="px-3" style={{ paddingTop: "max(0.6rem, var(--sa-top, 0px))" }}>
        <div className="flex gap-1" aria-hidden="true">
          {chants.map((c, k) => (
            <span key={c.id} className="h-1 flex-1 rounded-full transition-colors" style={{ background: k <= i ? couleurChant(i) : "hsl(var(--muted))" }} />
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hover:bg-muted" aria-label="Fermer les chants">
            <X className="h-5 w-5" />
          </button>
          <p className="min-w-0 flex-1 text-sm font-semibold text-foreground/60">Chant {i + 1} sur {n}</p>
          {aNotes && (
            <button type="button" onClick={basculerNotes} aria-pressed={voirNotes} title="Notes pour les musiciens"
              aria-label={voirNotes ? "Masquer les notes des musiciens" : "Afficher les notes des musiciens"}
              className={`grid h-10 w-10 place-items-center rounded-full transition ${voirNotes ? "bg-[#f5b93a] text-[#1a1206]" : "bg-muted text-foreground/45"}`}>
              <Music2 className="h-5 w-5" />
            </button>
          )}
          <button type="button" onClick={() => { const v = !entier; setEntier(v); try { localStorage.setItem(CLE_ENTIER, v ? "1" : "0"); } catch { /* ignoré */ } }}
            aria-pressed={entier} title={entier ? "Texte en grand (faire défiler)" : "Voir toute la chanson"}
            aria-label={entier ? "Texte en grand" : "Voir toute la chanson"}
            className={`grid h-10 w-10 place-items-center rounded-full transition ${entier ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/60"}`}>
            {entier ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
          {p.musique_id && (
            <LecteurParole key={chant.id} musiqueId={p.musique_id} titreParole={p.title} lancer={enchainer}
              onFin={suivant ? () => aller(i + 1, true) : undefined} />
          )}
        </div>
      </div>

      <div ref={zone} onTouchStart={debut} onTouchEnd={fin} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-2">
        <div ref={contenu} className="mx-auto max-w-2xl" style={echelle < 1 ? { zoom: echelle } : undefined}>
          <h2 className="font-display text-3xl font-extrabold leading-tight" style={{ color: couleurChant(i) }}>{p.title || "Sans titre"}</h2>
          <div className="my-4 h-px bg-border" />
          {voirNotes ? <AccordsParole texte={p} /> : p.body ? <TexteRiche html={p.body} /> : (
            <p className="text-sm italic text-foreground/50">Ce chant n'a pas encore de paroles.</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-border px-3 py-3" style={{ paddingBottom: "max(0.75rem, var(--sa-bottom, 0px))" }}>
        <button type="button" onClick={() => aller(i - 1)} disabled={i === 0} aria-label="Chant précédent"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" />
        </button>
        {suivant ? (
          <button type="button" onClick={() => aller(i + 1)} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-white" style={{ background: couleurChant(i + 1) }}>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold opacity-85">Chant suivant · {i + 2}</span>
              <span className="block truncate font-display text-base font-extrabold">{suivant.parole.title}</span>
            </span>
            <ChevronRight className="h-6 w-6 shrink-0" />
          </button>
        ) : (
          <button type="button" onClick={onClose} className="flex-1 rounded-2xl bg-muted px-4 py-3.5 font-bold">C'était le dernier chant · Fermer</button>
        )}
      </div>
    </div>,
    document.body,
  );
}
