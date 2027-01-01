const temporaires = new Set([
  'rate_limit_exceeded', 'slow_down', 'server_overloaded', 'server_is_overloaded', 'server_error', 'internal_error',
  'flex_unavailable', 'connection_failed', 'request_timeout', 'service_unavailable',
  'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN',
]);

export function codeErreur(e) {
  return e.turn?.error?.code ?? e.error?.code ?? e.code ?? e.cause?.code ?? e.error?.type;
}

function temporaire(e) {
  if ([400, 401, 403, 404, 410].includes(e.status)) return false;
  const code = codeErreur(e);
  if (code) return temporaires.has(code);
  return e.status === 429 || e.status === 408 || e.status >= 500 ||
    ['APIConnectionError', 'APIConnectionTimeoutError'].includes(e.name);
}

function delai(e, essai) {
  const valeur = e.headers?.get?.('retry-after') ?? e.headers?.['retry-after'] ?? e.headers?.['Retry-After'];
  if (valeur != null) {
    if (Number(valeur) >= 0) return Number(valeur) * 1000;
    const date = Date.parse(valeur);
    if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  }
  return 500 * 2 ** essai;
}

export async function avecReprises(action, { autorise, publier, signal } = {}) {
  const fin = Date.now() + 180_000;
  for (let essai = 0; ; essai++) {
    try {
      return await action();
    } catch (e) {
      const attente = delai(e, essai);
      if (essai >= 2 || !temporaire(e) || signal?.aborted || Date.now() + attente >= fin ||
          (autorise && !autorise(e))) throw e;
      publier?.({ type: 'attente' });
      await new Promise(resolve => setTimeout(resolve, attente));
      if (signal?.aborted) throw e;
    }
  }
}
