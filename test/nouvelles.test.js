import { connecterEquipe } from './connexions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import OpenAI from 'openai';
import { dossier, interpreter } from '../serveur/nouvelles.js';

test('aucun texte familial en cas d’alerte, de note absente ou de résultat ambigu', () => {
  const sans = dossier({ animal: { id: 'a', nom: 'Milo' }, notes: [] });
  const avec = dossier({ animal: { id: 'b', nom: 'Mia' }, notes: [{ texte: 'Boite' }] });
  const mot = { animal: 'a', statut: 'brouillon', texte: 'Inventé' };
  const appel = { animal: 'b', statut: 'appel', motif: 'Boite', texte: 'À supprimer' };
  const [a, b] = interpreter(JSON.stringify([mot, appel]), [sans, avec]);
  assert.match(a.alerte, /compléter/);
  assert.match(a.question, /Milo/);
  assert.equal(b.question, undefined);
  assert.equal(interpreter('[{"animal":"a","statut":"incomplet","question":"Quel jeu ?"}]', [sans])[0].question, 'Quel jeu ?');
  assert.match(b.alerte, /Léa, appelle la famille de Mia/);
  assert.equal(a.texte, undefined);
  assert.equal(b.texte, undefined);
  assert.throws(() => interpreter(JSON.stringify([appel, appel]), [avec]));
});

test('une session par soir, relecture, correction et envoi individuel', async t => {
  const dir = fs.mkdtempSync('donnees/test-soir-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync('serveur', dir + '/serveur', { recursive: true });
  fs.copyFileSync('server.js', dir + '/server.js');
  fs.mkdirSync(dir + '/donnees');
  const depart = JSON.parse(fs.readFileSync('donnees/depart.json'));
  depart.notes = depart.notes.filter(n => n.animal !== 'caramel' || n.jour !== 0);
  fs.writeFileSync(dir + '/donnees/depart.json', JSON.stringify(depart));
  Object.assign(process.env, { OPENAI_API_KEY: 'test', CROQUETTE_AGENT_ID: 'test',
    CROQUETTE_ENVIRONMENT_TEMPLATE_ID: 'bureau', NOUVELLES_SKILL_ID: 'soir' });
  const sessions = Object.getPrototypeOf(new OpenAI().beta.agents.sessions);
  const flux = ({ input }) => {
    const liste = JSON.parse(input.split('\n').at(-1));
    const resultats = liste.map(({ animal, nom }) => animal === 'pistache'
      ? { animal, statut: 'appel', motif: 'Peu mangé.' }
      : { animal, statut: 'brouillon', texte: nom + ' a joué. On a fait une pause. Bonne soirée !' });
    return { withResultCollection: () => [{ session: { id: 's1' } }],
      finalResult: () => ({ session_id: 's1', output_text: JSON.stringify(resultats) }) };
  };
  const creation = t.mock.method(sessions, 'create', flux);
  const reprise = t.mock.method(sessions, 'stream', (id, params) => flux(params));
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
  const preparer = () => post('equipe/nouvelles/preparer').then(r => r.json());
  const lire = () => fetch(url + 'nouvelles', { headers: { cookie: equipe } }).then(r => r.json());
  const [{ date, brouillons }] = await Promise.all([preparer(), preparer()]);
  assert.equal(creation.mock.callCount(), 1);
  const [params, options] = creation.mock.calls[0].arguments;
  assert.match(params.input, /^Sers-toi de la skill nouvelles-du-soir\./);
  assert.equal(params.environment.skills[0].skill_id, 'soir');
  assert.equal(params.environment.environment_template_id, 'bureau');
  assert.equal(params.spend_control.limit, 10);
  assert.equal(options.maxRetries, 0);
  assert.equal(brouillons.length, 5);
  assert.deepEqual(await lire(), []);
  const alerte = brouillons.find(b => b.alerte);
  assert.equal((await post('nouvelles', { ...alerte, date, texte: 'Non' })).status, 409);
  const mot = { ...brouillons.find(b => b.animal === 'biscotte'), date, texte: 'Corrigé', photo: null };
  const envoi = await (await post('nouvelles', mot)).json();
  assert.equal(envoi.texte, 'Corrigé');
  assert.equal(envoi.photo, '/images/notes/biscotte.jpg');
  assert.equal((await post('nouvelles', mot)).status, 409);
  mot.envoi = envoi.id;
  await post('notes', { animal: mot.animal, texte: 'Ajout' });
  assert.equal((await post('nouvelles', mot)).status, 409);
  await preparer();
  assert.equal(reprise.mock.calls[0].arguments[0], 's1');
  assert.equal((await lire()).length, 1);
  const consulter = () => fetch(url + 'equipe/nouvelles', { headers: { cookie: equipe } }).then(r => r.json());
  const avant = (await consulter()).brouillons;
  const caramel = avant.find(b => b.animal === 'caramel');
  assert.match(caramel.question, /Caramel/);
  const repondre = body => post('equipe/nouvelles/repondre', { ...caramel, date, ...body });
  assert.equal((await repondre({ texte: ' ' })).status, 400);
  assert.equal((await repondre({ date: '2000-01-01', texte: 'Hier' })).status, 409);
  const session = t.mock.method(sessions, 'retrieve', async () => ({ status: 'idle' }));
  const texte = 'Il a joué avec une balle.';
  reprise.mock.mockImplementationOnce(() => { throw new Error('Interruption'); });
  const echec = await (await repondre({ texte })).json();
  const attente = echec.brouillons.find(b => b.animal === 'caramel');
  assert.equal(attente.aReprendre, true);
  assert.deepEqual(attente.notes, [texte]);
  assert.equal((await repondre({ texte })).status, 409);
  assert.equal(reprise.mock.calls.at(-1).arguments[0], 's1');
  const entrees = input => JSON.parse(input.split('\n').at(-1));
  assert.deepEqual(entrees(reprise.mock.calls.at(-1).arguments[1].input).map(d => d.animal), ['caramel']);
  session.mock.mockImplementationOnce(async () => ({ status: 'budget_reached' }));
  const apres = (await (await repondre({ version: attente.version })).json()).brouillons;
  assert.equal(creation.mock.callCount(), 2);
  assert.deepEqual(entrees(creation.mock.calls.at(-1).arguments[0].input).map(d => d.animal), ['caramel']);
  assert.match(apres.find(b => b.animal === 'caramel').texte, /Caramel/);
  const autres = liste => liste.filter(b => b.animal !== 'caramel');
  assert.deepEqual(autres(apres), autres(avant));
  assert.deepEqual(await lire(), [envoi]);
});
