import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { lire, ecrire } from '../serveur/donnees.js';
import { trier } from '../serveur/tri.js';

const fichier = new URL('../ressources/journee-treize-messages.txt', import.meta.url);
const textes = readFileSync(fichier, 'utf8').trim().split(/\r?\n\s*\r?\n/);
if (textes.length !== 13) throw new Error('Le fichier doit contenir 13 messages.');
const etat = lire();
const maintenant = Date.now();
const journee = textes.map((texte, i) => {
  const source = 'journee-treize-messages:' + (i + 1);
  const existante = etat.conversations.find(c => c.source === source);
  if (existante) return existante;
  const date = new Date(maintenant - (textes.length - 1 - i) * 1000).toISOString();
  const conversation = {
    id: randomUUID(), session: null, importe: true, source,
    messages: [{ qui: 'famille', texte, date }],
  };
  etat.conversations.push(conversation);
  return conversation;
});
ecrire(etat);

for (const [i, conversation] of journee.entries()) {
  const tri = conversation.tri && !conversation.tri.manuel ? conversation.tri : await trier(conversation);
  if (!tri) {
    console.warn('Import enregistré. Relancer le script pour reprendre le tri.');
    process.exitCode = 1;
    break;
  }
  console.log(i + 1, tri.sujet, tri.urgence, tri.score, tri.danger);
}
