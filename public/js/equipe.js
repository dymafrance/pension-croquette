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
  document.querySelector('#choix-present').innerHTML = liste.map((s) => `<option value="${echapper(s.animal.id)}">${echapper(s.animal.nom)}</option>`).join('');
  document.querySelector('#presents').innerHTML = liste
    .map((s) => {
      const a = s.animal;
      const vignette = a.photo
        ? `<img class="vignette" src="${echapper(a.photo)}" alt="">`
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
          <div class="actions">${s.animal.carnet === 'vérifié' ? '' : `<button class="bouton doux petit" data-animal="${echapper(s.animal.id)}">Carnet vérifié</button>`}<button class="bouton menthe petit" data-id="${s.id}" data-statut="confirmé">Confirmer</button><button class="bouton doux petit" data-id="${s.id}" data-statut="refusé">Refuser</button></div>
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
  zone.querySelectorAll('button[data-animal]').forEach((b) =>
    b.addEventListener('click', async () => {
      b.disabled = true;
      let erreur = null;
      await api(`/api/animaux/${encodeURIComponent(b.dataset.animal)}`, { method: 'PATCH', body: { carnet: 'vérifié' } }).catch((e) => { erreur = e.message; });
      await demandes();
      if (erreur) zone.insertAdjacentHTML('beforeend', `<div class="message-retour visible non">${echapper(erreur)}</div>`);
    }),
  );
}

// Les conversations de la bulle, la plus récente en haut. Un clic déplie les messages.
async function conversations() {
  const liste = await api('/api/conversations');
  const derniere = (c) => c.messages.at(-1).date;
  document.querySelector('#conversations').innerHTML = liste.length
    ? liste
        .sort((a, b) => derniere(b).localeCompare(derniere(a)))
        .map((c) => {
          const quand = new Date(derniere(c)).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
          const messages = c.messages.map((m) => `<div class="bulle-msg ${m.qui === 'famille' ? 'famille' : 'pension'}">${echapper(m.texte)}</div>`).join('');
          return `
        <details class="conversation">
          <summary><strong>${echapper(c.resume || c.messages[0].texte)}</strong><span class="discret petit">${quand} · ${c.messages.length} message${c.messages.length > 1 ? 's' : ''}</span></summary>
          <div class="conversation-messages">${messages}</div>
        </details>`;
        })
        .join('')
    : vide('speech_balloon', "Les conversations de la bulle « Une question ? » apparaîtront ici.");
}

const DECISIONS = { 'accepté': ['ok', 'Accepté'], 'refusé': ['non', 'Refusé'] };

// Les demandes d'accord : deux boutons tant que l'équipe n'a pas répondu, sa décision ensuite.
async function accords() {
  const liste = await api('/api/accords');
  const zone = document.querySelector('#accords');
  zone.innerHTML = liste.length
    ? liste
        .map((a) => {
          const [genre, libelle] = DECISIONS[a.statut] || [];
          const suite = genre
            ? `<span class="puce ${genre}">${libelle}</span>`
            : `<div class="actions"><button class="bouton menthe petit" data-id="${echapper(a.id)}" data-statut="accepté">Accepter</button><button class="bouton doux petit" data-id="${echapper(a.id)}" data-statut="refusé">Refuser</button></div>`;
          return `<div class="ligne-demande"><div>${echapper(a.demande)}</div>${suite}</div>`;
        })
        .join('')
    : vide('handshake', 'Aucune demande d\'accord.');
  zone.querySelectorAll('button[data-id]').forEach((b) =>
    b.addEventListener('click', async () => {
      zone.querySelectorAll('button').forEach((bouton) => { bouton.disabled = true; });
      let erreur = null;
      await api(`/api/accords/${encodeURIComponent(b.dataset.id)}`, { method: 'PATCH', body: { statut: b.dataset.statut } }).catch((e) => { erreur = e.message; });
      await accords();
      if (erreur) zone.insertAdjacentHTML('beforeend', `<div class="message-retour visible non">${echapper(erreur)}</div>`);
      conversations();
    }),
  );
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
conversations();
accords();
