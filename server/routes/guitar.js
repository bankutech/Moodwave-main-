const fs = require('fs');
const path = require('path');
const router = require('express').Router();
const { HttpError } = require('../errors');
const v = require('../validate');

const SONGS_PATH = path.join(__dirname, '..', 'data', 'guitar-songs.json');
let cachedSongs = null;
const readSongs = () => {
  if (!cachedSongs) cachedSongs = JSON.parse(fs.readFileSync(SONGS_PATH, 'utf8'));
  return cachedSongs;
};

router.get('/songs', (req, res) => {
  const q = (v.text(req.query.q, 'q', 80) || '').toLowerCase();
  const difficulty = (v.text(req.query.difficulty, 'difficulty', 30) || '').toLowerCase();
  const guitarType = (v.text(req.query.guitarType, 'guitarType', 30) || '').toLowerCase();

  let list = readSongs();
  if (q) {
    list = list.filter((s) =>
      s.title.toLowerCase().includes(q) ||
      s.artist.toLowerCase().includes(q) ||
      s.techniques.some((t) => t.toLowerCase().includes(q))
    );
  }
  if (difficulty && difficulty !== 'all') {
    list = list.filter((s) => s.difficulty.toLowerCase() === difficulty);
  }
  if (guitarType && guitarType !== 'all') {
    list = list.filter((s) => s.guitarType.toLowerCase() === guitarType);
  }
  res.set('Cache-Control', 'public, max-age=300').json(list);
});

router.get('/songs/:id', (req, res) => {
  const songId = v.text(req.params.id, 'id', 80, true);
  const song = readSongs().find((s) => s.id === songId);
  if (!song) throw new HttpError(404, 'Guitar song not found');
  res.set('Cache-Control', 'public, max-age=300').json(song);
});

module.exports = router;
