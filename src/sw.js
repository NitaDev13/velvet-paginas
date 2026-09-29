/**
 * sw.js — service worker.
 *
 * Estrategia a propósito, porque un catálogo de libros se lee en casa, con
 * wifi, y una foto de portada que tarda 900 ms en un 4G es una foto que no se ve.
 *
 *  - navegación  → red primero, caché si la red falla (nunca se ve una web rota)
 *  - /assets/*   → caché primero, porque llevan hash en el nombre: si cambian,
 *                  el nombre cambia, así que la copia vieja se puede tirar sola
 *  - /data/*     → stale-while-revalidate
 *  - todo lo demás → red
 */

const VERSION = '__VERSION__';
const CACHE = `velvet-${VERSION}`;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // addAll falla entero si un recurso falta, y eso tumbaría la instalación.
      // Se van poniendo de uno en uno y se ignoran los que no estén.
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            await cache.add(new Request(url, { cache: 'reload' }));
          } catch {
            /* recurso no disponible en este momento */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith('velvet-') && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navegación: red primero. Si se cae la conexión, la página guardada.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(CACHE);
          cache.put(request, fresh.clone());
          return fresh;
        } catch {
          const cached = await caches.match(request, { ignoreSearch: true });
          if (cached) return cached;
          const home = await caches.match('/');
          if (home) return home;
          return new Response('<h1>Sin conexión</h1><p>No tenemos copia guardada de esta página.</p>', {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  // Catálogo: se sirve lo guardado y se refresca por detrás.
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => null);
        return cached || (await network) || new Response('{}', { headers: { 'Content-Type': 'application/json' } });
      })(),
    );
    return;
  }

  // CSS, JS e imágenes: caché primero. Con hash en el nombre no hay riesgo de
  // servir una versión vieja de algo que cambió.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      try {
        return await fetch(request);
      } catch {
        const cached = await caches.match(request);
        return cached || new Response('', { status: 504 });
      }
    })(),
  );
});
