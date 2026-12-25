function mwMerge(base, mine, theirs) {
  const trackKey = (t) => t.src.split('?v=')[0].split('/').pop();
  const three = (b, m, t, key) => {
    const [was, here, there] = [b, m, t].map((list) => new Map(list.map((x) => [key(x), x])));
    return [...new Set([...here.keys(), ...there.keys()])]
      .filter((k) => (here.has(k) && there.has(k)) || !was.has(k))
      .map((k) => here.get(k) || there.get(k));
  };
  const byName = (l) => l.name;
  const items = (data, name) => data.lists.find((l) => l.name === name)?.items || [];
  const out = {
    favs: three(base.favs, mine.favs, theirs.favs, trackKey),
    lists: three(base.lists, mine.lists, theirs.lists, byName).map(({ name }) => ({
      name,
      items: three(items(base, name), items(mine, name), items(theirs, name), trackKey),
    })),
  };
  if (mine.guitar || theirs.guitar) {
    const gBase = base.guitar || { favSongs: [], recentSongs: [], practiceHistory: [] };
    const gMine = mine.guitar || { favSongs: [], recentSongs: [], practiceHistory: [] };
    const gTheirs = theirs.guitar || { favSongs: [], recentSongs: [], practiceHistory: [] };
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
