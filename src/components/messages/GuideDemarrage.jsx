import React from "react";
import { BookOpen, Gamepad2, Home, PlayCircle, Settings, Users } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

// 1.4.9 : guide de démarrage (ouvert depuis le message de bienvenue) : un tour rapide des 6 parties de l'appli.
const ETAPES = [
  { Icone: Home, teinte: "#7c9bff", titre: "Accueil", texte: "Le verset du jour, la prochaine réunion de l'église et les nouveautés." },
  { Icone: BookOpen, teinte: "#E0A92E", titre: "Bible", texte: "En français et en malgache, même hors ligne. Choisissez le chapitre puis le verset, surlignez, prenez des notes, écoutez Proverbes, Ecclésiaste et Hébreux." },
  { Icone: PlayCircle, teinte: "#FF57B2", titre: "Multimédia", texte: "La louange, les prédications, les films, les articles, la radio et vos playlists." },
  { Icone: Users, teinte: "#2fbf9f", titre: "Communauté et messages", texte: "Les publications de l'église, les requêtes de prière, et les messages privés avec les autres membres (bouton ✏️ pour écrire à quelqu'un)." },
  { Icone: Gamepad2, teinte: "#a77bff", titre: "Jeux", texte: "Quiz bibliques, la vie de David, énigmes et mots croisés : apprenez en jouant." },
  { Icone: Settings, teinte: "#8aa0b8", titre: "Paramètres", texte: "Votre profil, les notifications, le thème clair ou sombre, la taille du texte, et l'aide en cas de problème." },
];

export default function GuideDemarrage({ open, onOpenChange }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="z-[70] max-h-[90vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-xl font-extrabold">Guide de démarrage</DrawerTitle>
          <DrawerDescription>L'application de l'Église Chay en 6 étapes.</DrawerDescription>
        </DrawerHeader>
        <ol className="overflow-y-auto overscroll-contain px-4 pb-8">
          {ETAPES.map(({ Icone, teinte, titre, texte }, i) => (
            <li key={titre} className="relative flex gap-3 pb-5 last:pb-0">
              {i < ETAPES.length - 1 && <span aria-hidden="true" className="absolute left-[19px] top-11 bottom-0 w-px bg-border" />}
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: `${teinte}2e`, color: teinte }}>
                <Icone className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 pt-0.5">
                <span className="block text-[15px] font-extrabold">{i + 1}. {titre}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-foreground/70">{texte}</span>
              </span>
            </li>
          ))}
        </ol>
      </DrawerContent>
    </Drawer>
  );
}
