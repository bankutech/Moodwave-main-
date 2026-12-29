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

const app = require('../server/app');
const { pool } = require('../server/db');

let server;
let base;

test.before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  await pool.end().catch(() => {});
});

test('songs marks degraded-static fallback explicitly and honors limit/offset pagination', async () => {
  const res = await fetch(`${base}/songs?limit=3&offset=1`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-moodwave-catalog'), 'degraded-static');
  const body = await res.json();
  assert.ok(Array.isArray(body) && body.length <= 3);
});

test('live-streams returns 503 instead of false empty list when DB is unavailable', async () => {
  const res = await fetch(`${base}/api/live-streams`);
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.match(body.error, /Database unavailable/i);
});

test('service worker purges moodwave-audio on MW_CLEAR_AUDIO_CACHE message', async () => {
  const swSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  const handlers = {};
  const deleted = [];
  vm.runInNewContext(swSource, {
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
      keys: async () => ['other-v1', 'moodwave-audio'],
      delete: async (k) => { deleted.push(k); return true; },
    },
    console,
  });

  let waitPromise;
  handlers.message({
    data: { type: 'MW_CLEAR_AUDIO_CACHE' },
    waitUntil: (p) => { waitPromise = p; },
  });
  await waitPromise;
  assert.deepEqual(deleted, ['moodwave-audio']);
});

test('mw-account triggers MW_CLEAR_AUDIO_CACHE on signOut and MIGRATIONS.md exists', () => {
  const accSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'mw-account.js'), 'utf8');
  assert.match(accSrc, /MW_CLEAR_AUDIO_CACHE/);
  const migDoc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'MIGRATIONS.md'), 'utf8');
  assert.match(migDoc, /database\.sql/);
  assert.match(migDoc, /upgrade\.sql/);
});
