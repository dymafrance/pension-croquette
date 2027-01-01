import { charger, ranger, existe, liste } from './stockage.js';
import OpenAI from 'openai';

const champs = ['famille', 'animal', 'date_arrivee', 'date_depart'];
const lire = nom => charger(nom, 'utf8');

function lots() {
  return ['boite-1-20.json', 'boite-21-300.json']
    .filter(existe)
    .map(nom => JSON.parse(lire(nom)));
}

// Une fiche dont les quatre champs sont vides reste une réponse valide.
export function extraire(ligne) {
  const { response, error } = ligne;
  const corps = response?.body;
  if (error || response?.status_code !== 200 || corps?.status !== 'completed') return null;
  const parties = corps.output?.flatMap(item => item.content ?? []) ?? [];
  if (parties.some(p => p.type === 'refusal')) return null;
  try {
    const objet = JSON.parse(parties.find(p => p.type === 'output_text')?.text);
    if (!champs.every(c => objet[c] === null || typeof objet[c] === 'string')) return null;
    return Object.fromEntries(champs.map(c => [c, objet[c]]));
  } catch {
    return null;
  }
}

export function archives() {
  const fiches = new Map();
  const echecs = new Set();
  const attendus = new Set();
  const fichiers = liste();
  for (const { id, ids } of lots()) {
    const numeros = new Set(ids);
    for (const cle of numeros) attendus.add(cle);
    for (const nom of fichiers.filter(n => n.startsWith(id + '-file-') && n.endsWith('.jsonl'))) {
      for (const texte of lire(nom).split(/\r?\n/).filter(Boolean)) {
        const ligne = JSON.parse(texte);
        const cle = ligne.custom_id;
        if (!numeros.has(cle)) continue;
        const fiche = extraire(ligne);
        if (fiche) fiches.set(cle, { numero: Number(cle.slice(6)), ...fiche });
        else echecs.add(cle);
      }
    }
    if (fichiers.includes(id + '.termine')) {
      for (const cle of numeros) if (!fiches.has(cle)) echecs.add(cle);
    }
  }
  for (const cle of fiches.keys()) echecs.delete(cle);
  return {
    fiches: [...fiches.values()].sort((a, b) => a.numero - b.numero),
    attente: attendus.size - fiches.size - echecs.size,
    echecs: echecs.size,
  };
}

// Uniquement sur demande de l'équipe. Aucun nouvel envoi de messages.
export async function verifierArchives() {
  const client = new OpenAI({ maxRetries: 0, timeout: 30000 });
  for (const { id, ids } of lots()) {
    if (!id || existe(id + '.termine')) continue;
    const numeros = new Set(archives().fiches.map(f => 'email-' + f.numero));
    if (ids.every(cle => numeros.has(cle))) continue;
    const lot = await client.batches.retrieve(id);
    if (!['completed', 'expired', 'failed', 'cancelled'].includes(lot.status)) continue;
    for (const retour of [lot.output_file_id, lot.error_file_id].filter(Boolean)) {
      const texte = await (await client.files.content(retour)).text();
      for (const ligne of texte.split(/\r?\n/).filter(Boolean)) JSON.parse(ligne);
      ranger(id + '-' + retour + '.jsonl', texte);
    }
    ranger(id + '.termine', lot.status);
  }
  return archives();
}
