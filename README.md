# 🐾 La Pension Croquette

Le petit site d'une pension pour chiens et chats, tenue par Léa et Malik. C'est le projet fil rouge de la formation Dyma « La plateforme OpenAI » : on y branche **Croquette**, un agent qui répond aux familles.

> La Pension Croquette, ses familles et ses pensionnaires sont inventés pour la formation.

## Le lancer

Pas besoin de savoir coder : demandez à Codex d'installer le site et de vous donner la commande pour le lancer. Il faut [Node.js](https://nodejs.org) 22.9 ou plus récent. La première fois, dans ce dossier :

```bash
npm install
```

Sous Windows, si PowerShell bloque `npm`, tapez `npm.cmd install` à la place.

Puis, chaque fois que vous voulez l'ouvrir, dans votre terminal :

```bash
node --run start
```

Le site est alors sur http://localhost:3000, tant que le terminal reste ouvert. Pour l'arrêter : Ctrl+C. (`npm start` fait la même chose.)

Il marche tel quel, sans clé et sans agent.

## La clé d'API

Elle ne sert qu'à partir du moment où l'on branche Croquette. Elle se range dans un fichier nommé `.env`, à la racine du projet, sous le nom `OPENAI_API_KEY` (le modèle est `.env.example`). Ce fichier reste sur votre ordinateur : il n'est jamais envoyé sur GitHub.

## Ce qu'il y a dedans

- **Le site des familles** : accueil, tarifs, réservation, « Mon espace » avec les séjours et les nouvelles du soir.
- **L'espace équipe** (`/equipe`) : le planning, les pensionnaires du jour, les demandes de séjour à confirmer, les conversations de la bulle et les demandes d'accord.
- **La bulle « Une question ? »**, en bas des pages des familles : c'est là que Croquette répondra. En attendant, elle donne le numéro de la pension.
- **Les documents de la pension** (`documents/`) : règlement, tarifs, questions fréquentes.
- **La mise en ligne** (`docs/mettre-en-ligne.md`) : les accès et l'hébergeur.
- **Les pannes** (`docs/pannes.md`) : ce que fait le site quand OpenAI ne répond pas.
- **Croquette travaille seul** (`docs/travailler-seul.md`) : la tâche qui prépare les nouvelles chaque soir, le webhook qui prévient le site quand elle a fini, la question à l'équipe quand il manque une note, et le bilan de la semaine à plusieurs agents.
- **Les ressources** (`ressources/`) : le règlement en PDF et les carnets de vaccination des pensionnaires, à donner à Croquette ou à envoyer dans la bulle, et des messages reçus par la pension. Voir [ressources/README.md](ressources/README.md).

Pour repartir de l'état de départ : `node --run reinitialiser`. Les séjours, les notes et les conversations ajoutés depuis sont effacés.

## Plus personne au jardin ?

Les séjours ont des dates fixes, qui finissent par passer. `node --run rajeunir` les remet dans le présent, avec les notes du jour, sans effacer vos conversations, vos séjours ni la mémoire des familles.

## Crédits

- Photos des pensionnaires et du jardin : générées par IA pour Dyma. Carnets de vaccination : fictifs, mis en page pour Dyma.
- Illustrations : [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) de Microsoft, licence MIT.
- Polices : [Fredoka](https://fonts.google.com/specimen/Fredoka) et [Nunito](https://fonts.google.com/specimen/Nunito), Google Fonts, licence SIL Open Font.
