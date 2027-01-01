// Les données du site : un simple fichier JSON, donnees/etat.json.
// Il se crée au premier lancement depuis donnees/depart.json, avec des dates calées sur aujourd'hui.
import { charger, ranger, existe, enLigne } from './stockage.js';

// Date du jour au format AAAA-MM-JJ, à l'heure de Paris : un serveur en ligne vit souvent à l'heure universelle.
const jourDeParis = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
export function aujourdhui(date = new Date()) {
  return jourDeParis.format(date);
}

export function noterLimite(copie, limite) {
  if (limite === undefined) return;
  if (limite === 0 && copie.limiteCroquette !== 0) copie.jourBlocage = aujourdhui();
  copie.limiteCroquette = limite;
}

export function ajouterJours(date, jours) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

// L'état de départ : les séjours et les notes de depart.json sont donnés en jours à partir d'aujourd'hui.
export function etatDeDepart() {
  const depart = JSON.parse(charger('depart.json', 'utf8'));
  const jour = aujourdhui();
  depart.sejours = depart.sejours.map(({ debut, nuits, ...sejour }) => {
    const du = ajouterJours(jour, debut);
    return { ...sejour, du, au: ajouterJours(du, nuits) };
  });
  depart.notes = depart.notes.map(({ jour: decalage, ...note }) => ({ ...note, date: ajouterJours(jour, decalage) }));
  return depart;
}

export function lire() {
  if (!existe('etat.json')) {
    if (enLigne) return { familles: [] };
    ecrire(etatDeDepart());
  }
  return JSON.parse(charger('etat.json', 'utf8'));
}

export function ecrire(etat) {
  ranger('etat.json', JSON.stringify(etat, null, enLigne ? 0 : 2) + '\n');
}

export function nouvelId(prefixe) {
  return `${prefixe}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
