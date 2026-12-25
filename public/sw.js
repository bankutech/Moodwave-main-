const CACHE = 'moodwave-v5';
const SKIP = /^\/(api|healthz)/;
const AUDIO = 'moodwave-audio';
const KEEP = 20;
const saving = new Set();

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== AUDIO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || SKIP.test(url.pathname)) return;
  if (url.pathname.startsWith('/music/')) {
    event.respondWith(audio(event, url.origin + url.pathname));
    return;
  }
  url.searchParams.delete('t');
  url.searchParams.delete('play');
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(url.href, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(url.href)) || Response.error()),
  );
});

async function audio(event, key) {
  const cache = await caches.open(AUDIO);
  const saved = await cache.match(key);
  if (saved) return slice(saved, event.request.headers.get('range'));
  if (!saving.has(key)) {
    saving.add(key);
    event.waitUntil(keep(cache, key).catch(() => {}).finally(() => saving.delete(key)));
  }
  return fetch(event.request);
}

async function keep(cache, key) {
  const response = await fetch(key);
  if (response.status !== 200) return;
  await cache.put(key, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(keys.length - KEEP, 0)).map((k) => cache.delete(k)));
}

async function slice(response, range) {
  const match = range?.match(/bytes=(\d+)-(\d*)/);
  if (!match) return response;
  const blob = await response.blob();
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), blob.size - 1) : blob.size - 1;
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${blob.size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
