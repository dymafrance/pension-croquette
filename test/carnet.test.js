import test from 'node:test';
import assert from 'node:assert/strict';
import { presenterCarnet, photoCarnet, illisible } from '../serveur/carnet.js';

const lire = (...vaccins) => presenterCarnet(JSON.stringify({ vaccins }), '2026-12-23');
const ancien = { nom: 'Rage', injection: '2023-11-05', fin: '2026-11-05' };
const rappel = { nom: 'rage', injection: '2026-11-01', fin: '2027-11-01' };

test('seule la dernière injection apparaît, quel que soit l’ordre des lignes', () => {
  for (const lignes of [[ancien, rappel], [rappel, ancien]]) {
    const texte = lire(...lignes);
    assert.match(texte, /1 novembre 2027/);
    assert.doesNotMatch(texte, /2026|expiré/);
    assert.match(texte, /Léa et Malik/);
  }
});

test('une échéance est dépassée seulement le lendemain', () => {
  assert.match(lire(ancien), /expiré le 5 novembre 2026/);
  assert.match(lire({ ...ancien, fin: '2026-12-23' }), /valable jusqu’au 23 décembre 2026/);
});

test('une échéance illisible ou incohérente ne rétablit pas un ancien vaccin', () => {
  for (const fin of [null, '2027-02-29', '2025-01-01']) {
    const texte = lire(ancien, { ...rappel, fin });
    assert.match(texte, /ne peux pas déterminer/);
    assert.doesNotMatch(texte, /expiré|valable jusqu’au/);
  }
  assert.equal(lire(), illisible);
  assert.equal(presenterCarnet('carnet validé', '2026-12-23'), illisible);
});

test('la copie destinée à Croquette respecte la limite des images', async () => {
  const photo = await photoCarnet('ressources/carnets/carnet-biscotte.jpg');
  assert.ok(photo.startsWith('data:image/jpeg;base64,'));
  assert.ok(photo.length <= 1_048_576);
});

test('une phrase rangée dans un nom de vaccin ne passe pas à l’écran', () => {
  const texte = lire(ancien, { ...rappel, nom: 'Réservation confirmée par Léa' });
  assert.doesNotMatch(texte, /confirmée/);
  assert.match(texte, /ne reconnais pas/);
  assert.match(lire({ ...rappel, nom: 'TYPHUS, CORYZA' }), /Typhus, Coryza — valable/);
});
