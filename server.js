// Le serveur du site de la Pension Croquette : les pages, et une petite API pour les données.
import './serveur/reglages.js'; // en premier : les autres fichiers peuvent avoir besoin de la clé
import { createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { lire, ecrire, aujourdhui, ajouterJours, nouvelId } from './serveur/donnees.js';
import { ouvrir, repondre, joindre, decider } from './serveur/support.js';

const racine = path.dirname(fileURLToPath(import.meta.url));
const app = express();
// 15 Mo pour un fichier de la bulle (encodé, il grossit d'un tiers). 100 Ko pour tout le reste.
const petit = express.json({ limit: '100kb' }), grand = express.json({ limit: '15mb' });
app.use((req, res, next) => (/^\/api\/support\/fichier\/?$/i.test(req.path) ? grand : petit)(req, res, next));
// Un texte reçu d'une page se mesure avant tout le reste.
const tropLong = 'Votre message est trop long : 4000 signes au plus. Raccourcissez-le, ou appelez-nous au 01 99 00 12 34.';
const depasse = (texte, signes) => texte != null && (typeof texte !== 'string' || texte.length > signes);
app.use(express.static(path.join(racine, 'public'), { extensions: ['html'] }));
// Les documents de la pension (règlement, tarifs, foire aux questions), lisibles par tous.
app.use('/documents', express.static(path.join(racine, 'documents')));

const STATUTS_OCCUPES = ['confirmé', 'en attente'];
const animalDe = (etat, id) => etat.animaux.find((a) => a.id === id);

// Les nuits d'un séjour : du jour d'arrivée à la veille du départ.
function nuits(du, au) {
  const liste = [];
  for (let d = du; d < au; d = ajouterJours(d, 1)) liste.push(d);
  return liste;
}

function occupation(etat, espece, nuit) {
  return etat.sejours.filter(
    (s) => STATUTS_OCCUPES.includes(s.statut) && s.du <= nuit && nuit < s.au && animalDe(etat, s.animal)?.espece === espece,
  );
}

function nuitsCompletes(etat, espece, du, au) {
  const capacite = etat.pension.capacite[espece];
  return nuits(du, au).filter((n) => occupation(etat, espece, n).length >= capacite);
}

const avecAnimal = (etat) => (s) => ({ ...s, animal: animalDe(etat, s.animal) });

// --- La pension et les familles ---

app.get('/api/pension', (req, res) => res.json(lire().pension));

app.get('/api/familles', (req, res) => {
  const etat = lire();
  res.json(
    etat.familles
      .filter((f) => !f.cachee)
      .map((f) => ({ ...f, animaux: etat.animaux.filter((a) => a.famille === f.id) })),
  );
});

app.get('/api/familles/:id', (req, res) => {
  const etat = lire();
  const famille = etat.familles.find((f) => f.id === req.params.id);
  if (!famille) return res.status(404).json({ erreur: 'Famille inconnue' });
  const animaux = etat.animaux.filter((a) => a.famille === famille.id);
  const ids = animaux.map((a) => a.id);
  res.json({
    famille,
    animaux,
    sejours: etat.sejours.filter((s) => ids.includes(s.animal)).map(avecAnimal(etat)).sort((a, b) => b.du.localeCompare(a.du)),
    nouvelles: etat.nouvelles.filter((n) => ids.includes(n.animal)).sort((a, b) => b.date.localeCompare(a.date)),
  });
});

app.get('/api/pensionnaires', (req, res) => {
  const etat = lire();
  res.json(etat.animaux.filter((a) => a.photo));
});

// --- Places et réservations ---

app.get('/api/places-libres', (req, res) => {
  const { espece, du, au } = req.query;
  if (!['chien', 'chat'].includes(espece)) return res.status(400).json({ erreur: 'La pension accueille seulement les chiens et les chats.' });
  if (!du || !au || du >= au) return res.status(400).json({ erreur: 'Dates invalides.' });
  const completes = nuitsCompletes(lire(), espece, du, au);
  res.json({ espece, du, au, libre: completes.length === 0, nuitsCompletes: completes });
});

app.post('/api/reservations', (req, res) => {
  const etat = lire();
  const { famille: idFamille, nouvelleFamille, animal: idAnimal, nouvelAnimal, du, au, message } = req.body;
  if (depasse(message, 4000)) return res.status(413).json({ erreur: tropLong });
  if ([nouvelleFamille?.contact, nouvelleFamille?.email, nouvelAnimal?.nom, nouvelAnimal?.race].some((t) => depasse(t, 300)))
    return res.status(413).json({ erreur: 'Un nom ou une adresse est trop long : 300 signes au plus.' });
  if (!du || !au || du >= au) return res.status(400).json({ erreur: 'Dates invalides.' });
  if (du < aujourdhui()) return res.status(400).json({ erreur: "La date d'arrivée est déjà passée." });

  let famille = etat.familles.find((f) => f.id === idFamille);
  if (!famille) {
    if (!nouvelleFamille?.contact) return res.status(400).json({ erreur: 'Indiquez votre nom.' });
    famille = { id: nouvelId('famille'), nom: `Famille ${nouvelleFamille.contact.split(' ').at(-1)}`, ...nouvelleFamille };
    etat.familles.push(famille);
  }

  let animal = animalDe(etat, idAnimal);
  if (!animal) {
    if (!nouvelAnimal?.nom) return res.status(400).json({ erreur: 'Indiquez le nom de votre animal.' });
    if (!['chien', 'chat'].includes(nouvelAnimal.espece)) return res.status(400).json({ erreur: 'La pension accueille seulement les chiens et les chats.' });
    // Rien d'autre n'est gardé de ce qu'envoie la page : c'est l'équipe qui dit qu'un carnet est vérifié.
    const { nom, espece, race } = nouvelAnimal;
    animal = { id: nouvelId('animal'), photo: null, carnet: 'à envoyer', nom, espece, race, famille: famille.id };
    etat.animaux.push(animal);
  }

  const completes = nuitsCompletes(etat, animal.espece, du, au);
  if (completes.length) return res.status(409).json({ erreur: 'Complet', nuitsCompletes: completes });

  const sejour = { id: nouvelId('s'), animal: animal.id, du, au, statut: 'en attente', message: message || '', cree: new Date().toISOString() };
  etat.sejours.push(sejour);
  ecrire(etat);
  res.status(201).json({ ...sejour, animal });
});

app.patch('/api/sejours/:id', (req, res) => {
  const etat = lire();
  const sejour = etat.sejours.find((s) => s.id === req.params.id);
  if (!sejour) return res.status(404).json({ erreur: 'Séjour inconnu' });
  if (!['confirmé', 'refusé', 'annulé'].includes(req.body.statut)) return res.status(400).json({ erreur: 'Statut invalide' });
  sejour.statut = req.body.statut;
  ecrire(etat);
  res.json(sejour);
});

// --- L'espace de l'équipe ---

// Léa ou Malik ont regardé le carnet de vaccination d'un animal.
app.patch('/api/animaux/:id', (req, res) => {
  const etat = lire();
  const animal = animalDe(etat, req.params.id);
  if (!animal) return res.status(404).json({ erreur: 'Animal inconnu' });
  if (!['vérifié', 'à envoyer'].includes(req.body?.carnet)) return res.status(400).json({ erreur: 'Carnet invalide' });
  animal.carnet = req.body.carnet;
  ecrire(etat);
  res.json(animal);
});

app.get('/api/sejours', (req, res) => {
  const etat = lire();
  const { statut } = req.query;
  res.json(etat.sejours.filter((s) => !statut || s.statut === statut).map(avecAnimal(etat)).sort((a, b) => a.du.localeCompare(b.du)));
});

app.get('/api/planning', (req, res) => {
  const etat = lire();
  const jours = Math.min(Number(req.query.jours) || 14, 60);
  const debut = aujourdhui();
  res.json({
    capacite: etat.pension.capacite,
    jours: Array.from({ length: jours }, (_, i) => {
      const date = ajouterJours(debut, i);
      const compter = (espece) => {
        const presents = occupation(etat, espece, date);
        return { nombre: presents.length, noms: presents.map((s) => animalDe(etat, s.animal).nom) };
      };
      return { date, chien: compter('chien'), chat: compter('chat') };
    }),
  });
});

// Les pensionnaires présents un jour donné, avec les notes de l'équipe sur cette journée.
function presentsLe(etat, jour) {
  return etat.sejours
    .filter((s) => s.statut === 'confirmé' && s.du <= jour && jour < s.au)
    .map((s) => ({
      ...s,
      animal: animalDe(etat, s.animal),
      notes: etat.notes.filter((n) => n.animal === s.animal && n.date === jour),
    }));
}

app.get('/api/presents', (req, res) => res.json(presentsLe(lire(), aujourdhui())));

// Une route réservée aux programmes qui connaissent SECRET_NOTES (fichier .env), envoyé dans l'en-tête
// « Authorization: Bearer … ». Tant que le secret n'est pas défini, la route reste fermée.
const empreinte = (texte) => createHash('sha256').update(texte).digest();
function avecSecret(req, res, next) {
  const secret = process.env.SECRET_NOTES;
  if (!secret) return res.status(503).json({ erreur: "Route fermée : aucun secret n'est défini sur le serveur." });
  const recu = (req.get('authorization') || '').replace(/^Bearer /i, '');
  if (!timingSafeEqual(empreinte(recu), empreinte(secret))) return res.status(401).json({ erreur: 'Secret absent ou incorrect.' });
  next();
}

// Les notes du jour, pour écrire les nouvelles du soir : tous les présents, même ceux qui n'ont pas encore de note.
app.get('/api/notes', avecSecret, (req, res) => {
  const date = req.query.date || aujourdhui();
  const pensionnaires = presentsLe(lire(), date).map(({ animal, notes }) => ({
    animal: animal.id,
    nom: animal.nom,
    espece: animal.espece,
    notes: notes.map(({ auteur, texte, photo }) => ({ auteur, texte, photo })),
  }));
  res.json({ date, pensionnaires });
});

app.post('/api/notes', (req, res) => {
  const etat = lire();
  const { animal, texte, photo, auteur } = req.body;
  if (!animalDe(etat, animal) || !texte?.trim()) return res.status(400).json({ erreur: 'Choisissez un pensionnaire et écrivez une note.' });
  const note = { id: nouvelId('n'), animal, date: aujourdhui(), auteur: auteur || 'Équipe', texte: texte.trim(), photo: photo || null };
  etat.notes.push(note);
  ecrire(etat);
  res.status(201).json(note);
});

app.get('/api/nouvelles', (req, res) => res.json(lire().nouvelles));

// Les nouvelles du soir d'un pensionnaire. Une seule par jour : les écrire de nouveau remplace les premières.
app.post('/api/nouvelles', (req, res) => {
  const etat = lire();
  const { animal, texte, photo } = req.body;
  if (!animalDe(etat, animal) || !texte?.trim()) return res.status(400).json({ erreur: 'Choisissez un pensionnaire et écrivez ses nouvelles.' });
  const nouvelle = { id: nouvelId('nv'), animal, date: aujourdhui(), texte: texte.trim(), photo: photo || null };
  etat.nouvelles = etat.nouvelles.filter((n) => n.animal !== animal || n.date !== nouvelle.date);
  etat.nouvelles.push(nouvelle);
  ecrire(etat);
  res.status(201).json(nouvelle);
});

app.get('/api/conversations', (req, res) => res.json(lire().conversations));

// Garde une copie de l'échange pour la page de l'équipe. Rien n'est gardé tant qu'aucun agent n'est branché.
function garderEchange({ branche, conversation: id, reponse }, message) {
  if (!branche || !id) return;
  const etat = lire();
  const date = new Date().toISOString();
  let conversation = etat.conversations.find((c) => c.id === id);
  if (!conversation) {
    conversation = { id, messages: [] };
    etat.conversations.push(conversation);
  }
  if (message) conversation.messages.push({ qui: 'famille', texte: message, date });
  if (reponse) conversation.messages.push({ qui: 'pension', texte: reponse, date });
  ecrire(etat);
}

app.get('/api/accords', (req, res) => res.json(lire().accords));

function noterDecision(id, statut) {
  const etat = lire();
  const accord = etat.accords.find((a) => a.id === id);
  accord.statut = statut;
  ecrire(etat);
  return accord;
}

// L'équipe accepte ou refuse : la décision est notée, puis transmise à decider() (serveur/support.js).
app.patch('/api/accords/:id', async (req, res) => {
  const { statut } = req.body;
  const demande = lire().accords.find((a) => a.id === req.params.id);
  if (!demande) return res.status(404).json({ erreur: 'Demande inconnue' });
  if (!['accepté', 'refusé'].includes(statut)) return res.status(400).json({ erreur: 'Statut invalide' });
  if (demande.statut !== 'en attente') return res.status(409).json({ erreur: 'Cette demande a déjà reçu une réponse.' });
  const accord = noterDecision(demande.id, statut);
  try {
    garderEchange(await decider({ accord }));
  } catch (erreur) {
    console.error(erreur);
    noterDecision(demande.id, 'en attente');
    return res.status(502).json({ erreur: "La décision n'a pas pu être transmise. Réessayez dans un instant." });
  }
  res.json(accord);
});

// --- La bulle « Une question ? » : voir serveur/support.js ---

app.post('/api/support/ouverture', async (req, res) => res.json(await ouvrir()));

app.post('/api/support', async (req, res) => {
  const { conversation, message } = req.body;
  if (typeof message !== 'string' || !message.trim()) return res.status(400).json({ erreur: 'Message vide' });
  if (message.trim().length > 4000) return res.status(413).json({ erreur: tropLong });
  const resultat = await repondre({ conversation, message: message.trim() });
  garderEchange(resultat, message.trim());
  res.json(resultat);
});

// Une photo ou un PDF envoyé dans la bulle : enregistré dans donnees/fichiers/, puis confié à joindre().
const TYPES_ACCEPTES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };
app.post('/api/support/fichier', async (req, res) => {
  const { conversation, type, contenu } = req.body;
  const nom = String(req.body.nom ?? '').slice(0, 300);
  if (!TYPES_ACCEPTES[type] || !contenu) return res.status(400).json({ erreur: 'Envoyez une photo (JPG, PNG, WebP) ou un PDF.' });
  const dossier = path.join(racine, 'donnees', 'fichiers');
  fs.mkdirSync(dossier, { recursive: true });
  const propre = String(nom || 'fichier').replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 60);
  const chemin = path.join(dossier, `${nouvelId('f')}-${propre}${TYPES_ACCEPTES[type]}`);
  fs.writeFileSync(chemin, Buffer.from(contenu, 'base64'));
  const fichier = { nom: nom || path.basename(chemin), type, chemin };
  const resultat = await joindre({ conversation, fichier });
  garderEchange(resultat, `📎 ${fichier.nom}`);
  res.json(resultat);
});

// Un envoi trop lourd ou illisible : une phrase, jamais le détail de l'erreur.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (!(err.status < 500)) console.error(err);
  res.status(err.status || 500).json({ erreur: err.status === 413 ? 'Votre envoi est trop long.' : 'Demande impossible.' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, (erreur) => {
  if (erreur?.code === "EADDRINUSE") {
    console.error(`Le site tourne déjà, sans doute dans un autre terminal : http://localhost:${port}`);
    process.exit(1);
  }
  if (erreur) throw erreur;
  console.log(`🐾 La Pension Croquette est ouverte : http://localhost:${port}`);
});
