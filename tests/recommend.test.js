const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { rankTracks, norm } = require('../public/mw-recommend.js');

const CATALOG = [
  { id: 1, title: 'Alpha Focus Pulse', artist: 'MoodWave DSP', mood: 'Focus', audio_url: '/music/alpha.wav' },
  { id: 2, title: 'Beta Focus Drone', artist: 'MoodWave DSP', mood: 'Focus', audio_url: '/music/beta.wav' },
  { id: 3, title: 'Gamma Chill Pad', artist: 'MoodWave Synth', mood: 'Chill', audio_url: '/music/gamma.wav' },
  { id: 4, title: 'Café Nocturne Study', artist: 'MoodWave Keys', mood: 'Night', audio_url: '/music/cafe.wav' },
];

test('rankTracks produces deterministic, explainable ranking from authorized signals', () => {
  const opts = {
    mood: 'Focus',
    sort: 'recommended',
    favs: [{ src: '/music/beta.wav' }],
    ratings: { '/music/beta.wav': 5, '/music/alpha.wav': 2 },
    recent: [{ src: '/music/alpha.wav' }],
  };
  const run1 = rankTracks(CATALOG, opts);
  const run2 = rankTracks(CATALOG, opts);
  assert.deepEqual(run1, run2);
  assert.equal(run1.length, 2);
  assert.equal(run1[0].track.id, 2);
  assert.match(run1[0].reason, /Matches Focus/);
  assert.match(run1[0].reason, /Favourite/);
  assert.match(run1[0].reason, /Rated 5\/5/);
  assert.equal(run1[1].track.id, 1);
  assert.match(run1[1].reason, /Rated 2\/5/);
  assert.match(run1[1].reason, /Recently played/);
});

test('rankTracks normalizes accents, supports multi-word search, mood filter, and alpha/default sort', () => {
  assert.equal(norm('  Café   Nocturne '), 'cafe nocturne');
  const found = rankTracks(CATALOG, { query: 'cafe night' });
  assert.equal(found.length, 1);
  assert.equal(found[0].track.id, 4);

  const favOnly = rankTracks(CATALOG, { onlyFavs: true, favs: [{ src: '/music/gamma.wav' }] });
  assert.deepEqual(favOnly.map((r) => r.track.id), [3]);

  const alpha = rankTracks(CATALOG, { sort: 'alpha' });
  assert.deepEqual(alpha.map((r) => r.track.id), [1, 2, 4, 3]);

  const def = rankTracks(CATALOG, { sort: 'default' });
  assert.deepEqual(def.map((r) => r.track.id), [1, 2, 3, 4]);
});

test('mw-player exposes sleep/focus timer set and cancel API', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'mw-player.js'), 'utf8');
  assert.match(src, /function setSleepTimer\(minutes\)/);
  assert.match(src, /function clearSleepTimer\(\)/);
  assert.match(src, /getSleepAt:\s*\(\)\s*=>\s*sleepAt/);
});

test('discover.html distinguishes catalog error state with retry button', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'discover.html'), 'utf8');
  assert.match(src, /id="retryCatalogBtn"/);
  assert.match(src, /Offline \/ Unavailable/);
  assert.match(src, /mw-recommend\.js/);
});
