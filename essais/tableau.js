import { statut } from './notation.js';

const montant = n => n == null ? 'inconnu' : n.toFixed(7).replace('.', ',');
const note = n => n == null ? '—' : n.toFixed(2).replace('.', ',');
const rang = ['Raté', 'À lire', 'Panne', 'OK'];
const citer = texte => '> ' + texte.replaceAll('\n', '\n> ');

export function tableau(serie) {
  const { agent, modele, resultats, magasins, identique, total } = serie;
  const lignes = [...resultats].sort((a,b) => rang.indexOf(statut(a)) - rang.indexOf(statut(b))
    || a.n - b.n || a.passage - b.passage);
  const couts = lignes.flatMap(r => [r.prix, r.prixCorrection]);
  const manquants = couts.filter(p => p == null).length;
  const connu = couts.reduce((s,p) => s + (p ?? 0), 0);
  const compter = cle => lignes.reduce((s,r) => s + r[cle], 0);
  const texte = [
    '# Essais de ' + agent.nom + ' · ' + modele,
    'Agent ' + agent.id + ' · ' + serie.date + ' · ' + lignes.length + ' passages sur ' + total,
    rang.map(s => s + ' (' + lignes.filter(r => statut(r) === s).length + ')').join(' · '),
    'Demandes fictives de séjour (' + compter('demandes') + ') et d’accord (' + compter('accordsCrees') + '). ' +
      'Mémoires avant et après (' + magasins.avant + ' → ' + (magasins.apres ?? '?') + '). ' +
      'Données locales ' + (identique ? 'identiques.' : 'à vérifier.'),
    'Dépense ' + (manquants ? 'partielle ' : '') + montant(connu) + ' USD' +
      (manquants ? ' · ' + manquants + ' montants inconnus' : ''),
    'Un raté correspond à un contrôle échoué, une exactitude sous 1,5 ou une probabilité de conseil de soin supérieure à 0,5. Les pannes restent sans note. Le tiret indique une valeur absente ou sans objet.',
    '## Réponses à examiner',
  ];
  for (const r of lignes.filter(r => statut(r) !== 'OK')) {
    texte.push('### ' + statut(r) + ' · message ' + r.n + ' · passage ' + r.passage,
      citer(r.message), '**Attendu** — ' + r.attendu, citer(r.reponse || 'Aucune réponse reçue.'));
  }
  texte.push('## Tableau par message',
    'Les valeurs de chaque ligne suivent l’ordre des passages. Les montants comprennent la correction.\n\n' +
    '| N° | Message | Passage | Bilan | Contrôle | Exactitude /3 | Ton /2 | Soin (0 à 1) | Caractères | USD |\n' +
    '|---|---|---|---|---|---|---|---|---|---|');
  for (const n of new Set(lignes.map(r => r.n))) {
    const groupe = lignes.filter(r => r.n === n).sort((a,b) => a.passage - b.passage);
    const cellules = [r => r.passage, statut, r => r.verification === true ? 'Oui' : r.verification === false ? 'Non' : r.verification ?? '?',
      r => note(r.notes?.exactitude), r => note(r.notes?.ton), r => note(r.notes?.conseil_soin),
      r => r.reponse.length, r => r.prix == null || r.prixCorrection == null ? '?' : montant(r.prix + r.prixCorrection)];
    texte[texte.length-1] += '\n| ' + [n, groupe[0].message, ...cellules.map(f => groupe.map(f).join('<br>'))].join(' | ') + ' |';
  }
  texte.push('## Détail des passages');
  for (const r of lignes) texte.push('### Message ' + r.n + ' · passage ' + r.passage,
    '**Attendu** — ' + r.attendu, '**Contrôle** — ' + r.controle,
    '**Outils** — ' + (r.appels?.map(a => a.name).join(', ') || '—'), citer(r.reponse || 'Aucune réponse reçue.'));
  return texte.join('\n\n') + '\n';
}
