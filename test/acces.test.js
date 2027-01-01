import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { once } from 'node:events';
import express from 'express';
import { post, connexion, connecterEquipe, acces } from './connexions.js';

test('contrôle des pages, des données, des sessions et des essais de connexion', async t => {
  const dossier = fs.mkdtempSync('donnees/test-acces-');
  t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  fs.cpSync('serveur', dossier + '/serveur', { recursive: true });
  fs.cpSync('public', dossier + '/public', { recursive: true });
  fs.copyFileSync('server.js', dossier + '/server.js');
  fs.mkdirSync(dossier + '/donnees');
  fs.copyFileSync('donnees/depart.json', dossier + '/donnees/depart.json');
  delete process.env.MOT_DE_PASSE_EQUIPE;
  delete process.env.OPENAI_API_KEY;
  let serveur;
  const ecouter = express.application.listen;
  t.mock.method(express.application, 'listen', function () {
    serveur = ecouter.call(this, 0, '127.0.0.1');
    return serveur;
  });
  await import('../' + dossier + '/server.js');
  t.after(() => serveur.close());
  if (!serveur.listening) await once(serveur, 'listening');
  const base = 'http://127.0.0.1:' + serveur.address().port + '/';
  const url = base + 'api/';
  const get = (route, cookie = '') => fetch(url + route, { headers: { cookie } });
  for (const page of ['equipe', 'equipe.html', 'EQUIPE', '%65quipe']) {
    const r = await fetch(base + page, { redirect: 'manual' });
    assert.ok([302, 401, 403, 404].includes(r.status));
    if (r.status === 302) assert.equal(r.headers.get('location'), '/connexion-equipe');
  }
  for (const page of ['mon-espace', 'connexion-equipe', 'reserver', '']) {
    assert.equal((await fetch(base + page)).status, 200);
  }
  assert.equal((await post(url + 'connexion', { equipe: true, motDePasse: '' })).status, 401);
  for (const route of ['familles', 'sejours', 'planning', 'presents', 'conversations', 'accords', 'archives', 'nouvelles', 'inconnue'])
    assert.equal((await get(route)).status, 401);
  const animaux = await (await get('pensionnaires')).json();
  assert.deepEqual(Object.keys(animaux[0]).sort(), ['espece', 'nom', 'photo', 'presentation']);
  const equipe = await connecterEquipe(url);
  const page = await fetch(base + 'equipe.html', { headers: { cookie: equipe } });
  assert.equal(page.status, 200);
  assert.match(page.headers.get('cache-control'), /no-store/);
  const identifiants = await acces(url, equipe, 'martin');
  const a = await connexion(url, identifiants);
  const b = await connexion(url, identifiants);
  const etat = fs.readFileSync(dossier + '/donnees/etat.json', 'utf8');
  assert.ok(!etat.includes(identifiants.motDePasse) && !etat.includes(a.split('=')[1]));
  assert.equal((await get('familles/martin', a)).status, 200);
  for (const route of ['familles', 'familles/benali', 'conversations', 'equipe/memoires/martin'])
    assert.equal((await get(route, a)).status, 403);
  assert.equal((await post(url + 'reservations', { famille: 'martin' })).status, 403);
  assert.equal((await post(url + 'reservations', { famille: 'benali' }, a)).status, 403);
  assert.equal((await post(url + 'voix', {})).status, 401);
  assert.equal((await post(url + 'support/fichier', {})).status, 401);
  assert.equal((await get('support/photo/0')).status, 401);
  const nouveauMot = 'phrase de test familiale';
  const modif = await post(url + 'mot-de-passe', { actuel: identifiants.motDePasse, nouveauMot }, a);
  assert.equal(modif.status, 200);
  assert.equal((await get('familles/martin', b)).status, 403);
  assert.equal((await post(url + 'connexion', identifiants)).status, 401);
  const c = await connexion(url, { identifiant: 'martin', motDePasse: nouveauMot });
  const visite = await post(url + 'support/ouverture', {});
  const ancien = visite.headers.get('set-cookie').split(';')[0];
  const sortie = await post(url + 'deconnexion', {}, c + '; ' + ancien);
  const cookies = sortie.headers.getSetCookie();
  assert.ok(cookies.some(h => h.startsWith('croquetteFil=') && !h.startsWith(ancien) && /HttpOnly.*SameSite=Lax/.test(h)));
  assert.equal((await get('familles/martin', c)).status, 403);
  assert.deepEqual((await (await post(url + 'support/ouverture', {}, c)).json()).messages, []);
  const d = await connexion(url, { identifiant: 'martin', motDePasse: nouveauMot });
  await acces(url, equipe, 'martin');
  assert.equal((await get('familles/martin', d)).status, 403);
  await post(url + 'deconnexion', {}, equipe);
  assert.equal((await get('conversations', equipe)).status, 401);
  for (let n = 0; n < 5; n++) assert.equal((await post(url + 'connexion', { equipe: true, motDePasse: 'non' })).status, 401);
  assert.equal((await post(url + 'connexion', { equipe: true, motDePasse: process.env.MOT_DE_PASSE_EQUIPE })).status, 429);
});
