import OpenAI from 'openai';

const openai = new OpenAI();
const inconnu = new OpenAI({ apiKey: 'cle-inventee' });

async function essayer(nom, appel) {
  try {
    await appel();
    console.log(nom, ': accepté\n');
  } catch (erreur) {
    console.log(nom, '\n ', erreur.message, '\n ', erreur.code, '\n');
  }
}

await essayer('Une clé inventée', () => inconnu.models.list());
await essayer('Un droit fermé', () => openai.batches.list());
await essayer('Un modèle inconnu', () => openai.responses.create({ model: 'gpt-croquette', input: 'Bonjour' }));
