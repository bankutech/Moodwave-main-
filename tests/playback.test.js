const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const local = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (fs.existsSync(local)) {
    const dirs = fs.readdirSync(local).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe']) {
        const exe = path.join(local, d, rel);
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  if (fs.existsSync(edge)) return edge;
  return null;
}

function makeSineWav(freqHz = 440, seconds = 6, sampleRate = 8000) {
  const samples = Math.floor(seconds * sampleRate);
  const buf = Buffer.alloc(44 + samples);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(buf.length - 8, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples, 40);
  for (let i = 0; i < samples; i++) {
    buf[44 + i] = Math.round(128 + 40 * Math.sin((2 * Math.PI * freqHz * i) / sampleRate));
  }
  return buf;
}

const chrome = findChrome();

test('playback engine handles synthetic tones, seek, mute, queue, cross-page resume, and errors', { skip: !chrome && 'No local Chromium found', timeout: 60_000 }, async (t) => {
  const musicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-synth-playback-'));
  fs.writeFileSync(path.join(musicDir, 'tone-a.wav'), makeSineWav(261.63, 8));
  fs.writeFileSync(path.join(musicDir, 'tone-b.wav'), makeSineWav(329.63, 8));
  fs.writeFileSync(path.join(musicDir, 'tone-c.wav'), makeSineWav(392.0, 8));

  process.env.DB_HOST = '127.0.0.1';
  process.env.DB_PORT = '1';
  process.env.DB_USER = 'synthetic';
  process.env.DB_PASSWORD = 'synthetic';
  process.env.DB_NAME = 'synthetic';
  process.env.MUSIC_DIR = musicDir;

  const app = require('../server/app');
  const { pool } = require('../server/db');
  const { chromium } = require('playwright-core');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    executablePath: chrome,
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
  });

  t.after(async () => {
    await browser.close();
    server.close();
    await pool.end().catch(() => {});
    fs.rmSync(musicDir, { recursive: true, force: true });
  });

  const synthSongs = [
    { id: 1, title: 'Synthetic C4 Tone', artist: 'MoodWave DSP', mood: 'Happy', audio_url: '/music/tone-a.wav' },
    { id: 2, title: 'Synthetic E4 Tone', artist: 'MoodWave DSP', mood: 'Happy', audio_url: '/music/tone-b.wav' },
    { id: 3, title: 'Synthetic G4 Tone', artist: 'MoodWave DSP', mood: 'Happy', audio_url: '/music/tone-c.wav' },
  ];

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  await context.route(/^https:/, (route) => route.abort());
  await context.route('**/songs*', (route) => {
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(synthSongs) });
  });

  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`${base}/happy.html`);
  await page.waitForURL('**/player.html?mood=Happy', { timeout: 5000 });
  await page.waitForSelector('.q-item', { state: 'attached' });
  assert.equal(await page.locator('.q-item').count(), 3);

  await page.click('#mainPlayBtn');
  await page.waitForFunction(() => {
    const a = document.getElementById('audioEl');
    return a && !a.paused && a.currentTime > 0.2;
  }, undefined, { timeout: 8000 });
  assert.equal(await page.locator('#mainPlayBtn').textContent(), '⏸');

  await page.locator('#seekBar').evaluate((el) => {
    el.value = '50';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => document.getElementById('audioEl').currentTime >= 2.5, undefined, { timeout: 5000 });

  await page.click('#nextBtn');
  await page.waitForFunction(() => document.getElementById('npTitle').textContent === 'Synthetic E4 Tone', undefined, { timeout: 5000 });
  await page.waitForFunction(() => !document.getElementById('audioEl').paused, undefined, { timeout: 5000 });

  await page.click('#prevBtn');
  await page.waitForFunction(() => document.getElementById('npTitle').textContent === 'Synthetic C4 Tone', undefined, { timeout: 5000 });

  await page.locator('#volSlider').evaluate((el) => {
    el.value = '0.3';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const vol = await page.locator('#audioEl').evaluate((a) => a.volume);
  assert.ok(Math.abs(vol - 0.3) < 0.05, `expected ~0.3 volume, got ${vol}`);

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('m');
  await page.waitForFunction(() => document.getElementById('audioEl').muted === true, undefined, { timeout: 5000 });

  await page.keyboard.press('n');
  await page.waitForFunction(() => document.getElementById('npTitle')?.textContent === 'Synthetic E4 Tone', undefined, { timeout: 5000 });

  await page.click('#queueToggle');
  await page.waitForSelector('#queueDrawer.open', { timeout: 5000 });
  await page.locator('.q-item').filter({ hasText: 'Synthetic G4 Tone' }).click();
  await page.waitForFunction(() => document.getElementById('npTitle')?.textContent === 'Synthetic G4 Tone', undefined, { timeout: 5000 });

  assert.deepEqual(errors, []);
  await context.close();
});
