# Retrouver la fiche de Croquette

Pour retrouver trois lignes effacées, ouvrez [les consignes](consignes.md). Si le fichier a aussi changé ici, son historique Git permet de retrouver le texte précédent et de recopier seulement les lignes manquantes.

[La fiche complète](fiche.json) reprend les consignes, le modèle, les réglages et les outils enregistrés chez OpenAI, dont la connexion à data.gouv.fr. Seuls le numéro de l’agent et les dates de création et de modification ont été retirés.

## Garder une nouvelle version

Cette copie est manuelle. Le site continue d’utiliser la fiche chez OpenAI. Modifier un fichier ici ne change rien en ligne.

Pour les consignes, c’est `consignes.md` qui fait foi. Reportez son texte entier dans le champ `instructions` de la fiche. Vérifiez que les deux textes sont identiques et que les fichiers ne contiennent aucun secret, puis enregistrez la version dans Git.

Pour appliquer une correction en ligne, vérifiez d’abord les changements intervenus chez OpenAI depuis la copie. Mettez à jour uniquement le champ concerné sur l’agent existant avec `agents.update`, puis relisez-le avec `agents.retrieve`. Gardez le même `CROQUETTE_AGENT_ID`. Les changements s’appliquent aux nouvelles conversations. Les consignes concernent aussi le travail du soir.

## Ce qui reste à part

- Le site fournit les fonctions du planning et l’accès à la mémoire des familles à chaque conversation. La fiche ne sauvegarde ni les souvenirs ni les conversations. Voir [le branchement du site](../docs/brancher-croquette.md).
- La procédure du soir (skill), le bureau de Croquette et ses accès réseau, la tâche planifiée et le webhook qui prévient le site sont configurés séparément. Voir [le travail du soir](../docs/travailler-seul.md).
- Les clés et autres secrets restent hors de Git. Les plafonds de dépense se règlent séparément, notamment à l’ouverture des conversations.
