const app = require('./app');
const config = require('./config');
const { pool } = require('./db');

const server = app.listen(config.port, () => console.log(`MoodWave on http://localhost:${config.port}`));

function shutdown() {
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
