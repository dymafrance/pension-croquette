// Page d'accueil : les pensionnaires qui ont une photo.
import { api, echapper } from './commun.js';

const pensionnaires = await api('/api/pensionnaires');
document.querySelector('#pensionnaires').innerHTML = pensionnaires
  .map(
    (a) => `
    <article class="carte pensionnaire">
      <img class="portrait" src="${echapper(a.photo)}" alt="${echapper(a.nom)}">
      <h3>${echapper(a.nom)}</h3>
      <div class="puces"><span class="puce">${a.espece === 'chat' ? '🐱' : '🐶'} ${echapper(a.race)}</span><span class="puce">${echapper(a.age)} ans</span></div>
      <p class="discret">${echapper(a.presentation)}</p>
    </article>`,
  )
  .join('');
