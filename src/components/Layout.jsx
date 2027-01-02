import React, { useEffect, useRef, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { Home, Users, BookOpen, PlayCircle, Gamepad2, Bell, User, ChevronLeft, Settings, MessageCircle, Search } from "lucide-react";
import AnimatedOutlet from "@/components/AnimatedOutlet";
import FondSection from "@/components/FondSection";
import { fondPour, sectionDe } from "@/lib/fondsSections";
import useSombre from "@/hooks/useSombre";
import AProposDepuisNotification from "@/components/home/AProposDepuisNotification";
import AutoOpenAudioPlayer from "@/components/player/AutoOpenAudioPlayer";
import PullDownMediaBar from "@/components/PullDownMediaBar";
import UniversalMediaSurface from "@/components/UniversalMediaSurface";
import BrandLogo from "@/components/BrandLogo";
import OfflineBanner from "@/components/OfflineBanner";
import { useAuth } from "@/lib/AuthContext";
import { usePreferences } from "@/lib/PreferencesContext";
import { usePresenceHeartbeat } from "@/hooks/usePresence";
import useSuiviActivite from "@/hooks/useSuiviActivite";
import PetiteHistoirePopup from "@/components/home/PetiteHistoirePopup";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { syncWebPush, disableWebPush, onWebPushNotificationClick } from "@/lib/webPush";
import NotificationBanner from "@/components/NotificationBanner";
import AppelsGestionnaire from "@/components/appels/AppelsGestionnaire";
import PartageEntrantGestion from "@/components/partage/PartageEntrantGestion";
import { FeteDecorations } from "@/components/fete/Fete";
import MenuEglise from "@/components/MenuEglise";
import BarreMessages, { EnteteMessages, estEspaceMessages } from "@/components/messages/BarreMessages";
import { useOuvrirDepuisLecture } from "@/hooks/useOuvrirDepuisLecture";
import { useCompteurVues } from "@/hooks/useCompteurVues";
import { useMediaSessionSync } from "@/hooks/useMediaSessionSync";
import {
  getBackAction,
  getBackFallback,
  hasInAppHistory,
} from "@/lib/backNavigation";
import { hasOpenOverlay } from "@/hooks/useBackHandler";
import { subscribeMediaControl } from "@/lib/mediaControl";

const NAV = [
  { to: "/", label: "Accueil", icon: Home, end: true },
  { to: "/community", label: "Communauté", icon: Users },
  { to: "/bible", label: "Bible", icon: BookOpen },
  { to: "/media", label: "Multimédia", icon: PlayCircle },
  { to: "/games", label: "Jeux", icon: Gamepad2 },
];

const ROOT_TABS = NAV.map((n) => n.to);

export default function Layout() {
  const { user, isAuthenticated } = useAuth();
  const { prefs } = usePreferences();
  const [activeMedia, setActiveMedia] = useState(null);
  useEffect(() => subscribeMediaControl(setActiveMedia), []);
  useMediaSessionSync(activeMedia);
  usePresenceHeartbeat(user, prefs.presence_visible !== false); // 1.4.35 : réglage Confidentialité respecté
  useSuiviActivite(user);
  const unread = useUnreadMessages(user);
  const notifUnread = useUnreadNotifications(user);
  const [lastParams, setLastParams] = useState({});
  const location = useLocation();
  const navigate = useNavigate();
  usePushNotifications(navigate);
  const webPushSynced = useRef(false);
  // 1.4.33 : espace Messages à part (Discussions, Appels, Contacts, Réglages) : sa propre barre du bas ; la flèche
  // retour ramène à la page de l'appli d'où l'on venait (pas d'onglet en onglet).
  const espaceMessages = estEspaceMessages(location.pathname);
  const dernierHorsMessages = useRef("/");
  useEffect(() => {
    if (!espaceMessages) dernierHorsMessages.current = `${location.pathname}${location.search}`;
  }, [espaceMessages, location.pathname, location.search]);
  const goBack = () => {
    if (espaceMessages && !hasOpenOverlay()) {
      navigate(dernierHorsMessages.current || "/");
      return;
    }
    const action = getBackAction({
      hasOverlay: hasOpenOverlay(),
      hasHistory: hasInAppHistory(window.history.state),
      isNative: false,
      isPlaying: Boolean(activeMedia?.isPlaying),
    });
    if (action === "close-overlay") {
      window.history.back();
      return;
    }
    if (action === "navigate-back") {
      navigate(-1);
    } else if (action === "minimize-app") {
      CapacitorApp.minimizeApp().catch((error) => {
        console.warn("[Layout] Unable to minimize while media is playing.", error);
      });
    } else {
      navigate(getBackFallback(location.pathname, location.search));
    }
  };

  // Push navigateur : (ré)abonne silencieusement si la permission est déjà
  // accordée ; désabonne cet appareil à la déconnexion (comme le token FCM).
  useEffect(() => {
    if (
      isAuthenticated &&
      user?.id &&
      prefs.notifications_enabled !== false &&
      prefs.notif_push !== false
    ) {
      syncWebPush(user.id).finally(() => {
        webPushSynced.current = true;
      });
    } else if (!isAuthenticated && webPushSynced.current) {
      webPushSynced.current = false;
      disableWebPush();
    }
  }, [isAuthenticated, prefs.notifications_enabled, prefs.notif_push, user?.id]);

  // Toucher la notification de lecture (APK) : titre en cours, dans sa playlist.
  useOuvrirDepuisLecture(navigate);

  // Compteur de vues : audio, films et YouTube comptent une vue à la moitié de la lecture.
  useCompteurVues();

  // Clic sur une notification push navigateur : ouvre la bonne page.
  useEffect(
    () => onWebPushNotificationClick((data) => navigate(data?.url || "/")),
    [navigate]
  );

  const showBack = espaceMessages || !ROOT_TABS.includes(location.pathname);

  // Preserve per-tab sub-view params (?cat=, ?c=, ?game=) so switching tabs restores them
  useEffect(() => {
    if (location.search) {
      setLastParams((p) => ({ ...p, [location.pathname]: location.search }));
    }
  }, [location.pathname, location.search]);

  // Note : React Router gère nativement la navigation "pop" (bouton retour
  // du navigateur, geste Android). On ne déclenche PAS navigate(-1) ici
  // pour éviter une double navigation qui ferait sauter directement sur
  // la page d'accueil.

  const navTarget = (path, end = false) => {
    const isActive = end
      ? location.pathname === path
      : location.pathname === path || location.pathname.startsWith(path + "/");
    if (isActive) return path; // tapping the active tab resets to its root
    // Décembre 2026 : l'accueil revient toujours à l'accueil simple. Avant, l'adresse d'une notification
    // (?verset=, ?annonce=) était gardée et sa fenêtre se rouvrait à chaque retour sur l'accueil.
    if (path === "/") return path;
    if (path === "/media") return path; // Multimédia revient toujours à la grille d'accueil
    if (path === "/messages") return path; // Messages revient toujours à la liste des conversations
    if (path === "/bible") return path; // La Bible revient toujours au menu des modules
    const stored = lastParams[path];
    return stored ? `${path}${stored}` : path;
  };

  const isNativeAndroid = Capacitor.getPlatform() === "android";
  // 1.3.35 : fond plein écran animé de la section (Aube dorée, Lanternes, Aurore…). Les pages Nuit dorée
  // (Sagesse en audio, Dictionnaire, Concordance, Jeux) restent de nuit même en mode clair.
  const sombre = useSombre();
  const section = sectionDe(location.pathname, location.search);
  const fondForce = fondPour(section, sombre)?.force;

  return (
    <div className="min-h-screen bg-background overflow-x-clip">
      <FondSection cle={section} sombre={sombre} />
      <NotificationBanner />
      {/* 1.4.19 : appels audio / vidéo (entrants et sortants), partout dans l'app. */}
      {isAuthenticated && user && <AppelsGestionnaire user={user} />}
      {isAuthenticated && user && <PartageEntrantGestion />}
      {/* 1.4.18 : annonce fête « App · Partout » : décorations par-dessus les autres écrans (l'accueil a les siennes). */}
      {location.pathname !== "/" && <FeteDecorations lieu="partout" />}
      {/* 1.4.1 (Android 16, bord à bord) : bande opaque sous l'heure et la batterie, pour que la page qui défile
          ne passe jamais dessous (tablettes surtout, dont l'en-tête flotte). */}
      {isNativeAndroid && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[45] bg-background"
          style={{ height: "max(var(--chay-barre-etat, 0px), var(--sa-top))" }}
        />
      )}
      {/* 1.4.33 : dans ChayChat (messages, appels, contacts, réglages), seulement l'en-tête ChayChat. */}
      {espaceMessages && (
        <EnteteMessages
          onRetour={goBack}
          styleHaut={{ paddingTop: isNativeAndroid ? "calc(max(var(--chay-barre-etat, 0px), var(--sa-top)) + 4px)" : "calc(var(--sa-top) + 4px)" }}
        />
      )}
      {/* Desktop floating glass rail (aussi sur tablette) */}
      {!espaceMessages && (
      <header
        className="hidden md:flex sticky top-0 z-40 px-6 pt-5"
        // 1.4.1 : sur tablette Android, l'en-tête commence sous la barre d'état (heure, batterie).
        style={isNativeAndroid ? { paddingTop: "calc(max(var(--chay-barre-etat, 0px), var(--sa-top)) + 1.25rem)" } : undefined}
      >
        <div className="mx-auto w-full max-w-6xl flex items-center justify-between gap-2 rounded-full border border-border bg-background/70 backdrop-blur-xl px-3 lg:px-6 py-3 glow-soft">
          <Link to="/" className="flex items-center">
            <BrandLogo className="h-9 w-9" />
          </Link>

          <nav aria-label="Navigation principale" className="flex items-center gap-0.5 lg:gap-1">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={navTarget(item.to, item.end)}
                end={item.end}
                className={({ isActive }) =>
                  `px-2.5 lg:px-4 py-2 rounded-full text-xs lg:text-sm font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-foreground/70 hover:text-foreground hover:bg-muted"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            <Link to="/recherche" className="h-11 w-11 grid place-items-center rounded-full border border-border hover:bg-muted transition" aria-label="Rechercher">
              <Search className="h-4 w-4" />
            </Link>
            <Link to={navTarget("/messages")} className="relative h-11 w-11 grid place-items-center rounded-full border border-border hover:bg-muted transition" aria-label="Messages">
              <MessageCircle className="h-4 w-4" />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-primary text-primary-foreground text-[0.75rem] font-bold border-2 border-background">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
            <Link to="/notifications" className="relative h-11 w-11 grid place-items-center rounded-full border border-border hover:bg-muted transition" aria-label="Notifications">
              <Bell className="h-4 w-4" />
              {notifUnread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-primary text-primary-foreground text-[0.75rem] font-bold border-2 border-background">{notifUnread > 9 ? "9+" : notifUnread}</span>
              )}
            </Link>
            <MenuEglise className="h-11 w-11 hover:bg-muted transition" />
            <Link to="/settings" className="h-11 w-11 grid place-items-center rounded-full brand-gradient text-white shadow-sm" aria-label="Paramètres">
              <User className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      )}

      {/* Mobile top bar stays visible on every page, including nested views. */}
      {!espaceMessages && (
      <header
        className="md:hidden sticky top-0 z-40 px-4 bg-background/80 backdrop-blur-xl"
        style={{
          // 1.3.37 : logo et icônes centrés verticalement, 7,53 px au-dessus (sous la barre d'état) et en dessous.
          // APK : --chay-barre-etat = hauteur réelle de la barre d'état au-dessus de la page (MainActivity.java),
          // 0 quand Android place déjà la page sous la barre d'état.
          paddingTop: isNativeAndroid
            ? "calc(max(var(--chay-barre-etat, 0px), var(--sa-top)) + 7.53px)"
            : "calc(var(--sa-top) + 7.53px)",
          paddingBottom: "7.53px", // 3,78 + 3,75 px
        }}
      >
        {/* 1.4.37 : une seule ligne à toute taille de texte (data-rangee-fixe ; boutons plus petits : --barre-min). */}
        <div data-rangee-fixe className="flex items-center justify-between gap-1" style={{ "--barre-min": "34px" }}>
          <div data-barre-icones className="flex items-center gap-2 shrink-0">
            {showBack ? (
              <>
                <button
                  onClick={goBack}
                  className="h-11 w-11 grid place-items-center rounded-full border border-border hover:bg-muted transition"
                  aria-label="Retour"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <Link to="/" className="flex items-center" aria-label="Accueil">
                  <BrandLogo className="h-8 w-8" />
                </Link>
              </>
            ) : (
              <Link to="/" className="flex items-center">
                <BrandLogo className="h-8 w-8" />
              </Link>
            )}
          </div>
          {/* Grande police : boutons plafonnés à la largeur de l'écran (src/index.css, data-barre-icones). */}
          <div data-barre-icones className="flex items-center gap-1.5 min-w-0">
            <Link to="/recherche" className="h-9 w-9 grid place-items-center rounded-full border border-border" aria-label="Rechercher">
              <Search className="h-[17px] w-[17px]" />
            </Link>
            <Link to={navTarget("/messages")} className="relative h-9 w-9 grid place-items-center rounded-full border border-border" aria-label="Messages">
              <MessageCircle className="h-[17px] w-[17px]" />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-0.5 grid place-items-center rounded-full bg-primary text-primary-foreground text-[0.625rem] font-bold border-2 border-background">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
            <Link to="/notifications" className="relative h-9 w-9 grid place-items-center rounded-full border border-border" aria-label="Notifications">
              <Bell className="h-[17px] w-[17px]" />
              {notifUnread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-0.5 grid place-items-center rounded-full bg-primary text-primary-foreground text-[0.625rem] font-bold border-2 border-background">{notifUnread > 9 ? "9+" : notifUnread}</span>
              )}
            </Link>
            {/* ☰ : Histoire de l'église, Personnel */}
            <MenuEglise />
            <Link
              to="/settings"
              className="h-9 w-9 grid place-items-center rounded-full border border-border"
              aria-label="Paramètres"
            >
              <Settings className="h-[17px] w-[17px]" />
            </Link>
          </div>
        </div>
      </header>
      )}

      <OfflineBanner />

      {/* 1.3.43 : plus de z-index sur <main> : il enfermait les fenêtres plein écran des pages (visionneuse de photos,
          lecteur, profil…) SOUS la barre du haut et la barre du bas (boutons du haut inactifs). Le contenu reste
          au-dessus du fond animé (même plan, et placé après lui). */}
      <main className={`relative ${espaceMessages ? "pb-[calc(5.5rem_+_var(--sa-bottom))]" : "pb-[calc(5rem_+_var(--sa-bottom))] md:pb-[calc(3rem_+_var(--sa-bottom))]"} ${fondForce ? "dark text-foreground" : ""}`}>
        <AnimatedOutlet />
        {/* Notification « Nouvelle version » : « À propos », hors des pages (jamais remonté). */}
        <AProposDepuisNotification />
        <PetiteHistoirePopup user={user} enPause={espaceMessages} />
      </main>

      {/* Mobile bottom nav ; 1.4.33 : barre des Messages dans l'espace Messages (téléphone et ordinateur). */}
      {espaceMessages ? <BarreMessages nonLus={unread} /> : (
      <nav aria-label="Navigation principale" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-background px-3" style={{ paddingBottom: "var(--sa-bottom)" }}>
        <div data-barre-icones className="mx-auto max-w-md flex items-center justify-around rounded-full border border-border bg-background/90 backdrop-blur-xl px-1.5 py-1.5 glow-soft">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = item.end ? location.pathname === "/" : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={navTarget(item.to, item.end)}
                end={item.end}
                aria-label={item.label}
                className="flex items-center justify-center px-2 py-1 rounded-full transition"
              >
                <span
                  className={`grid place-items-center h-9 w-9 rounded-full transition-all ${
                    active ? "brand-gradient text-white shadow-sm" : "text-foreground/55"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.5 : 2} />
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
      )}

      <PullDownMediaBar />
      <AutoOpenAudioPlayer />
      <UniversalMediaSurface />
      </div>
  );
}