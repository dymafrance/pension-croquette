import { aujourdhui, ajouterJours, nouvelId } from './donnees.js';

const occupe = s => ['confirmé', 'en attente'].includes(s.statut);
const dimanche = date => new Date(date + 'T00:00:00Z').getUTCDay() === 0;
const jour = 86400000;

function dateValide(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && ajouterJours(date, 0) === date;
}

export function erreurDates(du, au) {
  if (!dateValide(du) || !dateValide(au) || du >= au) return 'Indiquez deux dates valides, avec une arrivée avant le départ.';
  if (du < aujourdhui()) return 'Choisissez une arrivée à partir d’aujourd’hui.';
  if (dimanche(du) || dimanche(au)) return 'Pas d’arrivée ni de départ le dimanche. Choisissez un jour du lundi au samedi.';
}

export function occupation(etat, espece, nuit) {
  return etat.sejours.filter(s => occupe(s) && s.du <= nuit && nuit < s.au &&
    etat.animaux.find(a => a.id === s.animal)?.espece === espece);
}

// Les départs libèrent leur place dès le matin. Regrouper les mouvements
// par date permet de sauter une période complète en une seule fois.
function periodesCompletes(etat, espece) {
  const animaux = new Set(etat.animaux.filter(a => a.espece === espece).map(a => a.id));
  const mouvements = new Map();
  for (const s of etat.sejours) {
    if (!occupe(s) || !animaux.has(s.animal)) continue;
    mouvements.set(s.du, (mouvements.get(s.du) ?? 0) + 1);
    mouvements.set(s.au, (mouvements.get(s.au) ?? 0) - 1);
  }
  const periodes = [];
  let nombre = 0, debut;
  for (const date of [...mouvements.keys()].sort()) {
    nombre += mouvements.get(date);
    if (nombre >= etat.pension.capacite[espece]) debut ??= date;
    else if (debut) {
      periodes.push({ du: debut, au: date });
      debut = undefined;
    }
  }
  return periodes;
}

function alternative(periodes, du, au, sens) {
  const duree = (Date.parse(au) - Date.parse(du)) / jour;
  const aujourdHui = aujourdhui();
  let debut = ajouterJours(du, sens);
  while (debut >= aujourdHui) {
    const fin = ajouterJours(debut, duree);
    if (fin < debut) break; // Hors du calendrier à quatre chiffres.
    const obstacle = periodes.find(p => p.du < fin && debut < p.au);
    if (obstacle) debut = sens > 0 ? obstacle.au : ajouterJours(obstacle.du, -duree);
    else if (dimanche(debut) || dimanche(fin)) debut = ajouterJours(debut, sens);
    else return { du: debut, au: fin };
  }
  return null;
}

export function placesLibres(etat, espece, du, au) {
  if (!['chien', 'chat'].includes(espece)) return { erreur: 'La pension accueille seulement les chiens et les chats.' };
  const erreur = erreurDates(du, au);
  if (erreur) return { erreur };
  const periodes = periodesCompletes(etat, espece);
  const nuitsCompletes = [];
  for (const p of periodes) {
    for (let d = p.du > du ? p.du : du; d < au && d < p.au; d = ajouterJours(d, 1)) nuitsCompletes.push(d);
  }
  const resultat = { espece, du, au, libre: !nuitsCompletes.length, nuitsCompletes };
  if (!resultat.libre) {
    resultat.alternatives = [-1, 1].map(sens => alternative(periodes, du, au, sens)).filter(Boolean);
  }
  return resultat;
}

export function demanderSejour(etat, animal, du, au, message = '') {
  const erreur = erreurDates(du, au);
  if (erreur) return { erreur };
  const ancien = etat.sejours.find(s => s.animal === animal.id && occupe(s) && s.du < au && du < s.au);
  if (ancien) return { erreur: 'Un séjour existe déjà pour cet animal.', existant: {
    du: ancien.du, au: ancien.au, statut: ancien.statut,
  } };
  const places = placesLibres(etat, animal.espece, du, au);
  if (places.erreur) return places;
  if (!places.libre) return { erreur: 'Complet', ...places };
  const sejour = { id: nouvelId('s'), animal: animal.id, du, au, statut: 'en attente', message, cree: new Date().toISOString() };
  etat.sejours.push(sejour);
  return { sejour };
}
