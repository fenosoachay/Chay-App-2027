// Clé de page d'AnimatedOutlet : une page est remontée (et animée) quand sa clé change.
// Sur l'accueil, les paramètres d'une notification (verset, annonce, contenu) n'en font pas partie : les ouvrir
// puis les retirer de l'adresse ne doit pas remonter l'accueil (la fenêtre clignotait).
const PARAMS_ACCUEIL = ["verset", "annonce", "contenu", "coeur"];

export function clePage(pathname, search = "") {
  if (pathname !== "/") return pathname + search;
  const p = new URLSearchParams(search);
  PARAMS_ACCUEIL.forEach((k) => p.delete(k));
  const reste = p.toString();
  return reste ? `/?${reste}` : "/";
}
