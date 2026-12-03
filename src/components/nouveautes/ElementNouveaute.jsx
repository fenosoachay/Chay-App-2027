import React from "react";
import { BookOpen, Gamepad2, Home, MessageCircle, PlayCircle, Smartphone, Smile } from "lucide-react";
import { CATEGORIES } from "@/lib/nouveautes";

// 1.4.12 : une nouveauté (icône de sa catégorie, nom de la catégorie, titre et explication).
const ICONES = { bible: BookOpen, messages: MessageCircle, multimedia: PlayCircle, jeux: Gamepad2, enfants: Smile, accueil: Home, application: Smartphone };

export default function ElementNouveaute({ item, compact = false }) {
  const cat = CATEGORIES[item.cat] || CATEGORIES.application;
  const Icone = ICONES[item.cat] || Smartphone;
  if (compact) {
    return (
      <li className="flex items-start gap-2.5 py-1.5">
        <span className={`mt-px grid h-6 w-6 shrink-0 place-items-center rounded-[8px] ${cat.teinte}`}>
          <Icone className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="min-w-0 text-[0.8rem] leading-snug">
          <span className="font-bold text-foreground">{item.titre}</span>
          {item.texte && <span className="block text-foreground/60">{item.texte}</span>}
        </span>
      </li>
    );
  }
  return (
    <li className="flex items-start gap-3 border-b border-border/60 py-3 last:border-0">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[12px] ${cat.teinte}`}>
        <Icone className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className={`mb-0.5 inline-block rounded-full px-2 py-px text-[0.6rem] font-black uppercase tracking-wider ${cat.teinte}`}>{cat.nom}</span>
        <span className="block text-sm font-extrabold leading-snug text-foreground">{item.titre}</span>
        {item.texte && <span className="mt-0.5 block text-xs leading-snug text-foreground/60">{item.texte}</span>}
      </span>
    </li>
  );
}
