import OpenAI from 'openai';

const agent = await new OpenAI().beta.agents.retrieve(process.env.CROQUETTE_AGENT_ID);

const { id, instructions, ...reste } = agent;
console.log(JSON.stringify(reste, null, 2));
console.log(instructions.slice(0, 200) + '…');
