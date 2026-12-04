# Brancher Croquette sur le site

Croquette est un agent créé dans la Claude Console (Managed Agents). Le site lui parle depuis le serveur, jamais depuis le navigateur : la clé d'API ne doit pas arriver dans une page.

## Où se branche l'agent

Uniquement dans `serveur/support.js`, qui exporte trois fonctions déjà appelées par le site :

| Fonction | Appelée quand | Doit renvoyer |
| --- | --- | --- |
| `ouvrir()` | une famille ouvre la bulle, avant son premier message | `{ branche, conversation }` |
| `repondre({ conversation, message })` | à chaque message de la famille | `{ branche, conversation, reponse }` |
| `joindre({ conversation, fichier })` | la famille envoie une photo ou un PDF avec le trombone (le carnet de vaccination, par exemple) ; `fichier` = `{ nom, type, chemin }`, le fichier est déjà enregistré dans `donnees/fichiers/` | `{ branche, conversation, reponse }` |

- `conversation` est un identifiant que le site garde dans la page et renvoie à chaque message. Avec Managed Agents, c'est l'identifiant de la **session**.
- `reponse` est le texte affiché dans la bulle.
- `branche` vaut `true` dès que l'agent répond.

Les routes `POST /api/support/ouverture`, `POST /api/support` et `POST /api/support/fichier` (dans `server.js`) et la bulle (`public/js/commun.js`) n'ont pas à changer.

Pour un fichier, `joindre()` l'ajoute à la session en cours (la documentation de Managed Agents, page Files, explique comment ajouter un fichier à une session), puis demande à Croquette de le lire.

## Comment faire

1. **Une session par conversation**, créée dans `ouvrir()` : le conteneur de la session se prépare pendant que la famille écrit son premier message, et la première réponse arrive plus vite.
2. Dans `repondre()`, envoyer le message de la famille à la session, attendre que l'agent ait fini, et renvoyer son texte.
3. L'identifiant de l'agent et celui de l'environnement viennent de la Console ; les garder dans `.env`, à côté de la clé :

   ```
   ANTHROPIC_API_KEY=…
   CROQUETTE_AGENT_ID=…
   CROQUETTE_ENVIRONMENT_ID=…
   ```

   Le serveur lit `.env` tout seul (`node --env-file-if-exists=.env`). Le fichier n'est jamais versionné.
4. Utiliser le SDK officiel `@anthropic-ai/sdk`, et vérifier dans la documentation de Managed Agents les noms exacts des méthodes et des événements : l'API est en bêta et bouge.
5. Si l'agent ne répond pas (clé absente, erreur, délai dépassé), renvoyer un message poli avec le numéro de la pension, comme aujourd'hui. La bulle ne doit jamais rester bloquée.

## Les outils de Croquette

Quand Croquette doit lire ou modifier les données du site (places libres, réservations, séjours d'une famille), on lui donne des **outils personnalisés** dans la Console. Quand il les appelle, c'est le serveur qui les exécute, avec les routes de [le-projet.md](le-projet.md#lapi-du-site), puis renvoie le résultat à la session.

- Ce que Croquette ne doit pas faire seul (confirmer un séjour, accorder une exception) passe par une **demande d'accord** à l'équipe (`accords`), que Léa ou Malik valident dans l'espace équipe.
- Croquette ne valide jamais un carnet de vaccination : c'est l'équipe qui le fait.

## La documentation

- Vue d'ensemble : https://platform.claude.com/docs/en/managed-agents/overview
- Démarrage rapide : https://platform.claude.com/docs/en/managed-agents/quickstart
- Sessions : https://platform.claude.com/docs/en/managed-agents/sessions
- Événements et streaming : https://platform.claude.com/docs/en/managed-agents/events-and-streaming
- Fichiers : https://platform.claude.com/docs/en/managed-agents/files
- Outils : https://platform.claude.com/docs/en/managed-agents/tools
- Permissions : https://platform.claude.com/docs/en/managed-agents/permission-policies
