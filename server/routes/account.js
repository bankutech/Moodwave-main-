const router = require('express').Router();
const { query } = require('../db');
const { requireAdmin } = require('../security');
const { HttpError } = require('../errors');
const { id, clamp } = require('../validate');
const { withAudioUrls } = require('./songs');

router.get('/analytics/moods', async (req, res) => {
  res.json(await query('SELECT mood, total_songs, total_plays FROM vw_mood_analytics ORDER BY total_plays DESC'));
});

router.get('/analytics/users/:userId', requireAdmin, async (req, res) => {
  const [row] = await query('SELECT id, username, favorite_mood, total_plays, favorite_count, songs_played, last_played FROM vw_user_activity WHERE id = ?', [id(req.params.userId, 'userId')]);
  if (!row) throw new HttpError(404, 'User not found');
  res.set('Cache-Control', 'no-store').json(row);
});

router.get('/recommendations/:userId', requireAdmin, async (req, res) => {
  const [rows] = await query('CALL sp_get_recommendations(?, ?)', [id(req.params.userId, 'userId'), clamp(req.query.limit, 5, 50)]);
  res.set('Cache-Control', 'no-store').json(withAudioUrls(rows));
});

router.post('/play/record', requireAdmin, async (req, res) => {
  const { userId, songId, playDuration } = req.body || {};
  await query('CALL sp_record_play(?, ?, ?)', [userId ? id(userId, 'userId') : null, id(songId, 'songId'), Math.max(Number.parseInt(playDuration, 10) || 0, 0)]);
  res.json({ success: true });
});

router.get('/favorites/:userId', requireAdmin, async (req, res) => {
  const rows = await query('SELECT s.*, f.added_at AS favorited_at FROM favorites f JOIN songs s ON f.song_id = s.id WHERE f.user_id = ? ORDER BY f.added_at DESC', [id(req.params.userId, 'userId')]);
  res.set('Cache-Control', 'no-store').json(withAudioUrls(rows));
});

router.post('/favorites', requireAdmin, async (req, res) => {
  const { userId, songId } = req.body || {};
  await query('INSERT IGNORE INTO favorites (user_id, song_id) VALUES (?, ?)', [id(userId, 'userId'), id(songId, 'songId')]);
  res.json({ success: true });
});

router.delete('/favorites/:userId/:songId', requireAdmin, async (req, res) => {
  await query('DELETE FROM favorites WHERE user_id = ? AND song_id = ?', [id(req.params.userId, 'userId'), id(req.params.songId, 'songId')]);
  res.json({ success: true });
});

module.exports = router;
