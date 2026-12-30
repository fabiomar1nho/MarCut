/* Marcut — Service Worker
 * - Pré-cache do app inteiro (funciona offline desde a primeira visita).
 * - Arquivos do app: cache primeiro. A versão só muda quando você roda `node tools/update-sw.mjs`;
 *   a página oferece "Atualizar" e nunca recarrega sozinha (para não perder o projeto aberto).
 * - Biblioteca do Whisper (jsDelivr): rede primeiro, com cópia local para uso offline.
 * - Modelos do Whisper (huggingface.co): não passam por aqui; a própria biblioteca os guarda no cache do navegador.
 */
// <generated:start> — não edite; rode: node tools/update-sw.mjs
const VERSION = 'ff4660ba75';
const PRECACHE = [
  './',
  './assets/fonts/inter-latin-400-normal.woff2',
  './assets/fonts/inter-latin-500-normal.woff2',
  './assets/fonts/inter-latin-600-normal.woff2',
  './assets/fonts/inter-latin-700-normal.woff2',
  './assets/fonts/montserrat-latin-600-normal.woff2',
  './assets/fonts/montserrat-latin-700-normal.woff2',
  './assets/fonts/montserrat-latin-800-normal.woff2',
  './assets/fonts/playfair-display-latin-600-normal.woff2',
  './assets/fonts/playfair-display-latin-700-normal.woff2',
  './assets/fonts/roboto-mono-latin-500-normal.woff2',
  './assets/fonts/roboto-mono-latin-700-normal.woff2',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-192.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/icon.svg',
  './css/editor.css',
  './css/fonts.css',
  './css/responsive.css',
  './css/style.css',
  './css/timeline.css',
  './index.html',
  './js/app.js',
  './js/audio-graph.js',
  './js/clip-drag.js',
  './js/clip-panel.js',
  './js/clock.js',
  './js/cue-model.js',
  './js/cues.js',
  './js/editor.js',
  './js/engine.js',
  './js/export.js',
  './js/history.js',
  './js/keyboard.js',
  './js/player.js',
  './js/project.js',
  './js/pwa.js',
  './js/state.js',
  './js/subtitle-renderer.js',
  './js/subtitle-styles.js',
  './js/subtitle-words.js',
  './js/subtitles.js',
  './js/timeline.js',
  './js/ui.js',
  './js/utils.js',
  './js/viewport.js',
  './js/webm-fix.js',
  './js/whisper-cues.js',
  './js/whisper.js',
  './manifest.json'
];
// <generated:end>

const CACHE = `marcut-${VERSION}`;
const RUNTIME = 'marcut-runtime';
const RUNTIME_HOSTS = ['cdn.jsdelivr.net'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      cache.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))
    )
  );
  // Sem skipWaiting automático: a página decide quando trocar de versão.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([CACHE, RUNTIME]);
    for (const key of await caches.keys()) {
      // apaga versões antigas (inclui o prefixo anterior do app, "studio-ia-")
      if ((key.startsWith('marcut-') || key.startsWith('studio-ia-')) && !keep.has(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'GET_VERSION') event.source?.postMessage({ type: 'VERSION', version: VERSION });
});

async function fromAppCache(request) {
  const hit = await caches.match(request, { cacheName: CACHE, ignoreSearch: true });
  if (hit) return hit;
  if (request.mode === 'navigate') {
    const shell = await caches.match('./index.html', { cacheName: CACHE });
    if (shell) return shell;
  }
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(RUNTIME).then(c => c.put(request, copy));
  }
  return res;
}

async function networkFirst(request) {
  const cache = await caches.open(RUNTIME);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    event.respondWith(fromAppCache(req));
  } else if (RUNTIME_HOSTS.includes(url.hostname)) {
    event.respondWith(networkFirst(req));
  }
  // demais origens (ex.: huggingface.co): segue direto para a rede
});
