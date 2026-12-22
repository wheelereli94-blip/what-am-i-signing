// Service worker: keeps the app shell on the device so it opens fast and works offline
// (checking a document still needs the internet). Paths are relative, so it works when the
// site is served from a sub-folder such as /what-am-i-signing/ on GitHub Pages.
//
// Bump CACHE_VERSION whenever you change any file listed in SHELL.
const CACHE_VERSION = 'v10';
const CACHE_NAME = `wais-shell-${CACHE_VERSION}`;
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './privacy.html',
  './js/app.js',
  './js/logic.js',
  './js/report-link.js',
  './js/by5-link.js',
  './js/config.js',
  './js/track.js',
  './js/errors.js',
  './js/referral.js',
  './js/webhook.js',
  './js/embed.js',
  './js/embed-early.js',
  './js/extras.js',
  './js/onboarding.js',
  './js/keyhelp.js',
  './js/freetries.js',
  './js/sample.js',
  './embed.html',
  './llms.txt',
  './sitemap.xml',
  './js/gemini.js',
  './js/files.js',
  './js/card.js',
  './js/history.js',
  './js/diff.js',
  './js/maine.js',
  './js/cta.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];
const AI_HOST = 'generativelanguage.googleapis.com';
const SHARE_PARAMS = ['title', 'text', 'url'];
const scoped = (path) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL.map((p) => new Request(p, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith('wais-shell-') && k !== CACHE_NAME)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // The AI calls: network only. Never cached, never touched (no respondWith = plain network).
  if (url.hostname === AI_HOST) return;
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Text shared from another app arrives in the query string. Serve the page from the
  // device so that text never goes over the network; if not cached, fetch the bare page.
  if (req.mode === 'navigate' && SHARE_PARAMS.some((k) => url.searchParams.has(k))) {
    event.respondWith(
      caches.match(scoped('./index.html'))
        .then((hit) => hit || caches.match(scoped('./')))
        .then((hit) => hit || fetch(scoped('./'))),
    );
    return;
  }

  event.respondWith(networkFirst(req));
});

// Fresh files when online (so all modules stay the same version), cached copy when offline.
async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const page = (await cache.match(scoped('./index.html'))) || (await cache.match(scoped('./')));
      if (page) return page;
    }
    throw err;
  }
}
