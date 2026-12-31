import OpenAI from 'openai';

const sessions = new OpenAI().beta.agents.sessions;

async function lire(flux) {
  for await (const evenement of flux.withResultCollection()) {
    if (evenement.type.endsWith('.delta')) process.stdout.write('.');
    else console.log('\n' + evenement.type);
  }
  const resultat = await flux.finalResult();
  console.log('\nCroquette :', resultat.output_text);
  return resultat.session_id;
}

// Le premier message ouvre la session.
const session = await lire(await sessions.create({
  agent_id: process.env.CROQUETTE_AGENT_ID,
  environment: { type: 'none' },
  spend_control: { limit: 5 },
  input: 'Bonjour, vous gardez les lapins ?',
  stream: true,
}, { maxRetries: 0 }));

// Le suivant part avec son numéro, et un autre modèle.
await sessions.update(session, { agent: { model: 'gpt-6.1-terra' } });
await lire(sessions.stream(session, { input: 'Et les chats, alors ?' }));

// Ce qui reste après : les éléments.
const elements = await sessions.items.list(session, { order: 'asc' });
for (const e of elements.data) console.log(e.type, e.role ?? '');
