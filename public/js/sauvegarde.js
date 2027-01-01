const url = '/api/equipe/sauvegarde';
export async function exporter(requete) {
  const { version, etat, noms } = await (await requete(url)).json();
  const fichiers = {};
  for (const nom of noms) {
    const r = await requete(url + '/piece?nom=' + encodeURIComponent(nom));
    fichiers[nom] = new Uint8Array(await r.arrayBuffer()).toBase64();
  }
  return { version, etat, fichiers };
}

export async function importer(requete, { version, etat, fichiers }, initial = false) {
  const pieces = {};
  for (const [nom, contenu] of Object.entries(fichiers)) {
    const r = await requete(url + '/piece', { contenu });
    const { id } = await r.json();
    const somme = await crypto.subtle.digest('SHA-256', Uint8Array.fromBase64(contenu));
    if (new Uint8Array(somme).toHex() !== id) throw new Error('Transfert incomplet');
    pieces[nom] = id;
  }
  await requete(url, { version, etat, pieces, initial });
}

if (typeof document !== 'undefined') {
  const suivi = document.querySelector('#suivi-copie');
  async function requete(route, corps) {
    const r = await fetch(route, corps ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps),
    } : {});
    if (!r.ok) throw new Error('Échec de la sauvegarde');
    return r;
  }
  document.querySelector('#sauver').onclick = async () => {
    suivi.textContent = 'Copie en cours…';
    try {
      const copie = await exporter(requete);
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(new Blob([JSON.stringify(copie)], { type: 'application/json' }));
      lien.download = 'pension-' + new Date().toISOString().slice(0, 10) + '.json';
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
      suivi.textContent = 'Sauvegarde prête.';
    } catch { suivi.textContent = 'Sauvegarde impossible. Vérifiez votre connexion.'; }
  };
  document.querySelector('#restauration').hidden = location.protocol !== 'https:' && location.port !== '8787';
  document.querySelector('#restaurer').onchange = async e => {
    const fichier = e.target.files[0];
    if (!fichier || !confirm('Remplacer toutes les données par cette sauvegarde et fermer les autres sessions ?')) return;
    suivi.textContent = 'Restauration en cours…';
    try {
      await importer(requete, JSON.parse(await fichier.text()));
      location.reload();
    } catch { suivi.textContent = 'Restauration impossible. Vérifiez le fichier et votre connexion.'; }
  };
}
