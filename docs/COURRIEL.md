# chay@chay.fr reliée à l'app (1.4.22)

## Ce que ça fait
- Un e-mail envoyé à **chay@chay.fr** :
  - arrive dans les boîtes **fenosoa@chay.fr** et **meva@chay.fr** (redirections OVH avec copie, rien à coder) ;
  - arrive aussi dans l'app, dans **une conversation par correspondant** (« ✉️ Jean Dupont »), partagée par les
    membres reliés : chacun voit qui a déjà répondu ; push comme pour un message.
- Un message du **formulaire du site** arrive dans la même conversation (en plus d'Administration › Messages).
- Une réponse écrite dans cette conversation part **par e-mail** depuis l'adresse du membre qui répond
  (« Fenosoa – Église Chay <fenosoa@chay.fr> »), avec « Répondre à » **chay@chay.fr** : la suite revient dans l'app.
  Sous la bulle : « ✉️ Envoyé par e-mail à … » ou « ⚠️ E-mail non envoyé : raison ».
- Limites : texte seulement dans les réponses (pas de photo ni de fichier) ; les pièces jointes reçues sont listées
  dans l'app et se lisent dans la boîte e-mail. Robots, réponses automatiques, listes, spam et nos propres
  adresses sont ignorés (pas de boucle).

## Pièces
| Où | Fichier | Rôle |
|---|---|---|
| Serveur | `pocketbase/courriel-chay/` (service `chay-courriel`, 127.0.0.1:8093) | lit chay@ (IMAP, en continu) ; envoie les réponses (SMTP) |
| Hooks | `pb_hooks/courriel.pb.js`, `lib/courrielChay.js` | conversation par correspondant, envoi des réponses, statut |
| Hooks | `site_chay.pb.js`, `fn_messagerie_priere.pb.js` | formulaire du site ; réponse dans `createMessage` |
| Base | `Conversation.courriel`, `Message.courriel` | migration `migrer-1-4-22.mjs` (relancer : idempotente) |

## Variables (secrets jamais dans git)
`/etc/chay/courriel.env` (service courriel) :
| Variable | Valeur |
|---|---|
| `COURRIEL_SECRET` | créé par `installer-courriel.sh` (aussi dans pocketbase.env) |
| `COURRIEL_BOITE` | `chay@chay.fr` (défaut) |
| `COURRIEL_BOITE_MDP` | mot de passe de chay@chay.fr (tapé par l'admin) |
| `COURRIEL_COMPTES` | `fenosoa@chay.fr,meva@chay.fr` |
| `COURRIEL_MDP_FENOSOA`, `COURRIEL_MDP_MEVA` | mot de passe de chaque boîte (partie avant @ en majuscules) |
| `IMAP_HOST`, `SMTP_HOST` | `ssl0.ovh.net` (défaut, offre MX Plan) ; autre offre OVH : l'hôte indiqué par OVH |

`/etc/chay/pocketbase.env` (PocketBase) :
| Variable | Valeur |
|---|---|
| `COURRIEL_URL` | `http://127.0.0.1:8093` (ajouté par le script) |
| `COURRIEL_SECRET` | ajouté par le script |
| `COURRIEL_MEMBRES` | `<id du compte Fenosoa>:fenosoa@chay.fr:Fenosoa,<id du compte Meva>:meva@chay.fr:Meva` |

## Installation
1. **OVH** (espace client › Web Cloud › E-mails › chay.fr) : créer les boîtes chay@, fenosoa@, meva@ ; sur
   chay@chay.fr, deux redirections (vers fenosoa@ et meva@) **en gardant une copie** dans chay@.
2. Migration `migrer-1-4-22.mjs` (ajoute `courriel`), puis déploiement des hooks.
3. Serveur : copier `pocketbase/courriel-chay` et `pocketbase/scripts/installer-courriel.sh` dans /tmp/chay,
   `sudo bash /tmp/chay/installer-courriel.sh` → `COURRIEL_INSTALLE`.
4. `sudo nano /etc/chay/courriel.env` et `/etc/chay/pocketbase.env` : variables ci-dessus, puis
   `sudo systemctl restart chay-courriel pocketbase`.
5. Contrôle : `journalctl -u chay-courriel -n 20` → « connecté à la boîte ». Aucun contenu d'e-mail dans le journal.
