import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { estSoi } from "@/lib/conversations";
import CarteBienvenue from "@/components/messages/CarteBienvenue";
import CarteService from "@/components/messages/CarteService";
import ApercuLien from "@/components/messages/ApercuLien";
import { estBienvenue } from "@/lib/bienvenue";
import { estDemandeService } from "@/lib/enService";
import { createPortal } from "react-dom";
import { App as CapacitorApp } from "@capacitor/app";
import { createActiveConversationSync } from "@/lib/activeConversationSync";
import { base44 } from "@/api/base44Client";
import { marquerConversationLue } from "@/lib/messagesLus";
import { envoyerPieceJointe, uploadToBase44, SEUIL_UPLOAD_DIRECT } from "@/lib/upload";
import { AnimatePresence, motion } from "framer-motion";
import { useToast } from "@/components/ui/use-toast";
import {
  ChevronLeft,
  Send,
  Loader2,
  Reply,
  Image as ImageIcon,
  X,
  Smile,
  Camera,
  Info,
  Plus,
  RotateCw,
  Phone,
  Video,
  Pin,
  ArrowDown,
} from "lucide-react";
import SondageBulle from "@/components/messages/SondageBulle";
import CreerSondage from "@/components/messages/CreerSondage";
import { useGlisserRepondre } from "@/components/messages/glisserRepondre";
import { styleBulle } from "@/lib/couleursConversation";
import { lancerAppel } from "@/lib/appels";
import TransfertSheet from "@/components/messages/TransfertSheet";
import { estDistribue, libelleJour, memeJour } from "@/lib/joursMessages";
import { appelDuMessage } from "@/lib/cartesAppel";
import CarteAppel from "@/components/messages/CarteAppel";
import BandeauAppelEnCours from "@/components/messages/BandeauAppelEnCours";
import MenuPlus from "@/components/messages/MenuPlus";
import PieceJointeBulle from "@/components/messages/PieceJointeBulle";
import { BarreEnregistrement, BoutonMicro, EnvoyerVocal, useEnregistreur } from "@/components/messages/EnregistreurVocal";
import { BulleEcrit, CSS_MESSAGES, StatutEnTete, VuPar } from "@/components/messages/animationsMessages";
import { positionsVu } from "@/lib/vuMessages";
import { appliquer as appliquerReaction, lecteursReactions, resume as resumeReactions } from "@/lib/reactionsMessages";
import FondSection from "@/components/FondSection";
import useSombre from "@/hooks/useSombre";
import { apercuPiece, aPieceJointe, genreFichier, MAX_PIECE_OCTETS } from "@/lib/piecesJointes";
import { prendrePartage } from "@/lib/partageEntrant";
import Avatar from "@/components/messages/Avatar";
import MessageAvatar from "@/components/messages/MessageAvatar";
import MemberName from "@/components/messages/MemberName";
import useMemberDirectory from "@/hooks/useMemberDirectory";
import { isOnline, lastSeenLabel } from "@/hooks/usePresence";
import EmojiPicker from "@/components/messages/EmojiPicker";
import MessageActionMenu from "@/components/messages/MessageActionMenu";
import ActionsMessage, { BoutonTransfert } from "@/components/messages/ActionsMessage";
import GalerieMessages from "@/components/messages/GalerieMessages";
import { galerieNativePossible } from "@/lib/galerieMessages";
import PhotoViewer from "@/components/messages/PhotoViewer";
import PhotoEditeur from "@/components/messages/PhotoEditeur";
import TexteAvecLiens from "@/components/messages/TexteAvecLiens";
import { ListeMentions, useSaisieMention } from "@/components/mentions/SaisieMention";
import InfosConversation from "@/components/messages/InfosConversation";
import { ChayConversation, estNatif } from "@/lib/chayConversation";
import { isRenderableMessage } from "@/lib/messageNotifications";
import { formatTimestamp } from "@/lib/formatTimestamp";
import { enqueue } from "@/lib/offlineQueue";
import { envoyerMessageTexte } from "@/lib/messageSend";
import SignatureCourriel from "@/components/messages/SignatureCourriel";

function fmtTime(d) {
  return formatTimestamp(d, { date: false });
}

const LIKE = "👍";

export default function ConversationView({
  conversation,
  messages,
  user,
  profiles,
  onBack,
  onRefresh,
}) {
  const { toast } = useToast();
  const [signatureOuverte, setSignatureOuverte] = useState(false); // 1.4.22 : signature e-mail
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [infosOuvertes, setInfosOuvertes] = useState(false);
  const [surligne, setSurligne] = useState(null); // message trouvé par la recherche (mis en évidence)
  const [menu, setMenu] = useState(null);
  const navigate = useNavigate(); // 1.4.30 : ouvrir le profil au toucher de la photo
  const [galerieOuverte, setGalerieOuverte] = useState(false); // 1.4.30 : grille des photos du téléphone
  const galerieRepli = useRef(null); // 1.4.30 : sélecteur système si la grille native n'est pas disponible
  // 1.4.31 : la grille s'ouvre sous la barre de saisie (façon Messenger) ; le clavier et les autres panneaux se ferment.
  const ouvrirGalerie = () => {
    setMenuPlus(false);
    setShowEmoji(false);
    champRef.current?.blur?.();
    setGalerieOuverte(true);
  };
  // 1.4.22 (lot 4) : sélection de plusieurs messages, transfert, repère « Nouveaux messages ».
  const [selection, setSelection] = useState(null); // null (désactivée) ou liste d'ids
  const [transfert, setTransfert] = useState(null); // ids à transférer
  const nonLu = useRef({ conv: null, id: null });
  const [viewer, setViewer] = useState(null);
  // 1.3.36 : réactions (❤️ 😆 😮 😢 😠 👍) : affichées tout de suite, avant la réponse du serveur (8 s).
  const [reactionsLocales, setReactionsLocales] = useState({});
  const [voirReactions, setVoirReactions] = useState(null); // message dont on regarde qui a réagi
  const [editing, setEditing] = useState(null);
  const [editText, setEditText] = useState("");
  const scrollRef = useRef(null);
  // 1.4.31 : remonté très haut dans la discussion -> flèche au milieu pour redescendre d'un coup.
  const [loinDuBas, setLoinDuBas] = useState(false);
  const surDefilement = () => {
    const el = scrollRef.current;
    if (!el) return;
    const loin = el.scrollHeight - el.scrollTop - el.clientHeight > Math.max(600, el.clientHeight * 1.2);
    setLoinDuBas((v) => (v === loin ? v : loin));
  };
  const redescendre = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setLoinDuBas(false);
  };
  const fileRef = useRef(null);
  const cameraRef = useRef(null);
  const champRef = useRef(null);
  // 1.4.35 : mentions « @ » dans les groupes : la liste des membres de la discussion s'ouvre en tapant « @ ».
  const membresDiscussion = useMemo(() => (conversation?.participant_ids || [])
    .map((uid) => profiles.find((p) => p.created_by_id === uid))
    .filter((p) => p?.display_name)
    .map((p) => ({ id: p.created_by_id, nom: String(p.display_name).trim(), avatar: p.avatar_url || "" })), [conversation?.participant_ids, profiles]);
  const nomsDiscussion = useMemo(() => membresDiscussion.map((p) => p.nom), [membresDiscussion]);
  const mention = useSaisieMention(draft, setDraft, champRef,
    conversation?.type === "group" ? membresDiscussion.filter((p) => p.id !== user?.id) : []);
  // Photo choisie (galerie ou appareil photo) : modifiée (pivoter, recadrer) avant l'envoi.
  const [photoAEditer, setPhotoAEditer] = useState(null);
  const typingTimer = useRef(null);
  const isTypingSent = useRef(false);
  const pressTimer = useRef(null);
  const pressPoint = useRef({ x: 0, y: 0 });
  // 1.3.35 : « + » (fichiers), message vocal, envois en cours (barre de progression dans la bulle).
  const [menuPlus, setMenuPlus] = useState(false);
  const [creerSondage, setCreerSondage] = useState(false); // 1.4.25 (lot D)
  const [envois, setEnvois] = useState([]);
  const [glisse, setGlisse] = useState(0);
  const controleurs = useRef({});
  // Seuls les messages arrivés après l'ouverture de la conversation s'animent (pas tout l'historique).
  const ouvertLe = useRef(Date.now());
  useEffect(() => { ouvertLe.current = Date.now(); }, [conversation?.id]);

  const { nameOf, prenomOf } = useMemberDirectory();
  // 1.3.35 : en groupe, les membres sont désignés par leur prénom seul.
  const nomCourt = (uid, fallback) => (isGroup ? prenomOf(uid, fallback) : nameOf(uid, fallback));
  const sombre = useSombre();
  const isGroup = conversation?.type === "group";
  const otherId = !isGroup
    ? conversation?.participant_ids?.find((id) => id !== user?.id)
    : null;
  // 1.4.10 : conversation avec soi-même (un seul participant : moi).
  const soi = estSoi(conversation, user?.id);
  const otherProfile = profiles.find((p) => p.created_by_id === (soi ? user?.id : otherId));
  const title = isGroup
    ? conversation?.name || "Groupe"
    : soi
      ? "Moi (vous)"
      : otherProfile?.display_name || "Membre";
  const avatarUrl = isGroup ? conversation?.photo_url : otherProfile?.avatar_url;
  const online = !isGroup && !soi && isOnline(otherProfile?.last_seen_at);
  // Compte automatique « Chay » (1.3.22) : messages automatiques, on ne peut pas y répondre.
  const automatique = !isGroup && Boolean(otherProfile?.systeme);
  const statusText = isGroup
    ? `${conversation?.participant_ids?.length || 0} membres`
    : soi
      ? "Vos notes, liens et rappels"
      : automatique
      ? "Messages automatiques"
      : lastSeenLabel(otherProfile?.last_seen_at);

  // Messenger : à l'ouverture, tout apparaît d'un seul coup — nom en haut,
  // derniers messages et barre d'envoi en bas (saut instantané, sans smooth).
  // 1.4.28 : l'ancrage en bas dure le temps du chargement (4 s après l'arrivée des messages) : messages arrivés après
  // l'ouverture, photos et vidéos qui agrandissent la page en se chargeant. Avant : un seul saut, parfois avant les
  // messages -> sur certains téléphones, la conversation s'ouvrait sur les anciens messages. Arrêté dès que la
  // personne touche ou fait défiler la conversation.
  const ancrage = useRef({ conv: null, jusqua: 0 });
  const recoller = () => {
    const el = scrollRef.current;
    if (el && Date.now() < ancrage.current.jusqua) el.scrollTop = el.scrollHeight;
  };
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !conversation?.id) return undefined;
    if (ancrage.current.conv !== conversation.id && messages.length > 0) {
      ancrage.current = { conv: conversation.id, jusqua: Date.now() + 4000 };
    }
    if (ancrage.current.conv !== conversation.id) return undefined;
    recoller();
    const t = [100, 400, 1200, 2500].map((ms) => setTimeout(recoller, ms));
    return () => t.forEach(clearTimeout);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recoller lit des refs
  }, [conversation?.id, messages.length]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const charge = () => recoller(); // photo, vidéo ou aperçu de lien chargé : la page a grandi
    const stop = () => { ancrage.current.jusqua = 0; };
    el.addEventListener("load", charge, true);
    el.addEventListener("loadedmetadata", charge, true);
    el.addEventListener("touchstart", stop, { passive: true });
    el.addEventListener("wheel", stop, { passive: true });
    return () => {
      el.removeEventListener("load", charge, true);
      el.removeEventListener("loadedmetadata", charge, true);
      el.removeEventListener("touchstart", stop);
      el.removeEventListener("wheel", stop);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recoller lit des refs
  }, [conversation?.id]);

  // Nouveaux messages : on redescend seulement si on était déjà en bas ou si
  // le message vient de nous — sinon l'utilisateur relit l'historique (au
  // dessus) sans être tiré vers le bas.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const last = messages[messages.length - 1];
    const mine = !!last && !!user && last.sender_id === user.id;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (mine || nearBottom) el.scrollTop = el.scrollHeight;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [messages.length, user?.id]);

  // Messages reçus marqués lus. 1.4.32 : par le serveur (marquerLus), toute la conversation d'un coup, y compris les
  // anciens messages non chargés, sans jamais effacer les autres lecteurs (avant : deux lecteurs presque en même
  // temps dans un groupe -> mise à jour refusée, message non lu pour toujours). À l'ouverture, puis à chaque
  // nouveau message reçu non lu.
  const marqueOuverture = useRef(null);
  useEffect(() => {
    if (!conversation?.id || !user?.id) return;
    const aLire = messages.filter((m) => m.sender_id !== user.id && !(m.read_by || []).includes(user.id));
    if (marqueOuverture.current === conversation.id && !aLire.length) return;
    marqueOuverture.current = conversation.id;
    marquerConversationLue(conversation.id, aLire, user.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [conversation?.id, messages.length, user?.id]);

  // Signal "conversation ouverte" pour le système anti-notification (MemberProfile.active_conversation_id) :
  // le serveur ne notifie pas un destinataire en ligne qui a la conversation ouverte. Il faut donc la vider dès
  // que l'utilisateur ne la regarde plus, et la remettre à son retour sur cet écran :
  //  - web : onglet en arrière-plan / page masquée (visibilitychange, pagehide), retour (visibilitychange, pageshow) ;
  //  - APK : app en arrière-plan / au premier plan (appStateChange de @capacitor/app) ;
  //  - sortie de la conversation (démontage) : toujours vidée.
  // Écritures dédupliquées et faites une par une (src/lib/activeConversationSync.js).
  useEffect(() => {
    if (!conversation?.id || !user?.id) return;

    const writeActiveConversationId = (value) =>
      base44.entities.MemberProfile
        .filter({ created_by_id: user.id }, "-created_date", 1)
        .then((rows) => (rows && rows[0]
          ? base44.entities.MemberProfile.update(rows[0].id, { active_conversation_id: value })
          : null));

    const sync = createActiveConversationSync(conversation.id, writeActiveConversationId);
    const isHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
    if (isHidden()) sync.hidden();
    else sync.visible();

    const onVisibilityChange = () => (isHidden() ? sync.hidden() : sync.visible());
    const onPageHide = () => sync.hidden();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onVisibilityChange);

    let cancelled = false;
    let appStateHandle = null;
    CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) sync.visible();
      else sync.hidden();
    }).then((handle) => {
      if (cancelled) handle.remove();
      else appStateHandle = handle;
    }).catch(() => {});

    return () => {
      cancelled = true;
      appStateHandle?.remove();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onVisibilityChange);
      sync.dispose();
    };
  }, [conversation?.id, user?.id]);

  // Typing indicator from conversation realtime
  useEffect(() => {
    const t = conversation?.typing_at
      ? new Date(conversation.typing_at).getTime()
      : 0;
    const active = t > 0 && Date.now() - t < 4000 && conversation.typing_user_id !== user?.id;
    setTyping(active);
    if (active) {
      const remaining = 4000 - (Date.now() - t);
      const to = setTimeout(() => setTyping(false), Math.max(remaining, 500));
      return () => clearTimeout(to);
    }
  }, [conversation?.typing_at, conversation?.typing_user_id, user?.id]);

  const setTypingState = (on) => {
    if (!conversation) return;
    if (on && !isTypingSent.current) {
      isTypingSent.current = true;
      base44.entities.Conversation
        .update(conversation.id, {
          typing_user_id: user.id,
          typing_at: new Date().toISOString(),
        })
        .catch(() => {});
    } else if (!on && isTypingSent.current) {
      isTypingSent.current = false;
      base44.entities.Conversation
        .update(conversation.id, { typing_user_id: null, typing_at: null })
        .catch(() => {});
    }
  };

  const onDraftChange = (e) => {
    setDraft(e.target.value);
    setTypingState(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTypingState(false), 2500);
  };
  // Conversation ouverte (et à chaque nouveau message) : sa notification Android est retirée.
  useEffect(() => {
    if (!conversation?.id || !estNatif()) return;
    ChayConversation.effacer({ conversation: conversation.id }).catch(() => {});
  }, [conversation?.id, messages.length]);

  // Message envoyé (champ vidé) : le champ reprend sa hauteur d'une ligne.
  useEffect(() => {
    if (!draft && champRef.current) champRef.current.style.height = "auto";
  }, [draft]);

  // `force` : texte envoyé sans passer par le champ (bouton 👍 quand le champ est vide).
  const send = async (force) => {
    const text = typeof force === "string" ? force : draft.trim();
    if (!text || sending || !conversation) return;
    setSending(true);
    if (typeof force !== "string") setDraft("");
    setShowEmoji(false);
    clearTimeout(typingTimer.current);
    isTypingSent.current = false;
    setTypingState(false);
    try {
      // Envoi toujours tenté (navigator.onLine n'est pas fiable dans la WebView Android) ;
      // file d'attente seulement en cas d'échec réseau réel.
      const envoi = await envoyerMessageTexte({
        invoke: (name, data) => base44.functions.invoke(name, data),
        updateConversation: (id, patch) => base44.entities.Conversation.update(id, patch),
        enqueue,
      }, { conversation_id: conversation.id, text, reply_to_id: replyTo?.id || null });
      if (envoi.statut === "en-attente") {
        toast({ title: "Message en attente", description: "Connexion indisponible : il sera envoyé dès qu'elle sera rétablie." });
      } else if (envoi.result?.data?.notification_error) {
        toast({
          title: "Message envoyé",
          description: "La notification du destinataire n'a pas pu être envoyée.",
          variant: "destructive",
        });
      }
      setReplyTo(null);
    } catch (e) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
      if (typeof force !== "string") setDraft(text);
    }
    setSending(false);
  };

  // 1.4.22 (lot 4) : position actuelle, envoyée comme lien de carte (aperçu du lien), après accord du téléphone.
  const envoyerPosition = () => {
    if (!navigator.geolocation) { toast({ title: "Position indisponible sur cet appareil" }); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const lat = p.coords.latitude.toFixed(5);
        const lng = p.coords.longitude.toFixed(5);
        send(`📍 Ma position : https://www.google.com/maps?q=${lat},${lng}`);
      },
      (err) => toast({
        title: "Position non partagée",
        description: err?.code === 1 ? "Autorisez la localisation pour Chay dans les réglages du téléphone." : "Position introuvable. Réessayez dehors ou avec le GPS activé.",
        variant: "destructive",
      }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const sendImage = async (photo) => {
    if (!photo || !conversation) return;
    // Photo modifiée (Blob) : redevient un fichier nommé pour l'envoi.
    const file = photo instanceof File ? photo : new File([photo], `photo_${Date.now()}.jpg`, { type: photo.type || "image/jpeg" });
    setSending(true);
    try {
      const uploadedUrl = await uploadToBase44(file);
      const result = await base44.functions.invoke("createMessage", {
conversation_id: conversation.id,
text: "",
image_url: uploadedUrl,
});
      if (result?.data?.notification_error) {
        toast({
          title: "Photo envoyée",
          description: "La notification du destinataire n'a pas pu être envoyée.",
          variant: "destructive",
        });
      }

      await base44.entities.Conversation.update(conversation.id, {
        last_message_text: "📷 Photo",
        last_message_at: result?.data?.created_date || new Date().toISOString(),
      });
    } catch (e) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
    setSending(false);
  };

  // 1.3.35 : pièce jointe (vocal, vidéo, audio, document, fichier) : envoyée vers R2 avec une bulle de
  // progression, puis le message est créé. Annulable ; en cas d'échec, « Réessayer ».
  const majEnvoi = (cle, patch) => setEnvois((l) => l.map((x) => (x.cle === cle ? { ...x, ...patch } : x)));
  const envoyerPiece = async (file, { vocal = false, duree = null, cle: cleExistante } = {}) => {
    if (!conversation) return;
    if (file.size > MAX_PIECE_OCTETS) {
      toast({ title: "Fichier trop volumineux", description: `${file.name} dépasse 500 Mo.`, variant: "destructive" });
      return;
    }
    const cle = cleExistante || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const genre = vocal ? "vocal" : genreFichier(file);
    const ctrl = new AbortController();
    controleurs.current[cle] = ctrl;
    if (cleExistante) majEnvoi(cle, { progres: 0, erreur: null });
    else setEnvois((l) => [...l, { cle, file, vocal, duree, genre, nom: file.name, taille: file.size, progres: 0, erreur: null }]);
    const reponse = replyTo?.id || null;
    setReplyTo(null);
    try {
      const url = await envoyerPieceJointe(file, { signal: ctrl.signal, onProgress: (p) => majEnvoi(cle, { progres: p }) });
      const result = await base44.functions.invoke("createMessage", {
        conversation_id: conversation.id,
        text: "",
        piece_jointe: { url, vocal, duree },
        reply_to_id: reponse,
      });
      const pj = result?.data?.piece_jointe || { genre, nom: file.name };
      await base44.entities.Conversation.update(conversation.id, {
        last_message_text: apercuPiece(pj),
        last_message_at: result?.data?.created_date || new Date().toISOString(),
      }).catch(() => {});
      setEnvois((l) => l.filter((x) => x.cle !== cle));
    } catch (e) {
      if (e?.cancelled || ctrl.signal.aborted) setEnvois((l) => l.filter((x) => x.cle !== cle));
      else majEnvoi(cle, { erreur: e?.message || "Échec de l'envoi" });
    } finally {
      delete controleurs.current[cle];
    }
  };
  const annulerEnvoi = (cle) => {
    controleurs.current[cle]?.abort();
    setEnvois((l) => l.filter((x) => x.cle !== cle));
  };
  const reessayer = (x) => envoyerPiece(x.file, { vocal: x.vocal, duree: x.duree, cle: x.cle });

  // « + » : une seule photo passe par l'éditeur ; plusieurs photos, vidéos et fichiers partent directement.
  const surFichiers = (liste) => {
    if (liste.length === 1 && genreFichier(liste[0]) === "image" && liste[0].size <= SEUIL_UPLOAD_DIRECT) {
      setPhotoAEditer(liste[0]);
      return;
    }
    liste.forEach((f) => {
      if (genreFichier(f) === "image" && f.size <= SEUIL_UPLOAD_DIRECT) sendImage(f);
      else envoyerPiece(f);
    });
  };

  // 1.4.23 : capture d'écran (ou image copiée) collée avec Ctrl+V dans la zone de saisie : envoyée comme une
  // photo choisie (aperçu / retouche pour une seule image). Du texte collé reste un collage normal (Word copie
  // aussi une image du texte : le texte passe en premier).
  const surColler = (e) => {
    const cd = e.clipboardData;
    if (!cd || cd.getData("text/plain")) return;
    let fichiers = Array.from(cd.files || []);
    if (!fichiers.length) fichiers = Array.from(cd.items || []).filter((i) => i.kind === "file").map((i) => i.getAsFile()).filter(Boolean);
    if (!fichiers.length) return;
    e.preventDefault();
    if (courriel) {
      toast({ title: "Image non envoyée", description: "Dans une conversation e-mail, seul le texte est envoyé pour l'instant.", variant: "destructive" });
      return;
    }
    if (groupeSupprime) return;
    const horodatage = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const nommes = fichiers.slice(0, 10).map((f, i) => {
      if (f.name && !/^image\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name)) return f;
      const ext = ((f.type || "image/png").split("/")[1] || "png").replace("jpeg", "jpg");
      return new File([f], `capture-${horodatage}${i ? `-${i + 1}` : ""}.${ext}`, { type: f.type || "image/png" });
    });
    surFichiers(nommes);
  };

  // 1.4.20 : partage reçu d'une autre app -> le texte va dans la zone de saisie, les fichiers partent ici.
  useEffect(() => {
    if (!conversation?.id) return;
    const p = prendrePartage();
    if (!p) return;
    if (p.texte) setDraft((d) => (d ? `${d}\n${p.texte}` : p.texte));
    if (p.fichiers?.length) surFichiers(p.fichiers);
    if (p.refuses) {
      toast({ title: "Partage incomplet", description: `${p.refuses} fichier(s) n'ont pas pu être joints (plus de 500 Mo, plus de 10 fichiers ou illisibles).`, variant: "destructive" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id]);

  const enr = useEnregistreur({
    onTermine: (fichier, duree) => envoyerPiece(fichier, { vocal: true, duree }),
    onErreur: (message) => toast({ title: "Message vocal", description: message, variant: "destructive" }),
  });

  // Recherche (bouton i) : la conversation défile jusqu'au message, qui est mis en évidence 2 secondes.
  const allerAuMessage = (id) => {
    setTimeout(() => {
      document.getElementById(`msg-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      setSurligne(id);
      setTimeout(() => setSurligne(null), 2000);
    }, 150);
  };

  // 1.4.25 (lot C) : glisser un message vers la droite pour y répondre.
  const repondreGlisse = useGlisserRepondre((m) => { setReplyTo(m); setTimeout(() => champRef.current?.focus?.(), 50); });

  // 1.4.25 (lot C) : épingler / désépingler (un message à la fois, visible par tous en haut de la conversation).
  const epingler = async (m) => {
    const deja = conversation?.message_epingle?.id === m?.id;
    try {
      await base44.functions.invoke("epinglerMessage", { conversation_id: conversation.id, message_id: m && !deja ? m.id : null });
    } catch (e) {
      toast({ title: "Épingler", description: e.message, variant: "destructive" });
    }
  };
  const allerAuMessageEpingle = (id) => {
    if (document.getElementById(`msg-${id}`)) allerAuMessage(id);
    else toast({ title: "Message épinglé", description: "Ce message est plus ancien : remontez la conversation pour le voir." });
  };

  const openPhoto = (m) => {
    const imgs = messages.filter((x) => x.image_url).map((x) => x.image_url);
    const idx = imgs.indexOf(m.image_url);
    setViewer({ images: imgs, index: idx < 0 ? 0 : idx });
  };

  const reactionsDe = (m) => {
    const l = reactionsLocales[m.id];
    return l && Date.now() - l.t < 8000 ? l.r : m.reactions || {};
  };
  const reagir = async (m, emoji) => {
    const avant = reactionsDe(m);
    const apres = appliquerReaction(avant, user.id, emoji);
    setReactionsLocales((x) => ({ ...x, [m.id]: { r: apres, t: Date.now() } }));
    try {
      const res = await base44.functions.invoke("reactMessage", { message_id: m.id, emoji: apres[user.id] ? emoji : "" });
      if (res?.data?.reactions) setReactionsLocales((x) => ({ ...x, [m.id]: { r: res.data.reactions, t: Date.now() } }));
    } catch (e) {
      setReactionsLocales((x) => ({ ...x, [m.id]: { r: avant, t: Date.now() } }));
      toast({ title: "Réaction non envoyée", description: e.message, variant: "destructive" });
    }
  };

  const deleteMessage = async (m) => {
    try {
      await base44.entities.Message.delete(m.id);
    } catch (e) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    const t = editText.trim();
    if (!t) return;
    try {
      await base44.entities.Message.update(editing.id, { text: t });
      setEditing(null);
    } catch (e) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
  };

  // Long-press / right-click to open the action menu
  const openMenuAt = (m, pos) => setMenu({ msg: m, x: pos.x, y: pos.y });
  const onPointerDownMenu = (e, m) => {
    pressPoint.current = { x: e.clientX, y: e.clientY };
    pressTimer.current = setTimeout(
      () => openMenuAt(m, pressPoint.current),
      500
    );
  };
  const cancelPress = () => clearTimeout(pressTimer.current);
  // 1.3.35 : le doigt bouge (barre d'un audio ou d'une vidéo, défilement) : pas de menu.
  const onPointerMoveMenu = (e) => {
    if (Math.abs(e.clientX - pressPoint.current.x) > 10 || Math.abs(e.clientY - pressPoint.current.y) > 10) cancelPress();
  };
  const onContextMenuMenu = (e, m) => {
    e.preventDefault();
    openMenuAt(m, { x: e.clientX, y: e.clientY });
  };

  // Conversation pas encore chargée : simple indicateur de chargement, sans texte.
  if (!conversation) {
    return (
      <div className="flex justify-center py-24" role="status" aria-label="Chargement">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }

  const otherParticipants = (conversation.participant_ids || []).filter(
    (id) => id !== user.id
  );
  const repliedOf = (id) => messages.find((x) => x.id === id);
  // 1.3.35 : « vu » façon Messenger : la photo de chaque lecteur sous le dernier message qu'il a lu.
  // 1.4.22 (lot 3) : « supprimer pour moi » cache les messages d'avant ; groupe supprimé pour tous.
  const masqueLe = conversation.masques && conversation.masques[user.id] ? new Date(conversation.masques[user.id]).getTime() : 0;
  const groupeSupprime = Boolean(conversation.supprime);
  // 1.4.22 : conversation e-mail (chay@chay.fr) : réponses envoyées par e-mail, texte seulement.
  const courriel = conversation.courriel && conversation.courriel.email ? conversation.courriel : null;
  const visibles = messages.filter(isRenderableMessage).filter((m) => !masqueLe || new Date(m.created_date).getTime() > masqueLe);
  // Premier message non lu à l'ouverture (avant qu'il soit marqué lu) : repère « Nouveaux messages ».
  if (nonLu.current.conv !== conversation.id && visibles.length) {
    const premier = visibles.find((m) => m.sender_id !== user.id && !m.evenement && !(m.read_by || []).includes(user.id));
    nonLu.current = { conv: conversation.id, id: premier ? premier.id : null };
  }
  const basculerSelection = (m) => setSelection((l) => (l ? (l.includes(m.id) ? l.filter((x) => x !== m.id) : [...l, m.id]) : [m.id]));
  const messagesChoisis = (selection || []).map((id) => visibles.find((m) => m.id === id)).filter(Boolean);
  const copierSelection = () => {
    const t = messagesChoisis.filter((m) => m.text).map((m) => m.text).join("\n");
    if (t) navigator.clipboard?.writeText(t).catch(() => {});
    toast({ title: t ? "Copié" : "Rien à copier" });
    setSelection(null);
  };
  const supprimerSelection = async () => {
    const miens = messagesChoisis.filter((m) => m.sender_id === user.id);
    if (!miens.length) { toast({ title: "Vous ne pouvez supprimer que vos messages" }); return; }
    for (const m of miens) await deleteMessage(m);
    toast({ title: `${miens.length} message${miens.length > 1 ? "s" : ""} supprimé${miens.length > 1 ? "s" : ""}` });
    setSelection(null);
  };
  const vus = positionsVu(visibles, otherParticipants);
  const profilDe = (uid) => profiles.find((p) => p.created_by_id === uid) || { created_by_id: uid, display_name: nameOf(uid) };
  const dernier = visibles[visibles.length - 1];
  // 1.4.31 : la pastille « Réagir » n'apparaît que sur le dernier message de la discussion (comme Messenger).
  const dernierMessage = [...visibles].reverse().find((x) => !x.evenement);
  const typer = conversation.typing_user_id ? profilDe(conversation.typing_user_id) : null;

  // Plein écran façon Messenger : la conversation occupe tout l'écran (nom en
  // haut, derniers messages et barre d'envoi toujours visibles), rendue par
  // portal vers document.body pour échapper aux transformations d'animation
  // de la page (framer-motion) et au décalage du chrome de l'application.
  return createPortal(
<div className="fixed inset-0 z-[55] flex flex-col w-full bg-background overflow-hidden">
      <style>{CSS_MESSAGES}</style>
      {/* 1.3.35 : fond « Aurore » derrière la conversation */}
      <FondSection cle="messages" sombre={sombre} absolu />
      {/* Header */}
      <div
        className="relative z-[2] flex items-center gap-2.5 bg-background/85 backdrop-blur-xl border-b border-border px-3 py-2.5"
        style={{ paddingTop: "calc(var(--sa-top) + 0.625rem)" }}
      >
        <button
          onClick={onBack}
          className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted shrink-0"
          aria-label="Retour"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <Avatar name={title} src={avatarUrl} size={40} online={online} userId={!isGroup && !automatique && !courriel ? otherId : undefined} />
        <div className="flex-1 min-w-0">
          <div className="font-bold truncate leading-tight">
            {otherId ? <MemberName userId={otherId} fallback={title} /> : title}
          </div>
          <div className="text-xs text-foreground/50 truncate leading-tight">
            <StatutEnTete ecrit={typing} statut={statusText} />
          </div>
        </div>
        {/* 1.4.19 : appels vocal / vidéo (pas avec soi-même ni avec le compte automatique Chay). */}
        {!soi && !automatique && !groupeSupprime && !courriel && (
          <>
            <button
              onClick={() => lancerAppel(conversation.id, "audio")}
              className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted shrink-0 text-primary"
              aria-label="Appel vocal"
            >
              <Phone className="h-5 w-5" />
            </button>
            <button
              onClick={() => lancerAppel(conversation.id, "video")}
              className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted shrink-0 text-primary"
              aria-label="Appel vidéo"
            >
              <Video className="h-5 w-5" />
            </button>
          </>
        )}
        {/* i : infos de la conversation (profil, recherche, photos, liens), façon Messenger */}
        <button
          onClick={() => setInfosOuvertes(true)}
          className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted shrink-0 text-primary"
          aria-label="Infos de la conversation"
        >
          <Info className="h-5 w-5" />
        </button>
      </div>

      {/* 1.4.18 : groupe : appel en cours sans moi -> « Rejoindre » (comme Messenger). */}
      {isGroup && <BandeauAppelEnCours conversationId={conversation.id} userId={user.id} />}
      {/* 1.4.25 (lot C) : message épinglé */}
      {conversation.message_epingle?.id && (
        <div className="relative z-[3] flex items-center gap-2 border-b border-border bg-card/95 px-3 py-1.5 backdrop-blur">
          <button type="button" onClick={() => allerAuMessageEpingle(conversation.message_epingle.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label="Aller au message épinglé">
            <Pin className="h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block text-[0.7rem] font-semibold text-foreground/55">Message épinglé · {conversation.message_epingle.auteur}</span>
              <span className="block truncate text-sm">{conversation.message_epingle.apercu}</span>
            </span>
          </button>
          {!groupeSupprime && (
            <button type="button" onClick={() => epingler(null)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-foreground/50 hover:bg-muted" aria-label="Désépingler">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      {/* 1.4.22 (lot 4) : barre de sélection */}
      {selection && (
        <div className="relative z-[3] flex items-center gap-2 border-b border-border bg-card/95 px-3 py-2 backdrop-blur">
          <button type="button" onClick={() => setSelection(null)} aria-label="Annuler la sélection" className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"><X className="h-5 w-5" /></button>
          <span className="flex-1 text-sm font-bold">{selection.length} sélectionné{selection.length > 1 ? "s" : ""}</span>
          <button type="button" disabled={!selection.length} onClick={copierSelection} className="rounded-full px-3 py-1.5 text-xs font-bold hover:bg-muted disabled:opacity-40">Copier</button>
          <button type="button" disabled={!selection.length || groupeSupprime} onClick={() => setTransfert(selection)} className="rounded-full px-3 py-1.5 text-xs font-bold text-primary hover:bg-muted disabled:opacity-40">Transférer</button>
          <button type="button" disabled={!selection.length} onClick={supprimerSelection} className="rounded-full px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-500/10 disabled:opacity-40">Supprimer</button>
        </div>
      )}
      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={surDefilement}
        className="relative z-[1] flex-1 overflow-y-auto overflow-x-hidden px-3 md:px-6 py-4 space-y-1 selectable mx-auto w-full max-w-3xl"
      >
        {messages.length === 0 ? (
          <div className="py-16 text-center text-foreground/40 text-sm">
            Aucun message pour le moment. Écrivez le premier !
          </div>
        ) : visibles.map((m, i, visibleMessages) => (
          <React.Fragment key={`f-${m.id}`}>
          {/* 1.4.22 (lot 4) : séparateur par jour et repère « Nouveaux messages » */}
          {!memeJour(m.created_date, visibleMessages[i - 1]?.created_date) && (
            <div className="my-3 flex items-center gap-3 px-2 text-[0.75rem] font-semibold text-foreground/45" role="separator">
              <span className="h-px flex-1 bg-border" />
              <span className="first-letter:uppercase">{libelleJour(m.created_date)}</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          )}
          {nonLu.current.id === m.id && (
            <div className="my-2 flex items-center gap-3 px-2 text-[0.75rem] font-bold text-primary" role="separator">
              <span className="h-px flex-1 bg-primary/40" />
              Nouveaux messages
              <span className="h-px flex-1 bg-primary/40" />
            </div>
          )}
          {(() => {
          // 1.4.31 : message supprimé -> à SA place, du côté de la personne qui l'avait écrit (bulle en pointillés).
          const ev = (() => { if (typeof m.evenement !== "string") return m.evenement; try { return JSON.parse(m.evenement); } catch { return null; } })();
          if (ev && ev.action === "message_supprime") {
            const moiActeur = ev.acteur === user.id;
            return (
              <div key={m.id} className={`my-1 flex items-end gap-2 ${moiActeur ? "justify-end" : "justify-start"}`}>
                {!moiActeur && (
                  <MessageAvatar
                    profile={profiles.find((p) => p.created_by_id === ev.acteur)}
                    fallbackName={m.text}
                    visible
                    onClick={() => navigate(`/profile/${ev.acteur}`)}
                  />
                )}
                <div className="max-w-[82%] rounded-[12px] border border-dashed border-border px-3.5 py-2 text-sm italic text-foreground/50">
                  {moiActeur ? "Vous avez supprimé un message" : m.text}
                </div>
              </div>
            );
          }
          // 1.4.22 (lot 3) : événement du groupe (ajouté, retiré, renommé…) : centré, sans bulle ni menu.
          if (m.evenement) {
            return (
              <div key={m.id} className="chay-evenement my-2 flex justify-center px-6">
                <span className="max-w-full rounded-full bg-muted/80 px-3 py-1 text-center text-xs font-medium text-foreground/65">
                  {m.text} · {fmtTime(m.created_date)}
                </span>
              </div>
            );
          }
          const mine = m.sender_id === user.id;
          const pj = aPieceJointe(m) ? m.piece_jointe : null;
          // Photo seule, vidéo ou photo jointe : sans bulle autour.
          const aMedia = !!m.image_url || !!(pj && (pj.genre === "video" || pj.genre === "image"));
          const imageOnly = (!!m.image_url || (pj && (pj.genre === "video" || pj.genre === "image"))) && !m.text;
          const nouveau = new Date(m.created_date).getTime() > ouvertLe.current - 1500;
          // « Like » (1.3.27) : un message fait d'un seul pouce 👍 s'affiche en grand, sans bulle (comme Messenger).
          const like = !m.image_url && !pj && String(m.text || "").trim() === LIKE;
          // 1.4.18 : carte d'appel façon Messenger (avec « Rappeler »), au lieu d'une bulle de texte.
          const infoAppel = !m.image_url && !pj ? appelDuMessage(m) : null;
          const repliedMessage = m.reply_to_id
            ? repliedOf(m.reply_to_id)
            : null;
          const replied = isRenderableMessage(repliedMessage)
            ? repliedMessage
            : null;
          const prev = visibleMessages[i - 1];
          const next = visibleMessages[i + 1];
          const sameSender = prev && prev.sender_id === m.sender_id;
          const gap = prev
            ? new Date(m.created_date).getTime() -
              new Date(prev.created_date).getTime()
            : Infinity;
          const grouped = sameSender && gap <= 60000;
          const nextSame =
            next && next.sender_id === m.sender_id &&
            new Date(next.created_date).getTime() -
              new Date(m.created_date).getTime() <=
              60000;
          const isLastOfGroup = !nextSame;
          const peutGlisser = !selection && editing?.id !== m.id && !groupeSupprime && !automatique;
          const avecActions = !selection && !automatique && !infoAppel && !m.sondage && editing?.id !== m.id;
          // 1.4.31 : seulement si le dernier message vient de l'AUTRE personne (si j'ai répondu en dernier : aucune).
          const avecReaction = avecActions && m === dernierMessage && !mine;
          const rsMsg = resumeReactions(reactionsDe(m));
          return (
            <div
              key={m.id}
              id={`msg-${m.id}`}
              {...repondreGlisse.props(m, peutGlisser)}
              style={{ touchAction: "pan-y" }}
              className={`relative flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${nouveau ? (mine ? "chay-msg-moi" : "chay-msg-autre") : ""} ${
                grouped ? "mt-0.5" : "mt-2.5"
              } ${surligne === m.id ? "rounded-[12px] bg-primary/15 transition-colors" : ""}`}
            >
              {peutGlisser && (
                <span data-icone-reponse className="pointer-events-none absolute -left-8 bottom-2 grid h-7 w-7 place-items-center rounded-full bg-muted text-foreground/70" style={{ opacity: 0 }} aria-hidden="true">
                  <Reply className="h-4 w-4" />
                </span>
              )}
              {!mine && (
                <MessageAvatar
                  profile={profiles.find((p) => p.created_by_id === m.sender_id)}
                  fallbackName={m.sender_name}
                  visible={isLastOfGroup}
                  onClick={() => navigate(`/profile/${m.sender_id}`)}
                />
              )}
              <div className="max-w-[82%] md:max-w-md">
                {!grouped && (
                  <div
                    className={`text-[0.75rem] text-foreground/45 mb-1 ${
                      mine ? "text-right" : "text-left"
                    }`}
                  >
                    {fmtTime(m.created_date)}
                  </div>
                )}
                {replied && (
                  <div
                    className={`mb-1 rounded-lg px-2.5 py-1 text-xs border-l-2 ${
                      mine
                        ? "border-white/60 bg-white/10 text-white/70"
                        : "border-primary bg-primary/10 text-foreground/70"
                    }`}
                  >
                    <div className="font-bold">{nomCourt(replied.sender_id, replied.sender_name)}</div>
                    {(replied.text || replied.image_url || aPieceJointe(replied)) && (
                      <div className="truncate">
                        {replied.text || (replied.image_url ? "📷 Photo" : apercuPiece(replied.piece_jointe))}
                      </div>
                    )}
                  </div>
                )}
                {editing?.id === m.id && (
                  <div className="rounded-2xl border border-primary/40 bg-card p-2">
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      rows={2}
                      autoFocus
                      className="w-full bg-transparent outline-none text-sm resize-none selectable"
                    />
                    <div className="flex justify-end gap-2 mt-1">
                      <button onClick={() => setEditing(null)} className="px-3 py-1 rounded-full text-xs font-bold border border-border hover:bg-muted">Annuler</button>
                      <button onClick={saveEdit} className="px-3 py-1 rounded-full text-xs font-bold bg-primary text-primary-foreground">OK</button>
                    </div>
                  </div>
                )}
                {/* 1.4.31 : façon Messenger — Réagir accroché sous le coin de la DERNIÈRE bulle, Transférer en rond à côté de chaque bulle. */}
                <div className={`flex items-center gap-2 ${mine ? "flex-row-reverse" : ""} ${avecReaction || rsMsg.total > 0 ? "mb-5" : ""}`}>
                <div className="relative w-fit min-w-0 max-w-full">
                <div
                  onPointerDown={(e) => { if (!selection) onPointerDownMenu(e, m); }}
                  onPointerUp={cancelPress}
                  onPointerMove={onPointerMoveMenu}
                  onPointerLeave={cancelPress}
                  onPointerCancel={cancelPress}
                  onContextMenu={(e) => { if (selection) { e.preventDefault(); return; } onContextMenuMenu(e, m); }}
                  onClickCapture={selection ? (e) => { e.preventDefault(); e.stopPropagation(); basculerSelection(m); } : undefined}
                  className={`w-fit max-w-full rounded-[12px] cursor-pointer select-none transition active:scale-[0.99] ${selection?.includes(m.id) ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""} ${editing?.id === m.id ? "hidden" : ""} ${
                    imageOnly || like || infoAppel || m.sondage
                      ? "p-0 bg-transparent border-0 shadow-none"
                      : `px-3.5 py-2 ${mine ? "brand-gradient text-white rounded-br-[4px]" : "bg-card border border-border rounded-bl-[4px]"}`
                  }`}
                  style={mine && !(imageOnly || like || infoAppel || m.sondage) ? styleBulle(conversation.couleur) : undefined}
                >
                  {m.transfere && <div className={`mb-0.5 text-[0.7rem] italic ${mine ? "text-white/75" : "text-foreground/50"}`}>↪ Transféré</div>}
                  {isGroup && !mine && !grouped && (
                    <div className="text-[0.75rem] font-semibold leading-tight text-primary mb-0.5">
                      {/* 1.3.35 : en groupe, le prénom seul, en plus petit */}
                      {m.courriel?.sens === "entrant"
                        ? <>{m.sender_name || m.courriel.de} <span className="font-normal text-foreground/50">· e-mail</span></>
                        : <MemberName userId={m.sender_id} fallback={m.sender_name} prenom />}
                    </div>
                  )}
                  {m.image_url && (
                    <button
                      type="button"
                      onClick={() => openPhoto(m)}
                      className={`block overflow-hidden focus:outline-none ${imageOnly ? "rounded-[10px]" : "rounded-[8px] mb-1"} max-w-[240px] md:max-w-[280px]`}
                      aria-label={`Agrandir la photo envoyée par ${m.sender_name || "Membre"}`}
                    >
                      {/* 1.3.43 : la photo garde ses vraies proportions (avant : cadre fixe de 192 px de haut, la photo
                          était étirée ou écrasée). Très haute : coupée proprement à 320 px, sans déformation. */}
                      <img
                        src={m.image_url}
                        alt={`Photo envoyée par ${m.sender_name || "Membre"}`}
                        loading="lazy"
                        decoding="async"
                        className="block h-auto w-full min-h-[6rem] max-h-80 bg-black/20 object-cover"
                      />
                    </button>
                  )}
                  {pj && (
                    <div className={m.text ? "mb-1" : ""}>
                      <PieceJointeBulle pj={pj} mine={mine} graine={m.id} date={m.created_date || m.created} onVoirPhoto={(url) => setViewer({ images: [url], index: 0 })} />
                    </div>
                  )}
                  {m.sondage ? (
                    <SondageBulle message={m} userId={user.id} onErreur={(d) => toast({ title: "Sondage", description: d, variant: "destructive" })} />
                  ) : infoAppel ? (
                    <CarteAppel appel={infoAppel} moi={mine} heure={fmtTime(m.created_date)} onRappeler={() => lancerAppel(conversation.id, infoAppel.type === "video" ? "video" : "audio")} />
                  ) : like ? (
                    <div className={`text-5xl leading-none ${nouveau ? "chay-msg-pouce" : ""}`} role="img" aria-label="J'aime">{LIKE}</div>
                  ) : m.text ? (
                    <div className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      <TexteAvecLiens texte={m.text} clair={mine} noms={nomsDiscussion} />
                      {/* 1.4.10 : le site partagé s'affiche (image, titre, résumé). */}
                      {!automatique && <ApercuLien texte={m.text} clair={mine} />}
                    </div>
                  ) : null}
                  {/* 1.4.9 : message de bienvenue de « Chay » : boutons guide, FAQ, profil, notifications, réunions. */}
                  {automatique && !mine && estBienvenue(m.text) && <CarteBienvenue userId={user?.id} />}
                  {/* 1.4.13 : « En service » : la personne choisit si les membres peuvent la contacter. */}
                  {automatique && !mine && estDemandeService(m.text) && <CarteService />}
                </div>
                {/* 1.4.31 : UNE seule pastille accrochée au coin de la bulle : sur le dernier message reçu, elle sert à
                    réagir (et montre les réactions déjà posées) ; ailleurs, elle montre les réactions (qui a réagi). */}
                {avecReaction ? (
                  <ActionsMessage
                    mine={mine}
                    maReaction={reactionsDe(m)[user.id]}
                    resume={rsMsg}
                    onReact={(e) => reagir(m, e)}
                  />
                ) : rsMsg.total > 0 && (
                  <div className={`absolute -bottom-[18px] z-[2] ${mine ? "-left-1" : "-right-1"}`}>
                    <motion.button
                      key={`${rsMsg.emojis.join("")}-${rsMsg.total}`}
                      type="button"
                      onClick={() => setVoirReactions(m)}
                      initial={{ scale: 0.3, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 600, damping: 20 }}
                      className="flex h-[26px] items-center gap-0.5 rounded-full border border-border bg-card px-2 text-[0.8125rem] leading-none ring-2 ring-background"
                      aria-label={`${rsMsg.total} réaction${rsMsg.total > 1 ? "s" : ""} : voir qui a réagi`}
                    >
                      {rsMsg.emojis.map((e) => <span key={e} aria-hidden="true">{e}</span>)}
                      {rsMsg.total > 1 && <span className="ml-0.5 text-[0.75rem] font-semibold tabular-nums text-foreground/60">{rsMsg.total}</span>}
                    </motion.button>
                  </div>
                )}
                </div>
                {/* 1.4.31 : le rond « transférer » seulement sur les photos et vidéos (les textes : appui long > Transférer). */}
                {avecActions && !groupeSupprime && aMedia && <BoutonTransfert onForward={() => setTransfert([m.id])} />}
                </div>
                {mine && m.courriel?.sens === "sortant" && (
                  <div className={`mt-0.5 text-right text-[0.7rem] ${m.courriel.statut === "envoye" ? "text-foreground/50" : "text-red-600"}`}>
                    {m.courriel.statut === "envoye" ? `✉️ Envoyé par e-mail à ${m.courriel.a}` : `⚠️ E-mail non envoyé${m.courriel.erreur ? ` : ${m.courriel.erreur}` : ""}`}
                  </div>
                )}
                <VuPar
                  lecteurs={(vus[m.id] || []).map(profilDe)}
                  envoye={mine && m === dernier && !(vus[m.id] || []).length}
                  distribue={mine && m === dernier && estDistribue(m, otherParticipants.map(profilDe))}
                  groupe={isGroup}
                />
              </div>
            </div>
          );
          })()}
          </React.Fragment>
        ))}
        {/* 1.3.35 : envois en cours (barre de progression dans la bulle) */}
        <AnimatePresence initial={false}>
          {envois.map((x) => (
            <motion.div
              key={x.cle}
              className="mt-2 flex justify-end"
              initial={{ opacity: 0, y: 16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              style={{ transformOrigin: "100% 100%" }}
            >
              <div className="w-[15.5rem] max-w-[82%] rounded-[12px] rounded-br-[4px] brand-gradient px-3.5 py-2.5 text-white">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="min-w-0 flex-1 truncate">{x.genre === "vocal" ? "🎤 Message vocal" : apercuPiece({ genre: x.genre, nom: x.nom })}</span>
                  {x.erreur ? (
                    <button type="button" onClick={() => reessayer(x)} className="flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-xs" aria-label="Réessayer l'envoi">
                      <RotateCw className="h-3.5 w-3.5" /> Réessayer
                    </button>
                  ) : (
                    <span className="shrink-0 text-xs tabular-nums text-white/85">{Math.round(x.progres)} %</span>
                  )}
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
                  <div className="h-full rounded-full bg-white transition-[width] duration-300 ease-out" style={{ width: `${x.erreur ? 100 : Math.max(4, x.progres)}%`, opacity: x.erreur ? 0.35 : 1 }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[0.75rem] text-white/80">
                  <span className="truncate">{x.erreur || "Envoi…"}</span>
                  <button type="button" onClick={() => annulerEnvoi(x.cle)} className="shrink-0 font-semibold underline-offset-2 hover:underline">Annuler</button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        <BulleEcrit visible={typing === true} profil={typer} nom={typer ? nomCourt(typer.created_by_id, typer.display_name) : ""} />
        {loinDuBas && (
          <div className="pointer-events-none sticky bottom-3 z-[3] flex justify-center pt-2">
            <button
              type="button"
              onClick={redescendre}
              aria-label="Revenir aux derniers messages"
              className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-primary shadow-lg transition active:scale-90"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {/* Reply preview */}
      {replyTo && (
        <div className="relative z-[2] border-t border-border bg-muted/80 backdrop-blur-md px-3 py-2 flex items-center gap-2">
          <Reply className="h-4 w-4 text-primary shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-primary">
              {nomCourt(replyTo.sender_id, replyTo.sender_name)}
            </div>
            {(replyTo.text || replyTo.image_url || aPieceJointe(replyTo)) && (
              <div className="text-xs text-foreground/60 truncate">
                {replyTo.text || (replyTo.image_url ? "📷 Photo" : apercuPiece(replyTo.piece_jointe))}
              </div>
            )}
          </div>
          <button
            onClick={() => setReplyTo(null)}
            className="h-7 w-7 grid place-items-center rounded-full hover:bg-muted"
            aria-label="Annuler la réponse"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {groupeSupprime ? (
        <div
          className="relative z-10 border-t border-border bg-background/95 px-4 py-3 text-center text-sm text-foreground/70"
          style={{ paddingBottom: "max(0.75rem, var(--sa-bottom))" }}
          role="status"
        >
          <p className="font-semibold">Ce groupe a été supprimé.</p>
          <p className="text-xs text-foreground/55">On ne peut plus y écrire ni y appeler. L'historique reste visible ici.</p>
          <button type="button" onClick={async () => { try { await base44.functions.invoke("groupeMasquer", { conversation_id: conversation.id }); onBack?.(); } catch { /* réessayer */ } }} className="mt-2 rounded-full border border-border px-4 py-1.5 text-xs font-bold">
            Supprimer pour moi
          </button>
        </div>
      ) : automatique ? (
        <div
          className="relative z-10 border-t border-border bg-background/95 px-4 py-3 text-center text-xs text-foreground/60"
          style={{ paddingBottom: "max(0.75rem, var(--sa-bottom))" }}
        >
          Message automatique de Chay : on ne peut pas y répondre.
        </div>
      ) : (
      <>
      {/* Composer */}
      <div
        className="relative z-10 bg-background/95 backdrop-blur-md border-t border-border px-3 py-2 safe-area-pb"
        style={{ paddingBottom: "max(0.5rem, var(--sa-bottom))" }}
      >
        <AnimatePresence>
          {showEmoji && (
            <motion.div
              className="absolute bottom-full left-2 right-2 mb-2"
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97, transition: { duration: 0.15 } }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              style={{ transformOrigin: "90% 100%" }}
            >
              <EmojiPicker onPick={(em) => setDraft((d) => d + em)} />
            </motion.div>
          )}
        </AnimatePresence>
        <input
          ref={galerieRepli}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ""; if (l.length) surFichiers(l, "medias"); }}
        />
        <MenuPlus ouvert={menuPlus} onFermer={() => setMenuPlus(false)} onFichiers={surFichiers} onPosition={envoyerPosition}
          onGalerie={galerieNativePossible() ? ouvrirGalerie : undefined}
          onSondage={isGroup && !groupeSupprime && !courriel ? () => setCreerSondage(true) : undefined} />
        {creerSondage && <CreerSondage conversationId={conversation.id} onFermer={() => setCreerSondage(false)} onCree={onRefresh} />}
        {courriel && signatureOuverte && <SignatureCourriel onFermer={() => setSignatureOuverte(false)} />}
        {courriel && (
          <p className="mx-auto mb-1.5 w-full max-w-3xl px-1 text-[0.72rem] leading-snug text-foreground/55">
            ✉️ Conversation e-mail avec <span className="font-semibold">{courriel.email}</span> : votre réponse part par e-mail depuis votre adresse @chay.fr (texte seulement).{" "}
            <button type="button" onClick={() => setSignatureOuverte((o) => !o)} className="font-semibold text-primary underline underline-offset-2">Ma signature</button>
          </p>
        )}

        {/* 1.3.35 : + (fichiers) · appareil photo · galerie · micro (vocal) | champ | emoji · 👍 / Envoyer.
            Dès qu'on écrit, l'appareil photo, la galerie et le micro se replient pour laisser la place au texte. */}
        <div className="relative flex items-end gap-1.5 w-full max-w-3xl mx-auto">
          <ListeMentions mention={mention} />
          {!enr.actif && !courriel && (
            <motion.button
              type="button"
              onClick={() => { setShowEmoji(false); setGalerieOuverte(false); setMenuPlus((o) => !o); }}
              animate={{ scale: menuPlus ? 1.08 : 1 }}
              whileTap={{ scale: 0.88 }}
              transition={{ type: "spring", stiffness: 500, damping: 26 }}
              className={`h-10 w-10 shrink-0 grid place-items-center rounded-full transition ${menuPlus ? "bg-primary text-primary-foreground" : "text-primary hover:bg-muted"}`}
              aria-label="Joindre un fichier"
              data-bouton-plus
              aria-expanded={menuPlus}
            >
              <Plus className="h-6 w-6" />
            </motion.button>
          )}

          <AnimatePresence initial={false}>
            {!draft.trim() && !enr.actif && !courriel && (
              <motion.div
                key="outils"
                className="flex shrink-0 items-end gap-1.5 overflow-hidden"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: "auto", opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              >
                <button
                  onClick={() => cameraRef.current?.click()}
                  className="h-10 w-10 shrink-0 grid place-items-center rounded-full hover:bg-muted text-foreground/60"
                  aria-label="Prendre une photo"
                >
                  <Camera className="h-5 w-5" />
                </button>
                <button
                  onClick={() => (galerieNativePossible() ? (galerieOuverte ? setGalerieOuverte(false) : ouvrirGalerie()) : fileRef.current?.click())}
                  className={`h-10 w-10 shrink-0 grid place-items-center rounded-full hover:bg-muted ${galerieOuverte ? "text-primary bg-muted" : "text-foreground/60"}`}
                  aria-label="Photos et vidéos"
                  aria-expanded={galerieNativePossible() ? galerieOuverte : undefined}
                >
                  <ImageIcon className="h-5 w-5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhotoAEditer(f); e.target.value = ""; }} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhotoAEditer(f); e.target.value = ""; }} />

          {/* Micro : reste à sa place pendant l'enregistrement (le doigt reste dessus) */}
          {!draft.trim() && enr.etat !== "mainsLibres" && !courriel && <BoutonMicro enr={enr} onGlisse={setGlisse} />}

          {enr.actif ? (
            <BarreEnregistrement enr={enr} glisse={glisse} />
          ) : (
            /* Entrée = à la ligne (téléphone et ordinateur) ; l'envoi se fait seulement avec le bouton Envoyer.
               Le champ grandit avec le texte (jusqu'à 6 lignes environ, puis défilement). */
            <textarea
              ref={champRef}
              value={draft}
              onChange={(e) => {
                onDraftChange(e);
                const el = e.target;
                el.style.height = "auto";
                el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
                mention.maj();
              }}
              onSelect={mention.maj}
              onKeyDown={mention.onKeyDown}
              onBlur={() => setTimeout(mention.fermer, 150)}
              onFocus={() => { setMenuPlus(false); setGalerieOuverte(false); }}
              onPaste={surColler}
              rows={1}
              enterKeyHint="enter"
              placeholder="Message…"
              className="flex-1 min-w-0 max-h-36 resize-none rounded-3xl border border-border bg-card px-4 py-2.5 text-sm leading-5 outline-none focus:border-primary shadow-inner transition-[border-color]"
            />
          )}

          {enr.etat === "mainsLibres" ? (
            <EnvoyerVocal enr={enr} />
          ) : !enr.actif && (
            <>
              {/* Emoji, à côté de J'aime / Envoyer (1.3.35) */}
              <button
                onClick={() => { setMenuPlus(false); setGalerieOuverte(false); setShowEmoji((s) => !s); }}
                className={`h-10 w-10 shrink-0 grid place-items-center rounded-full hover:bg-muted transition ${
                  showEmoji ? "text-primary bg-muted" : "text-foreground/60"
                }`}
                aria-label="Emojis"
                aria-expanded={showEmoji}
              >
                <Smile className="h-5 w-5" />
              </button>
              {/* Champ vide : 👍 (envoyé aussitôt, en grand) ; dès qu'on écrit : Envoyer, qui tourne en apparaissant. */}
              <AnimatePresence mode="popLayout" initial={false}>
                {draft.trim() || sending ? (
                  <motion.button
                    key="envoyer"
                    onClick={() => send()}
                    disabled={sending}
                    initial={{ scale: 0.3, rotate: -90, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.3, rotate: 90, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 520, damping: 26 }}
                    whileTap={{ scale: 0.88 }}
                    className="h-10 w-10 shrink-0 grid place-items-center rounded-full brand-gradient text-white disabled:opacity-50 shadow-lg"
                    aria-label="Envoyer"
                  >
                    {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5 ml-0.5" />}
                  </motion.button>
                ) : (
                  <motion.button
                    key="pouce"
                    onClick={() => send(LIKE)}
                    initial={{ scale: 0.3, rotate: 60, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.3, rotate: -60, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 520, damping: 24 }}
                    whileTap={{ scale: 1.35, rotate: -12 }}
                    className="h-10 w-10 shrink-0 grid place-items-center rounded-full text-[1.65rem] leading-none"
                    aria-label="Envoyer un pouce"
                  >
                    <span aria-hidden="true">{LIKE}</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </>
          )}
        </div>
        {galerieOuverte && (
          <GalerieMessages
            onFermer={() => setGalerieOuverte(false)}
            onEnvoyer={(fichiers) => { setGalerieOuverte(false); surFichiers(fichiers, "medias"); }}
            onReplier={() => { setGalerieOuverte(false); galerieRepli.current?.click(); }}
          />
        )}
      </div>
      </>
      )}

      {menu && (
        <MessageActionMenu
          position={{ x: menu.x, y: menu.y }}
          mine={menu.msg.sender_id === user.id}
          canEdit={menu.msg.sender_id === user.id && !!menu.msg.text && !menu.msg.sondage && !menu.msg.courriel}
          onReply={() => setReplyTo(menu.msg)}
          onEdit={() => {
            setEditing(menu.msg);
            setEditText(menu.msg.text || "");
          }}
          onCopy={() => {
            if (menu.msg.text)
              navigator.clipboard
                ?.writeText(menu.msg.text)
                .catch(() => {});
          }}
          onDelete={() => deleteMessage(menu.msg)}
          onForward={groupeSupprime ? undefined : () => setTransfert([menu.msg.id])}
          onSelect={() => setSelection([menu.msg.id])}
          onPin={groupeSupprime || automatique ? undefined : () => epingler(menu.msg)}
          epingle={conversation.message_epingle?.id === menu.msg.id}
          onReact={(emoji) => reagir(menu.msg, emoji)}
          maReaction={reactionsDe(menu.msg)[user.id]}
          onClose={() => setMenu(null)}
        />
      )}


      {transfert && (
        <TransfertSheet
          messageIds={transfert}
          user={user}
          onClose={() => setTransfert(null)}
          onDone={(n, nb) => { setSelection(null); toast({ title: "Transféré", description: `${n} message${n > 1 ? "s" : ""} vers ${nb} conversation${nb > 1 ? "s" : ""}.` }); }}
        />
      )}

      {viewer && (
        <PhotoViewer
          images={viewer.images}
          index={viewer.index}
          onClose={() => setViewer(null)}
        />
      )}

      {infosOuvertes && (
        <InfosConversation
          titre={title}
          avatar={avatarUrl}
          autreId={otherId}
          messages={messages}
          nomDe={(m) => (m.sender_id === user?.id ? "Vous" : nomCourt(m.sender_id, m.sender_name))}
          onFermer={() => setInfosOuvertes(false)}
          onAllerAuMessage={allerAuMessage}
          onVoirPhoto={openPhoto}
          groupe={isGroup ? {
            conversation,
            user,
            profiles,
            // Gestion du groupe : son admin, ou un admin de l'app (même règle que le serveur).
            peutGerer: conversation?.admin_id === user?.id || user?.role === "admin",
            onUpdated: onRefresh,
          } : null}
          actions={automatique ? null : { conversation, user, onQuitte: () => { onRefresh?.(); onBack?.(); } }}
          couleur={automatique || groupeSupprime || courriel ? null : { conversationId: conversation.id, actuelle: conversation.couleur }}
        />
      )}

      {/* 1.3.36 : qui a réagi ; toucher sa propre réaction la retire */}
      <AnimatePresence>
        {voirReactions && (
          <motion.div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setVoirReactions(null)}>
            <motion.div
              className="w-full max-w-md rounded-t-3xl border border-border bg-popover p-4 pb-[max(1rem,var(--sa-bottom))] shadow-2xl"
              initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label="Réactions"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-foreground/20" />
              <h2 className="mb-2 text-sm font-bold">Réactions</h2>
              <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
                {lecteursReactions(reactionsDe(voirReactions)).map(({ uid, emoji }) => {
                  const moi = uid === user.id;
                  const p = profilDe(uid);
                  return (
                    <li key={uid}>
                      <button
                        type="button"
                        disabled={!moi}
                        onClick={() => { reagir(voirReactions, emoji); setVoirReactions(null); }}
                        className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left enabled:hover:bg-muted"
                      >
                        <Avatar name={p.display_name} src={p.avatar_url} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{moi ? "Vous" : nomCourt(uid, p.display_name)}</span>
                          {moi && <span className="block text-xs text-foreground/50">Toucher pour retirer</span>}
                        </span>
                        <span className="text-2xl leading-none" aria-hidden="true">{emoji}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {photoAEditer && (
        <PhotoEditeur
          fichier={photoAEditer}
          onAnnuler={() => setPhotoAEditer(null)}
          onEnvoyer={(photo) => { setPhotoAEditer(null); sendImage(photo); }}
        />
      )}
    </div>,
    document.body
  );
}