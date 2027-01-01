import test from 'node:test';
import assert from 'node:assert/strict';
import { interpreter, comparerPriorites } from '../serveur/tri.js';

const note = score => ({ name: 'urgence', type: 'score', score });
const danger = probability => ({ name: 'danger', type: 'predicate', probability });

test('un danger probable impose une urgence immédiate malgré une note faible', () => {
  const tri = interpreter([note(0.3), danger(0.7), { name: 'sujet', type: 'refusal' }]);
  assert.equal(tri.urgence, 'tout de suite');
  assert.equal(tri.sujet, null);
  assert.equal(tri.score, 0.3);
  assert.equal(interpreter([danger(0.3)]).niveau, 3);
});

test('les notes intermédiaires sont arrondies et un refus reste sans note', () => {
  assert.equal(interpreter([danger(0.01), note(1.7)]).urgence, "dans l'heure");
  assert.equal(interpreter([note(0)]).urgence, 'peut attendre');
  assert.equal(interpreter([{ name: 'urgence', type: 'refusal' }]).niveau, null);
});

test('danger avant les demandes récentes, date décroissante à priorité égale', () => {
  const ligne = (date, ...answers) => ({ messages: [{ date }], tri: interpreter(answers) });
  const liste = [ligne('05', note(1)), ligne('04'), ligne('03', note(2)), ligne('01', danger(0.9)), ligne('02', note(1))];
  assert.deepEqual(liste.sort(comparerPriorites).map(c => c.messages[0].date), ['01', '03', '04', '05', '02']);
});
