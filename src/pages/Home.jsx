import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import PullToRefresh from "@/components/PullToRefresh";
import NouveauteWidget from "@/components/home/NouveauteWidget";
import QuestionLogiqueSection from "@/components/home/QuestionLogiqueSection";
import QuickAccess from "@/components/home/QuickAccess";
import LocalBibleAccess from "@/components/home/LocalBibleAccess";
import AuthButtons from "@/components/home/AuthButtons";
import ProchaineReunionSection from "@/components/home/ProchaineReunionSection";
import VersetDuJourSection from "@/components/home/VersetDuJourSection";
import CoupDeCoeurSection from "@/components/home/CoupDeCoeurSection";
import HomeSocialLinks from "@/components/home/HomeSocialLinks";
import RequestsSection from "@/components/home/RequestsSection";
import CibleNotificationAccueil from "@/components/home/CibleNotificationAccueil";
import DirectYoutubeBanniere from "@/components/home/DirectYoutubeBanniere";

export default function Home() {
  // 1.4.9 : « /#reunions » (bouton du message de bienvenue) descend jusqu'aux prochaines réunions,
  // une fois la section chargée (quelques essais, sans bloquer).
  // 1.4.15 : « /?question=1 » (notification de la question logique du jour) descend jusqu'à la question.
  const { hash, search, key: cleLieu } = useLocation();
  const cibleId = hash === "#reunions" ? "reunions" : /[?&]question=/.test(search) ? "question-logique" : null;
  useEffect(() => {
    if (!cibleId) return undefined;
    let essais = 0;
    const t = setInterval(() => {
      const el = document.getElementById(cibleId);
      if (el || ++essais > 20) {
        clearInterval(t);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
        // 1.4.15 : la partie visée clignote 3 fois (halo doré, en JS : joué aussi en mouvement réduit).
        el?.animate?.(
          [{ boxShadow: "0 0 0 0 rgba(245,185,58,0)" }, { boxShadow: "0 0 0 6px rgba(245,185,58,.85)" }, { boxShadow: "0 0 0 0 rgba(245,185,58,0)" }],
          { duration: 900, iterations: 3, delay: 500, easing: "ease-in-out" },
        );
      }
    }, 250);
    return () => clearInterval(t);
  }, [cibleId, cleLieu]);
  const { user, isLocalMode, isAuthenticated } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const loadHome = () => setRefreshKey((k) => k + 1);

  return (
    <PullToRefresh mode="window" onRefresh={loadHome}>
      <div className="relative isolate min-h-[calc(100vh-4rem)] overflow-hidden">
        {/* 1.3.35 : fond « Aube dorée » plein écran (FondSection, dans Layout) à la place des taches de couleur. */}
        <div className="relative z-10 mx-auto max-w-6xl px-6 md:px-8 py-4 md:py-12">

          {/* 1. Welcome Header */}
          <section className="animate-float-in flex items-center justify-center gap-4 text-center">
            <div>
              <h1 className="font-display font-extrabold text-4xl md:text-6xl text-foreground">
                <span className="brand-gradient-text">ÉGLISE CHAY</span>
              </h1>
              <div className="mx-auto mt-2 h-[3px] w-16 rounded-full brand-gradient" />
              <p className="mt-3 text-lg md:text-2xl font-display font-bold text-foreground/80">
                {isLocalMode || !user?.first_name ? "Shalom" : `Shalom ${user.first_name}`}
              </p>
            </div>
          </section>

          {/* Texte d'accueil malgache */}
          <p className="mt-3 text-center text-sm md:text-xl text-foreground/60 max-w-xl mx-auto font-body animate-float-in" style={{ animationDelay: "0.05s" }}>
            Tongasoa eto amin'ny Fiangonana Chay izay mitory ny Fanjakan'Andriamanitra.
          </p>

          {/* Direct YouTube : bandeau « EN DIRECT » au-dessus du verset (comme le site, au-dessus du texte qui défile). */}
          {!isLocalMode && <DirectYoutubeBanniere />}

          {/* 2. Verset du jour (utilisateurs connectés uniquement) */}
          {!isLocalMode && isAuthenticated && (
            <div className="animate-float-in mt-6" style={{ animationDelay: "0.12s" }}>
              <VersetDuJourSection refreshKey={refreshKey} />
            </div>
          )}

          {/* 3. Prochaine réunion */}
          <div className="animate-float-in mt-6" style={{ animationDelay: "0.15s" }}>
            {!isLocalMode && <ProchaineReunionSection refreshKey={refreshKey} />}
          </div>
          
          {/* 4. Requêtes */}
          <div className="animate-float-in mt-6" style={{ animationDelay: "0.23s" }}>
            {!isLocalMode && <RequestsSection refreshKey={refreshKey} />}
          </div>
          
          {/* 5. Question Logique */}
          <div className="animate-float-in mt-6" style={{ animationDelay: "0.20s" }}>
            {!isLocalMode && <QuestionLogiqueSection refreshKey={refreshKey} />}
          </div>

          {/* 6. Nouveautés (Préc. / Nouv.) */}
          <div className="animate-float-in mt-6" style={{ animationDelay: "0.26s" }}>
            {!isLocalMode && <NouveauteWidget />}
          </div>

          {/* 6 bis. Coup de cœur de ce mois (1.4.1) : entre Nouveautés et Accès rapide, s'il y en a un d'affiché. */}
          {!isLocalMode && isAuthenticated && (
            <div className="animate-float-in" style={{ animationDelay: "0.28s" }}>
              <CoupDeCoeurSection refreshKey={refreshKey} />
            </div>
          )}

          {/* 7. Accès rapide */}
          <div className="animate-float-in mt-6" style={{ animationDelay: "0.30s" }}>
            {isLocalMode ? <LocalBibleAccess /> : <QuickAccess />}
          </div>

          {/* 8. Connexion / création de compte (invités uniquement) */}
          {!isAuthenticated && <AuthButtons />}

          {/* 9. Liens sociaux */}
          <HomeSocialLinks />

          {/* Notification ouverte : verset, annonce, réunion ou contenu visé (?verset= / ?annonce= / ?contenu=) */}
          {!isLocalMode && isAuthenticated && <CibleNotificationAccueil />}

        </div>
      </div>
    </PullToRefresh>
  );
}
