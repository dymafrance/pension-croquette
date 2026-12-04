// Espace équipe : planning, pensionnaires présents, demandes de séjour, notes du jour,
// conversations de la bulle et demandes d'accord (vides tant que l'agent n'est pas branché).
import { api, echapper, emoji, periode } from './commun.js';

const vide = (nomEmoji, texte) => `<div class="vide"><img src="${emoji(nomEmoji)}" alt="">${texte}</div>`;

async function planning() {
  const { capacite, jours } = await api('/api/planning?jours=14');
  const cellule = (n, max) => `<td class="${n >= max ? 'plein' : n >= max - 1 ? 'presque' : ''}">${n}/${max}</td>`;
  const entetes = jours.map((j) => {
    const d = new Date(`${j.date}T12:00:00`);
    return `<th>${d.toLocaleDateString('fr-FR', { weekday: 'short' })}<br>${d.getDate()}</th>`;
  });
  document.querySelector('#planning').innerHTML = `
    <tr><th></th>${entetes.join('')}</tr>
    <tr><td class="libelle">🐶 Chiens</td>${jours.map((j) => cellule(j.chien.nombre, capacite.chien)).join('')}</tr>
    <tr><td class="libelle">🐱 Chats</td>${jours.map((j) => cellule(j.chat.nombre, capacite.chat)).join('')}</tr>`;
}

async function presents() {
  const liste = await api('/api/presents');
  document.querySelector('#resume').textContent = `${liste.length} pensionnaires au jardin aujourd'hui.`;
  document.querySelector('#choix-present').innerHTML = liste.map((s) => `<option value="${s.animal.id}">${echapper(s.animal.nom)}</option>`).join('');
  document.querySelector('#presents').innerHTML = liste
    .map((s) => {
      const a = s.animal;
      const vignette = a.photo
        ? `<img class="vignette" src="${a.photo}" alt="">`
        : `<div class="vignette"><img src="${emoji(a.espece === 'chat' ? 'cat' : 'dog')}" alt=""></div>`;
      const notes = s.notes.map((n) => `<div class="note"><em>${echapper(n.auteur)} :</em> ${echapper(n.texte)}</div>`).join('');
      return `<div class="present">${vignette}<div><strong>${echapper(a.nom)}</strong> <span class="petit discret">· ${echapper(a.race)}</span>${notes || '<div class="note discret">Pas encore de note aujourd\'hui.</div>'}</div></div>`;
    })
    .join('');
}

async function demandes() {
  const liste = await api('/api/sejours?statut=en%20attente');
  const zone = document.querySelector('#demandes');
  zone.innerHTML = liste.length
    ? liste
        .map(
          (s) => `
        <div class="ligne-demande">
          <div><strong>${echapper(s.animal.nom)}</strong> ${s.animal.carnet === 'vérifié' ? '' : '<span class="puce attention">Carnet à envoyer</span>'}<br><span class="discret petit">${periode(s.du, s.au)}</span></div>
          <div class="actions"><button class="bouton menthe petit" data-id="${s.id}" data-statut="confirmé">Confirmer</button><button class="bouton doux petit" data-id="${s.id}" data-statut="refusé">Refuser</button></div>
        </div>`,
        )
        .join('')
    : vide('envelope', 'Aucune demande en attente.');
  zone.querySelectorAll('button[data-id]').forEach((b) =>
    b.addEventListener('click', async () => {
      await api(`/api/sejours/${b.dataset.id}`, { method: 'PATCH', body: { statut: b.dataset.statut } });
      demandes();
      planning();
    }),
  );
}

async function echanges() {
  const [conversations, accords] = await Promise.all([api('/api/conversations'), api('/api/accords')]);
  document.querySelector('#conversations').innerHTML = conversations.length
    ? conversations.map((c) => `<div class="ligne-demande">${echapper(c.resume || c.id)}</div>`).join('')
    : vide('speech_balloon', "Les conversations de la bulle « Une question ? » apparaîtront ici.");
  document.querySelector('#accords').innerHTML = accords.length
    ? accords.map((a) => `<div class="ligne-demande">${echapper(a.demande)}</div>`).join('')
    : vide('handshake', 'Aucune demande d\'accord.');
}

document.querySelector('#note').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  await api('/api/notes', { method: 'POST', body: { animal: f.animal.value, auteur: f.auteur.value, texte: f.texte.value } });
  f.texte.value = '';
  presents();
});

planning();
presents();
demandes();
echanges();
