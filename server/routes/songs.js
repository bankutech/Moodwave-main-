const router = require('express').Router();
const fs = require('fs/promises');
const path = require('path');
const config = require('../config');
const { query } = require('../db');

const withAudioUrls = (songs) => songs.map((song) => {
  if (!song.audio_url || /^https?:/.test(song.audio_url)) return song;
  const file = String(song.audio_url).split(/[\\/]/).pop();
  return { ...song, audio_url: `/music/${encodeURIComponent(file)}` };
});

let cachedStaticSongs = null;
async function fromFile(mood) {
  if (!cachedStaticSongs) {
    cachedStaticSongs = JSON.parse(await fs.readFile(path.join(config.publicDir, 'songs.json'), 'utf8'));
  }
  return mood ? cachedStaticSongs.filter((s) => String(s.mood).toLowerCase() === mood.toLowerCase()) : cachedStaticSongs;
}

router.get('/songs', async (req, res) => {
  const mood = typeof req.query.mood === 'string' ? req.query.mood.trim().slice(0, 50) : '';
  const sort = ['id', 'title', 'artist', 'mood'].includes(req.query.sort) ? req.query.sort : 'id';
  const order = String(req.query.order).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  const rawLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : null;
  const rawOffset = Number.parseInt(req.query.offset, 10);
  const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? Math.min(rawOffset, 10000) : 0;

  let songs;
  let source = 'database';
  try {
    const params = mood ? [mood] : [];
    const pageSql = limit ? ' LIMIT ? OFFSET ?' : '';
    if (limit) params.push(limit, offset);
    songs = await query(`SELECT * FROM songs ${mood ? 'WHERE mood = ?' : ''} ORDER BY ${sort} ${order}${pageSql}`, params);
    if (!mood && !offset && !songs.length) {
      source = 'degraded-static';
      songs = await fromFile(mood);
      if (limit) songs = songs.slice(offset, offset + limit);
    }
  } catch {
    source = 'degraded-static';
    songs = await fromFile(mood);
    if (limit) songs = songs.slice(offset, offset + limit);
  }
  res.set('X-MoodWave-Catalog', source);
  res.set('Cache-Control', source === 'database' ? 'public, max-age=60' : 'no-store');
  res.json(withAudioUrls(songs));
});

module.exports = { router, withAudioUrls };
