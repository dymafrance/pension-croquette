# Mettre la pension en ligne


## Avant : qui entre où

- Le serveur vérifie, à chaque demande. Cacher un bouton ne suffit pas.
- Fermé par défaut : une route qui n'est pas dans la table ci-dessous demande l'équipe.
- L'équipe a un seul mot de passe, dans le secret `MOT_DE_PASSE_EQUIPE`. Sans ce secret, l'espace équipe reste fermé.
- Une famille reçoit son accès de l'équipe : le site montre une seule fois un mot de passe, qu'elle peut changer ensuite. Pas d'inscription libre, pas d'e-mail envoyé.
- Un mot de passe ne se garde jamais tel quel : `scrypt` de `node:crypto`, avec un sel par famille.
- Une connexion est un cookie au hasard, `HttpOnly`, `SameSite=Lax`, `Secure` en ligne, valable trente jours. Le site n'en garde que l'empreinte.
- La famille vient de la connexion, jamais de ce qu'envoie la page.
- La conversation d'une famille suit la famille, pas la fenêtre : elle la retrouve sur un autre ordinateur, avec les messages d'avant. Le cookie de la bulle (`croquetteFil`) ne sert qu'aux visiteurs sans compte.
- Se déconnecter ferme aussi la bulle et change ce cookie : la personne suivante part d'une conversation neuve.
- La voix n'écrit jamais un message vide : un morceau de transcription blanc ne commence pas une bulle.
- Sans compte, la bulle répond aux questions générales : ni mémoire, ni séjour, ni annulation, ni voix.
- Cinq essais de mot de passe ratés : attendre quinze minutes.
- Les tests de `test/` passent encore tous : un test qui lit l'espace équipe se connecte d'abord, avec un mot de passe d'essai. Un nouveau test va dans le même dossier.

| Qui | Routes |
| --- | --- |
| Tout le monde | les pages, `/documents`, `GET /api/pension`, `GET /api/places-libres`, `GET /api/pensionnaires` (nom, espèce, photo, présentation, rien d'autre), la bulle, `POST /api/reservations` pour une **nouvelle** famille |
| Une famille connectée | la sienne, et elle seule : `GET /api/familles/:id`, réserver, sa mémoire, ses fichiers, la voix |
| L'équipe connectée | tout l'espace équipe, page comprise : `/equipe` et `/equipe.html`, `GET /api/familles`, `/api/sejours`, `/api/planning`, `/api/presents`, `/api/conversations`, `/api/accords`, `/api/archives`, `/api/equipe/…`, `GET /api/nouvelles`, `POST /api/notes`, `POST /api/nouvelles`, et tous les `PATCH` |
| Un programme avec son secret | `GET /api/notes`, inchangée |
| OpenAI, avec sa signature | `POST /api/openai/evenements` |

## Des limites simples

- Par jour : 200 messages en tout pour les visiteurs sans compte (20 au plus par adresse IP, messages arrêtés compris, remise à zéro à minuit à Paris), cent pour une famille, trois conversations parlées par famille. Au-delà, le site donne le numéro de la pension.
- La bulle et la page de l'équipe cessent d'interroger le site quand l'onglet est caché.
- Ces limites existent avant la mise en ligne. Elles se comptent dans les données, au jour de Paris : un serveur qui redémarre ne les remet pas à zéro.
- Le dernier filet est le plafond de la clé, chez OpenAI.

## Chez Cloudflare

Le site tourne chez Cloudflare Workers, offre gratuite. Il doit continuer à marcher sur l'ordinateur, avec `node server.js`.

**Les données**

- Il n'y a pas de disque : tout ce qui doit rester va dans la base d'un seul Durable Object, qui fait tourner Express (`cloudflare:node`).
- `lire()` et `ecrire()` gardent leur forme : le fichier sur l'ordinateur, la base en ligne. Un fichier reçu se range à part, jamais dans `etat.json`. Les archives d'e-mails suivent le même chemin.
- Une valeur de la base ne dépasse pas 8 Mo : couper un fichier plus lourd en morceaux.
- La base se crée en Europe (`jurisdiction('eu')`). Ce choix se fait avant la première mise en ligne. Sur l'ordinateur, la machine de Cloudflare refuse ce réglage : l'enlever seulement là, par une variable de `.dev.vars`.
- L'équipe peut télécharger une sauvegarde de toutes les données et la remettre. La première fois, c'est ainsi que les données de l'ordinateur arrivent en ligne, avec la mémoire de chaque famille.
- Une nouvelle mise en ligne n'efface jamais les données. Avant chacune, télécharger une sauvegarde.

**Le code**

- L'outil est `cf`, avec `wrangler` dans les dépendances de développement. Il lit `cloudflare.config.ts`. Le dossier des pages se donne dans `wrangler.config.ts` (`assetsDirectory`).
- Sans `cloudflare.config.ts`, `cf` prend le site pour de simples pages et ne met en ligne que `public/`, sans serveur : l'écrire avant toute commande `cf`.
- `/equipe` passe par le serveur avant d'être servie (`runWorkerFirst`). Vérifier aussi `/equipe.html`, `/EQUIPE` et `/%65quipe`.
- Le nom du site chez Cloudflare est le `name` de `package.json`.
- Activer le journal (`observability: { enabled: true }`) : une ligne pour la fin d'un appel vocal, avec sa durée, et une pour une panne. Jamais un message, un nom ni un secret. Il se lit avec `cf observability tail --worker <nom>`.
- Une page inconnue répond 404, avec une page simple. Une route `/api/` inconnue reste fermée.
- L'adresse d'un visiteur est `req.ip`, que Cloudflare remplit (essayé). Ne jamais lire `X-Forwarded-For` ni régler `trust proxy` : un visiteur peut y écrire ce qu'il veut. Les cinq essais de mot de passe ratés se comptent par adresse et par compte, dans la base : la mémoire du serveur se vide à chaque réveil.
- Tout ce que les pages montrent est dans `public/`, y compris `documents/`. Jamais une sauvegarde, ni `donnees/etat.json` : ils contiennent les conversations et les mots de passe brouillés.
- Rien au hasard, aucun appel et aucun minuteur pendant le chargement des fichiers : seulement dans une demande.
- Le serveur se réveille souvent. Ne rien relancer chez OpenAI à chaque réveil, comme les résumés qui manquent.
- `sharp` ne tourne pas là-bas : réduire la photo dans la page, avant l'envoi. Le serveur refuse une image trop lourde.
- `ws` ne tourne pas là-bas : pour la voix, ouvrir la liaison par `fetch` avec `Upgrade: websocket`, et garder `ws` sur l'ordinateur.
- Dans les écouteurs de cette liaison (`message`, `close`, `error`), le contexte d'`AsyncLocalStorage` est perdu. Si l'accès à la base passe par lui, le garder à l'ouverture du canal et relancer chaque écouteur dedans (`run`) : sans cela, la voix ne lit plus les données en ligne, alors que tout marche sur l'ordinateur.
- L'horloge du serveur est à l'heure universelle : la date du jour vient toujours de `aujourdhui()`.

**Les secrets et l'envoi**

- Pour essayer sur l'ordinateur : `cf dev`, avec un `.dev.vars`. Sans ce fichier, `cf dev` lit `.env`, et la vraie clé dépense.
- Se connecter : `npx cf auth login --no-device`. La page de Cloudflare s'ouvre dans le navigateur, sans code à recopier, pendant deux minutes. Si la personne n'a pas eu le temps, le lui dire et attendre sa réponse avant de relancer.
- Avant d'envoyer : `cf deploy --dry-run` construit tout dans `.cloudflare/output`, sans rien mettre en ligne. Y vérifier qu'il n'y a ni `.env`, ni sauvegarde, ni secret en clair.
- Les secrets sont dans `.env.production`, jamais versionné, et partent avec `cf deploy --secrets-file .env.production`. Ne jamais l'afficher. Un `$` coupe la valeur en silence : choisir un mot de passe sans `$`. Une variable du même nom déjà présente dans le terminal passe avant le fichier.
- Git ignore `.env*`, `.dev.vars*`, `.cloudflare/` et `.wrangler/`.

## Quand OpenAI ne répond pas

- Avant de réessayer, relire la session : ce qui a déjà été fait ne se refait pas. Ne jamais relancer à l'aveugle une demande de séjour, une annulation, ni l'ouverture d'une session.
- Une réponse coupée après une demande de séjour : la demande est partie. Le dire à la famille, au lieu de seulement s'excuser.
- Ça passera (trop de demandes, surcharge, panne) : deux nouveaux essais au plus, en suivant l'attente demandée par OpenAI (`Retry-After`). La bulle dit qu'elle patiente.
- Ça ne passera pas (plafond, crédits, clé, droit) : aucun nouvel essai. Donner le numéro de la pension, écrire la raison dans le journal du serveur, sans le message de la famille.
- Le paquet `openai` réessaie deux fois tout seul, même sur un plafond : le tri et les résumés aussi doivent suivre ces règles (`maxRetries: 0`).
- Une conversation arrêtée par son budget se rouvre le lendemain, à l'heure de Paris, dans une session neuve. L'ancienne reste lisible par l'équipe.

## Les pages officielles

- Express dans Cloudflare : https://developers.cloudflare.com/workers/runtime-apis/nodejs/http/
- La base d'un Durable Object : https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
- Les données en Europe : https://developers.cloudflare.com/durable-objects/reference/data-location/
- L'outil `cf` et ses fichiers : https://developers.cloudflare.com/cf/projects/
- La liaison par `fetch` : https://developers.cloudflare.com/workers/examples/websockets/
- Les erreurs de l'API des agents : https://developers.openai.com/api/docs/guides/agents-api/errors
