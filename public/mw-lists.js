(() => {
  const KEY = 'mw:lists';
  const RATINGS_KEY = 'mw:ratings';
  const newId = () => `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const keyOf = (src) => {
    if (window.mwPlayer?.trackKey) return window.mwPlayer.trackKey(src);
    try {
      const url = new URL(String(src || ''), location.origin);
      url.searchParams.delete('v');
      url.searchParams.sort();
      return url.pathname + url.search;
    } catch {
      return String(src || '').split('?v=')[0];
    }
  };
  const isLocal = (src) => {
    try {
      const url = new URL(String(src || ''), location.origin);
      return url.origin === location.origin && url.pathname.startsWith('/music/');
    } catch {
      return false;
    }
  };
  const normalizeList = (l) => ({
    id: typeof l?.id === 'string' && l.id ? l.id : newId(),
    name: String(l?.name || 'My mix').trim().slice(0, 30) || 'My mix',
    items: Array.isArray(l?.items) ? l.items.filter((i) => i && isLocal(i.src)) : [],
  });
  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved?.lists?.length) {
        return {
          open: Math.min(Math.max(saved.open || 0, 0), saved.lists.length - 1),
          lists: saved.lists.map(normalizeList),
        };
      }
    } catch {}
    return { open: 0, lists: [{ id: 'pl-default', name: 'My mix', items: [] }] };
  };
  const save = (state) => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const readRatings = () => {
    try {
      const r = JSON.parse(localStorage.getItem(RATINGS_KEY));
      return r && typeof r === 'object' && !Array.isArray(r) ? r : {};
    } catch {
      return {};
    }
  };
  const saveRatings = (r) => { try { localStorage.setItem(RATINGS_KEY, JSON.stringify(r)); } catch {} };
  const getRating = (src) => {
    const val = readRatings()[keyOf(src)];
    return Number.isInteger(val) && val >= 1 && val <= 5 ? val : 0;
  };
  const rate = (src, stars) => {
    if (!isLocal(src)) return 0;
    const key = keyOf(src);
    const ratings = readRatings();
    const clean = Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : 0;
    if (clean) ratings[key] = clean;
    else delete ratings[key];
    saveRatings(ratings);
    dispatchEvent(new Event('mw:library'));
    return clean;
  };

  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; return node; };
  const press = (node, fn) => { node.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return node; };

  function add(track) {
    if (!track?.src || !isLocal(track.src)) return 'Only authorized local tracks can be added';
    const state = read();
    const list = state.lists[state.open];
    const key = keyOf(track.src);
    if (list.items.some((s) => keyOf(s.src) === key)) return `Already in ${list.name}`;
    list.items.push(track);
    save(state);
    paint();
    return `Added to ${list.name}`;
  }

  function change(fn) {
    const state = read();
    fn(state, state.lists[state.open]);
    if (!state.lists.length) state.lists.push({ id: newId(), name: 'My mix', items: [] });
    state.open = Math.min(Math.max(state.open, 0), state.lists.length - 1);
    save(state);
    paint();
  }

  window.mwLists = { add, rate, getRating, keyOf };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  const results = document.getElementById('resultsGrid');
  if (!results) return;

  const style = el('style');
  style.textContent = `
    .mw-list-bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
    .mw-list-bar .chip{cursor:pointer}
    .mw-row-btn{width:32px;height:32px;flex-shrink:0;border:1px solid rgba(255,255,255,.16);border-radius:50%;background:none;color:rgba(244,242,238,.78);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:13px}
    .mw-row-btn:hover{color:#fff;background:rgba(255,255,255,.1)}
    .mw-row-btn[aria-pressed="true"]{border-color:#d946ef;color:#d946ef}
    .mw-empty{font:11px 'DM Mono',monospace;color:rgba(244,242,238,.56)}
  `;
  document.head.append(style);

  const wrap = el('section', 'results-section');
  wrap.id = 'listsWrap';
  const bar = el('div', 'mw-list-bar');
  const grid = el('div', results.className);
  wrap.append(el('div', 'results-title', 'Playlists'), bar, grid);
  results.closest('.results-section').before(wrap);

  const rowButton = (label, glyph, fn) => {
    const node = press(el('button', 'mw-row-btn', glyph), fn);
    node.type = 'button';
    node.setAttribute('aria-label', label);
    return node;
  };

  function paint() {
    if (!wrap.isConnected) return;
    const state = read();
    const list = state.lists[state.open];
    bar.replaceChildren(
      ...state.lists.map((l, i) => press(el('button', `chip${i === state.open ? ' active' : ''}`, `${l.name} (${l.items.length})`), () => change((s) => { s.open = i; }))),
      press(el('button', 'chip', '+ New'), () => {
        const name = prompt('Playlist name')?.trim().slice(0, 30);
        if (name) change((s) => { s.open = s.lists.push({ id: newId(), name, items: [] }) - 1; });
      }),
      press(el('button', 'chip', 'Rename'), () => {
        const next = prompt('Rename playlist', list.name)?.trim().slice(0, 30);
        if (next && next !== list.name) change((s, l) => { l.name = next; });
      }),
      press(el('button', 'chip', '▶ Play all'), () => { if (list.items.length) window.mwPlayer.play(list.items); }),
      press(el('button', 'chip', 'Delete list'), () => { if (confirm(`Delete ${list.name}?`)) change((s) => { s.lists.splice(s.open, 1); }); }),
    );
    if (!list.items.length) return grid.replaceChildren(el('div', 'mw-empty', 'Tap + on any track to add it here.'));
    grid.replaceChildren(...list.items.map((item, i) => {
      const card = press(el('div', 'result-card'), () => window.mwPlayer.play(list.items, i));
      const info = el('div', 'result-info');
      const r = getRating(item.src);
      info.append(el('div', 'result-title', item.title), el('div', 'result-artist', `${item.artist || item.mood}${r ? ` · ${'★'.repeat(r)}` : ''}`));
      const move = (to) => change((s, l) => { if (to >= 0 && to < l.items.length) l.items.splice(to, 0, ...l.items.splice(i, 1)); });
      const starBtn = rowButton(`Rate ${item.title} (${r || 0}/5)`, r ? `★${r}` : '☆', () => {
        const next = r >= 5 ? 0 : r + 1;
        rate(item.src, next);
        window.mwPlayer?.toast(next ? `Rated ${next}/5` : 'Rating cleared');
      });
      starBtn.setAttribute('aria-pressed', String(r > 0));
      card.append(info, starBtn, rowButton('Move up', '↑', () => move(i - 1)), rowButton('Move down', '↓', () => move(i + 1)), rowButton('Remove', '×', () => change((s, l) => { l.items.splice(i, 1); })));
      return card;
    }));
  }

  function decorate() {
    results.querySelectorAll('.result-card:not([data-listed])').forEach((card) => {
      card.dataset.listed = '1';
      card.append(rowButton('Add to playlist', '+', () => {
        const song = filteredTracks[Number(card.dataset.i)];
        if (song) window.mwPlayer.toast(add(window.mwPlayer.describe(song.audio_url)));
      }));
    });
  }

  addEventListener('mw:library', paint);
  new MutationObserver(decorate).observe(results, { childList: true });
  decorate();
  paint();
})();
