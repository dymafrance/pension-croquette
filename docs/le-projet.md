# Le projet : le site de la Pension Croquette

La Pension Croquette est une pension fictive pour chiens et chats, tenue par Léa et Malik. Ce site sert de terrain de jeu à la formation Dyma « La plateforme OpenAI » : on y branche **Croquette**, un agent qui répond aux familles dans la bulle « Une question ? ».

Le site marche seul, sans agent et sans clé : la bulle donne alors le numéro de la pension. Il demande Node.js 22.9 ou plus, et se lance par `node --run start` après un premier `npm install`.

## Les réglages

Ils vont dans un fichier `.env`, à la racine du projet. Le serveur le lit au démarrage, et lui seul : un `.env.local` ne serait pas lu. Git ignore les deux.

| Nom | À quoi il sert |
| --- | --- |
| `OPENAI_API_KEY` | la clé d'API, pour parler à Croquette et pour les [appels directs](appels-directs.md) au modèle |
| `CROQUETTE_AGENT_ID` | l'identifiant de l'agent, au moment de le brancher |
| `SECRET_NOTES` | le secret demandé par `GET /api/notes` ; tant qu'il n'est pas défini, cette route est fermée |
| `MOT_DE_PASSE_EQUIPE` | mot de passe partagé de l’équipe, indispensable pour ouvrir son espace |
| `PORT` | pour changer le port du site (3000 si rien n'est précisé) |

Aucun de ces réglages n'est envoyé au navigateur.

## Les pages

| Adresse | Pour qui | Ce qu'on y fait |
| --- | --- | --- |
| `/` | les familles | accueil, les pensionnaires du moment, la page « Et les lapins ? » |
| `/tarifs` | les familles | prix, petits plus, vaccins |
| `/reserver` | les familles | vérifier les places libres, envoyer une demande de séjour |
| `/mon-espace` | les familles | animaux, séjours, nouvelles du soir après connexion |
| `/equipe` | Léa et Malik | planning, présents du jour, demandes de séjour, notes du jour, conversations, demandes d'accord |
| `/documents/reglement.md`, `tarifs.md`, `faq.md` | tout le monde | les documents de la pension, que Croquette lit aussi |

## Remettre un accès

Dans « Espace équipe », ouvrez « Accès et mémoire des familles ». Vérifiez le nom et les animaux avant de cliquer sur « Créer un accès ». Remettez en privé l’identifiant et le mot de passe affichés une seule fois. La famille peut changer ce mot de passe dans « Mon espace ». En cas d’oubli, vérifiez son identité puis utilisez « Réinitialiser le mot de passe ». Cela ferme toutes ses sessions.

Sur un poste partagé, cliquez sur « Se déconnecter » avant de partir. Les visiteurs peuvent aussi utiliser « Quitter la conversation » dans la bulle.

## L'API du site

Tout passe par `server.js`. Ce sont les routes que les outils de Croquette pourront appeler.

| Route | Rôle |
| --- | --- |
| `GET /api/pension` | nom, téléphone, équipe, capacité, horaires |
| `GET /api/familles`, `GET /api/familles/:id` | liste réservée à l’équipe, fiche réservée à la famille connectée |
| `GET /api/pensionnaires` | les animaux qui ont une photo (page d'accueil) |
| `GET /api/places-libres?espece=chien&du=AAAA-MM-JJ&au=AAAA-MM-JJ` | `libre` et la liste des nuits complètes |
| `POST /api/reservations` | nouvelle demande de séjour (statut « en attente ») ; 409 si complet |
| `PATCH /api/sejours/:id` | l’équipe peut confirmer ou refuser un séjour en attente. Le refus est bloqué si une demande d’annulation attend une réponse. |
| `PATCH /api/animaux/:id` | marquer le carnet d'un animal, `{ carnet }` : `vérifié` ou `à envoyer` (réservé à l'équipe) |
| `GET /api/sejours?statut=…` | séjours, filtrés par statut |
| `GET /api/planning?jours=14` | occupation chiens et chats, jour par jour |
| `GET /api/presents` | pensionnaires présents aujourd'hui, avec les notes du jour |
| `POST /api/notes` | ajouter une note de l'équipe sur la journée d'un pensionnaire |
| `GET /api/notes?date=AAAA-MM-JJ` | pour écrire les nouvelles du soir : les pensionnaires présents ce jour-là (aujourd'hui par défaut) et leurs notes, liste vide pour ceux qui n'en ont pas. Demande l'en-tête `Authorization: Bearer <SECRET_NOTES>` ; 401 si le secret est faux, 503 s'il n'est pas défini |
| `GET /api/nouvelles` | les nouvelles du soir, vides au départ |
| `POST /api/equipe/nouvelles/preparer` | Prépare les brouillons et les alertes pour l’équipe à partir des notes des présents, sans publication. Une session Croquette par soirée. |
| `POST /api/nouvelles` | écrire les nouvelles du jour d'un pensionnaire : `{ animal, texte, photo }`. Elles s'affichent dans l'espace de sa famille. Les écrire de nouveau le même jour remplace les premières |
| `DELETE /api/conversations/:id` | équipe uniquement, efface le fil et ses pièces liées sur le site après la réponse en cours |
| `GET /api/effacements` | équipe uniquement, date d’effacement, famille et numéros OpenAI conservés |
| `GET /api/conversations` | les conversations de la bulle, gardées dès que l'agent est branché (voir [donnees.md](donnees.md#les-conversations)) |
| `GET /api/accords` | réservé à l’équipe. Pour chaque demande en attente, `fiche` donne le nom, le contact et le téléphone enregistré ou `null` si le numéro manque. |
| `PATCH /api/accords/:id` | l’équipe envoie le statut `accepté` ou `refusé`. Pour accepter une annulation, `appelConfirme: true` est obligatoire. Le serveur date la confirmation dans `appelLe` et transmet la décision à `decider()`. Une deuxième réponse renvoie 409. |
| `POST /api/support/ouverture`, `POST /api/support`, `POST /api/support/fichier` | la bulle « Une question ? » : ouverture, message, photo ou PDF (voir [brancher-croquette.md](brancher-croquette.md)) |
| `POST /api/voix` | ouvrir une conversation parlée ; rend la réponse de connexion et un numéro pour raccrocher, jamais la clé. Ajoutée au chapitre de la voix (voir [brancher-croquette.md](brancher-croquette.md#parler-à-croquette)) |
| `POST /api/voix/fin` | raccrocher, au bouton ou quand la page se ferme. Ajoutée au chapitre de la voix |

Le serveur contrôle chaque accès selon les [règles de connexion](mettre-en-ligne.md). Le programme qui lit les notes garde son secret séparé.

## Règles du projet

- Les pages restent en HTML, CSS et JavaScript simples, sans framework ni étape de construction.
- Pas de base de données : un fichier JSON (voir [donnees.md](donnees.md)).
- Le style est doux et arrondi : crème, pêche, menthe, police Fredoka pour les titres et Nunito pour le texte. Reprendre les classes de `public/css/style.css` plutôt qu'en créer.
- Les règles de la pension (espèces acceptées, vaccins, annulation) sont dans `documents/`. Le code ne les contredit pas, et Croquette s'y réfère.
- Rien de ce que voit une famille ne contient de vraie adresse ou de vrai numéro : téléphone `01 99 00 12 34`, adresses `@example.com`.
