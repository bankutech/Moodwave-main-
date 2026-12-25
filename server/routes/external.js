const router = require('express').Router();
const ytdl = require('@distube/ytdl-core');
const { streamLimit } = require('../security');
const { HttpError } = require('../errors');
const v = require('../validate');

router.get('/audio/stream', streamLimit, async (req, res) => {
  const raw = v.text(req.query.videoId, 'videoId', 120, true);
  const id = /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : v.videoId(raw);
  try {
    const stream = ytdl(`https://www.youtube.com/watch?v=${id}`, { filter: 'audioonly', quality: 'highestaudio' });
    res.setHeader('Content-Type', 'audio/mpeg');
    stream.on('error', () => {
      if (!res.headersSent) res.status(502).json({ error: 'Stream unavailable' });
      else res.end();
    });
    stream.pipe(res);
  } catch {
    throw new HttpError(502, 'Stream unavailable');
  }
});

module.exports = router;
