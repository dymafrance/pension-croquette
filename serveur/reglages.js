// Les réglages du site (clé d'API, secrets) : lus dans le fichier .env, à la racine, quand il existe.
import fs from 'node:fs';

if (typeof EST_WORKER === 'undefined') {
  const fichier = new URL('../.env', import.meta.url);
  if (fs.existsSync(fichier)) process.loadEnvFile(fichier);
}
