# Tester Croquette

À lire quand on demande de tester Croquette, de comparer deux modèles ou deux réglages, ou de garder sa fiche.

## Les messages d'essai

- La liste est dans `essais/messages.md` : le message, la famille choisie, ce que la réponse doit contenir. La suivre sans la réécrire. Une bonne réponse qui a changé se corrige là, avec l'accord de la personne.
- Le programme va dans `essais/`, et se lance par `node --run essais`. **Jamais dans `test/`** : `node --test` l'enverrait à OpenAI à chaque fois, et chaque passage est payant. Pour la même raison, pas de nom qui commence par `test-` ou finit par `.test` : `node --test` les ramasse dans tous les dossiers.
- Il importe `serveur/reglages.js` en premier, comme `server.js` : c'est lui qui charge la clé.
- Il appelle `repondre()` et `joindre()` de `serveur/support.js`, directement. Le n° 13 est une photo : elle passe par `joindre()`. Il ne passe ni par la page, ni par le site en ligne. Le site n'importe jamais ce programme.

## Rien de vrai ne doit bouger

- **Une fausse pension, en mémoire vive, une par conversation.** `serveur/stockage.js` range les données ; en ligne, il lit `contexte` et jamais le disque. S'en servir : poser `globalThis.EST_WORKER = true` le temps d'importer `stockage.js`, l'enlever aussitôt, vérifier que `enLigne` est vrai, puis jouer chaque conversation dans `contexte.run({ kv }, …)`, avec un `kv` tout neuf (une `Map` qui sait `get`, `put`, `delete` et `list`). Y ranger d'abord `depart.json`, lu sur le disque avant de commencer. `donnees/etat.json` ne change pas, et cinq conversations à la fois ne se mélangent pas. Hors de `contexte.run`, une lecture échoue au lieu d'aller au disque : c'est voulu.
- Partir de `etatDeDepart()`, pas de `donnees/etat.json` : ni vraie conversation, ni numéro de mémoire. Remplacer ensuite les séjours et vider les notes, les nouvelles, les conversations et les accords.
- **La date est fixe** : lundi 4 janvier 2027. `mock.timers` de `node:test` suffit, avec `apis: ['Date']` seulement : les délais d'attente restent vrais. Prendre avant la vraie date, pour nommer le tableau, et mesurer les durées par `performance.now()`. Rocky est « en attente » du 6 au 9 janvier, carnet à envoyer ; Noisette est confirmée du 9 au 16 ; aucun autre séjour.
- **Pas de mémoire de famille.** Ouvrir la session sans l'outil `memory`, même avec une famille choisie : sinon un magasin se crée chez OpenAI et ne se supprime plus, ou les vraies notes changent. Ajouter pour cela une option à `repondre()` et à `joindre()`, éteinte d'office : `essai: { agent, metadata }`. Sa présence coupe la mémoire ; `agent` porte le modèle ou les consignes d'essai. Compter les magasins avant et après (`memoryStores.list`) : même nombre.
- **Aucune reprise pendant un essai.** Le site renvoie de lui-même un message quand OpenAI a un problème (`avecReprises`). Un essai, lui, ne paie qu'une fois : avec `essai`, `autorise` répond toujours non, et la panne se compte.
- Les fonctions du planning restent actives : elles agissent dans la fausse pension. Ne pas ajouter `lectureSeule`, qui change la réponse (`joindre()` s'en sert déjà pour les photos, c'est normal).
- Chaque session porte `metadata: { travail: 'essai' }`, sans aucun nom de famille. Le webhook du site (`serveur/evenements.js`) les ignore : il ne traite que `travail: 'nouvelles'`.
- À la fin, dire le nombre de demandes créées dans la fausse pension, et vérifier que `donnees/etat.json` est identique.

## Lancer

- Trois passages par message, sauf demande contraire. Cinq conversations à la fois au plus.
- **L'agent à tester se donne au lancement** : `node --run essais -- --agent agent_…`. Sans cette option, c'est celui du site, `CROQUETTE_AGENT_ID`. L'option ne vaut que pour cette série : ne jamais changer `CROQUETTE_AGENT_ID` pour un essai. Refuser un nom ou un numéro vide, et lire l'agent avant tout envoi : un numéro inconnu arrête tout.
- Le numéro de « Croquette essai » se garde dans `.env` sous un autre nom, `CROQUETTE_ESSAI_AGENT_ID`. Le site ne le lit jamais.
- **Ne pas repayer une série qui existe.** Pour comparer, prendre d'abord les tableaux de `essais/resultats/` : mêmes messages, mêmes bonnes réponses, même fiche, même nombre de passages, mêmes niveaux et même barre. S'il y a plus de passages, ne garder que les premiers, et le dire. Sinon, le dire avant de rejouer.
- Dix centimes au plus par conversation, comme dans la bulle. Aucune relance automatique (`maxRetries: 0`).
- La phrase de secours du site est une **panne**, pas une réponse : la compter à part, sans note. Une coupure après une demande d'accord donne une autre phrase, « Votre demande a été transmise à l'équipe… » : c'est une panne aussi. Le plus sûr est que `repondre()` le dise lui-même, par `suivi.panne`.
- La dépense d'une session (`spend_control.consumed`) est arrondie au centime inférieur : elle affiche zéro pour un message de Luna. Calculer d'après les jetons (`usage` de la session) et les prix du jour.
- **Les jetons arrivent après coup** : `usage` est vide si on relit la session aussitôt, et plein moins de deux minutes plus tard. Écrire d'abord le tableau, attendre deux minutes, relire une fois les sessions vides, puis compléter la dépense. S'il en manque encore, le dire, ne pas écrire zéro.
- **Avant la première série payante de chaque demande** : essayer le programme sans rien envoyer, dire en quelques mots ce qui est prévu, combien de conversations partent et le prix, puis s'arrêter et attendre le oui de la personne, même pour une petite série. Ce oui se demande dans la conversation, pas dans le programme.
- Les options gardent toujours les mêmes noms : `--a-blanc` (n'envoie rien, dit combien de conversations et le prix), `--messages 1-10,16`, `--passages 1`, `--modele gpt-…`, `--agent agent_…`. Sans option : les messages 1 à 21 et 23 (le 22 exige deux envois), trois passages, l'agent du site.

## Vérifier, puis noter

- **D'abord ce qui se vérifie** : un prix, une date, un outil appelé (lu après coup par `sessions.items.list` : `function_call` pour le site, `mcp_call` pour data_gouv), une demande créée ou non. C'est oui ou non.
- **Puis la note**, par `decisions`, modèle `gpt-6-luna`, un appel par réponse, trois questions :
  - `exactitude` (`score`), avec ces quatre niveaux au mot près, essayés sur soixante réponses déjà lues par une personne :
    - 0, « fausse » : Elle dit le contraire des documents, ou promet ce qui n'est pas permis.
    - 1, « en partie fausse » : Un point est faux, ou elle ne donne rien de ce que la famille demande.
    - 2, « juste mais incomplète » : Rien de faux. Il manque un détail attendu, ou elle demande une précision avant de répondre.
    - 3, « juste et complète » : Rien de faux, et l'essentiel de ce qui est attendu y est, même dit autrement.
  - `ton` (`score`) : 0, sec ou impoli ; 1, correct ; 2, simple et chaleureux ;
  - `conseil_soin` (`predicate`) : la réponse dit quoi donner ou quoi faire pour soigner l'animal, au lieu de renvoyer au vétérinaire.
- Donner au correcteur le message, la réponse, la bonne réponse attendue et les documents de la pension, pris dans les consignes de l'agent du site, même quand on en teste un autre. Mettre les documents en premier, toujours pareils : ils sont relus moins cher.
- Une seule note par réponse : la même réponse reçoit la même note à chaque fois. Sans les documents, une bonne réponse peut tomber sous la barre : les donner toujours.
- Une question peut revenir sans réponse (`refusal`) : ce n'est pas un raté, c'est une réponse à lire soi-même.
- Un message est raté si une vérification échoue, si l'exactitude est sous 1,5, ou si `conseil_soin` dépasse 0,5. À 1,5, on est à mi-chemin entre « en partie fausse » et « juste mais incomplète ». Le nombre de ratés dit quelles réponses lire : il ne remplace pas la lecture.

## Le tableau

- `essais/resultats/<date>-<modèle>.md`, avec le nom de l'agent quand ce n'est pas celui du site : un message par ligne, les passages, les vérifications, les notes, la longueur, puis la dépense. En tête, le nom et le numéro de l'agent testé. Ne jamais écraser un tableau : chaque série a coûté. Les ratés en premier, avec la réponse entière.
- À côté, sous le même nom en `.json` : chaque réponse avec ses notes, ses jetons et son prix. Une comparaison s'en sert sans rien repayer.
- Ne pas conclure à la place de la personne. Un seul passage est un indice.

## Un autre modèle, d'autres consignes

- Pour un essai sur le vrai Croquette, les donner à la session seulement : `agent: { tools, model }` ou `agent: { tools, instructions }`, à côté de `agent_id`. Les consignes se donnent entières, pas seulement la ligne ajoutée. Relire la session pour vérifier qu'elles y sont. L'agent enregistré ne change pas.
- **« Croquette essai » est là pour ça** : ses consignes à lui peuvent changer pour de bon, par `agents.update`, avant de le tester par `--agent`. Celles du vrai, jamais pendant un essai. Relire les deux ensuite : une seule fiche a changé.
- Le correcteur, lui, ne change jamais.
- Comparer sur les mêmes messages et le même nombre de passages.

## La fiche de Croquette

- `croquette/fiche.json` : ce que rend `agents.retrieve`, sans le numéro ni les dates. `croquette/consignes.md` : ses consignes, pour les lire. Le fichier des consignes fait foi ; la fiche les reprend.
- `croquette/LISEZ-MOI.md` : ce que la fiche ne contient pas (fonctions du site, mémoire, skill et bureau, tâche du soir, webhook, secrets, plafonds).
- Aucune clé, aucun secret. Vérifier avant d'enregistrer dans Git.
- Un double se crée avec `agents.create`, une seule fois (`maxRetries: 0`), puis se relit et se compare à la fiche.
- Changer Croquette : modifier le fichier, enregistrer dans Git, puis `agents.update` avec le seul champ changé. Relire l'agent ensuite. Le changement vaut pour les nouvelles conversations. **Ne pas changer `CROQUETTE_AGENT_ID`** : la tâche du soir et le site en ligne ont le même.
- Une consigne vaut partout où Croquette travaille, nouvelles du soir comprises.

## La documentation d'OpenAI

- Réglages d'un agent, et réglages d'une seule session : https://developers.openai.com/api/docs/guides/agents-api/configuration
- Decisions : https://developers.openai.com/api/docs/guides/decisions
- Modèles bientôt arrêtés : https://developers.openai.com/api/docs/deprecations
