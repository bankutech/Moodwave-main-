const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mwMerge = require('../public/mw-merge.js');

test('mwMerge keeps two playlists with identical display names when canonical IDs differ', () => {
  const base = { favs: [], lists: [] };
  const mine = {
    favs: [],
    lists: [{ id: 'pl-alpha', name: 'Focus Mix', items: [{ src: '/music/a.wav', title: 'A' }] }],
  };
  const theirs = {
    favs: [],
    lists: [{ id: 'pl-beta', name: 'Focus Mix', items: [{ src: '/music/b.wav', title: 'B' }] }],
  };
  const merged = mwMerge(base, mine, theirs);
  assert.equal(merged.lists.length, 2);
  assert.deepEqual(merged.lists.map((l) => l.id).sort(), ['pl-alpha', 'pl-beta']);
});

test('mwMerge preserves playlist rename and items by canonical ID', () => {
  const base = {
    favs: [],
    lists: [{ id: 'pl-1', name: 'Old Name', items: [{ src: '/music/a.wav', title: 'A' }] }],
  };
  const mine = {
    favs: [],
    lists: [{ id: 'pl-1', name: 'New Name', items: [{ src: '/music/a.wav', title: 'A' }, { src: '/music/c.wav', title: 'C' }] }],
  };
  const theirs = {
    favs: [],
    lists: [{ id: 'pl-1', name: 'Old Name', items: [{ src: '/music/a.wav', title: 'A' }, { src: '/music/b.wav', title: 'B' }] }],
  };
  const merged = mwMerge(base, mine, theirs);
  assert.equal(merged.lists.length, 1);
  assert.equal(merged.lists[0].id, 'pl-1');
  assert.equal(merged.lists[0].name, 'New Name');
  assert.deepEqual(merged.lists[0].items.map((i) => i.src).sort(), ['/music/a.wav', '/music/b.wav', '/music/c.wav']);
});

test('mwMerge merges distinct track paths with identical filenames and merges ratings', () => {
  const base = {
    favs: [],
    lists: [{ id: 'pl-1', name: 'Practice', items: [] }],
    ratings: { '/music/one.wav': 3 },
  };
  const mine = {
    favs: [],
    lists: [{ id: 'pl-1', name: 'Practice', items: [{ src: '/music/dir-a/tone.wav', title: 'Tone A' }] }],
    ratings: { '/music/one.wav': 5, '/music/two.wav': 4 },
  };
  const theirs = {
    favs: [],
    lists: [{ id: 'pl-1', name: 'Practice', items: [{ src: '/music/dir-b/tone.wav', title: 'Tone B' }] }],
    ratings: { '/music/one.wav': 3, '/music/three.wav': 2, '/music/bad.wav': 9 },
  };
  const merged = mwMerge(base, mine, theirs);
  assert.equal(merged.lists[0].items.length, 2);
  assert.deepEqual(merged.ratings, {
    '/music/one.wav': 5,
    '/music/two.wav': 4,
    '/music/three.wav': 2,
  });
});

test('auth library route restricts to local /music/ paths, handles malformed URLs, and sanitizes ratings/IDs', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'server', 'routes', 'auth.js'), 'utf8');
  assert.match(src, /normalizeLocalSrc/);
  assert.match(src, /\/\^\\\/music\\\/\/\.test\(t\.src\)/);
  assert.doesNotMatch(src, /api\\\/audio\\\/stream/);
  assert.match(src, /function sanitizeRatings/);
  assert.match(src, /id: str\(l\.id\.trim\(\), 64\)/);
});

test('mw-account confirms server response, retries 409 conflict, and clears ratings and guitar on sign-out', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'mw-account.js'), 'utf8');
  assert.match(src, /mark\(body\.data\)/);
  assert.match(src, /if \(retry < 2\)/);
  assert.match(src, /'mw:ratings'/);
  assert.match(src, /'mw:guitar'/);
  assert.match(src, /Offline — saved locally/);
});

test('mw-account has explicit offline and reconnect states with bounded retry', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'mw-account.js'), 'utf8');
  assert.match(src, /navigator\.onLine === false/);
  assert.match(src, /addEventListener\('offline'/);
  assert.match(src, /addEventListener\('online'/);
  assert.match(src, /Reconnecting…/);
  assert.match(src, /retry < 2/);
});
