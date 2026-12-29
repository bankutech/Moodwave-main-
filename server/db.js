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
    if (err.code === 'ER_DUP_ENTRY') {
      const dup = new HttpError(409, 'Duplicate entry');
      dup.code = 'ER_DUP_ENTRY';
      throw dup;
    }
    throw new HttpError(503, 'Database unavailable');
  }
}

module.exports = { pool, query };
