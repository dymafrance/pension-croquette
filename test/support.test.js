import test from 'node:test';
import assert from 'node:assert/strict';
import OpenAI from 'openai';
import { repondre, joindre } from '../serveur/support.js';
import { avecReprises } from '../serveur/reprises.js';
import { aujourdhui } from '../serveur/donnees.js';

process.env.OPENAI_API_KEY = 'test';
process.env.CROQUETTE_AGENT_ID = 'test';
const sessions = Object.getPrototypeOf(new OpenAI().beta.agents.sessions);
const flux = (...evenements) => ({
  withResultCollection: () => evenements,
  finalResult: () => ({ session_id: 's1', output_text: 'Bonjour' }),
});

function simuler(t, fonctions) {
  t.mock.method(Object.getPrototypeOf(new OpenAI().beta.agents), 'retrieve', () => ({ tools: [] }));
  const appels = [];
  for (const nom of ['create', 'retrieve', 'update', 'stream']) {
    t.mock.method(sessions, nom, (...args) => {
      appels.push(nom);
      return fonctions[nom](...args);
    });
  }
  return appels;
}

test('le planning est disponible dès la création et à la reprise sans interrompre la réponse', async t => {
  let tools;
  const gestionnaires = [];
  function reponse(params) {
    gestionnaires.push(Object.keys(params.toolHandlers));
    return flux({ type: 'agent.session.requires_action', session: {
      id: 's1', required_actions: [{ type: 'function_call', name: 'places_libres' }],
    } });
  }
  const appels = simuler(t, {
    create: params => reponse(params),
    retrieve: () => ({ status: 'idle', spend_control: { limit: 10 }, agent: { tools } }),
    update: (_, params) => { tools = params.agent.tools; },
    stream: (_, params) => reponse(params),
  });
  for (const conversation of [null, 's1', 's1']) {
    const resultat = await repondre({ conversation, message: 'Des places ?' });
    assert.equal(resultat.reponse, 'Bonjour');
  }
  assert.equal(tools[0].name, 'places_libres');
  assert.deepEqual(appels, ['create', 'retrieve', 'update', 'stream', 'retrieve', 'stream']);
  assert.deepEqual(gestionnaires, Array(3).fill(['places_libres']));
});

test('dix centimes dès le premier envoi, arrêt pendant le direct puis aucune relance', async t => {
  let parametres;
  const appels = simuler(t, {
    create: params => {
      parametres = params;
      return flux({ type: 'agent.session.budget_reached', session: { id: 's1' } });
    },
  });
  const suivi = {};
  const resultat = await repondre({ message: 'Bonjour', suivi, publier() {} });
  assert.deepEqual(parametres.spend_control, { limit: 10 });
  assert.equal(resultat.conversation, 's1');
  assert.match(resultat.reponse, /01 99 00 12 34/);
  assert.doesNotMatch(JSON.stringify(resultat), /budget|limite|centime|dollar/i);
  assert.equal(suivi.limite, 0);
  const suite = { suivi: { limite: suivi.limite }, conversation: 's1' };
  assert.deepEqual(await repondre({ ...suite, message: 'Encore' }), resultat);
  assert.deepEqual(await joindre({ ...suite, fichier: { type: 'application/pdf' } }), resultat);
  assert.deepEqual(appels, ['create']);
});

test('une session existante reçoit la limite sans changer de fil', async t => {
  let limit = null;
  const appels = simuler(t, {
    retrieve: () => ({ status: 'idle', spend_control: { limit, consumed: 0 } }),
    update: (_, params) => { limit = params.spend_control.limit; },
    stream: () => flux(),
  });
  const resultat = await repondre({ conversation: 's1', suivi: { limite: 10 }, message: 'Bonjour' });
  assert.equal(limit, 10);
  assert.equal(resultat.reponse, 'Bonjour');
  assert.deepEqual(appels, ['retrieve', 'update', 'retrieve', 'stream']);
});

test('un fil épuisé ne reçoit pas un nouveau budget', async t => {
  const appels = simuler(t, {
    retrieve: id => {
      return { status: id, spend_control: { limit: 10, consumed: id === 'idle' ? 10 : null } };
    },
  });
  for (const conversation of ['budget_reached', 'idle']) {
    const suivi = {};
    const resultat = await repondre({ conversation, suivi, message: 'Bonjour' });
    assert.equal(suivi.limite, 0);
    assert.equal(resultat.conversation, conversation);
  }
  assert.deepEqual(appels, ['retrieve', 'retrieve']);
});

test('une session en échec ne renouvelle pas le centime entamé', async t => {
  const appels = simuler(t, {
    retrieve: () => ({ status: 'failed', spend_control: { limit: 10, consumed: 9 } }),
  });
  const suivi = {};
  await repondre({ conversation: 'ancienne', suivi, message: 'Bonjour' });
  assert.equal(suivi.limite, 0);
  assert.deepEqual(appels, ['retrieve']);
});

test('un dépassement signalé pendant la réponse redirige vers la pension', async t => {
  simuler(t, {
    create: () => flux({ type: 'agent.session.turn.failed', turn: {
        session_id: 's1', error: { code: 'session_budget_exceeded' },
    } }),
  });
  const suivi = {};
  const resultat = await repondre({ suivi, message: 'Bonjour' });
  assert.equal(suivi.limite, 0);
  assert.equal(resultat.conversation, 's1');
  assert.match(resultat.reponse, /01 99 00 12 34/);
});

const panne = (status, code) => Object.assign(new Error(), { status, code, headers: new Headers({ 'Retry-After': '0' }) });

test('minuit à Paris, en hiver et en été', () => {
  assert.equal(aujourdhui(new Date('2026-12-29T22:59:59Z')), '2026-12-29');
  assert.equal(aujourdhui(new Date('2026-12-29T23:00:00Z')), '2026-12-30');
  assert.equal(aujourdhui(new Date('2026-07-12T22:00:00Z')), '2026-07-13');
});

test('respecter Retry-After en secondes et en date HTTP', async t => {
  const attentes = [];
  t.mock.method(Date, 'now', () => Date.parse('2026-07-12T22:00:00Z'));
  t.mock.method(globalThis, 'setTimeout', (fin, ms) => { attentes.push(ms); fin(); });
  const valeurs = ['3', 'Sun, 12 Jul 2026 22:00:07 GMT'];
  await avecReprises(() => {
    if (!valeurs.length) return;
    const erreur = panne(429);
    erreur.headers.set('Retry-After', valeurs.shift());
    throw erreur;
  });
  assert.deepEqual(attentes, [3000, 7000]);
});

test('après surcharge, relire la session avant de renvoyer le message', async t => {
  let essais = 0;
  const appels = simuler(t, {
    retrieve: () => ({ status: 'idle', spend_control: { limit: 10 } }),
    update() {},
    stream() {
      if (!essais++) throw panne(503, 'server_overloaded');
      return flux();
    },
  });
  const direct = [];
  const resultat = await repondre({ conversation: 's1', message: 'Bonjour', publier: e => direct.push(e.type) });
  assert.equal(resultat.reponse, 'Bonjour');
  assert.deepEqual(direct, ['attente']);
  assert.deepEqual(appels, ['retrieve', 'update', 'stream', 'retrieve', 'update', 'stream']);
});

test('deux reprises au plus, aucune pour les crédits ou une ouverture incertaine', async t => {
  const appels = simuler(t, {
    retrieve(id) { throw panne(429, id); },
    create() { throw panne(503); },
  });
  for (const conversation of ['rate_limit_exceeded', 'credit_balance_exhausted', null]) {
    const resultat = await repondre({ conversation, message: 'Bonjour' });
    assert.match(resultat.reponse, /01 99/);
  }
  assert.deepEqual(appels, ['retrieve', 'retrieve', 'retrieve', 'retrieve', 'create']);
});

test('un échec temporaire en direct ne rejoue pas un tour encore actif', async t => {
  const appels = simuler(t, {
    create: () => flux({ type: 'agent.session.turn.failed', turn: { session_id: 's1', error: { code: 'server_error' } } }),
    retrieve: () => ({ status: 'in_progress' }),
  });
  const resultat = await repondre({ message: 'Bonjour' });
  assert.match(resultat.reponse, /01 99/);
  assert.deepEqual(appels, ['create', 'retrieve']);
});

for (const status of [404, 410, 'expired']) {
  test('session disparue : un seul nouveau départ sans historique (' + status + ')', async t => {
    let ouverture;
    const appels = simuler(t, {
      retrieve() {
        if (status === 'expired') return { status, spend_control: { consumed: 3 } };
        throw Object.assign(new Error(), { status });
      },
      create(params) { ouverture = params; return flux(); },
    });
    const suivi = { depense: { jour: aujourdhui(), centimes: 3 } };
    const resultat = await repondre({ conversation: 'ancienne', suivi, message: 'Bonjour',
      historique: [{ qui: 'famille', texte: 'secret' }] });
    assert.equal(resultat.conversation, 's1');
    assert.doesNotMatch(ouverture.input, /secret/);
    assert.equal(ouverture.spend_control.limit, 6);
    assert.ok(!('expires_after' in ouverture));
    assert.deepEqual(appels, ['retrieve', 'create']);
  });
}

test('un agent introuvable ne remplace pas la conversation', async t => {
  const appels = simuler(t, { retrieve: () => ({ status: 'idle', spend_control: { consumed: 2, limit: 10 } }) });
  Object.getPrototypeOf(new OpenAI().beta.agents).retrieve.mock.mockImplementation(() => {
    throw Object.assign(new Error(), { status: 404 });
  });
  const suivi = {};
  const resultat = await repondre({ conversation: 'ancienne', suivi, message: 'Bonjour' });
  assert.equal(resultat.conversation, 'ancienne');
  assert.deepEqual(suivi.depense, { jour: aujourdhui(), centimes: 2 });
  assert.deepEqual(appels, ['retrieve']);
});
