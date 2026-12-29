const path = require('path');
const root = path.join(__dirname, '..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });

const int = (value, fallback) => Number.parseInt(value, 10) || fallback;
const loopback = ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST || 'localhost');

module.exports = {
  publicDir: path.join(root, 'public'),
  musicDir: process.env.MUSIC_DIR || path.join(root, 'music'),
  port: int(process.env.PORT, 3000),
  adminKey: process.env.ADMIN_KEY || '',
  lastfmKey: process.env.LASTFM_API_KEY || '',
  origins: (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  trustProxy: process.env.TRUST_PROXY !== undefined ? int(process.env.TRUST_PROXY, 0) : (process.env.VERCEL ? 1 : 0),
  isProd: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
  db: {
    host: process.env.DB_HOST,
    port: int(process.env.DB_PORT, 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 10,
    queueLimit: 100,
    connectTimeout: 5000,
    ...(process.env.DB_SSL_CA ? { ssl: { ca: require('fs').readFileSync(process.env.DB_SSL_CA) } } : { allowPublicKeyRetrieval: loopback }),
  },
};
