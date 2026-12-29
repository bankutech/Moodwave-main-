const router = require('express').Router();
const { streamLimit } = require('../security');
const v = require('../validate');

router.get('/audio/stream', streamLimit, (req, res) => {
  res.status(410).json({
    error: 'External audio extraction is disabled. Use authorized local library tracks or approved official embeds.',
  });
});

router.get('/audio/embed', streamLimit, (req, res) => {
  const raw = v.text(req.query.videoId, 'videoId', 120, true);
  const id = /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : v.videoId(raw);
  res.json({
    videoId: id,
    embed_url: `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1&autoplay=0&controls=1`,
    watch_url: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
    extraction: false,
  });
});

module.exports = router;
