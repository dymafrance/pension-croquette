# Brancher Croquette sur le site

À lire seulement quand on demande de brancher l'agent. Jusque-là, la bulle « Une question ? » donne le numéro de la pension, et c'est normal.

Croquette est un agent créé sur la [plateforme OpenAI](https://platform.openai.com/agents), avec l'Agents API. Le site lui parle depuis son serveur, jamais depuis le navigateur : tout ce qui arrive dans une page peut être lu par n'importe qui, la clé d'API aussi.

## Où se branche l'agent

D'abord dans `serveur/support.js`. Le direct et la reprise d'une conversation demandent aussi de changer `server.js` et `public/js/commun.js`. Le site appelle déjà ses quatre fonctions :

| Fonction | Appelée quand | Doit renvoyer |
| --- | --- | --- |
| `ouvrir()` | une famille ouvre la bulle, avant son premier message | `{ branche, conversation }` |
| `repondre({ conversation, message })` | à chaque message de la famille | `{ branche, conversation, reponse }` |
| `joindre({ conversation, fichier })` | la famille envoie une photo (JPG, PNG, WebP) ou un PDF ; `fichier` = `{ nom, type, chemin }`, déjà enregistré dans `donnees/fichiers/` | `{ branche, conversation, reponse }` |
| `decider({ accord })` | Léa ou Malik acceptent ou refusent une demande d'accord ; `accord` = `{ id, conversation, demande, statut }`, avec `statut` = `accepté` ou `refusé` | `{ branche, conversation, reponse }` |

- `branche` : `false` tant que l'agent n'est pas branché, `true` ensuite, même quand il n'a pas pu répondre.
- `conversation` : l'identifiant qui permet de retrouver la conversation chez OpenAI. La page le garde et le renvoie à chaque message. Il peut rester à `null` dans `ouvrir()`, s'il n'est connu qu'au premier message.
- `reponse` : le texte à afficher dans la bulle, sans mise en forme : retirer les `**` et autres signes que l'agent pourrait mettre. Pour `decider()`, `null` s'il n'y a rien à dire.

## Ce que le site fait déjà

- Il affiche les réponses dans la bulle. Elle attend aujourd'hui la réponse entière.
- Dès que `branche` vaut `true`, il garde une copie de chaque échange, que l'équipe relit dans son espace.
- Il note la décision de l'équipe avant d'appeler `decider()`. Si la fonction échoue, la demande redevient « en attente ». La réponse de `decider()` s'ajoute à la copie de la conversation, mais n'apparaît pas d'elle-même dans une bulle déjà ouverte.

## Ce qu'il faut respecter

- Le paquet à installer est `openai`, dans sa dernière version. L'agent existe déjà : ne pas en créer un autre, ni une autre clé.
- La clé est dans `.env`, sous le nom `OPENAI_API_KEY`. L'identifiant de l'agent va à côté, sous le nom `CROQUETTE_AGENT_ID`. Le serveur lit `.env` au démarrage : le relancer après un changement.
- La session se crée au premier message de la famille, ou à sa première photo, avec ce message dedans : `ouvrir()` n'appelle pas OpenAI et renvoie `conversation: null`. Tant que Croquette ne fait que répondre, il n'a pas besoin de machine : créer la session avec `environment: { type: 'none' }`, écrit explicitement, sinon elle prend la machine par défaut de l'agent.
- Une création de session ne se relance pas toute seule (`maxRetries: 0`) : le paquet le fait par défaut, et la famille se retrouverait avec deux sessions.
- La date du jour part avec chaque message : rien ne dit que Croquette la connaît, et il en a besoin pour un vaccin ou un séjour.
- Un message à la fois par conversation : le suivant attend la fin de la réponse, dans la page comme sur le serveur.
- Une photo part dans le message, avec une phrase qui dit ce qu'elle est. L'image encodée ne dépasse pas 1 048 576 caractères, soit environ 750 Ko de photo ; au-delà, OpenAI refuse le message. Une photo de téléphone est presque toujours plus lourde : la réduire avant l'envoi, en gardant l'original dans `donnees/fichiers/`. Un message n'accepte pas de PDF : dire à la famille que l'équipe l'a reçu, sans prétendre l'avoir lu. Si c'est son premier envoi, le signaler quand même à Croquette par une phrase : la session s'ouvre, et l'équipe garde l'échange.
- Le serveur ne reprend qu'une conversation présente dans sa copie (`conversations`) ; pour un numéro inconnu venu de la page, il en ouvre une neuve. Cela ne prouve pas que la conversation est bien celle de cette famille : à compléter avant la mise en ligne.
- Si Croquette attend quelque chose du site (événement `agent.session.requires_action`) que le site ne sait pas donner, arrêter là et répondre par le message poli : sinon la bulle attend pour rien.
- Si la session est introuvable ou en échec, en ouvrir une neuve en lui redonnant la conversation gardée par le site. L'équipe ne doit voir qu'une seule conversation.
- La bulle ne reste jamais bloquée : clé absente, erreur ou réponse trop longue à venir, la famille reçoit un message poli avec le numéro de la pension. Ne pas abandonner trop tôt : quand Croquette se sert d'un outil, sa réponse peut prendre plus d'une minute. Attendre au moins 150 secondes.
- Quand Croquette a besoin des données du site (places libres, séjours…), c'est le serveur qui va les chercher et qui les lui donne. L'agent ne touche pas au fichier de données.
- Ce que Croquette ne fait pas seul (modifier ou annuler un séjour, accorder une remise) passe par une demande d'accord à l'équipe (`accords`, voir [donnees.md](donnees.md)).
- Croquette ne valide jamais un carnet de vaccination : c'est l'équipe qui le fait.

## La réponse en direct

- Le texte arrive par morceaux (`agent.session.turn.output_text.delta`). Des morceaux peuvent manquer : à la fin, remplacer ce qui est affiché par le texte entier (`agent.session.turn.output_text.done`).
- Pendant que Croquette se sert d'un outil, l'indiquer dans la bulle (« Croquette cherche… »), sans que l'indication clignote. Seule la réponse finale s'affiche : un message de phase `commentary` est une étape de travail, pas une réponse.
- La copie pour l'équipe se fait toujours, même si la famille ferme la page avant la fin. La reprise d'une conversation en dépend.

## La reprise d'une conversation

- Aujourd'hui, `ouvrir()` ne reçoit pas de numéro et ne rend pas les messages passés, et la page oublie la conversation dès qu'on en change : les trois sont à ajouter.
- La page ne reçoit que sa propre conversation. Ne jamais servir `/api/conversations` à une famille : cette liste contient les échanges de tout le monde.

## La mémoire d'une famille

- Une mémoire (`memory`) par famille, créée à son premier message, jamais avant. Son numéro se range sur la famille, dans `donnees/etat.json`, et ne part dans aucune page. Or `GET /api/familles` et `GET /api/familles/:id` rendent la famille entière : l'en retirer. Et `POST /api/reservations` recopie dans une nouvelle famille tout ce que la page envoie : n'en garder que `contact` et `email`.
- Un magasin de mémoire ne se supprime pas par l'API d'OpenAI : ne pas en créer pour un test, et ne jamais ouvrir l'outil `memory` sans `store_id`, il en naîtrait un par session. Sa création ne se relance pas toute seule (`maxRetries: 0`), et deux premiers messages envoyés en même temps par une famille, depuis deux appareils, n'en créent qu'un. Son nom ne dit pas la famille : `pension-` et un numéro au hasard.
- Elle s'attache à l'ouverture de chaque session, y compris celle qui en remplace une perdue, jamais à l'agent, que toutes les familles partagent. Donner `agent.tools` à côté de `agent_id` remplace la liste : reprendre celle de l'agent, lue chez OpenAI, et y ajouter la mémoire.
- La famille est celle choisie dans « Mon espace ». Aujourd'hui, la page prend d'office la première de la liste et la garde dans le navigateur (`sessionStorage`), et la bulle n'en dit rien au serveur. La liste doit s'ouvrir sur « Choisissez votre famille », et la bulle envoyer la famille choisie, que le serveur vérifie. Sans choix, pas de mémoire.
- Changer de famille, c'est changer de conversation : une conversation se retrouve par le navigateur et la famille, pas par le navigateur seul.
- Les consignes de l'outil (`instructions`) remplacent celles d'OpenAI pour cette session seulement : les redonner à chaque ouverture. **Elles sont obligatoires** : avec celles d'OpenAI, Croquette n'ouvre pas ses notes. Elles disent au moins : « Avant de répondre, cherche dans tes notes ce que tu sais déjà de cet animal. Garde seulement ce qui servira au prochain séjour : son nom, ses allergies, son régime, ses peurs, ses habitudes. Une information par ligne, chacune sur la sienne. Quand la famille corrige, corrige la note. Une allergie se fait confirmer à chaque nouveau séjour. Ne note jamais ce qui concerne les personnes : santé, adresse, téléphone, paiement. »
- `node --run reinitialiser` efface les numéros, pas les mémoires : Croquette repart sans rien savoir de personne, et les anciennes restent chez OpenAI.

## Les nouvelles du soir

- La façon de les écrire est une skill, dans `skills/nouvelles-du-soir/` : un fichier `SKILL.md`, qui commence par son `name` (celui du dossier) et sa `description`. La personne la dépose dans Storage, puis le site la cite par son numéro, rangé dans `.env` sous le nom `NOUVELLES_SKILL_ID`. La clé du site sait lire la liste des skills : chercher le numéro par le nom exact, `nouvelles-du-soir`, et le demander à la personne seulement si la lecture est refusée.
- Une session à part, une seule par soir pour tous les pensionnaires présents : agent Croquette, `environment` de type `openai_hosted`, modèle d'environnement « Bureau de Croquette » (`environment_template_id`), `container_size: "small"`, la skill dans `environment.skills` (`type: "skill_reference"`), un budget de dix centimes (`spend_control`). Le reste vient du modèle, réseau fermé compris. Aucune mémoire de famille. La bulle, elle, reste sans machine.
- Donner la skill ne suffit pas, Croquette ne l'ouvre pas de lui-même : le message du site commence par « Sers-toi de la skill nouvelles-du-soir. » Il demande aussi les textes dans la réponse, sinon Croquette les range dans un fichier de sa machine, que le site ne voit pas.
- Les notes du jour se lisent dans le serveur, avec `presentsLe()` : `GET /api/notes` demande un secret que la page de l'équipe n'a pas.
- Un petit mot par pensionnaire, pas par famille : deux animaux peuvent avoir la même. L'équipe relit et peut corriger avant l'envoi, qui passe par `POST /api/nouvelles`, un appel par animal ; un second envoi le même jour remplace le premier. La photo est celle d'une note du jour, quand l'une d'elles en a une : celles ajoutées sur la page de l'équipe n'en ont pas.

## La documentation d'OpenAI

L'Agents API évolue vite : lire ces pages avant d'écrire le code, plutôt que de se fier à sa mémoire. Chacune se lit aussi en texte simple, en ajoutant `.md` à son adresse.

- Vue d'ensemble : https://developers.openai.com/api/docs/guides/agents-api/overview
- Démarrage rapide, avec les droits que la clé doit avoir : https://developers.openai.com/api/docs/guides/agents-api/quickstart
- Réglages d'un agent : https://developers.openai.com/api/docs/guides/agents-api/configuration
- Sessions, avec l'envoi d'une image (« Send an image ») : https://developers.openai.com/api/docs/guides/agents-api/sessions
- Sessions déjà ouvertes, les retrouver et les gérer : https://developers.openai.com/api/docs/guides/agents-api/sessions/manage
- Événements : https://developers.openai.com/api/docs/guides/agents-api/sessions/events
- Fichiers déposés dans la machine de l'agent (pas pour une photo de la bulle) : https://developers.openai.com/api/docs/guides/agents-api/environments/files
- Mémoire (« memory »), une par famille : https://developers.openai.com/api/docs/guides/agents-api/sessions/memory-and-history
- Machine hébergée par OpenAI, pour les nouvelles du soir : https://developers.openai.com/api/docs/guides/agents-api/environments/openai-hosted
- Skills : https://developers.openai.com/api/docs/guides/tools-skills. Cette page décrit une autre façon de les donner à un agent (`capability_directories`) ; la référence accepte `skill_reference` à l'ouverture d'une session : https://developers.openai.com/api/reference/resources/beta/subresources/agents/subresources/sessions/methods/create
- Fonctions, pour les données du site : https://developers.openai.com/api/docs/guides/agents-api/tools/functions
- Erreurs : https://developers.openai.com/api/docs/guides/agents-api/errors
