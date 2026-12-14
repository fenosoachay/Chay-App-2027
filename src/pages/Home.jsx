import React, { useEffect, useState } from "react";
import Slogan, { Arabesque } from "@/components/Slogan";
import { FeteDecorations, FeteTexte } from "@/components/fete/Fete";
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
import Cascade, { CascadeAccueil } from "@/components/home/Cascade";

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
        {/* 1.4.18 : décorations de l'annonce fête en cours (Administration › Annonce fête). */}
        <FeteDecorations lieu="accueil" />
        <div className="relative z-10 mx-auto max-w-6xl px-6 md:px-8 py-4 md:py-12">

          {/* 1.4.18 : texte qui défile de l'annonce fête, en haut de l'accueil. */}
          <FeteTexte position="haut" className="mb-4" />
          {/* 1.4.18 : une chose à la fois, de haut en bas (Cascade). */}
          <CascadeAccueil>
          {/* 1. Welcome Header */}
          <Cascade rang={0}>
          <section className="flex items-center justify-center gap-4 text-center">
            <div>
              <h1 className="font-display font-extrabold text-4xl md:text-6xl text-foreground">
                <span className="brand-gradient-text">ÉGLISE CHAY</span>
              </h1>
              {/* 1.4.18 : arabesque aux couleurs du titre, puis le slogan écrit comme une signature
                  (une seule fois par ouverture de l'app). */}
              <Arabesque degrade largeur={160} delai={0.2} cle="accueil-arabesque" className="mx-auto mt-4 mb-2 block" />
              <Slogan taille={30} delai={1.4} cle="accueil" />
              <p className="mt-3 text-lg md:text-2xl font-display font-bold text-foreground/80">
                {isLocalMode || !user?.first_name ? "Shalom" : `Shalom ${user.first_name}`}
              </p>
            </div>
          </section>
          </Cascade>

          {/* Texte d'accueil malgache */}
          <Cascade rang={1}>
          <p className="mt-3 text-center text-sm md:text-xl text-foreground/60 max-w-xl mx-auto font-body">
            Tongasoa eto amin'ny Fiangonana Chay izay mitory ny Fanjakan'Andriamanitra.
          </p>
          </Cascade>

          {/* Direct YouTube : bandeau « EN DIRECT » au-dessus du verset (comme le site, au-dessus du texte qui défile). */}
          {!isLocalMode && <Cascade rang={2}><DirectYoutubeBanniere /></Cascade>}

          {/* 2. Verset du jour (utilisateurs connectés uniquement) */}
          {!isLocalMode && isAuthenticated && (
            <Cascade rang={3} className="mt-6">
              <VersetDuJourSection refreshKey={refreshKey} />
            </Cascade>
          )}

          {/* 3. Prochaine réunion (et « Les chants ») */}
          <Cascade rang={4} className="mt-6">
            {!isLocalMode && <ProchaineReunionSection refreshKey={refreshKey} />}
          </Cascade>

          {/* 4. Requêtes */}
          <Cascade rang={5} className="mt-6">
            {!isLocalMode && <RequestsSection refreshKey={refreshKey} />}
          </Cascade>

          {/* 5. Question Logique */}
          <Cascade rang={6} className="mt-6">
            {!isLocalMode && <QuestionLogiqueSection refreshKey={refreshKey} />}
          </Cascade>

          {/* 6. Nouveautés (Préc. / Nouv.) */}
          <Cascade rang={7} className="mt-6">
            {!isLocalMode && <NouveauteWidget />}
          </Cascade>

          {/* 6 bis. Coup de cœur de ce mois (1.4.1) : entre Nouveautés et Accès rapide, s'il y en a un d'affiché. */}
          {!isLocalMode && isAuthenticated && (
            <Cascade rang={8}>
              <CoupDeCoeurSection refreshKey={refreshKey} />
            </Cascade>
          )}

          {/* 7. Accès rapide */}
          <Cascade rang={9} className="mt-6">
            {isLocalMode ? <LocalBibleAccess /> : <QuickAccess />}
          </Cascade>

          {/* 8. Connexion / création de compte (invités uniquement) */}
          {!isAuthenticated && <Cascade rang={10}><AuthButtons /></Cascade>}

          {/* 9. Liens sociaux */}
          <Cascade rang={11}><HomeSocialLinks /></Cascade>
          {/* 1.4.18 : texte qui défile de l'annonce fête, en bas sous les réseaux. */}
          <FeteTexte position="bas" className="mt-6" />
          </CascadeAccueil>

          {/* Notification ouverte : verset, annonce, réunion ou contenu visé (?verset= / ?annonce= / ?contenu=) */}
          {!isLocalMode && isAuthenticated && <CibleNotificationAccueil />}

        </div>
      </div>
    </PullToRefresh>
  );
}
