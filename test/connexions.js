import assert from 'node:assert/strict';

export const post = (url, body, cookie = '') => fetch(url, {
  method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

export async function connexion(url, body) {
  const reponse = await post(url + 'connexion', body);
  assert.equal(reponse.status, 200);
  return reponse.headers.getSetCookie().find(c => c.startsWith('pension=')).split(';')[0];
}

export async function connecterEquipe(url) {
  process.env.MOT_DE_PASSE_EQUIPE = 'uniquement-pour-les-tests';
  return connexion(url, { equipe: true, motDePasse: process.env.MOT_DE_PASSE_EQUIPE });
}

export async function acces(url, equipe, id) {
  const reponse = await post(url + 'equipe/acces/' + id, {}, equipe);
  assert.equal(reponse.status, 200);
  return reponse.json();
}
