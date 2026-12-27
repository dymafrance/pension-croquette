// Remet dans le présent les séjours de départ et leurs notes : les pensionnaires au jardin, la demande de Rocky,
// la semaine où les chiens sont complets. Tout le reste d'etat.json est gardé tel quel, champs inconnus compris.
import fs from 'node:fs';
import { lire, ecrire, etatDeDepart, aujourdhui, ajouterJours } from '../serveur/donnees.js';

const fichierEtat = new URL('../donnees/etat.json', import.meta.url);
const neuf = !fs.existsSync(fichierEtat);
const etat = lire();
const avant = JSON.stringify(etat);
const depart = etatDeDepart();
const jour = aujourdhui();

const animalDe = (s) => etat.animaux.find((a) => a.id === s.animal);
const actuel = (s) => etat.sejours.find((e) => e.id === s.id);
const dimanche = (date) => new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
const enClair = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(' 1 ', ' 1er ');

// Les séjours à remettre. Pas ceux qui étaient déjà passés au départ, ni la demande de Rocky si l'équipe y a répondu.
const aRemettre = depart.sejours.filter(
  (s) => s.au > jour && animalDe(s) && (s.statut !== 'en attente' || (actuel(s)?.statut ?? s.statut) === s.statut),
);
const presents = aRemettre.filter((s) => s.du <= jour);
const aVenir = aRemettre.filter((s) => s.du > jour);

// Les séjours qui prennent une place : ceux de l'élève d'abord, puis les nôtres à mesure qu'on les pose.
const prendUnePlace = (s) => s && ['confirmé', 'en attente'].includes(s.statut);
let poses = etat.sejours.filter((s) => prendUnePlace(s) && !aRemettre.some((r) => r.id === s.id));

function libre(sejour, nuit) {
  const { espece } = animalDe(sejour);
  const cetteNuit = poses.filter((s) => s.du <= nuit && nuit < s.au);
  return !cetteNuit.some((s) => s.animal === sejour.animal) && cetteNuit.filter((s) => animalDe(s)?.espece === espece).length < etat.pension.capacite[espece];
}

function poser({ id, du, au, statut, ...reste }) {
  const sejour = actuel({ id });
  if (sejour) Object.assign(sejour, { du, au, statut });
  else etat.sejours.push({ id, ...reste, statut, du, au });
  poses.push({ ...reste, du, au, statut });
}

// Pas de place à ces dates : le séjour reste où il était.
const laisser = (s) => prendUnePlace(actuel(s)) && poses.push(actuel(s));

// Un pensionnaire est là aujourd'hui ; son séjour s'arrête où commence un séjour ajouté par l'élève.
for (const s of presents) {
  if (!libre(s, jour)) {
    laisser(s);
    continue;
  }
  let [du, au] = [jour, ajouterJours(jour, 1)];
  while (du > s.du && libre(s, ajouterJours(du, -1))) du = ajouterJours(du, -1);
  while (au < s.au && libre(s, au)) au = ajouterJours(au, 1);
  poser({ ...s, du, au });
}

// Des séjours à venir gardent leurs écarts entre eux et avancent ensemble, jusqu'aux premiers jours où tous ont une place.
function poserEnsemble(groupe, { sansDimanche = false } = {}) {
  const dejaPoses = poses;
  for (let decalage = 0; decalage <= 365; decalage++) {
    poses = [...dejaPoses];
    const dates = groupe.map((s) => ({ ...s, du: ajouterJours(s.du, decalage), au: ajouterJours(s.au, decalage) }));
    const tient = dates.every((s) => {
      if (sansDimanche && (dimanche(s.du) || dimanche(s.au))) return false;
      for (let nuit = s.du; nuit < s.au; nuit = ajouterJours(nuit, 1)) if (!libre(s, nuit)) return false;
      return poses.push(s);
    });
    poses = dejaPoses;
    if (tient) return dates.forEach(poser);
  }
  groupe.forEach(laisser);
}

const confirmes = aVenir.filter((s) => s.statut === 'confirmé');
const chiens = confirmes.filter((s) => animalDe(s).espece === 'chien');
const demandes = aVenir.filter((s) => s.statut === 'en attente');
poserEnsemble(chiens);
poserEnsemble(confirmes.filter((s) => !chiens.includes(s)));
for (const s of demandes) poserEnsemble([s], { sansDimanche: true }); // la pension est fermée le dimanche

// Les notes de départ suivent. Celles de l'équipe restent à leur date.
for (const note of depart.notes) {
  const existante = etat.notes.find((n) => n.id === note.id);
  if (existante) existante.date = note.date;
  else if (animalDe(note)) etat.notes.push(note);
}

let bilan = "les séjours de départ étaient déjà dans le présent, rien n'a changé.";
if (JSON.stringify(etat) !== avant) {
  bilan = "les séjours de départ sont revenus dans le présent (rechargez la page du site). Le reste n'a pas bougé";
  if (!neuf) {
    const copie = `etat-avant-${new Date().toISOString().slice(0, 19).replace(/\D/g, '-')}.json`;
    fs.copyFileSync(fichierEtat, new URL(copie, fichierEtat));
    bilan += `, et l'état d'avant est gardé dans donnees/${copie}`;
  }
  bilan += '.';
  ecrire(etat);
}

const auJardin = new Set(etat.sejours.filter((s) => s.statut === 'confirmé' && s.du <= jour && jour < s.au).map((s) => s.animal)).size;
const semaine = chiens.map(actuel);
const debut = semaine.map((s) => s.du).sort().at(-1);
const fin = semaine.map((s) => s.au).sort()[0];
const rocky = demandes.map(actuel)[0];
console.log(
  `${auJardin} pensionnaires au jardin avec leurs notes, chiens complets du ${enClair(debut)} au ${enClair(fin)}, ` +
    (rocky ? `demande de Rocky du ${enClair(rocky.du)} au ${enClair(rocky.au)}` : "demande de Rocky laissée telle quelle car l'équipe y a déjà répondu") +
    ` : ${bilan}`,
);
