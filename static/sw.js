// Bump CACHE_VERSION whenever precached assets or the caching strategy change.
// Fingerprinted CSS/JS use stale-while-revalidate; the rest of the runtime
// cache is trimmed so long browsing sessions cannot grow storage unbounded.
const CACHE_VERSION = 'v4';
const CACHE_NAME = `biforma-${CACHE_VERSION}`;
const MAX_CACHE_ENTRIES = 100;

const BASE = new URL('./', self.location.href).pathname;

const PRECACHE_URLS = [
    BASE,
    `${BASE}offline.html`,
    `${BASE}manifest.json`,
    `${BASE}icons.svg`,
    `${BASE}icons/icon-192.png`,
    `${BASE}icons/icon-512.png`
];
const PRECACHE_PATHS = new Set(PRECACHE_URLS);

const STATIC_EXTENSIONS = ['.woff2', '.svg', '.png', '.ico', '.css', '.js'];

function isStaticAsset(pathname) {
    return STATIC_EXTENSIONS.some((ext) => pathname.endsWith(ext));
}

function trimCache(cache) {
    return cache.keys().then((keys) => {
        const excess = keys.length - MAX_CACHE_ENTRIES;
        if (excess <= 0) return;
        const removable = keys.filter((request) => !PRECACHE_PATHS.has(new URL(request.url).pathname));
        return Promise.all(removable.slice(0, excess).map((request) => cache.delete(request)));
    });
}

function cachePut(request, response) {
    if (!response || response.status !== 200) return;
    const clone = response.clone();
    caches.open(CACHE_NAME)
        .then((cache) => cache.put(request, clone).then(() => trimCache(cache)))
        .catch(() => {});
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.map((key) => key !== CACHE_NAME && caches.delete(key)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith(`${BASE}pagefind/`)) return;
    // AI-ready plain-text exports are not part of the offline app shell. Let
    // the browser fetch them directly so they never consume navigation cache.
    if (url.pathname.endsWith('.md') || url.pathname.endsWith('/llms.txt')) return;

    if (isStaticAsset(url.pathname)) {
        const isCode = /\.(?:js|css)$/.test(url.pathname);
        if (isCode) {
            event.respondWith(
                caches.match(request).then((cached) => {
                    const network = fetch(request)
                        .then((response) => {
                            cachePut(request, response);
                            return response;
                        })
                        .catch(() => cached || Response.error());
                    return cached || network;
                })
            );
            return;
        }

        event.respondWith(
            caches.match(request).then((cached) => {
                if (cached) return cached;
                return fetch(request)
                    .then((response) => {
                        cachePut(request, response);
                        return response;
                    })
                    .catch(() => Response.error());
            })
        );
        return;
    }

    event.respondWith(
        fetch(request)
            .then((response) => {
                cachePut(request, response);
                return response;
            })
            .catch(async () => {
                const cached = await caches.match(request);
                if (cached) return cached;
                if (request.mode === 'navigate') {
                    const offline = await caches.match(`${BASE}offline.html`);
                    if (offline) return offline;
                }
                return Response.error();
            })
    );
});
