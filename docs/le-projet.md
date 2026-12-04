# Le projet : le site de la Pension Croquette

La Pension Croquette est une pension fictive pour chiens et chats, tenue par Léa et Malik. Ce site sert de terrain de jeu à la formation Dyma sur la plateforme Claude : on y branche **Croquette**, un agent Claude qui répond aux familles dans la bulle « Une question ? ».

Le site marche seul, sans agent et sans clé : la bulle donne alors le numéro de la pension.

## Les pages

| Adresse | Pour qui | Ce qu'on y fait |
| --- | --- | --- |
| `/` | les familles | accueil, les pensionnaires du moment, la page « Et les lapins ? » |
| `/tarifs` | les familles | prix, petits plus, vaccins |
| `/reserver` | les familles | vérifier les places libres, envoyer une demande de séjour |
| `/mon-espace` | les familles | animaux, séjours, nouvelles du soir (pas de mot de passe : site de démonstration) |
| `/equipe` | Léa et Malik | planning, présents du jour, demandes de séjour, notes du jour, conversations, demandes d'accord |
| `/documents/reglement.md`, `tarifs.md`, `faq.md` | tout le monde | les documents de la pension, que Croquette lit aussi |

## L'API du site

Tout passe par `server.js`. Ce sont les routes que les outils de Croquette pourront appeler.

| Route | Rôle |
| --- | --- |
| `GET /api/pension` | nom, téléphone, équipe, capacité, horaires |
| `GET /api/familles`, `GET /api/familles/:id` | familles, leurs animaux, séjours et nouvelles |
| `GET /api/pensionnaires` | les animaux qui ont une photo (page d'accueil) |
| `GET /api/places-libres?espece=chien&du=AAAA-MM-JJ&au=AAAA-MM-JJ` | `libre` et la liste des nuits complètes |
| `POST /api/reservations` | nouvelle demande de séjour (statut « en attente ») ; 409 si complet |
| `PATCH /api/sejours/:id` | confirmer, refuser ou annuler un séjour (réservé à l'équipe) |
| `GET /api/sejours?statut=…` | séjours, filtrés par statut |
| `GET /api/planning?jours=14` | occupation chiens et chats, jour par jour |
| `GET /api/presents` | pensionnaires présents aujourd'hui, avec les notes du jour |
| `GET /api/notes?date=…`, `POST /api/notes` | notes de l'équipe sur la journée d'un pensionnaire |
| `GET /api/nouvelles`, `/api/conversations`, `/api/accords` | listes vides au départ, remplies par Croquette au fil de la formation |
| `POST /api/support/ouverture`, `POST /api/support`, `POST /api/support/fichier` | la bulle « Une question ? » : ouverture, message, photo ou PDF (voir [brancher-croquette.md](brancher-croquette.md)) |

## Règles du projet

- Les pages restent en HTML, CSS et JavaScript simples, sans framework ni étape de construction.
- Pas de base de données : un fichier JSON (voir [donnees.md](donnees.md)).
- Le style est doux et arrondi : crème, pêche, menthe, police Fredoka pour les titres et Nunito pour le texte. Reprendre les classes de `public/css/style.css` plutôt qu'en créer.
- Les règles de la pension (espèces acceptées, vaccins, annulation) sont dans `documents/`. Le code ne les contredit pas, et Croquette s'y réfère.
- Rien de ce que voit une famille ne contient de vraie adresse ou de vrai numéro : téléphone `01 99 00 12 34`, adresses `@example.com`.
