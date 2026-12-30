import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Arabesque } from "@/components/Slogan";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cleVue, histoireAMontrer, noterVueLocale } from "@/lib/petiteHistoire";

// Petite histoire (1.3.25) : s'ouvre à l'ouverture de l'app quand les admins en ont publié une que le membre n'a
// pas encore vue. On ne peut la fermer qu'avec « J'ai lu, merci » (pas en touchant à côté) ; ensuite elle ne revient plus.
// 1.4.20 : design « Parchemin doré » (fond beige, jaune doré), différent du Verset du jour ; le cadre clignote
// trois fois à l'ouverture (.chay-histoire, index.css).
// 1.4.35 : « enPause » (espace Messages) : l'histoire attend. Ouvrir un message (depuis une notification par exemple)
// ne bloque plus l'écran ; elle s'affiche dès le retour dans l'app générale.
export default function PetiteHistoirePopup({ user, enPause = false }) {
  const [histoire, setHistoire] = useState(null);
  const [videoIllisible, setVideoIllisible] = useState(false);

  useEffect(() => {
    if (!user?.id) return undefined;
    let vivant = true;
    // Petit délai : l'animation d'ouverture de l'app passe d'abord.
    const t = setTimeout(() => {
      base44.entities.PetiteHistoire.filter({ actif: true }, "-created", 5)
        .then((rows) => { if (vivant) setHistoire(histoireAMontrer(rows, user)); })
        .catch(() => {});
    }, 2500);
    return () => { vivant = false; clearTimeout(t); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!histoire || enPause) return null;

  const ok = () => {
    const id = histoire.id;
    setHistoire(null);
    noterVueLocale(id);
    base44.functions.invoke("histoireVue", { devotional_id: cleVue(id) }).catch(() => {});
  };
  const description = String(histoire.description || "").trim();

  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        className="chay-histoire max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-[1.5rem] p-0 [&>button:last-child]:hidden"
        style={{ background: "#FBF3E2", border: "2px solid #F5C21A", color: "#4A3A12" }}
      >
        <div className="flex max-h-[90vh] flex-col">
          <div className="flex flex-col items-center px-5 pb-1 pt-5 text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#D99A00]">Petite histoire</div>
            <DialogTitle className="mt-2 font-serif text-2xl font-bold leading-tight text-[#3A2E0A]">
              {String(histoire.titre || "").trim() || "Une petite histoire pour toi"}
            </DialogTitle>
            <Arabesque degrade largeur={150} delai={0.3} className="mt-1" />
            <DialogDescription className="sr-only">Petite histoire publiée par l'Église Chay</DialogDescription>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-2 font-serif">
            {histoire.type === "video" && (
              videoIllisible ? (
                <p className="rounded-xl bg-[#F3E4BF] p-4 text-center text-sm">Cette vidéo ne peut pas être lue sur cet appareil.</p>
              ) : (
                <video
                  src={histoire.media_url}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  onError={() => setVideoIllisible(true)}
                  className="max-h-[55vh] w-full rounded-xl bg-black"
                />
              )
            )}
            {histoire.type === "photo" && (
              <img src={histoire.media_url} alt={histoire.titre || "Petite histoire"} className="max-h-[55vh] w-full rounded-xl object-contain" />
            )}
            {histoire.type !== "texte" && description && (
              <p className="selectable mt-3 whitespace-pre-line text-[0.95rem] leading-relaxed">{description}</p>
            )}
            {histoire.type === "texte" && (
              <div className="selectable whitespace-pre-line text-[0.95rem] leading-relaxed">{histoire.texte}</div>
            )}
          </div>

          <div className="border-t border-[#F5C21A]/50 p-4" style={{ paddingBottom: "max(1rem, var(--sa-bottom))" }}>
            <button type="button" onClick={ok} className="w-full rounded-full bg-[#FFC21A] px-6 py-3 text-base font-bold text-[#3A2E0A] shadow-[0_6px_18px_-6px_rgba(255,194,26,.8)] transition active:scale-95">
              J'ai lu, merci
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
