const CACHE = 'moodwave-v13';
const SKIP = /^\/(api|healthz|readyz|livez)/;
const AUDIO = 'moodwave-audio';
const KEEP = 20;
const KEEP_SHELL = 60;
const saving = new Set();

self.addEventListener('install', event => {
  const shell = ['player.html','personal.js','personal.css','mw-global.css','mw-util.js','mw-synth.js',
    'mw-cd3d.js','mw-nav.js','mw-cursor.js','brand-mark.svg','manifest.webmanifest',
    'icon-192.png','icon-512.png','icon-maskable-512.png'];
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('moodwave-') && k !== CACHE && k !== AUDIO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'MW_CLEAR_AUDIO_CACHE') {
    event.waitUntil(caches.delete(AUDIO));
  }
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
  if (url.pathname.endsWith('/player.html')) url.search = '';
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then(async (cache) => {
            await cache.put(url.href, copy);
            const keys = await cache.keys();
            if (keys.length > KEEP_SHELL) {
              await Promise.all(keys.slice(0, keys.length - KEEP_SHELL).map((k) => cache.delete(k)));
            }
          }));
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
  if (!range) return response;
  const match = range.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return response;
  const blob = await response.blob();
  const size = blob.size;
  let start;
  let end;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (suffix <= 0 || size === 0) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    start = Math.max(size - suffix, 0);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= size || end < start) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
