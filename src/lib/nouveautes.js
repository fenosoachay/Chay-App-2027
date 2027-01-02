// 1.4.12 : nouveautés de chaque version, pour les membres (pas les changements réservés aux admins).
// - Juste après une mise à jour (première ouverture de la nouvelle version, APK ou site) : « Quoi de neuf » liste ce
//   qui a changé depuis la version déjà vue. Version sans rien de nouveau pour les membres (items: []) : rien ne s'affiche.
// - Paramètres › À propos et Accès rapide › À propos › « Découvrez » : tout l'historique, la plus récente en haut.
// À CHAQUE VERSION : ajouter son entrée EN TÊTE (même numéro que versionName d'android/app/build.gradle : vérifié
// par nouveautes.test.js), avec items: [] si rien ne change côté membres.
// Depuis la 1.4.28 (demande de l'équipe) : chaque nouvelle version = une seule ligne n("application", "Amélioration continue").
// 1.4.34 (demande de l'équipe) : les vraies modifications sont listées à nouveau, une ligne courte par changement.

/** Catégories : nom affiché et teinte (classes Tailwind, clair et sombre). */
export const CATEGORIES = {
  bible: { nom: "Bible", teinte: "bg-[#e6edff] text-[#3550c8] dark:bg-[#3550c8]/25 dark:text-[#b9c8ff]" },
  messages: { nom: "Messages", teinte: "bg-[#ffe3f1] text-[#b8327a] dark:bg-[#b8327a]/25 dark:text-[#ffb3da]" },
  multimedia: { nom: "Multimédia", teinte: "bg-[#ffeccf] text-[#a05e0a] dark:bg-[#a05e0a]/25 dark:text-[#ffd59a]" },
  jeux: { nom: "Jeux", teinte: "bg-[#dff6ea] text-[#1c7a4f] dark:bg-[#1c7a4f]/25 dark:text-[#9fe6c3]" },
  enfants: { nom: "Chay Enfants", teinte: "bg-[#fff3c4] text-[#8a6a00] dark:bg-[#8a6a00]/25 dark:text-[#ffe48a]" },
  accueil: { nom: "Accueil", teinte: "bg-[#e3f4ff] text-[#16709e] dark:bg-[#16709e]/25 dark:text-[#a8dcff]" },
  application: { nom: "Application", teinte: "bg-[#ece6ff] text-[#5a43a8] dark:bg-[#5a43a8]/25 dark:text-[#cbbcff]" },
};

const n = (cat, titre, texte = "") => ({ cat, titre, texte });
// 1.4.24 : nouveauté qui ne concerne que les admins / l'équipe : jamais montrée aux membres (admins seulement).
const nAdmin = (cat, titre, texte = "") => ({ cat, titre, texte, admin: true });

/** Historique, la version la plus récente en premier. */
export const NOUVEAUTES = [
  {
    version: "1.4.38",
    date: "janv. 2027",
    items: [
      n("jeux", "Nouveau : Jeux en ligne", "Défis de 2 à 10 joueurs en plusieurs étapes (Bible Trivia, Énigme rapide), le plus rapide gagne ; Bible Trivia solo ; défi du jour ; classement en ligne."),
      n("jeux", "Jeux en ligne : 11 jeux en étapes", "Chay Ludo, Dames, Échecs éclair, Dominos, Bataille navale, Billard, Carrom, Fléchettes, Bowling, Mini-golf et Tir à l'arc, une partie chacun, même tirage pour tous."),
      n("multimedia", "Vidéos : date dans la vidéo ouverte", "« Publié le 01.01.27 » sous le titre quand la vidéo est ouverte ; les vignettes gardent le titre seul."),
      n("application", "Fonds animés de retour", "Les fonds de l'accueil et des sections bougent de nouveau ; les boules de l'accueil montent et descendent."),
      n("application", "Taille du texte : la lecture seulement", "Le réglage agrandit la Bible, les articles et les paroles ; le reste de l'appli reste comme à 100 %, même si l'affichage du téléphone est agrandi."),
      nAdmin("application", "Admin : boutons toujours visibles", "Aperçu, notification, modifier et supprimer passent sous le titre ; date « Publié le 01.01.27 »."),
    ],
  },
  {
    version: "1.4.37",
    date: "janv. 2027",
    items: [
      n("bible", "Bible : pas de surlignage surprise", "Un verset n'est surligné que s'il est demandé (lien, recherche, notification)."),
      n("bible", "Recherche plus souple", "Fautes d'orthographe, accents oubliés ou mot coupé : les versets les plus proches s'affichent."),
      n("bible", "Assistant : retrouver un verset", "« Un verset qui dit… » : l'assistant retrouve le verset, même cité de mémoire."),
      n("application", "Nouveau chargement doré", "CHAY.FR en lettres d'or qui dansent, avec un reflet qui glisse."),
      n("multimedia", "Bouton Non-stop", "En haut de chaque playlist de musique et de Votre Playlist : à activer ou désactiver (désactivé par défaut)."),
      n("jeux", "Chay Fronde : versets à remplir", "Chaque personne éliminée dévoile un mot du verset ; niveau gagné : le verset rejoint « Mes versets »."),
      n("jeux", "Boutons « Recommencer » écrits", "Chay Fronde, Brique, Voiture et jeux à niveaux : la flèche seule est remplacée par « Recommencer »."),
      nAdmin("application", "Admin : aperçu de chaque contenu", "Vidéos, musiques, prédications, photos, YouTube et livres : vignette et bouton œil pour regarder ou écouter sans quitter l'admin."),
      n("application", "Taille du texte : tout s'adapte", "De 105 à 150 %, les lignes passent à la ligne au lieu d'écraser le texte, y compris dans l'admin ; onglets et barre des Messages lisibles."),
      n("multimedia", "Vidéos datées", "La date de publication s'affiche devant le titre (ex. 01.01.27 · Titre)."),
    ],
  },
  {
    version: "1.4.36",
    date: "déc. 2026",
    items: [
      n("application", "Nouveau chargement", "Pendant un chargement, CHAY.FR s'affiche comme un tableau d'aéroport."),
      n("multimedia", "Galerie : réactions partout", "Réactions, vues et commentaires sur toutes les photos, dans les playlists comme dans les sous-playlists."),
      n("multimedia", "Miniatures YouTube", "Toutes les vidéos YouTube ont leur miniature, aussi dans la liste « À suivre »."),
      n("multimedia", "Vidéos sans couverture", "Une image de la vidéo s'affiche à la place du motif."),
      n("multimedia", "Vidéos plus rapides", "Les vidéos démarrent plus vite : fichiers allégés et lecture dès les premières secondes."),
      n("messages", "Photos : copier et télécharger", "Deux boutons sur chaque photo reçue : la copier, ou l'enregistrer dans la galerie."),
      nAdmin("application", "Admin : « C'est pour » en une liste", "Utilisateur, Membre, VIP ou Spécialement pour… (choix des personnes)."),
    ],
  },
  {
    version: "1.4.35",
    date: "déc. 2026",
    items: [
      n("messages", "Statut en ligne fiable", "« En ligne » et « Actif il y a… » sont justes, même si l'heure du téléphone est décalée."),
      n("messages", "Mentionner quelqu'un", "Tapez @ dans un groupe ou un commentaire : choisissez la personne, elle est prévenue."),
      n("messages", "Réagir aux commentaires", "Touchez le petit visage sous un commentaire pour y réagir."),
      n("messages", "Messages et petite histoire", "La petite histoire ne bloque plus les messages : elle s'affiche au retour dans l'app."),
      n("application", "Connexion lente", "On reste sur la page avec le logo Chay qui clignote, au lieu de « contenu introuvable »."),
      n("multimedia", "Avancer dans les vidéos", "Vidéos au format TikTok : glissez la barre du bas pour avancer ou reculer."),
      n("multimedia", "Playlists de versets", "Multimédia › Verset : choisissez une playlist, puis ses versets."),
      n("multimedia", "Sous-playlists de vidéos", "Les vidéos se rangent aussi en playlists et sous-playlists."),
      n("jeux", "Paillettes de victoire sur tous les téléphones", "Elles s'affichent de nouveau sur les téléphones réglés avec moins d'animations, puis disparaissent toutes seules."),
      nAdmin("application", "Admin : spécialement pour", "Un contenu peut être réservé à une ou plusieurs personnes : elles seules le voient et sont prévenues."),
      nAdmin("application", "Admin : sous-sous-playlists", "Playlist › Sous-playlist › Sous-sous-playlist, en menus successifs à la création d'un contenu."),
    ],
  },
  {
    version: "1.4.34",
    date: "déc. 2026",
    items: [
      n("multimedia", "Nombre de vues", "Un œil montre combien de fois une vidéo verticale ou une photo de la galerie a été vue."),
      n("messages", "Aperçu des liens", "Les liens YouTube, TikTok, Vimeo, Spotify et des autres sites affichent leur image et leur titre."),
      n("messages", "Vidéos dans la galerie", "Le bouton Télécharger d'une vidéo reçue l'enregistre dans la galerie du téléphone."),
      n("multimedia", "Notes des musiciens bien placées", "Chaque note reste au-dessus de son mot, même sur un petit écran."),
      n("jeux", "Paillettes de victoire", "Elles disparaissent toutes seules et ne restent plus figées à l'écran."),
      nAdmin("application", "Admin : placer les notes", "Touchez un mot, puis la note. Lignes instrumentales (Intro, Pont, Solo, Fin)."),
      nAdmin("application", "Admin : fenêtres qui défilent", "Toutes les fenêtres défilent, même avec l'affichage agrandi."),
    ],
  },
  {
    version: "1.4.33",
    date: "déc. 2026",
    items: [
      n("application", "Amélioration continue"),
    ],
  },
  {
    version: "1.4.32",
    date: "déc. 2026",
    items: [
      n("application", "Amélioration continue"),
    ],
  },
  {
    version: "1.4.31",
    date: "déc. 2026",
    // Exception à la règle d'une ligne (demande de l'équipe) : les numéros Strong traduits en français.
    items: [
      n("bible", "Dictionnaire Strong en français", "Touchez un mot de la Bible Darby : sa définition et son origine sont maintenant en français, avec les mots que la Darby emploie pour le traduire."),
    ],
  },
  {
    version: "1.4.30",
    date: "déc. 2026",
    items: [
      n("application", "Amélioration continue"),
    ],
  },
  {
    version: "1.4.29",
    date: "déc. 2026",
    items: [
      n("application", "Amélioration continue"),
    ],
  },
  {
    version: "1.4.28",
    date: "déc. 2026",
    // À partir de la 1.4.28 : « Quoi de neuf » affiche seulement « Amélioration continue » (le détail reste dans git).
    items: [
      n("application", "Amélioration continue"),
    ],
  },
  {
    version: "1.4.27",
    date: "déc. 2026",
    items: [
      n("messages", "Écran d'appel", "La petite vidéo est un rectangle aux coins arrondis, un peu plus grand ; touchez-la pour échanger qui est en grand."),
      n("messages", "Revenir à l'appel", "Quand l'appel est réduit, une barre verte sur toute la largeur, en haut, montre la durée en entier."),
      n("application", "Plus fluide", "Sur les téléphones modestes, les fonds animés et les effets de flou s'allègent : plus de carrés blancs ni d'écran qui semble figé."),
      n("bible", "Assistant biblique", "Il comprend mieux vos questions (« Michael », « tu peux me donner quelle info ? »…)."),
    ],
  },
  {
    version: "1.4.26",
    date: "déc. 2026",
    items: [
      n("application", "Journal", "Écrivez dans votre journal depuis votre profil : texte, photos ou une vidéo. Vous choisissez qui peut le voir ; ils sont prévenus de chaque publication."),
      n("application", "Voir mon profil", "Réglages › Profil : bouton « Voir mon profil » pour voir votre profil tel que les autres membres le voient."),
      n("messages", "Micro d'appel sur ordinateur", "Si le micro ne démarre pas, l'écran dit pourquoi (refusé, introuvable, déjà utilisé) ; une caméra absente ne bloque plus l'appel."),
      n("messages", "Notifications complètes", "Les notifications de messages montrent maintenant le texte en entier (avant : coupé après quelques mots)."),
      nAdmin("application", "Fiche d'un membre lisible", "La dernière connexion ne se coupe plus lettre par lettre sur téléphone."),
    ],
  },
  {
    version: "1.4.25",
    date: "déc. 2026",
    items: [
      n("messages", "Appels plus fiables", "Un appel coupé (application fermée, plus de réseau) se termine vraiment : plus de « occupé » par erreur. Si l'autre perd le réseau, « Reconnexion… » l'attend 20 secondes."),
      n("messages", "Message après un appel", "Personne ne répond ? Laissez un message vocal sans quitter l'écran d'appel."),
      n("messages", "Son et image d'appel", "Moins de bruit de fond, et une vidéo plus nette en Wi-Fi."),
      n("messages", "Glisser pour répondre", "Glissez un message vers la droite pour y répondre."),
      n("messages", "Message épinglé", "Épinglez un message important en haut de la conversation (appui long › Épingler)."),
      n("messages", "Sondages", "Dans un groupe : bouton + › Sondage, une ou plusieurs réponses possibles."),
      n("messages", "Filmer une vidéo", "Bouton + › Filmer une vidéo, envoyée directement dans la discussion."),
      n("multimedia", "Lecture non-stop partout", "Dans Votre Playlist et dans chaque playlist de musique, les chansons s'enchaînent sans pause et la playlist recommence au début, sans rien à activer."),
      n("messages", "Couleur de la conversation", "Choisissez la couleur des bulles dans les infos (i) de la conversation, la même pour tous."),
    ],
  },
  {
    version: "1.4.24",
    date: "déc. 2026",
    items: [
      n("multimedia", "Lecteur plus discret", "Quand la chanson suivante démarre toute seule, le lecteur ne s'ouvre plus par-dessus ce que vous faites (bouton « En lecture » pour le rouvrir)."),
      n("messages", "Miniature d'appel", "Pendant un appel, votre miniature se déplace au doigt ; l'appel réduit montre les deux personnes."),
      nAdmin("application", "Fiche d'un membre", "Dernière connexion et suppression en haut, carte de localisation du membre."),
      nAdmin("application", "Inscriptions non terminées", "À part dans Gérer les membres ; alerte des admins après 24 h ; e-mail « Terminez votre inscription »."),
    ],
  },
  {
    version: "1.4.23",
    date: "déc. 2026",
    items: [
      n("multimedia", "Multimédia plus lisible", "Les sections de Multimédia sont plus grandes, avec des titres et des descriptions plus faciles à lire."),
      n("messages", "Coller une capture", "Sur ordinateur, une capture d'écran ou une image copiée se colle directement dans la discussion avec Ctrl+V."),
      nAdmin("messages", "Signature des e-mails", "Dans une conversation e-mail, « Ma signature » : votre partie personnelle (nom, rôle, téléphone…) puis la signature de l'église, ajoutées à chaque réponse."),
    ],
  },
  {
    version: "1.4.22",
    date: "déc. 2026",
    items: [
      n("messages", "Appel réduit", "Pendant un appel, naviguez dans l'app : une miniature déplaçable et un bouton vert « Revenir à l'appel » restent visibles."),
      n("messages", "Appel hors de l'app", "L'appel continue quand vous quittez l'app : notification « Appel en cours » pour revenir ou raccrocher, petite fenêtre vidéo en appel vidéo."),
      n("messages", "Son des appels", "Les boutons de volume règlent bien l'appel ; casque et écouteurs Bluetooth pris en charge."),
      n("messages", "Autorisations", "Micro et caméra demandés une seule fois ; s'ils sont refusés, Chay explique pourquoi et ouvre les réglages."),
      n("messages", "Historique des appels", "Bouton téléphone dans Messages : appels entrants, sortants, manqués, durée ; rappeler ou supprimer de votre historique."),
      n("messages", "Ajouter à un appel de groupe", "Pendant un appel de groupe, invitez les membres absents : leur téléphone sonne."),
      n("messages", "Journal des groupes", "Les groupes affichent qui a créé le groupe, ajouté ou retiré un membre, changé le nom ou la photo, et qui l'a quitté."),
      n("messages", "Quitter ou supprimer", "Dans Infos : quitter le groupe, supprimer pour moi, ou (administrateur) supprimer le groupe pour tous."),
      n("messages", "Transférer et sélectionner", "Appui long sur un message : Transférer vers d'autres conversations, ou Sélectionner plusieurs messages (copier, transférer, supprimer)."),
      n("messages", "Conversations plus claires", "Séparateurs par jour, repère « Nouveaux messages », coche « distribué » avant la photo « vu »."),
      n("messages", "Mentions et réponses", "Écrivez @Prénom dans un groupe : la personne reçoit « X vous a mentionné ». Quand on répond à votre message, vous êtes prévenu même si les notifications de messages sont coupées."),
      n("messages", "Caméra en pause", "En appel vidéo, si vous quittez Chay sans petite fenêtre, votre caméra se met en pause (l'autre voit « Caméra en pause ») et reprend toute seule à votre retour."),
      nAdmin("messages", "E-mails de l'église dans l'app", "Les e-mails reçus sur chay@chay.fr et les messages du formulaire du site arrivent dans une conversation partagée ; la réponse part par e-mail depuis votre adresse @chay.fr."),
      nAdmin("multimedia", "Grosses vidéos", "L'envoi de vidéos de plusieurs Go ne s'arrête plus sur une erreur à la fin : l'app attend que l'assemblage soit terminé."),
      n("messages", "Appels sur iPhone", "Sur iPhone, les appels Chay sonnent dans l'écran d'appel d'Apple, même téléphone verrouillé ou app fermée."),
      n("messages", "Bloquer et signaler", "Dans Infos d'une conversation privée : bloquer (plus de messages, d'appels ni de notifications entre vous) ou signaler la personne aux responsables."),
      n("messages", "Ma position", "Bouton + : envoyez votre position actuelle (avec votre accord)."),
    ],
  },
  {
    version: "1.4.21",
    date: "déc. 2026",
    items: [
      n("multimedia", "Votre Playlist", "Fin de chant : le son baisse pendant 5 secondes, et le chant suivant démarre déjà 3 secondes avant la fin, à plein volume."),
    ],
  },
  {
    version: "1.4.20",
    date: "déc. 2026",
    items: [
      n("messages", "Appels en plein écran", "Un appel allume l'écran et s'affiche en grand, même téléphone verrouillé ou app fermée."),
      n("messages", "Boutons animés", "Touchez ou glissez vers le haut pour accepter ou refuser ; son de fin quand on raccroche."),
      n("messages", "Partager vers Chay", "Dans les autres apps, « Partager » › Chay : texte, lien, photo, vidéo, audio ou fichier, envoyé dans la conversation de votre choix."),
      n("multimedia", "Votre Playlist", "En fin de chant, le son baisse doucement jusqu'au silence (3 s), puis le chant suivant monte doucement (3 s)."),
    ],
  },
  {
    version: "1.4.19",
    date: "déc. 2026",
    items: [
      n("messages", "Appels comme Messenger", "Nouvel écran d'appel animé, son activé à coup sûr, haut-parleur, appel réduit en bulle (le bouton retour ne raccroche plus)."),
      n("messages", "Rappeler", "Chaque appel laisse une carte dans la conversation, avec « Rappeler » ; les appels manqués sont en rouge."),
      n("messages", "Appel en attente", "Un appel pendant un appel s'affiche en bandeau : refuser, ou raccrocher et répondre. En groupe : « Rejoindre »."),
    ],
  },
  {
    version: "1.4.18",
    date: "déc. 2026",
    items: [
      n("messages", "Appels vocaux et vidéo", "Dans une conversation, touchez 📞 ou 🎥 : à deux ou en groupe. Un appel manqué reste dans la conversation."),
      n("messages", "Les sons de Chay", "Un son Chay pour les notifications et une sonnerie Chay pour les appels."),
      n("messages", "Nouvelle conversation", "Pour écrire à quelqu'un, tapez au moins 2 lettres de son nom."),
      n("accueil", "The Path of Perfection.", "Notre slogan, écrit comme une signature, à l'ouverture de l'app."),
      n("accueil", "Au programme", "Sous la prochaine réunion : les chants à chanter, dans l'ordre. On voit toute la chanson, on glisse pour passer au suivant, et quand la musique se termine, le chant suivant s'ouvre tout seul."),
      n("accueil", "Un accueil plus doux", "Les éléments apparaissent l'un après l'autre, de haut en bas."),
      n("application", "Recherche sans accents", "« priere » trouve aussi « Prière »."),
      n("application", "Les liens s'ouvrent dans l'app", "On en sort avec « Ouvrir dans le navigateur »."),
      n("bible", "Ancienne et Nouvelle Alliance", "Partout dans l'app ; hors connexion ou déconnecté : Louis Segond et malgache."),
      n("multimedia", "Paroles", "Le nombre de chansons s'affiche sous la recherche."),
      n("application", "Sur les télés Android", "Chay apparaît dans l'écran d'accueil de la télé et y reste après les mises à jour."),
    ],
  },
  {
    version: "1.4.17",
    date: "déc. 2026",
    items: [
      n("multimedia", "Des livres à lire", "Multimédia › Articles › Livres : des livres recommandés par l'Église, rangés sur des étagères, à lire dans l'app (EPUB, PDF, Word…) ou à télécharger."),
      n("bible", "Bible plus légère", "Hors connexion : LSG et malgache. Les autres versions se chargent avec Internet."),
      n("multimedia", "Votre Playlist plus fluide", "Le fondu entre deux chants dure 3 secondes."),
      n("messages", "Notifications plus précises", "Un nouveau livre, coloriage ou mot croisé s'ouvre directement et brille en or."),
      n("application", "Comptes inactifs", "Un compte qui n'ouvre pas l'application pendant 30 jours est supprimé automatiquement (à partir du 11 janvier 2027)."),
    ],
  },
  {
    version: "1.4.16",
    date: "déc. 2026",
    items: [
      n("bible", "Conseils de lecture", "Un nouveau module, tout en haut de la Bible : des repères pour bien lire et méditer la Parole."),
      n("bible", "Une Bible plus colorée", "Chaque module a sa couleur ; les cartes bibliques arrivent prochainement."),
      n("bible", "Lecture plus confortable", "La barre d'outils ne touche plus le menu du bas, le surlignage n'a plus de contour, et le chapitre et le verset ont le même style que la version et le livre."),
      n("application", "Mise à jour sans quitter l'app", "Version Google Play : la mise à jour se fait dans Chay, sans passer par le Play Store."),
      n("messages", "Notifications allégées", "Les notifications de plus de 20 jours s'effacent toutes seules."),
    ],
  },
  {
    version: "1.4.15",
    date: "déc. 2026",
    items: [
      n("multimedia", "Les paroles en karaoké", "Pendant un chant de Louanges ou Célébrations, la ligne chantée s'allume, comme sur Spotify."),
      n("multimedia", "Les notes pour les musiciens", "Dans Paroles, touchez 🎵 : les accords au-dessus des paroles, la tonalité et le capo au choix, et les doigtés."),
      n("bible", "Plusieurs versions de la Bible", "Darby, Martin, Ostervald, Perret-Gentil et King James, hors connexion ; lecture à 2 versions et comparateur d'un verset."),
      n("bible", "Les mots d'origine (Strong)", "En Bible Darby, touchez « Strong » puis un mot : le mot hébreu ou grec, sa prononciation et tous les versets où il paraît."),
      n("bible", "Surlignez avec la couleur de votre choix", "Un cercle de couleurs, et une barre d'outils plus simple avec l'assistant juste à côté."),
      n("multimedia", "Des descriptions sur les photos et les vidéos", "Chaque vue compte maintenant, dès l'ouverture."),
      n("messages", "Plus de notifications", "Fonds d'écran, coloriages, mots croisés et question logique du jour."),
      n("messages", "Les bulles de conversation au choix", "Réglages › Notifications : activez-les seulement si vous le souhaitez."),
      n("jeux", "Chay Fronde corrigé", "Le niveau suivant s'ouvre bien quand toutes les cibles tombent."),
    ],
  },
  {
    version: "1.4.14",
    date: "déc. 2026",
    items: [
      n("bible", "L'assistant s'appuie sur l'enseignement de l'Église", "Ses réponses reprennent aussi les enseignements préparés par les responsables."),
      n("accueil", "L'assistant biblique dès l'accueil", "Sans compte : Bible, Dictionnaire, Concordance et Assistant, en un toucher."),
      n("application", "En service : les responsables de l'Église", "Une page plus claire, avec un fond animé, comme toutes les pages de l'Église."),
    ],
  },
  {
    version: "1.4.13",
    date: "déc. 2026",
    items: [
      n("bible", "Un assistant qui comprend votre question", "Il explique d'abord avec ses mots, cite les versets clés et vous conseille quoi lire et quoi faire dans l'application."),
      n("bible", "L'assistant explique les versets", "Dans la Bible, touchez un verset puis « Assistant » : contexte, références croisées et dictionnaire."),
      n("application", "Des pages de l'Église comme sur le site", "Confession de foi, Histoire, Vision, But et En service, en mode nuit comme en mode clair."),
      n("application", "En service : contacter les responsables", "Touchez une personne disponible pour voir son profil et lui écrire. Chacun choisit s'il peut être contacté."),
      n("bible", "L'assistant connaît aussi l'application", "Articles, paroles des chants, prédications, films, pages de l'Église, questions fréquentes : il les cite et vous propose de les ouvrir, même hors connexion."),
      n("bible", "Des questions de suite", "« Explique plus », « Dans la Nouvelle Alliance », « Un autre verset » : il se souvient de la question d'avant."),
      n("bible", "Écouter, partager, copier une réponse", "La réponse est lue avec la voix du téléphone, ou envoyée avec ses sources."),
      n("bible", "La question du jour et vos questions", "Une question liée au verset du jour, et vos dernières questions gardées sur le téléphone."),
    ],
  },
  {
    version: "1.4.12",
    date: "déc. 2026",
    items: [
      n("bible", "L'assistant écrit sa réponse en direct", "Les mots arrivent un à un, comme une vraie IA."),
      n("bible", "La concordance parmi les sources de l'assistant", "Il dit combien de fois le mot se trouve dans la Bible."),
      n("application", "Les nouveautés de chaque version", "Après chaque mise à jour, et à tout moment dans À propos › Découvrez."),
    ],
  },
  {
    version: "1.4.11",
    date: "déc. 2026",
    items: [
      n("bible", "Assistant biblique", "Posez vos questions sur la Bible, même hors connexion et sans compte. Il répond avec ses propres mots et donne ses sources."),
      n("bible", "En français, en anglais et en espagnol", "Avec les Bibles King James et Reina-Valera."),
      n("bible", "Des réponses validées par l'Église", "Les responsables de l'Église Chay écrivent et vérifient les réponses ; dites-leur si une réponse vous aide (👍 / 👎)."),
    ],
  },
  {
    version: "1.4.10",
    date: "déc. 2026",
    items: [
      n("bible", "Une photo de la Bible en haut du lecteur"),
      n("messages", "Seulement vos vraies conversations", "La liste montre les personnes avec qui vous échangez."),
      n("messages", "Un message à soi-même", "« Moi (vous) » pour garder des notes, des liens et des rappels."),
      n("messages", "L'aperçu des sites partagés", "Image, titre et résumé du site, dans les messages et les publications."),
      n("messages", "Un message de bienvenue", "Chaque nouveau membre reçoit un mot de Chay, avec un guide de démarrage."),
      n("application", "Le formulaire « Mon intention de don »", "Nom, contact, type de don et devise (MGA, EUR, USD)."),
      n("bible", "Sagesse en audio aux couleurs pastel", "En mode clair."),
      n("multimedia", "Descriptions plus discrètes", "Dans Prédication et Musique, le titre passe devant."),
    ],
  },
  {
    version: "1.4.9",
    items: [
      n("bible", "Boutons Chapitre et Verset", "Allez directement au verset voulu, sans défiler."),
      n("multimedia", "Nouvelles cartes « en verre »", "Dans le Multimédia et les articles."),
      n("accueil", "Des étoiles plus visibles sur le fond"),
      n("bible", "Mes notes : des boutons bien alignés"),
    ],
  },
  {
    version: "1.4.8",
    items: [
      n("jeux", "Nouveau jeu : La vie de David", "La quête de l'Arbre de vie, chapitre après chapitre."),
      n("multimedia", "Descriptions des playlists et des musiques"),
      n("multimedia", "Des contenus adaptés à votre profil", "Utilisateur, Membre ou VIP."),
      n("application", "Les notifications mènent au bon contenu", "Il brille en or quand il s'ouvre."),
      n("application", "Tout s'arrête à la déconnexion", "Musique, radio et vidéos."),
    ],
  },
  {
    version: "1.4.6",
    items: [n("messages", "Les vidéos des messages se lisent partout", "Chaque vidéo envoyée est préparée pour tous les téléphones.")],
  },
  {
    version: "1.4.1",
    items: [
      n("accueil", "Le Coup de cœur de ce mois", "Sous le verset du jour."),
      n("enfants", "Le code famille", "Votre enfant joue chez la grand-mère ou la tante, avec son profil et ses points."),
      n("jeux", "Le classement de la semaine", "Il repart à zéro chaque lundi."),
      n("multimedia", "Les musiques les plus écoutées"),
      n("application", "La position devient facultative"),
    ],
  },
  {
    version: "1.4.0",
    items: [
      n("application", "Prête pour Android 16", "Tout l'écran est utilisé, sans rien cacher sous l'heure ou la batterie."),
      n("application", "Connexion en un toucher", "Avec les mots de passe enregistrés sur le téléphone."),
      n("application", "Toujours la dernière version", "La mise à jour est demandée dès qu'elle sort."),
    ],
  },
  {
    version: "1.3.43",
    items: [
      n("messages", "« Vu » dans la liste des discussions", "La photo de ceux qui ont lu votre dernier message."),
      n("multimedia", "Les photos de la Galerie glissent en douceur"),
      n("application", "Un téléphone, un compte", "Après une déconnexion, plus de notifications de l'ancien compte."),
    ],
  },
  {
    version: "1.3.42",
    items: [
      n("multimedia", "Les photos de la Galerie apparaissent en douceur"),
      n("messages", "Chaque réaction à vos messages vous est signalée"),
    ],
  },
  {
    version: "1.3.41",
    items: [
      n("bible", "La Bible rouvre à votre dernière lecture"),
      n("bible", "Les références s'écrivent comme vous voulez", "« Jean 3:16 », « Jean 3.16 », « Jean 3,16 »…"),
    ],
  },
  {
    version: "1.3.39",
    items: [n("messages", "L'appui long sur un message corrigé", "Sur certains téléphones Android.")],
  },
  {
    version: "1.3.37",
    items: [
      n("application", "Des pages qui s'enchaînent plus vite"),
      n("application", "Votre nom et votre photo changent partout tout de suite"),
    ],
  },
  {
    version: "1.3.36",
    items: [
      n("messages", "Les réactions aux messages", "❤️ 😆 😮 😢 😠 👍, comme Messenger."),
      n("accueil", "Le verset du jour mieux mis en page"),
    ],
  },
  {
    version: "1.3.35",
    items: [
      n("messages", "Les messages vocaux"),
      n("messages", "Photos, vidéos, documents et fichiers", "Jusqu'à 500 Mo, avec une barre de progression."),
      n("messages", "« Vu » sous le dernier message lu"),
      n("messages", "Les emojis à côté du bouton Envoyer"),
      n("messages", "Le prénom seul dans les groupes"),
      n("application", "Des fonds animés plein écran", "Aube dorée, Aurore, Lanternes…"),
    ],
  },
  {
    version: "1.3.34",
    items: [
      n("jeux", "Une nouvelle page Jeux", "Les jeux flottent comme des bulles."),
      n("jeux", "Chay Fronde : 60 niveaux"),
      n("bible", "Bible, Dictionnaire et Concordance en « Nuit dorée »"),
      n("multimedia", "Zoom direct sur les photos", "Pincer ou toucher deux fois."),
      n("multimedia", "Le lecteur audio", "Étoile favori, images et textes qui défilent."),
      n("enfants", "« Qui joue ? » avant les jeux"),
      n("application", "Paramètres › Stockage et données"),
      n("application", "« J'aime 👍 » directement depuis la notification"),
    ],
  },
  {
    version: "1.3.32",
    items: [n("jeux", "Trois nouveaux jeux", "Énigmes, Où vas-tu ? et Chay Fronde.")],
  },
  {
    version: "1.3.31",
    items: [
      n("jeux", "Mots croisés bibliques", "Une grille toujours nouvelle."),
      n("jeux", "L'album des personnages du jeu Émojis"),
      n("jeux", "Les réponses du Quiz sont mélangées"),
    ],
  },
  {
    version: "1.3.30",
    items: [
      n("enfants", "Nouveau jeu : Libère la voiture"),
      n("jeux", "Des sons dans les jeux", "Un seul bouton pour les couper."),
    ],
  },
  {
    version: "1.3.29",
    items: [n("enfants", "Brique arrive dans Chay Enfants")],
  },
  {
    version: "1.3.28",
    items: [
      n("messages", "La photo de groupe se recadre"),
      n("multimedia", "Image Chay pendant le chargement des vidéos"),
    ],
  },
  {
    version: "1.3.27",
    items: [
      n("messages", "Les groupes : nom, photo et membres"),
      n("messages", "Le « J'aime 👍 » en grand"),
    ],
  },
  {
    version: "1.3.26",
    items: [
      n("enfants", "Chay Enfants : Vidéos et Jeux"),
      n("enfants", "« Qui joue ? » : les enfants du compte"),
      n("bible", "Les références croisées"),
      n("application", "La recherche dans toute l'application"),
      n("multimedia", "Un texte qui défile sur la photo des lecteurs"),
    ],
  },
  {
    version: "1.3.25",
    items: [
      n("accueil", "La Petite histoire"),
      n("application", "Le widget « Verset du jour »", "Sur l'écran d'accueil du téléphone."),
      n("multimedia", "Les paroles des chansons", "Avec un bouton lecture."),
      n("accueil", "Partager le verset du jour", "Vers WhatsApp, SMS et toutes vos applications."),
    ],
  },
  {
    version: "1.3.23",
    items: [
      n("multimedia", "Toutes les photos en plein écran, avec zoom"),
      n("multimedia", "Diffuser sur la TV", "Samsung, LG, Hisense et la plupart des TV connectées."),
    ],
  },
  {
    version: "1.3.22",
    items: [
      n("jeux", "Le Score Board"),
      n("application", "Aide et Assistance", "FAQ et signalement d'un problème technique."),
      n("messages", "Le compte « Chay »", "Les messages automatiques de l'application."),
    ],
  },
  {
    version: "1.3.14",
    items: [n("bible", "Hébreux dans Sagesse en audio")],
  },
  {
    version: "1.3.8",
    items: [n("bible", "L'Ecclésiaste dans Sagesse en audio")],
  },
  {
    version: "1.3.7",
    items: [n("bible", "Sagesse en audio", "Écouter les livres de sagesse, chapitre par chapitre.")],
  },
];

/** Version de cette appli (la plus récente de l'historique). */
export const VERSION_ACTUELLE = NOUVEAUTES[0].version;

/** Compare deux versions « 1.4.12 » : négatif, 0 ou positif. Une version illisible vaut 0.0.0. */
export function comparerVersions(a, b) {
  const p = (v) => (/^\d+(\.\d+)*$/.test(String(v || "")) ? String(v).split(".").map(Number) : [0]);
  const x = p(a);
  const y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Nouveautés visibles : sans celles réservées aux admins, sauf pour un admin. */
function pourQui(liste, estAdmin) {
  return liste.map((v) => ({ ...v, items: estAdmin ? v.items : v.items.filter((i) => !i.admin) }));
}

/** Versions qui ont des nouveautés pour cette personne (l'historique de « Découvrez »). */
export function historique(liste = NOUVEAUTES, estAdmin = false) {
  return pourQui(liste, estAdmin).filter((v) => v.items.length > 0);
}

/**
 * « Quoi de neuf » : les versions plus récentes que `vue` (jusqu'à `actuelle` comprise), avec des nouveautés.
 * [] = rien à montrer (même version, rien de nouveau pour les membres, ou version inconnue).
 */
export function nouveautesDepuis(vue, actuelle = VERSION_ACTUELLE, liste = NOUVEAUTES, estAdmin = false) {
  if (!vue) return [];
  return historique(liste, estAdmin).filter((v) => comparerVersions(v.version, vue) > 0 && comparerVersions(v.version, actuelle) <= 0);
}

/** Version qui précède `version` dans l'historique (toutes versions), ou null. */
export function versionPrecedente(version, liste = NOUVEAUTES) {
  const avant = liste.filter((v) => comparerVersions(v.version, version) < 0);
  return avant.length ? avant[0].version : null;
}

export const CLE_VERSION_VUE = "chay_version_vue";

/**
 * Version « déjà vue » à partir de ce qui est gardé sur l'appareil.
 * - `gardee` : la valeur de CLE_VERSION_VUE (absente avant la 1.4.12) ;
 * - `dejaUtilise` : l'appareil a déjà servi à Chay (autres clés gardées) : sans valeur gardée, c'est une mise à jour
 *   depuis une version qui ne notait rien (on montre alors les nouveautés de la version actuelle) ;
 *   sinon c'est une première installation : rien à montrer.
 */
export function versionVue(gardee, dejaUtilise, actuelle = VERSION_ACTUELLE) {
  if (gardee) return gardee;
  return dejaUtilise ? versionPrecedente(actuelle) : null;
}
