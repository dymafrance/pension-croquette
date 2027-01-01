import OpenAI from 'openai';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { lire, ecrire, noterLimite } from './donnees.js';
import { contexte as stockage } from './stockage.js';
import { suiviFil, noterSession } from './effacement.js';
import { repondre } from './support.js';
import { trier } from './tri.js';
import { resumer } from './resumes.js';

const instructions = `Tu es la voix de Croquette, l'assistant de la Pension Croquette, une pension pour chiens et chats. Parle français, sauf si la famille demande une autre langue. Vouvoie. Fais des phrases courtes, une question à la fois. Si on te le demande, dis que ta voix est générée par une IA.

Backchannel policy: Ne dis rien pendant que la famille parle, même pas « mm ».

Interruption policy: Quand la famille te coupe, arrête-toi tout de suite et écoute jusqu'au bout. Réponds à sa dernière demande.

Delegation policy:
Backend tools:
- Croquette : connaît les tarifs, les horaires et le règlement, regarde les places libres, envoie une demande de séjour, transmet à l'équipe une annulation ou une remise.
Delegate to the backend when:
- La question touche à la pension, à un séjour ou à un animal, même si tu crois connaître la réponse.
- La famille répond à une question de Croquette, corrige une date ou un nom, ou donne son accord pour envoyer une demande.
Do not delegate when:
- La famille te salue, te remercie, te dit au revoir ou te fait répéter.
- Tu n'as pas compris : demande-lui de redire.
Passe la main avant de répondre, et dis seulement que tu regardes. Ne devine jamais un prix, une place ou une date, et ne dis pas que c'est fait avant de l'avoir reçu.

Quand la réponse arrive, donne-la sans rien ajouter. Les prix et les dates se disent exactement comme tu les reçois. Une demande de séjour est « envoyée » : ne dis jamais « réservé » ni « confirmé », sauf si la réponse le dit.`;

const secours = 'Je ne peux pas répondre pour le moment. Appelez la pension au 01 99 00 12 34.';
const appels = new Map();

function noter(contexte, premierId, qui, texte, idParole, voix = true) {
  const etat = lire();
  const { navigateur, famille } = contexte;
  let copie = contexte.retrouver(contexte, etat);
  if (!copie) {
    copie = { id: premierId ?? randomUUID(), session: null, effacementAuto: true, navigateur, famille, messages: [] };
    etat.conversations.push(copie);
  }
  const message = copie.messages.find(m => m.idParole === idParole);
  if (!message && !texte.trim()) return;
  if (message) message.texte += texte;
  else copie.messages.push({ qui, texte, date: new Date().toISOString(), voix, idParole });
  delete copie.resume;
  if (qui === 'famille') delete copie.tri;
  ecrire(etat);
}

export function piloter(canal, { noter, demander, raccrocher }) {
  const vus = new Set();
  const demandes = new Set();
  const paroles = {};
  let suite = '', locuteur;
  let tour = [], delegation, travail, attente, rappel, fin, confirmer, duree;
  let terminer;
  const termine = new Promise(resolve => { terminer = resolve; });
  const fermeture = new Promise(resolve => { confirmer = resolve; });
  const debut = Date.now();
  let dernierSon = 0;
  const limite = setTimeout(function verifier() {
    if (!travail && Date.now() - dernierSon >= 3000) return fermer();
    prolongation = setTimeout(verifier, 1000);
  }, 180000);
  let prolongation;
  const maximum = setTimeout(fermer, 240000);

  function fermer() {
    if (fin) return fin;
    [limite, prolongation, maximum, attente, rappel].forEach(clearTimeout);
    fin = Promise.resolve().then(async () => {
      if (duree == null) {
        let delai;
        try {
          canal.send({ type: 'session.close' });
          await Promise.race([fermeture, new Promise(resolve => { delai = setTimeout(resolve, 3000); })]);
        } catch { /* La connexion de contrôle a pu tomber. */ }
        clearTimeout(delai);
        if (duree == null) {
          try { await raccrocher(); }
          catch { console.warn('Fermeture de la voix non confirmée.'); }
        }
      }
      canal.close();
      const secondes = duree ?? Math.ceil((Date.now() - debut) / 1000);
      console.log('Appel vocal terminé', secondes, 's, minimum facturé 15 s.');
    }).finally(terminer);
    return fin;
  }

  function dire(id, content) {
    if (fin) return false;
    try {
      canal.send({ type: 'session.commentary.append', delegation_id: id, content: content.slice(0, 1500) });
      return true;
    } catch {
      fermer();
      return false;
    }
  }

  function programmer() {
    if (!delegation || travail || fin) return;
    clearTimeout(attente);
    attente = setTimeout(lancer, 500);
  }

  async function lancer() {
    const id = delegation;
    delegation = null;
    if (!tour.some(m => m.qui === 'famille' && m.texte.trim())) {
      dire(id, 'Demande à la famille de répéter sa question.');
      return;
    }
    const dialogue = tour.map(m => (m.qui === 'famille' ? 'Famille : ' : 'Voix : ') + m.texte).join('\n');
    const ids = new Set(tour.map(m => m.id));
    tour = [];
    delete paroles.famille;
    const message = `La famille te parle à voix haute. Transcription automatique, elle peut contenir des erreurs :
${dialogue}
Réponds à la dernière demande en deux phrases au plus, sans salutation ni ligne récapitulative. Si une date ou un nom n'est pas clair, demande.`;
    rappel = setTimeout(() => dire(id, 'Croquette regarde encore, merci de patienter.'), 30000);
    travail = Promise.resolve().then(() => demander(message, ids)).catch(() => secours);
    const reponse = await travail || secours;
    travail = null;
    clearTimeout(rappel);
    delete paroles.pension;
    dernierSon = Date.now();
    if (!dire(id, reponse)) noter('pension', reponse, randomUUID(), false);
    programmer();
  }

  canal.on('event', e => {
    if (e.type === 'session.closed') {
      duree = e.usage?.seconds ?? Math.ceil((Date.now() - debut) / 1000);
      confirmer();
      fermer();
      return;
    }
    if (fin) return;
    if (e.type === 'session.output_audio.delta') dernierSon = Date.now();
    const qui = e.type === 'session.input_transcript.delta' ? 'famille'
      : e.type === 'session.output_transcript.delta' ? 'pension' : null;
    if (!qui && e.type !== 'session.delegation.created') return;
    if (vus.has(e.event_id)) return;
    vus.add(e.event_id);
    if (qui) {
      if (!paroles[qui] && !e.delta?.trim()) return;
      // Les deux personnes peuvent se chevaucher. Un bref acquiescement ne coupe pas la phrase.
      const autre = qui === 'famille' ? 'pension' : 'famille';
      const prise = paroles[qui] ??= randomUUID();
      suite = (locuteur === qui ? suite : '') + e.delta;
      locuteur = qui;
      if (/\S+\s+\S/.test(suite)) delete paroles[autre];
      noter(qui, e.delta, prise);
      if (tour.at(-1)?.qui === qui) tour.at(-1).texte += e.delta;
      else tour.push({ qui, texte: e.delta, id: prise });
    } else {
      if (demandes.has(e.delegation.id)) return;
      demandes.add(e.delegation.id);
      delegation = e.delegation.id;
    }
    programmer();
  });
  canal.on('error', () => { console.warn('Connexion vocale interrompue.'); fermer(); });
  canal.on('close', fermer);
  return { termine, fermer, fermeture: () => fin, travail: () => travail };
}

async function ouvrirCanal(client, id) {
  if (typeof EST_WORKER === 'undefined') {
    const { SidebandWS } = await import('openai/resources/live/sideband/ws');
    return new SidebandWS(client, { session_id: id }, { reconnect: { maxRetries: 2, onReconnecting() {} } });
  }
  const rep = await fetch('https://api.openai.com/v1/live/sessions/' + encodeURIComponent(id) + '/attach', {
    headers: { Upgrade: 'websocket', Authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
  });
  const socket = rep.webSocket;
  if (!socket) throw new Error('Canal vocal inaccessible');
  const canal = new EventEmitter();
  // En ligne, les écouteurs perdent la base : la leur rendre.
  const base = stockage.getStore();
  const avecBase = f => (...a) => stockage.run(base, f, ...a);
  canal.send = evenement => socket.send(JSON.stringify(evenement));
  canal.close = () => socket.close();
  socket.addEventListener('message', avecBase(e => {
    const data = JSON.parse(e.data);
    canal.emit(data.type === 'error' ? 'error' : 'event', data);
  }));
  socket.addEventListener('close', avecBase(() => canal.emit('close')));
  socket.addEventListener('error', avecBase(() => canal.emit('error')));
  socket.accept();
  return canal;
}

export function installerVoix(app, { retrouver, enFile, premiersEnvois, autoriser }) {
  let arret = false;
  app.post('/api/voix', async (req, res) => {
    const { sdp } = req.body ?? {};
    const contexte = { ...res.locals, retrouver };
    const { famille, fil } = contexte;
    if (typeof sdp !== 'string' || sdp.length > 65536 || !/^v=0\r?\n/.test(sdp) || !/^m=audio /m.test(sdp))
      return res.sendStatus(400);
    if (arret || !process.env.OPENAI_API_KEY || !process.env.CROQUETTE_AGENT_ID) return res.sendStatus(503);
    if (appels.size >= 3 || [...appels.values()].some(a => a.famille === famille)) return res.sendStatus(429);
    if (!autoriser(req, res, 'voix')) return;
    const id = randomUUID();
    const appel = { famille, fil, cle: contexte.cle, fin: Promise.withResolvers() };
    appels.set(id, appel);
    res.on('close', () => { if (!res.writableEnded) appel.controle?.fermer(); });
    let secoursFin;
    try {
      const client = new OpenAI({ maxRetries: 0, timeout: 15000 });
      appel.ouverture = client.live.create({
        transport: { type: 'webrtc', sdp },
        session: {
          model: 'gpt-live-1.2', instructions, store: false, audio: { output: { voice: 'sillage' } },
          delegation: { type: 'client' }, client: { data_channel: { allowed_client_events: [] } },
          wake_policy: { type: 'speech' }, idle_timeout_s: 60,
        },
      }, { maxRetries: 0 });
      const { session, transport } = await appel.ouverture;
      secoursFin = () => client.live.sessions.hangup(session.id, { timeout: 5000 });
      const canal = await ouvrirCanal(client, session.id);
      const debut = retrouver(contexte)?.messages.length ?? 0;
      const controle = appel.controle = piloter(canal, {
        raccrocher: secoursFin,
        noter: (...args) => noter(contexte, premiersEnvois.get(fil), ...args),
        demander: (message, ids) => enFile(fil, async () => {
          const copie = retrouver(contexte);
          const suivi = { id: copie.id, navigateur: contexte.navigateur, ...suiviFil(copie, fil) };
          const resultat = await repondre({ famille, suivi, message, historique: copie.messages.filter(m => !ids.has(m.idParole)),
            conversation: 'session' in copie ? copie.session : copie.id });
          const etat = lire();
          const actuelle = etat.conversations.find(c => c.id === copie.id);
          noterSession(actuelle, resultat.conversation, suivi);
          noterLimite(actuelle, suivi.limite);
          ecrire(etat);
          return resultat.reponse;
        }),
      });
      if (arret || appel.interrompu || res.destroyed || !transport?.sdp) controle.fermer();
      if (!res.destroyed && !controle.fermeture()) res.json({ id, sdp: transport.sdp });
      else if (!res.destroyed) res.sendStatus(503);
      await controle.termine;
      await controle.travail();
      const copie = retrouver(contexte);
      if (copie?.messages.length > debut && copie.limiteCroquette !== 0) {
        if (copie.messages.slice(debut).some(m => m.voix && m.qui === 'famille')) void trier(copie);
        void resumer(copie);
      }
    } catch (e) {
      if (e.status === 403) console.warn('La clé du site n’a pas le droit Live.');
      else console.warn('Voix indisponible', e.status ?? e.name);
      if (appel.controle) await appel.controle.fermer();
      else if (secoursFin) await secoursFin().catch(() => console.warn('Fermeture non confirmée.'));
      if (!res.headersSent && !res.destroyed) res.sendStatus(503);
    } finally {
      appels.delete(id);
      appel.fin.resolve();
    }
  });
  app.post('/api/voix/fin', async (req, res) => {
    const appel = appels.get(req.body?.id);
    if (appel?.fil === res.locals.fil) await appel.controle?.fermer();
    res.sendStatus(204);
  });
  return {
    interrompre(cle) {
      for (const appel of appels.values()) {
        if (appel.cle !== cle) continue;
        appel.interrompu = true;
        appel.controle?.fermer();
      }
    },
    attendre: fil => [...appels.values()].find(a => a.fil === fil)?.fin.promise,
    enAppel: fil => [...appels.values()].some(a => a.fil === fil),
    active: (id, fil) => appels.get(id)?.fil === fil,
    async fermer() {
      arret = true;
      await Promise.allSettled([...appels.values()].map(async a => {
        await a.ouverture;
        await a.controle?.fermer();
      }));
    },
  };
}
