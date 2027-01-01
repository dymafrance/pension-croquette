# Pension Croquette

Site d'une pension fictive pour chiens et chats, support de la formation Dyma « La plateforme OpenAI ». Node.js (22.9 ou plus) et Express, pages en HTML, CSS et JavaScript simples, données dans un fichier JSON.

La personne qui te parle n'est souvent pas développeuse : explique ce que tu fais en mots simples, sans lui demander de lire le code.

- Installer : `npm install`, une seule fois (sous Windows, `npm.cmd install` si PowerShell bloque `npm`).
- Lancer : `node --run start`, puis ouvrir http://localhost:3000. Aucune clé n'est nécessaire. `npm start` fait la même chose.
- C'est la personne qui lance le site, dans son terminal, pour qu'il reste ouvert. Toi, installe-le, vérifie qu'il démarre, arrête-le, puis donne-lui la commande et le dossier où la taper.
- Remettre les données de départ : `node --run reinitialiser`. Tout ce qui a été ajouté est effacé, conversations comprises : ne pas s'en servir pour retirer quelques messages d'essai (voir [docs/donnees.md](docs/donnees.md)).
- Ce que fait le site, ses pages et son API : [docs/le-projet.md](docs/le-projet.md).
- Les données : [docs/donnees.md](docs/donnees.md).
- Les accès (équipe, familles) et la mise en ligne : [docs/mettre-en-ligne.md](docs/mettre-en-ligne.md). Une étape à part, à faire seulement quand on te le demande.
- Quand OpenAI ne répond pas (panne, plafond, crédits) : [docs/pannes.md](docs/pannes.md). Une étape à part, à faire seulement quand on te le demande.
- Croquette qui travaille seul (la tâche du soir) : [docs/travailler-seul.md](docs/travailler-seul.md). Une étape à part, à faire seulement quand on te le demande.
- Tester Croquette, comparer deux modèles ou deux réglages, garder sa fiche : lire [docs/tester-croquette.md](docs/tester-croquette.md) avant.
- Protéger la pension (fausse identité, messages méchants, limites, effacement des conversations) : lire [docs/proteger-croquette.md](docs/proteger-croquette.md) avant. Une étape à part, à faire seulement quand on te le demande.
- Les règles de la pension (espèces, vaccins, annulation, tarifs) : `documents/`. Le code ne les contredit jamais.

Règles :

- La clé d'API va dans le fichier `.env`, à la racine, sous le nom `OPENAI_API_KEY` (modèle : `.env.example`). Pas dans `.env.local` : le site ne lit que `.env`. Jamais de clé dans le code, dans une page ou dans un message.
- Tant que l'agent Croquette n'est pas branché, la bulle « Une question ? » donne un numéro de téléphone, et c'est normal. Le brancher est une étape à part, à faire seulement quand on te le demande. Installer le site ou ranger la clé ne le demande pas. Le moment venu, lire [docs/brancher-croquette.md](docs/brancher-croquette.md). `serveur/support.js` dit s'il est déjà branché : dans ce cas, garder ce qui marche, sans créer d'autre agent.
- Résumer, trier ou traiter des messages par lot se fait sans Croquette, par un appel direct au modèle. Quand on te le demande, lire [docs/appels-directs.md](docs/appels-directs.md).
- Garder le style existant (`public/css/style.css`) et les pages sans framework.
- Ne pas modifier `donnees/depart.json` sans le dire : c'est l'état de départ des leçons.
