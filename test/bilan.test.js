import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import OpenAI from 'openai';
import { demande } from '../serveur/bilan.js';
import { connecterEquipe, post } from './connexions.js';

test('sept jours inclus, une fiche par présent, sans coordonnées', () => {
  const animal = { id: 'a', nom: 'Milo', famille: 'privé' };
  const notes = ['2026-12-24','2026-12-25','2026-12-31','2027-01-01'].map(date =>
    ({ date, animal: 'a', texte: 'Martin abc@example.org ' + date, auteur: 'privé' }));
  const p = demande({ familles: [{ nom: 'Famille Martin' }], notes },
    [{ animal }, { animal }, { animal: { id: 'b', nom: 'Mia' } }], '2026-12-31');
  const fiches = p.environment.files.map(f => Buffer.from(f.data, 'base64').toString());
  assert.equal(fiches.length, 2);
  assert.match(fiches[0], /vendredi 25 décembre 2026/);
  assert.match(fiches[0], /jeudi 31 décembre 2026/);
  assert.doesNotMatch(fiches.join(''), /Martin|@|privé|2026-12-24|2027/);
  assert.deepEqual(JSON.parse(fiches[1]).notes, []);
  assert.equal(p.spend_control.limit, 30);
  assert.equal(p.metadata.travail, 'bilan');
  assert.deepEqual(p.agent.multi_agent, { enabled: true, max_concurrent_subagents: 4 });
});

test('bilan privé, double clic, récupération puis conservation après échec', async t => {
  const dir = fs.mkdtempSync('donnees/test-bilan-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync('serveur', dir + '/serveur', { recursive: true });
  fs.copyFileSync('server.js', dir + '/server.js');
  fs.mkdirSync(dir + '/donnees');
  fs.copyFileSync('donnees/depart.json', dir + '/donnees/depart.json');
  process.env.OPENAI_API_KEY = 'test';
  const api = new OpenAI().beta.agents.sessions;
  const creation = t.mock.method(Object.getPrototypeOf(api), 'create', async () => ({ id: 's' }));
  let status = 'idle';
  t.mock.method(Object.getPrototypeOf(api), 'retrieve', async () => ({ status }));
  const fichiers = Object.getPrototypeOf(api.artifacts);
  t.mock.method(fichiers, 'list', async () => ({ data: [{ id: 'pdf', path: '/workspace/outputs/bilan.pdf' }] }));
  const pdf = '%PDF-1.4 test %%EOF';
  t.mock.method(fichiers, 'content', async () => new Response(pdf));
  let serveur;
  const ecouter = express.application.listen;
  t.mock.method(express.application, 'listen', function () {
    return serveur = ecouter.call(this, 0, '127.0.0.1');
  });
  await import('../' + dir + '/server.js');
  t.after(() => serveur.close());
  if (!serveur.listening) await once(serveur, 'listening');
  const { suivreBilan } = await import('../' + dir + '/serveur/bilan.js');
  const base = 'http://127.0.0.1:' + serveur.address().port + '/api/';
  const url = base + 'equipe/bilan';
  const cookie = await connecterEquipe(base);
  const lire = (suite = '') => fetch(url + suite, { headers: { cookie } });
  assert.equal((await post(url, {})).status, 401);
  const lancer = () => post(url, {}, cookie);
  const [r] = await Promise.all([lancer(), lancer()]);
  assert.equal(r.status, 202);
  assert.equal(creation.mock.callCount(), 1);
  await suivreBilan();
  assert.equal((await fetch(url + '/pdf')).status, 401);
  assert.equal(await (await lire('/pdf')).text(), pdf);
  status = 'budget_reached';
  await lancer();
  await suivreBilan();
  assert.equal((await (await lire()).json()).erreur, true);
  assert.equal(await (await lire('/pdf')).text(), pdf);
});
