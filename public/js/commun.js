// Ce qui est commun à toutes les pages : l'en-tête, le pied de page et la bulle « Une question ? ».

import { installerMicro } from './voix.js';

const PAGES_FAMILLES = [
  ['/', 'Accueil'],
  ['/tarifs', 'Tarifs'],
  ['/reserver', 'Réserver'],
  ['/mon-espace', 'Mon espace'],
];

export const emoji = (nom) => `/images/emoji/${nom}.png`;

export async function api(chemin, options = {}) {
  const reponse = await fetch(chemin, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if ([401, 403].includes(reponse.status) && chemin !== '/api/connexion' && chemin !== '/api/mot-de-passe') {
    effacer();
    location.reload();
  }
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw Object.assign(new Error(donnees.erreur || 'Erreur'), { donnees, statut: reponse.status });
  return donnees;
}

// « jeu. 10 déc. »
export function jourCourt(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function periode(du, au) {
  const nuits = Math.round((new Date(au) - new Date(du)) / 86400000);
  return `du ${jourCourt(du)} au ${jourCourt(au)} · ${nuits} nuit${nuits > 1 ? 's' : ''}`;
}

export function echapper(texte) {
  return String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function entete() {
  const espaceEquipe = document.body.classList.contains('equipe');
  const liens = espaceEquipe
    ? [['/equipe', 'Espace équipe'], ['/', 'Voir le site']]
    : PAGES_FAMILLES;
  const ici = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  const menu = liens
    .map(([href, texte]) => `<a href="${href}" class="${href === ici ? 'actif' : ''}">${texte}</a>`)
    .join('');
  document.querySelector('#entete').innerHTML = `
    <div class="conteneur barre">
      <a class="logo" href="${espaceEquipe ? '/equipe' : '/'}">
        <img src="${emoji('paw_prints')}" alt="">
        <div><span>Pension Croquette</span><small>${espaceEquipe ? "L'espace de l'équipe" : 'Chiens et chats en vacances'}</small></div>
      </a>
      <nav class="menu">${menu}</nav>
    </div>`;
}

function piedDePage() {
  document.querySelector('#pied').innerHTML = `
    <div class="conteneur colonnes">
      <div><strong>Pension Croquette</strong><br>Chiens et chats, à la campagne, à vingt minutes de la ville.<br>01 99 00 12 34</div>
      <div><strong>Horaires</strong><br>Arrivées et départs du lundi au samedi<br>9 h - 12 h et 16 h - 19 h</div>
      <div><strong>Coulisses</strong><br><a href="/equipe">Espace équipe</a><br><span class="petit">Pension fictive, créée pour une formation Dyma.</span></div>
    </div>`;
}

// La bulle envoie chaque message à /api/support (serveur/support.js) et affiche la réponse.
function bulle() {
  if (document.body.dataset.bulle === 'non') return;
  const famille = session.famille;
  let conversation = null, versionHistorique;

  const bouton = document.createElement('button');
  bouton.className = 'bulle-bouton';
  bouton.innerHTML = `<img src="${emoji('dog_face')}" alt="">Une question ?`;

  const fenetre = document.createElement('section');
  fenetre.className = 'bulle-fenetre fermee';
  fenetre.inert = true;
  fenetre.setAttribute('aria-label', 'Une question ?');
  fenetre.innerHTML = `
    <div class="bulle-tete">
      <img src="${emoji('dog_face')}" alt="">
      <div><strong>Une question ?</strong><span>La pension vous répond</span></div>
      <button type="button" aria-label="Fermer">✕</button>
    </div>
    <div class="bulle-messages" role="log" aria-live="polite"></div>
    <div class="bulle-voix">
      <button type="button" class="bulle-appel" disabled>Parler à Croquette</button>
      <small>Voix générée par IA · Coupure après 3 à 4 min</small>
      <span class="bulle-statut" role="status"></span>
      <audio controls hidden></audio>
    </div>
    <form class="bulle-saisie">
      <label class="bulle-joindre" title="Envoyer une photo ou un PDF (le carnet de vaccination, par exemple)">
        <input type="file" name="fichier" accept="image/jpeg,image/png,image/webp,application/pdf" hidden>📎
      </label>
      <input name="message" placeholder="Écrivez votre message…" autocomplete="off">
      <button type="submit" aria-label="Envoyer">➤</button>
    </form>
    <small class="bulle-info">Réservé aux adultes. Cette IA transmet vos messages à OpenAI.<br>Évitez les informations de santé d’une personne et les numéros de carte bancaire.<br>Notre site efface les nouvelles conversations après un mois sans message. OpenAI garde sa copie.</small>`;
  document.body.append(bouton, fenetre);

  const messages = fenetre.querySelector('.bulle-messages');
  const ajouter = (texte, qui) => {
    const div = document.createElement('div');
    div.className = `bulle-msg ${qui}`;
    div.textContent = texte;
    messages.append(div);
    messages.scrollTop = messages.scrollHeight;
    return div;
  };
  const accueil = 'Bonjour ! 🐾 Une question sur un séjour, les tarifs ou les vaccins ? Parlez-moi ou écrivez-moi ici.';
  let file = Promise.resolve();
  let chargement = false;
  const annonces = new Set();
  let envois = 0;
  let consultation = false;
  const disponible = () => !document.hidden && !chargement && !envois && !fenetre.classList.contains('fermee');
  const paroles = new Map();
  function transcrire(message) {
    let ligne = paroles.get(message.idParole);
    if (!ligne) {
      ligne = ajouter('', message.qui);
      paroles.set(message.idParole, ligne);
      if (message.voix) ligne.classList.add('vocal');
    }
    if (ligne.textContent === message.texte) return;
    const enBas = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 40;
    ligne.textContent = message.texte;
    if (enBas) messages.scrollTop = messages.scrollHeight;
  }
  function actualiserParoles(historique) {
    conversation ??= historique.conversation;
    for (const m of historique.messages) if (m.idParole) transcrire(m);
  }
  const micro = installerMicro(fenetre, famille, api, actualiserParoles);
  if (!famille) {
    fenetre.querySelector('.bulle-voix').classList.add('masque');
    fenetre.querySelector('.bulle-joindre').classList.add('masque');
  }
  const minuteur = setInterval(async () => {
    if (!disponible() || consultation) return;
    consultation = true;
    try {
      const historique = await api('/api/support/ouverture', { method: 'POST', body: { famille } });
      if (!disponible()) return;
      if ((conversation && historique.conversation !== conversation) ||
          (versionHistorique && versionHistorique !== historique.version)) return retrouver();
      actualiserParoles(historique);
      for (const m of historique.messages) {
        if (!m.decision || annonces.has(m.decision)) continue;
        ajouter(m.texte, 'pension');
        annonces.add(m.decision);
      }
    } catch {
      // Nouvelle tentative au prochain passage, sans interrompre la saisie.
    } finally {
      consultation = false;
    }
  }, 5000);
  async function retrouver() {
    if (chargement) return;
    chargement = true;
    micro.disponible(false);
    const envoi = fenetre.querySelector('button[type=submit]');
    const fichier = fenetre.querySelector('input[type=file]');
    envoi.disabled = fichier.disabled = true;
    await file;
    const attente = ajouter('Chargement de la conversation…', 'pension attente');
    try {
      const historique = await api('/api/support/ouverture', { method: 'POST', body: { famille } });
      fenetre.querySelector('.bulle-tete span').textContent = historique.nomFamille || 'Visiteur · Questions générales';
      conversation = historique.conversation;
      versionHistorique = historique.version;
      messages.replaceChildren();
      annonces.clear();
      paroles.clear();
      ajouter(accueil, 'pension');
      for (const message of historique.messages) {
        if (message.idParole) { transcrire(message); continue; }
        if (message.decision) annonces.add(message.decision);
        const ligne = ajouter(message.texte, message.qui);
        if (message.photo) {
          const image = new Image();
          image.alt = message.texte;
          image.onload = () => { messages.scrollTop = messages.scrollHeight; };
          image.src = message.photo;
          ligne.classList.add('fichier');
          ligne.replaceChildren(image);
        }
      }
      micro.disponible(true);
    } catch {
      attente.textContent = 'Historique indisponible. Fermez puis rouvrez la bulle pour réessayer.';
    } finally {
      chargement = envoi.disabled = fichier.disabled = false;
    }
  }
  const basculer = () => {
    fenetre.classList.toggle('fermee');
    fenetre.inert = fenetre.classList.contains('fermee');
    if (fenetre.inert) return micro.arreter();
    if (window.matchMedia('(pointer: fine)').matches) fenetre.querySelector('[name=message]').focus();
    retrouver();
  };
  bouton.addEventListener('click', basculer);
  fenetre.querySelector('.bulle-tete button').addEventListener('click', basculer);
  window.addEventListener('quitter', () => {
    clearInterval(minuteur);
    micro.retirer();
    fenetre.remove();
    bouton.remove();
  });

  // Une ligne par événement, même quand le réseau découpe un mot ou un accent.
  async function enDirect(message, afficher) {
    const flux = await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
      body: JSON.stringify({ famille, conversation, message }),
    });
    if (!flux.ok) throw Object.assign(new Error('Envoi impossible'), { statut: flux.status, donnees: await flux.json() });
    if (flux.headers.get('content-type')?.includes('application/json')) return flux.json();
    const lecteur = flux.body.pipeThrough(new TextDecoderStream()).getReader();
    let suite = '';
    while (true) {
      const { value, done } = await lecteur.read();
      if (done) throw new Error('Réponse interrompue');
      const lignes = (suite + value).split('\n');
      suite = lignes.pop();
      for (const ligne of lignes) {
        const evenement = JSON.parse(ligne);
        if (evenement.type === 'fin') return evenement;
        afficher(evenement);
      }
    }
  }

  function envoyer(chemin, corps) {
    envois++;
    file = file.then(() => transmettre(chemin, corps)).finally(() => { envois--; });
  }

  async function transmettre(chemin, corps) {
    const direct = chemin === '/api/support';
    const photo = corps.type?.startsWith('image/');
    const bulle = ajouter(direct ? 'Croquette réfléchit…' : photo ? 'Croquette lit la photo…' : 'Envoi en cours…', 'pension attente');
    let texte = '', animation, position = 0, fini = false;
    let terminer;
    const affichageFini = new Promise(resolve => { terminer = resolve; });
    const reduire = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function ecrire(contenu, attente = false) {
      const enBas = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 40;
      bulle.classList.toggle('attente', attente);
      bulle.textContent = contenu;
      if (enBas) messages.scrollTop = messages.scrollHeight;
    }
    // Garder un rythme lisible même si le serveur livre toute la réponse d'un coup.
    // Une correction du texte final conserve la position atteinte.
    function avancer() {
      const lettres = Array.from(texte);
      if (!fini && position === lettres.length && bulle.textContent === texte) {
        animation = null;
        return;
      }
      const pas = reduire ? 16 : lettres.length > 450 ? 3 : lettres.length > 180 ? 2 : 1;
      position = document.hidden ? lettres.length : Math.min(position + pas, lettres.length);
      ecrire(lettres.slice(0, position).join(''));
      if (position === lettres.length && fini) {
        terminer();
      } else {
        animation = setTimeout(avancer, reduire ? 350 : 28);
      }
    }
    function afficher(evenement) {
      if (evenement.type === 'attente') {
        clearTimeout(animation);
        animation = null;
        texte = '';
        position = 0;
        ecrire('Un instant, Croquette réessaie…', true);
        return;
      }
      if (evenement.type === 'recherche') {
        if (!texte) ecrire('Croquette cherche…', true);
        return;
      }
      texte = evenement.type === 'ajout' ? texte + evenement.texte : evenement.texte;
      if (!animation && texte) avancer();
    }
    try {
      const reponse = direct
        ? await enDirect(corps.message, afficher)
        : await api(chemin, { method: 'POST', body: { famille, conversation, ...corps } });
      conversation = reponse.conversation;
      texte = reponse.reponse;
      if (!direct && !photo) return ecrire(texte);
      fini = true;
      if (!animation) avancer();
      await affichageFini;
    } catch (err) {
      clearTimeout(animation);
      if ([413, 429].includes(err.statut) && err.donnees?.erreur) return ecrire(err.donnees.erreur);
      ecrire("Le message n'est pas passé. Réessayez ou appelez-nous au 01 99 00 12 34.");
    }
  }

  fenetre.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const champ = e.target.message;
    const message = champ.value.trim();
    if (chargement) return;
    if ([...champ.value].length > 4000) return ajouter('Votre message est trop long : 4000 signes au plus. Raccourcissez-le, ou appelez-nous au 01 99 00 12 34.', 'pension');
    if (!message) return;
    champ.value = '';
    ajouter(message, 'famille');
    envoyer('/api/support', { message });
  });

  // Une photo ou un PDF : affiché dans la conversation, puis envoyé au serveur (voir joindre() dans serveur/support.js).
  fenetre.querySelector('input[type=file]').addEventListener('change', async (e) => {
    let fichier = e.target.files[0];
    e.target.value = '';
    if (!fichier) return;
    if (fichier.size > 10 * 1024 * 1024) return ajouter('Ce fichier est trop lourd (10 Mo au plus).', 'pension');
    if (fichier.type.startsWith('image/')) {
      try {
        const image = await createImageBitmap(fichier);
        const toile = document.createElement('canvas');
        for (const taille of [2400, 1920, 1600, 1280, 960, 720]) {
          const ratio = Math.min(1, taille / Math.max(image.width, image.height));
          toile.width = Math.max(1, Math.round(image.width * ratio));
          toile.height = Math.max(1, Math.round(image.height * ratio));
          const ctx = toile.getContext('2d', { alpha: false });
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, toile.width, toile.height);
          ctx.drawImage(image, 0, 0, toile.width, toile.height);
          const copie = await new Promise(resolve => toile.toBlob(resolve, 'image/jpeg', 0.88));
          if (copie.size <= 786375) {
            fichier = new File([copie], fichier.name, { type: 'image/jpeg' });
            break;
          }
        }
        image.close();
      } catch {
        return ajouter('Photo illisible. Essayez une autre image.', 'pension');
      }
    }
    const lecteur = new FileReader();
    lecteur.onload = () => {
      const bulle = ajouter('', 'famille fichier');
      if (fichier.type.startsWith('image/')) bulle.innerHTML = `<img src="${lecteur.result}" alt="">`;
      else bulle.textContent = `📄 ${fichier.name}`;
      messages.scrollTop = messages.scrollHeight;
      envoyer('/api/support/fichier', { nom: fichier.name, type: fichier.type, contenu: lecteur.result.split(',')[1] });
    };
    lecteur.readAsDataURL(fichier);
  });
}

function effacer() {
  window.dispatchEvent(new Event('quitter'));
  document.body.replaceChildren();
}

const canal = new BroadcastChannel('pension-acces');
canal.onmessage = () => {
  effacer();
  location.reload();
};
window.addEventListener('pagehide', effacer);
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

export const session = await api('/api/session');
entete();
piedDePage();
bulle();

async function deconnecter() {
  const boutons = document.querySelectorAll('.deconnexion');
  boutons.forEach(b => b.disabled = true);
  try {
    await api('/api/deconnexion', { method: 'POST', body: {} });
    effacer();
    canal.postMessage('fin');
    location.replace('/');
  } catch {
    boutons.forEach(b => b.disabled = false);
    alert('Déconnexion impossible. Vérifiez la connexion et réessayez avant de partir.');
  }
}

function sortie(libelle) {
  const bouton = document.createElement('button');
  bouton.className = 'bouton doux petit deconnexion';
  bouton.textContent = libelle;
  bouton.onclick = deconnecter;
  return bouton;
}

const connecte = session.equipe || session.famille;
if (connecte) document.querySelector('.menu').append(sortie('Se déconnecter'));
document.querySelector('.bulle-messages')?.after(sortie(connecte ? 'Se déconnecter de ce poste' : 'Quitter la conversation'));

const connexion = document.querySelector('#connexion');
if (connexion) {
  const equipe = !connexion.elements.identifiant;
  if (equipe ? !session.equipe : !session.famille) connexion.classList.remove('masque');
  else if (equipe) location.replace('/equipe');
  connexion.onsubmit = async e => {
    e.preventDefault();
    const bouton = connexion.querySelector('button');
    bouton.disabled = true;
    try {
      const body = { equipe, ...Object.fromEntries(new FormData(connexion)) };
      await api('/api/connexion', { method: 'POST', body });
      effacer();
      canal.postMessage('connexion');
      location.replace(equipe ? '/equipe' : '/mon-espace');
    } catch (err) {
      connexion.querySelector('[role=alert]').textContent = err.message;
      bouton.disabled = false;
    }
  };
}
