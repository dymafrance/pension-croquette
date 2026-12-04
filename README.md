# 🐾 La Pension Croquette

Le petit site d'une pension pour chiens et chats, tenue par Léa et Malik. C'est le projet fil rouge de la formation Dyma sur la plateforme Claude : on y branche **Croquette**, un agent Claude qui répond aux familles.

> La Pension Croquette, ses familles et ses pensionnaires sont inventés pour la formation.

## Le lancer

Pas besoin de savoir coder : demandez-le à Claude Code, par exemple « lance le site de la pension ». Si vous préférez le faire vous-même, il faut [Node.js](https://nodejs.org) 22 ou plus récent, puis, dans ce dossier :

```bash
npm install
npm start
```

Le site s'ouvre sur http://localhost:3000.

## Ce qu'il y a dedans

- **Le site des familles** : accueil, tarifs, réservation, « Mon espace » avec les séjours et les nouvelles du soir.
- **L'espace équipe** (`/equipe`) : le planning, les pensionnaires du jour, les demandes de séjour à confirmer.
- **La bulle « Une question ? »**, en bas de chaque page : c'est là que Croquette répondra.
- **Les documents de la pension** (`documents/`) : règlement, tarifs, questions fréquentes.
- **Les ressources** (`ressources/`) : le règlement en PDF et les carnets de vaccination des pensionnaires, à donner à Croquette ou à envoyer dans la bulle. Voir [ressources/README.md](ressources/README.md).

Pour repartir de l'état de départ : `npm run reinitialiser`.

## Crédits

- Photos des pensionnaires et du jardin : générées par IA pour Dyma. Carnets de vaccination : fictifs, mis en page pour Dyma.
- Illustrations : [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) de Microsoft, licence MIT.
- Polices : [Fredoka](https://fonts.google.com/specimen/Fredoka) et [Nunito](https://fonts.google.com/specimen/Nunito), Google Fonts, licence SIL Open Font.
