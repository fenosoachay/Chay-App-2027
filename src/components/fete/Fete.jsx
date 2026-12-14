// 1.4.18 — Branchement des annonces fête dans les écrans :
//   <FeteTexte position="haut|bas|connexion" />   texte qui défile, si la fête le prévoit à cet endroit
//   <FeteDecorations lieu="accueil|connexion|partout" />   décorations (zone « fond » : derrière les cartes,
//   « devant » : par-dessus tout ; toujours sans bloquer les touchers)
import React from "react";
import useFete from "@/hooks/useFete";
import { decorationsA, texteA } from "@/lib/fetes";
import DecorationsFete from "@/components/fete/DecorationsFete";
import TexteFete from "@/components/fete/TexteFete";

/** 1.4.20 — Hauteur (px) occupée en haut par une guirlande ou des boules suspendues, pour ne pas cacher le texte. */
function hauteurSuspendue(types) {
  if (types.includes("boules")) return 50;
  if (types.includes("guirlande")) return 34;
  return 0;
}

export function FeteTexte({ position, className = "" }) {
  const fete = useFete();
  if (!texteA(fete, position)) return null;
  const lieu = position === "connexion" ? "connexion" : "accueil";
  const decale = position === "haut" || position === "connexion" ? hauteurSuspendue(decorationsA(fete, lieu)) : 0;
  return <TexteFete fete={fete} className={className} style={decale ? { marginTop: decale } : undefined} />;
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
