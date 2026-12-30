const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.DB_USER = 'synthetic';
process.env.DB_PASSWORD = 'synthetic';
process.env.DB_NAME = 'synthetic';

const v = require('../server/validate');
const mwMerge = require('../public/mw-merge.js');
const app = require('../server/app');
const { pool } = require('../server/db');

let server;
let base;

test.before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  await pool.end().catch(() => {});
});

test('validate.text rejects required whitespace-only input and trims optional whitespace to undefined', () => {
  assert.throws(() => v.text('   ', 'title', 100, true), { status: 400 });
  assert.equal(v.text('   ', 'title', 100, false), undefined);
  assert.equal(v.text('  Warm Sine  ', 'title', 100, true), 'Warm Sine');
});

test('mwMerge preserves distinct track paths that share the same filename', () => {
  const baseData = { favs: [], lists: [] };
  const mine = { favs: [{ src: '/music/folder-a/etude.wav', title: 'Etude A' }], lists: [] };
  const theirs = { favs: [{ src: '/music/folder-b/etude.wav', title: 'Etude B' }], lists: [] };
  const merged = mwMerge(baseData, mine, theirs);
  assert.equal(merged.favs.length, 2);
  assert.deepEqual(
    merged.favs.map((t) => t.src).sort(),
    ['/music/folder-a/etude.wav', '/music/folder-b/etude.wav'],
  );
});

test('mwMerge ignores cache-busting v query param while keeping removals', () => {
  const t = (n) => ({ src: `/music/${n}.mp3` });
  const data = (...names) => ({ favs: names.map(t), lists: [] });
  assert.deepEqual(
    mwMerge(data('a', 'b', 'c'), data('b', 'c', 'd'), data('a', 'b', 'e')),
    data('b', 'd', 'e'),
  );
  const vMerged = mwMerge(
    { favs: [{ src: '/music/a.mp3?v=1' }], lists: [] },
    { favs: [], lists: [] },
    { favs: [{ src: '/music/a.mp3?v=2' }], lists: [] },
  );
  assert.equal(vMerged.favs.length, 0);
});

test('livez returns 200 and healthz returns 503 when database is unavailable', async () => {
  const live = await fetch(`${base}/livez`);
  assert.equal(live.status, 200);
  assert.deepEqual(await live.json(), { ok: true });

  const health = await fetch(`${base}/healthz`);
  assert.equal(health.status, 503);
  assert.deepEqual(await health.json(), { ok: false, database: false });
});

test('readyz fails closed when required database configuration is unavailable', async () => {
  const ready = await fetch(`${base}/readyz`);
  assert.equal(ready.status, 503);
  const body = await ready.json();
  assert.equal(body.ok, false);
  assert.equal(body.database, false);
});

test('guitar catalog and studio core assets serve cleanly without DB', async () => {
  const songsRes = await fetch(`${base}/api/guitar/songs`);
  assert.equal(songsRes.status, 200);
  const songs = await songsRes.json();
  assert.ok(Array.isArray(songs) && songs.length >= 4);

  for (const asset of ['/index.html', '/happy.html', '/discover.html', '/studio.html', '/studio/main.js', '/studio/fretboard3d.js', '/studio/practice.js', '/mw-account.js', '/mw-merge.js', '/sw.js']) {
    const res = await fetch(`${base}${asset}`);
    assert.equal(res.status, 200, asset);
  }
});

test('service worker preserves unrelated caches and validates byte ranges (206/416)', async () => {
  const swSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  const handlers = {};
  const deleted = [];
  const context = {
    URL,
    Response,
    Blob,
    location: { origin: 'http://127.0.0.1' },
    self: {
      addEventListener: (name, fn) => { handlers[name] = fn; },
      skipWaiting: () => {},
      clients: { claim: () => Promise.resolve() },
    },
    caches: {
      keys: async () => ['other-app-v1', 'moodwave-v1', 'moodwave-v5', 'moodwave-v6', 'moodwave-v7', 'moodwave-v8', 'moodwave-v9', 'moodwave-v10', 'moodwave-v11', 'moodwave-v12', 'moodwave-v13', 'moodwave-audio'],
      delete: async (k) => { deleted.push(k); return true; },
    },
    console,
  };
  vm.runInNewContext(swSource, context);

  let waitPromise;
  handlers.activate({ waitUntil: (p) => { waitPromise = p; } });
  await waitPromise;
  assert.deepEqual(deleted, ['moodwave-v1', 'moodwave-v5', 'moodwave-v6', 'moodwave-v7', 'moodwave-v8', 'moodwave-v9', 'moodwave-v10', 'moodwave-v11', 'moodwave-v12']);

  const payload = new Response(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), {
    status: 200,
    headers: { 'Content-Type': 'audio/wav' },
  });
  const okSlice = await context.slice(payload.clone(), 'bytes=2-5');
  assert.equal(okSlice.status, 206);
  assert.equal(okSlice.headers.get('Content-Range'), 'bytes 2-5/10');
  assert.deepEqual(Array.from(new Uint8Array(await okSlice.arrayBuffer())), [2, 3, 4, 5]);

  const suffixSlice = await context.slice(payload.clone(), 'bytes=-3');
  assert.equal(suffixSlice.status, 206);
  assert.equal(suffixSlice.headers.get('Content-Range'), 'bytes 7-9/10');
  assert.deepEqual(Array.from(new Uint8Array(await suffixSlice.arrayBuffer())), [7, 8, 9]);

  const badSlice = await context.slice(payload.clone(), 'bytes=20-30');
  assert.equal(badSlice.status, 416);
  assert.equal(badSlice.headers.get('Content-Range'), 'bytes */10');
});

test('mw-account clears mw:guitar on signOut and absent guitar apply', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'mw-account.js'), 'utf8');
  assert.match(src, /\['mw:favs',\s*'mw:lists',\s*'mw:recent',\s*'mw:ratings',\s*'mw:guitar',\s*'mw:sync'\]\.forEach/);
  assert.match(src, /else localStorage\.removeItem\('mw:guitar'\);/);
});
