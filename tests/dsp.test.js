const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

function extractDetectPitch() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'studio', 'practice.js'), 'utf8');
  const start = src.indexOf('export function detectPitch(');
  const end = src.indexOf('\nexport function createPracticeController', start);
  const fnCode = src.slice(start, end).replace('export function detectPitch', 'function detectPitch');
  const ctx = { Float32Array, Math, Number };
  vm.runInNewContext(`${fnCode}\nthis.detectPitch = detectPitch;`, ctx);
  return ctx.detectPitch;
}

function makeSine(freq, sampleRate, length = 2048, amp = 0.5) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) buf[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  return buf;
}

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
  return sorted[idx];
}

test('DSP benchmark across 44.1kHz and 48kHz, calibration, latency, and silence false positives', () => {
  const detectPitch = extractDetectPitch();
  const midis = [40, 43, 45, 48, 50, 52, 55, 57, 59, 60, 64, 67, 69, 72, 76];
  const errors = [];
  const latencies = [];

  for (const sr of [44100, 48000]) {
    for (const refHz of [432, 440, 442]) {
      for (const midi of midis) {
        const freq = refHz * (2 ** ((midi - 69) / 12));
        const buf = makeSine(freq, sr, 2048, 0.45);
        const t0 = performance.now();
        const res = detectPitch(buf, sr, refHz);
        latencies.push(performance.now() - t0);
        assert.ok(res, `missing detection midi=${midi} sr=${sr} ref=${refHz}`);
        assert.equal(res.midi, midi, `wrong midi for freq=${freq.toFixed(2)} sr=${sr} ref=${refHz}`);
        errors.push(Math.abs(res.cents));
      }
    }
  }

  errors.sort((a, b) => a - b);
  latencies.sort((a, b) => a - b);
  const medianCents = percentile(errors, 0.5);
  const p95Cents = percentile(errors, 0.95);
  const medianMs = percentile(latencies, 0.5);
  const p95Ms = percentile(latencies, 0.95);

  console.log(`DSP_BENCH trials=${errors.length} median_cents=${medianCents} p95_cents=${p95Cents} median_ms=${medianMs.toFixed(2)} p95_ms=${p95Ms.toFixed(2)}`);

  assert.ok(medianCents <= 10, `median cents ${medianCents} > 10`);
  assert.ok(p95Cents <= 25, `p95 cents ${p95Cents} > 25`);

  let falsePositives = 0;
  for (let i = 0; i < 20; i++) {
    const lowNoise = new Float32Array(2048);
    for (let j = 0; j < lowNoise.length; j++) lowNoise[j] = ((Math.sin(j * 12.9898 + i) * 43758.5453) % 1) * 0.005;
    if (detectPitch(lowNoise, 44100, 440) !== null) falsePositives++;
  }
  assert.equal(falsePositives, 0, 'silence/low-noise false positives');
});

test('practice.js has honest polyphony limitation note and MIDI disconnect cleanup', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'studio', 'practice.js'), 'utf8');
  assert.match(src, /monophonic pitch detection/);
  assert.match(src, /input\.state === 'disconnected'/);
  assert.match(src, /id="pracCalib"/);
  assert.doesNotMatch(src, /fetch\(.*mic|upload.*audio/i);
});
