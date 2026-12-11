import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import KaraokeScene from "@/components/media/KaraokeScene";
import { ANIMATIONS_KARAOKE, ANIMATION_DEFAUT } from "@/lib/karaoke";

// 1.4.16 : Admin › Karaoké : choix de l'animation du texte, avec une petite démonstration de chacune.
const DEMO = ["Gloire à Dieu", "au plus haut des cieux", "paix sur la terre", "aux hommes qu'il aime"].map((texte, i) => ({ t: i * 2.6, texte }));
const PERIODE = 2600;

function Demo({ animation, fond }) {
  const [etat, setEtat] = useState({ active: 0, rempli: 0 });
  useEffect(() => {
    // ~16 images par seconde : assez pour le remplissage, léger avec 5 démonstrations à l'écran.
    const debut = performance.now();
    const id = setInterval(() => {
      const ecoule = performance.now() - debut;
      setEtat({ active: Math.floor(ecoule / PERIODE) % DEMO.length, rempli: (ecoule % PERIODE) / PERIODE });
    }, 60);
    return () => clearInterval(id);
  }, []);
  return <KaraokeScene lignes={DEMO} active={etat.active} rempli={etat.rempli} animation={animation} fond={fond} pas={2.2} taille={0.8} className="aspect-square w-full" />;
}

/** valeur "" = « Par défaut » (seulement si `avecDefaut`). */
export default function ChoixAnimationKaraoke({ valeur, onChange, fond, avecDefaut = false, nomDefaut = "" }) {
  const choisi = valeur || (avecDefaut ? "" : ANIMATION_DEFAUT);
  return (
    <div className="space-y-2">
      {avecDefaut && (
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="radio" name="animation-karaoke" checked={choisi === ""} onChange={() => onChange("")} />
          Animation par défaut{nomDefaut ? ` (${nomDefaut})` : ""}
        </label>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {ANIMATIONS_KARAOKE.map((a) => (
          <button key={a.id} type="button" onClick={() => onChange(a.id)} aria-pressed={choisi === a.id} title={a.aide}
            className={`relative rounded-2xl border-2 p-1.5 text-left transition ${choisi === a.id ? "border-primary" : "border-transparent hover:border-border"}`}>
            <Demo animation={a.id} fond={fond} />
            <span className="mt-1 flex items-center gap-1 px-1 text-xs font-bold">
              {choisi === a.id && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}{a.nom}
            </span>
            <span className="block px-1 text-[0.7rem] leading-snug text-foreground/60">{a.aide}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
