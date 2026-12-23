// Le seul endroit où l'on branche l'agent Croquette (voir docs/brancher-croquette.md) : trois fonctions pour
// la bulle « Une question ? », une pour les décisions de l'équipe. Tant que l'agent n'est pas branché, la bulle
// donne le numéro de la pension.

// Appelée quand une famille ouvre la bulle, avant son premier message.
// Renvoie l'identifiant de la conversation (null tant qu'aucun agent n'est branché).
export async function ouvrir() {
  return { branche: false, conversation: null };
}

// Appelée à chaque message de la famille. `conversation` est ce qu'a renvoyé ouvrir() ou la réponse précédente.
export async function repondre({ conversation, message }) {
  return {
    branche: false,
    conversation: conversation ?? null,
    reponse:
      "Merci pour votre message ! Notre assistant n'est pas encore branché. " +
      'En attendant, appelez-nous au 01 99 00 12 34 : Léa et Malik vous répondent.',
  };
}

// Appelée quand la famille envoie une photo ou un PDF (le carnet de vaccination, par exemple).
// Le fichier est déjà enregistré par le serveur : `fichier` = { nom, type, chemin }.
export async function joindre({ conversation, fichier }) {
  return {
    branche: false,
    conversation: conversation ?? null,
    reponse: `Merci, nous avons bien reçu « ${fichier.nom} ». Léa ou Malik le regarderont : notre assistant n'est pas encore branché.`,
  };
}

// Appelée quand l'équipe accepte ou refuse une demande d'accord dans son espace.
// `accord` = { id, conversation, demande, statut }, où `statut` vaut « accepté » ou « refusé ».
export async function decider({ accord }) {
  return { branche: false, conversation: accord.conversation ?? null, reponse: null };
}
