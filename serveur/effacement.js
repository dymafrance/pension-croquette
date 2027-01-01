import { aujourdhui, lire, ecrire } from './donnees.js';
import { retirerPiece } from './stockage.js';

export const filDe = c => c.famille ?? 'visiteur:' + c.navigateur;
const pieces = c => c.messages.flatMap(m => [m.photo, m.pdf].filter(Boolean));
export const sessionDe = c => c.importe ? null : 'session' in c ? c.session : c.id;

export function suiviFil(copie, fil) {
  const reserve = lire().budgetsEffaces?.[fil];
  const limite = copie?.limiteCroquette ?? (reserve?.jour === aujourdhui() ? reserve.reste : undefined);
  return { limite, depense: copie?.depense, sansHistorique: copie?.sansHistorique };
}

export function noterSession(copie, session, suivi) {
  const avant = sessionDe(copie);
  if (session !== undefined && session !== avant) {
    if (avant) {
      (copie.anciennesSessions ??= []).push(avant);
    }
    copie.session = session;
  }
  copie.depense = suivi.depense;
  copie.sansHistorique = suivi.sansHistorique;
}

function effacer(etat, copie, jour) {
  const autres = etat.conversations.filter(c => c !== copie);
  const gardees = new Set(autres.flatMap(pieces));
  for (const nom of pieces(copie)) if (!gardees.has(nom)) retirerPiece(nom);
  etat.conversations = autres;
  const sessions = [...new Set([...(copie.anciennesSessions ?? []), sessionDe(copie)].filter(Boolean))];
  if (sessions.length) (etat.effacements ??= []).push({ jour, famille: copie.famille ?? null, sessions });
  for (const a of etat.accords.filter(a => a.conversation === copie.id)) {
    a.famille = copie.famille;
    const i = a.demande.indexOf(' — ');
    a.demande = (i < 0 ? '' : a.demande.slice(0, i) + ' — ') + 'conversation effacée';
  }
  if (!copie.famille && !copie.navigateur) return;
  const fil = filDe(copie);
  const date = c => c.messages.findLast(m => !m.decision)?.date ?? '';
  const voisins = autres.filter(c => filDe(c) === fil);
  if (voisins.some(c => date(c) > date(copie)) || etat.filsFermes?.includes(copie.id)) return;
  // Ne jamais réactiver un fil plus ancien d'un autre appareil.
  if (voisins.length) etat.filsFermes = [...new Set([...(etat.filsFermes ?? []), ...voisins.map(c => c.id)])];
  const actif = date(copie) && aujourdhui(new Date(date(copie))) === jour;
  if (actif || copie.depense?.jour === jour || copie.jourBlocage === jour) {
    const cout = copie.depense?.jour === jour ? copie.depense.centimes : 0;
    const reste = Math.max(0, (copie.limiteCroquette ?? 10) - cout - (sessions.length ? 1 : 0));
    (etat.budgetsEffaces ??= {})[fil] = { jour, reste };
  }
}

export function effacerConversation(id) {
  const etat = lire();
  const copie = etat.conversations.find(c => c.id === id);
  if (!copie) return false;
  effacer(etat, copie, aujourdhui());
  ecrire(etat);
  return true;
}

export function passage(occupe) {
  const etat = lire();
  const jour = aujourdhui();
  if (!etat.pension || etat.dernierNettoyage === jour) return;
  for (const [fil, budget] of Object.entries(etat.budgetsEffaces ?? {}))
    if (budget.jour !== jour) delete etat.budgetsEffaces[fil];
  const seuil = Date.now() - 30 * 86400000;
  for (const c of etat.conversations) {
    if (c.effacementAuto !== true || !c.messages.length || occupe(filDe(c))) continue;
    if (c.messages.every(m => Date.parse(m.date) <= seuil)) effacer(etat, c, jour);
  }
  etat.dernierNettoyage = jour;
  ecrire(etat);
}
