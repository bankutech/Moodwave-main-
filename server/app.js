const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { pool } = require('./db');
const security = require('./security');

const app = express();
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');
app.use((req, res, next) => {
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});
app.use(security.headers);
if (config.origins.length) app.use(cors({ origin: config.origins }));
app.use('/api/me', express.json({ limit: '512kb' }));
app.use(express.json({ limit: '32kb' }));

app.get('/livez', (req, res) => {
  res.json({ ok: true });
});

app.get('/readyz', async (req, res) => {
  const required = ['DB_HOST', 'DB_USER', 'DB_NAME'];
  const missing = required.filter((key) => !process.env[key]);
  const database = missing.length ? false : await pool.query('SELECT 1').then(() => true, () => false);
  const ready = database && missing.length === 0;
  res.status(ready ? 200 : 503).json({ ok: ready, database, ...(missing.length ? { missing } : {}) });
});

app.get('/healthz', async (req, res) => {
  const database = await pool.query('SELECT 1').then(() => true, () => false);
  res.status(database ? 200 : 503).json({ ok: database, database });
});

app.use('/music', express.static(config.musicDir, { dotfiles: 'deny', index: false }));
app.get('/sw.js', (req, res) => {
  res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(config.publicDir, 'sw.js'));
});
app.get('/manifest.webmanifest', (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.type('application/manifest+json');
  res.sendFile(path.join(config.publicDir, 'manifest.webmanifest'));
});
app.use('/vendor/three/controls', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'examples', 'jsm', 'controls'), { dotfiles: 'deny', index: false }));
app.use('/vendor/three/loaders', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'examples', 'jsm', 'loaders'), { dotfiles: 'deny', index: false }));
app.use('/vendor/three/environments', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'examples', 'jsm', 'environments'), { dotfiles: 'deny', index: false }));
app.use('/vendor/three/utils', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'examples', 'jsm', 'utils'), { dotfiles: 'deny', index: false }));
app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'build'), { dotfiles: 'deny', index: false }));
app.use(express.static(config.publicDir, { dotfiles: 'deny' }));

app.use(require('./routes/songs').router);
app.use('/api', security.apiLimit);
app.use('/api/live-streams', require('./routes/live'));
app.use('/api/guitar', require('./routes/guitar'));
app.use('/api', require('./routes/auth'));
app.use('/api', require('./routes/external'));
app.use('/api', require('./routes/account'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  const isBadJson = err instanceof SyntaxError && err.status === 400 && 'body' in err;
  const status = isBadJson ? 400 : (err.status || 500);
  if (status >= 500) console.error(`[${req.id}]`, err.expose ? err.message : err.stack);
  if (res.headersSent) return next(err);
  return res.status(status).json({
    error: isBadJson ? 'Invalid JSON body' : (err.expose ? err.message : 'Something went wrong'),
    ...(status >= 500 ? { requestId: req.id } : {}),
  });
});

module.exports = app;
