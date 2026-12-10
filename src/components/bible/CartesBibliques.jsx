import React from "react";
import { ChevronLeft, Map as MapIcon } from "lucide-react";

// 1.4.16 : Bible › Cartes bibliques. En attendant le contenu (cartes en photos ou PDF ajoutées par les admins),
// la page annonce la section.
export default function CartesBibliques({ onBack }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-4 md:px-8 md:py-10">
      <div className="mb-4 flex items-center gap-2">
        <button onClick={onBack} className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-primary hover:bg-primary/10">
          <ChevronLeft className="h-5 w-5" /> Retour
        </button>
      </div>
      <section className="mx-auto mt-6 max-w-md rounded-3xl border border-indigo-500/25 bg-indigo-500/10 px-6 py-10 text-center backdrop-blur-md">
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
          <MapIcon className="h-8 w-8" />
        </div>
        <h1 className="font-[Poppins] text-xl font-bold text-foreground">Cartes bibliques</h1>
        <p className="mt-2 text-sm leading-relaxed text-foreground/70">
          Cette section sera prochainement mise à votre disposition. Vous y découvrirez les cartes des terres et des voyages de la Bible.
        </p>
        <span className="mt-5 inline-block rounded-full border border-indigo-500/40 px-3 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-300">Disponible prochainement</span>
      </section>
    </main>
  );
}
