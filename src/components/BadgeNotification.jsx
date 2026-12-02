import React from "react";
import { BellRing } from "lucide-react";

// Décembre 2026 : en haut d'une fenêtre ouverte depuis une notification, « Voici le contenu de la notification »
// en or, qui clignote vite quelques secondes pour attirer l'œil tout de suite, puis reste allumé (index.css).
export default function BadgeNotification({ className = "" }) {
  return (
    <span className={`chay-badge-notif inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[0.75rem] font-extrabold uppercase tracking-wide ${className}`}>
      <BellRing className="h-3.5 w-3.5" aria-hidden="true" /> Voici le contenu de la notification
    </span>
  );
}
