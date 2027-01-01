import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';

export const enLigne = typeof EST_WORKER !== 'undefined' && EST_WORKER;
export const contexte = new AsyncLocalStorage();
export const racine = enLigne ? '/' : path.dirname(fileURLToPath(new URL('../server.js', import.meta.url)));
const local = nom => path.join(racine, 'donnees', nom);
const taille = 1024 * 1024;
const base = () => contexte.getStore().kv;

export function existe(nom) {
  return enLigne ? base().get('n:' + nom) !== undefined : fs.existsSync(local(nom));
}

export function liste() {
  if (enLigne) return Array.from(base().list({ prefix: 'n:' }), ([k]) => k.slice(2));
  const noms = fs.readdirSync(local(''));
  if (existe('fichiers')) noms.push(...fs.readdirSync(local('fichiers')).map(n => 'fichiers/' + n));
  return noms;
}

export function charger(nom, encodage) {
  if (!enLigne) return fs.readFileSync(local(nom), encodage);
  const kv = base();
  const n = kv.get('n:' + nom);
  if (typeof n === 'string') return charger(n, encodage);
  if (n === undefined) throw new Error('Donnée manquante');
  const morceaux = Array.from({ length: n }, (_, i) => Buffer.from(kv.get(i + ':' + nom)));
  const data = Buffer.concat(morceaux);
  return encodage ? data.toString(encodage) : data;
}

export function ranger(nom, data) {
  if (!enLigne) {
    fs.mkdirSync(path.dirname(local(nom)), { recursive: true });
    return fs.writeFileSync(local(nom), data);
  }
  const kv = base();
  const octets = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const n = Math.ceil(octets.length / taille);
  const ancien = kv.get('n:' + nom) ?? 0;
  for (let i = 0; i < n; i++) kv.put(i + ':' + nom, octets.subarray(i * taille, (i + 1) * taille));
  for (let i = n; i < ancien; i++) kv.delete(i + ':' + nom);
  kv.put('n:' + nom, n);
}

export function retirerPiece(nom) {
  if (!/^[\p{L}\p{N}_-]+\.(jpg|jpeg|png|pdf|webp)$/iu.test(nom)) throw new Error('Nom de pièce invalide');
  const cle = 'fichiers/' + nom;
  if (!enLigne) return fs.rmSync(local(cle), { force: true });
  const kv = base();
  function retirer(key) {
    const n = kv.get('n:' + key);
    kv.delete('n:' + key);
    if (typeof n === 'string') {
      // Plusieurs fichiers restaurés peuvent partager le même bloc.
      if (n.startsWith('bloc/') && ![...kv.list({ prefix: 'n:' }).values()].includes(n)) retirer(n);
    } else {
      for (let i = 0; i < n; i++) kv.delete(i + ':' + key);
    }
  }
  retirer(cle);
}
