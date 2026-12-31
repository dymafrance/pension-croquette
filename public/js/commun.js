// Ce qui est commun à toutes les pages : l'en-tête, le pied de page et la bulle « Une question ? ».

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
  let conversation = null;

  const bouton = document.createElement('button');
  bouton.className = 'bulle-bouton';
  bouton.innerHTML = `<img src="${emoji('dog_face')}" alt="">Une question ?`;

  const fenetre = document.createElement('section');
  fenetre.className = 'bulle-fenetre fermee';
  fenetre.setAttribute('aria-label', 'Une question ?');
  fenetre.innerHTML = `
    <div class="bulle-tete">
      <img src="${emoji('dog_face')}" alt="">
      <div><strong>Une question ?</strong><span>La pension vous répond</span></div>
      <button type="button" aria-label="Fermer">✕</button>
    </div>
    <div class="bulle-messages"></div>
    <form class="bulle-saisie">
      <label class="bulle-joindre" title="Envoyer une photo ou un PDF (le carnet de vaccination, par exemple)">
        <input type="file" name="fichier" accept="image/jpeg,image/png,image/webp,application/pdf" hidden>📎
      </label>
      <input name="message" placeholder="Écrivez votre message…" autocomplete="off">
      <button type="submit" aria-label="Envoyer">➤</button>
    </form>`;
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
  ajouter('Bonjour ! 🐾 Une question sur un séjour, les tarifs ou les vaccins ? Écrivez-nous ici.', 'pension');

  // À la première ouverture, le serveur prépare la conversation (voir ouvrir() dans serveur/support.js).
  let ouverture = null;
  const basculer = () => {
    fenetre.classList.toggle('fermee');
    if (fenetre.classList.contains('fermee')) return;
    fenetre.querySelector('input').focus();
    ouverture ??= api('/api/support/ouverture', { method: 'POST' })
      .then((r) => { conversation ??= r.conversation; })
      .catch(() => {});
  };
  bouton.addEventListener('click', basculer);
  fenetre.querySelector('.bulle-tete button').addEventListener('click', basculer);

  // Envoie au serveur, attend la réponse de la pension et l'affiche.
  async function envoyer(chemin, corps) {
    const attente = ajouter('…', 'pension attente');
    try {
      await ouverture;
      const reponse = await api(chemin, { method: 'POST', body: { conversation, ...corps } });
      conversation = reponse.conversation;
      attente.remove();
      ajouter(reponse.reponse, 'pension');
    } catch (erreur) {
      attente.remove();
      ajouter(erreur.statut === 413 ? erreur.message : "Oups, le message n'est pas passé. Réessayez dans un instant.", 'pension');
    }
  }

  fenetre.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const champ = e.target.message;
    const message = champ.value.trim();
    if (!message) return;
    // Trop long : rien ne part, et le texte reste dans le champ pour être raccourci.
    if (message.length > 4000) return ajouter('Votre message est trop long : 4000 signes au plus. Raccourcissez-le, ou appelez-nous au 01 99 00 12 34.', 'pension');
    champ.value = '';
    ajouter(message, 'famille');
    envoyer('/api/support', { message });
  });

  // Une photo ou un PDF : affiché dans la conversation, puis envoyé au serveur (voir joindre() dans serveur/support.js).
  fenetre.querySelector('input[type=file]').addEventListener('change', (e) => {
    const fichier = e.target.files[0];
    e.target.value = '';
    if (!fichier) return;
    if (fichier.size > 10 * 1024 * 1024) return ajouter('Ce fichier est trop lourd (10 Mo au plus).', 'pension');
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

entete();
piedDePage();
bulle();
