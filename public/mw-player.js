(() => {
  const NOW = 'mw:now';
  const RECENT = 'mw:recent';
  const read = (store, key, fallback) => { try { return JSON.parse(store.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); } catch {} };
  const fileOf = (src) => { try { return decodeURIComponent(src.split('?')[0].split('/').pop()); } catch { return src; } };
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; return node; };

  let catalog = [];
  let active = null;
  let track = read(sessionStorage, NOW, null);
  let leaving = false;

  const FAVS = 'mw:favs';
  const prefs = { volume: null, muted: false, rate: 1, shuffle: false, repeat: false, ...read(localStorage, 'mw:prefs', {}) };
  const savePrefs = () => write(localStorage, 'mw:prefs', prefs);
  let sleepAt = read(sessionStorage, 'mw:sleep', 0);

  const mini = new Audio();
  mini.preload = 'metadata';

  const style = el('style');
  style.textContent = `
    .mw-mini{position:fixed;left:16px;right:16px;bottom:16px;max-width:460px;margin-left:auto;z-index:900;display:none;align-items:center;gap:12px;padding:12px 14px;background:rgba(6,4,16,.94);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(16px);color:#fff;font-family:'Syne',sans-serif}
    .mw-mini.on{display:flex}
    .mw-mini-info{flex:1;min-width:0}
    .mw-mini-title,.mw-mini-artist{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mw-mini-title{font-size:13px;font-weight:700}
    .mw-mini-artist{font:10px 'DM Mono',monospace;letter-spacing:1px;color:rgba(255,255,255,.4)}
    .mw-mini button{width:32px;height:32px;flex-shrink:0;border:1px solid rgba(255,255,255,.14);border-radius:50%;background:none;color:#fff;cursor:pointer;font-size:12px}
    .mw-mini button:hover{background:rgba(255,255,255,.08)}
    .mw-mini-bar{position:absolute;left:0;top:-1px;height:1px;width:0;background:#d946ef}
    .mw-mini-more{display:none;position:absolute;right:0;bottom:calc(100% + 6px);left:0;gap:6px;flex-wrap:wrap;padding:10px;background:rgba(6,4,16,.96);border:1px solid rgba(255,255,255,.1)}
    .mw-mini-more.on{display:flex}
    .mw-mini .mw-mini-more button{width:auto;border-radius:0;padding:0 10px;font:10px 'DM Mono',monospace;letter-spacing:1px}
    .mw-mini .mw-mini-more button[aria-pressed="true"]{border-color:#d946ef;color:#d946ef}
    .mw-mini-seek{position:absolute;left:0;right:0;top:-6px;height:12px;cursor:pointer}
    .mw-toast{position:fixed;top:84px;left:50%;transform:translateX(-50%);z-index:1200;padding:10px 16px;background:rgba(6,4,16,.96);border:1px solid rgba(255,255,255,.14);color:#fff;font:11px 'DM Mono',monospace;letter-spacing:1px;white-space:pre;pointer-events:none}
    body:has(.mw-mini.on){padding-bottom:90px}
  `;
  document.head.append(style);

  const bar = el('div', 'mw-mini');
  const progress = el('div', 'mw-mini-bar');
  const info = el('div', 'mw-mini-info');
  const title = el('div', 'mw-mini-title');
  const artist = el('div', 'mw-mini-artist');
  info.append(title, artist);
  const button = (label, glyph, onClick) => {
    const node = el('button', '', glyph);
    node.type = 'button';
    node.setAttribute('aria-label', label);
    node.addEventListener('click', onClick);
    return node;
  };
  const toggle = button('Play or pause', '▶', () => (mini.paused ? resume() : mini.pause()));
  const seek = el('div', 'mw-mini-seek');
  seek.addEventListener('click', (e) => {
    const box = seek.getBoundingClientRect();
    if (mini.duration) mini.currentTime = ((e.clientX - box.left) / box.width) * mini.duration;
  });
  const more = el('div', 'mw-mini-more');
  const fav = button('Favourite', '♡ SAVE', toggleFav);
  const shuffle = button('Shuffle', 'SHUFFLE', () => { prefs.shuffle = !prefs.shuffle; savePrefs(); paint(); });
  const repeat = button('Repeat track', 'REPEAT', () => { prefs.repeat = !prefs.repeat; savePrefs(); paint(); });
  const speed = button('Playback speed', '1×', () => {
    const rates = [1, 1.25, 1.5, 0.75];
    prefs.rate = rates[(rates.indexOf(prefs.rate) + 1) % rates.length];
    savePrefs();
    (active || mini).playbackRate = prefs.rate;
    paint();
  });
  const sleep = button('Sleep timer', 'SLEEP', () => {
    const left = sleepAt ? Math.ceil((sleepAt - Date.now()) / 60000) : 0;
    const next = [15, 30, 60].find((m) => m > left) || 0;
    sleepAt = next ? Date.now() + next * 60000 : 0;
    write(sessionStorage, 'mw:sleep', sleepAt);
    toast(next ? `Pausing in ${next} min` : 'Sleep timer off');
    paint();
  });
  more.append(fav, shuffle, repeat, speed, sleep, button('Copy link', 'SHARE', share), button('Add to playlist', '+ LIST', () => {
    if (track && window.mwLists) toast(window.mwLists.add(track));
  }));
  bar.append(progress, seek, info, button('Previous', '‹', () => step(-1)), toggle, button('Next', '›', () => step(1)), button('More options', '⋯', () => more.classList.toggle('on')), button('Close player', '×', close), more);
  document.body.append(bar);

  const footer = document.querySelector('body > .footer');
  if (footer) bar.style.bottom = `${footer.offsetHeight + 12}px`;

  function describe(src) {
    const hit = catalog.find((s) => fileOf(s.audio_url) === fileOf(src));
    if (hit) return { src, title: hit.title, artist: hit.artist || '', mood: hit.mood || '' };
    if (src.includes('/api/audio/stream')) return { src, title: 'YouTube stream', artist: '', mood: '' };
    return { src, title: fileOf(src).replace(/\.\w+$/, ''), artist: '', mood: '' };
  }

  function paint() {
    bar.classList.toggle('on', Boolean(track) && (!active || active === mini));
    if (!track) return;
    title.textContent = track.title;
    artist.textContent = track.artist;
    toggle.textContent = mini.paused ? '▶' : '⏸';
    const saved = isFav(track);
    fav.textContent = saved ? '♥ SAVED' : '♡ SAVE';
    fav.setAttribute('aria-pressed', saved);
    shuffle.setAttribute('aria-pressed', prefs.shuffle);
    repeat.setAttribute('aria-pressed', prefs.repeat);
    speed.textContent = `${prefs.rate}×`;
    sleep.setAttribute('aria-pressed', Boolean(sleepAt));
  }

  function remember(playing) {
    if (!track) return;
    const source = active || mini;
    write(sessionStorage, NOW, { ...track, time: source.currentTime || track.time || 0, playing });
  }

  function resume() {
    active = mini;
    mini.play().catch(paint);
  }

  function load(next, time = 0, autoplay = true) {
    track = next;
    active = mini;
    mini.src = next.src;
    if (time) mini.addEventListener('loadedmetadata', () => { mini.currentTime = time; }, { once: true });
    if (autoplay) resume();
    paint();
  }

  function step(dir) {
    const source = active || mini;
    if (source !== mini) {
      document.querySelector(dir > 0 ? '#nextBtn, #skipNext' : '#prevBtn, #skipPrev')?.click();
      return;
    }
    const list = read(sessionStorage, 'mw:queue', []).map((s) => ({ ...s, audio_url: s.src }));
    const inList = list.some((s) => fileOf(s.audio_url) === fileOf(track?.src || ''));
    const queue = inList ? list : catalog.filter((s) => !track?.mood || s.mood === track.mood);
    if (!queue.length) return;
    const at = queue.findIndex((s) => fileOf(s.audio_url) === fileOf(track.src));
    let to = (at + dir + queue.length) % queue.length;
    if (prefs.shuffle && queue.length > 1) to = (Math.max(at, 0) + 1 + Math.floor(Math.random() * (queue.length - 1))) % queue.length;
    load(describe(queue[to].audio_url));
  }

  function close() {
    mini.pause();
    mini.removeAttribute('src');
    track = null;
    active = null;
    try { sessionStorage.removeItem(NOW); } catch {}
    paint();
  }

  let toastTimer;
  const note = el('div', 'mw-toast');
  note.setAttribute('role', 'status');
  function toast(text, ms = 2000) {
    note.textContent = text;
    document.body.append(note);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => note.remove(), ms);
  }

  function isFav(item) {
    return read(localStorage, FAVS, []).some((s) => fileOf(s.src) === fileOf(item.src));
  }

  function toggleFav() {
    if (!track) return;
    const had = isFav(track);
    const rest = read(localStorage, FAVS, []).filter((s) => fileOf(s.src) !== fileOf(track.src));
    write(localStorage, FAVS, had ? rest : [track, ...rest]);
    toast(had ? 'Removed from favourites' : 'Added to favourites');
    paint();
    paintSaved();
  }

  async function share() {
    if (!track) return;
    const link = `${location.origin}/discover.html?play=${encodeURIComponent(fileOf(track.src))}`;
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copied');
    } catch {
      toast('Could not copy the link');
    }
  }

  function applyPrefs(audio) {
    if (prefs.volume !== null) audio.volume = prefs.volume;
    audio.muted = prefs.muted;
    audio.defaultPlaybackRate = prefs.rate;
    audio.playbackRate = prefs.rate;
  }

  function announce() {
    if (!('mediaSession' in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist || 'MoodWave', album: track.mood ? `${track.mood} · MoodWave` : 'MoodWave' });
  }

  function onPlaying(audio) {
    if (audio !== mini) mini.pause();
    active = audio;
    applyPrefs(audio);
    if (audio !== mini || track?.src !== audio.src) track = describe(audio.src);
    const recent = read(localStorage, RECENT, []).filter((s) => fileOf(s.src) !== fileOf(track.src));
    write(localStorage, RECENT, [track, ...recent].slice(0, 8));
    announce();
    document.title = `▶ ${track.title} — MoodWave`;
    paint();
    remember(true);
    paintSaved();
  }

  function watch(audio) {
    applyPrefs(audio);
    audio.addEventListener('volumechange', () => {
      if (audio !== active) return;
      prefs.volume = audio.volume;
      prefs.muted = audio.muted;
      savePrefs();
    });
    audio.addEventListener('playing', () => onPlaying(audio));
    audio.addEventListener('pause', () => {
      if (leaving || audio !== active) return;
      remember(false);
      paint();
    });
    let saved = 0;
    audio.addEventListener('timeupdate', () => {
      if (audio !== active) return;
      if (audio === mini && audio.duration) progress.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
      if (Date.now() - saved > 1000) { saved = Date.now(); remember(!audio.paused); }
    });
  }

  watch(mini);
  mini.addEventListener('ended', () => {
    if (!prefs.repeat) return step(1);
    mini.currentTime = 0;
    resume();
  });
  document.querySelectorAll('audio').forEach(watch);
  const slider = document.getElementById('volSlider');
  if (slider && prefs.volume !== null) slider.value = prefs.volume;

  if ('mediaSession' in navigator) {
    const actions = {
      play: () => (active === mini || !active ? resume() : active.play()),
      pause: () => (active || mini).pause(),
      previoustrack: () => step(-1),
      nexttrack: () => step(1),
      seekto: (d) => { (active || mini).currentTime = d.seekTime; },
    };
    Object.entries(actions).forEach(([name, handler]) => { try { navigator.mediaSession.setActionHandler(name, handler); } catch {} });
  }

  const results = document.getElementById('resultsGrid');
  const shelves = {};
  function paintShelf(key, heading) {
    if (!results) return;
    const items = read(localStorage, key, []);
    if (!items.length) {
      shelves[key]?.remove();
      delete shelves[key];
      return;
    }
    if (!shelves[key]) {
      const wrap = el('section', 'results-section');
      const head = el('div', 'results-title', heading);
      if (key === RECENT) {
        const clear = el('button', 'chip', 'Clear');
        clear.style.marginLeft = '12px';
        clear.addEventListener('click', () => { write(localStorage, RECENT, []); paintSaved(); });
        head.append(clear);
      }
      wrap.append(head, el('div', results.className));
      results.closest('.results-section').before(wrap);
      shelves[key] = wrap;
    }
    shelves[key].lastChild.replaceChildren(...items.map((s) => {
      const card = el('div', 'result-card');
      const meta = el('div', 'result-info');
      meta.append(el('div', 'result-title', s.title), el('div', 'result-artist', s.artist || s.mood));
      card.append(el('div', 'result-art', '🎵'), meta, el('div', 'result-play-btn', '▶'));
      card.addEventListener('click', () => {
        document.querySelectorAll('audio').forEach((a) => a.pause());
        load(s);
      });
      return card;
    }));
  }

  function paintSaved() {
    paintShelf(FAVS, 'Favourites');
    paintShelf(RECENT, 'Recently Played');
  }

  const search = document.getElementById('searchInput');
  search?.addEventListener('input', () => document.getElementById('searchBtn').click());

  const ownsTransport = Boolean(document.getElementById('playRing') || document.getElementById('fTabs'));
  addEventListener('keydown', (e) => {
    if (document.body.hasAttribute('data-instrument')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, [role="button"]')) return;
    if (ownsTransport && ['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
    const audio = active || mini;
    const key = e.key.toLowerCase();
    if (e.key === '?') return toast('SPACE  play / pause\n← →    back / forward 10s\n↑ ↓    volume\nM      mute\nN P    next / previous\nF      favourite\n/      search', 5000);
    if (key === '/' && search) { e.preventDefault(); return search.focus(); }
    if (!track) return;
    if (e.code === 'Space') { e.preventDefault(); return audio.paused ? audio.play().catch(paint) : audio.pause(); }
    if (e.code === 'ArrowLeft') audio.currentTime = Math.max(audio.currentTime - 10, 0);
    if (e.code === 'ArrowRight') audio.currentTime += 10;
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
      audio.volume = Math.min(Math.max(audio.volume + (e.code === 'ArrowUp' ? 0.1 : -0.1), 0), 1);
      toast(`Volume ${Math.round(audio.volume * 100)}%`);
    }
    if (key === 'm') { audio.muted = !audio.muted; toast(audio.muted ? 'Muted' : 'Sound on'); }
    if (key === 'n') step(1);
    if (key === 'p') step(-1);
    if (key === 'f') toggleFav();
  });

  setInterval(() => {
    if (!sleepAt || Date.now() < sleepAt) return;
    sleepAt = 0;
    write(sessionStorage, 'mw:sleep', 0);
    (active || mini).pause();
    if (track) track.playing = false;
    toast('Sleep timer: paused', 4000);
    paint();
  }, 1000);

  addEventListener('mw:library', () => { paintSaved(); paint(); });

  window.mwPlayer = {
    describe,
    toast,
    play(items, at = 0) {
      write(sessionStorage, 'mw:queue', items);
      document.querySelectorAll('audio').forEach((a) => a.pause());
      load(items[at]);
    },
  };

  addEventListener('blur', () => setTimeout(() => {
    if (document.activeElement?.tagName === 'IFRAME') (active || mini).pause();
  }));

  const nav = document.querySelector('.mw-nav');
  const current = nav?.querySelector('a.active');
  if (current && nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft += current.getBoundingClientRect().right - nav.getBoundingClientRect().right + 8;
  }

  addEventListener('pagehide', () => {
    if (track) remember(Boolean(active) && !active.paused);
    leaving = true;
  });
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

  if (track) {
    mini.src = track.src;
    mini.addEventListener('loadedmetadata', () => { mini.currentTime = track?.time || 0; if (track?.playing) resume(); }, { once: true });
    paint();
  }
  paintSaved();

  const shared = new URLSearchParams(location.search).get('play');

  fetch('/songs')
    .then((r) => (r.ok ? r.json() : []))
    .then((songs) => {
      catalog = songs;
      const hit = shared && songs.find((s) => fileOf(s.audio_url) === shared);
      if (hit) load(describe(hit.audio_url));
    })
    .catch(() => {});
})();
