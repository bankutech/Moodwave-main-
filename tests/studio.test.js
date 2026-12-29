const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function extractDetectPitch() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'studio', 'practice.js'), 'utf8');
  const start = src.indexOf('export function detectPitch(');
  assert.ok(start !== -1, 'detectPitch export exists');
  const end = src.indexOf('\nexport function createPracticeController', start);
  const fnCode = src.slice(start, end).replace('export function detectPitch', 'function detectPitch');
  const ctx = { Float32Array, Math, Number };
  vm.runInNewContext(`${fnCode}\nthis.detectPitch = detectPitch;`, ctx);
  return ctx.detectPitch;
}

function makeSine(freq, sampleRate = 44100, length = 2048, amp = 0.5) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) buf[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  return buf;
}

test('detectPitch accurately tracks synthetic mono sine notes and rejects silence / out-of-range', () => {
  const detectPitch = extractDetectPitch();
  const cases = [
    { name: 'E2', freq: 82.4069, midi: 40 },
    { name: 'A2', freq: 110.0, midi: 45 },
    { name: 'C4', freq: 261.6256, midi: 60 },
    { name: 'A4', freq: 440.0, midi: 69 },
    { name: 'E5', freq: 659.2551, midi: 76 },
  ];
  for (const c of cases) {
    const res = detectPitch(makeSine(c.freq), 44100);
    assert.ok(res, `expected detection for ${c.name}`);
    assert.equal(res.midi, c.midi, `${c.name} midi`);
    assert.ok(Math.abs(res.cents) <= 15, `${c.name} cents error ${res.cents} <= 15`);
  }
  assert.equal(detectPitch(new Float32Array(2048), 44100), null, 'silence');
  assert.equal(detectPitch(makeSine(30), 44100), null, 'sub-range');
  assert.equal(detectPitch(makeSine(1800), 44100), null, 'above-range');
});

test('studio practice.js includes original pentatonic drill, metronome, BPM controls, and complete teardown', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'studio', 'practice.js'), 'utf8');
  assert.match(src, /id: 'pentatonic-drill'/);
  assert.match(src, /playMetronomeClick/);
  assert.match(src, /id="pracMetro"/);
  assert.match(src, /id="pracBpmDown"/);
  assert.match(src, /id="pracBpmUp"/);
  assert.match(src, /micSource\.disconnect\(\)/);
  assert.match(src, /micAnalyser\.disconnect\(\)/);
  assert.match(src, /midiAccess\.onstatechange = null/);
  assert.match(src, /window\.addEventListener\('pagehide', stopAll\)/);
});

test('studio fretboard3d.js pauses when hidden and disposes scene resources', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'studio', 'fretboard3d.js'), 'utf8');
  assert.match(src, /if \(document\.hidden\) \{ last = now; return; \}/);
  assert.match(src, /scene\.traverse\(/);
  assert.match(src, /obj\.geometry\.dispose\(\)/);
  assert.match(src, /m\.dispose\(\)/);
});

test('guitar-songs.json contains only MoodWave Originals or Public Domain entries', () => {
  const songs = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'server', 'data', 'guitar-songs.json'), 'utf8'));
  assert.ok(songs.length >= 6);
  for (const s of songs) {
    assert.match(s.artist, /(MoodWave Originals|Public Domain)/i, `${s.id} artist ${s.artist}`);
    assert.ok(typeof s.tab === 'string' && s.tab.includes('|'), `${s.id} tab`);
  }
});
