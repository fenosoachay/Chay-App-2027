import React, { useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { VERSION_ACTUELLE, comparerVersions, historique } from "@/lib/nouveautes";
import { useAuth } from "@/lib/AuthContext";
import ElementNouveaute from "@/components/nouveautes/ElementNouveaute";

// 1.4.12 : bouton « Découvrez » (Paramètres › À propos et Accès rapide › À propos) et l'historique des nouveautés :
// une frise, la version la plus récente en haut ; les deux plus récentes ouvertes, les autres au toucher.
export function BoutonDecouvrez({ className = "" }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOuvert(true); }}
        className={`inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#4A6CFE] to-[#FF57B2] px-3.5 py-2 text-[0.8rem] font-black text-white shadow-sm ${className}`}
      >
        <Sparkles className="h-4 w-4" aria-hidden="true" /> Découvrez
      </button>
      <Decouvrez open={ouvert} onOpenChange={setOuvert} />
    </>
  );
}

function Version({ v, actuelle, ouverte, onBasculer }) {
  const n = v.items.length;
  return (
    <li className="relative pb-3 pl-6">
      <span
        aria-hidden="true"
        className={`absolute left-0 top-[5px] h-3.5 w-3.5 rounded-full border-[3px] bg-background ${actuelle ? "border-[#9B5CF6]" : "border-[#cfc6e6] dark:border-white/25"}`}
      />
      <button type="button" onClick={onBasculer} aria-expanded={ouverte} className="flex w-full items-center justify-between gap-2 text-left">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-[0.95rem] font-black text-foreground">Version {v.version}</span>
          {actuelle && <span className="rounded-full bg-[#9B5CF6] px-2 py-px text-[0.6rem] font-black text-white">VOTRE VERSION</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[0.72rem] text-foreground/50">
          {v.date || `${n} nouveauté${n > 1 ? "s" : ""}`}
          <ChevronDown className={`h-4 w-4 transition-transform ${ouverte ? "rotate-180" : ""}`} aria-hidden="true" />
        </span>
      </button>
      {ouverte && (
        <ul className="mt-1.5 rounded-[16px] border border-border bg-card px-3 py-1.5">
          {v.items.map((it, i) => <ElementNouveaute key={i} item={it} compact />)}
        </ul>
      )}
    </li>
  );
}

export default function Decouvrez({ open, onOpenChange, versionInstallee = VERSION_ACTUELLE }) {
  const { user } = useAuth();
  const liste = historique(undefined, user?.role === "admin").filter((v) => comparerVersions(v.version, versionInstallee) <= 0); // 1.4.24
  const [ouvertes, setOuvertes] = useState(() => new Set(liste.slice(0, 2).map((v) => v.version)));
  const basculer = (version) => setOuvertes((s) => {
    const n = new Set(s);
    if (n.has(version)) n.delete(version); else n.add(version);
    return n;
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto rounded-[24px] p-5">
        <DialogTitle className="font-display text-2xl font-extrabold">Les nouveautés</DialogTitle>
        <p className="-mt-2 text-xs text-foreground/60">Tout ce qui a changé pour vous, version par version.</p>
        <ol className="relative mt-1">
          <span aria-hidden="true" className="absolute bottom-3 left-[6px] top-2 w-0.5 bg-gradient-to-b from-[#9B5CF6] to-[#e3dcf3] dark:to-white/10" />
          {liste.map((v, i) => (
            <Version key={v.version} v={v} actuelle={i === 0} ouverte={ouvertes.has(v.version)} onBasculer={() => basculer(v.version)} />
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
