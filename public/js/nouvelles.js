import { api, echapper } from './commun.js';

const bouton = document.querySelector('#preparer');
const suivi = document.querySelector('#suivi-soir');
const zone = document.querySelector('#brouillons');
let envois = 0;
const cleFiche = (b, date) => JSON.stringify([date, b.version, b.envoi, b.alerte, b.question]);

function demanderNote(section, b, date) {
  const form = document.createElement('form');
  form.className = 'formulaire';
  form.innerHTML = b.aReprendre ? `<p>${echapper(b.alerte)}</p>` : `
    <label>${echapper(b.question)}<textarea name="texte" rows="3" required placeholder="La note du jour…"></textarea></label>
    <label>Par <select name="auteur"><option>Léa</option><option>Malik</option></select></label>`;
  form.insertAdjacentHTML('beforeend', `<div class="envoi">
    <button class="bouton menthe petit" type="submit">${b.aReprendre ? 'Réessayer la rédaction' : 'Enregistrer la note et rédiger le mot'}</button>
    <span class="petit" role="status"></span></div>`);
  section.append(form);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const retour = form.querySelector('[role=status]');
    const texte = form.elements.texte?.value.trim();
    if (!b.aReprendre && !texte) {
      retour.textContent = 'Écrivez une note.';
      return;
    }
    lecture?.abort();
    form.inert = bouton.disabled = true;
    envois++;
    retour.textContent = 'Croquette prépare le mot de ' + b.nom + '…';
    try {
      const resultat = await api('/api/equipe/nouvelles/repondre', {
        method: 'POST', body: { date, animal: b.animal, version: b.version, texte, auteur: form.elements.auteur?.value },
      });
      afficher(resultat);
      document.dispatchEvent(new Event('note-enregistree'));
    } catch (e) {
      retour.textContent = e.statut ? e.message : 'Connexion interrompue. Vérifiez les notes du jour avant de réessayer.';
    } finally {
      form.inert = false;
      bouton.disabled = --envois > 0;
    }
  });
}

function fiche(b, date) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>${echapper(b.nom)} <span class="petit discret">· ${echapper(b.famille || '')}</span></h3>`;
  if (b.notes?.length) {
    section.insertAdjacentHTML('beforeend', `<details class="petit"><summary>Relire les notes du jour</summary>
      ${b.notes.map(note => `<p>${echapper(note)}</p>`).join('')}</details>`);
  }
  if (b.question || b.aReprendre) {
    demanderNote(section, b, date);
    return section;
  }
  if (b.alerte) {
    section.insertAdjacentHTML('beforeend', `<div class="message-retour visible non">${echapper(b.alerte)}</div>`);
    return section;
  }
  section.insertAdjacentHTML('beforeend', `
    <div class="mot">
      ${b.photo ? `<img src="${echapper(b.photo)}" alt="Photo du jour jointe au mot de ${echapper(b.nom)}">` : ''}
      <label>Mot pour la famille de ${echapper(b.nom)}<textarea rows="4"></textarea></label>
    </div>
    <div class="envoi"><button type="button" class="bouton menthe petit"></button>
      <span class="petit" role="status"></span>
    </div>`);
  const champ = section.querySelector('textarea');
  const envoyer = section.querySelector('button');
  const retour = section.querySelector('[role=status]');
  champ.value = b.texte;
  function actualiser() {
    envoyer.textContent = b.envoi ? 'Remplacer le mot envoyé' : 'Envoyer à la famille';
    const identique = b.envoi && champ.value.trim() === b.texte;
    envoyer.disabled = !champ.value.trim() || Boolean(identique);
    retour.textContent = identique ? 'Envoyé · visible dans Mon espace' : 'À relire';
  }
  actualiser();
  champ.addEventListener('input', actualiser);
  envoyer.addEventListener('click', async () => {
    lecture?.abort();
    envoyer.disabled = champ.disabled = bouton.disabled = true;
    envois++;
    retour.textContent = 'Envoi en cours…';
    try {
      const { animal, version, envoi } = b;
      const nouvelle = await api('/api/nouvelles', {
        method: 'POST', body: { animal, version, date, envoi, texte: champ.value.trim(), photo: b.photo },
      });
      b.envoi = nouvelle.id;
      b.texte = nouvelle.texte;
      section.dataset.cle = cleFiche(b, date);
      actualiser();
    } catch (e) {
      envoyer.disabled = e.statut === 409;
      retour.textContent = e.statut ? e.message : 'Envoi non confirmé. Vérifiez votre connexion.';
    } finally {
      champ.disabled = false;
      bouton.disabled = --envois > 0;
    }
  });
  return section;
}

function afficher({ brouillons, date, erreur, aRefaire }) {
  const anciennes = [...zone.children];
  const fiches = brouillons.sort((a, b) => Number(!!b.alerte) - Number(!!a.alerte)).map(b => {
    // Garder les corrections locales si les notes et le dernier envoi sont inchangés.
    const cle = cleFiche(b, date);
    const section = anciennes.find(s => s.dataset.cle === cle) || fiche(b, date);
    section.dataset.cle = cle;
    return section;
  });
  for (const section of anciennes) {
    if (!fiches.includes(section)) section.remove();
  }
  fiches.forEach((section, index) => {
    if (zone.children[index] !== section) zone.insertBefore(section, zone.children[index] ?? null);
  });
  suivi.textContent = erreur ? erreur + ' Rien n’a été envoyé. Relancez la préparation.'
    : aRefaire ? 'Des notes ou des présences ont changé. Actualisez les brouillons concernés.'
    : fiches.length ? 'Vérifiez les mots et les photos. Chaque envoi est individuel.' : '';
  bouton.textContent = fiches.length ? 'Actualiser les brouillons' : 'Écrire les nouvelles du soir';
}

let lecture;
async function consulter() {
  if (document.hidden || bouton.disabled || lecture) return;
  const demande = lecture = new AbortController();
  try {
    const resultat = await api('/api/equipe/nouvelles', { signal: demande.signal });
    if (!demande.signal.aborted && !bouton.disabled) afficher(resultat);
  } catch {
    if (!demande.signal.aborted) suivi.textContent = 'Actualisation interrompue. Nouvelle tentative dans quelques secondes.';
  } finally {
    lecture = null;
  }
}
consulter();
setInterval(consulter, 10000);
document.addEventListener('visibilitychange', consulter);

bouton.addEventListener('click', async () => {
  lecture?.abort();
  bouton.disabled = true;
  zone.inert = true;
  suivi.textContent = 'Croquette lit les notes du jour et prépare les brouillons…';
  try {
    const { brouillons, date } = await api('/api/equipe/nouvelles/preparer', { method: 'POST' });
    afficher({ brouillons, date });
    if (!brouillons.length) suivi.textContent = 'Aucun pensionnaire présent aujourd’hui.';
  } catch (e) {
    suivi.textContent = e.statut ? e.message : 'Connexion interrompue. Réessayez dans un instant.';
  } finally {
    zone.inert = false;
    bouton.disabled = false;
  }
});
