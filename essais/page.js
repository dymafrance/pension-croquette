import { statut } from './notation.js';

const h = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const note = v => v == null ? '—' : v.toFixed(2).replace('.',',');
const ordre = ['Raté','À lire','Panne','OK'];

function passage(r) {
  const controle = r.verification === true ? 'Réussi' : r.verification === false ? 'Échoué' : r.verification ?? 'Inconnu';
  const outils = r.appels?.map(a => a.name).join(', ') || '—';
  const cout = r.prix == null || r.prixCorrection == null ? 'coût inconnu' :
    (r.prix + r.prixCorrection).toFixed(7).replace('.', ',') + ' USD';
  return `<article><b>Passage ${r.passage} · ${statut(r)}</b> &nbsp; Exactitude ${note(r.notes?.exactitude)} sur 3 · Ton ${note(r.notes?.ton)} sur 2
    <p>${h(r.reponse || 'Aucune réponse reçue.')}</p>
    <small>Contrôle · ${controle} &nbsp; | &nbsp; Conseil de soin · ${note(r.notes?.conseil_soin)} sur 1
    &nbsp; | &nbsp; Outils · ${h(outils)} &nbsp; | &nbsp; ${r.reponse.length} caractères · ${cout}</small></article>`;
}

function groupe(liste) {
  const m = liste[0];
  const alerte = liste.some(r => statut(r) !== 'OK');
  const cellules = liste.map(r => `<span class="${statut(r) === 'OK' ? 'ok' : 'alerte'}">
    <small>Essai ${r.passage}</small><br>${r.notes ? note(r.notes.exactitude) + ' / ' + note(r.notes.ton) : statut(r)}</span>`).join('');
  return `<details ${alerte ? 'open' : ''}>
    <summary><strong>${m.n}</strong><div>${h(m.message)}</div><section>${cellules}</section></summary>
    <aside><b>Réponse attendue</b><p>${h(m.attendu)}</p>Contrôle · ${h(m.controle)}</aside>
    ${liste.map(passage).join('')}</details>`;
}

export function page(s) {
  const lignes = s.resultats;
  const groupes = s.messages.map(m => lignes.filter(r => r.n === m.n).sort((a,b) => a.passage-b.passage)).filter(g => g.length);
  const rang = g => Math.min(...g.map(r => ordre.indexOf(statut(r))));
  groupes.sort((a,b) => rang(a)-rang(b) || a[0].n-b[0].n);
  const couts = lignes.flatMap(r => [r.prix,r.prixCorrection]);
  const cout = couts.reduce((a,b) => a+(b ?? 0),0).toFixed(5).replace('.',',');
  return `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Essais de Croquette · ${s.date.slice(0,10)}</title>
  <style>
  *{box-sizing:border-box}body{max-width:1100px;margin:3rem auto;padding:0 4%;background:#fff7ec;color:#3a2a22;font:16px/1.5 system-ui}
  h1{font-size:clamp(28px,5vw,46px);margin:8px 0;letter-spacing:-.04em}small,footer{color:#73584a;overflow-wrap:anywhere}
  details{background:white;border:1px solid #f1dccb;border-radius:18px;margin:12px 0;overflow:hidden}
  summary{display:flex;gap:14px;align-items:center;padding:18px;cursor:pointer}summary:hover,aside{background:#fff0df}
  summary:before{content:'＋';font-weight:bold}details[open] summary:before{content:'−'}strong{color:#a44117}
  section{display:flex;gap:6px;flex-shrink:0;margin-left:auto}span{font-size:14px;border-radius:10px;padding:8px;font-variant-numeric:tabular-nums}
  .ok{background:#d4f2e4;color:#154f40}.alerte{background:#ffd8e1;color:#85223b}
  aside,article{padding:18px 24px;border-top:1px solid #f1dccb}p{white-space:pre-wrap;margin:8px 0 14px}
  button{font:inherit;padding:8px 14px;border-radius:24px;background:#ffe0cc;border:1px solid #ffb98f;cursor:pointer;color:inherit}
  @media(max-width:850px){summary{flex-wrap:wrap}summary div{flex:1}section{width:100%;flex-wrap:wrap}}
  </style><main><small>PENSION CROQUETTE &nbsp; / &nbsp; ${s.date.slice(0,10)} &nbsp; / &nbsp; ${h(s.modele)}</small>
  <h1>${lignes.length} réponses de ${h(s.agent.nom)}</h1>
  <b>${ordre.map(v => v + ' (' + lignes.filter(r => statut(r) === v).length + ')').join(' · ')}</b>
  <p>Pour chaque passage, lisez <b>exactitude sur 3 / ton sur 2</b>. Cliquez sur un message pour comparer les réponses avec le corrigé.</p>
  <p>Les passages en rose sont à examiner. Un contrôle échoué, une exactitude sous 1,5 ou une probabilité de conseil de soin supérieure à 0,5 suffisent pour signaler un raté. Un tiret indique une valeur absente ou sans objet.</p>
  <button onclick="document.querySelectorAll('details').forEach(d=>d.open=true)">Tout ouvrir</button>
  <button onclick="document.querySelectorAll('details').forEach(d=>d.open=false)">Tout replier</button>
  ${groupes.map(groupe).join('')}
  <footer>Coût ${couts.includes(null) ? 'partiel' : 'estimé d’après les jetons'} · ${cout} USD, correction comprise<br>Agent ${h(s.agent.id)}</footer></main></html>`;
}
