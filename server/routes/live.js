const router = require('express').Router();
const { query } = require('../db');
const { requireAdmin } = require('../security');
const { HttpError } = require('../errors');
const v = require('../validate');

const LIMITS = { artist_name: 100, stream_title: 200, description: 2000, category: 50, thumbnail_url: 255 };

const withLinks = (row) => ({
  ...row,
  embed_url: `https://www.youtube.com/embed/${encodeURIComponent(row.youtube_video_id)}?rel=0&modestbranding=1&autoplay=0&controls=1`,
  watch_url: `https://www.youtube.com/watch?v=${encodeURIComponent(row.youtube_video_id)}`,
});

function fields(body = {}) {
  const out = {};
  for (const [name, max] of Object.entries(LIMITS)) {
    const value = v.text(body[name], name, max);
    if (value !== undefined) out[name] = value;
  }
  if (out.thumbnail_url && !/^https:\/\//.test(out.thumbnail_url)) throw new HttpError(400, 'thumbnail_url must be https');
  if (body.youtube_video_id) out.youtube_video_id = v.videoId(body.youtube_video_id);
  if (body.is_live !== undefined) out.is_live = [true, 1, '1', 'true'].includes(body.is_live);
  return out;
}

async function update(column, value, body, res) {
  if (!['id', 'artist_name'].includes(column)) throw new HttpError(400, 'Invalid filter column');
  const changes = fields(body);
  if (!Object.keys(changes).length) throw new HttpError(400, 'No fields to update');
  const result = await query(`UPDATE live_streams SET ? WHERE ${column} = ?`, [changes, value]);
  if (!result.affectedRows) throw new HttpError(404, 'Live stream not found');
  res.json({ success: true });
}

const escapeLike = (str) => str.replace(/[\\%_]/g, '\\$&');

router.get('/', async (req, res) => {
  const { artist, category, is_live: isLive } = req.query;
  const where = [];
  const params = [];
  if (artist) { where.push("artist_name LIKE ? ESCAPE '\\\\'"); params.push(`%${escapeLike(v.text(artist, 'artist', 100))}%`); }
  if (category) { where.push('category = ?'); params.push(v.text(category, 'category', 50)); }
  if (isLive !== undefined) { where.push('is_live = ?'); params.push(isLive === 'true' || isLive === '1'); }
  const rows = await query(`SELECT * FROM live_streams ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY is_live DESC, artist_name`, params);
  res.set('Cache-Control', 'public, max-age=30').json(rows.map(withLinks));
});

router.get('/:id', async (req, res) => {
  const [row] = await query('SELECT * FROM live_streams WHERE id = ?', [v.id(req.params.id)]);
  if (!row) throw new HttpError(404, 'Live stream not found');
  res.json(withLinks(row));
});

router.post('/', requireAdmin, async (req, res) => {
  const row = fields(req.body);
  if (!row.artist_name || !row.stream_title || !row.youtube_video_id) throw new HttpError(400, 'artist_name, stream_title and youtube_video_id are required');
  const result = await query('INSERT INTO live_streams SET ?', [row]);
  res.status(201).json({ success: true, id: result.insertId });
});

router.put('/artist/:artistName', requireAdmin, (req, res) => update('artist_name', v.text(req.params.artistName, 'artist', 100, true), req.body, res));
router.put('/:id', requireAdmin, (req, res) => update('id', v.id(req.params.id), req.body, res));

router.delete('/:id', requireAdmin, async (req, res) => {
  const result = await query('DELETE FROM live_streams WHERE id = ?', [v.id(req.params.id)]);
  if (!result.affectedRows) throw new HttpError(404, 'Live stream not found');
  res.json({ success: true });
});

module.exports = router;
