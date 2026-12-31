# Les programmes du chapitre « Côté code : l'API sous le capot »

Quatre petits programmes à lire, puis à lancer si vous voulez. Ils se posent dans le dossier de votre site, à côté de `package.json`, et se servent de votre fichier `.env` (la clé et le numéro de Croquette). Ne partagez jamais ce fichier.

| Programme | Ce qu'il fait | Leçon |
| --- | --- | --- |
| `fiche.mjs` | demande à OpenAI la fiche de Croquette, sans rien changer | 1 |
| `session.mjs` | ouvre une conversation avec Croquette et pose deux questions | 2 |
| `appels.mjs` | deux appels à un modèle, sans agent (il faut `zod`) | 4 |
| `refus.mjs` | trois appels faits pour être refusés, avec le code de chaque refus | 5 |

## Les récupérer dans votre site

Votre site a sans doute déjà tout ce qu'il faut, sauf ce dossier. Vous pouvez demander à Codex :

> Récupère le dossier exemples de la branche code-api du dépôt https://github.com/dymafrance/pension-croquette et pose-le dans mon projet, sans toucher au reste. Ajoute aussi la bibliothèque zod si elle n'y est pas.

## Les lancer

Dans le terminal, depuis le dossier du site, par exemple :

```bash
node --env-file=.env exemples/fiche.mjs
```

`fiche.mjs` et `refus.mjs` ne coûtent rien. `session.mjs` et `appels.mjs` appellent un vrai modèle : moins de deux centimes de dollar à chaque fois, d'après nos essais du 30 décembre 2026.
