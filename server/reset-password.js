const { pool } = require('./db');
const { hashPassword } = require('./routes/auth');

async function main() {
  const [username, password] = process.argv.slice(2);
  if (!username || !password || password.length < 8) throw new Error('Usage: npm run reset-password -- <username> <new password, 8+ characters>');
  const [result] = await pool.query('UPDATE users SET password_hash = ? WHERE username = ?', [await hashPassword(password), username]);
  if (!result.affectedRows) throw new Error('No such user');
  await pool.query('DELETE s FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.username = ?', [username]);
  console.log('Password reset');
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => pool.end());
