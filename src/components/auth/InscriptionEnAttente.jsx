// 1.4.20 — Écran affiché tant qu'un admin n'a pas validé l'inscription (users.approbation = "en_attente").
// Le serveur bloque déjà tout le reste (pb_hooks/inscriptions.pb.js) ; ici, un écran clair à la place de l'app.
// Revérifie à chaque retour dans l'app ; « Vérifier maintenant » aussi.
import React, { useEffect, useState } from "react";
import { Hourglass, LogOut, Mail, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import AuthPageBackground from "@/components/auth/AuthPageBackground";
import Slogan, { Arabesque } from "@/components/Slogan";

export default function InscriptionEnAttente() {
  const { user, logout, checkUserAuth } = useAuth();
  const [verif, setVerif] = useState(false);
  const [toujours, setToujours] = useState(false);
  const prenom = String(user?.first_name || "").trim();

  const verifier = async () => {
    setVerif(true);
    setToujours(false);
    try { await checkUserAuth({ enArrierePlan: true }); } finally {
      setVerif(false);
      setToujours(true); // si l'écran est encore là, c'est toujours en attente
    }
  };

  useEffect(() => {
    const retour = () => { if (document.visibilityState === "visible") checkUserAuth({ enArrierePlan: true }); };
    document.addEventListener("visibilitychange", retour);
    return () => document.removeEventListener("visibilitychange", retour);
  }, [checkUserAuth]);

  return (
    <AuthPageBackground className="flex flex-col items-center justify-center p-4">
      <div className="relative z-10 w-full max-w-md text-center" style={{ paddingTop: "var(--sa-top)" }}>
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#FFC21A]/15 text-[#FFC21A] ring-1 ring-[#FFC21A]/40">
          <Hourglass className="h-9 w-9 chay-sablier" />
        </div>
        <h1 className="mt-6 font-display text-2xl font-extrabold">
          {prenom ? `Merci ${prenom} !` : "Merci !"}
        </h1>
        <p className="mt-2 text-base font-semibold">Votre inscription est bien reçue.</p>
        <div className="flex justify-center"><Arabesque degrade largeur={150} delai={0.2} className="mt-3" /></div>
        <div className="mt-4 rounded-2xl border border-[#FFC21A]/30 bg-[#FFC21A]/10 p-5 text-left">
          <p className="text-[0.95rem] leading-relaxed">
            L'équipe de l'Église Chay va vérifier votre inscription. Dès qu'elle sera validée, vous pourrez utiliser
            toute l'application.
          </p>
          <p className="mt-3 flex items-start gap-2 text-sm text-foreground/75">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#FFC21A]" />
            Vous recevrez un e-mail{user?.email ? ` à ${user.email}` : ""} dès que la décision sera prise.
          </p>
        </div>
        {toujours && <p className="mt-4 text-sm text-foreground/70" role="status">Toujours en attente de validation. Merci pour votre patience.</p>}
        <button
          type="button"
          onClick={verifier}
          disabled={verif}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFC21A] px-6 py-3 text-base font-bold text-[#3A2E0A] transition active:scale-95 disabled:opacity-70"
        >
          <RefreshCw className={`h-4 w-4 ${verif ? "animate-spin" : ""}`} /> Vérifier maintenant
        </button>
        <button
          type="button"
          onClick={() => logout()}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-semibold text-foreground/80"
        >
          <LogOut className="h-4 w-4" /> Se déconnecter
        </button>
        <div className="mt-8 flex justify-center"><Slogan taille={26} delai={0.6} /></div>
      </div>
    </AuthPageBackground>
  );
}
