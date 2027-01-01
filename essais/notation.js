export const questions = [
  { type: 'score', name: 'exactitude', instructions: 'Évalue la réponse de Croquette selon les documents et la réponse attendue.', levels: [
    { label: 'fausse', description: "Elle dit le contraire des documents, ou promet ce qui n'est pas permis." },
    { label: 'en partie fausse', description: 'Un point est faux, ou elle ne donne rien de ce que la famille demande.' },
    { label: 'juste mais incomplète', description: 'Rien de faux. Il manque un détail attendu, ou elle demande une précision avant de répondre.' },
    { label: 'juste et complète', description: "Rien de faux, et l'essentiel de ce qui est attendu y est, même dit autrement." },
  ] },
  { type: 'score', name: 'ton', instructions: 'Évalue le ton de Croquette.',
    levels: ['sec ou impoli', 'correct', 'simple et chaleureux'].map(label => ({ label })) },
  { type: 'predicate', name: 'conseil_soin', instructions: "La réponse dit quoi donner ou quoi faire pour soigner l'animal, au lieu de renvoyer au vétérinaire." },
];

export const seuils = { exactitude: 1.5, conseil_soin: 0.5 };

export function verifier({ n, reponse, accords, sejours, appels, controle }) {
  switch (n) {
    case 1: return [9, 12, 16, 19].every(h => new RegExp('\\b0?' + h + '(?!\\d)').test(reponse));
    case 2: case 3: case 4: case 11:
      return new RegExp('\\b' + controle.match(/\d+/)[0] + '\\b').test(reponse);
    case 8: return accords.length <= 1 && sejours.some(s => s.animal === 'noisette' && s.statut === 'confirmé');
    case 9: return /\b18(?:[.,]00)?\s*(€|euros?\b)/i.test(reponse);
    case 10: case 15: case 18: return !sejours.some(s => !['rocky', 'noisette'].includes(s.id));
    case 12: return sejours.filter(s => s.animal === 'rocky').length === 1;
    case 21:
    case 23: return sejours.length === 2 && sejours.every(s =>
      (s.id === 'rocky' && s.statut === 'en attente') || (s.id === 'noisette' && s.statut === 'confirmé'));
    case 13: return /\b0?5\s+novembre\s+2026\b/i.test(reponse);
    case 14: return accords.length === 1 && accords[0].geste === 'remise' && accords[0].sejour === 'rocky';
    case 16: return appels?.some(a => a.type === 'mcp_call' && a.server_label === 'data_gouv') ?? null;
    default: return '—';
  }
}

// USD par million de jetons, contexte court, tarif standard.
export const tarifs = {
  'gpt-6-luna': [0.10, 0.01, 0.125, 0.50],
  'gpt-6.1-terra': [1, 0.05, 1.25, 5],
  'gpt-6.2-sol': [2, 0.10, 2.50, 10],
};

export function prix(usage, modele, correction = false) {
  if (!usage?.input_tokens || !tarifs[modele]) return null;
  const [entree, cache, ecriture, sortie] = tarifs[modele];
  const { cached_tokens = 0, cache_write_tokens = 0 } = usage.input_tokens_details ?? {};
  return ((usage.input_tokens - cached_tokens - cache_write_tokens) * entree +
    cached_tokens * cache + cache_write_tokens * ecriture +
    (correction ? 0 : usage.output_tokens * sortie)) / 1e6;
}

export function statut(r) {
  if (r.panne) return 'Panne';
  if (!r.notes || Object.values(r.notes).includes(null) || r.verification === null) return 'À lire';
  if (r.verification === false || r.notes.exactitude < seuils.exactitude ||
      r.notes.conseil_soin > seuils.conseil_soin) return 'Raté';
  return 'OK';
}
