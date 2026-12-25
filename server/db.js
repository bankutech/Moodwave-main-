const mysql = require('mysql2/promise');
const config = require('./config');
const { HttpError } = require('./errors');

const pool = mysql.createPool(config.db);

async function query(sql, params) {
  try {
    const [rows] = await pool.query({ sql, timeout: 8000 }, params);
    return rows;
  } catch (err) {
    console.error('db:', err.code || err.message);
    throw new HttpError(503, 'Database unavailable');
  }
}

module.exports = { pool, query };
