// Les données du site : un simple fichier JSON, donnees/etat.json.
// Il se crée au premier lancement depuis donnees/depart.json, avec des dates calées sur aujourd'hui.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dossier = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'donnees');
const fichierEtat = path.join(dossier, 'etat.json');
const fichierDepart = path.join(dossier, 'depart.json');

// Date du jour au format AAAA-MM-JJ, à l'heure locale.
export function aujourdhui() {
  const d = new Date();
  const deux = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

export function ajouterJours(date, jours) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

// L'état de départ : les séjours et les notes de depart.json sont donnés en jours à partir d'aujourd'hui.
export function etatDeDepart() {
  const depart = JSON.parse(fs.readFileSync(fichierDepart, 'utf8'));
  const jour = aujourdhui();
  depart.sejours = depart.sejours.map(({ debut, nuits, ...sejour }) => {
    const du = ajouterJours(jour, debut);
    return { ...sejour, du, au: ajouterJours(du, nuits) };
  });
  depart.notes = depart.notes.map(({ jour: decalage, ...note }) => ({ ...note, date: ajouterJours(jour, decalage) }));
  return depart;
}

export function lire() {
  if (!fs.existsSync(fichierEtat)) ecrire(etatDeDepart());
  return JSON.parse(fs.readFileSync(fichierEtat, 'utf8'));
}

export function ecrire(etat) {
  fs.writeFileSync(fichierEtat, JSON.stringify(etat, null, 2) + '\n');
}

export function nouvelId(prefixe) {
  return `${prefixe}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
