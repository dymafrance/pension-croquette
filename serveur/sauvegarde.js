import { createHash } from 'node:crypto';
import { lire, ecrire } from './donnees.js';
import { charger, ranger, liste, existe, enLigne, contexte } from './stockage.js';

const admissible = nom => /^(?:fichiers\/[\p{L}\p{N}_-]+\.(?:jpg|jpeg|png|pdf|webp)|boite-\d+-\d+\.json|batch_[\w-]+\.(?:termine|jsonl))$/u.test(nom);
const empreinte = data => createHash('sha256').update(data).digest('hex');
export function inventaire() {
  const { sessions, ...etat } = lire();
  if (!Object.keys(etat.essais ?? {}).length) delete etat.essais;
  return { version: 1, etat, noms: liste().filter(admissible) };
}

// Les pièces arrivent séparément. La bascule vers la nouvelle sauvegarde est atomique.
export function installerSauvegarde(app) {
  const url = '/api/equipe/sauvegarde';
  app.get(url, (req, res) => res.json(inventaire()));
  app.get(url + '/piece', (req, res) => {
    const nom = req.query.nom;
    if (typeof nom !== 'string' || !admissible(nom) || !existe(nom)) return res.sendStatus(404);
    res.type('application/octet-stream').send(charger(nom));
  });
  if (!enLigne) return;
  app.post(url + '/piece', (req, res) => {
    const data = Buffer.from(req.body.contenu, 'base64');
    const id = empreinte(data);
    if (!existe('bloc/' + id)) ranger('bloc/' + id, data);
    res.json({ id });
  });
  app.post(url, (req, res) => {
    const { version, etat, pieces, initial } = req.body;
    const avant = lire();
    if (initial && avant.pension) return res.sendStatus(409);
    if (version !== 1 || !etat?.pension || !pieces ||
        !['familles','animaux','sejours','notes','nouvelles','conversations','accords'].every(k => Array.isArray(etat[k])) ||
        !Object.entries(pieces).every(([nom,id]) => admissible(nom) && /^[a-f0-9]{64}$/.test(id) && existe('bloc/' + id)) ||
        etat.conversations.some(c => c.messages.some(m => [m.photo, m.pdf].some(n => n && !pieces['fichiers/' + n])))) return res.sendStatus(400);
    const stockage = contexte.getStore();
    stockage.transactionSync(() => {
      for (const nom of liste().filter(admissible)) stockage.kv.delete('n:' + nom);
      for (const [nom,id] of Object.entries(pieces)) stockage.kv.put('n:' + nom, 'bloc/' + id);
      ecrire({ ...etat, sessions: { [res.locals.cle]: avant.sessions[res.locals.cle] } });
    });
    res.json({ ok: true });
  });
}
