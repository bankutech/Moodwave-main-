const { HttpError } = require('./errors');

function text(value, name, max, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${name} is required`);
    return undefined;
  }
  if (typeof value !== 'string' || value.length > max) throw new HttpError(400, `${name} is invalid`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw new HttpError(400, `${name} is required`);
    return undefined;
  }
  return trimmed;
}

function id(value, name = 'id') {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(400, `${name} is invalid`);
  return n;
}

const clamp = (value, fallback, max) => Math.min(Math.max(Number.parseInt(value, 10) || fallback, 1), max);

function videoId(value) {
  const match = String(value).match(/(?:^|[?&]v=|youtu\.be\/|\/(?:embed|live|shorts|v)\/)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/);
  if (!match) throw new HttpError(400, 'youtube_video_id is invalid');
  return match[1];
}

module.exports = { text, id, clamp, videoId };
