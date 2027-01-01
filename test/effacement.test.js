import { connecterEquipe, connexion, acces, post } from './connexions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import OpenAI from 'openai';

test('effacement sur le site, sur demande et après 30 jours', async t => {
  const dir = fs.mkdtempSync('donnees/test-effacement-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync('serveur', dir + '/serveur', { recursive: true });
  fs.copyFileSync('server.js', dir + '/server.js');
  fs.mkdirSync(dir + '/donnees');
  fs.copyFileSync('donnees/depart.json', dir + '/donnees/depart.json');
  const { lire, ecrire, aujourdhui } = await import('../' + dir + '/serveur/donnees.js');
  process.env.OPENAI_API_KEY = process.env.CROQUETTE_AGENT_ID = 'test';
  const client = new OpenAI();
  const agents = client.beta.agents;
  const simuler = (objet, nom, fn) => t.mock.method(Object.getPrototypeOf(objet), nom, fn);
  simuler(client.responses, 'create', () => ({}));
  simuler(client.decisions, 'create', () => ({ answers: [] }));
  simuler(agents, 'retrieve', () => ({ tools: [] }));
  simuler(agents.memoryStores, 'create', async () => ({ id: 'notes' }));
  const ouvertures = [];
  simuler(agents.sessions, 'create', params => {
    const session_id = 'fil-' + ouvertures.push(params);
    return { withResultCollection: () => [{ session: { id: session_id, spend_control: { consumed: 2 } } }],
      finalResult: () => ({ session_id, output_text: 'Réponse' }) };
  });
  const distants = [agents.sessions, agents.memoryStores.notes].map(o => simuler(o, 'delete', () => {}));
  let serveur;
  const ecouter = express.application.listen;
  t.mock.method(express.application, 'listen', function () {
    return serveur = ecouter.call(this, 0, '127.0.0.1');
  });
  await import('../' + dir + '/server.js');
  t.after(() => serveur.close());
  if (!serveur.listening) await once(serveur, 'listening');
  const url = 'http://127.0.0.1:' + serveur.address().port + '/api/';
  const equipe = await connecterEquipe(url);
  const famille = await connexion(url, await acces(url, equipe, 'martin'));
  const envoyer = (body, route = '') => post(url + 'support' + route, body, famille);
  const { conversation } = await (await envoyer({ message: 'SECRET' })).json();
  await envoyer({ type: 'application/pdf', nom: 'secret.pdf', contenu: 'YWJj' }, '/fichier');
  const etat = lire();
  const [c] = etat.conversations;
  assert.equal(c.effacementAuto, true);
  assert.ok(c.messages[2].pdf);
  c.messages[0].photo = 'photo.jpg';
  c.resume = 'SECRET';
  c.tri = { sujet: 'SECRET' };
  c.anciennesSessions = ['precedente'];
  fs.writeFileSync(dir + '/donnees/fichiers/photo.jpg', 'test');
  const animal = etat.animaux.find(a => a.famille === 'martin');
  const sejour = etat.sejours.find(s => s.animal === animal.id);
  etat.accords.push({ id: 'a', conversation, geste: 'remise', statut: 'en attente',
    sejour: sejour.id, demande: 'Remise — SECRET' });
  ecrire(etat);
  const supprimer = cookie => fetch(url + 'conversations/' + conversation, { method: 'DELETE', headers: { cookie } });
  assert.equal((await supprimer('')).status, 401);
  assert.equal((await supprimer(famille)).status, 403);
  delete process.env.OPENAI_API_KEY;
  assert.equal((await supprimer(equipe)).status, 200);
  assert.deepEqual(fs.readdirSync(dir + '/donnees/fichiers'), []);
  assert.doesNotMatch(JSON.stringify(lire()), /SECRET/i);
  assert.deepEqual(lire().sejours, etat.sejours);
  assert.deepEqual(lire().effacements, [{ jour: aujourdhui(), famille: 'martin', sessions: ['precedente', conversation] }]);
  assert.equal(lire().accords[0].demande, 'Remise — conversation effacée');
  const decision = await fetch(url + 'accords/a', { method: 'PATCH', headers: { cookie: equipe,
    'Content-Type': 'application/json' }, body: JSON.stringify({ statut: 'refusé' }) });
  assert.equal(decision.status, 200);
  assert.deepEqual((await (await envoyer({}, '/ouverture')).json()).messages, []);
  process.env.OPENAI_API_KEY = 'test';
  await envoyer({ message: 'Suite' });
  assert.equal(ouvertures[1].spend_control.limit, 7);
  assert.doesNotMatch(ouvertures[1].input, /SECRET/);
  const suite = lire();
  const vieux = { date: new Date(Date.now() - 30 * 86400000).toISOString(), texte: 'ancien' };
  suite.conversations[0].messages = [vieux];
  const avant = { id: 'avant', messages: [vieux] };
  const recent = { id: 'recent', effacementAuto: true, messages: [vieux, { date: new Date().toISOString() }] };
  suite.conversations.push(avant, recent);
  ecrire(suite);
  await envoyer({}, '/ouverture');
  assert.equal(lire().conversations.length, 3);
  delete suite.dernierNettoyage;
  ecrire(suite);
  await envoyer({}, '/ouverture');
  assert.deepEqual(lire().conversations, [avant, recent]);
  assert.deepEqual(lire().effacements.at(-1).sessions, ['fil-2']);
  // Le bouton attend la fin de la réponse, même si le navigateur de la famille reste ouvert.
  const pause = Promise.withResolvers();
  const commence = Promise.withResolvers();
  t.after(() => pause.resolve());
  simuler(agents.sessions, 'retrieve', async () => {
    commence.resolve();
    await pause.promise;
    return { status: 'expired', spend_control: { consumed: 1 } };
  });
  const premier = await (await envoyer({ message: 'Premier' })).json();
  const enCours = envoyer({ message: 'Dernier' });
  await commence.promise;
  const suppression = fetch(url + 'conversations/' + premier.conversation, {
    method: 'DELETE', headers: { cookie: equipe },
  });
  await fetch(url + 'session');
  assert.ok(lire().conversations.some(c => c.id === premier.conversation));
  pause.resolve();
  assert.equal((await enCours).status, 200);
  assert.equal((await suppression).status, 200);
  assert.deepEqual(lire().conversations, [avant, recent]);
  assert.deepEqual(lire().effacements.at(-1).sessions, ['fil-3', 'fil-4']);
  assert.ok(distants.every(m => !m.mock.callCount()));
  assert.ok(ouvertures.every(p => !('expires_after' in p)));
});
