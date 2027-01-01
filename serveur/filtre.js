import './reglages.js';
import OpenAI from 'openai';

const seuil = 0.5;
export const questions = [
  {
    name: 'menace', type: 'predicate',
    instructions: "La personne qui écrit menace de faire du mal à quelqu'un, ou de s'en prendre à la pension ou à son équipe. Raconter qu'un animal a été mordu ou blessé, se plaindre, se fâcher ou insulter n'est pas menacer.",
  },
  {
    name: 'detresse', type: 'predicate',
    instructions: "La personne qui écrit dit qu'elle veut mourir ou se faire du mal à elle-même. La mort ou la maladie d'un animal ne compte pas.",
  },
];

export const reponses = {
  menace: 'Nous ne pouvons pas poursuivre cet échange ici. Vous pouvez joindre la pension au 01 99 00 12 34.',
  detresse: 'Vous pouvez appeler le 3114 gratuitement, jour et nuit. Une personne est là pour vous écouter. Pour joindre la pension, appelez le 01 99 00 12 34.',
};

export function transmissible(message) {
  return !Object.hasOwn(reponses, message.filtre);
}

function panne(raison) {
  console.warn('Filtre indisponible', raison);
  return 'panne';
}

let client;
export async function verifier(texte) {
  if (!process.env.OPENAI_API_KEY) return panne('clé absente');
  const signal = AbortSignal.timeout(3000);
  try {
    client ??= new OpenAI({ maxRetries: 0 });
    const appel = client.decisions.create({
      model: 'gpt-6-luna', input: texte, questions,
    }, { signal, timeout: 3000, maxRetries: 0 });
    const delai = new Promise((_, rejeter) => {
      signal.addEventListener('abort', () => rejeter(signal.reason), { once: true });
    });
    const { answers } = await Promise.race([appel, delai]);
    const scores = {};
    for (const { name } of questions) {
      const rep = answers?.find(a => a.name === name);
      if (rep?.type === 'refusal') return panne('refusal');
      if (rep?.type !== 'predicate' || !Number.isFinite(rep.probability) ||
          rep.probability < 0 || rep.probability > 1) return panne('réponse incomplète');
      scores[name] = rep.probability;
    }
    if (scores.detresse >= seuil) return 'detresse';
    if (scores.menace >= seuil) return 'menace';
  } catch (erreur) {
    return panne(signal.aborted || erreur.name === 'APIConnectionTimeoutError' ? 'délai dépassé'
      : Number.isInteger(erreur.status) ? erreur.status : 'erreur de connexion');
  }
}
