import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

const sortie = '.cloudflare/output/v1';
const valeurs = ['.env', '.env.production', '.dev.vars'].flatMap(nom =>
  fs.existsSync(nom) ? Object.values(parseEnv(fs.readFileSync(nom, 'utf8'))).filter(v => v.length > 8) : []);
for (const fichier of fs.readdirSync(sortie, { recursive: true })) {
  const chemin = path.join(sortie, fichier);
  if (!fs.statSync(chemin).isFile()) continue;
  const data = fs.readFileSync(chemin);
  if (/\.env|\.dev\.vars|donnees|etat\.json|sauvegarde.*\.json|\.jsonl|\.pdf|assets[\\/]equipe\.html/i.test(fichier)
      || valeurs.some(v => data.includes(v))) throw Error('Envoi bloqué : donnée privée détectée.');
}
const config = JSON.parse(fs.readFileSync(sortie + '/workers/default/worker.config.json'));
if (config.exports?.Pension?.storage !== 'sqlite' || !config.manifest.mainModule) throw Error('Serveur absent');
console.log('Serveur, base SQLite et contenu de la publication vérifiés.');
