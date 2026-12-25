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

async function fromFile(mood) {
  const songs = JSON.parse(await fs.readFile(path.join(config.publicDir, 'songs.json'), 'utf8'));
  return mood ? songs.filter((s) => String(s.mood).toLowerCase() === mood.toLowerCase()) : songs;
}

router.get('/songs', async (req, res) => {
  const mood = typeof req.query.mood === 'string' ? req.query.mood.slice(0, 50) : '';
  const sort = ['id', 'title', 'artist', 'mood'].includes(req.query.sort) ? req.query.sort : 'id';
  const order = String(req.query.order).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  let songs;
  try {
    songs = await query(`SELECT * FROM songs ${mood ? 'WHERE mood = ?' : ''} ORDER BY ${sort} ${order}`, mood ? [mood] : []);
    if (!mood && !songs.length) songs = await fromFile(mood);
  } catch {
    songs = await fromFile(mood);
  }
  res.json(withAudioUrls(songs));
});

module.exports = { router, withAudioUrls };
