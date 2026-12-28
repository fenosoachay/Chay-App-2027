// 1.4.33 — Barre du bas de l'espace Messages (à part du reste de l'appli) : Discussions, Appels, Contacts, Réglages.
// Elle remplace la barre de l'appli sur ces pages (src/components/Layout.jsx) ; la flèche retour en haut ramène
// à la page de l'appli d'où l'on venait.
import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { MessageCircle, Phone, Contact, Settings } from "lucide-react";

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
      <div data-barre-icones className="mx-auto max-w-md flex items-center justify-around rounded-full border border-border bg-background/90 backdrop-blur-xl px-1.5 py-1 glow-soft">
        {ONGLETS_MESSAGES.map((o) => {
          const Icone = o.icon;
          const actif = o.exact ? pathname === o.to : pathname.startsWith(o.to);
          return (
            <NavLink key={o.to} to={o.to} end={o.exact} aria-label={o.label} className="relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full px-1 py-1">
              <span className={`grid h-8 w-8 place-items-center rounded-full transition-all ${actif ? "brand-gradient text-white shadow-sm" : "text-foreground/55"}`}>
                <Icone className="h-[18px] w-[18px]" strokeWidth={actif ? 2.5 : 2} />
              </span>
              <span className={`truncate text-[0.625rem] font-bold ${actif ? "text-foreground" : "text-foreground/55"}`}>{o.label}</span>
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
