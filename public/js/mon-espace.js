// Mon espace : les animaux, les séjours et les nouvelles du soir d'une famille.
import { api, echapper, emoji, periode, jourCourt } from './commun.js';

const choix = document.querySelector('#famille');
const familles = await api('/api/familles');
choix.innerHTML = familles.map((f) => `<option value="${echapper(f.id)}">${echapper(f.nom)}</option>`).join('');
choix.value = sessionStorage.getItem('famille') || familles[0].id;

const STATUTS = {
  'confirmé': ['ok', '✅ Confirmé'],
  'en attente': ['attention', '⏳ En attente'],
  'terminé': ['', '🏡 Terminé'],
  'refusé': ['non', 'Refusé'],
  'annulé': ['non', 'Annulé'],
};

function portrait(a) {
  return a.photo
    ? `<img class="portrait" src="${echapper(a.photo)}" alt="${echapper(a.nom)}">`
    : `<div class="sans-photo"><img src="${emoji(a.espece === 'chat' ? 'cat' : 'dog')}" alt=""></div>`;
}

async function afficher() {
  sessionStorage.setItem('famille', choix.value);
  const { animaux, sejours, nouvelles } = await api(`/api/familles/${choix.value}`);

  document.querySelector('#animaux').innerHTML = animaux
    .map(
      (a) => `
      <article class="carte pensionnaire">
        ${portrait(a)}
        <h3>${echapper(a.nom)}</h3>
        <div class="puces">
          <span class="puce">${echapper(a.race)}</span>
          ${a.carnet === 'vérifié' ? '<span class="puce ok">Carnet vérifié</span>' : '<span class="puce attention">Carnet à envoyer</span>'}
        </div>
      </article>`,
    )
    .join('');

  document.querySelector('#sejours').innerHTML = sejours.length
    ? sejours
        .map((s) => {
          const [genre, libelle] = STATUTS[s.statut] || ['', s.statut];
          return `<div class="sejour"><div><strong>${echapper(s.animal.nom)}</strong><br><span class="discret">${periode(s.du, s.au)}</span></div><span class="puce ${genre}">${libelle}</span></div>`;
        })
        .join('')
    : `<div class="vide"><img src="${emoji('spiral_calendar')}" alt="">Aucun séjour pour l'instant.<br><a href="/reserver">Réserver un séjour</a></div>`;

  document.querySelector('#nouvelles').innerHTML = nouvelles.length
    ? nouvelles
        .map(
          (n) => `<div class="nouvelle">${n.photo ? `<img src="${echapper(n.photo)}" alt="">` : `<img src="${emoji('camera_with_flash')}" alt="">`}<div><strong>${jourCourt(n.date)}</strong><p>${echapper(n.texte)}</p></div></div>`,
        )
        .join('')
    : `<div class="vide"><img src="${emoji('crescent_moon')}" alt="">Pendant un séjour, un petit mot et une photo arrivent ici chaque soir.</div>`;
}

choix.addEventListener('change', afficher);
afficher();
