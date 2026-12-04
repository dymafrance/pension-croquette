// Le serveur du site de la Pension Croquette : les pages, et une petite API pour les données.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { lire, ecrire, aujourdhui, ajouterJours, nouvelId } from './serveur/donnees.js';
import { ouvrir, repondre, joindre } from './serveur/support.js';

const racine = path.dirname(fileURLToPath(import.meta.url));
const app = express();
// 15 Mo : assez pour une photo de téléphone envoyée dans la bulle (encodée, elle grossit d'un tiers).
app.use(express.json({ limit: '15mb' }));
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
    animal = { id: nouvelId('animal'), photo: null, carnet: 'à envoyer', ...nouvelAnimal, famille: famille.id };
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

app.get('/api/presents', (req, res) => {
  const etat = lire();
  const jour = aujourdhui();
  const presents = etat.sejours.filter((s) => s.statut === 'confirmé' && s.du <= jour && jour < s.au);
  res.json(
    presents.map((s) => ({
      ...s,
      animal: animalDe(etat, s.animal),
      notes: etat.notes.filter((n) => n.animal === s.animal && n.date === jour),
    })),
  );
});

app.get('/api/notes', (req, res) => {
  const etat = lire();
  const date = req.query.date || aujourdhui();
  res.json(etat.notes.filter((n) => n.date === date).map((n) => ({ ...n, animal: animalDe(etat, n.animal) })));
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
app.get('/api/conversations', (req, res) => res.json(lire().conversations));
app.get('/api/accords', (req, res) => res.json(lire().accords));

// --- La bulle « Une question ? » : voir serveur/support.js ---

app.post('/api/support/ouverture', async (req, res) => res.json(await ouvrir()));

app.post('/api/support', async (req, res) => {
  const { conversation, message } = req.body;
  if (!message?.trim()) return res.status(400).json({ erreur: 'Message vide' });
  res.json(await repondre({ conversation, message: message.trim() }));
});

// Une photo ou un PDF envoyé dans la bulle : enregistré dans donnees/fichiers/, puis confié à joindre().
const TYPES_ACCEPTES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };
app.post('/api/support/fichier', async (req, res) => {
  const { conversation, nom, type, contenu } = req.body;
  if (!TYPES_ACCEPTES[type] || !contenu) return res.status(400).json({ erreur: 'Envoyez une photo (JPG, PNG, WebP) ou un PDF.' });
  const dossier = path.join(racine, 'donnees', 'fichiers');
  fs.mkdirSync(dossier, { recursive: true });
  const propre = String(nom || 'fichier').replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 60);
  const chemin = path.join(dossier, `${nouvelId('f')}-${propre}${TYPES_ACCEPTES[type]}`);
  fs.writeFileSync(chemin, Buffer.from(contenu, 'base64'));
  res.json(await joindre({ conversation, fichier: { nom: nom || path.basename(chemin), type, chemin } }));
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`🐾 La Pension Croquette est ouverte : http://localhost:${port}`);
});
