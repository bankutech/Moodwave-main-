const router = require('express').Router();
const crypto = require('crypto');
const { promisify } = require('util');
const { rateLimit } = require('express-rate-limit');
const { query } = require('../db');
const { HttpError } = require('../errors');
const v = require('../validate');

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'mw_session';
const DAYS = 30;
const EMPTY = { favs: [], lists: [] };

const attempts = rateLimit({ windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true, message: { error: 'Too many attempts. Try again later.' } });
const signups = rateLimit({ windowMs: 60 * 60_000, limit: 10, message: { error: 'Too many sign ups from here' } });

const sha = (value) => crypto.createHash('sha256').update(value).digest('hex');

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${key.toString('hex')}`;
}

async function passwordMatches(password, stored) {
  const [scheme, salt] = String(stored).split('$');
  const candidate = await hashPassword(password, scheme === 'scrypt' ? salt : 'no-such-user');
  return candidate.length === stored?.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(stored));
}

function password(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) throw new HttpError(400, 'Password must be 8 to 128 characters');
  return value;
}

const readToken = (req) => (req.headers.cookie || '').match(/(?:^|;\s*)mw_session=([a-f0-9]{64})/)?.[1];
const cookieOptions = (req) => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: req.secure || Boolean(process.env.VERCEL),
  path: '/',
});
const noStore = (res) => res.set('Cache-Control', 'no-store');

async function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await query('DELETE FROM sessions WHERE expires_at < NOW()');
  await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ? DAY)', [sha(token), userId, DAYS]);
  res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: DAYS * 86_400_000 });
}

async function signedIn(req, res, next) {
  const token = readToken(req);
  const [user] = token ? await query('SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > NOW()', [sha(token)]) : [];
  if (!user) throw new HttpError(401, 'Sign in first');
  req.user = user;
  next();
}

router.post('/auth/register', signups, async (req, res) => {
  const username = v.text(req.body?.username, 'username', 50, true);
  const email = v.text(req.body?.email, 'email', 100, true).toLowerCase();
  if (!/^[\w.-]{3,50}$/.test(username)) throw new HttpError(400, 'Username needs 3 or more letters, numbers, dots or dashes');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Email is invalid');
  const hash = await hashPassword(password(req.body.password));
  const taken = await query('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
  if (taken.length) throw new HttpError(409, 'That username or email is taken');
  let result;
  try {
    result = await query('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)', [username, email, hash]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'That username or email is taken');
    throw err;
  }
  await startSession(req, res, result.insertId);
  noStore(res).status(201).json({ username });
});

router.post('/auth/login', attempts, async (req, res) => {
  const username = v.text(req.body?.username, 'username', 50, true);
  const [user] = await query('SELECT id, username, password_hash FROM users WHERE username = ?', [username]);
  if (!(await passwordMatches(password(req.body.password), user?.password_hash || ''))) throw new HttpError(401, 'Wrong username or password');
  await startSession(req, res, user.id);
  noStore(res).json({ username: user.username });
});

router.post('/auth/logout', async (req, res) => {
  const token = readToken(req);
  if (token) await query('DELETE FROM sessions WHERE token_hash = ?', [sha(token)]);
  noStore(res).clearCookie(COOKIE, cookieOptions(req)).json({ success: true });
});

router.put('/me/password', attempts, signedIn, async (req, res) => {
  const [user] = await query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await passwordMatches(password(req.body?.current), user.password_hash))) throw new HttpError(403, 'Current password is wrong');
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(password(req.body.next)), req.user.id]);
  await query('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [req.user.id, sha(readToken(req))]);
  noStore(res).json({ success: true });
});

const str = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const normalizeLocalSrc = (raw) => {
  try {
    const url = new URL(raw, 'http://local');
    const decoded = decodeURIComponent(url.pathname);
    if (decoded.includes('..') || decoded.includes('\\')) return '';
    return url.pathname + url.search;
  } catch {
    return '';
  }
};
const tracks = (list) => (Array.isArray(list) ? list.slice(0, 500) : [])
  .filter((t) => typeof t?.src === 'string')
  .map((t) => ({
    src: normalizeLocalSrc(t.src),
    title: str(t.title, 200),
    artist: str(t.artist, 150),
    mood: str(t.mood, 50),
  }))
  .filter((t) => /^\/music\//.test(t.src) && t.src.length < 600);

function sanitizeRatings(ratings) {
  if (!ratings || typeof ratings !== 'object' || Array.isArray(ratings)) return undefined;
  const clean = {};
  for (const [k, val] of Object.entries(ratings).slice(0, 500)) {
    const key = normalizeLocalSrc(k);
    if (/^\/music\//.test(key) && key.length < 600 && Number.isInteger(val) && val >= 1 && val <= 5) {
      clean[key] = val;
    }
  }
  return Object.keys(clean).length ? clean : undefined;
}

function sanitizeGuitar(guitar) {
  if (!guitar || typeof guitar !== 'object') return undefined;
  const favSongs = (Array.isArray(guitar.favSongs) ? guitar.favSongs.slice(0, 100) : [])
    .map((id) => str(id, 80))
    .filter(Boolean);
  const recentSongs = (Array.isArray(guitar.recentSongs) ? guitar.recentSongs.slice(0, 30) : [])
    .filter((r) => r && typeof r.id === 'string')
    .map((r) => ({
      id: str(r.id, 80),
      title: str(r.title, 120),
      lastStep: Math.max(0, Number.parseInt(r.lastStep, 10) || 0),
      playedAt: Math.max(0, Number(r.playedAt) || 0),
    }));
  const practiceHistory = (Array.isArray(guitar.practiceHistory) ? guitar.practiceHistory.slice(0, 60) : [])
    .filter((h) => h && typeof h.lessonId === 'string')
    .map((h) => ({
      lessonId: str(h.lessonId, 80),
      title: str(h.title, 120),
      accuracy: Math.min(100, Math.max(0, Number.parseInt(h.accuracy, 10) || 0)),
      timingScore: Math.min(100, Math.max(0, Number.parseInt(h.timingScore, 10) || 0)),
      bpm: Math.min(240, Math.max(20, Number.parseInt(h.bpm, 10) || 80)),
      at: Math.max(0, Number(h.at) || 0),
    }));
  return { favSongs, recentSongs, practiceHistory };
}

async function library(userId) {
  const [row] = await query('SELECT data, version FROM user_library WHERE user_id = ?', [userId]);
  if (!row) return { data: EMPTY, version: 0 };
  return { data: typeof row.data === 'string' ? JSON.parse(row.data) : row.data, version: row.version };
}

router.get('/me/library', signedIn, async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ username: req.user.username, ...(await library(req.user.id)) });
});

router.put('/me/library', signedIn, async (req, res) => {
  const { data, version } = req.body || {};
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Number.isInteger(version) || version < 0) {
    throw new HttpError(400, 'data and non-negative integer version are required');
  }
  const guitar = sanitizeGuitar(data.guitar);
  const ratings = sanitizeRatings(data.ratings);
  const clean = JSON.stringify({
    favs: tracks(data.favs),
    lists: (Array.isArray(data.lists) ? data.lists.slice(0, 50) : []).map((l) => ({
      ...(typeof l?.id === 'string' && l.id.trim() ? { id: str(l.id.trim(), 64) } : {}),
      name: str(l?.name, 30) || 'My mix',
      items: tracks(l?.items),
    })),
    ...(ratings ? { ratings } : {}),
    ...(guitar ? { guitar } : {}),
  });
  const result = version === 0
    ? await query('INSERT IGNORE INTO user_library (user_id, data, version) VALUES (?, ?, 1)', [req.user.id, clean])
    : await query('UPDATE user_library SET data = ?, version = version + 1 WHERE user_id = ? AND version = ?', [clean, req.user.id, version]);
  if (!result.affectedRows) return noStore(res).status(409).json({ error: 'Library changed elsewhere', ...(await library(req.user.id)) });
  return noStore(res).json({ version: version + 1, data: JSON.parse(clean) });
});

module.exports = router;
module.exports.hashPassword = hashPassword;
