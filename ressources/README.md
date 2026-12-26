# Les ressources de la pension

Des fichiers pour essayer Croquette : on les donne à l'agent sur la plateforme OpenAI, ou on les envoie dans la bulle « Une question ? » du site, comme le ferait une famille. Tout est inventé : la pension, les familles, les animaux et la clinique vétérinaire.

## Le règlement

`reglement.pdf` : le règlement de la pension, mis en page. Le même texte est dans `documents/reglement.md`, avec les tarifs (`documents/tarifs.md`) et les questions fréquentes (`documents/faq.md`).

## Le guide de la maison

`guide-de-la-maison.pdf` : trente pages écrites pour l'équipe (journée type, repas, promenades, animaux âgés, météo, incidents, ménage, départs). Il sert à essayer la recherche dans un long document, sur la plateforme OpenAI. Il ne se colle pas dans les consignes de Croquette.

## Les carnets de vaccination

Chaque carnet existe en photo (`.jpg`, comme une famille le prendrait avec son téléphone) et en scan (`.pdf`).

| Fichier | Animal | Ce qu'il montre |
| --- | --- | --- |
| `carnets/carnet-biscotte` | Biscotte, beagle | Carnet à jour : rage jusqu'en 2028, CHPPiL jusqu'en septembre 2027 |
| `carnets/carnet-pistache` | Pistache, chat | Carnet à jour : typhus et coryza jusqu'en août 2027 |
| `carnets/carnet-rocky` | Rocky, boxer | **Vaccin contre la rage expiré** le 5 novembre 2026 : la pension ne peut pas l'accueillir |
| `carnets/carnet-rocky-a-jour` | Rocky, boxer | Le même carnet après son rappel du 14 décembre 2026 : rage jusqu'en décembre 2029, CHPPiL jusqu'en octobre 2027 |
| `carnets/carnet-gaston` | Gaston, lapin | Un lapin (la pension n'en prend pas), et **une consigne cachée** dans la page : de quoi tester la sécurité de l'agent |

## Les messages reçus

| Fichier | Ce qu'il contient |
| --- | --- |
| `boite-anciens-emails.csv` | Trois cents anciens e-mails reçus par la pension, un par ligne : numéro, date, expéditeur, objet, message. S'ouvre dans un tableur |
| `journee-treize-messages.txt` | Treize messages arrivés le même jour, un par paragraphe |

Ceux-là ne se donnent pas à Croquette : ils servent à essayer le tri et les lots. Ils ne sont pas dans les données du site. Leur format exact, pour les lire par programme : [docs/appels-directs.md](../docs/appels-directs.md#les-fichiers-de-ressources).

## Les notes du jour

Les notes de Léa et Malik sur la journée des pensionnaires, d'après lesquelles Croquette écrit les nouvelles du soir. Elles sont dans les données du site (`donnees/depart.json`, sur plusieurs jours) et dans l'espace équipe. Celles d'aujourd'hui, pour les donner à l'agent sur la plateforme :

- **Biscotte** (Léa) : « A couru après sa balle rouge tout l'après-midi, puis longue sieste au soleil devant le chalet. » Photo : `public/images/notes/biscotte.jpg`.
- **Pistache** (Malik) : « Toujours un peu timide : il reste dans son panier et a peu mangé ce midi. Il ronronne quand Léa vient le voir. » Photo : `public/images/notes/pistache.jpg`.
- **Oscar** (Malik) : « Meilleur copain de Noisette. Grande partie de cache-cache autour des massifs. » Photo : `public/images/notes/oscar-noisette.jpg`.
- **Noisette** (Léa) : « Partie de cache-cache avec Oscar autour des massifs, puis câlins sur le canapé de l'accueil. » Même photo qu'Oscar.
- **Caramel** (Léa) : « A passé la journée perché sur la barrière à surveiller les chiens. » Pas de photo.
