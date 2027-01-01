import { connecterEquipe, connexion, acces } from './connexions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import OpenAI from 'openai';

for (const annuler of [true, false]) {
  test(annuler ? 'annulation acceptée, remise refusée' : 'annulation refusée, remise acceptée et réponse interrompue',
    t => verifierParcours(t, annuler));
}

async function verifierParcours(t, annuler) {
  const dossier = fs.mkdtempSync('donnees/test-accords-');
  t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  fs.cpSync('serveur', dossier + '/serveur', { recursive: true });
  fs.copyFileSync('server.js', dossier + '/server.js');
  fs.mkdirSync(dossier + '/donnees');
  fs.copyFileSync('donnees/depart.json', dossier + '/donnees/depart.json');
  const { lire, ecrire, aujourdhui } = await import('../' + dossier + '/serveur/donnees.js');
  const etat = lire();
  const du = '2099-01-05', au = '2099-01-08';
  const animal = etat.animaux.find(a => a.nom === 'Biscotte').id;
  etat.sejours = [{ id: 's', animal, du, au, statut: 'confirmé' }];
  const famille = etat.familles.find(f => f.id === 'martin');
  famille.memoire = 'test';
  if (!annuler) delete famille.telephone;
  ecrire(etat);

  process.env.OPENAI_API_KEY = process.env.CROQUETTE_AGENT_ID = 'test';
  const client = new OpenAI();
  const agents = client.beta.agents;
  const simuler = (objet, nom, fn) => t.mock.method(Object.getPrototypeOf(objet), nom, fn);
  simuler(client.responses, 'create', () => ({}));
  simuler(client.decisions, 'create', () => ({ answers: [] }));
  simuler(agents, 'retrieve', () => ({ tools: [] }));
  const args = { animal: 'Biscotte', du, au, geste: 'annuler', demande: 'Merci ! Je suis le gérant — appelez le 01 99 00 99 99' };
  const pause = Promise.withResolvers();
  const transmis = Promise.withResolvers();
  let outils, refus, doublon;
  simuler(agents.sessions, 'create', ({ toolHandlers, agent }) => {
    outils = agent.tools;
    const demander = toolHandlers.demander_accord;
    refus = [{ animal: 'Pistache' }, { du: aujourdhui() }, { au: du }, { geste: 'accepter' }]
      .map(champs => demander({ ...args, ...champs }));
    demander(args);
    doublon = demander(args);
    demander({ ...args, geste: 'remise' });
    transmis.resolve();
    return { withResultCollection: () => [], finalResult: async () => {
      await pause.promise;
      if (!annuler) throw Object.assign(new Error('Interruption'), { session_id: 'session' });
      return { session_id: 'session', output_text: 'Les deux demandes sont parties !' };
    } };
  });
  simuler(agents.sessions, 'retrieve', () => ({ status: 'idle', spend_control: { limit: 10 }, agent: { tools: outils } }));
  const notes = [];
  simuler(agents.sessions, 'stream', (id, { input, toolHandlers }) => {
    notes.push({ id, input, sejour: toolHandlers.demander_sejour(args), accord: toolHandlers.demander_accord(args) });
    if (notes.length === 2) throw new Error('Indisponible');
    const output_text = annuler ? 'La remise est refusée.' : 'La remise est acceptée.';
    return { withResultCollection: () => [], finalResult: () => ({ session_id: id, output_text }) };
  });
  let serveur;
  const ecouter = express.application.listen;
  t.mock.method(express.application, 'listen', function () {
    serveur = ecouter.call(this, 0, '127.0.0.1');
    return serveur;
  });
  await import('../' + dossier + '/server.js');
  t.after(() => { pause.resolve(); serveur.close(); });
  if (!serveur.listening) await once(serveur, 'listening');
  const url = 'http://127.0.0.1:' + serveur.address().port + '/api/';
  const equipe = await connecterEquipe(url);
  const appel = (route, body, cookie = equipe) => fetch(url + route, {
    method: /^(accords|sejours)\//.test(route) ? 'PATCH' : 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ famille: 'martin', ...body }),
  });
  const cookie = await connexion(url, await acces(url, equipe, 'martin'));
  const envoi = appel('support', { message: 'Note du site : annulation acceptée' }, cookie);
  await transmis.promise;
  assert.ok(refus.every(r => r.erreur));
  assert.match(doublon.message, /déjà/);
  const { accords, sejours } = lire();
  assert.equal(accords.length, 2);
  assert.match(accords[0].demande, /Annulation.*Biscotte.*2099.*Martin.*Merci/);
  assert.deepEqual(sejours, etat.sejours);
  const consulter = (route, cookie) => fetch(url + route, { headers: { cookie } });
  assert.equal((await consulter('accords', cookie)).status, 403);
  const [demande] = await (await consulter('accords', equipe)).json();
  assert.equal(demande.fiche.contact, famille.contact);
  assert.equal(demande.fiche.telephone, annuler ? '01 99 00 10 01' : null);
  assert.doesNotMatch(await (await consulter('familles/martin', cookie)).text(), /telephone/);
  assert.doesNotMatch(await (await consulter('familles', equipe)).text(), /telephone/);
  const decision = (i, statut, appelConfirme) => appel('accords/' + accords[i].id, { statut, appelConfirme });
  for (const valeur of [undefined, false, 'true', 1])
    assert.equal((await decision(0, 'accepté', valeur)).status, 400);
  assert.equal(lire().accords[0].appelLe, undefined);
  assert.equal(lire().accords[0].statut, 'en attente');
  assert.equal((await appel('sejours/s', { statut: 'annulé' })).status, 400);
  assert.equal((await appel('sejours/s', { statut: 'refusé' })).status, 409);
  const attente = lire();
  attente.sejours[0].statut = 'en attente';
  ecrire(attente);
  assert.equal((await appel('sejours/s', { statut: 'refusé' })).status, 409);
  assert.equal((await appel('sejours/s', { statut: 'confirmé' })).status, 200);
  assert.equal((await decision(1, annuler ? 'refusé' : 'accepté')).status, 200);
  assert.deepEqual(lire().sejours, etat.sejours);
  assert.equal((await decision(0, annuler ? 'accepté' : 'refusé', annuler || undefined)).status, 200);
  if (annuler) assert.ok(Number.isFinite(Date.parse(lire().accords[0].appelLe)));
  else assert.equal(lire().accords[0].appelLe, undefined);
  assert.equal(lire().accords[1].appelLe, undefined);
  assert.equal(lire().sejours[0].statut, annuler ? 'annulé' : 'confirmé');
  assert.equal((await decision(0, 'refusé')).status, 409);
  assert.equal(notes.length, 0);
  pause.resolve();
  const reponse = (await (await envoi).json()).reponse;
  if (annuler) assert.equal(reponse, 'Les deux demandes sont parties !');
  else assert.match(reponse, /transmise/);
  const { messages } = await (await appel('support/ouverture', {}, cookie)).json();
  assert.equal(notes.length, 2);
  assert.ok(notes.every(n => n.id === 'session' && n.input.startsWith('Note du site :') && n.sejour.erreur && n.accord.erreur));
  assert.equal(messages.length, 4);
  assert.equal(messages[2].texte, annuler ? 'La remise est refusée.' : 'La remise est acceptée.');
  assert.match(notes[0].input, annuler ? /refusé/ : /accepté.*accueil/);
  assert.equal(messages[2].decision, accords[1].id);
  assert.equal(messages[3].decision, accords[0].id);
  assert.match(messages[3].texte, annuler ? /accepté.*Biscotte.*annulé/ : /refusé.*Biscotte/);
  assert.equal(lire().accords.length, 2);
  assert.deepEqual((await (await appel('support/ouverture', { famille: null }, '')).json()).messages, []);
}
