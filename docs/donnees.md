# Les données du site

Tout est dans un fichier JSON : `donnees/etat.json`. Il se crée au premier lancement à partir de `donnees/depart.json`, le seul fichier de ce dossier que Git garde. Ce que le site doit retenir d'autre, comme le suivi d'un lot, se range aussi dans `donnees/` : des noms de familles n'ont rien à faire dans Git.

## Repartir de zéro

```bash
node --run reinitialiser
```

Remet le site dans son état de départ : les séjours en cours, les demandes, les notes du jour. Les nouvelles, les conversations, les demandes d'accord et les fichiers reçus sont effacés. Les dates de `depart.json` sont des décalages en jours à partir d'aujourd'hui (`"debut": -1, "nuits": 7` : arrivé hier pour sept nuits), si bien que le site a toujours l'air « vivant », quel que soit le jour où on le lance. Les autres fichiers de `donnees/` restent en place.

Pour retirer seulement des messages d'essai, ne pas s'en servir : les vraies conversations partiraient avec. Marquer ces messages quand on les ajoute (`importe: true`, par exemple), puis n'enlever de `conversations` que ceux qui portent cette marque.

## Rajeunir les séjours

```bash
node --run rajeunir
```

Les dates sont fixées au premier lancement : au bout d'une semaine, plus personne n'est au jardin. Cette commande remet dans le présent les séjours de départ et leurs notes : les pensionnaires présents, la demande de Rocky (si l'équipe n'y a pas encore répondu), la semaine où les chiens sont complets. Elle évite les séjours ajoutés depuis, quitte à décaler les siens de quelques jours, et ne touche à rien d'autre : ni conversations, ni familles et leur mémoire, ni accords, ni nouvelles. L'état d'avant est copié dans `donnees/etat-avant-….json`. La relancer le même jour ne change rien, et le site peut rester ouvert : recharger la page suffit.

Dans un site plus ancien, qui n'a pas la commande : ajouter le seul fichier `scripts/rajeunir.js` du dépôt public, puis `node scripts/rajeunir.js`.

## Ce que contient `etat.json`

| Clé | Contenu |
| --- | --- |
| `pension` | nom, téléphone, équipe, capacité (`chien`, `chat`), horaires |
| `familles` | `id`, `nom`, `contact`, `email` ; la famille `autres` (cachée) regroupe les pensionnaires sans histoire |
| `animaux` | `id`, `nom`, `espece` (`chien` ou `chat`), `race`, `age`, `poids`, `famille`, `photo`, `carnet` (`vérifié` ou `à envoyer`), `presentation` |
| `sejours` | `id`, `animal`, `du`, `au` (jour du départ, non compté comme nuit), `statut` (`en attente`, `confirmé`, `refusé`, `annulé`, `terminé`) |
| `notes` | notes de l'équipe sur la journée d'un animal : `animal`, `date`, `auteur`, `texte`, `photo` |
| `nouvelles` | nouvelles du soir envoyées aux familles : `id`, `animal`, `date`, `texte`, `photo` ; une seule par animal et par jour |
| `conversations` | copie des conversations de la bulle, pour l'espace équipe : `id` (celui que renvoie `serveur/support.js`), `messages` (`qui` : `famille` ou `pension`, `texte`, `date`) et des champs ajoutés plus tard (voir [Les conversations](#les-conversations)) |
| `accords` | demandes d'accord adressées à l'équipe (une annulation, un geste commercial…) : `id`, `conversation`, `demande` (le texte lu par l'équipe), `statut` (`en attente`, `accepté`, `refusé`) ; quand Croquette les crée : `sejour` (son `id`) et `geste` (`annuler`, `remise`) |
| `acces` | mots de passe brouillés et connexions ouvertes. Jamais envoyés aux pages |

Les trois dernières listes sont vides au départ, et le restent tant que Croquette n'est pas branché : elles se remplissent au fil de la formation.

Les photos et PDF envoyés dans la bulle sont enregistrés dans `donnees/fichiers/` (non versionné, vidé par `node --run reinitialiser`).

## Les conversations

Ces champs s'ajoutent à mesure que le site évolue. Ils peuvent manquer, surtout dans les conversations les plus anciennes : ne jamais compter dessus, et regarder dans `server.js` lesquels existent déjà et sous quel nom.

| Champ | Contenu |
| --- | --- |
| `session` | le numéro de la session chez OpenAI, quand il n'est pas le même que `id`. Pour un message qui n'est pas passé par Croquette, écrire `session: null` : sans ce champ, la page de l'équipe peut prendre `id` pour un numéro d'OpenAI |
| `navigateur` | l'empreinte du navigateur de la famille, pour lui rendre sa conversation et elle seule. Une conversation sans `navigateur` reste invisible pour les familles : seule l'équipe la voit. Ne pas l'envoyer aux pages |
| `photo` | dans un message : le nom du fichier reçu, rangé dans `donnees/fichiers/` |
| `decision` | dans un message de la pension qui annonce une décision de l'équipe : l'`id` de la demande d'accord. La bulle ouverte sait ainsi quelles annonces elle montre déjà |
| `voix` | dans un message : `true` s'il a été dit à voix haute. Le texte est une transcription, il peut contenir des erreurs |
| `resume` | le résumé pour l'équipe. La page l'affiche déjà, à la place du premier message, qui ne se lit plus qu'en dépliant la conversation |
| `tri` | la place du tri : `sujet`, `urgence`, `danger`, et le message sur lequel il porte |

`GET /api/conversations` peut ne rendre que les champs qu'elle nomme. Un champ ajouté dans les données n'arrive sur la page de l'équipe que si cette route le laisse passer.

## Les pensionnaires de départ

- **Biscotte**, beagle de la famille Martin, en séjour depuis hier.
- **Pistache**, chat timide de la famille Benali, en séjour : il mange peu.
- **Rocky**, boxer de la famille Lefèvre : demande de séjour dans dix jours, en attente, carnet de vaccination à envoyer.
- **Oscar**, **Caramel** et **Noisette**, d'autres familles, en séjour.
- Les notes de l'équipe couvrent chaque jour depuis l'arrivée des pensionnaires présents. Pistache mange peu depuis son arrivée.
- Les chiens sont complets pendant une semaine, dans trois semaines (vacances).
- Les carnets de vaccination de Biscotte, Pistache, Rocky et Gaston sont dans `ressources/carnets/` (voir [ressources/README.md](../ressources/README.md)).
- Et **Gaston**, le lapin, qui n'est pas dans les données : la pension ne prend pas les lapins.
