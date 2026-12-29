const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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

test('external audio extraction is disabled (410) and embed endpoint is metadata-only', async () => {
  const extSrc = fs.readFileSync(path.join(__dirname, '..', 'server', 'routes', 'external.js'), 'utf8');
  assert.doesNotMatch(extSrc, /ytdl-core/);

  const stream = await fetch(`${base}/api/audio/stream?videoId=jfKfPfJRdy4`);
  assert.equal(stream.status, 410);
  const streamBody = await stream.json();
  assert.match(streamBody.error, /disabled/i);

  const embed = await fetch(`${base}/api/audio/embed?videoId=jfKfPfJRdy4`);
  assert.equal(embed.status, 200);
  const embedBody = await embed.json();
  assert.equal(embedBody.extraction, false);
  assert.equal(embedBody.embed_url, 'https://www.youtube.com/embed/jfKfPfJRdy4?rel=0&modestbranding=1&autoplay=0&controls=1');

  const bad = await fetch(`${base}/api/audio/embed?videoId=${encodeURIComponent('javascript:alert(1)')}`);
  assert.equal(bad.status, 400);
});

test('path traversal, dotfiles, and server source files are blocked', async () => {
  for (const probe of ['/.env', '/package.json', '/server/index.js', '/server/config.js', '/music/../server/index.js', '/%2e%2e/package.json']) {
    const res = await fetch(`${base}${probe}`);
    assert.ok([400, 403, 404].includes(res.status), `${probe} returned ${res.status}`);
  }
});

test('security headers and CSP directives are enforced and x-powered-by is absent', async () => {
  const res = await fetch(`${base}/index.html`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  const csp = res.headers.get('content-security-policy') || '';
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
});

test('private user and admin routes fail closed without auth', async () => {
  assert.equal((await fetch(`${base}/api/me/library`)).status, 401);
  assert.equal((await fetch(`${base}/api/me/library`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
  assert.ok([401, 503].includes((await fetch(`${base}/api/favorites/1`)).status));
  assert.ok([401, 503].includes((await fetch(`${base}/api/live-streams/1`, { method: 'DELETE' })).status));
});

test('auth and db handle ER_DUP_ENTRY as 409 and reject path traversal in saved tracks', () => {
  const authSrc = fs.readFileSync(path.join(__dirname, '..', 'server', 'routes', 'auth.js'), 'utf8');
  const dbSrc = fs.readFileSync(path.join(__dirname, '..', 'server', 'db.js'), 'utf8');
  assert.match(dbSrc, /ER_DUP_ENTRY/);
  assert.match(authSrc, /ER_DUP_ENTRY/);
  assert.match(authSrc, /decoded\.includes\('\.\.'\)/);
  assert.match(authSrc, /decoded\.includes\('\\\\'\)/);
});
