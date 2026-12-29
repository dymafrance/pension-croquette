# Quand OpenAI ne répond pas

- Avant de réessayer, relire la session : ce qui a déjà été fait ne se refait pas. Ne jamais relancer à l'aveugle une demande de séjour, une annulation, ni l'ouverture d'une session.
- Une réponse coupée après une demande de séjour : la demande est partie. Le dire à la famille, au lieu de seulement s'excuser.
- Ça passera (trop de demandes, surcharge, panne) : deux nouveaux essais au plus, en suivant l'attente demandée par OpenAI (`Retry-After`). La bulle dit qu'elle patiente.
- Ça ne passera pas (plafond, crédits, clé, droit) : aucun nouvel essai. Donner le numéro de la pension, écrire la raison dans le journal du serveur, sans le message de la famille.
- Le paquet `openai` réessaie deux fois tout seul, même sur un plafond : le tri et les résumés aussi doivent suivre ces règles (`maxRetries: 0`).
- Une conversation arrêtée par son budget se rouvre le lendemain, à l'heure de Paris, dans une session neuve. L'ancienne reste lisible par l'équipe.

- Les erreurs de l'API des agents : https://developers.openai.com/api/docs/guides/agents-api/errors
