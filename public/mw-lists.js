(() => {
  const KEY = 'mw:lists';
  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved?.lists?.length) return saved;
    } catch {}
    return { open: 0, lists: [{ name: 'My mix', items: [] }] };
  };
  const save = (state) => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; return node; };
  const press = (node, fn) => { node.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return node; };

  function add(track) {
    const state = read();
    const list = state.lists[state.open];
    if (list.items.some((s) => s.src === track.src)) return `Already in ${list.name}`;
    list.items.push(track);
    save(state);
    paint();
    return `Added to ${list.name}`;
  }

  function change(fn) {
    const state = read();
    fn(state, state.lists[state.open]);
    if (!state.lists.length) state.lists.push({ name: 'My mix', items: [] });
    state.open = Math.min(state.open, state.lists.length - 1);
    save(state);
    paint();
  }

  window.mwLists = { add };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  const results = document.getElementById('resultsGrid');
  if (!results) return;

  const style = el('style');
  style.textContent = `
    .mw-list-bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
    .mw-list-bar .chip{cursor:pointer}
    .mw-row-btn{width:26px;height:26px;flex-shrink:0;border:1px solid rgba(255,255,255,.12);border-radius:50%;background:none;color:rgba(255,255,255,.6);cursor:pointer}
    .mw-row-btn:hover{color:#fff;background:rgba(255,255,255,.08)}
    .mw-empty{font:11px 'DM Mono',monospace;color:rgba(255,255,255,.35)}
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
        if (name) change((s) => { s.open = s.lists.push({ name, items: [] }) - 1; });
      }),
      press(el('button', 'chip', '▶ Play all'), () => { if (list.items.length) window.mwPlayer.play(list.items); }),
      press(el('button', 'chip', 'Delete list'), () => { if (confirm(`Delete ${list.name}?`)) change((s) => { s.lists.splice(s.open, 1); }); }),
    );
    if (!list.items.length) return grid.replaceChildren(el('div', 'mw-empty', 'Tap + on any track to add it here.'));
    grid.replaceChildren(...list.items.map((item, i) => {
      const card = press(el('div', 'result-card'), () => window.mwPlayer.play(list.items, i));
      const info = el('div', 'result-info');
      info.append(el('div', 'result-title', item.title), el('div', 'result-artist', item.artist || item.mood));
      const move = (to) => change((s, l) => { if (to >= 0 && to < l.items.length) l.items.splice(to, 0, ...l.items.splice(i, 1)); });
      card.append(info, rowButton('Move up', '↑', () => move(i - 1)), rowButton('Move down', '↓', () => move(i + 1)), rowButton('Remove', '×', () => change((s, l) => { l.items.splice(i, 1); })));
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
