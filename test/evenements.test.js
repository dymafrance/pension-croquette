import { connecterEquipe } from './connexions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import OpenAI from 'openai';
import { createHmac } from 'node:crypto';

test('notification signée, deux passages et relecture obligatoire', async t => {
  const dir = fs.mkdtempSync('donnees/test-soir-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync('serveur', dir + '/serveur', { recursive: true });
  fs.copyFileSync('server.js', dir + '/server.js');
  fs.mkdirSync(dir + '/donnees');
  fs.copyFileSync('donnees/depart.json', dir + '/donnees/depart.json');
  Object.assign(process.env, { OPENAI_API_KEY: 'test', CROQUETTE_AGENT_ID: 'test',
    CROQUETTE_ENVIRONMENT_TEMPLATE_ID: 'bureau', NOUVELLES_SKILL_ID: 'soir' });
  const sessions = Object.getPrototypeOf(new OpenAI().beta.agents.sessions);
  let serveur;
  const ecouter = express.application.listen;
  t.mock.method(express.application, 'listen', function () {
    serveur = ecouter.call(this, 0, '127.0.0.1');
    return serveur;
  });
  await import('../' + dir + '/server.js');
  t.after(() => serveur.close());
  if (!serveur.listening) await once(serveur, 'listening');
  const url = 'http://127.0.0.1:' + serveur.address().port + '/api/';
  const equipe = await connecterEquipe(url);
  const post = (route, body = {}) => fetch(url + route, {
    method: 'POST', headers: { cookie: equipe, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  process.env.OPENAI_WEBHOOK_SECRET = 'test';
  process.env.SECRET_NOTES = 'notes';
  const client = new OpenAI().beta.agents.sessions;
  const tours = Object.getPrototypeOf(client.turns);
  const items = Object.getPrototypeOf(client.turns.items);
  const recuperer = t.mock.method(sessions, 'retrieve', async () => ({
    metadata: { travail: 'nouvelles' }, spend_control: { consumed: 4 }, status: 'idle',
  }));
  const budget = t.mock.method(sessions, 'update', async () => {});
  const maintenant = Math.floor(Date.now() / 1000);
  let tour = { id: 'a', started_at: maintenant, status: 'completed' };
  t.mock.method(tours, 'list', async () => ({ data: [tour] }));
  const consulter = () => fetch(url + 'equipe/nouvelles', { headers: { cookie: equipe } }).then(r => r.json());
  const notes = () => fetch(url + 'notes', { headers: { Authorization: 'Bearer notes' } }).then(r => r.json());
  const notifier = async (id, type = 'idle', valide = true) => {
    const body = JSON.stringify({ type: 'agent.session.' + type, data: { id: 'soir' } }, null, 2);
    const signature = createHmac('sha256', 'test').update(id + '.' + maintenant + '.' + body).digest('base64');
    const r = await fetch(url + 'openai/evenements', { method: 'POST', body, headers: {
      'Content-Type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(maintenant),
      'webhook-signature': 'v1,' + (valide ? signature : 'faux'),
    } });
    assert.equal(r.status, valide ? 200 : 400);
  };
  assert.equal((await fetch(url + 'equipe/nouvelles')).status, 401);
  await notifier('0', 'idle', false);
  assert.equal(recuperer.mock.callCount(), 0);
  recuperer.mock.mockImplementationOnce(async () => ({
    metadata: { travail: 'nouvelles' }, spend_control: { consumed: 4 }, status: 'in_progress',
  }));
  await notifier('1', 'in_progress');
  assert.equal(budget.mock.calls[0].arguments[1].spend_control.limit, 14);
  const { pensionnaires } = await notes();
  t.mock.method(items, 'list', (id, params) => {
    assert.equal(params.session_id, 'soir');
    const text = JSON.stringify(pensionnaires.map(({ animal }) => animal === 'caramel'
      ? { animal, statut: 'incomplet', question: 'A-t-il joué ?' }
      : { animal, statut: 'brouillon', texte: id }));
    return [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }];
  });
  await post('notes', { animal: 'biscotte', texte: 'Observation tardive' });
  await notes();
  await notifier('2');
  await notifier('2');
  assert.equal(recuperer.mock.callCount(), 2);
  assert.equal((await consulter()).aRefaire, true);
  assert.equal((await consulter()).brouillons.length, 4);
  const avant = await consulter();
  const caramel = avant.brouillons.find(b => b.animal === 'caramel');
  assert.equal(caramel.question, 'A-t-il joué ?');
  tour = { ...tour, id: 'individuel' };
  const reprise = t.mock.method(sessions, 'stream', () => ({
    withResultCollection: () => [{ turn_id: tour.id }],
    finalResult: () => ({ output_text: '[{"animal":"caramel","statut":"brouillon","texte":"Caramel a joué."}]' }),
  }));
  const apres = await (await post('equipe/nouvelles/repondre', {
    animal: 'caramel', date: avant.date, version: caramel.version, texte: 'Jeu avec une balle',
  })).json();
  assert.equal(reprise.mock.calls[0].arguments[0], 'soir');
  assert.equal(apres.brouillons.find(b => b.animal === 'caramel').texte, 'Caramel a joué.');
  await notifier('individuel');
  assert.deepEqual(await consulter(), apres);
  tour = { ...tour, id: 'b', started_at: maintenant + 5 };
  await notifier('3');
  assert.match((await consulter()).erreur, /relu/);
  assert.equal((await fetch(url + 'nouvelles', { headers: { cookie: equipe } }).then(r => r.json())).length, 0);
});
