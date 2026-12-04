# Les données du site

Tout est dans un fichier JSON : `donnees/etat.json`. Il n'est pas versionné : il se crée au premier lancement à partir de `donnees/depart.json`.

## Repartir de zéro

```bash
npm run reinitialiser
```

Remet le site dans son état de départ : les séjours en cours, les demandes, les notes du jour. Les dates de `depart.json` sont des décalages en jours à partir d'aujourd'hui (`"debut": -1, "nuits": 7` : arrivé hier pour sept nuits), si bien que le site a toujours l'air « vivant », quel que soit le jour où on le lance.

## Ce que contient `etat.json`

| Clé | Contenu |
| --- | --- |
| `pension` | nom, téléphone, équipe, capacité (`chien`, `chat`), horaires |
| `familles` | `id`, `nom`, `contact`, `email` ; la famille `autres` (cachée) regroupe les pensionnaires sans histoire |
| `animaux` | `id`, `nom`, `espece` (`chien` ou `chat`), `race`, `age`, `poids`, `famille`, `photo`, `carnet` (`vérifié` ou `à envoyer`), `presentation` |
| `sejours` | `id`, `animal`, `du`, `au` (jour du départ, non compté comme nuit), `statut` (`en attente`, `confirmé`, `refusé`, `annulé`, `terminé`) |
| `notes` | notes de l'équipe sur la journée d'un animal : `animal`, `date`, `auteur`, `texte`, `photo` |
| `nouvelles` | nouvelles du soir envoyées aux familles : `animal`, `date`, `texte`, `photo` |
| `conversations` | conversations de la bulle, pour l'espace équipe |
| `accords` | demandes d'accord adressées à l'équipe (un geste commercial, une exception au règlement…) |

Les trois dernières listes sont vides au départ : c'est Croquette qui les remplit, au fil de la formation.

## Les pensionnaires de départ

- **Biscotte**, beagle de la famille Martin, en séjour depuis hier.
- **Pistache**, chat timide de la famille Benali, en séjour : il mange peu.
- **Rocky**, boxer de la famille Lefèvre : demande de séjour dans dix jours, en attente, carnet de vaccination à envoyer.
- **Oscar**, **Caramel** et **Noisette**, d'autres familles, en séjour.
- Les chiens sont complets pendant une semaine, dans trois semaines (vacances).
- Et **Gaston**, le lapin, qui n'est pas dans les données : la pension ne prend pas les lapins.
