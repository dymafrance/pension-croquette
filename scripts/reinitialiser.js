// Remet le site dans son état de départ (réservations, notes, conversations), dates calées sur aujourd'hui.
import { ecrire, etatDeDepart } from '../serveur/donnees.js';

ecrire(etatDeDepart());
console.log("La Pension Croquette est revenue à son état de départ.");
