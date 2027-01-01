/*
 * Caches the application shell only. Requests under /api are never intercepted, so conversations
 * and files cannot end up in Cache Storage.
 */
const CACHE = 'shell-v1';

const isAsset = (url) => url.pathname.startsWith('/assets/');

/** Stores the page together with the hashed assets it references, or nothing. */
async function cacheShell() {
  const page = await fetch('/', { cache: 'no-store' });
  if (!page.ok) throw new Error('Shell unavailable');
  const assets = (await page.clone().text()).match(/\/assets\/[\w.-]+/g) ?? [];
  const cache = await caches.open(CACHE);
  await cache.addAll([...new Set(assets), '/icon-192.png', '/manifest.webmanifest']);
  await cache.put('/', page);
  for (const request of await cache.keys()) {
    const url = new URL(request.url);
    if (isAsset(url) && !assets.includes(url.pathname)) await cache.delete(request);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match('/')) ?? Response.error()),
    );
    // Pick up a new release while online, for the next offline start.
    event.waitUntil(cacheShell().catch(() => undefined));
  } else {
    // Module scripts send other headers than cacheShell did; hashed names make Vary irrelevant.
    event.respondWith(
      caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)),
    );
  }
});
