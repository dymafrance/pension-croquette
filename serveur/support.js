import { transmissible } from './filtre.js';
import OpenAI from 'openai';
import { avecReprises, codeErreur } from './reprises.js';
import { outilsSession } from './memoire.js';
import { outilsPlanning } from './outils.js';
import { aujourdhui } from './donnees.js';
import { consigneCarnet, photoCarnet, presenterCarnet, illisible } from './carnet.js';

const secours = "Désolé, je ne peux pas vous répondre pour le moment. Vous pouvez joindre Léa ou Malik au 01 99 00 12 34.";
const plafond = 10; // Centimes de dollar pour tout le fil, reprises comprises.

function appeler(suivi, raison = 'session_budget_exceeded') {
  if (suivi.limite) console.warn('Croquette arrêtée', raison);
  suivi.limite = 0;
  return { branche: true, conversation: suivi.session, reponse: secours };
}

function relever(suivi, session) {
  const centimes = session?.spend_control?.consumed;
  if (Number.isFinite(centimes)) suivi.depense = { jour: aujourdhui(), centimes };
}

function epuise(session, limite) {
  const { limit, consumed } = session?.spend_control ?? {};
  return session?.status === 'budget_reached' || session?.error === 'session_budget_exceeded' ||
    (consumed != null && consumed >= Math.min(limit ?? plafond, limite));
}

function erreurBudget(info) {
  return [info.code, info.error?.code, info.turn?.error?.code].includes('session_budget_exceeded');
}

export async function ouvrir(copie) {
  const suffixe = copie?.famille ? '?famille=' + encodeURIComponent(copie.famille) : '';
  const messages = (copie?.messages ?? []).map(({ qui, texte, date, photo, decision, voix, idParole }, index) => ({
    qui, texte, date, decision, voix, idParole, photo: photo ? `/api/support/photo/${index}${suffixe}` : undefined,
  }));
  return { branche: true, conversation: copie?.id ?? null, messages };
}

function texteSimple(texte) {
  return texte.replace(/^\s{0,3}(?:#{1,6}|>)\s+/gm, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/(\*\*|__|~~|`+|\*|_)(.+?)\1/g, '$2').trim();
}

async function annulerTour(sessions, id) {
  if (!id) return;
  try {
    await sessions.events.create(id, { events: [{ type: 'agent.session.input.cancel' }] },
      { maxRetries: 0, timeout: 5000 });
  } catch {
    console.warn('Impossible d’interrompre la réponse de Croquette.');
  }
}

async function interroger(agents, suivi, input, options, publier, tools, toolHandlers, essai) {
  const { sessions } = agents;
  const id = suivi.session;
  const flux = id
    ? sessions.stream(id, { input, assumeIdle: true, toolHandlers }, options)
    : await sessions.create({
        agent_id: essai?.id ?? process.env.CROQUETTE_AGENT_ID,
        agent: { ...essai?.agent, tools }, toolHandlers,
        metadata: essai?.metadata,
        environment: { type: 'none' },
        spend_control: { limit: suivi.limite },
        input, stream: true,
      }, options);

  let tour, recherche = false;
  const messages = new Map();
  for await (const evenement of flux.withResultCollection()) {
    suivi.evenementRecu = true;
    relever(suivi, evenement.session);
    suivi.session ??= evenement.session?.id ?? evenement.session_id ?? evenement.turn?.session_id;
    if (evenement.type === 'agent.session.budget_reached' || erreurBudget(evenement) ||
        epuise(evenement.session, suivi.limite)) return appeler(suivi);
    if (evenement.type === 'agent.session.requires_action') {
      const actions = evenement.session?.required_actions;
      // Le SDK exécute déjà les fonctions et transmet leurs résultats.
      if (actions?.every(a => a.type === 'function_call' && Object.hasOwn(toolHandlers, a.name))) continue;
      await annulerTour(sessions, suivi.session);
      return { conversation: suivi.session, reponse: secours };
    }
    if (['error', 'agent.session.turn.failed', 'agent.session.failed'].includes(evenement.type)) {
      throw Object.assign(new Error('Échec de la réponse'), {
        code: codeErreur(evenement) ?? evenement.session?.error, echecExplicite: true,
      });
    }
    if (!publier) continue;
    const { type, item, item_id, content_index } = evenement;
    if (type === 'agent.session.turn.created' && !evenement.turn.subagent_id) tour = evenement.turn_id;
    if (!tour || evenement.turn_id !== tour) continue;
    if (type === 'agent.session.turn.item.added') {
      if (item.type === 'message' && item.phase === 'final_answer') messages.set(item.id, []);
      if (!recherche && (item.type.endsWith('_call') || item.type === 'command_execution')) {
        recherche = true;
        publier({ type: 'recherche' });
      }
    }
    // Ignorer les commentaires et corriger les morceaux manquants à la fin de chaque partie.
    const parties = messages.get(item_id);
    if (!parties) continue;
    if (type === 'agent.session.turn.output_text.delta') {
      parties[content_index] = (parties[content_index] ?? '') + evenement.delta;
      publier({ type: 'ajout', texte: evenement.delta });
    } else if (type === 'agent.session.turn.output_text.done') {
      parties[content_index] = evenement.text;
      publier({ type: 'texte', texte: texteSimple([...messages.values()].flat().join('')) });
    }
  }
  const resultat = await flux.finalResult();
  relever(suivi, resultat.session ?? resultat);
  return { conversation: resultat.session_id, reponse: texteSimple(resultat.output_text) || secours };
}

export async function repondre(params) {
  const suivi = params.suivi ?? {};
  suivi.transmis = false;
  suivi.sejourTransmis = false;
  const resultat = await dialoguer({ ...params, suivi });
  suivi.panne = resultat.reponse === secours;
  if (suivi.sejourTransmis && resultat.reponse === secours) {
    resultat.reponse = 'Votre demande de séjour a bien été transmise à l’équipe. Le séjour reste à confirmer par Léa ou Malik.';
  } else if (suivi.transmis && resultat.reponse === secours) {
    resultat.reponse = 'Votre demande a été transmise à l’équipe. Vous recevrez sa décision ici.';
  }
  return resultat;
}

async function dialoguer({ famille, conversation, message, historique = [], publier, photo, suivi, lectureSeule = false, note, essai }) {
  if (essai && conversation) throw new Error('Un essai exige une nouvelle conversation.');
  suivi.session = conversation ?? null;
  suivi.limite = Math.min(suivi.limite ?? plafond, plafond);
  if (!suivi.limite) return appeler(suivi);
  const options = { signal: AbortSignal.timeout(180_000), maxRetries: 0 };
  function entree(contexte = '') {
    if (note) return note;
    const text = contexte + `Date du jour : ${aujourdhui()}\nMessage de la famille : ${message}`;
    if (!photo) return text;
    return [{ role: 'user', content: [
      { type: 'input_text', text },
      { type: 'input_image', image_url: photo },
    ] }];
  }
  let sessions, tourEnCours = false;
  try {
    if (!process.env.OPENAI_API_KEY || !process.env.CROQUETTE_AGENT_ID) {
      return { branche: true, conversation: suivi.session, reponse: secours };
    }
    const agents = new OpenAI({ maxRetries: 0 }).beta.agents;
    sessions = agents.sessions;
    const { definitions, toolHandlers } = outilsPlanning(famille, { signal: options.signal, lectureSeule, suivi });
    const chargerOutils = async () => [
      ...(essai ? essai.agent.tools.filter(t => !['memory', 'history'].includes(t.type))
        : await outilsSession(agents, famille, options)), ...definitions,
    ];
    let activiteAvantEnvoi, remplace = false;
    async function consulter(id) {
      try {
        const session = await sessions.retrieve(id, options);
        relever(suivi, session);
        return session;
      } catch (e) {
        if (![404, 410].includes(e.status) || remplace || suivi.transmis || suivi.sejourTransmis) throw e;
        return { status: 'expired' };
      }
    }
    async function tenter(dejaLue) {
      tourEnCours = false;
      suivi.evenementRecu = false;
      const conversation = suivi.session;
      let tools;
      if (conversation) {
        let session = dejaLue ?? await consulter(conversation);
        if (epuise(session, suivi.limite)) return appeler(suivi);
        // Même revenue au repos, la session a pu traiter l'envoi pendant la coupure.
        if (session.status !== 'expired' && activiteAvantEnvoi != null && session.last_active_at !== activiteAvantEnvoi) {
          return { branche: true, conversation, reponse: secours };
        }
        suivi.limite = Math.min(suivi.limite, session.spend_control?.limit ?? plafond);
        if (['failed', 'expired'].includes(session.status)) {
          if (remplace || suivi.transmis || suivi.sejourTransmis) return { conversation, reponse: secours };
          remplace = true;
          if (session.status === 'expired') suivi.sansHistorique = true;
          if (note && !suivi.sansHistorique) return { conversation, reponse: secours };
          // Le relevé est arrondi vers le bas. Réserver le centime entamé.
          const depense = session.spend_control?.consumed ??
            (session.status === 'expired' ? (suivi.depense?.jour === aujourdhui() ? suivi.depense.centimes : 0) : null);
          if (depense == null || depense + 1 >= suivi.limite) return appeler(suivi);
          suivi.limite -= depense + 1;
          suivi.depense = undefined;
          activiteAvantEnvoi = undefined;
          suivi.session = null;
        } else {
          if (session.status !== 'idle') return { branche: true, conversation, reponse: secours };
          const anciens = session.agent?.tools ?? [];
          const actualiser = definitions.some(d => !anciens.some(t =>
            t.type === 'function' && t.name === d.name && t.description === d.description));
          const limiter = session.spend_control?.limit !== suivi.limite;
          if (actualiser || limiter) {
            const changements = {};
            if (actualiser) changements.agent = { tools: await chargerOutils() };
            if (limiter) changements.spend_control = { limit: suivi.limite };
            await sessions.update(conversation, changements, options);
          }
          if (limiter) {
            session = await consulter(conversation);
            if (session.status === 'expired') return tenter(session);
            if (epuise(session, suivi.limite) || session.spend_control?.limit !== suivi.limite) return appeler(suivi);
            if (session.status !== 'idle') return { branche: true, conversation, reponse: secours };
          }
          activiteAvantEnvoi = session.last_active_at;
        }
      }

      // Une session expirée ou disparue ne reçoit jamais les anciens messages.
      const precedents = suivi.session || suivi.sansHistorique ? [] : historique.filter(transmissible);
      const contexte = precedents.length
        ? 'Échanges précédents :\n' + precedents.map(m => m.qui + ' : ' + m.texte).join('\n') + '\n\n'
        : '';
      if (!suivi.session) tools = await chargerOutils();
      tourEnCours = true;
      const resultat = await interroger(agents, suivi, entree(contexte), options, publier, tools, toolHandlers, essai);
      suivi.session = resultat.conversation;
      return { branche: true, ...resultat };
    }

    return await avecReprises(tenter, {
      signal: options.signal, publier,
      autorise(erreur) {
        if (remplace || essai || suivi.transmis || suivi.sejourTransmis) return false;
        if (!tourEnCours) return true;
        suivi.session ??= erreur.session_id ?? null;
        // Sans identifiant, seule une ouverture explicitement refusée est sûre à rejouer.
        if (!suivi.session) return erreur.status === 429 && !suivi.evenementRecu;
        // Après le début du flux, une coupure ne prouve pas l'échec du tour.
        if (erreur.echecExplicite) {
          activiteAvantEnvoi = undefined;
          return true;
        }
        return !suivi.evenementRecu && !!erreur.status;
      },
    });
  } catch (erreur) {
    suivi.session ??= erreur.session_id ?? null;
    if (tourEnCours && options.signal.aborted) await annulerTour(sessions, suivi.session);
    if (erreurBudget(erreur)) return appeler(suivi);
    if (tourEnCours && !suivi.session && !erreur.status && !erreur.echecExplicite)
      return appeler(suivi, 'ouverture_incertaine');
    console.warn('Croquette indisponible', erreur.status ?? erreur.name, codeErreur(erreur) ?? '');
  }
  return { branche: true, conversation: suivi.session, reponse: secours };
}

// Appelée quand la famille envoie une photo ou un PDF (le carnet de vaccination, par exemple).
// Le fichier est déjà enregistré par le serveur : `fichier` = { nom, type, chemin }.
export async function joindre({ famille, conversation, fichier, historique, suivi = {}, essai }) {
  suivi.session = conversation ?? null;
  if (suivi.limite === 0) {
    suivi.panne = true;
    return appeler(suivi);
  }
  if (fichier.type === 'application/pdf') {
    const reponse = "L’équipe a reçu votre PDF. Je ne peux pas le lire ici. Envoyez une photo pour que je puisse lire les dates. Léa et Malik vérifieront le carnet.";
    if (conversation) return { branche: true, conversation, reponse };
    const debut = await repondre({ famille, historique, suivi, essai, lectureSeule: true, message: "L’équipe a reçu un PDF que tu ne peux pas lire. Accuse simplement réception." });
    return suivi.limite === 0 ? debut : { ...debut, reponse };
  }
  let photo;
  try {
    photo = fichier.photo ?? await photoCarnet(fichier.chemin);
  } catch {
    return { branche: true, conversation: conversation ?? null, reponse: illisible };
  }
  // Ne jamais envoyer les données brutes de lecture dans la bulle.
  const resultat = await repondre({ famille, conversation, historique, photo, suivi, essai, lectureSeule: true, message: consigneCarnet });
  if (resultat.reponse !== secours) resultat.reponse = presenterCarnet(resultat.reponse, aujourdhui());
  return resultat;
}

// Appelée quand l'équipe accepte ou refuse une demande d'accord dans son espace.
// `accord` = { id, conversation, demande, statut }, où `statut` vaut « accepté » ou « refusé ».
export async function decider({ accord, animal, sejour, copie, suivi }) {
  const annulation = accord.geste === 'annuler';
  const accepte = accord.statut === 'accepté';
  const objet = annulation ? 'annulation' : 'remise';
  const effet = !accepte ? 'Aucune modification.' : annulation ? 'Séjour annulé.' : 'Montant à fixer à l’accueil.';
  const periode = `${animal.nom} du ${sejour.du} au ${sejour.au}`;
  const note = `Note du site : décision de l’équipe pour ${periode}. Demande de ${objet} : ${accord.statut}. ${effet} Annonce ces faits à la famille en une ou deux phrases, sans autre action. Date du jour : ${aujourdhui()}.`;
  const conversation = 'session' in copie ? copie.session : copie.id;
  if (conversation) {
    const resultat = await dialoguer({ conversation, famille: copie.famille, suivi, note, lectureSeule: true });
    if (resultat.reponse && resultat.reponse !== secours) return resultat.reponse;
  }
  return `L’équipe a ${accord.statut} votre demande ${annulation ? 'd’annulation' : 'de remise'} pour ${periode}.` +
    (accepte ? (annulation ? ' Le séjour est annulé.' : ' Le montant sera fixé à l’accueil.') : '');
}
