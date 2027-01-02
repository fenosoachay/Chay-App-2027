import { Target, Flag, ScrollText } from "lucide-react";
import { lazy, Suspense, useState, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { AnimatePresence } from "framer-motion";
import SplashScreen from "@/components/SplashScreen";
import { SPLASH_DURATION_MS, removeBootSplash } from "@/lib/splash";
import { ChayConversation, estNatif } from "@/lib/chayConversation";
import { suivreBarresSysteme } from "@/lib/barresSysteme";
import { ouvrirLiensDansApp } from "@/lib/liensDansApp";
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import { PreferencesProvider } from '@/lib/PreferencesContext';
import { Navigate } from 'react-router-dom';
import { NetworkProvider } from '@/lib/NetworkContext';
import RequiresOnline from '@/components/RequiresOnline';
// Chargés en parallèle (une seule fois) au lieu d'alourdir le bundle initial.
const homeImport = () => import("@/pages/Home");
const Layout = lazy(() => import('@/components/Layout'));
const LocationGate = lazy(() => import('@/components/LocationGate'));
const LocalLayout = lazy(() => import('@/components/LocalLayout'));
// 1.3.35 : web réservé aux admins (les membres reçoivent le lien de l'application).
import WebReserveAdmins from '@/components/WebReserveAdmins';
import { Capacitor } from '@capacitor/core';
const LocalAccessNotice = lazy(() => import('@/components/LocalAccessNotice'));
// Lance le téléchargement de l'accueil dès l'évaluation du module, sans attendre le rendu.
homeImport();
const PageNotFound = lazy(() => import("./lib/PageNotFound"));
const Login = lazy(() => import("@/pages/Login"));
const Conditions = lazy(() => import("@/pages/Conditions"));
const Register = lazy(() => import("@/pages/Register"));
const InscriptionEnAttente = lazy(() => import("@/components/auth/InscriptionEnAttente")); // 1.4.20
const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const Settings = lazy(() => import("@/pages/Settings"));
const Notifications = lazy(() => import("@/pages/Notifications"));
const Recherche = lazy(() => import("@/pages/Recherche"));
const Home = lazy(homeImport);
const Bible = lazy(() => import("@/pages/Bible"));
const Media = lazy(() => import("@/pages/Media"));
const Games = lazy(() => import("@/pages/Games"));
const EmojisGame = lazy(() => import("@/components/games/EmojisGame"));
const MotsCroises = lazy(() => import("@/pages/MotsCroises"));
const Enigmes = lazy(() => import("@/pages/Enigmes"));
const VieDeDavid = lazy(() => import("@/pages/VieDeDavid")); // 1.4.8
const ChayFronde = lazy(() => import("@/pages/ChayFronde"));
const JeuxEnLigne = lazy(() => import("@/pages/JeuxEnLigne")); // 1.4.38
const Quiz = lazy(() => import("@/pages/Quiz"));
const QuizPlay = lazy(() => import("@/pages/QuizPlay"));
const QuizResults = lazy(() => import("@/pages/QuizResults"));
const WordScramble = lazy(() => import("@/pages/WordScramble"));
const WordScramblePlay = lazy(() => import("@/pages/WordScramblePlay"));
const WordScrambleResults = lazy(() => import("@/pages/WordScrambleResults"));
const Kids = lazy(() => import("@/pages/Kids"));
const Community = lazy(() => import("@/pages/Community"));
const MemberProfile = lazy(() => import("@/pages/MemberProfile"));
const Donate = lazy(() => import("@/pages/Donate"));
const HistoireEglise = lazy(() => import("@/pages/HistoireEglise"));
const Personnel = lazy(() => import("@/pages/Personnel"));
const PageTexteView = lazy(() => import("@/components/menu/PageTexteView"));
const StaffView = lazy(() => import("@/components/menu/StaffView"));
const ParolesCategoryView = lazy(() => import("@/components/media/ParolesCategoryView"));
const VersetCategoryView = lazy(() => import("@/components/media/VersetCategoryView"));
const Contact = lazy(() => import("@/pages/Contact"));
const Requests = lazy(() => import("@/pages/Requests"));
const Admin = lazy(() => import("@/pages/Admin"));
const Messages = lazy(() => import("@/pages/Messages"));
const MessagesContacts = lazy(() => import("@/pages/MessagesContacts")); // 1.4.33
const MessagesReglages = lazy(() => import("@/pages/MessagesReglages")); // 1.4.33
const Appels = lazy(() => import("@/pages/Appels")); // 1.4.22 (lot 2) : historique des appels
import AppLoader from '@/components/AppLoader';
import ErrorBoundary from '@/components/ErrorBoundary';
import { AudioPlayerProvider } from '@/lib/AudioPlayerContext';
import EcranBrille from '@/components/EcranBrille';
import { RadioPlayerProvider } from '@/lib/RadioContext';
import { SplashScreen as CapacitorSplashScreen } from '@capacitor/splash-screen';
import { CapacitorBackHandler } from './components/CapacitorBackHandler';
import ConfirmHost from '@/components/ConfirmHost';
import TelecommandeTv from '@/components/tv/TelecommandeTv';
import VisionneusePhoto from '@/components/VisionneusePhoto';
import MiseAJourObligatoire from '@/components/MiseAJourObligatoire';
import QuoiDeNeuf from '@/components/nouveautes/QuoiDeNeuf';

const AuthenticatedApp = () => {
  const { user, isLocalMode, isLoggingOut, isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin, checkAppState } = useAuth();

  // Déconnexion en cours : écran neutre jusqu'au rechargement sur l'accueil.
  if (isLoggingOut) return <AppLoader />;

  if (isLocalMode) {
    return <Suspense fallback={<AppLoader />}><Routes>
      <Route path="/login" element={navigator.onLine ? <Login /> : <Navigate to="/" replace />} />
      <Route path="/ouvrir" element={<Navigate to="/" replace />} />
      <Route path="/conditions" element={<Conditions />} />
      <Route path="/register" element={navigator.onLine && Capacitor.isNativePlatform() ? <Register /> : <Navigate to={navigator.onLine ? "/login" : "/"} replace />} />
      <Route path="/forgot-password" element={navigator.onLine ? <ForgotPassword /> : <Navigate to="/" replace />} />
      <Route path="/reset-password" element={navigator.onLine ? <ResetPassword /> : <Navigate to="/" replace />} />
      <Route element={<WebReserveAdmins><LocalLayout /></WebReserveAdmins>}>
        <Route path="/" element={<Home />} />
        <Route path="/bible" element={<Bible />} />
        <Route path="/donate" element={<Donate />} />
        <Route path="/don" element={<Navigate to="/donate" replace />} />
        <Route path="*" element={<LocalAccessNotice />} />
      </Route>
    </Routes></Suspense>;
  }

  if (isLoadingPublicSettings || isLoadingAuth) {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    return <AppLoader offline={offline} />;
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    } else {
      // unknown — généralement un problème de connexion
      return <AppLoader offline retry={checkAppState} />;
    }
  }

  // 1.4.20 : inscription pas encore validée par un admin -> écran d'attente (le serveur bloque le reste).
  if (user?.approbation === "en_attente") {
    return <Suspense fallback={<AppLoader />}><InscriptionEnAttente /></Suspense>;
  }

  // Render the main app
  return (
    <Suspense fallback={<AppLoader />}>
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* 1.4.17 : bouton « Ouvrir Chay » des e-mails (ouvre l'application si elle est installée, sinon ici). */}
      <Route path="/ouvrir" element={<Navigate to="/" replace />} />
      <Route path="/conditions" element={<Conditions />} />
      {/* 1.3.35 : sur le site, l'inscription renvoie à la connexion (on s'inscrit dans l'application). */}
      <Route path="/register" element={Capacitor.isNativePlatform() ? <Register /> : <Navigate to="/login" replace />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<WebReserveAdmins><LocationGate><Layout /></LocationGate></WebReserveAdmins>}>
          <Route path="/" element={<Home />} />
          <Route path="/bible" element={<Bible />} />
          <Route path="/media" element={<Media />} />
          <Route path="/games" element={<Games />} />
          {/* 1.3.26 : le Puzzle est dans Chay Enfants › Jeux (anciens liens redirigés). */}
          <Route path="/puzzle" element={<Navigate to="/kids?vue=jeux&jeu=puzzle" replace />} />
          <Route path="/games/emojis" element={<EmojisGame />} />
          {/* 1.3.31 : la Personnalité biblique est retirée ; Mots croisés bibliques ajoutés. */}
          <Route path="/personality-quiz" element={<Navigate to="/games" replace />} />
          <Route path="/mots-croises" element={<MotsCroises />} />
          <Route path="/enigmes" element={<Enigmes />} />
          <Route path="/vie-de-david" element={<VieDeDavid />} />
          <Route path="/chay-fronde" element={<ChayFronde />} />
          <Route path="/jeux-en-ligne" element={<JeuxEnLigne />} />
          {/* 1.3.29 : Brique est un jeu de Chay Enfants. */}
          <Route path="/block-blast" element={<Navigate to="/kids?vue=jeux&jeu=brique" replace />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/quiz/play/:difficulty" element={<QuizPlay />} />
          <Route path="/quiz/results" element={<QuizResults />} />
          <Route path="/word-scramble" element={<WordScramble />} />
          <Route path="/word-scramble/play/:difficulty" element={<WordScramblePlay />} />
          <Route path="/word-scramble/results" element={<WordScrambleResults />} />
          <Route path="/kids" element={<Kids />} />
          <Route path="/community" element={<RequiresOnline><Community /></RequiresOnline>} />
          <Route path="/profile/:userId" element={<RequiresOnline><MemberProfile /></RequiresOnline>} />
          <Route path="/donate" element={<Donate />} />
          <Route path="/don" element={<Navigate to="/donate" replace />} />
          <Route path="/contact" element={<Contact />} />
          {/* Menu ☰ de l'en-tête */}
          <Route path="/eglise/histoire" element={<HistoireEglise />} />
          <Route path="/eglise/vision" element={<PageTexteView cle="vision" title="Vision de l'Église" icon={Target} />} />
          <Route path="/eglise/but" element={<PageTexteView cle="but" title="But de l'Église" icon={Flag} />} />
          <Route path="/eglise/confession" element={<PageTexteView cle="confession" title="Confession de foi" icon={ScrollText} />} />
          <Route path="/eglise/personnel" element={<StaffView />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/admin/*" element={<Admin />} />
          <Route path="/messages" element={<RequiresOnline><Messages /></RequiresOnline>} />
          <Route path="/messages/contacts" element={<RequiresOnline><MessagesContacts /></RequiresOnline>} />
          <Route path="/messages/reglages" element={<MessagesReglages />} />
          <Route path="/appels" element={<RequiresOnline><Appels /></RequiresOnline>} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/recherche" element={<Recherche />} />
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};


// L'animation d'accueil ne s'affiche qu'une fois par session : elle ne repart
// donc plus à chaque actualisation (sinon /bible se relancerait dessus au F5).
const SPLASH_SESSION_KEY = "chay_splash_shown";

function App() {
  const [showSplash, setShowSplash] = useState(
    () => typeof sessionStorage === "undefined" || sessionStorage.getItem(SPLASH_SESSION_KEY) !== "1"
  );
  const [splashInstantane, setSplashInstantane] = useState(false);
  useEffect(() => {
    // Cache le splash natif Capacitor dès que React monte (double sécurité :
    // launchShowDuration est déjà à 0 dans capacitor.config.json).
    CapacitorSplashScreen.hide().catch(() => {});
    // Android 16 : couleur de l'heure / batterie selon le fond de l'appli (src/lib/barresSysteme.js).
    suivreBarresSysteme();
    ouvrirLiensDansApp(); // 1.4.18 : liens vers d'autres sites lus dans l'app (onglet intégré)
    if (!showSplash) {
      // Pas d'animation (déjà vue dans cette session) : retirer tout de suite le fond de démarrage.
      removeBootSplash();
      return undefined;
    }
    // Marqué immédiatement : un actualisation pendant l'animation ne la rejoue pas.
    sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    // Ouverte en touchant une notification (message, contenu…) ou dans une bulle : pas d'animation, on va
    // directement à l'écran visé.
    if (estNatif()) {
      ChayConversation.lancement()
        .then((r) => { if (r?.notification) { setSplashInstantane(true); setShowSplash(false); } })
        .catch(() => {});
    }
    // 4 s (apparitions lentes jusqu'à 3,4 s, puis pause), puis fondu de sortie ; un toucher la passe.
    const t = setTimeout(() => setShowSplash(false), SPLASH_DURATION_MS);
    return () => clearTimeout(t);
  }, [showSplash]);

  return (
    <AuthProvider>
      {/* 1.4.8 : contenu plein écran ouvert depuis une notification : tour de l'écran en or. */}
      <EcranBrille />
      <PreferencesProvider>
      <QueryClientProvider client={queryClientInstance}>
        <NetworkProvider>
        <AudioPlayerProvider>
          <RadioPlayerProvider>
          <Router>
            <CapacitorBackHandler />
            <ConfirmHost />
            <TelecommandeTv />
            <VisionneusePhoto />
            {/* 1.4.0 : appli bloquée tant que la dernière version n'est pas installée. */}
            <MiseAJourObligatoire />
            {/* 1.4.12 : « Quoi de neuf » à la première ouverture d'une nouvelle version, après l'écran de démarrage. */}
            <QuoiDeNeuf pret={!showSplash} />
            <ScrollToTop />
            <ErrorBoundary>
              <AuthenticatedApp />
            </ErrorBoundary>
            <AnimatePresence>
              {showSplash && <SplashScreen key="splash" instantane={splashInstantane} onSkip={() => setShowSplash(false)} />}
            </AnimatePresence>
          </Router>
            <Toaster />
          </RadioPlayerProvider>
          </AudioPlayerProvider>
        </NetworkProvider>
      </QueryClientProvider>
      </PreferencesProvider>
    </AuthProvider>
  )
}

export default App
