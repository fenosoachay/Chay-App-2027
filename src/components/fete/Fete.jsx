// 1.4.18 — Branchement des annonces fête dans les écrans :
//   <FeteTexte position="haut|bas|connexion" />   texte qui défile, si la fête le prévoit à cet endroit
//   <FeteDecorations lieu="accueil|connexion|partout" />   décorations (zone « fond » : derrière les cartes,
//   « devant » : par-dessus tout ; toujours sans bloquer les touchers)
import React from "react";
import useFete from "@/hooks/useFete";
import { decorationsA, texteA } from "@/lib/fetes";
import DecorationsFete from "@/components/fete/DecorationsFete";
import TexteFete from "@/components/fete/TexteFete";

export function FeteTexte({ position, className = "" }) {
  const fete = useFete();
  if (!texteA(fete, position)) return null;
  return <TexteFete fete={fete} className={className} />;
}

export function FeteDecorations({ lieu }) {
  const fete = useFete();
  const types = decorationsA(fete, lieu === "partout" ? "partout" : lieu);
  if (!fete || !types.length) return null;
  const devant = lieu === "partout" || fete.zone === "devant";
  return (
    <DecorationsFete
      types={types}
      intensite={fete.intensite || "moyenne"}
      vitesse={fete.vitesse_deco || "normale"}
      className={devant ? "fixed inset-0 z-[45] h-full w-full" : "absolute inset-0 z-[1] h-full w-full"}
    />
  );
}
