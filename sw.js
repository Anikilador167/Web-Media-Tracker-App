/* ==========================================================================
   SERVICE WORKER - MEDIA TRACKER (SUPORTE OFFLINE)
   ========================================================================== */

const CACHE_NAME = 'media-tracker-v1';

// Arquivos estáticos essenciais que serão salvos no cache do celular
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

/* --------------------------------------------------------------------------
   1. Instalação: Salva os arquivos essenciais no cache local
   -------------------------------------------------------------------------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Pré-carregando arquivos estáticos no cache...');
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

/* --------------------------------------------------------------------------
   2. Ativação: Limpa caches antigos de versões anteriores (se houver)
   -------------------------------------------------------------------------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log('[Service Worker] Apagando cache antigo:', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

/* --------------------------------------------------------------------------
   3. Interceptação de Requisições: Tenta responder do cache; se não tiver, busca na rede
   -------------------------------------------------------------------------- */
self.addEventListener('fetch', (event) => {
  // Ignora requisições que não sejam do tipo GET
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      // Retorna do cache se encontrar
      if (cachedResponse) {
        return cachedResponse;
      }

      // Se não estiver no cache, faz a busca na rede
      return fetch(event.request).then((networkResponse) => {
        // Se a resposta for válida, você pode optar por salvar cópias dinâmicas (ex: capas de imagens)
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          event.request.url.startsWith('http')
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      }).catch(() => {
        // Fallback caso a pessoa esteja totalmente offline e tentando carregar algo não cacheado
        if (event.request.headers.get('accept').includes('text/html')) {
          return caches.match('./index.html');
        }
      });
    })
  );
});
