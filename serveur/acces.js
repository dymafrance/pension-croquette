import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { lire, ecrire } from './donnees.js';

const deriver = promisify(scrypt);
const hasard = () => randomBytes(32).toString('hex');
const empreinte = valeur => createHash('sha256').update(valeur).digest('hex');
const duree = 30 * 24 * 3600 * 1000;
const secret = () => process.env.MOT_DE_PASSE_EQUIPE;
const options = req => ({
  httpOnly: true, sameSite: 'lax', path: '/',
  secure: req.secure || process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(req.hostname),
});
const compte = (etat, id) => etat.familles.find(f => !f.cachee && f.id === id);
const refus = res => res.status(401).json({ erreur: 'Connexion nécessaire.' });

export function filVisiteur(req, res, renouveler = false) {
  const ancien = req.get('cookie')?.match(/(?:^|;\s*)croquetteFil=([a-f0-9]{64})(?:;|$)/)?.[1];
  const jeton = (!renouveler && ancien) || hasard();
  if (jeton !== ancien) res.cookie('croquetteFil', jeton, { ...options(req), path: '/api', maxAge: duree });
  return empreinte(jeton);
}

function identifier(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  if (!['GET', 'HEAD'].includes(req.method) && ['cross-site', 'same-site'].includes(req.get('sec-fetch-site'))) {
    return res.sendStatus(403);
  }
  const jeton = req.get('cookie')?.match(/(?:^|;\s*)pension=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (jeton) {
    const etat = lire();
    const cle = res.locals.cle = empreinte(jeton);
    const session = etat.sessions?.[cle];
    if (session?.fin > Date.now()) {
      if (session.famille) {
        const f = compte(etat, session.famille);
        if (f?.acces) {
          res.locals.famille = f.id;
          res.locals.nomFamille = f.nom;
        }
      } else if (secret() && session.equipe === empreinte(jeton + secret())) res.locals.equipe = true;
    }
  }
  next();
}

export function equipe(req, res, next) {
  if (res.locals.equipe) return next();
  if (res.locals.famille) return res.status(403).json({ erreur: 'Réservé à l’équipe.' });
  return refus(res);
}

async function nouveau(mot) {
  const sel = hasard();
  return { sel, hash: (await deriver(mot, sel, 64)).toString('hex') };
}

// Compter aussi les vérifications en cours pour limiter les essais simultanés.
const delai = 15 * 60 * 1000;
async function verifier(req, res, id, mot) {
  const maintenant = Date.now();
  const etat = lire();
  const essais = etat.essais ??= {};
  for (const [cle, serie] of Object.entries(essais)) if (serie.fin <= maintenant) delete essais[cle];
  const cle = JSON.stringify([req.ip, id]);
  const serie = essais[cle] ??= { nombre: 0, fin: maintenant + delai };
  if (serie.nombre >= 5) {
    res.set('Retry-After', String(Math.ceil((serie.fin - maintenant) / 1000)));
    res.status(429).json({ erreur: 'Trop d’essais. Réessayez dans quinze minutes.' });
    return false;
  }
  serie.nombre++;
  ecrire(etat);
  let ok = false;
  if (typeof mot === 'string' && mot.trim() && mot.length <= 256) {
    if (id === null) {
      ok = !!secret() && timingSafeEqual(Buffer.from(empreinte(mot)), Buffer.from(empreinte(secret())));
    } else {
      const acces = compte(lire(), id)?.acces;
      const hash = await deriver(mot, acces?.sel ?? hasard(), 64);
      ok = !!acces && timingSafeEqual(hash, Buffer.from(acces.hash, 'hex')) &&
        compte(lire(), id)?.acces?.sel === acces.sel;
    }
  }
  const actuel = lire();
  if (ok) delete actuel.essais[cle];
  else {
    if (actuel.essais?.[cle]?.nombre >= 5) actuel.essais[cle].fin = Date.now() + delai;
    res.status(401).json({ erreur: 'Identifiant ou mot de passe incorrect.' });
  }
  ecrire(actuel);
  return ok;
}

export function installerAcces(app, interrompre) {
  app.use(identifier);
  app.get('/api/session', (req, res) => {
    res.json({ equipe: !!res.locals.equipe, famille: res.locals.famille ?? null, nom: res.locals.nomFamille });
  });

  function fermer(etat, cle) {
    if (etat.sessions?.[cle]) {
      delete etat.sessions[cle];
      interrompre(cle);
    }
  }

  function connecter(req, res, etat, famille) {
    fermer(etat, res.locals.cle);
    etat.sessions ??= {};
    for (const [cle, session] of Object.entries(etat.sessions)) {
      if (session.fin <= Date.now()) fermer(etat, cle);
    }
    const jeton = hasard();
    etat.sessions[empreinte(jeton)] = {
      fin: Date.now() + duree,
      ...(famille ? { famille } : { equipe: empreinte(jeton + secret()) }),
    };
    ecrire(etat);
    res.cookie('pension', jeton, { ...options(req), maxAge: duree });
    filVisiteur(req, res, true);
    res.json({ ok: true });
  }

  app.post('/api/connexion', async (req, res) => {
    const { equipe, identifiant, motDePasse } = req.body ?? {};
    const id = equipe === true ? null : String(identifiant ?? '').trim().toLowerCase();
    if (id !== null && (!id || id.length > 100)) return refus(res);
    if (await verifier(req, res, id, motDePasse)) connecter(req, res, lire(), id);
  });

  app.post('/api/deconnexion', (req, res) => {
    const etat = lire();
    fermer(etat, res.locals.cle);
    ecrire(etat);
    res.clearCookie('pension', options(req));
    filVisiteur(req, res, true);
    res.json({ ok: true });
  });

  function remplacer(etat, f, acces) {
    f.acces = acces;
    for (const [cle, session] of Object.entries(etat.sessions ?? {})) {
      if (session.famille === f.id) fermer(etat, cle);
    }
  }

  app.post('/api/equipe/acces/:id', equipe, async (req, res) => {
    const motDePasse = randomBytes(15).toString('base64url');
    const acces = await nouveau(motDePasse);
    const etat = lire();
    const f = compte(etat, req.params.id);
    if (!f) return res.sendStatus(404);
    remplacer(etat, f, acces);
    ecrire(etat);
    res.json({ identifiant: f.id, motDePasse });
  });

  app.post('/api/mot-de-passe', async (req, res) => {
    const id = res.locals.famille;
    if (!id) return refus(res);
    const { actuel, nouveauMot } = req.body ?? {};
    if (typeof nouveauMot !== 'string' || nouveauMot.trim().length < 12 || nouveauMot.length > 256)
      return res.status(400).json({ erreur: 'Choisissez entre 12 et 256 caractères.' });
    if (!await verifier(req, res, id, actuel)) return;
    const acces = await nouveau(nouveauMot);
    const etat = lire();
    if (etat.sessions?.[res.locals.cle]?.famille !== id) return refus(res);
    remplacer(etat, compte(etat, id), acces);
    connecter(req, res, etat, id);
  });
}
