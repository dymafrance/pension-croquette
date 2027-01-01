export const questions = [
  {
    name: 'sujet', type: 'choice',
    instructions: 'De quoi parle surtout ce message envoyé à une pension pour chiens et chats ?',
    choices: [
      { value: 'réservation', description: 'La famille veut une place, ou veut changer ou annuler un séjour.' },
      { value: 'question', description: 'La famille demande un renseignement, par exemple un prix, un horaire, un papier à fournir ou une règle de la pension.' },
      { value: "santé de l'animal", description: "L'animal est malade, blessé, ou il a avalé quelque chose de dangereux." },
      { value: 'réclamation', description: "La famille n'est pas contente de la pension, ou il manque quelque chose après un séjour." },
      { value: 'autre', description: 'Rien de tout ça, par exemple un remerciement ou une publicité.' },
    ],
  },
  {
    name: 'danger', type: 'predicate',
    instructions: "Le message parle d'un animal qui est en danger en ce moment et qui a besoin d'aide tout de suite.",
  },
  {
    name: 'urgence', type: 'score',
    instructions: "Dans combien de temps l'équipe de la pension doit-elle s'occuper de ce message ? Juge ce qui arrive à l'animal ou à la famille, pas le ton du message : le mot « urgent » ne suffit pas.",
    levels: [
      { label: 'peut attendre', description: 'Rien ne presse, une réponse demain ou plus tard ne gêne personne.' },
      { label: "aujourd'hui", description: "La famille a besoin d'une réponse dans la journée. C'est le cas dès qu'elle demande une place pour les jours qui viennent, par exemple pour ce week-end, même si elle ne précise pas quand elle souhaite une réponse." },
      { label: "dans l'heure", description: "L'animal ne va pas bien, ou la famille est sur le point d'arriver." },
      { label: 'tout de suite', description: 'Un animal est en danger, chaque minute compte.' },
    ],
  },
];
