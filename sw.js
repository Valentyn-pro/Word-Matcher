// Service worker для Word Matcher:
// 1) зберігає файли застосунку, щоб він працював без інтернету;
// 2) приймає файли і посилання з меню "Поділитися" / "Надіслати копію".

const APP_CACHE = 'wm-app-v2';
const SHARE_CACHE = 'wm-share';
const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => key !== APP_CACHE && key !== SHARE_CACHE)
        .map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

async function receiveShare(request) {
  const form = await request.formData();
  const cache = await caches.open(SHARE_CACHE);
  await cache.delete('shared-file');
  await cache.delete('shared-text');

  const file = form.get('file');
  if (file && typeof file !== 'string' && file.size > 0) {
    await cache.put('shared-file', new Response(file, {
      headers: {
        'content-type': file.type || 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name || '')
      }
    }));
  } else {
    const text = [form.get('title'), form.get('text'), form.get('url')]
      .filter((value) => typeof value === 'string' && value)
      .join('\n');
    await cache.put('shared-text', new Response(text, {
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    }));
  }
  return Response.redirect('./?share=1', 303);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(receiveShare(request));
    return;
  }

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Спочатку мережа (щоб отримувати оновлення), без мережі — збережена копія
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true })
        .then((cached) => cached || caches.match('./index.html')))
  );
});
