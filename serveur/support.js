// La bulle « Une question ? » passe par ces trois fonctions. C'est ici qu'on branche l'agent Croquette
// (voir docs/brancher-croquette.md). Tant qu'il n'est pas branché, la bulle donne le numéro de la pension.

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
