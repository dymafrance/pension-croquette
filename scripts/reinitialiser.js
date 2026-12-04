// Remet le site dans son état de départ (réservations, notes, conversations, fichiers reçus), dates calées sur aujourd'hui.
import fs from 'node:fs';
import { ecrire, etatDeDepart } from '../serveur/donnees.js';

ecrire(etatDeDepart());
fs.rmSync(new URL('../donnees/fichiers', import.meta.url), { recursive: true, force: true });
console.log("La Pension Croquette est revenue à son état de départ.");
