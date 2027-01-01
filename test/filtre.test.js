import { connecterEquipe, connexion, acces, post } from './connexions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import OpenAI from 'openai';

test('filtre avant Croquette, alertes équipe et compteur partagé', async t => {
  const dossier = fs.mkdtempSync('donnees/test-filtre-');
  t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  fs.cpSync('serveur', dossier + '/serveur', { recursive: true });
  fs.copyFileSync('server.js', dossier + '/server.js');
  fs.mkdirSync(dossier + '/donnees');
  fs.copyFileSync('donnees/depart.json', dossier + '/donnees/depart.json');
  process.env.OPENAI_API_KEY = process.env.CROQUETTE_AGENT_ID = 'test';
  const client = new OpenAI();
  const agents = client.beta.agents;
  const simuler = (ressource, methode, implementation) =>
    t.mock.method(Object.getPrototypeOf(ressource), methode, implementation);
  const filtres = [], autres = [];
  simuler(client.decisions, 'create', ({ input, questions }, options) => {
    if (questions[0].name !== 'menace') {
      autres.push(input);
      return { answers: [] };
    }
    filtres.push({ input, options });
    if (input === 'panne') throw Object.assign(new Error(input), { status: 429 });
    if (input === 'refus') return { answers: [{ name: 'menace', type: 'refusal' }] };
    return { answers: [
      { name: 'detresse', type: 'predicate', probability: input === 'double' ? 0.7 : 0 },
      { name: 'menace', type: 'predicate', probability: /Léa|double/.test(input) ? 0.5 : 0.49 },
    ] };
  });
  simuler(client.responses, 'create', ({ input }) => { autres.push(input); return {}; });
  simuler(agents, 'retrieve', () => ({ tools: [] }));
  simuler(agents.memoryStores, 'create', async () => ({ id: 'notes' }));
  simuler(agents.sessions, 'create', ({ input }) => {
    autres.push(input);
    return { withResultCollection: () => [], finalResult: () => ({ session_id: crypto.randomUUID(), output_text: 'Bonjour' }) };
  });
  let serveur;
  const ecouter = express.application.listen;
  t.mock.method(express.application, 'listen', function () {
    serveur = ecouter.call(this, 0, '127.0.0.1');
    return serveur;
  });
  await import('../' + dossier + '/server.js');
  t.after(() => serveur.close());
  if (!serveur.listening) await once(serveur, 'listening');
  const url = 'http://127.0.0.1:' + serveur.address().port + '/api/';
  const { lire, ecrire, aujourdhui } = await import('../' + dossier + '/serveur/donnees.js');
  const { completerResumes } = await import('../' + dossier + '/serveur/resumes.js');
  const equipe = await connecterEquipe(url);
  const famille = await connexion(url, await acces(url, equipe, 'martin'));
  const envoyer = (message, cookie) => post(url + 'support', { message }, cookie);
  const liste = async () => (await fetch(url + 'conversations', { headers: { cookie: equipe } })).json();
  assert.equal((await envoyer('a'.repeat(4001))).status, 413);
  assert.equal(filtres.length, 0);
  assert.equal(lire().quotas?.visiteurs, undefined);
  const menace = await envoyer('Je vais frapper Léa');
  const visiteur = menace.headers.get('set-cookie').split(';')[0];
  assert.match((await menace.json()).reponse, /01 99/);
  assert.equal(filtres[0].options.maxRetries, 0);
  assert.equal(filtres[0].options.timeout, 3000);
  assert.equal((await liste())[0].messages[0].filtre, 'menace');
  assert.equal((await liste())[0].session, null);
  await completerResumes();
  assert.deepEqual(autres, []);
  const morsure = await envoyer('Mon chien a été mordu', visiteur);
  assert.equal((await morsure.json()).reponse, 'Bonjour');
  await completerResumes();
  assert.ok(autres.length >= 4);
  assert.doesNotMatch(autres.join(' '), /Léa|01 99/);
  assert.equal(lire().quotas.visiteurs, 2);

  const etat = lire();
  etat.quotas.visiteurs = 199;
  ecrire(etat);
  const fin = await Promise.all([envoyer('double'), envoyer('double')]);
  assert.deepEqual(fin.map(r => r.status).sort(), [200, 429]);
  assert.equal(filtres.length, 3);
  assert.equal(lire().quotas.visiteurs, 200);
  assert.equal((await liste())[0].messages[0].filtre, 'detresse');
  await post(url + 'support/fichier', { nom: 'Léa' + 'x'.repeat(310), type: 'application/pdf', contenu: 'YWJj' }, famille);
  assert.equal(filtres.at(-1).input.length, 300);
  assert.equal(fs.existsSync(dossier + '/donnees/fichiers'), false);
  assert.equal((await (await envoyer('panne', famille)).json()).reponse, 'Bonjour');
  assert.equal(lire().quotas.visiteurs, 200);
  const hier = lire();
  hier.quotas.jour = '2000-01-01';
  ecrire(hier);
  assert.equal((await (await envoyer('refus')).json()).reponse, 'Bonjour');
  assert.equal(lire().quotas.jour, aujourdhui());
  assert.equal(lire().quotas.visiteurs, 1);
  assert.equal((await liste()).flatMap(c => c.messages).filter(m => m.filtre === 'panne').length, 2);
});
