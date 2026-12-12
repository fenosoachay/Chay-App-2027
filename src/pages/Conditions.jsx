import React from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import TexteConditions from "@/components/TexteConditions";

// 1.4.17 : page publique des conditions d'utilisation (membres.chay.fr/conditions), même texte qu'à l'inscription.
export default function Conditions() {
  return (
    <div className="min-h-screen bg-background px-5 pb-16 text-foreground" style={{ paddingTop: "max(1.5rem, var(--sa-top, 0px))" }}>
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="mb-4 inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-primary hover:bg-primary/10">
          <ChevronLeft className="h-5 w-5" /> Chay
        </Link>
        <h1 className="mb-5 flex items-center gap-2 font-display text-2xl font-extrabold text-[#0C447C] dark:text-[#6FB3FF]">
          <ShieldCheck className="h-6 w-6" /> Conditions d'utilisation
        </h1>
        <TexteConditions />
      </div>
    </div>
  );
}
