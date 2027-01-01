import fs from 'node:fs';
import { parseEnv } from 'node:util';
import assert from 'node:assert/strict';
import { inventaire } from '../serveur/sauvegarde.js';
import { charger } from '../serveur/stockage.js';
import { importer, exporter } from '../public/js/sauvegarde.js';

const [adresse, action] = process.argv.slice(2);
const local = adresse === 'http://127.0.0.1:8787';
if (!local && !/^https:\/\/pension-croquette\.[a-z0-9-]+\.workers\.dev$/.test(adresse)) throw Error('Adresse inattendue');
const secrets = parseEnv(fs.readFileSync(local ? '.dev.vars' : '.env.production', 'utf8'));
let cookie = '';
async function requete(route, corps) {
  const r = await fetch(adresse + route, {
    redirect: 'manual', method: corps ? 'POST' : 'GET',
    headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(corps),
  });
  if (!r.ok) {
    console.log('Réponse', r.headers.get('server'), r.headers.get('content-type'), corps?.contenu?.length);
    throw Error(route.split('?')[0] + ' HTTP ' + r.status);
  }
  return r;
}
const connexion = await requete('/api/connexion', { equipe: true, motDePasse: secrets.MOT_DE_PASSE_EQUIPE });
cookie = connexion.headers.getSetCookie().map(s => s.split(';')[0]).join('; ');
try {
  const { version, etat, noms } = inventaire();
  const fichiers = Object.fromEntries(noms.map(nom => [nom, charger(nom).toString('base64')]));
  const copie = { version, etat, fichiers };
  if (action === 'initialiser') {
    fs.writeFileSync('donnees/sauvegarde-' + Date.now() + '.json', JSON.stringify(copie), { flag: 'wx' });
    const actuel = await (await requete('/api/equipe/sauvegarde')).json();
    if (actuel.etat.pension) throw Error('Base déjà utilisée. Import annulé.');
    await importer(requete, copie, true);
  }
  const retour = await exporter(requete);
  if (action === 'sauver') {
    fs.writeFileSync('donnees/distance-' + Date.now() + '.json', JSON.stringify(retour), { flag: 'wx' });
  } else {
    // Les essais de connexion changent indépendamment des dossiers de la pension.
    delete retour.etat.essais;
    delete copie.etat.essais;
    try { assert.deepEqual(retour, copie); } catch { throw Error('Différence dans la sauvegarde'); }
    console.log('Données identiques, pièces vérifiées :', noms.length);
  }
  console.log('Archives', (await (await requete('/api/archives')).json()).fiches.length);
  await requete('/equipe');
} finally {
  await requete('/api/deconnexion', {});
}
