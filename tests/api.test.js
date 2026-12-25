const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ADMIN_KEY = 'test-admin-key';
const app = require('../server/app');
const { pool } = require('../server/db');

let server;
let base;
const name = `t${Date.now()}`;

const call = async (path, { method = 'GET', body, headers = {} } = {}) => {
  const res = await fetch(base + path, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text };
};
const admin = { 'x-admin-key': 'test-admin-key' };

test.before(async () => {
  await pool.query('SELECT 1');
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await pool.query('DELETE FROM users WHERE username = ?', [name]);
  server.close();
  await pool.end();
});

test('songs come from MySQL and filter by mood', async () => {
  const { status, body } = await call('/songs?mood=Happy');
  assert.equal(status, 200);
  assert.ok(body.length);
  assert.ok(body.every((s) => s.mood === 'Happy' && s.audio_url.startsWith('/music/')));
});

test('hostile sort input is ignored', async () => {
  const { status } = await call('/songs?sort=id;DROP TABLE songs&order=x');
  assert.equal(status, 200);
  assert.ok((await call('/songs')).body.length);
});

test('server source and secrets are not served', async () => {
  for (const path of ['/server/index.js', '/%73erver/index.js', '/.env', '/package.json']) assert.equal((await call(path)).status, 404, path);
});

test('security headers are set', async () => {
  const { headers } = await call('/index.html');
  assert.match(headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
});

test('private and write routes need the admin key', async () => {
  assert.equal((await call('/api/favorites/1')).status, 401);
  assert.equal((await call('/api/live-streams/1', { method: 'DELETE' })).status, 401);
});

test('live stream create, update, delete', async () => {
  const made = await call('/api/live-streams', { method: 'POST', headers: admin, body: { artist_name: name, stream_title: 'Set', youtube_video_id: 'https://youtu.be/jfKfPfJRdy4' } });
  assert.equal(made.status, 201);
  const path = `/api/live-streams/${made.body.id}`;
  assert.equal((await call(path, { method: 'PUT', headers: admin, body: { is_live: false } })).status, 200);
  assert.equal((await call(path)).body.youtube_video_id, 'jfKfPfJRdy4');
  assert.equal((await call(path, { method: 'DELETE', headers: admin })).status, 200);
});

test('stored procedures and views run', async () => {
  const [[song]] = await pool.query('SELECT id FROM songs LIMIT 1');
  assert.equal((await call('/api/play/record', { method: 'POST', headers: admin, body: { userId: 1, songId: song.id, playDuration: 5 } })).status, 200);
  assert.equal((await call('/api/recommendations/1', { headers: admin })).status, 200);
  assert.equal((await call('/api/analytics/users/1', { headers: admin })).status, 200);
  assert.equal((await call('/api/analytics/moods')).status, 200);
});

test('sign up, sync, conflict, sign out', async () => {
  const account = { username: name, email: `${name}@example.com`, password: 'correct-horse' };
  const made = await call('/api/auth/register', { method: 'POST', body: account });
  assert.equal(made.status, 201);
  assert.match(made.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);

  const login = await call('/api/auth/login', { method: 'POST', body: account });
  const cookie = { cookie: login.headers.get('set-cookie').split(';')[0] };
  assert.equal((await call('/api/auth/login', { method: 'POST', body: { ...account, password: 'wrong-password' } })).status, 401);
  assert.equal((await call('/api/auth/register', { method: 'POST', body: account })).status, 409);

  const data = { favs: [{ src: 'http://elsewhere/music/a.mp3', title: 'A' }, { src: 'javascript:alert(1)', title: 'B' }], lists: [] };
  const saved = await call('/api/me/library', { method: 'PUT', headers: cookie, body: { data, version: 0 } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.data.favs.map((f) => f.src), ['/music/a.mp3']);
  assert.equal((await call('/api/me/library', { method: 'PUT', headers: cookie, body: { data, version: 0 } })).status, 409);

  await call('/api/auth/logout', { method: 'POST', headers: cookie });
  assert.equal((await call('/api/me/library', { headers: cookie })).status, 401);
});

test('the play studio and its recordings are served', async () => {
  for (const path of ['/studio.html', '/studio/main.js', '/studio/fretboard3d.js', '/studio/practice.js', '/studio/library.js', '/vendor/three/three.module.js', '/samples/piano/C4.mp3', '/samples/guitar/E2.mp3']) assert.equal((await call(path)).status, 200, path);
});

test('guitar song library filters by search, difficulty, and guitar type', async () => {
  const all = await call('/api/guitar/songs');
  assert.equal(all.status, 200);
  assert.ok(all.body.length >= 6);

  const beginner = await call('/api/guitar/songs?difficulty=Beginner&guitarType=Acoustic');
  assert.equal(beginner.status, 200);
  assert.ok(beginner.body.length > 0);
  assert.ok(beginner.body.every((s) => s.difficulty === 'Beginner' && s.guitarType === 'Acoustic'));

  const slideSearch = await call('/api/guitar/songs?q=Slide');
  assert.equal(slideSearch.status, 200);
  assert.ok(slideSearch.body.some((s) => s.id === 'neon-slide-study'));
});

test('tab parser reads hammer-ons, pull-offs, slides, bends, vibrato, and palm mutes', async () => {
  const { parseTab } = await import('../public/studio/tab.js');
  const { notes } = parseTab('e|5h7p5---8b--7~--|\nB|----------------|\nG|4/6-------------|\nD|----------------|\nA|----------------|\nE|0-x-------------|');
  assert.equal(notes.find((n) => n.fret === 7 && n.technique === 'hammer')?.from, 5);
  assert.equal(notes.find((n) => n.fret === 5 && n.technique === 'pull')?.from, 7);
  assert.ok(notes.some((n) => n.fret === 8 && n.technique === 'bend'));
  assert.ok(notes.some((n) => n.fret === 7 && n.technique === 'vibrato'));
  assert.equal(notes.find((n) => n.fret === 6 && n.technique === 'slide')?.from, 4);
  assert.ok(notes.some((n) => n.string === 5 && n.technique === 'mute'));
});

test('guitar progress and favourites persist in user_library', async () => {
  const user = `${name}-gt`;
  const account = { username: user, email: `${user}@example.com`, password: 'guitar-password' };
  const reg = await call('/api/auth/register', { method: 'POST', body: account });
  assert.equal(reg.status, 201);
  const cookie = { cookie: reg.headers.get('set-cookie').split(';')[0] };

  const data = {
    favs: [],
    lists: [],
    guitar: {
      favSongs: ['obsidian-arpeggio'],
      recentSongs: [{ id: 'obsidian-arpeggio', title: 'Obsidian Arpeggio', lastStep: 12, playedAt: Date.now() }],
      practiceHistory: [{ lessonId: 'strings-101', title: 'Open String Recognition', accuracy: 95, timingScore: 90, bpm: 70, at: Date.now() }],
    },
  };
  const saved = await call('/api/me/library', { method: 'PUT', headers: cookie, body: { data, version: 0 } });
  assert.equal(saved.status, 200);
  const fetched = await call('/api/me/library', { headers: cookie });
  assert.equal(fetched.status, 200);
  assert.deepEqual(fetched.body.data.guitar.favSongs, ['obsidian-arpeggio']);
  assert.equal(fetched.body.data.guitar.practiceHistory[0].accuracy, 95);
  await pool.query('DELETE FROM users WHERE username = ?', [user]);
});

test('every bundled track path points at the music folder', async () => {
  const fs = require('fs');
  for (const file of ['songs.js', 'songs.json']) assert.ok(!fs.readFileSync(`${__dirname}/../public/${file}`, 'utf8').includes('backend'), file);
  const titles = JSON.parse(fs.readFileSync(`${__dirname}/../public/songs.json`, 'utf8')).map((s) => s.title);
  const [rows] = await pool.query('SELECT title FROM songs');
  const have = new Set(rows.map((r) => r.title.toLowerCase()));
  assert.ok(rows.length >= titles.length - 2, `database has ${have.size} of ${titles.length}`);
});

test('sync merge keeps removals from either device', () => {
  const merge = require('../public/mw-merge.js');
  const t = (n) => ({ src: `/music/${n}.mp3` });
  const data = (...names) => ({ favs: names.map(t), lists: [] });
  assert.deepEqual(merge(data('a', 'b', 'c'), data('b', 'c', 'd'), data('a', 'b', 'e')), data('b', 'd', 'e'));
});

test('tab slides are read', async () => {
  const { parseTab } = await import('../public/studio/tab.js');
  const { notes } = parseTab('e|2---/4--|\nB|--------|\nG|--------|\nD|--------|\nA|--------|\nE|--------|');
  assert.deepEqual(notes.map((n) => [n.fret, n.from]), [[2, undefined], [4, 2]]);
});

test('changing a password signs other devices out', async () => {
  const user = `${name}-pw`;
  const account = { username: user, email: `${user}@example.com`, password: 'first-password' };
  const cookie = (res) => ({ cookie: res.headers.get('set-cookie').split(';')[0] });
  const one = cookie(await call('/api/auth/register', { method: 'POST', body: account }));
  const two = cookie(await call('/api/auth/login', { method: 'POST', body: account }));
  assert.equal((await call('/api/me/password', { method: 'PUT', headers: one, body: { current: 'nope-nope', next: 'second-password' } })).status, 403);
  assert.equal((await call('/api/me/password', { method: 'PUT', headers: one, body: { current: 'first-password', next: 'second-password' } })).status, 200);
  assert.equal((await call('/api/me/library', { headers: two })).status, 401);
  assert.equal((await call('/api/me/library', { headers: one })).status, 200);
  await pool.query('DELETE FROM users WHERE username = ?', [user]);
});
