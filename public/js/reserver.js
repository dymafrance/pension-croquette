// Page Réserver : vérifier les places, puis envoyer une demande de séjour.
import { session, api, echapper, jourCourt } from './commun.js';

const formulaire = document.querySelector('#reservation');
const choixFamille = document.querySelector('#famille');
const choixAnimal = document.querySelector('#animal');
const retour = document.querySelector('#retour');
const famille = session.famille ? await api('/api/familles/' + encodeURIComponent(session.famille)) : null;
if (famille) choixFamille.textContent = session.nom;

function afficher(texte, genre) {
  retour.textContent = texte;
  retour.className = `message-retour visible ${genre}`;
}

function majChamps() {
  document.querySelector('#champ-contact').classList.toggle('masque', !!famille);
  document.querySelector('#champ-email').classList.toggle('masque', !!famille);
  document.querySelector('#champ-telephone').classList.toggle('masque', !!famille);
  choixAnimal.innerHTML =
    '<option value="">Un nouveau pensionnaire</option>' +
    (famille?.animaux || []).map((a) => `<option value="${echapper(a.id)}">${echapper(a.nom)}</option>`).join('');
  majAnimal();
}

function majAnimal() {
  document.querySelectorAll('.nouvel-animal').forEach((el) => el.classList.toggle('masque', !!choixAnimal.value));
}

function espece() {
  return famille?.animaux.find((a) => a.id === choixAnimal.value)?.espece || formulaire.espece.value;
}

function messageComplet(nuits) {
  const jours = nuits.slice(0, 3).map(jourCourt).join(', ');
  return `C'est complet pour les ${espece()}s certaines nuits (${jours}${nuits.length > 3 ? '…' : ''}). Essayez d'autres dates !`;
}

choixAnimal.addEventListener('change', majAnimal);

document.querySelector('#verifier').addEventListener('click', async () => {
  const { du, au } = formulaire;
  if (!du.value || !au.value) return afficher("Choisissez vos dates d'arrivée et de départ.", 'info');
  try {
    const places = await api(`/api/places-libres?espece=${espece()}&du=${du.value}&au=${au.value}`);
    if (places.libre) afficher('Bonne nouvelle : il reste de la place ! 🎉', 'ok');
    else afficher(messageComplet(places.nuitsCompletes), 'non');
  } catch (e) {
    afficher(e.message, 'non');
  }
});

formulaire.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = formulaire;
  const corps = {
    famille: session.famille,
    nouvelleFamille: famille ? null : { contact: f.contact.value.trim(), email: f.email.value.trim(), telephone: f.telephone.value.trim() },
    animal: f.animal.value || null,
    nouvelAnimal: f.animal.value ? null : { nom: f.nom.value.trim(), espece: f.espece.value, race: f.race.value.trim() },
    du: f.du.value,
    au: f.au.value,
    message: f.message.value.trim(),
  };
  try {
    const sejour = await api('/api/reservations', { method: 'POST', body: corps });
    afficher(`Demande envoyée pour ${sejour.animal.nom} ! L'équipe vous répond dans la journée. 🐾`, 'ok');
    f.reset();
    majChamps();
  } catch (err) {
    afficher(err.donnees?.nuitsCompletes ? messageComplet(err.donnees.nuitsCompletes) : err.message, 'non');
  }
});

majChamps();
