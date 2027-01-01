# Les données du site

Tout est dans un fichier JSON : `donnees/etat.json`. Il se crée au premier lancement à partir de `donnees/depart.json`, le seul fichier de ce dossier que Git garde. Ce que le site doit retenir d'autre, comme le suivi d'un lot, se range aussi dans `donnees/` : des noms de familles n'ont rien à faire dans Git.

## Repartir de zéro

```bash
node --run reinitialiser
```

Remet le site dans son état de départ : les séjours en cours, les demandes, les notes du jour. Les nouvelles, les conversations, les demandes d'accord et les fichiers reçus sont effacés. Les dates de `depart.json` sont des décalages en jours à partir d'aujourd'hui (`"debut": -1, "nuits": 7` : arrivé hier pour sept nuits), si bien que le site a toujours l'air « vivant », quel que soit le jour où on le lance. Les autres fichiers de `donnees/` restent en place.

Pour retirer seulement des messages d'essai, ne pas s'en servir : les vraies conversations partiraient avec. Marquer ces messages quand on les ajoute (`importe: true`, par exemple), puis n'enlever de `conversations` que ceux qui portent cette marque.

## Ce que contient `etat.json`

| Clé | Contenu |
| --- | --- |
| `pension` | nom, téléphone, équipe, capacité (`chien`, `chat`), horaires |
| `familles` | `id`, `nom`, `contact`, `email`, `telephone` (peut manquer ; réservé à la page de l’équipe) ; la famille `autres` (cachée) regroupe les pensionnaires sans histoire |
| `animaux` | `id`, `nom`, `espece` (`chien` ou `chat`), `race`, `age`, `poids`, `famille`, `photo`, `carnet` (`vérifié` ou `à envoyer`), `presentation` |
| `sejours` | `id`, `animal`, `du`, `au` (jour du départ, non compté comme nuit), `statut` (`en attente`, `confirmé`, `refusé`, `annulé`, `terminé`) |
| `notes` | notes de l'équipe sur la journée d'un animal : `animal`, `date`, `auteur`, `texte`, `photo` |
| `nouvelles` | nouvelles du soir envoyées aux familles : `id`, `animal`, `date`, `texte`, `photo` ; une seule par animal et par jour |
| `soiree` | Dernière préparation interne de l’équipe, avec la date, la session Croquette et les brouillons ou alertes. Les corrections restent dans la page jusqu’à l’envoi individuel. |
| `conversations` | copie des conversations de la bulle, pour l'espace équipe : `id` (celui que renvoie `serveur/support.js`), `messages` (`qui` : `famille` ou `pension`, `texte`, `date`) et des champs ajoutés plus tard (voir [Les conversations](#les-conversations)) |
| `accords` | demandes d'accord adressées à l'équipe (une annulation, un geste commercial…) : `id`, `conversation`, `demande` (le texte lu par l'équipe), `statut` (`en attente`, `accepté`, `refusé`) ; quand Croquette les crée : `sejour` (son `id`) et `geste` (`annuler`, `remise`) |
| `acces` | mots de passe brouillés et connexions ouvertes. Jamais envoyés aux pages |

La mémoire de Croquette est créée au premier message après sélection dans « Mon espace ». Seul le serveur utilise le champ `memoire` de la famille. Deux appareils partagent les notes de cette famille, chacun garde son propre fil. Le champ `famille` de la conversation complète `navigateur`. Sans sélection, la bulle retrouve le fil sans famille, y compris les anciens échanges, et ne consulte aucune mémoire. La réinitialisation oublie les identifiants locaux mais ne supprime pas les notes chez OpenAI.

Le sélecteur de démonstration ne vérifie pas l’identité. Avant une mise en ligne, il faudra authentifier les familles et protéger aussi l’espace équipe et ses routes.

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
| `filtre` | `menace` ou `detresse` sur le message arrêté et la réponse fixe, exclus du tri, du résumé et de l’historique envoyé à Croquette. `panne` sur un message passé sans vérification. |
| `voix` | dans un message : `true` s'il a été dit à voix haute. Le texte est une transcription, il peut contenir des erreurs |
| `resume` | le résumé pour l'équipe. La page l'affiche déjà, à la place du premier message, qui ne se lit plus qu'en dépliant la conversation |
| `tri` | la place du tri : `sujet`, `urgence`, `danger`, et le message sur lequel il porte |

`GET /api/conversations` peut ne rendre que les champs qu'elle nomme. Un champ ajouté dans les données n'arrive sur la page de l'équipe que si cette route le laisse passer.

### Effacer une conversation

Dans **Espace équipe → Conversations**, ouvrir le fil, choisir **Effacer du site** puis confirmer. Attendre la fin d’une réponse ou d’un appel en cours. L’effacement fonctionne sans contacter OpenAI.

Les nouveaux fils de la bulle, écrits ou parlés, portent `effacementAuto: true`. Une fois par jour au premier passage, le site retire ceux dont tous les messages datent d’au moins 30 jours. Les conversations antérieures au réglage restent hors de ce traitement, même si la famille y répond.

Le site retire les messages, le résumé, le tri, les photos et les PDF liés. Les anciens PDF sans référence restent dans les fichiers. Les accords gardent la famille et la décision, avec la mention « conversation effacée » à la place du texte rapporté. La fiche, les séjours, les factures et les sauvegardes déjà téléchargées restent. Pour une demande encore en attente, prévenir directement la famille une fois la décision prise.

La rubrique **Après un effacement** indique le jour, la famille si elle est connue et les numéros OpenAI disponibles, sans texte. Les numéros perdus avant ce réglage ne sont pas récupérables ici. Le solde du jour reste disponible jusqu’au lendemain. La prochaine conversation démarre sans renvoyer les anciens messages. OpenAI conserve sa copie et ses notes de mémoire. Le site ne demande aucune suppression et ne fixe aucune expiration chez OpenAI.

### Tri des messages

Chaque nouveau message de famille enregistré reçoit son propre `tri`. La conversation reprend celui du dernier message de la famille, avec son indice dans `tri.message` (à partir de zéro). Le site arrondit la note au niveau le plus proche. À partir de 30 % de probabilité de danger, « tout de suite » prime sur la note. Les messages sans niveau apparaissent après « dans l'heure » et avant « aujourd'hui ». À priorité égale, le plus récent passe devant.

Les trois questions sont dans `serveur/questions-tri.js`. Pour importer la journée d'essai, lancer `node scripts/importer-journee.js` à la racine du site. Les treize conversations portent `importe: true` et une source numérotée. Relancer cette commande reprend le tri manquant ou manuel sans ajouter de doubles. Aucun appel à Croquette et aucun résumé automatique pour ces messages.

## Les pensionnaires de départ

- **Biscotte**, beagle de la famille Martin, en séjour depuis hier.
- **Pistache**, chat timide de la famille Benali, en séjour : il mange peu.
- **Rocky**, boxer de la famille Lefèvre : demande de séjour dans dix jours, en attente, carnet de vaccination à envoyer.
- **Oscar**, **Caramel** et **Noisette**, d'autres familles, en séjour.
- Les notes de l'équipe couvrent chaque jour depuis l'arrivée des pensionnaires présents. Pistache mange peu depuis son arrivée.
- Les chiens sont complets pendant une semaine, dans trois semaines (vacances).
- Les carnets de vaccination de Biscotte, Pistache, Rocky et Gaston sont dans `ressources/carnets/` (voir [ressources/README.md](../ressources/README.md)).
- Et **Gaston**, le lapin, qui n'est pas dans les données : la pension ne prend pas les lapins.
