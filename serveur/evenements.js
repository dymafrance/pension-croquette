import OpenAI from 'openai';
import express from 'express';
import { contexte } from './stockage.js';
import { lire, ecrire, aujourdhui } from './donnees.js';
import { interpreter, conserver } from './nouvelles.js';

const actifs = new Set();
const debut = 'agent.session.in_progress';
const echec = 'agent.session.failed';

export function installerEvenements(app) {
  app.post('/api/openai/evenements', express.raw({ type: '*/*' }), async (req, res) => {
    let client, evenement;
    try {
      client = new OpenAI({ maxRetries: 0 });
      evenement = await client.webhooks.unwrap(req.body.toString('utf8'), req.headers,
        process.env.OPENAI_WEBHOOK_SECRET);
    } catch {
      return res.sendStatus(400);
    }
    res.sendStatus(200);
    const id = req.get('webhook-id');
    if (![debut, echec, 'agent.session.idle'].includes(evenement.type) || actifs.has(id)) return;
    actifs.add(id);
    const travail = traiter(client.beta.agents.sessions, evenement, id)
      .catch(e => console.warn('Notification OpenAI non traitée', e.status ?? e.name))
      .finally(() => actifs.delete(id));
    contexte.getStore()?.waitUntil(travail);
  });
}

function terminer(id, changement) {
  const etat = lire();
  const ids = etat.evenements ??= [];
  if (ids.includes(id)) return;
  ids.push(id);
  etat.evenements = ids.slice(-2000);
  changement?.(etat);
  ecrire(etat);
}

async function reponse(sessions, session_id, tour) {
  for await (const m of sessions.turns.items.list(tour.id, { session_id, order: 'desc' })) {
    if (m.type === 'message' && m.role === 'assistant' && m.phase !== 'commentary') {
      return m.content.filter(c => c.type === 'output_text').map(c => c.text).join('');
    }
  }
  return '';
}

async function traiter(sessions, evenement, id) {
  if (lire().evenements?.includes(id)) return;
  const session = evenement.data.id;
  let info;
  try {
    info = await sessions.retrieve(session);
  } catch (e) {
    if (e.status === 404) return;
    throw e;
  }
  if (info.metadata?.travail !== 'nouvelles') return;
  if (evenement.type === debut) {
    const depense = info.spend_control?.consumed;
    if (Number.isFinite(depense) && (!info.status || info.status === 'in_progress')) {
      await sessions.update(session, { spend_control: { limit: depense + 10 } });
    }
    return terminer(id);
  }

  const date = aujourdhui();
  let tour, brouillons, erreur;
  try {
    [tour] = (await sessions.turns.list(session, { order: 'desc', limit: 1 })).data;
    if (tour && lire().soiree?.toursIndividuels?.includes(tour.id)) return terminer(id);
    if (evenement.type === echec) throw new Error();
    if (!tour || ['queued', 'in_progress', 'waiting'].includes(tour.status)) return terminer(id);
    const depuis = (tour.started_at ?? tour.created_at) * 1000;
    const etat = lire();
    if (aujourdhui(new Date(depuis)) !== date || etat.dernierTour?.id === tour.id) return terminer(id);
    if (tour.status !== 'completed') throw new Error();
    const texte = await reponse(sessions, session, tour);
    const lecture = etat.lectures?.find(l => l.date === date && l.heure >= depuis &&
      (!tour.completed_at || l.heure < (tour.completed_at + 1) * 1000));
    // Une réponse individuelle déjà enregistrée par le site ne lance pas une nouvelle soirée.
    if (etat.soiree?.date === date && etat.soiree.brouillons?.length > 1 && !lecture) {
      const lignes = JSON.parse(texte.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
      if (Array.isArray(lignes) && lignes.length === 1 &&
          etat.soiree.brouillons.some(b => b.animal === lignes[0]?.animal)) return terminer(id);
    }
    if (!lecture) {
      erreur = 'Croquette n’a pas relu les notes du jour.';
    } else {
      brouillons = interpreter(texte, lecture.dossiers);
    }
  } catch {
    erreur = 'Croquette n’a pas pu préparer les nouvelles du soir.';
  }
  terminer(id, etat => {
    if (aujourdhui() !== date) return;
    if (tour && etat.soiree?.toursIndividuels?.includes(tour.id)) return;
    const heure = tour?.started_at ?? tour?.created_at ?? evenement.created_at;
    if (etat.dernierTour?.heure > heure || (tour && etat.dernierTour?.id === tour.id)) return;
    if (tour && (brouillons || tour.status !== 'completed')) etat.dernierTour = { id: tour.id, heure };
    const soir = etat.soiree?.date === date ? etat.soiree : { date };
    etat.soiree = { ...soir, erreur };
    if (brouillons) {
      etat.soiree.sessionTache = session;
      etat.soiree.brouillons = conserver(soir.brouillons, brouillons);
    }
  });
}
