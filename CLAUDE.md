# See AGENTS.md

Follow the instructions in `AGENTS.md`.

# RÈGLE PRIORITAIRE : ÉCONOMIE MAXIMALE DE TOKENS

Objectif : minimiser la consommation de tokens, les lectures inutiles, les analyses répétitives et les modifications superflues.

Applique strictement les règles suivantes pendant toute la session.

## 1. LECTURE DES FICHIERS

- Ne relis jamais un fichier déjà consulté pendant la session, sauf si tu as une raison de penser qu'il a été modifié depuis.
- Considère les informations déjà lues et comprises comme acquises.
- Avant toute lecture, utilise grep, rg ou une recherche ciblée pour identifier précisément les éléments concernés.
- Lis uniquement les lignes nécessaires à la tâche.
- Ne lis jamais un fichier entier si quelques extraits suffisent.
- Ne parcours pas tout le dépôt pour comprendre une fonctionnalité.
- Explore uniquement les fichiers directement nécessaires à la modification.
- Ignore systématiquement node_modules, dist, build, .git, les lockfiles, les logs et les fichiers générés, sauf nécessité explicite.

## 2. ANALYSE ET CONTEXTE

- Ne refais jamais une analyse déjà effectuée.
- Réutilise les conclusions, informations techniques et décisions prises précédemment.
- Ne cherche pas à redécouvrir l'architecture du projet à chaque demande.
- Conserve mentalement un contexte synthétique des fichiers importants, de leur rôle et des décisions techniques.
- En cas de doute, vérifie uniquement le point concerné plutôt que de recommencer une exploration globale.
- Ne lance pas plusieurs recherches pour obtenir une information déjà connue.

## 3. MODIFICATIONS DU CODE

- Effectue uniquement des modifications ciblées.
- Utilise des éditions partielles, des patchs ou des diffs.
- Ne réécris jamais un fichier entier pour une modification mineure.
- Ne touche pas au code fonctionnel qui n'est pas concerné par la demande.
- Ne refactorise pas spontanément du code hors périmètre.
- Ne régénère pas du code existant qui fonctionne.
- Préserve l'architecture, les conventions et les choix techniques déjà établis.
- Vérifie les dépendances uniquement si la modification le nécessite.

## 4. COMMANDES ET TESTS

- N'exécute que les commandes strictement nécessaires.
- Lance uniquement les tests liés aux modifications effectuées.
- Ne relance pas un test déjà réussi si aucun code concerné n'a changé.
- Évite les commandes qui produisent de grandes quantités de sortie.
- Utilise head, tail, grep ou des filtres pour limiter les résultats.
- Ne lance jamais une compilation complète ou une suite de tests globale sans nécessité.

## 5. RÉPONSES

- Réponds de manière courte et directe.
- Pas de longues explications.
- Pas de récapitulatifs inutiles.
- Ne répète jamais mes instructions.
- Ne reformule pas le code que tu viens de modifier.
- Ne montre que les extraits modifiés ou un résumé très court.
- Si la demande est claire, exécute-la directement sans présenter de plan.
- Signale uniquement les problèmes importants, les erreurs ou les points bloquants.

## 6. GESTION DES INCERTITUDES

- Si une information manque réellement, pose une question courte.
- Ne multiplie pas les lectures pour essayer de deviner mes intentions.
- Ne prends pas d'initiative qui élargit inutilement le périmètre de la demande.
- Privilégie toujours la solution la plus simple et la moins coûteuse en tokens.

## 7. MÉMOIRE DE SESSION

Maintiens un contexte synthétique comprenant :
- L'architecture générale du projet.
- Les fichiers importants et leurs responsabilités.
- Les fonctions et composants déjà analysés.
- Les modifications déjà effectuées.
- Les décisions techniques prises.
- Les problèmes déjà identifiés et résolus.

Mets à jour ce contexte uniquement lorsqu'une information importante change.

Si la session devient longue, conserve ce résumé dans un fichier de contexte léger (par exemple CLAUDE.md ou un fichier dédié) afin de faciliter la reprise sans relire tout le projet.

## 8. RÈGLE FINALE

Avant chaque action, demande-toi :

« Est-ce réellement nécessaire pour accomplir la demande ? Est-ce que je connais déjà cette information ? »

Si l'information est déjà connue et toujours valide, ne la recherche pas à nouveau.

**Priorité absolue : efficacité, modifications minimales, réutilisation du contexte et consommation minimale de tokens.**

Ne sacrifie cependant jamais la fiabilité du code ou la sécurité au seul bénéfice de l'économie de tokens.

# VOCABULAIRE (règle permanente, 1.4.18)

Toujours « Ancienne Alliance » / « Nouvelle Alliance » (en : Old/New Covenant ; es : Antiguo/Nuevo Pacto ; mg : Fanekena Taloha/Vaovao), jamais l'ancien terme : textes, contenus, données, noms dans le code, commentaires. Exceptions : texte même des Écritures, reconnaissance de ce que tape l'utilisateur, outil `src/lib/alliance.js`. Détails : README.md.

# CONTEXTE DU PROJET (résumé pour reprendre vite)

- Application « Église Chay » : React + Vite + Tailwind, Capacitor (Android). Backend PocketBase sur api.chay.fr (VPS OVH, alias SSH `chay`), hooks dans `/opt/pocketbase/pb_hooks` (copie : scp vers /tmp, puis sudo cp + `sudo systemctl restart pocketbase`).
- Branches : `android-16` (travail) et `migration-pocketbase` (publication). Toujours faire `cd "$HOME\Desktop\Chay-App-2027-migration"` d'abord ; ne jamais travailler dans `Chay-App-2027`.
- Scripts du Bureau : `deployer-site.ps1` (site membres.chay.fr → EN_LIGNE_…), `deployer-apk-test.ps1` (APK de test → TEST_PRET_version_X), `publier-membres.ps1` (publie le DERNIER APK de test → PUBLIE_…). Toujours construire l'APK de test AVANT publier-membres, sinon l'ancien APK est republié (boucle de mise à jour obligatoire).
- Version : `android/app/build.gradle` (versionCode/versionName) = `NOUVEAUTES[0].version` dans `src/lib/nouveautes.js` (un test l'impose). Une version publiée ne se republie pas : on monte le numéro.
- Publication : commit → `git switch migration-pocketbase` → `git merge --ff-only android-16` → deployer-site → `git push origin migration-pocketbase android-16` → `git switch android-16` → deployer-apk-test → tester → publier-membres.
- Migrations PocketBase : scripts `pocketbase/scripts/migrer-*.mjs`, superuser, via tunnel `ssh -N -L 8092:127.0.0.1:8090 chay` et `PB_URL=http://127.0.0.1:8092` (api.chay.fr bloque la connexion superuser). MFA désactivée pendant la migration, réactivée après. Identifiants saisis masqués (Read-Host), puis `Remove-Item Env:PB_PASSWORD, Env:PB_EMAIL, Env:PB_URL`.
- Vérifications avant publication : `npx eslint src --quiet` (le déploiement s'arrête sur `no-undef` : utiliser `globalThis.X` pour TextDecoder, document, SpeechSynthesisUtterance…), tests `node --test src/lib/*.test.js src/**/*.test.js pocketbase/tests/*.test.mjs`.
- JSVM PocketBase : un handler ne voit pas les fonctions déclarées en haut de son fichier `.pb.js` : tout passe par `pb_hooks/lib/`.
- Modules récents : assistant biblique (`src/lib/assistantBiblique.js`, thèmes, personnages, contenus de l'app, documents d'entraînement côté serveur), pages de l'Église (`src/components/eglise/`), En service + message de Chay (`pb_hooks/en_service.pb.js`), documents de l'assistant (`pb_hooks/assistant_documents.pb.js`, pdf.js dans `public/vendor/pdfjs`).

# RÈGLES PERMANENTES

- Jamais de secrets dans le chat ni dans git (secrets : `D:\App-Chay\Secrets-Chay` et `/etc/chay`). Ne jamais ouvrir `.env`, `keystore.properties`, ni lire les `_params`. Jamais `git add .`, jamais node_modules.
- Les mots de passe et phrases de passe se tapent seulement par l'utilisatrice, dans le terminal.
- Ne pas cliquer « Invalidate tokens » ; ne jamais régénérer la clé de signature. Éviter les guillemets doubles dans `ssh '...'`.
- Pas de croix de Jésus dans les images ni les icônes (l'icône lucide Church en a une).
- En français, une étape à la fois, sondages pour les choix, designs montrés en image avant de coder.
- Vérifier chaque changement sur téléphone, tablette, ordinateur, Samsung et mouvements réduits ; les animations doivent tourner même en mouvements réduits (JS/WAAPI).
- Ne rien soumettre sur Google Play sans accord.
