import test from 'node:test';
import assert from 'node:assert/strict';
import { extraire } from '../serveur/archives.js';

const vide = { famille: null, animal: null, date_arrivee: null, date_depart: null };
function retour(objet, status = 'completed') {
  const content = [{ type: 'output_text', text: JSON.stringify(objet) }];
  return { response: { status_code: 200, body: { status, output: [{ content }] } } };
}

test('une fiche vide compte comme reçue, seuls les quatre champs sont transmis', () => {
  assert.deepEqual(extraire(retour({ ...vide, autre: 'à ignorer' })), vide);
});

test('aucune fiche en cas de refus, erreur ou réponse incomplète', () => {
  const refus = retour(vide);
  refus.response.body.output[0].content.push({ type: 'refusal' });
  for (const ligne of [refus, { error: {} }, retour(vide, 'incomplete'), retour({})]) {
    assert.equal(extraire(ligne), null);
  }
});
