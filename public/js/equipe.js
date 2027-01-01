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
  const choix = document.querySelector('#choix-present');
  const selection = choix.value;
  choix.innerHTML = liste.map((s) => `<option value="${echapper(s.animal.id)}">${echapper(s.animal.nom)}</option>`).join('');
  if (liste.some(s => s.animal.id === selection)) choix.value = selection;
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
      try {
        await api(`/api/sejours/${b.dataset.id}`, { method: 'PATCH', body: { statut: b.dataset.statut } });
      } catch (e) {
        await demandes();
        zone.insertAdjacentHTML('beforeend', `<div class="message-retour visible non">${echapper(e.message)}</div>`);
        return;
      }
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

function alerteFiltre(m) {
  if (m.qui !== 'famille') return '';
  const libelle = {
    menace: 'Message arrêté', detresse: 'Détresse · Message arrêté',
    panne: 'Filtre en panne, message non vérifié',
  }[m.filtre];
  return libelle ? `<span class="tri"><span class="priorite niveau-3">${libelle}</span></span>` : '';
}

function etiquettes(tri) {
  const danger = tri?.danger >= 0.3;
  return `<span class="tri">
    <span class="priorite niveau-${tri?.niveau ?? 'inconnu'}">${danger ? 'Danger · ' : ''}${echapper(tri?.urgence ?? 'Urgence à vérifier')}</span>
    <span>${echapper(tri?.sujet ?? 'Sujet à vérifier')}</span>
    ${tri && tri.danger == null ? '<span>Danger à vérifier</span>' : ''}
    ${tri?.manuel ? '<span>Tri manuel</span>' : ''}
  </span>`;
}

// Le serveur classe les conversations selon le dernier message de la famille.
let affichage, versionConversations = 0;
async function conversations() {
  const version = ++versionConversations;
  const [liste, traces] = await Promise.all([api('/api/conversations'), api('/api/effacements')]);
  if (version !== versionConversations) return;
  const contenu = JSON.stringify([liste, traces]);
  if (contenu === affichage) return;
  document.querySelector('#effacements').innerHTML = traces.reverse().map(t =>
    `<p>Effacé le ${echapper(t.jour.split('-').reverse().join('/'))} · ${echapper(t.famille || 'Visiteur')}<br>
      ${t.sessions.map(s => '<code>' + echapper(s) + '</code>').join('<br>')}</p>`
  ).join('') || 'Aucun numéro conservé.';
  const ouverts = new Set([...document.querySelectorAll('#conversations details[open]')].map(d => d.dataset.id));
  const derniere = (c) => c.messages.at(-1).date;
  document.querySelector('#conversations').innerHTML = liste.length
    ? liste
        .map((c) => {
          const quand = new Date(derniere(c)).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
          const messages = c.messages.map((m) => `<div class="bulle-msg ${m.qui === 'famille' ? 'famille' : 'pension'}">${alerteFiltre(m)}${m.tri && c.messages.length > 1 ? etiquettes(m.tri) : ''}${m.voix ? '<small class="origine-voix">Voix</small>' : ''}${echapper(m.texte)}</div>`).join('');
          const detresse = c.messages.findLast(m => m.qui === 'famille' && m.filtre === 'detresse');
          const dernier = detresse ?? c.messages.findLast(m => m.qui === 'famille') ?? c.messages[0];
          return `
        <details class="conversation ${detresse || c.tri?.niveau === 3 ? 'immediate' : ''}" data-id="${echapper(c.id)}" ${ouverts.has(c.id) ? 'open' : ''}>
          <summary>
            ${alerteFiltre(dernier) || etiquettes(c.tri)}
            <strong>${!dernier.filtre && c.resume && c.tri?.niveau !== 3 ? echapper(c.resume).replace('\n', '<br>') : echapper(dernier.texte)}</strong>
            <span class="discret petit">${echapper(c.famille || (c.importe ? 'Import' : 'Visiteur'))} · ${quand} · ${c.messages.length} message${c.messages.length > 1 ? 's' : ''}</span>
            <span class="numero-openai discret">${c.session
              ? `OpenAI <code>${echapper(c.session)}</code><button type="button" class="bouton doux petit" aria-live="polite">Copier</button>`
              : c.importe ? 'Message importé' : 'Numéro OpenAI indisponible'}</span>
          </summary>
          <div class="conversation-messages">${messages}</div>
          <div class="actions">
            <button type="button" class="bouton doux petit effacer-fil">Effacer du site</button>
            <small>${c.effacementAuto ? 'Effacement après 30 jours sans message' : 'Hors effacement automatique'}</small>
          </div>
        </details>`;
        })
        .join('')
    : vide('speech_balloon', "Les conversations de la bulle « Une question ? » apparaîtront ici.");

  affichage = contenu;
  document.querySelectorAll('#conversations .effacer-fil').forEach(bouton => {
    bouton.addEventListener('click', async () => {
      const id = bouton.closest('details').dataset.id;
      const c = liste.find(c => c.id === id);
      if (!confirm(`Effacer définitivement cette conversation (${c.famille || 'sans compte'}, ${c.messages.length} messages) de notre site, avec son résumé, son tri et ses pièces liées ? Les séjours restent. Rien ne sera effacé chez OpenAI.`)) return;
      bouton.disabled = true;
      bouton.textContent = 'Effacement en cours…';
      try {
        await api('/api/conversations/' + encodeURIComponent(id), { method: 'DELETE' });
        await Promise.all([conversations(), accords()]);
      } catch (e) {
        bouton.disabled = false;
        bouton.textContent = 'Effacer du site';
        alert(e.message);
      }
    });
  });
  document.querySelectorAll('#conversations .numero-openai button').forEach((bouton) => {
    let retour;
    bouton.addEventListener('click', async (e) => {
      e.preventDefault();
      const numero = bouton.previousElementSibling;
      try {
        await navigator.clipboard.writeText(numero.textContent);
        bouton.textContent = 'Copié !';
      } catch {
        window.getSelection().selectAllChildren(numero);
        bouton.textContent = 'Ctrl+C pour copier';
      }
      clearTimeout(retour);
      retour = setTimeout(() => { bouton.textContent = 'Copier'; }, 2500);
    });
  });
}

const DECISIONS = { 'accepté': ['ok', 'Accepté'], 'refusé': ['non', 'Refusé'] };

// Les demandes d'accord : deux boutons tant que l'équipe n'a pas répondu, sa décision ensuite.
let accordsAffiches, versionAccords = 0, decisionEnCours = false;
async function accords() {
  if (decisionEnCours) return;
  const version = ++versionAccords;
  const liste = await api('/api/accords');
  const contenu = JSON.stringify(liste);
  if (version !== versionAccords || decisionEnCours || contenu === accordsAffiches) return;
  accordsAffiches = contenu;
  const zone = document.querySelector('#accords');
  zone.innerHTML = liste.length
    ? liste
        .map((a) => {
          const [genre, libelle] = DECISIONS[a.statut] || [];
          const annulation = a.geste === 'annuler';
          const separation = a.demande.indexOf(' — ');
          const titre = separation < 0 ? a.demande : a.demande.slice(0, separation);
          const extrait = separation < 0 ? '' :
            `<blockquote><span class="petit discret">Demande rapportée par Croquette</span><br>« ${echapper(a.demande.slice(separation + 3))} »</blockquote>`;
          const fiche = a.fiche
            ? `Fiche de la famille · ${echapper(a.fiche.contact || a.fiche.nom)} · <strong>${echapper(a.fiche.telephone || 'Aucun téléphone sur la fiche')}</strong>`
            : 'Fiche de la famille introuvable';
          const appel = annulation ? `<label class="appel"><input type="checkbox" autocomplete="off"> J’ai appelé la famille</label>` : '';
          const suite = genre
            ? `<span class="puce ${genre}">${libelle}</span>`
            : `<div>${appel}<div class="actions"><button class="bouton menthe petit" data-id="${echapper(a.id)}" data-statut="accepté" ${annulation ? 'disabled' : ''}>Accepter</button><button class="bouton doux petit" data-id="${echapper(a.id)}" data-statut="refusé">Refuser</button></div></div>`;
          const effet = annulation ? 'Accepter annulera le séjour.' : 'Le montant sera fixé à l’accueil.';
          return `<div class="ligne-demande"><div>${echapper(titre)}${extrait}${genre ? '' : `<div>${fiche}</div><strong class="petit">${effet}</strong>`}</div>${suite}</div>`;
        })
        .join('')
    : vide('handshake', 'Aucune demande d\'accord.');
  zone.querySelectorAll('.appel input').forEach(caseAppel => {
    const accepter = caseAppel.closest('.ligne-demande').querySelector('[data-statut="accepté"]');
    caseAppel.addEventListener('change', () => { accepter.disabled = decisionEnCours || !caseAppel.checked; });
  });
  zone.querySelectorAll('button[data-id]').forEach((b) =>
    b.addEventListener('click', async () => {
      const body = { statut: b.dataset.statut };
      const caseAppel = b.closest('.ligne-demande').querySelector('.appel input');
      if (caseAppel && body.statut === 'accepté') body.appelConfirme = caseAppel.checked;
      decisionEnCours = true;
      const actifs = zone.querySelectorAll('button:enabled, input:enabled');
      actifs.forEach(element => { element.disabled = true; });
      let erreur = null;
      await api(`/api/accords/${encodeURIComponent(b.dataset.id)}`, { method: 'PATCH', body }).catch((e) => { erreur = e.message; });
      decisionEnCours = false;
      accordsAffiches = null;
      actifs.forEach(element => { element.disabled = false; });
      await accords();
      planning();
      demandes();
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

document.addEventListener('note-enregistree', presents);
planning();
presents();
demandes();
async function actualiserConversations() {
  try {
    if (!document.hidden) await Promise.all([conversations(), accords()]);
  } catch {
    console.warn('Actualisation des conversations indisponible.');
  } finally {
    setTimeout(actualiserConversations, 5000);
  }
}
actualiserConversations();

function ficheMemoire(famille) {
  const fiche = document.createElement('details');
  fiche.className = 'conversation';
  const titre = document.createElement('summary');
  const animaux = famille.animaux.map(a => a.nom).join(', ');
  titre.textContent = [famille.nom, animaux].filter(Boolean).join(' · ');
  const contenu = document.createElement('div');
  contenu.setAttribute('role', 'status');
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'bouton doux petit';
  bouton.textContent = 'Actualiser';
  const acces = document.createElement('button');
  acces.type = 'button';
  acces.className = 'bouton petit';
  acces.textContent = famille.accesCree ? 'Réinitialiser le mot de passe' : 'Créer un accès';
  const remise = document.createElement('p');
  remise.setAttribute('role', 'status');
  acces.onclick = async () => {
    if (!confirm('Créer un nouveau mot de passe pour ' + famille.nom + ' ? Les anciens accès seront coupés.')) return;
    acces.disabled = true;
    try {
      const { identifiant, motDePasse } = await api('/api/equipe/acces/' + encodeURIComponent(famille.id), { method: 'POST', body: {} });
      remise.textContent = 'Identifiant : ' + identifiant + ' · Mot de passe : ' + motDePasse + ' — Notez-le maintenant. Il disparaîtra à la fermeture de cette fiche.';
      acces.textContent = 'Réinitialiser le mot de passe';
    } catch {
      remise.textContent = 'Impossible de créer l’accès. Réessayez.';
    } finally {
      acces.disabled = false;
    }
  };
  fiche.append(titre, acces, remise, contenu, bouton);

  async function charger() {
    if (bouton.disabled) return;
    bouton.disabled = true;
    contenu.textContent = 'Lecture des notes…';
    try {
      const { notes } = await api('/api/equipe/memoires/' + encodeURIComponent(famille.id));
      contenu.replaceChildren();
      if (!notes.length) contenu.textContent = 'Croquette n’a encore rien retenu pour cette famille.';
      for (const texte of notes) {
        const note = document.createElement('p');
        note.textContent = texte;
        contenu.append(note);
      }
    } catch {
      contenu.textContent = 'Lecture impossible pour le moment. Réessayez en cliquant sur Actualiser.';
    } finally {
      bouton.disabled = false;
    }
  }
  fiche.addEventListener('toggle', () => { if (fiche.open) charger(); else remise.replaceChildren(); });
  bouton.addEventListener('click', charger);
  return fiche;
}

async function chargerFamilles() {
  const zone = document.querySelector('#memoires-familles');
  try {
    const familles = await api('/api/familles');
    zone.replaceChildren(...familles.map(ficheMemoire));
    if (!familles.length) zone.textContent = 'Aucune famille enregistrée.';
  } catch {
    zone.textContent = 'Impossible de charger les familles. Rechargez la page pour réessayer.';
  }
}
chargerFamilles();

const recherche = document.querySelector('#archives-recherche');
const verifier = document.querySelector('#archives-verifier');
const info = document.querySelector('#archives-info');
const bilan = document.querySelector('#archives-bilan');
const normaliser = texte => texte.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const dateArchive = date => date ? date.split('-').reverse().join('/') : '';
let lignes = [];

function filtrerArchives() {
  const mots = normaliser(recherche.value.trim()).split(/\s+/);
  const visibles = lignes.filter(ligne => mots.every(mot => ligne.texte.includes(mot)));
  document.querySelector('#archives-resultats').textContent = visibles.length
    ? `${visibles.length} sur ${lignes.length} fiches affichées`
    : lignes.length ? 'Aucune fiche ne correspond à cette recherche.' : 'Aucune fiche disponible.';
  document.querySelector('#archives-lignes').replaceChildren(...visibles.map(ligne => ligne.tr));
}

async function chargerArchives(manuel) {
  verifier.disabled = true;
  info.textContent = manuel ? 'Vérification en cours…' : '';
  try {
    const { fiches, attente, echecs } = await (manuel
      ? api('/api/archives/verifier', { method: 'POST' })
      : api('/api/archives'));
    lignes = fiches.map(({ numero, famille, animal, date_arrivee, date_depart }) => {
      const valeurs = [numero, famille, animal, dateArchive(date_arrivee), dateArchive(date_depart)];
      const tr = document.createElement('tr');
      for (const valeur of valeurs) tr.insertCell().textContent = valeur ?? '';
      return { tr, texte: normaliser([...valeurs, date_arrivee, date_depart].join(' ')) };
    });
    bilan.textContent = `${fiches.length} fiches reçues · ${attente} en attente`
      + (echecs ? ` · ${echecs} sans fiche exploitable` : '');
    info.textContent = (manuel ? 'Vérification terminée. ' : '') + 'Les dates mentionnées peuvent aussi concerner des séjours annulés.';
    filtrerArchives();
  } catch {
    if (!manuel) bilan.textContent = 'Fiches indisponibles.';
    info.textContent = 'Impossible de charger les résultats. Réessayez dans un instant.';
  } finally {
    verifier.disabled = false;
  }
}

recherche.addEventListener('input', filtrerArchives);
verifier.addEventListener('click', () => chargerArchives(true));
chargerArchives(false);
