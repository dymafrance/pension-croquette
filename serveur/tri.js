import './reglages.js';
import OpenAI from 'openai';
import { avecReprises, codeErreur } from './reprises.js';
import { lire, ecrire } from './donnees.js';
import { questions } from './questions-tri.js';

import { transmissible } from './filtre.js';

let client;
const niveaux = questions.find(q => q.name === 'urgence').levels;

export function interpreter(answers) {
  const resultat = (name, type) => answers.find(a => a.name === name && a.type === type);
  const sujet = resultat('sujet', 'choice')?.choice ?? null;
  const danger = resultat('danger', 'predicate')?.probability ?? null;
  const score = resultat('urgence', 'score')?.score ?? null;
  // Un danger probable passe en tête même si la note est basse ou absente.
  const niveau = danger >= 0.3 ? 3 : score === null ? null : Math.round(score);
  return { sujet, danger, score, niveau, urgence: niveaux[niveau]?.label ?? null };
}

export async function trier({ id, messages }, index = messages.findLastIndex(m => m.qui === 'famille')) {
  const message = messages[index];
  if (!message || !transmissible(message) || !process.env.OPENAI_API_KEY) return;
  try {
    client ??= new OpenAI({ maxRetries: 0 });
    const { answers } = await avecReprises(() => client.decisions.create({
      model: 'gpt-6-luna', input: message.texte, questions,
    }));
    const tri = interpreter(answers);
    const etat = lire();
    const conversation = etat.conversations.find(c => c.id === id);
    const cible = conversation?.messages[index];
    if (!cible || cible.date !== message.date || cible.texte !== message.texte) return;
    cible.tri = tri;
    if (index === conversation.messages.findLastIndex(m => m.qui === 'famille')) {
      conversation.tri = { ...tri, message: index };
    }
    ecrire(etat);
    return tri;
  } catch (erreur) {
    console.warn('Tri indisponible', erreur.status ?? erreur.name, codeErreur(erreur) ?? '');
    if (erreur.message?.includes('api.decisions.write')) {
      console.warn('Vérifier le droit Decisions en écriture de la clé existante.');
    }
  }
}

export function comparerPriorites(a, b) {
  // Les messages sans note restent visibles avant ceux qui peuvent attendre la journée.
  const rang = c => c.messages.some(m => m.filtre === 'detresse') ? 4 : c.tri?.niveau ?? 1.5;
  return rang(b) - rang(a) ||
    Number(b.tri?.danger >= 0.3) - Number(a.tri?.danger >= 0.3) ||
    b.messages.at(-1).date.localeCompare(a.messages.at(-1).date);
}
