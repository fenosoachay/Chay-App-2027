// 1.4.33 — Barre du bas de l'espace Messages (à part du reste de l'appli) : Discussions, Appels, Contacts, Réglages.
// Elle remplace la barre de l'appli sur ces pages (src/components/Layout.jsx) ; la flèche retour en haut ramène
// à la page de l'appli d'où l'on venait.
import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronLeft, MessageCircle, Phone, Contact, Settings } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";

export const ONGLETS_MESSAGES = [
  { to: "/messages", label: "Discussions", icon: MessageCircle, exact: true },
  { to: "/appels", label: "Appels", icon: Phone },
  { to: "/messages/contacts", label: "Contacts", icon: Contact },
  { to: "/messages/reglages", label: "Réglages", icon: Settings },
];

/** Page de l'espace Messages ? */
export const estEspaceMessages = (chemin) => chemin === "/messages" || chemin.startsWith("/messages/") || chemin === "/appels";

export default function BarreMessages({ nonLus = 0 }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Messages" className="fixed bottom-0 inset-x-0 z-40 bg-background px-3" style={{ paddingBottom: "var(--sa-bottom)" }}>
      {/* 1.4.37 : data-rangee-fixe et non data-barre-icones (qui réduisait chaque onglet à un carré et cachait les libellés). */}
      <div data-rangee-fixe className="mx-auto max-w-md flex flex-nowrap items-center justify-around rounded-full border border-border bg-background/90 backdrop-blur-xl px-1.5 py-1 glow-soft">
        {ONGLETS_MESSAGES.map((o) => {
          const Icone = o.icon;
          const actif = o.exact ? pathname === o.to : pathname.startsWith(o.to);
          return (
            <NavLink key={o.to} to={o.to} end={o.exact} aria-label={o.label} className="relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full px-1 py-1">
              <span className={`grid h-8 w-8 place-items-center rounded-full transition-all ${actif ? "brand-gradient text-white shadow-sm" : "text-foreground/55"}`}>
                <Icone className="h-[18px] w-[18px]" strokeWidth={actif ? 2.5 : 2} />
              </span>
              {/* Libellé sur une ligne, plafonné (grande police : reste lisible sans déborder). */}
              <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontSize: "min(0.625rem, 11px)" }} className={`max-w-full font-bold ${actif ? "text-foreground" : "text-foreground/55"}`}>{o.label}</span>
              {o.to === "/messages" && nonLus > 0 && (
                <span className="absolute right-[18%] top-0 min-w-[15px] h-[15px] px-0.5 grid place-items-center rounded-full bg-primary text-primary-foreground text-[0.625rem] font-bold border-2 border-background">
                  {nonLus > 99 ? "99+" : nonLus}
                </span>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * 1.4.33 — En-tête de l'espace ChayChat (téléphone et ordinateur) : flèche retour vers l'appli, logo et
 * « ChayChat » ; rien d'autre (les menus de l'appli sont cachés tant qu'on est dans ChayChat).
 */
export function EnteteMessages({ onRetour, styleHaut }) {
  return (
    <header className="sticky top-0 z-40 bg-background/80 px-4 backdrop-blur-xl md:px-6" style={styleHaut}>
      <div className="mx-auto flex max-w-6xl items-center gap-2 py-1.5 md:py-3">
        <button type="button" onClick={onRetour} aria-label="Retour à l'appli" className="grid h-11 w-11 place-items-center rounded-full border border-border hover:bg-muted transition">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <BrandLogo className="h-8 w-8" />
        <span className="font-display text-xl font-extrabold brand-gradient-text">ChayChat</span>
      </div>
    </header>
  );
}
