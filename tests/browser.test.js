const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const skip = !process.env.CHROME_PATH && 'set CHROME_PATH to run browser tests';

test('playback carries over and playlists sync between two devices', { skip, timeout: 90_000 }, async (t) => {
  const music = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-music-'));
  const wav = Buffer.alloc(44 + 8000 * 30, 128);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34);
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  process.env.MUSIC_DIR = music;

  const app = require('../server/app');
  const { pool } = require('../server/db');
  const { chromium } = require('playwright-core');
  const [songs] = await pool.query('SELECT audio_url FROM songs');
  songs.forEach((s) => fs.writeFileSync(path.join(music, s.audio_url.split(/[\\/]/).pop()), wav));

  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--no-zygote', '--autoplay-policy=no-user-gesture-required'] });
  const name = `b${Date.now()}`;
  t.after(async () => {
    await browser.close();
    server.close();
    await pool.query('DELETE FROM users WHERE username = ?', [name]);
    await pool.end();
    fs.rmSync(music, { recursive: true, force: true });
  });

  const errors = [];
  const device = async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.route(/^https:/, (route) => route.abort());
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  };

  const phone = await device();
  await phone.goto(`${base}happy.html`);
  await phone.waitForSelector('.track-item');
  await phone.click('#mainPlayBtn');
  await phone.waitForTimeout(1500);
  await phone.goto(`${base}about.html`);
  await phone.waitForSelector('.mw-mini.on');

  await phone.goto(`${base}discover.html`);
  await phone.locator('#resultsGrid [aria-label="Add to playlist"]').first().click();
  await phone.getByRole('button', { name: 'Sign in to sync' }).click();
  await phone.fill('[name=username]', name);
  await phone.fill('[name=email]', `${name}@example.com`);
  await phone.fill('[name=password]', 'correct-horse');
  await phone.getByRole('button', { name: 'Create account' }).click();
  await phone.getByText(`Signed in as ${name}`).waitFor();
  await phone.waitForTimeout(1500);

  const laptop = await device();
  await laptop.goto(`${base}discover.html`);
  await laptop.getByRole('button', { name: 'Sign in to sync' }).click();
  await laptop.fill('[name=username]', name);
  await laptop.fill('[name=password]', 'correct-horse');
  await laptop.getByRole('button', { name: 'Sign in', exact: true }).click();
  await laptop.locator('#listsWrap .result-card').first().waitFor();

  await laptop.locator('#listsWrap [aria-label="Remove"]').click();
  await laptop.waitForTimeout(4000);
  await phone.reload();
  await phone.getByText(`Signed in as ${name}`).waitFor();
  assert.equal(await phone.locator('#listsWrap .result-card').count(), 0);

  const offline = await (await browser.newContext()).newPage();
  offline.on('pageerror', (e) => errors.push(e.message));
  await offline.goto(`${base}happy.html`);
  await offline.evaluate(() => navigator.serviceWorker.ready);
  await offline.reload();
  await offline.waitForSelector('.track-item');
  await offline.click('#mainPlayBtn');
  await offline.waitForTimeout(3000);
  assert.ok(await offline.evaluate(async () => (await (await caches.open('moodwave-audio')).keys()).length), 'track was saved');
  await offline.context().setOffline(true);
  await offline.reload();
  await offline.waitForSelector('.track-item');
  await offline.click('#mainPlayBtn');
  await offline.waitForTimeout(2000);
  assert.ok(await offline.locator('#audioEl').evaluate((a) => a.currentTime > 0), 'plays offline');

  await phone.getByRole('button', { name: 'Sign out' }).click();
  await phone.getByRole('button', { name: 'Sign in to sync' }).waitFor();
  assert.deepEqual(errors, []);
});
