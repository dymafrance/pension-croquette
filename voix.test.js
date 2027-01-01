import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { piloter } from './serveur/voix.js';

const pause = () => new Promise(resolve => setImmediate(resolve));
function simuler(t, confirmation = true) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 });
  const canal = new EventEmitter();
  const messages = new Map(), questions = [], commandes = [];
  let numero = 0, repondre;
  function emettre(type, donnees) {
    canal.emit('event', { type: 'session.' + type, event_id: ++numero, ...donnees });
  }
  canal.send = e => {
    commandes.push(e);
    if (confirmation && e.type === 'session.close') emettre('closed', { usage: { seconds: 18 } });
  };
  canal.close = () => canal.emit('close');
  const controle = piloter(canal, {
    noter(qui, texte, id, voix = true) {
      messages.set(id, { qui, texte: (messages.get(id)?.texte ?? '') + texte, voix });
    },
    demander(message) {
      questions.push(message);
      return new Promise(resolve => { repondre = resolve; });
    },
    raccrocher() { commandes.push({ type: 'hangup' }); },
  });
  return { ...controle, commandes, questions, messages, reponse: texte => repondre(texte),
    famille: (delta, event_id = ++numero) => emettre('input_transcript.delta', { delta, event_id }),
    voix: delta => emettre('output_transcript.delta', { delta }),
    deleguer: id => emettre('delegation.created', { delegation: { id } }),
    avancer: async ms => { t.mock.timers.tick(ms); await pause(); },
  };
}

test('Transcription sans doublon, pause, chevauchement et réponse distincte', async t => {
  const a = simuler(t);
  a.famille('Quel tarif', 'a');
  a.famille('Quel tarif', 'a');
  await a.avancer(900);
  a.voix('Oui');
  a.famille(' pour un chat');
  a.deleguer('test');
  await a.avancer(350);
  a.famille(' ?');
  await a.avancer(490);
  assert.equal(a.questions.length, 0);
  await a.avancer(10);
  assert.match(a.questions[0], /pour un chat \?/);
  a.deleguer('test');
  a.reponse('Le tarif.');
  await pause();
  a.voix('Le tarif.');
  assert.equal(a.commandes[0].delegation_id, 'test');
  assert.deepEqual([...a.messages.values()].map(m => m.texte), ['Quel tarif pour un chat ?', 'Oui', 'Le tarif.']);
  await a.fermer();
});

test('Les demandes attendent leur tour, la dernière réponse reste écrite après raccrochage', async t => {
  const a = simuler(t);
  a.famille('Une place ?');
  a.deleguer('a');
  await a.avancer(500);
  a.famille('En juin');
  a.deleguer('b');
  await a.avancer(35000);
  assert.equal(a.questions.length, 1);
  assert.equal(a.commandes.length, 1);
  a.reponse('Quelles dates ?');
  await pause();
  await a.avancer(500);
  assert.match(a.questions[1], /En juin/);
  await a.fermer();
  a.reponse('Appelez la pension.');
  await pause();
  assert.deepEqual([...a.messages.values()].at(-1), { qui: 'pension', texte: 'Appelez la pension.', voix: false });
  assert.equal(a.commandes.at(-1).type, 'session.close');
});

test('Trois minutes puis raccrochage de secours sans confirmation', async t => {
  const a = simuler(t, false);
  await a.avancer(179999);
  assert.equal(a.commandes.length, 0);
  await a.avancer(1);
  await a.avancer(3000);
  await a.termine;
  assert.deepEqual(a.commandes.map(c => c.type), ['session.close', 'hangup']);
});

test('Quatre minutes au maximum même si le travail continue', async t => {
  const a = simuler(t);
  a.famille('Une question');
  a.deleguer('a');
  await a.avancer(500);
  await a.avancer(179500);
  assert.equal(a.fermeture(), undefined);
  await a.avancer(60000);
  await a.termine;
  assert.equal(a.commandes.at(-1).type, 'session.close');
});
