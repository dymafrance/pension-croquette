# L'assistant de l'équipe

Une étape à part, à faire seulement quand on te le demande. C'est un second agent, pour Léa et Malik. Il ne remplace pas Croquette et ne touche ni à `serveur/support.js`, ni à la bulle, ni à la fiche de Croquette.

## Ce qui ne change jamais

- Il s'écrit avec `@openai/agents` et `zod`, en TypeScript, dans `serveur/assistant.ts`. Node 22.18 ou plus lance ce fichier directement : pas de `tsx`, pas d'étape de fabrication. L'écrire aussi dans `engines` de `package.json`. Écrire `import type` pour les types, ni `enum` ni `namespace`.
- Versions exactes : `npm install --save-exact @openai/agents@0.25.0 zod@4.6.7`. L'installation annonce cinq alertes, toutes pour `tar`, un outil d'archives dont le site ne se sert pas : ne pas lancer `npm audit fix --force`, qui remettrait une vieille version.
- Modèle : `gpt-6-luna`, écrit sur **chaque** agent. Jamais le modèle par défaut, jamais Astra. Six tours au plus (`maxTurns: 6`), y compris à la reprise après un oui.
- La page est `serveur/assistant.html`, à côté de `serveur/equipe.html`, et s'ouvre par un lien sur la page de l'équipe. **Jamais dans `public/`** : le site sert ce dossier à tout le monde avant de regarder qui est connecté. Seul son script va dans `public/js/assistant.js`. Dans `server.js`, `/assistant` et `/assistant.html` se rangent à côté de `/equipe` et font pareil : sans la connexion de l'équipe, on part sur `/connexion-equipe`. Vérifier aussi `/ASSISTANT` et `/%61ssistant`. Ses routes sont sous `/api/equipe/assistant`, après la garde de l'équipe (`app.use(equipe)`). Aucune famille n'y entre.
- Les échanges ne portent pas la classe `bulle-messages` : `public/js/commun.js` y ajoute un bouton « Se déconnecter de ce poste ».
- La clé reste dans `.env`. Elle n'est ni affichée, ni copiée, ni écrite dans un journal. Sans clé, le site démarre quand même.
- Il reste sur l'ordinateur : ne pas le mettre en ligne.
- La date du jour, avec le jour de la semaine, est dans les consignes de chaque agent, recalculée à chaque question.

## La conversation

- La page tire un numéro au hasard à l'ouverture et l'envoie avec chaque message. Une `MemorySession` par numéro, dans la mémoire du site : elle part quand on l'éteint.
- Un seul message à la fois : le bouton attend la réponse.
- Une panne ou six tours dépassés : une phrase simple sur la page, jamais une page d'erreur. Dans le terminal, seulement le nom de l'erreur, jamais son texte.

## Ses outils

- Les séjours se lisent et s'écrivent par `serveur/donnees.js`. Les places se vérifient par le fichier qui le fait déjà pour Croquette (`serveur/planning.js` dans le site de la formation), au moment d'agir.
- `arrivees_et_departs` : un jour, qui arrive, qui repart, séjours confirmés et en attente, avec leur statut. Il ne change rien.
- `sejours_a_venir`, seulement quand on demande de changer des dates : les séjours à venir d'un animal, avec leur numéro.
- Un outil rend peu de choses : pas d'e-mail, pas de téléphone, pas de mot de passe.

## L'agent de santé

- Il s'appelle `Sante`, sans accent. Il a un seul outil, les notes d'un animal, les sept dernières.
- Il donne des faits avec leur date. Jamais de diagnostic, jamais de médicament. Si quelque chose inquiète : appeler le vétérinaire.
- La page affiche qui a répondu (`result.lastAgent`). Le message suivant repart de l'assistant.

## Le garde-fou

- Il est écrit en code, sans appel à un modèle, et passe **avant** le modèle : `runInParallel: false`.
- Il refuse un texte qui contient les mots « mot de passe » ou une clé (`sk-` en début de mot). Majuscules, pluriel, espaces insécables et retours à la ligne compris : c'est du texte collé.
- **Il ne regarde que le dernier message.** Le SDK lui donne toute la conversation : sans cela, une réponse qui contient ces mots bloquerait tous les messages suivants.
- La page dit pourquoi, sans recopier le texte, et l'enlève de l'écran. Rien n'est écrit dans un journal, ni dans `donnees/`.

## Attendre un oui

- `changer_dates` porte `needsApproval: true`. L'outil vérifie les dates et la place **quand il s'exécute**, pas seulement avant : séjour encore à venir, pas de dimanche, de la place, pas d'autre séjour du même animal à ces dates.
- Un changement impossible ne devient pas une question : l'agent reçoit la raison (`state.reject`, avec un message) et répond.
- La pause (`result.state.toString()`) se range dans `donnees/assistant.json`, sur le serveur, avant d'afficher les boutons. Écrire à côté, puis renommer : un arrêt ne laisse pas un fichier coupé. La page ne reçoit qu'un numéro, le nom de l'animal, les anciennes et les nouvelles dates.
- Tant que la question attend, aucun autre message ne part dans la même conversation.
- Au clic, le serveur marque d'abord la demande comme prise, puis reprend. Un second clic ne fait rien. Si le séjour n'a plus les dates que Léa a lues, rien ne se fait.
- Après la reprise, la conversation repart de `result.history` : `new MemorySession({ initialItems: result.history })`. Sinon, quand le site a été relancé entre-temps, il ne reste que le résultat de l'outil, sans la question de Léa.
- **C'est le planning qui dit si c'est changé, pas la phrase de l'agent** : le serveur relit le séjour et la page l'affiche.
- Si la reprise échoue avant l'outil, la demande reste visible avec un message, et aucun séjour n'a changé. Si elle échoue après, le séjour est déjà changé : le dire, ne pas reposer la question.
- Au démarrage, une demande restée « prise » veut dire que le site s'est arrêté au milieu. Relire le séjour : pas changé, elle redevient une question ; changé, la page le dit, avec un seul bouton pour la fermer.
- `donnees/assistant.json` n'est pas suivi par git.

## Les traces

- Elles sont allumées d'office. Le nom est « Assistant de l'équipe » (`workflowName`, sur le `Runner`).
- `traceIncludeSensitiveData: false` seulement quand on te le demande.

## Essayer

- Sans clé et sans dépense, avec `ScriptedModel` de `@openai/agents/testing` et `tracingDisabled: true` : l'outil, le relais, le refus (zéro appel au modèle), la pause, l'arrêt et la reprise, le non, le double clic, la place prise pendant l'attente.
- `ScriptedModel` accepte une conversation bancale, un résultat d'outil sans sa demande : le vérifier dans ce que reçoit le modèle.
- Puis deux questions pour de vrai, pas plus.

## La documentation d'OpenAI

https://openai.github.io/openai-agents-js/ (les guides « Handoffs », « Guardrails », « Human-in-the-loop », « Sessions », « Tracing » et « Testing »).
