const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { chromium } = require('playwright-core');

function makeToneWav(freqHz = 440, seconds = 2, sampleRate = 22050) {
  const numSamples = Math.floor(seconds * sampleRate);
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);
  for (let i = 0; i < numSamples; i++) {
    const amp = Math.sin(2 * Math.PI * freqHz * (i / sampleRate)) * 0.25;
    buf.writeInt16LE(Math.round(amp * 32767), 44 + i * 2);
  }
  return buf;
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

test('playback engine handles ambient fallback, volume/mute, local import, Categories tagging, and direct play', async (t) => {
  const executablePath = findBrowser();
  if (!executablePath) return t.skip('No local Chromium/Edge found');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-play-'));
  const wavPath = path.join(tmpDir, 'Synthetic-C4.wav');
  fs.writeFileSync(wavPath, makeToneWav(261.63, 2));

  const app = express();
  app.use(express.static(path.join(__dirname, '..', 'public')));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  t.after(async () => {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  await context.route(/^https:/, (route) => route.abort());

  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`${base}/happy.html`);
  await page.waitForURL('**/player.html?mood=Happy', { timeout: 5000 });

  await page.click('#mainPlayBtn');
  await page.waitForFunction(() => document.getElementById('mainPlayBtn')?.textContent === '⏸', undefined, { timeout: 5000 });
  assert.equal(await page.locator('#npTitle').textContent(), 'Happy Ambient Preview');
  assert.equal(await page.locator('#deckBadge').textContent(), 'Ambient Preview');
  assert.equal(await page.locator('#personal').evaluate((d) => d.open), false);

  await page.locator('#volSlider').evaluate((el) => {
    el.value = '0.3';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const vol = await page.locator('#audioEl').evaluate((a) => a.volume);
  assert.ok(Math.abs(vol - 0.3) < 0.05, `expected ~0.3 volume, got ${vol}`);

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('m');
  await page.waitForFunction(() => document.getElementById('audioEl').muted === true, undefined, { timeout: 5000 });

  await page.click('#openPersonal');
  await page.setInputFiles('#localFile', wavPath);
  await page.waitForFunction(() => document.getElementById('personalBody')?.textContent.includes('Synthetic-C4'), undefined, { timeout: 8000 });

  await page.locator('#personal article select[aria-label^="Mood tag"]').selectOption('Chill');
  await page.click('#personal [data-view="Categories"]');
  await page.waitForFunction(() => [...document.querySelectorAll('.mw-cat-row button')].some((b) => b.textContent === 'Chill (1)'), undefined, { timeout: 5000 });

  await page.locator('.mw-cat-row button', { hasText: 'Chill (1)' }).click();
  await page.locator('.mw-play-cat').click();
  await page.waitForFunction(() => {
    const a = document.getElementById('audioEl');
    return a && !a.paused && document.getElementById('npTitle')?.textContent === 'Synthetic-C4';
  }, undefined, { timeout: 8000 });

  assert.deepEqual(errors, []);
  await context.close();
});
