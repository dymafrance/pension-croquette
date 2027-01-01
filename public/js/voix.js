export function installerMicro(fenetre, famille, api, actualiser) {
  const bouton = fenetre.querySelector('.bulle-appel');
  const statut = fenetre.querySelector('.bulle-statut');
  const audio = fenetre.querySelector('audio');
  const indisponible = 'La voix est indisponible. Vous pouvez écrire ici.';
  let appel;
  let pret = false;

  function prevenir(id) {
    const corps = JSON.stringify({ famille, id });
    const url = '/api/voix/fin';
    if (!navigator.sendBeacon?.(url, new Blob([corps], { type: 'application/json' }))) {
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corps, keepalive: true }).catch(() => {});
    }
  }

  function arreter(raison = 'Appel terminé. Vous pouvez continuer par écrit.') {
    const actif = appel;
    if (!actif) return;
    appel = null;
    clearTimeout(actif.delai);
    actif.annulation.abort();
    actif.micro?.getTracks().forEach(piste => piste.stop());
    actif.connexion?.close();
    audio.pause();
    audio.srcObject = null;
    audio.hidden = true;
    if (actif.id) prevenir(actif.id);
    bouton.textContent = 'Parler à Croquette';
    bouton.disabled = !pret;
    bouton.classList.remove('en-ligne');
    statut.textContent = raison;
  }

  async function suivre(actif) {
    if (appel !== actif) return;
    try {
      const etat = await api('/api/support/ouverture', {
        method: 'POST', body: { famille, appel: actif.id }, signal: AbortSignal.timeout(6000),
      });
      if (appel !== actif) return;
      actualiser(etat);
      if (!etat.actif) return arreter();
      actif.delai = setTimeout(() => suivre(actif), 600);
    } catch {
      if (appel === actif) arreter(indisponible);
    }
  }

  bouton.onclick = async () => {
    if (appel) return arreter();
    if (!pret || !navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      statut.textContent = indisponible;
      return;
    }
    const actif = appel = { annulation: new AbortController() };
    bouton.textContent = 'Raccrocher';
    bouton.classList.add('en-ligne');
    statut.textContent = 'Autorisez le micro pour parler.';
    try {
      const micro = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
      if (appel !== actif) return micro.getTracks().forEach(piste => piste.stop());
      actif.micro = micro;
      statut.textContent = 'Connexion à Croquette…';
      const pc = actif.connexion = new RTCPeerConnection();
      for (const piste of micro.getAudioTracks()) {
        pc.addTrack(piste, micro);
        piste.onended = () => { if (appel === actif) arreter(); };
      }
      pc.ontrack = ({ track }) => {
        if (appel !== actif) return;
        audio.srcObject = new MediaStream([track]);
        audio.play().catch(() => { if (appel === actif) audio.hidden = false; });
      };
      pc.onconnectionstatechange = () => {
        if (appel !== actif) return;
        if (pc.connectionState === 'connected') statut.textContent = 'Micro actif · Parlez à Croquette';
        if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) arreter();
      };
      // Le serveur seul peut envoyer des commandes à la voix.
      const evenements = pc.createDataChannel('oai-events');
      evenements.onmessage = ({ data }) => {
        if (appel === actif && JSON.parse(data).type === 'session.closed') arreter();
      };
      await pc.setLocalDescription(await pc.createOffer());
      if (appel !== actif) return;
      const { id, sdp } = await api('/api/voix', {
        method: 'POST', body: { famille, sdp: pc.localDescription.sdp }, signal: AbortSignal.any([actif.annulation.signal, AbortSignal.timeout(20000)]),
      });
      if (appel !== actif) return prevenir(id);
      actif.id = id;
      await pc.setRemoteDescription({ type: 'answer', sdp });
      suivre(actif);
    } catch (erreur) {
      if (appel === actif) arreter(erreur.statut === 429 ? 'Limite d’appels atteinte. Appelez la pension au 01 99 00 12 34.'
        : actif.micro ? indisponible : 'Micro inaccessible. Autorisez-le dans votre navigateur ou écrivez ici.');
    }
  };
  const quitter = () => arreter();
  window.addEventListener('pagehide', quitter);
  return {
    arreter,
    disponible(valeur) {
      pret = valeur;
      bouton.disabled = !appel && !pret;
    },
    retirer() {
      arreter();
      window.removeEventListener('pagehide', quitter);
    },
  };
}
