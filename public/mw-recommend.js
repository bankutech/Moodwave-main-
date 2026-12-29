(function (root) {
  function trackKey(src) {
    const raw = String(src || '');
    try {
      const url = new URL(raw, 'http://local');
      url.searchParams.delete('v');
      url.searchParams.sort();
      return url.pathname + url.search;
    } catch {
      return raw.split('?v=')[0];
    }
  }

  function norm(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function rankTracks(tracks, opts = {}) {
    const mood = norm(opts.mood);
    const query = norm(opts.query);
    const favKeys = new Set((opts.favs || []).map((f) => trackKey(f?.src || f)));
    const recentKeys = new Set((opts.recent || []).map((r) => trackKey(r?.src || r)));
    const ratings = opts.ratings && typeof opts.ratings === 'object' ? opts.ratings : {};
    const onlyFavs = Boolean(opts.onlyFavs);
    const sort = opts.sort || 'recommended';

    const scored = [];
    for (const track of Array.isArray(tracks) ? tracks : []) {
      if (!track || typeof track.audio_url !== 'string') continue;
      const key = trackKey(track.audio_url);
      const tMood = norm(track.mood);
      const tTitle = norm(track.title);
      const tArtist = norm(track.artist);

      if (mood && tMood !== mood) continue;
      if (onlyFavs && !favKeys.has(key)) continue;

      let queryScore = 0;
      if (query) {
        const words = query.split(' ').filter(Boolean);
        const hay = `${tTitle} ${tArtist} ${tMood}`;
        if (!words.every((w) => hay.includes(w))) continue;
        queryScore = tTitle.startsWith(query) ? 30 : tTitle.includes(query) ? 20 : 10;
      }

      const reasons = [];
      let score = queryScore;

      if (mood && tMood === mood) {
        score += 10;
        reasons.push(`Matches ${track.mood}`);
      }
      const isFav = favKeys.has(key);
      if (isFav) {
        score += 25;
        reasons.push('Favourite');
      }
      const rating = Number.isInteger(ratings[key]) && ratings[key] >= 1 && ratings[key] <= 5 ? ratings[key] : 0;
      if (rating) {
        score += rating * 6;
        reasons.push(`Rated ${rating}/5`);
      }
      if (recentKeys.has(key)) {
        score += 5;
        reasons.push('Recently played');
      }
      if (query && queryScore > 0) {
        reasons.push('Matches search');
      }

      scored.push({
        track,
        key,
        score,
        rating,
        isFav,
        reason: reasons.length ? reasons.join(' · ') : (track.mood ? `${track.mood} catalog` : 'Local catalog'),
      });
    }

    scored.sort((a, b) => {
      if (sort === 'alpha') {
        return norm(a.track.title).localeCompare(norm(b.track.title))
          || norm(a.track.artist).localeCompare(norm(b.track.artist))
          || a.key.localeCompare(b.key);
      }
      if (sort === 'default') {
        return (Number(a.track.id) || 0) - (Number(b.track.id) || 0) || a.key.localeCompare(b.key);
      }
      return (b.score - a.score)
        || norm(a.track.title).localeCompare(norm(b.track.title))
        || norm(a.track.artist).localeCompare(norm(b.track.artist))
        || a.key.localeCompare(b.key);
    });

    return scored;
  }

  const api = { rankTracks, trackKey, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.mwRecommend = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
