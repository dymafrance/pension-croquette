import { DurableObject } from 'cloudflare:workers';
import { handleAsNodeRequest } from 'cloudflare:node';
import { contexte } from './serveur/stockage.js';
import page from './serveur/equipe.html';
import { app } from './server.js';
import { suivreBilan } from './serveur/bilan.js';

app.locals.pageEquipe = page;
app.listen(3000);

export class Pension extends DurableObject {
  avecStockage(action) {
    const stockage = this.ctx.storage;
    return contexte.run({
      kv: stockage.kv,
      transactionSync: stockage.transactionSync.bind(stockage),
      waitUntil: this.ctx.waitUntil.bind(this.ctx),
      reveil: date => stockage.setAlarm(date),
    }, action);
  }
  fetch(request) {
    return this.avecStockage(() => handleAsNodeRequest(3000, request));
  }
  alarm() {
    return this.avecStockage(suivreBilan);
  }
}

export default {
  fetch(request, env, ctx) {
    const chemin = new URL(request.url).pathname;
    if (!/^\/(api(?:\/|$)|equipe(?:\.html)?\/?$)/i.test(chemin)) {
      return new Response('<h1>Page introuvable</h1><a href="/">Accueil</a>', {
        status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    const pensions = ctx.exports.Pension;
    const base = env.LOCAL_CF === '1' ? pensions : pensions.jurisdiction('eu');
    return base.getByName('pension').fetch(request);
  },
};
