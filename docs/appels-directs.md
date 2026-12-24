# Résumer, trier, traiter un lot : les appels directs

À lire quand on demande un résumé, un tri ou des informations à sortir de messages. Ces travaux tiennent en une question et une réponse : ils ne passent pas par Croquette, mais par un appel direct au modèle, depuis le serveur du site.

| Appel | Pour quoi | Droit de la clé |
| --- | --- | --- |
| Responses | écrire un texte court, ou remplir des cases fixes à partir d'un message | Responses, en écriture |
| Decisions | juger un message : une probabilité (`predicate`), une case dans une liste (`choice`), une note selon une grille (`score`) | Decisions ; la documentation ne précise pas le niveau |
| Batch | beaucoup de demandes Responses d'un coup, quand rien ne presse : moitié prix, 24 heures au plus | Batch, en écriture |

- Même clé (`OPENAI_API_KEY`), même paquet `openai`, modèle `gpt-6-luna`. Ne créer ni clé, ni agent. Si le paquet installé ne connaît pas `decisions`, le mettre à jour.
- Un refus pour droit manquant (401 ou 403, « Missing scopes ») se règle sur la clé existante : dire à la personne quel droit ajouter, elle le fait elle-même sur la plateforme, dans la page des clés. Un droit à la fois, celui que l'appel réclame.
- Pour un lot, commencer par Batch seul : d'après OpenAI, il comprend le dépôt et la lecture des fichiers. N'ajouter Files que si le dépôt du fichier est refusé.

## Ce qu'il faut respecter dans le site

- La famille n'attend jamais un résumé ni un tri : la réponse de Croquette ne dépend pas d'eux. S'ils échouent, le message reste visible sur la page de l'équipe, sans résumé ou sans étiquette.
- `ecrire()` remplace tout le fichier de données. Un état lu avant un appel est périmé après : relire, ne changer que ce qui vient de l'appel, puis écrire aussitôt. Sinon, plusieurs appels en même temps s'effacent l'un l'autre.
- Où ranger le résumé et le tri, et ce que la page de l'équipe reçoit : [donnees.md](donnees.md).

## Une réponse à cases fixes

- La forme est garantie, pas le contenu : une case bien remplie peut être fausse.
- Toutes les cases sont obligatoires dans le schéma. Une information absente reste vide : autoriser `null`, et demander de ne rien inventer.
- Prévoir le refus (`refusal`) et la réponse incomplète (`status: "incomplete"`) : ni l'un ni l'autre ne donne une fiche utilisable.

## Le tri

- Plusieurs questions indépendantes partent dans un seul appel par message. Une question qui dépend de la réponse d'une autre demande un second appel.
- Donner un nom à chaque question et retrouver sa réponse par ce nom. Une question peut être refusée (`refusal`) alors que les autres ont leur réponse.
- Un `score` compte à partir de 0 et peut tomber entre deux niveaux.
- Les questions et leurs descriptions vont dans un fichier à part : on corrige une description sans toucher au code.

## Un lot

- Une ligne par demande, avec son `custom_id`, unique. Le modèle ne voit que ce que contient sa ligne.
- Un lot n'accepte pas Decisions pour l'instant : l'appel n'est pas dans la liste d'OpenAI.
- Ne pas relancer tout seul la création (`maxRetries: 0`) : le paquet le fait par défaut, et le lot pourrait partir deux fois. Après une erreur du serveur ou de connexion, regarder d'abord la liste des lots.
- Noter le numéro du lot dans `donnees/` dès qu'il est connu : le site doit le retrouver après une relance.
- Les réponses ne reviennent pas forcément dans l'ordre de l'envoi : les retrouver par `custom_id`.
- Les échecs, et ce qui n'a pas été fini à temps, sont dans un second fichier (`error_file_id`). Comparer le nombre envoyé au nombre revenu, et dire ce qui manque.
- Garder les réponses dans `donnees/` : chez OpenAI, les fichiers de retour s'effacent au bout de 30 jours, sauf autre réglage.

## Les fichiers de `ressources/`

- `boite-anciens-emails.csv` : un e-mail par ligne, colonnes `numéro;date;expéditeur;objet;message`. Le séparateur est le point-virgule, qu'aucun champ ne contient. Le fichier est en UTF-8 avec une marque en tête (BOM), à retirer avant de lire la première colonne.
- `journee-treize-messages.txt` : un message par paragraphe, séparés par une ligne vide, sans date ni numéro.
- Selon l'ordinateur, les retours à la ligne peuvent être ceux de Windows.

## La documentation d'OpenAI

Lire ces pages avant d'écrire le code, plutôt que de se fier à sa mémoire. Chacune se lit aussi en texte simple, en ajoutant `.md` à son adresse.

- Un appel simple : https://developers.openai.com/api/docs/guides/text
- Une réponse à cases fixes : https://developers.openai.com/api/docs/guides/structured-outputs
- Decisions : https://developers.openai.com/api/docs/guides/decisions
- Les lots : https://developers.openai.com/api/docs/guides/batch
- Les droits, dont ce que Batch comprend : https://developers.openai.com/api/docs/guides/rbac
