// PWA: service worker, aviso de atualização e indicador offline.
// A instalação usa os recursos NATIVOS do navegador (menu do Chrome, ícone na barra de endereço):
// não há botão próprio e o evento beforeinstallprompt não é interceptado.
import { state } from './state.js';

const $ = id => document.getElementById(id);

// ---- Evita perder o projeto por fechar/recarregar sem querer ----
let unloadAllowed = false;
const allowUnload = () => { unloadAllowed = true; };
window.addEventListener('beforeunload', e => {
  if (unloadAllowed || !state.clips.length) return;
  e.preventDefault();
  e.returnValue = '';
});

// ---- Offline ----
function initNetwork() {
  const sync = () => { $('net-badge').hidden = navigator.onLine; };
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  sync();
  setTimeout(sync, 1000);   // reconfere após o carregamento (o estado pode atrasar ao abrir já offline)
  setInterval(sync, 3000);  // e periodicamente (barato): cobre oscilações do estado de rede
}

// ---- Service worker + atualização ----
async function initServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return; // precisa de HTTPS ou localhost
  let updating = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updating) return; // primeira instalação (clients.claim): não recarregar
    allowUnload();
    location.reload();
  });

  let reg;
  try {
    reg = await navigator.serviceWorker.register('service-worker.js', { scope: './', updateViaCache: 'none' });
  } catch (err) {
    console.warn('Service worker não registrado:', err);
    return;
  }

  const offerUpdate = worker => {
    $('update-text').textContent = state.clips.length
      ? 'Nova versão disponível. Atualizar recarrega o app e descarta o projeto aberto: exporte antes.'
      : 'Nova versão disponível.';
    $('update-banner').hidden = false;
    $('btn-update').onclick = () => { updating = true; worker.postMessage('SKIP_WAITING'); };
  };
  $('btn-update-later').addEventListener('click', () => { $('update-banner').hidden = true; });

  if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const nw = reg.installing;
    nw?.addEventListener('statechange', () => {
      if (nw.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(nw);
    });
  });

  const check = () => reg.update().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(check, 60 * 60 * 1000);
}

export function initPWA() {
  initNetwork();
  initServiceWorker();
}
