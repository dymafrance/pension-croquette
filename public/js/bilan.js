import { api } from './commun.js';

const bouton = document.querySelector('#preparer-bilan');
const suivi = document.querySelector('#suivi-bilan');
const lien = document.querySelector('#pdf-bilan');
let attente, lecture = false;

async function actualiser(lancer = false) {
  if (lecture || document.hidden) return;
  lecture = true;
  clearTimeout(attente);
  if (lancer) {
    bouton.disabled = true;
    suivi.textContent = 'Croquette répartit les fiches entre ses aides…';
  }
  let revoir = true;
  try {
    const { enCours, erreur, disponible } = await api('/api/equipe/bilan', { method: lancer ? 'POST' : 'GET' });
    revoir = bouton.disabled = enCours;
    lien.hidden = !disponible;
    if (disponible) lien.textContent = 'Télécharger le dernier bilan (PDF) · ' + disponible.split('-').reverse().join('/');
    suivi.textContent = enCours ? 'Croquette et ses aides préparent le bilan. Comptez 2 à 3 minutes. Vous pouvez quitter cette page.'
      : erreur ? 'Croquette n’a pas pu terminer le bilan. Vous pouvez réessayer.'
      : disponible ? 'Le bilan est prêt. Vous pouvez en préparer un nouveau après avoir ajouté des notes.'
      : 'Comptez 2 à 3 minutes.';
  } catch (e) {
    revoir = bouton.disabled = e.statut !== 422;
    suivi.textContent = revoir ? 'Suivi interrompu. Nouvelle vérification dans quelques secondes…' : e.message;
  } finally {
    lecture = false;
    if (revoir && !document.hidden) attente = setTimeout(actualiser, 5000);
  }
}

bouton.addEventListener('click', () => actualiser(true));
document.addEventListener('visibilitychange', () => document.hidden ? clearTimeout(attente) : actualiser());
actualiser();
