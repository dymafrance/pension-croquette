# Pension Croquette

Site d'une pension fictive pour chiens et chats, support de la formation Dyma sur la plateforme Claude. Node.js et Express, pages en HTML, CSS et JavaScript simples, données dans un fichier JSON.

La personne qui te parle n'est souvent pas développeuse : explique ce que tu fais en mots simples, sans lui demander de lire le code.

- Lancer le site : `npm install` (la première fois), puis `npm start`, et ouvrir http://localhost:3000.
- Remettre les données de départ : `npm run reinitialiser`.
- Ce que fait le site, ses pages et son API : [docs/le-projet.md](docs/le-projet.md).
- Les données : [docs/donnees.md](docs/donnees.md).
- Brancher l'agent Croquette dans la bulle « Une question ? » : [docs/brancher-croquette.md](docs/brancher-croquette.md).
- Les règles de la pension (espèces, vaccins, annulation, tarifs) : `documents/`. Le code ne les contredit jamais.

Règles :

- La clé d'API et les identifiants de l'agent vont dans `.env` (modèle : `.env.example`). Jamais dans le code, dans une page ou dans un message.
- Garder le style existant (`public/css/style.css`) et les pages sans framework.
- Ne pas modifier `donnees/depart.json` sans le dire : c'est l'état de départ des leçons.
