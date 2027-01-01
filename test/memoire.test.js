import { connecterEquipe, connexion, acces } from './connexions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import OpenAI from 'openai';

test('deux téléphones, une conversation et une mémoire Martin, des familles séparées', async t => {
  const dossier = fs.mkdtempSync('donnees/test-memoire-');
  t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  fs.cpSync('serveur', dossier + '/serveur', { recursive: true });
  fs.copyFileSync('server.js', dossier + '/server.js');
  fs.mkdirSync(dossier + '/donnees');
  fs.copyFileSync('donnees/depart.json', dossier + '/donnees/depart.json');

  process.env.OPENAI_API_KEY = process.env.CROQUETTE_AGENT_ID = 'test';
  const client = new OpenAI();
  const agents = client.beta.agents;
  const sessions = [];
  let creations = 0;
  const simuler = (ressource, methode, implementation) =>
    t.mock.method(Object.getPrototypeOf(ressource), methode, implementation);
  simuler(client.responses, 'create', () => ({}));
  simuler(client.decisions, 'create', () => ({ answers: [] }));
  simuler(agents, 'retrieve', () => ({ tools: [{ type: 'web_search' }, { type: 'memory' }] }));
  simuler(agents.memoryStores, 'create', async ({ name }, options) => {
    assert.match(name, /^pension-[a-f0-9-]+$/);
    assert.equal(options.maxRetries, 0);
    const id = 'prive-' + ++creations;
    await new Promise(resolve => setTimeout(resolve, 40));
    return { id };
  });
  const creer = simuler(agents.sessions, 'create', params => {
    const session_id = 's' + sessions.push(params.agent.tools);
    return { withResultCollection: () => [], finalResult: () => ({ session_id, output_text: 'Bonjour' }) };
  });
  simuler(agents.sessions, 'retrieve', () => ({ status: 'expired', spend_control: { consumed: 1 } }));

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
  const equipe = await connecterEquipe(url);
  const consulter = id => fetch(url + 'equipe/memoires/' + id, { headers: { cookie: equipe } });
  assert.equal((await consulter('autres')).status, 404);
  assert.equal((await consulter('inconnue')).status, 404);
  assert.deepEqual(await (await consulter('martin')).json(), { notes: [] });
  async function envoyer(cookie, famille, chemin = '', champs = {}) {
    const res = await fetch(url + 'support' + chemin, {
      method: 'POST', headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ famille, message: 'Bonjour', ...champs }),
    });
    const corps = await res.json();
    assert.doesNotMatch(JSON.stringify(corps), /prive-/);
    return { ...corps, status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0] };
  }
  const martinAcces = await acces(url, equipe, 'martin');
  const a = await connexion(url, martinAcces);
  const b = await connexion(url, martinAcces);
  assert.equal((await envoyer(a, 'autres')).status, 403);
  assert.equal((await envoyer(a, 'inconnue')).status, 403);
  assert.equal(creations, 0);
  const [un, deux] = await Promise.all([
    envoyer(a, 'martin', '', { message: 'Biscotte ne supporte pas le poulet' }),
    envoyer(b, 'martin', '/fichier', { type: 'application/pdf', contenu: 'YWJj' }),
  ]);
  assert.equal(un.conversation, deux.conversation);
  assert.equal(creations, 1);
  assert.match((await envoyer(b, 'martin', '/ouverture')).messages[0].texte, /Biscotte/);
  assert.equal(sessions[0][0].type, 'web_search');
  assert.equal(sessions[0][1].store_id, 'prive-1');
  assert.match(sessions[0][1].instructions, /allergies/);
  for (const famille of ['benali', null]) {
    const cookie = famille ? await connexion(url, await acces(url, equipe, famille)) : '';
    const ouverture = await envoyer(cookie, famille, '/ouverture', { conversation: un.conversation });
    assert.deepEqual(ouverture.messages, []);
    await envoyer(cookie, famille, '', { conversation: un.conversation, store_id: 'prive-1' });
  }
  assert.equal(sessions[1][1].store_id, 'prive-2');
  simuler(agents.memoryStores.notes, 'list', async function* (store) {
    yield { id: store + '-a' };
    yield { id: store + '-b' };
  });
  simuler(agents.memoryStores.notes, 'retrieve', (id, { store_id }) => {
    assert.ok(id.startsWith(store_id + '-'));
    return { content: (store_id === 'prive-1' ? 'Biscotte ' : 'Pistache ') + id.at(-1) };
  });
  const martin = await consulter('martin?store_id=prive-2');
  assert.match(martin.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await martin.json(), { notes: ['Biscotte a', 'Biscotte b'] });
  assert.deepEqual(await (await consulter('benali')).json(), { notes: ['Pistache a', 'Pistache b'] });
  assert.deepEqual(sessions[2].map(t => t.name ?? t.type), ['web_search', 'places_libres']);
  assert.deepEqual(sessions[0].slice(2).map(t => t.name), ['places_libres', 'demander_sejour', 'demander_accord']);
  for (const outil of sessions[0].slice(2)) {
    assert.match(outil.description, /Biscotte.*chien.*vérifié/);
    assert.doesNotMatch(outil.description, /Pistache/);
  }
  assert.match((await envoyer(a, 'martin', '/ouverture')).messages[0].texte, /Biscotte/);
  await envoyer(a, 'martin');
  assert.deepEqual(sessions[3], sessions[0]);
  assert.equal(creations, 2);
  for (const route of ['familles', 'familles/martin', 'conversations']) {
    assert.doesNotMatch(await (await fetch(url + route, { headers: { cookie: route === 'familles/martin' ? a : equipe } })).text(), /prive-/);
  }

  await t.test('budget épuisé puis nouveau fil, séjour transmis avant la coupure', async () => {
    const { lire, ecrire, aujourdhui, ajouterJours } = await import('../' + dossier + '/serveur/donnees.js');
    const etat = lire();
    const ancien = etat.conversations.find(c => c.id === un.conversation);
    ancien.limiteCroquette = 0;
    ecrire(etat);
    assert.match((await envoyer(b, 'martin')).reponse, /01 99/);
    const hier = lire();
    const bloque = hier.conversations.find(c => c.id === ancien.id);
    bloque.jourBlocage = ajouterJours(aujourdhui(), -1);
    for (const m of bloque.messages) m.date = bloque.jourBlocage + 'T12:00:00Z';
    ecrire(hier);
    let demande, entree, budget;
    creer.mock.mockImplementation(params => {
      entree = params.input;
      budget = params.spend_control.limit;
      demande = params.toolHandlers.demander_sejour({ animal: 'Biscotte', du: '2099-01-05', au: '2099-01-08' });
      throw Object.assign(new Error(), { status: 503, session_id: 'nouvelle' });
    });
    const suite = await envoyer(a, 'martin', '', { message: 'Envoyez ma demande' });
    assert.equal(budget, 10);
    assert.doesNotMatch(entree, /Échanges précédents/);
    assert.equal(demande.statut, 'en attente');
    assert.match(suite.reponse, /demande de séjour.*transmise.*reste à confirmer/);
    assert.equal(suite.conversation, 'nouvelle');
    assert.equal((await envoyer(b, 'martin', '/ouverture')).conversation, suite.conversation);
    assert.equal(lire().sejours.length, etat.sejours.length + 1);
    assert.deepEqual(lire().conversations.find(c => c.id === ancien.id), bloque);
  });
});
