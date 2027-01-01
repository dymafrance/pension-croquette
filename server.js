// Le serveur du site de la Pension Croquette : les pages, et une petite API pour les données.
import './serveur/reglages.js'; // en premier : les autres fichiers peuvent avoir besoin de la clé
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { enLigne, racine, charger, ranger, existe } from './serveur/stockage.js';
import { installerSauvegarde } from './serveur/sauvegarde.js';
import { installerBilan } from './serveur/bilan.js';
import path from 'node:path';
import { installerVoix } from './serveur/voix.js';
import { installerAcces, equipe, filVisiteur } from './serveur/acces.js';
import { passage, effacerConversation, filDe, suiviFil, noterSession, sessionDe } from './serveur/effacement.js';
import express from 'express';
import { lire, ecrire, aujourdhui, noterLimite, ajouterJours, nouvelId } from './serveur/donnees.js';
import { occupation, placesLibres, demanderSejour } from './serveur/planning.js';
import { ouvrir, repondre, joindre, decider } from './serveur/support.js';
import { lireNotes } from './serveur/memoire.js';
import { preparer, dossier, questionPour, completer } from './serveur/nouvelles.js';
import { resumer, completerResumes } from './serveur/resumes.js';
import { trier, comparerPriorites } from './serveur/tri.js';
import { archives, verifierArchives } from './serveur/archives.js';

import { installerEvenements } from './serveur/evenements.js';

import { verifier, reponses } from './serveur/filtre.js';

const plafondVisiteurs = 200;
const tropLong = 'Votre message est trop long : 4000 signes au plus. Raccourcissez-le, ou appelez-nous au 01 99 00 12 34.';
export const app = express();
installerEvenements(app);
// 15 Mo : assez pour une photo de téléphone envoyée dans la bulle (encodée, elle grossit d'un tiers).
app.post(['/api/support/fichier', '/api/equipe/sauvegarde', '/api/equipe/sauvegarde/piece'], express.json({ limit: '15mb' }));
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => {
  if (req.path.startsWith('/api/') || !path.extname(req.path) || req.path.endsWith('.html'))
    passage(fil => enCours.has(fil) || voix.enAppel(fil));
  next();
});
if (!enLigne) app.use(express.static(path.join(racine, 'public'), { extensions: ['html'] }));
// Les documents de la pension (règlement, tarifs, foire aux questions), lisibles par tous.
if (!enLigne) app.use('/documents', express.static(path.join(racine, 'documents')));
if (enLigne) app.use((req, res, next) => {
  if (/^\/api\/(connexion|session|deconnexion|equipe\/sauvegarde.*)$/.test(req.path) || lire().pension) return next();
  res.status(503).json({ erreur: 'Installation en cours.' });
});

// Toute route ajoutée sur app après ce point exige l’équipe par défaut.
const ouvert = express.Router();
app.use(ouvert);
app.use(equipe);
installerSauvegarde(app);
installerBilan(app, presentsLe);
installerAcces(ouvert, cle => voix.interrompre(cle));
ouvert.get(['/equipe', '/equipe.html'], (req, res) => {
  if (!res.locals.equipe) return res.redirect('/connexion-equipe');
  if (enLigne) return res.type('html').send(app.locals.pageEquipe);
  res.sendFile(path.join(racine, 'serveur', 'equipe.html'));
});

const animalDe = (etat, id) => etat.animaux.find((a) => a.id === id);

const avecAnimal = (etat) => (s) => ({ ...s, animal: animalDe(etat, s.animal) });

// --- La pension et les familles ---

ouvert.get('/api/pension', (req, res) => res.json(lire().pension));

function famillePublique({ id, nom, contact, email }) {
  return { id, nom, contact, email };
}

app.get('/api/familles', (req, res) => {
  const etat = lire();
  res.json(
    etat.familles
      .filter((f) => !f.cachee)
      .map((f) => ({ ...famillePublique(f), accesCree: !!f.acces, animaux: etat.animaux.filter((a) => a.famille === f.id) })),
  );
});

ouvert.get('/api/familles/:id', (req, res) => {
  const etat = lire();
  if (!res.locals.famille || req.params.id !== res.locals.famille)
    return res.status(403).json({ erreur: 'Connectez-vous à votre espace.' });
  const famille = etat.familles.find((f) => f.id === res.locals.famille);
  if (!famille) return res.status(404).json({ erreur: 'Famille inconnue' });
  const animaux = etat.animaux.filter((a) => a.famille === famille.id);
  const ids = animaux.map((a) => a.id);
  res.json({
    famille: famillePublique(famille),
    animaux,
    sejours: etat.sejours.filter((s) => ids.includes(s.animal)).map(avecAnimal(etat)).sort((a, b) => b.du.localeCompare(a.du)),
    nouvelles: etat.nouvelles.filter((n) => ids.includes(n.animal)).sort((a, b) => b.date.localeCompare(a.date)),
  });
});

ouvert.get('/api/pensionnaires', (req, res) => {
  const etat = lire();
  res.json(etat.animaux.filter((a) => a.photo).map(({ nom, espece, photo, presentation }) => ({ nom, espece, photo, presentation })));
});

// --- Places et réservations ---

ouvert.get('/api/places-libres', (req, res) => {
  const { espece, du, au } = req.query;
  const resultat = placesLibres(lire(), espece, du, au);
  res.status(resultat.erreur ? 400 : 200).json(resultat);
});

ouvert.post('/api/reservations', (req, res) => {
  const etat = lire();
  const { famille: idFamille, nouvelleFamille, animal: idAnimal, nouvelAnimal, du, au, message } = req.body;
  if ((idFamille && idFamille !== res.locals.famille) || (idAnimal && !res.locals.famille))
    return res.status(403).json({ erreur: 'Connectez-vous à votre espace pour réserver.' });
  if (message != null && (typeof message !== 'string' || [...message].length > 4000))
    return res.status(413).json({ erreur: tropLong });
  const champs = [nouvelleFamille?.contact, nouvelleFamille?.email, nouvelAnimal?.nom, nouvelAnimal?.race];
  if (champs.some(v => v != null && (typeof v !== 'string' || [...v].length > 300)))
    return res.status(413).json({ erreur: 'Chaque nom, adresse e-mail ou race est limité à 300 signes.' });
  let famille = etat.familles.find((f) => f.id === res.locals.famille);
  if (!famille) {
    if (typeof nouvelleFamille?.contact !== 'string' || !nouvelleFamille.contact.trim()) return res.status(400).json({ erreur: 'Indiquez votre nom.' });
    const telephone = String(nouvelleFamille.telephone ?? '').trim();
    if (telephone && !/^\+?\d[\d .-]{7,18}$/.test(telephone)) return res.status(400).json({ erreur: 'Ce numéro de téléphone n’est pas valide.' });
    famille = { id: nouvelId('famille'), nom: `Famille ${nouvelleFamille.contact.split(' ').at(-1)}`, contact: nouvelleFamille.contact, email: nouvelleFamille.email, telephone: telephone || undefined };
    etat.familles.push(famille);
  }

  let animal = animalDe(etat, idAnimal);
  if (idAnimal && animal?.famille !== famille.id) return res.status(403).json({ erreur: 'Animal inconnu dans cette famille.' });
  if (!animal) {
    if (!nouvelAnimal?.nom) return res.status(400).json({ erreur: 'Indiquez le nom de votre animal.' });
    if (!['chien', 'chat'].includes(nouvelAnimal.espece)) return res.status(400).json({ erreur: 'La pension accueille seulement les chiens et les chats.' });
    // Rien d'autre n'est gardé de ce qu'envoie la page : c'est l'équipe qui dit qu'un carnet est vérifié.
    const { nom, espece, race } = nouvelAnimal;
    animal = { id: nouvelId('animal'), photo: null, carnet: 'à envoyer', nom, espece, race, famille: famille.id };
    etat.animaux.push(animal);
  }

  const resultat = demanderSejour(etat, animal, du, au, message || '');
  if (resultat.erreur) return res.status(resultat.existant || resultat.nuitsCompletes ? 409 : 400).json(resultat);
  const { sejour } = resultat;
  ecrire(etat);
  res.status(201).json({ ...sejour, animal });
});

app.patch('/api/sejours/:id', (req, res) => {
  const etat = lire();
  const sejour = etat.sejours.find((s) => s.id === req.params.id);
  if (!sejour) return res.status(404).json({ erreur: 'Séjour inconnu' });
  if (!['confirmé', 'refusé'].includes(req.body?.statut)) return res.status(400).json({ erreur: 'Statut invalide' });
  if (sejour.statut !== 'en attente') return res.status(409).json({ erreur: 'Ce séjour n’est plus en attente.' });
  if (req.body.statut === 'refusé' && etat.accords.some(a =>
    a.sejour === sejour.id && a.geste === 'annuler' && a.statut === 'en attente'))
    return res.status(409).json({ erreur: 'Traitez d’abord la demande d’annulation dans les accords.' });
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

app.get('/api/archives', (req, res) => res.json(archives()));
app.post('/api/archives/verifier', async (req, res) => {
  try {
    res.json(await verifierArchives());
  } catch {
    res.status(502).json({ erreur: 'Impossible de vérifier les retours sur OpenAI pour le moment.' });
  }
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
ouvert.get('/api/notes', avecSecret, (req, res) => {
  const date = req.query.date || aujourdhui();
  const etat = lire();
  const presents = presentsLe(etat, date);
  if (date === aujourdhui()) {
    const dossiers = [...new Map(presents.map(p => [p.animal.id, dossier(p)])).values()];
    etat.lectures = (etat.lectures ?? []).filter(l => l.date === date);
    etat.lectures.push({ date, heure: Date.now(), dossiers });
    ecrire(etat);
  }
  const pensionnaires = presents.map(({ animal, notes }) => ({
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

function afficher(etat, date, presents, brouillons) {
  return brouillons.map(b => {
    const famille = etat.familles.find(f => f.id === animalDe(etat, b.animal).famille);
    const envoi = etat.nouvelles.find(n => n.date === date && n.animal === b.animal);
    const notes = presents.find(p => p.animal.id === b.animal).notes.map(n => n.texte);
    return { ...b, question: questionPour(b), notes, famille: famille?.nom, envoi: envoi?.id ?? null,
      texte: b.alerte ? undefined : envoi?.texte ?? b.texte };
  });
}

function nouvellesDuJour(res) {
  const etat = lire();
  const date = aujourdhui();
  const presents = presentsLe(etat, date);
  const soir = etat.soiree?.date === date ? etat.soiree : null;
  const versions = new Set(presents.map(p => dossier(p).version));
  const fiches = (soir?.brouillons ?? []).filter(b => versions.has(b.version));
  res.set('Cache-Control', 'no-store').json({
    date, erreur: soir?.erreur, aRefaire: !!soir?.brouillons && fiches.length !== versions.size,
    brouillons: afficher(etat, date, presents, fiches),
  });
}

app.get('/api/equipe/nouvelles', (req, res) => nouvellesDuJour(res));

let reponseEnCours = false;
app.post('/api/equipe/nouvelles/repondre', async (req, res) => {
  const { animal, date, version, texte, auteur } = req.body ?? {};
  const etat = lire();
  const soir = etat.soiree;
  const b = soir?.brouillons?.find(b => b.animal === animal);
  const present = presentsLe(etat, aujourdhui()).find(p => p.animal.id === animal);
  if (!present || date !== aujourdhui() || soir?.date !== date || !b ||
      b.version !== version || dossier(present).version !== version || !(questionPour(b) || b.aReprendre)) {
    return res.status(409).json({ erreur: 'Cette question n’est plus à jour. Vérifiez les notes du jour.' });
  }
  if (reponseEnCours) return res.status(409).json({ erreur: 'Croquette rédige déjà un mot. Réessayez dans un instant.' });
  if (!b.aReprendre) {
    if (typeof texte !== 'string' || !texte.trim()) return res.status(400).json({ erreur: 'Écrivez une note.' });
    const note = { id: nouvelId('n'), animal, date, auteur: auteur === 'Malik' ? 'Malik' : 'Léa',
      texte: texte.trim(), photo: null };
    etat.notes.push(note);
    present.notes.push(note);
    b.version = dossier(present).version;
    delete b.question;
    b.aReprendre = true;
    b.alerte = 'Note enregistrée. Si le mot tarde à apparaître, relancez sa rédaction.';
    ecrire(etat);
  }
  const fiche = dossier(present);
  reponseEnCours = true;
  try {
    const mot = await completer(soir, fiche);
    const actuel = lire();
    const p = presentsLe(actuel, date).find(p => p.animal.id === animal);
    const liste = actuel.soiree?.brouillons ?? [];
    const index = liste.findIndex(x => x.animal === animal && x.aReprendre && x.version === fiche.version);
    if (index >= 0 && actuel.soiree.date === date && aujourdhui() === date && p && dossier(p).version === fiche.version) {
      liste[index] = mot;
      ecrire(actuel);
    }
  } catch (e) {
    console.warn('Rédaction individuelle impossible', e.status ?? e.name);
    const actuel = lire();
    const attente = actuel.soiree?.brouillons?.find(x => x.version === fiche.version && x.aReprendre);
    if (actuel.soiree?.date === date && attente) {
      attente.alerte = 'La note est enregistrée, mais Croquette n’a pas pu rédiger le mot.';
      ecrire(actuel);
    }
  } finally {
    reponseEnCours = false;
  }
  nouvellesDuJour(res);
});

app.post('/api/equipe/nouvelles/preparer', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const date = aujourdhui();
  try {
    const brouillons = await preparer(date, presentsLe(lire(), date));
    const etat = lire();
    const presents = presentsLe(etat, date);
    if (date !== aujourdhui() || new Set(presents.map(p => p.animal.id)).size !== brouillons.length ||
        presents.some(p => !brouillons.some(b => b.version === dossier(p).version))) {
      return res.status(409).json({ erreur: 'Les notes ou les présences ont changé. Relancez la préparation.' });
    }
    res.json({ date, brouillons: afficher(etat, date, presents, brouillons) });
  } catch (e) {
    console.warn('Préparation des nouvelles impossible', e.status ?? e.name, e.code ?? '');
    if (e.code === 'session_budget_exceeded') {
      return res.status(429).json({ erreur: 'Le budget de la soirée est atteint. Aucun nouveau mot n’a été envoyé.' });
    }
    res.status(502).json({ erreur: 'Croquette n’a pas pu préparer les nouvelles. Rien n’a été envoyé. Réessayez dans un instant.' });
  }
});

// Les nouvelles du soir d'un pensionnaire. Une seule par jour : les écrire de nouveau remplace les premières.
app.post('/api/nouvelles', (req, res) => {
  const etat = lire();
  const { animal, texte, version, date, envoi } = req.body;
  let { photo } = req.body;
  if (!animalDe(etat, animal) || typeof texte !== 'string' || !texte.trim()) return res.status(400).json({ erreur: 'Choisissez un pensionnaire et écrivez ses nouvelles.' });
  if (version !== undefined) {
    const present = presentsLe(etat, date).find(p => p.animal.id === animal);
    const brouillon = etat.soiree?.brouillons?.find(b => b.animal === animal);
    const actuel = etat.nouvelles.find(n => n.animal === animal && n.date === date);
    if (date !== aujourdhui() || etat.soiree?.date !== date || !present || !brouillon?.texte ||
        brouillon.version !== version || dossier(present).version !== version || (actuel?.id ?? null) !== envoi) {
      return res.status(409).json({ erreur: 'Ce brouillon n’est plus à jour. Relancez la préparation avant de le relire.' });
    }
    photo = brouillon.photo;
  }
  const nouvelle = { id: nouvelId('nv'), animal, date: aujourdhui(), texte: texte.trim(), photo: photo || null };
  etat.nouvelles = etat.nouvelles.filter((n) => n.animal !== animal || n.date !== nouvelle.date);
  etat.nouvelles.push(nouvelle);
  ecrire(etat);
  res.status(201).json(nouvelle);
});

app.get('/api/equipe/memoires/:famille', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const famille = lire().familles.find(f => !f.cachee && f.id === req.params.famille);
  if (!famille) return res.status(404).json({ erreur: 'Famille inconnue' });
  try {
    res.json({ notes: await lireNotes(famille) });
  } catch {
    res.status(502).json({ erreur: 'Impossible de lire la mémoire de Croquette pour le moment.' });
  }
});

app.get('/api/effacements', (req, res) => {
  const etat = lire();
  res.set('Cache-Control', 'no-store').json((etat.effacements ?? []).map(({ jour, famille, sessions }) => ({
    jour, famille: etat.familles.find(f => f.id === famille)?.nom ?? famille, sessions,
  })));
});

app.delete('/api/conversations/:id', async (req, res) => {
  const copie = lire().conversations.find(c => c.id === req.params.id);
  if (!copie) return res.sendStatus(404);
  const fil = filDe(copie);
  // La voix utilise aussi la file : attendre le raccrochage avant d’y entrer.
  await voix.attendre(fil);
  await enFile(fil, () => {
    if (voix.enAppel(fil)) return res.status(409).json({ erreur: 'Attendez la fin de l’appel vocal puis réessayez.' });
    if (!effacerConversation(copie.id)) return res.sendStatus(404);
    res.json({ ok: true });
  });
});

app.get('/api/conversations', (req, res) => {
  const etat = lire();
  res.set('Cache-Control', 'no-store').json(etat.conversations.filter(c => c.messages.length).sort(comparerPriorites).map(c => ({
    id: c.id, session: sessionDe(c), resume: c.resume, tri: c.tri, importe: c.importe,
    famille: etat.familles.find(f => f.id === c.famille)?.nom, effacementAuto: c.effacementAuto,
    messages: c.messages.map(({ qui, texte, date, tri, voix, filtre }) => ({ qui, texte, date, tri, voix, filtre })),
  })));
});

// Garde une copie de l'échange pour la page de l'équipe. Rien n'est gardé tant qu'aucun agent n'est branché.
function garderEchange({ branche, conversation: id, reponse, decision }, message, session, navigateur, photo, suivi, famille, filtre, pdf) {
  if (!branche || !id) return;
  const etat = lire();
  const date = new Date().toISOString();
  let conversation = etat.conversations.find((c) => c.id === id);
  if (!conversation) {
    conversation = { id, effacementAuto: true, session: null, navigateur, famille, messages: [] };
    etat.conversations.push(conversation);
  }
  noterSession(conversation, session, suivi);
  noterLimite(conversation, suivi.limite);
  if (message) {
    conversation.messages.push({ qui: 'famille', texte: message, date, photo, pdf, filtre });
    delete conversation.tri;
  }
  if (reponse) conversation.messages.push({ qui: 'pension', texte: reponse, date, decision, filtre: reponses[filtre] ? filtre : undefined });
  if (reponses[filtre]) {
    ecrire(etat);
    return;
  }
  delete conversation.resume;
  ecrire(etat);
  if (conversation.limiteCroquette === 0) return;
  if (message) void trier(conversation);
  void resumer(conversation);
}

function dossierAccord(etat, demande) {
  const conversation = etat.conversations.find(c => c.id === demande.conversation);
  const sejour = etat.sejours.find(s => s.id === demande.sejour);
  const animal = sejour && animalDe(etat, sejour.animal);
  const proprietaire = conversation?.famille ?? demande.famille;
  if (!proprietaire || animal?.famille !== proprietaire) return {};
  const famille = etat.familles.find(f => f.id === animal.famille);
  return { conversation, sejour, animal, famille };
}

app.get('/api/accords', (req, res) => {
  const etat = lire();
  res.set('Cache-Control', 'no-store').json(etat.accords.map(a => {
    if (a.statut !== 'en attente') return a;
    const { famille } = dossierAccord(etat, a);
    return { ...a, fiche: famille ? { nom: famille.nom, contact: famille.contact, telephone: famille.telephone || null } : null };
  }));
});

app.patch('/api/accords/:id', (req, res) => {
  const { statut, appelConfirme } = req.body ?? {};
  const etat = lire();
  const demande = etat.accords.find((a) => a.id === req.params.id);
  if (!demande) return res.status(404).json({ erreur: 'Demande inconnue' });
  if (!['accepté', 'refusé'].includes(statut)) return res.status(400).json({ erreur: 'Statut invalide' });
  if (demande.statut !== 'en attente') return res.status(409).json({ erreur: 'Cette demande a déjà reçu une réponse.' });
  const { conversation, sejour, animal, famille } = dossierAccord(etat, demande);
  if (!famille || !['annuler', 'remise'].includes(demande.geste)) {
    return res.status(409).json({ erreur: 'Impossible de rattacher cette demande à un séjour de la famille.' });
  }
  if (statut === 'accepté') {
    if (!['confirmé', 'en attente'].includes(sejour.statut) || sejour.au <= aujourdhui())
      return res.status(409).json({ erreur: 'Ce séjour n’est plus actif.' });
    if (demande.geste === 'annuler') {
      if (sejour.du <= aujourdhui()) return res.status(409).json({ erreur: 'Séjour commencé. Contactez la famille par téléphone.' });
      if (appelConfirme !== true) return res.status(400).json({ erreur: 'Confirmez que vous avez appelé la famille avant d’accepter.' });
      demande.appelLe = new Date().toISOString();
      sejour.statut = 'annulé';
    }
  }
  demande.statut = statut;
  ecrire(etat);

  if (!conversation) return res.json(demande);
  const fil = conversation.famille;
  // La décision est définitive. Seule son annonce attend les autres messages.
  enFile(fil, async () => {
    const copie = lire().conversations.find(c => c.id === demande.conversation);
    if (!copie || copie.messages.some(m => m.decision === demande.id)) return;
    const suivi = suiviFil(copie, fil);
    const reponse = await decider({ accord: demande, animal, sejour, copie, suivi });
    garderEchange({ branche: true, conversation: copie.id, reponse, decision: demande.id },
      null, suivi.session, copie.navigateur, undefined, suivi, copie.famille);
  }).catch(() => console.warn('Annonce de décision indisponible.'));
  res.json(demande);
});

// --- La bulle « Une question ? » : voir serveur/support.js ---

const enCours = new Map();
function enFile(fil, action) {
  const travail = (enCours.get(fil) ?? Promise.resolve()).then(action);
  const fin = travail.catch(() => {}).finally(() => {
    if (enCours.get(fil) === fin) enCours.delete(fil);
  });
  enCours.set(fil, fin);
  return travail;
}
// Le numéro de conversation envoyé par une page ne prouve pas qu'elle en est propriétaire.
ouvert.use(['/api/support', '/api/voix'], (req, res, next) => {
  const famille = res.locals.famille ?? null;
  const annonce = req.query.famille ?? req.body?.famille;
  if (annonce != null && annonce !== famille)
    return res.status(403).json({ erreur: 'Connectez-vous à votre espace.' });
  res.locals.famille = famille;
  res.locals.navigateur = famille ? undefined : filVisiteur(req, res);
  res.locals.fil = famille ?? 'visiteur:' + res.locals.navigateur;
  next();
});

ouvert.use(['/api/voix', '/api/support/fichier', '/api/support/photo'], (req, res, next) => {
  if (!res.locals.famille) return res.status(401).json({ erreur: 'Connectez-vous à votre espace.' });
  next();
});

function retrouver({ navigateur, famille }, etat = lire()) {
  // Une décision tardive de l'équipe ne doit pas réactiver un ancien fil.
  const date = c => c.messages.findLast(m => !m.decision)?.date ?? '';
  const copie = etat.conversations.filter(c => !etat.filsFermes?.includes(c.id)).filter(c => famille ? c.famille === famille :
    !c.famille && c.navigateur === navigateur).sort((a, b) => date(b).localeCompare(date(a)))[0];
  if (copie?.limiteCroquette !== 0) return copie;
  // Les anciens fils ne portaient pas encore la date du blocage.
  const jour = copie.jourBlocage ?? (date(copie) && aujourdhui(new Date(date(copie))));
  if (jour >= aujourdhui()) return copie;
}

// Avant les comptes, une famille pouvait avoir un fil par navigateur.
// Afficher les anciens messages sans les réinjecter dans la session de l’agent.
function historique(contexte) {
  const etat = lire();
  const copie = retrouver(contexte, etat);
  if (!contexte.famille) return copie;
  const fils = etat.conversations.filter(c => c.famille === contexte.famille);
  const messages = fils.flatMap(c => c.messages).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const version = createHash('sha256').update(JSON.stringify(fils.map(c => c.id))).digest('hex');
  return { ...copie, famille: contexte.famille, messages, version };
}

// Un premier message écrit et un premier mot dicté peuvent arriver ensemble.
const premiersEnvois = new Map();
function autoriser(req, res, type) {
  const etat = lire();
  const jour = aujourdhui();
  if (etat.quotas?.jour !== jour) etat.quotas = { jour, comptes: {} };
  const cle = JSON.stringify([type, res.locals.famille ?? createHash('sha256').update(req.ip || 'inconnu').digest('hex')]);
  const total = etat.quotas.comptes[cle] ?? 0;
  const visiteur = !res.locals.famille && type === 'texte';
  const visiteurs = etat.quotas.visiteurs ?? 0;
  if ((visiteur && visiteurs >= plafondVisiteurs) || total >= (type === 'voix' ? 3 : res.locals.famille ? 100 : 20)) {
    res.status(429).json({ erreur: 'Limite du jour atteinte. Appelez la pension au 01 99 00 12 34.' });
    return false;
  }
  if (visiteur) etat.quotas.visiteurs = visiteurs + 1;
  etat.quotas.comptes[cle] = total + 1;
  ecrire(etat);
  return true;
}
const voix = installerVoix(ouvert, { retrouver, enFile, premiersEnvois, autoriser });

ouvert.post('/api/support/ouverture', async (req, res) => {
  const { fil } = res.locals;
  // La page précédente a pu se fermer pendant la réponse, même au premier envoi.
  if (!req.body?.appel) await enCours.get(fil);
  const copie = historique(res.locals);
  res.json({ actif: voix.active(req.body?.appel, fil), version: copie?.version, ...await ouvrir(copie), nomFamille: res.locals.nomFamille });
});

ouvert.get('/api/support/photo/:index', (req, res) => {
  const photo = historique(res.locals)?.messages[Number(req.params.index)]?.photo;
  if (!photo) return res.sendStatus(404);
  res.set('X-Content-Type-Options', 'nosniff');
  if (path.basename(photo) !== photo || !/\.(jpg|webp|png)$/i.test(photo) || !existe('fichiers/' + photo)) return res.sendStatus(404);
  res.set('Cache-Control', 'no-store').type(path.extname(photo)).send(charger('fichiers/' + photo));
});

ouvert.post('/api/support', async (req, res) => {
  const { message } = req.body ?? {};
  if (typeof message === 'string' && [...message].length > 4000) return res.status(413).json({ erreur: tropLong });
  if (typeof message !== 'string' || !message.trim()) return res.status(400).json({ erreur: 'Message vide' });
  if (autoriser(req, res, 'texte')) return traiterEnvoi(req, res, message.trim());
});

async function traiterEnvoi(req, res, message, fichier) {
  const { navigateur, famille, fil } = res.locals;
  const direct = !fichier && req.get('Accept') === 'application/x-ndjson';
  if (direct) {
    res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
  }
  // La fermeture de la page ne doit pas interrompre la copie pour l'équipe.
  function publier(evenement) {
    if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(evenement) + '\n');
  }
  // Relire la copie après le message précédent, qui a pu remplacer la session.
  const resultat = await enFile(fil, async () => {
    const filtre = await verifier(fichier?.nom ?? message);
    const copie = retrouver(res.locals);
    const contexte = {
      famille,
      suivi: { ...suiviFil(copie, fil), navigateur, id: copie?.id ?? randomUUID() },
      conversation: copie && ('session' in copie ? copie.session : copie.id),
      historique: copie?.messages,
    };
    if (reponses[filtre]) {
      const resultat = { branche: true, conversation: contexte.suivi.id, reponse: reponses[filtre] };
      garderEchange(resultat, message, contexte.conversation ?? null, navigateur, undefined, contexte.suivi, famille, filtre);
      return resultat;
    }
    if (fichier) ranger('fichiers/' + path.basename(fichier.chemin), fichier.original);
    if (!copie) premiersEnvois.set(fil, contexte.suivi.id);
    let resultat;
    try {
      resultat = fichier
        ? await joindre({ ...contexte, fichier })
        : await repondre({ ...contexte, message, publier: direct ? publier : undefined });
    } finally {
      premiersEnvois.delete(fil);
    }
    const session = resultat.conversation;
    resultat.conversation = contexte.suivi.transmis ? contexte.suivi.id : (copie ?? retrouver(res.locals))?.id ?? session ?? contexte.suivi.id;
    const photo = fichier?.type.startsWith('image/') ? path.basename(fichier.chemin) : undefined;
    garderEchange(resultat, message, session, navigateur, photo, contexte.suivi, famille, filtre,
      fichier?.type === 'application/pdf' ? path.basename(fichier.chemin) : undefined);
    return resultat;
  });
  if (direct) {
    publier({ type: 'fin', ...resultat });
    res.end();
  } else res.json(resultat);
}

// Une photo ou un PDF envoyé dans la bulle : enregistré dans donnees/fichiers/, puis confié à joindre().
const TYPES_ACCEPTES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };
ouvert.post('/api/support/fichier', async (req, res) => {
  const { nom, type, contenu } = req.body;
  if (!Object.hasOwn(TYPES_ACCEPTES, type) || typeof contenu !== 'string' || !contenu) return res.status(400).json({ erreur: 'Envoyez une photo (JPG, PNG, WebP) ou un PDF.' });
  const original = Buffer.from(contenu, 'base64');
  if (original.length > 10 * 1024 * 1024) return res.status(413).json({ erreur: 'Fichier trop lourd (10 Mo au plus).' });
  const dossier = path.join(racine, 'donnees', 'fichiers');
  if (type.startsWith('image/') && contenu.length > 1048500) return res.status(413).json({ erreur: 'Photo trop lourde.' });
  if (!autoriser(req, res, 'texte')) return;
  const nomCourt = Array.from(String(nom || 'fichier')).slice(0, 300).join('');
  const propre = nomCourt.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 60);
  const chemin = path.join(dossier, `${nouvelId('f')}-${propre}${TYPES_ACCEPTES[type]}`);
  const fichier = { nom: nomCourt, original, type, chemin, photo: enLigne ? 'data:' + type + ';base64,' + contenu : undefined };
  return traiterEnvoi(req, res, `📎 ${fichier.nom}`, fichier);
});

app.use((err, req, res, next) => {
  if (err.status === 413 && /^\/api\/support\/?$/i.test(req.path)) return res.status(413).json({ erreur: tropLong });
  console.warn('Erreur de traitement', err.status ?? 500);
  if (res.headersSent) return res.end();
  res.status(err.status || 500).json({ erreur: 'Demande impossible.' });
});
if (!enLigne) {
const port = Number(process.env.PORT) || 3000;
const serveur = app.listen(port, (erreur) => {
  if (erreur?.code === "EADDRINUSE") {
    console.error(`Le site tourne déjà, sans doute dans un autre terminal : http://localhost:${port}`);
    process.exit(1);
  }
  if (erreur) throw erreur;
  void completerResumes();
  console.log(`🐾 La Pension Croquette est ouverte : http://localhost:${port}`);
});

async function eteindre() {
  serveur.close();
  await voix.fermer();
  await Promise.allSettled([...enCours.values()]);
  process.exit(0);
}
process.once('SIGINT', eteindre);
process.once('SIGTERM', eteindre);
}
