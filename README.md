# Base44 Project

## Vocabulaire de l'Église Chay (règle permanente)

- On écrit **« Ancienne Alliance »** et **« Nouvelle Alliance »**, jamais l'ancien terme, partout : textes de l'app, contenus, données, code (noms de variables, clés, commentaires), anciens fichiers comme nouveaux.
- Autres langues : *Old / New Covenant* (anglais), *Antiguo / Nuevo Pacto* (espagnol), *Fanekena Taloha / Vaovao* (malgache).
- Seules exceptions : le texte même des Écritures (une traduction de la Bible qui emploie ce mot), la reconnaissance de ce que tape un utilisateur (assistant biblique), et l'outil de conversion `src/lib/alliance.js`.
- Données : `node scripts/renommer-alliance.mjs` (fichiers de `public/data`) ; base : migration `pocketbase/scripts/migrer-1-4-18.mjs`.


Use this repository to run and edit the app locally, then publish changes back through Base44.

Any change pushed to the repo will also be reflected in the Base44 Builder.

## Prerequisites

1. Clone the repository using the project's Git URL.
2. Navigate to the project directory.
3. Install dependencies: `npm install`.
4. Install the Base44 CLI: `npm install -g base44@latest`.
5. Install [Deno](https://docs.deno.com/runtime/getting_started/installation/) — the local Base44 backend runs on it.

Run `base44 --help` (or see the [CLI reference](https://docs.base44.com/developers/references/cli/commands/introduction)) for the full command surface.

## Run Locally

Three commands, from the project root:

```bash
base44 login   # one-time per machine
base44 link    # one-time per clone
base44 dev     # local backend + frontend together
```

Open the frontend URL that `base44 dev` prints (typically `http://localhost:5173`).

Notes:

- **Every fresh clone needs `base44 link`.** It writes `base44/.app.jsonc` (the app-id pointer), which is deliberately gitignored. Your app id is in the Builder URL (`app.base44.com/apps/<id>/...`); `base44 link --help` shows the non-interactive flags.
- **`base44 dev` runs the frontend for you** (via `site.serveCommand` in this repo's `base44/config.jsonc`) — never run `npm run dev` yourself: alone it serves a UI with no backend behind it (`[base44] Proxy not enabled`, every `/api` call fails), and alongside `base44 dev` the second Vite silently takes the next port and you end up looking at the wrong one.
- **The app must be published at least once for the UI to load under `base44 dev`.** The frontend boots by fetching app settings from the hosted app; before the first publish that fails and every page redirects to login. The local API works regardless.
- Entities, functions, and auth run locally — entity data is **in-memory only**, wiped when `base44 dev` restarts. Everything else (Core integrations, OAuth login) is forwarded to your deployed app. Full breakdown: [Local development overview](https://docs.base44.com/developers/backend/overview/local-dev/local-development-overview).

## Checks

Run `npm run lint` to check the JavaScript/JSX application and `npm run typecheck`
to check TypeScript source files. JavaScript/JSX is linted rather than type-checked.

## Frontend Only, Hosted Backend

To work on just the frontend against your app's live hosted backend:

```bash
base44 dev --remote
```

⚠️ In this mode writes go to your app's **production data** — plain `base44 dev` keeps everything local.

## Publier une version Android (APK membres + Google Play) — À SUIVRE À CHAQUE FOIS

Deux circuits, **une seule version** : l'APK du site (membres.chay.fr, `publier-membres.ps1`) et Google Play (`.aab`).
Un téléphone ne suit qu'un circuit (signatures différentes) : les deux doivent donc recevoir **le même code, le même jour**.

1. **Sur `android-16` uniquement** (`git branch --show-current` doit afficher `android-16`) : monter `versionName` et
   `versionCode` dans `android/app/build.gradle`, ajouter l'entrée correspondante en tête de `src/lib/nouveautes.js`,
   puis commit. Le `versionCode` doit être **plus grand que le dernier envoyé sur Google Play** (Google refuse un code
   déjà utilisé, même dans un brouillon supprimé).
2. Site de l'app : `git switch migration-pocketbase` → `git merge --ff-only android-16` → `deployer-site.ps1` →
   `git push origin migration-pocketbase android-16` → `git switch android-16`. **Jamais de commit sur `migration-pocketbase`.**
3. Test : `deployer-apk-test.ps1`, puis essai sur téléphone (connexion comprise : une ligne `auth-with-password` doit
   apparaître dans les Logs du serveur à l'heure de l'essai).
4. **Construire les deux paquets d'un coup** :

   ```powershell
   .\scripts\construire-android.ps1
   ```

   Le script s'arrête (`ARRET : …`) si la branche n'est pas `android-16`, s'il reste des modifications non commitées,
   si l'app ne vise plus api.chay.fr, ou si la version de `build.gradle` ne correspond pas à `nouveautes.js`.
   Il construit **un seul** site de l'app, puis l'APK (`app-release.apk`) et le `.aab` (`app-play.aab`), et finit par
   `CONSTRUIT_version_X_code_N`.
5. **Le même jour** : `publier-membres.ps1` (APK), puis Play Console › Production › Créer une release › glisser
   `android/app/build/outputs/bundle/play/app-play.aab` (même code N) › envoyer pour examen.

Seul décalage restant : la validation de Google (quelques heures à quelques jours). La version Play ne propose sa mise
à jour qu'une fois validée par Google ; la version APK, dès `publier-membres`.

## Mises à jour à chaud (OTA) — PRÉVU POUR LA 1.4.32, PAS ENCORE EN PLACE

Décidé le 18 décembre 2026. But : la plupart des mises à jour arrivent chez les membres **à la prochaine ouverture
de l'app**, sans nouvelle APK ni passage par Google Play.

**Principe** : plugin open source `@capawesome/capacitor-live-update` (licence MIT), **auto-hébergé sur OVH** (pas de
Capawesome Cloud). À chaque déploiement, un paquet `.zip` de l'interface (le `dist` de l'app) est déposé sur OVH
avec son numéro de version, son empreinte SHA-256 et **la version d'APK minimale** dont il a besoin. À l'ouverture,
l'app vérifie, télécharge en arrière-plan et applique au lancement suivant ; si le nouveau paquet plante au démarrage,
l'app revient seule au précédent. Pas de « l'app charge directement le site » (plus d'usage sans connexion, lenteur).

**Deux circuits selon ce qui a changé** :

| Ce qui a changé | Circuit |
| --- | --- |
| Écrans, textes, design, fonctionnement en JavaScript (messages, galerie, réactions, menus, couleurs…) : la majorité | **Circuit 1 — à chaud** : commit → `deployer-site.ps1` (site **et** paquet OTA). Les membres l'ont à la prochaine ouverture. Plus d'APK test, de `publier-membres`, ni de `.aab`. |
| Natif : `android/`, permissions, plugins natifs (grille photos, bulles, appels, notifications…), `capacitor.config`, dépendances natives de `package.json`, version de Capacitor | **Circuit 2 — complet** : la procédure « Publier une version Android » ci-dessus (APK test, `publier-membres`, `.aab`). Le paquet OTA de ce lot exige cette nouvelle APK : les téléphones qui ne l'ont pas encore gardent la version précédente, sans planter. |

**Garde-fou prévu** : `deployer-site.ps1` comparera ce qui a changé depuis la dernière APK (dossiers et fichiers
natifs ci-dessus). Rien de natif → il publie le paquet OTA et affiche `MAJ_A_CHAUD_OK`. Du natif → il s'arrête sur
`APK_NECESSAIRE` avec la liste des fichiers, et on passe au circuit 2.

**Pour démarrer** : une dernière fois le circuit complet, en 1.4.32 (version qui contient le plugin). Avant d'activer
l'OTA sur la version Google Play et sur iPhone, revérifier les règles en vigueur de Google et d'Apple (en général
tolérées pour le seul contenu web, sans changer la nature de l'app). Aucune contrainte pour l'APK des membres.

## Publish Your Changes

After pushing your changes to git, open the Base44 dashboard and publish the app:

```bash
base44 dashboard open
```

This repo syncs to Base44 through git, so publish from the dashboard rather than `base44 deploy` — a CLI deploy ships your local tree directly, bypassing the sync, and the deployed state silently diverges from the repo.

## Android APK Now Playing controls

The Android APK uses a Media3 `MediaSessionService` that owns ExoPlayer and
publishes its playback state, queue, metadata, and controls to Android's media
notification. Changes to the Android native project require rebuilding and
reinstalling the APK; publishing the web app in the Base44 dashboard alone does
not update an already-installed APK. Android controls notification
visibility and output routing, so its notification permission and device
settings can affect what is displayed. The in-app `PullDownMediaBar` is only a
web overlay: Android reserves the swipe from the status bar for its system
notification shade, so that gesture cannot reveal a React component. The native
media notification appears while playback is active, provided Android allows
the app's notifications. Android may show media controls in its media
player/quick settings rather than as a heads-up popup. MP3, MP4, and live radio
playback in the Android app use the same Media3 ExoPlayer session; Web and
iPhone continue using browser playback. Media controls expose play/pause,
stop, seeking for on-demand media, and next/previous when the active queue has
matching tracks.

## Android push notifications

Android push uses Firebase Cloud Messaging through Capacitor's
`@capacitor/push-notifications` plugin. The Android application ID is
`io.chay.app` in both `capacitor.config.json` and `android/app/build.gradle`.
Register an Android app with this exact package name in the Firebase project
whose service account is configured as the Base44 `FIREBASE_SERVICE_ACCOUNT`
secret, then download its `google-services.json`.

For a local Gradle build, put that file at
`android/app/google-services.json`. The build checks that the file exists and
contains a Firebase Android client for `io.chay.app`; it fails early with a
specific error rather than producing an APK without Firebase configuration.
When generating the Android app through Base44 Publish, enable **Add push
notifications** and provide the same Firebase `google-services.json` when
prompted. Rebuild and reinstall the generated APK/AAB after changing this
configuration; publishing the web app alone does not update an installed
Android app.

On Android 13 and later, the app requests notification permission after login.
After granting it, open **Settings → Notifications** in the app and confirm
that Android reports the device as registered. The FCM token is stored in
Base44's `DeviceToken` entity for the signed-in user; use the Android push
test there to check delivery. The native app must be online for initial token
registration, and a fresh native build must contain Firebase configuration.

## Quiz biblique

Les administrateurs peuvent ajouter, renommer et supprimer des catégories
depuis l'administration du quiz. Les catégories personnalisées et les
modifications des catégories par défaut sont enregistrées dans l'entité
`QuizCategory` et incluses avec les questions lors de l'export JSON. Lorsqu'une
catégorie est supprimée, ses questions sont conservées et réassignées à
« Autre ».
Chaque manche comporte 10 questions ; un niveau attend d'avoir au moins
10 questions disponibles avant de pouvoir démarrer.

## Mots mélangés

L'administration permet de créer, renommer et supprimer des catégories. La
catégorie du mot apparaît gratuitement en haut à droite pendant la partie.
Une catégorie ne peut être supprimée que lorsqu'aucun mot ne l'utilise.
L'export JSON contient maintenant `categories` et `words`; l'import accepte
aussi les anciennes listes de mots. Les imports sont suivis par fichier et
peuvent être supprimés individuellement ou tous ensemble depuis
l'administration. Celle-ci permet aussi d'effacer tous les mots d'un coup;
les catégories restent conservées lorsqu'elles sont encore utilisées.

## Devine qui je suis

Les énigmes du jeu d'émojis sont gérées depuis Administration → Jeux →
Devine qui je suis. L'administrateur peut ajouter, modifier, supprimer,
importer et exporter les énigmes. Le panneau peut également charger les
30 énigmes initiales depuis `src/data/emojis-quiz.json` quand la collection
est vide.

## Puzzle biblique

Le jeu Puzzle est accessible depuis Jeux. Les administrateurs gèrent les images,
leurs titres, descriptions, visibilité et niveau attribué depuis Administration
→ Jeux → Gestion des puzzles. Les images JPG, JPEG, PNG et WEBP sont vérifiées
avant l'envoi via le stockage Base44 (10 Mo maximum). Le joueur lit une courte
explication et choisit uniquement Facile, Moyen ou Difficile; le jeu lui propose
une image active du niveau choisi, avec des grilles de 3 × 3, 4 × 4 ou 5 × 5.
La partie permet le glisser-déposer ou l'échange par touches, l'aperçu,
le chronomètre et le compteur de déplacements.

La suppression d'un puzzle l'archive et le retire de la galerie. Les URL des
images remplacées ou archivées restent référencées dans l'entité
`PuzzleImage`, car le service de stockage Base44 utilisé par ce projet ne
fournit pas d'action de suppression physique des fichiers. L'entité applique
une lecture publique pour afficher les puzzles et réserve création,
modification et suppression aux administrateurs.

## Test de personnalité biblique

Le jeu « Quel personnage biblique te ressemble le plus ? » propose dix questions
originales et huit profils configurables depuis Administration → Jeux → Test
de personnalité. Les administrateurs peuvent gérer questions, réponses, points,
profils et illustrations, importer ou exporter les contenus en JSON/CSV et
consulter des statistiques agrégées. Les réponses et résultats individuels
restent privés au compte du joueur et ne sont pas inclus dans les statistiques.
Les citations sont recherchées dans la Bible LSG 1910 locale; la référence reste
liée au lecteur Bible si le texte exact n'est pas disponible.

Publiez les entités `PersonalityQuizQuestion`, `PersonalityQuizProfile` et
`PersonalityQuizResult` dans Base44. Les questions et profils actifs sont
lisibles par les joueurs; leur écriture est réservée aux administrateurs. Les
résultats individuels ne sont lisibles que par leur propriétaire et les
administrateurs. Les images remplacées restent référencées dans l'historique du
profil, car le stockage Base44 de ce projet ne fournit pas de suppression
physique des fichiers.

## Brique

Brique est accessible depuis Jeux. La partie utilise une grille de 10 × 10,
trois pièces à la fois, le placement tactile par sélection puis toucher ainsi
que le glisser-déposer. Les lignes et colonnes complètes sont effacées ensemble;
le score ajoute un point par bloc et dix points par ligne/colonne. Chaque compte
conserve ses parties, records, lignes/colonnes effacées et dates dans
`BlockBlastScore`.

Les messages sont gérés depuis Administration → Jeux → Messages Brique.
L'admin peut créer, modifier, activer, désactiver ou supprimer des messages,
prévisualiser et importer du JSON/CSV en mode ajout ou remplacement confirmé,
et exporter la bibliothèque. Au premier usage, choisir « Charger les messages
de départ » pour initialiser des messages exemples. Les messages ne sont
affichés qu'en texte brut. Publiez les entités `BlockBlastMessage` et
`BlockBlastScore` dans Base44; l'entité des messages autorise les joueurs à lire
les messages actifs et réserve toutes les écritures aux admins, tandis que les
scores ne sont accessibles qu'à leur propriétaire.

## Réunions à venir

L'accueil affiche toutes les réunions annoncées qui n'ont pas encore eu lieu,
triées par date de réunion, avec la plus proche en premier.

## Docs & Support

GitHub integration: [https://docs.base44.com/developers/app-code/local-development/github](https://docs.base44.com/developers/app-code/local-development/github)

Local development: [https://docs.base44.com/developers/backend/overview/local-dev/local-development-overview](https://docs.base44.com/developers/backend/overview/local-dev/local-development-overview)

Support: [https://app.base44.com/support](https://app.base44.com/support)
