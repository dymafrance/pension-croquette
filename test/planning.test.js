import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placesLibres, demanderSejour } from '../serveur/planning.js';
import { etatDeDepart } from '../serveur/donnees.js';

const du = '2099-01-05', au = '2099-01-08'; // lundi au jeudi

test('les nuits complètes et les deux créneaux les plus proches respectent la fermeture du dimanche', () => {
  const etat = etatDeDepart();
  etat.pension.capacite.chien = 1;
  etat.sejours = [
    { animal: 'rocky', du, au: '2099-01-06', statut: 'confirmé' },
    { animal: 'rocky', du: '2099-01-06', au: '2099-01-09', statut: 'en attente' },
    { animal: 'rocky', du: '2099-01-09', au: '2099-01-13', statut: 'annulé' },
  ];
  const places = placesLibres(etat, 'chien', du, au);
  assert.deepEqual(places.nuitsCompletes, [du, '2099-01-06', '2099-01-07']);
  assert.deepEqual(places.alternatives, [
    { du: '2099-01-02', au: du }, { du: '2099-01-09', au: '2099-01-12' },
  ]);
  assert.equal(placesLibres(etat, 'chat', du, au).libre, true);
  assert.equal(demanderSejour(etat, etat.animaux[0], du, au).erreur, 'Complet');
  assert.equal(etat.sejours.length, 3);
  assert.equal(demanderSejour(etat, etat.animaux.find(a => a.id === 'rocky'), du, au).existant.statut, 'confirmé');
  etat.sejours = [{ animal: 'rocky', du: '2099-01-06', au: '2099-01-10', statut: 'confirmé' }];
  assert.deepEqual(placesLibres(etat, 'chien', du, '2099-01-07').alternatives, [
    { du: '2099-01-03', au: du }, { du: '2099-01-10', au: '2099-01-12' },
  ]);
});

test('refus des dates impossibles, passées, inversées, du dimanche et des autres espèces', () => {
  const etat = etatDeDepart();
  for (const [a, b] of [['2099-02-29', '2099-03-04'], ['2000-01-01', au], [au, du], [du, du],
    ['2099-01-04', au], [du, '2099-01-11'], [null, au]]) {
    assert.ok(placesLibres(etat, 'chien', a, b).erreur);
    assert.ok(demanderSejour(etat, etat.animaux[0], a, b).erreur);
  }
  assert.ok(placesLibres(etat, 'lapin', du, au).erreur);
});

test('seule la famille choisie peut demander un séjour, toujours en attente et sans doublon', async t => {
  const dossier = fs.mkdtempSync('donnees/test-planning-');
  t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  fs.cpSync('serveur', dossier + '/serveur', { recursive: true });
  fs.mkdirSync(dossier + '/donnees');
  fs.copyFileSync('donnees/depart.json', dossier + '/donnees/depart.json');
  const { outilsPlanning } = await import('../' + dossier + '/serveur/outils.js');
  const { lire } = await import('../' + dossier + '/serveur/donnees.js');
  const avant = lire().sejours.length;
  assert.deepEqual(Object.keys(outilsPlanning(null).toolHandlers), ['places_libres']);
  const outils = outilsPlanning('martin').toolHandlers;
  const args = { animal: 'Biscotte', du, au, statut: 'confirmé' };
  assert.ok(outils.demander_sejour({ ...args, animal: 'Pistache', famille: 'benali' }).erreur);
  assert.ok(outilsPlanning('martin', { lectureSeule: true }).toolHandlers.demander_sejour(args).erreur);
  assert.ok(outils.places_libres({ espece: 'chien', du, au }).libre);
  assert.equal(lire().sejours.length, avant);
  assert.match(outils.demander_sejour(args).carnet, /vérifié/);
  assert.deepEqual(outils.demander_sejour({ ...args, du: '2099-01-07' }).existant, { du, au, statut: 'en attente' });
  assert.equal(lire().sejours.length, avant + 1);
  assert.equal(lire().sejours.at(-1).statut, 'en attente');
  assert.match(outilsPlanning('lefevre').toolHandlers.demander_sejour({ ...args, animal: 'Rocky' }).carnet, /envoyer/);
});
