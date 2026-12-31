import OpenAI from 'openai';
import { z } from 'zod';
import { zodTextFormat } from 'openai/helpers/zod';

const openai = new OpenAI();
const Resume = z.object({
  demande: z.string().nullable(),
  suite: z.string().nullable(),
});

const reponse = await openai.responses.parse({
  model: 'gpt-6-luna',
  instructions: 'Résume ce message pour l’équipe de la pension.',
  input: 'Bonjour, je voudrais faire garder Rocky du 6 au 9 janvier.',
  text: { format: zodTextFormat(Resume, 'resume') },
});
console.log(reponse.output_parsed);

const decision = await openai.decisions.create({
  model: 'gpt-6-luna',
  input: 'Bonjour, Ginger a mangé du chocolat, je fais quoi ?',
  questions: [{ type: 'predicate', name: 'danger', instructions: 'Un animal est en danger.' }],
});
console.log(decision.answers[0]);
