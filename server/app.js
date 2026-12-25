const path = require('path');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { pool } = require('./db');
const security = require('./security');

const app = express();
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');
app.use(security.headers);
if (config.origins.length) app.use(cors({ origin: config.origins }));
app.use('/api/me', express.json({ limit: '512kb' }));
app.use(express.json({ limit: '32kb' }));

app.get('/healthz', async (req, res) => {
  const database = await pool.query('SELECT 1').then(() => true, () => false);
  res.json({ ok: true, database });
});

app.use('/music', express.static(config.musicDir, { dotfiles: 'deny', index: false }));
app.use('/vendor/three/controls', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'examples', 'jsm', 'controls'), { dotfiles: 'deny', index: false }));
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
  const status = err.status || 500;
  if (status >= 500) console.error(err.expose ? err.message : err.stack);
  if (res.headersSent) return next(err);
  return res.status(status).json({ error: err.expose ? err.message : 'Something went wrong' });
});

module.exports = app;
