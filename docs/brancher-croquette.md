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

## La documentation d'OpenAI

L'Agents API évolue vite : lire ces pages avant d'écrire le code, plutôt que de se fier à sa mémoire. Chacune se lit aussi en texte simple, en ajoutant `.md` à son adresse.

- Vue d'ensemble : https://developers.openai.com/api/docs/guides/agents-api/overview
- Démarrage rapide, avec les droits que la clé doit avoir : https://developers.openai.com/api/docs/guides/agents-api/quickstart
- Réglages d'un agent : https://developers.openai.com/api/docs/guides/agents-api/configuration
- Sessions, avec l'envoi d'une image (« Send an image ») : https://developers.openai.com/api/docs/guides/agents-api/sessions
- Sessions déjà ouvertes, les retrouver et les gérer : https://developers.openai.com/api/docs/guides/agents-api/sessions/manage
- Événements : https://developers.openai.com/api/docs/guides/agents-api/sessions/events
- Fichiers déposés dans la machine de l'agent (pas pour une photo de la bulle) : https://developers.openai.com/api/docs/guides/agents-api/environments/files
- Fonctions, pour les données du site : https://developers.openai.com/api/docs/guides/agents-api/tools/functions
- Erreurs : https://developers.openai.com/api/docs/guides/agents-api/errors
