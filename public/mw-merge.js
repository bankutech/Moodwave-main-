function mwMerge(base, mine, theirs) {
  const trackKey = (t) => {
    const raw = String(t?.src || '');
    try {
      const url = new URL(raw, 'http://local');
      url.searchParams.delete('v');
      url.searchParams.sort();
      return url.pathname + url.search;
    } catch {
      return raw.split('?v=')[0];
    }
  };
  const three = (b = [], m = [], t = [], key) => {
    const [was, here, there] = [b, m, t].map((list) => new Map((list || []).map((x) => [key(x), x])));
    return [...new Set([...here.keys(), ...there.keys()])]
      .filter((k) => (here.has(k) && there.has(k)) || !was.has(k))
      .map((k) => here.get(k) || there.get(k));
  };
  const listKey = (l) => l?.id || `name:${l?.name || ''}`;
  const findList = (data, key) => (data?.lists || []).find((l) => listKey(l) === key);
  const items = (data, key) => findList(data, key)?.items || [];

  const mergedLists = three(base?.lists, mine?.lists, theirs?.lists, listKey).map((entry) => {
    const key = listKey(entry);
    const bList = findList(base, key);
    const mList = findList(mine, key);
    const tList = findList(theirs, key);
    const name = mList && bList && mList.name !== bList.name
      ? mList.name
      : (tList?.name || mList?.name || entry.name || 'My mix');
    const merged = {
      ...(entry.id ? { id: entry.id } : {}),
      name,
      items: three(items(base, key), items(mine, key), items(theirs, key), trackKey),
    };
    return merged;
  });

  const out = {
    favs: three(base?.favs, mine?.favs, theirs?.favs, trackKey),
    lists: mergedLists,
  };

  if (base?.ratings || mine?.ratings || theirs?.ratings) {
    const rBase = base?.ratings || {};
    const rMine = mine?.ratings || {};
    const rTheirs = theirs?.ratings || {};
    const ratings = {};
    const keys = new Set([...Object.keys(rMine), ...Object.keys(rTheirs)]);
    keys.forEach((k) => {
      const mVal = rMine[k];
      const tVal = rTheirs[k];
      const bVal = rBase[k];
      const chosen = mVal !== bVal ? mVal : tVal;
      if (Number.isInteger(chosen) && chosen >= 1 && chosen <= 5) ratings[k] = chosen;
    });
    if (Object.keys(ratings).length) out.ratings = ratings;
  }

  if (mine?.guitar || theirs?.guitar) {
    const gBase = base?.guitar || { favSongs: [], recentSongs: [], practiceHistory: [] };
    const gMine = mine?.guitar || { favSongs: [], recentSongs: [], practiceHistory: [] };
    const gTheirs = theirs?.guitar || { favSongs: [], recentSongs: [], practiceHistory: [] };
    const favSongs = three(gBase.favSongs || [], gMine.favSongs || [], gTheirs.favSongs || [], (id) => id);
    const recentMap = new Map();
    [...(gTheirs.recentSongs || []), ...(gMine.recentSongs || [])].forEach((r) => {
      const prev = recentMap.get(r.id);
      if (!prev || r.playedAt > prev.playedAt) recentMap.set(r.id, r);
    });
    const histMap = new Map();
    [...(gTheirs.practiceHistory || []), ...(gMine.practiceHistory || [])].forEach((h) => {
      histMap.set(`${h.lessonId}:${h.at}`, h);
    });
    out.guitar = {
      favSongs,
      recentSongs: [...recentMap.values()].sort((a, b) => b.playedAt - a.playedAt).slice(0, 12),
      practiceHistory: [...histMap.values()].sort((a, b) => b.at - a.at).slice(0, 40),
    };
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = mwMerge;
