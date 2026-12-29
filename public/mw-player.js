(() => {
  const NOW = 'mw:now';
  const RECENT = 'mw:recent';
  const read = (store, key, fallback) => { try { return JSON.parse(store.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); } catch {} };
  const fileOf = (src) => { try { return decodeURIComponent(String(src || '').split('?')[0].split('/').pop()); } catch { return String(src || ''); } };
  const trackKey = (src) => {
    const raw = String(src || '');
    try {
      const url = new URL(raw, location.origin);
      url.searchParams.delete('v');
      url.searchParams.sort();
      return url.pathname + url.search;
    } catch {
      return raw.split('?v=')[0];
    }
  };
  const isLocalAudio = (src) => {
    try {
      const url = new URL(String(src || ''), location.origin);
      return url.origin === location.origin && url.pathname.startsWith('/music/');
    } catch {
      return false;
    }
  };
  const clampVolume = (v) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : 1);
  const clampTime = (t, duration) => {
    if (!Number.isFinite(t) || t < 0) return 0;
    if (Number.isFinite(duration) && duration > 0) return Math.min(t, Math.max(duration - 0.1, 0));
    return t;
  };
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
    if (box.width > 0 && Number.isFinite(mini.duration) && mini.duration > 0) {
      mini.currentTime = clampTime(((e.clientX - box.left) / box.width) * mini.duration, mini.duration);
    }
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
    const key = trackKey(src);
    const hit = catalog.find((s) => trackKey(s.audio_url) === key);
    if (hit) return { src, title: hit.title, artist: hit.artist || '', mood: hit.mood || '' };
    return { src, title: fileOf(src).replace(/\.\w+$/, ''), artist: '', mood: '' };
  }

  function setState(state) {
    bar.dataset.state = state;
    bar.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');
    if (state === 'playing') toggle.textContent = '⏸';
    else if (state === 'loading') toggle.textContent = '…';
    else toggle.textContent = '▶';
  }

  function paint() {
    bar.classList.toggle('on', Boolean(track) && (!active || active === mini));
    if (!track) {
      setState('idle');
      return;
    }
    title.textContent = track.title;
    artist.textContent = track.artist;
    if (!bar.dataset.state || bar.dataset.state === 'idle' || bar.dataset.state === 'paused' || bar.dataset.state === 'playing') {
      setState(mini.paused ? 'paused' : 'playing');
    }
    const saved = isFav(track);
    fav.textContent = saved ? '♥ SAVED' : '♡ SAVE';
    fav.setAttribute('aria-pressed', saved);
    shuffle.setAttribute('aria-pressed', prefs.shuffle);
    repeat.setAttribute('aria-pressed', prefs.repeat);
    speed.textContent = `${prefs.rate}×`;
    sleep.setAttribute('aria-pressed', Boolean(sleepAt));
  }

  function remember(playing) {
    if (!track || !isLocalAudio(track.src)) return;
    const source = active || mini;
    const time = Number.isFinite(source.currentTime) ? source.currentTime : (track.time || 0);
    write(sessionStorage, NOW, { ...track, time, playing });
  }

  function resume() {
    active = mini;
    setState('loading');
    const playPromise = mini.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        if (bar.dataset.state !== 'error') setState('paused');
        remember(false);
        if (err?.name === 'NotAllowedError') toast('Tap play to start audio');
        paint();
      });
    }
  }

  let pendingSeek = null;
  function load(next, time = 0, autoplay = true) {
    if (!next?.src) return;
    track = next;
    active = mini;
    progress.style.width = '0%';
    pendingSeek = Number.isFinite(time) && time > 0 ? time : null;
    setState(autoplay ? 'loading' : 'paused');
    mini.src = next.src;
    if (autoplay) resume();
    paint();
  }

  function step(dir) {
    const source = active || mini;
    if (source !== mini) {
      document.querySelector(dir > 0 ? '#nextBtn, #skipNext' : '#prevBtn, #skipPrev')?.click();
      return;
    }
    const list = read(sessionStorage, 'mw:queue', []).map((s) => ({ ...s, audio_url: s.src || s.audio_url })).filter((s) => s.audio_url);
    const curKey = trackKey(track?.src || '');
    const inList = list.some((s) => trackKey(s.audio_url) === curKey);
    const queue = inList ? list : catalog.filter((s) => !track?.mood || s.mood === track.mood);
    if (!queue.length) return;
    const at = queue.findIndex((s) => trackKey(s.audio_url) === curKey);
    let to = ((at < 0 ? 0 : at) + dir + queue.length) % queue.length;
    if (prefs.shuffle && queue.length > 1) {
      to = ((at < 0 ? 0 : at) + 1 + Math.floor(Math.random() * (queue.length - 1))) % queue.length;
    }
    load(describe(queue[to].audio_url));
  }

  function close() {
    mini.pause();
    mini.removeAttribute('src');
    pendingSeek = null;
    track = null;
    active = null;
    try { sessionStorage.removeItem(NOW); } catch {}
    progress.style.width = '0%';
    setState('idle');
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
    const key = trackKey(item?.src);
    return read(localStorage, FAVS, []).some((s) => trackKey(s.src) === key);
  }

  function toggleFav() {
    if (!track) return;
    const had = isFav(track);
    const key = trackKey(track.src);
    const rest = read(localStorage, FAVS, []).filter((s) => trackKey(s.src) !== key);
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
    if (prefs.volume !== null) audio.volume = clampVolume(prefs.volume);
    audio.muted = Boolean(prefs.muted);
    audio.defaultPlaybackRate = prefs.rate;
    audio.playbackRate = prefs.rate;
  }

  function announce() {
    if (!('mediaSession' in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist || 'MoodWave', album: track.mood ? `${track.mood} · MoodWave` : 'MoodWave' });
  }

  function pauseOthers(keep) {
    if (keep !== mini && !mini.paused) mini.pause();
    document.querySelectorAll('audio').forEach((a) => {
      if (a !== keep && !a.paused) a.pause();
    });
  }

  function onPlaying(audio) {
    pauseOthers(audio);
    active = audio;
    applyPrefs(audio);
    if (audio !== mini || trackKey(track?.src) !== trackKey(audio.src)) track = describe(audio.src);
    if (isLocalAudio(track.src)) {
      const key = trackKey(track.src);
      const recent = read(localStorage, RECENT, []).filter((s) => trackKey(s.src) !== key);
      write(localStorage, RECENT, [track, ...recent].slice(0, 8));
    }
    announce();
    document.title = `▶ ${track.title} — MoodWave`;
    setState('playing');
    paint();
    remember(true);
    paintSaved();
  }

  function watch(audio) {
    applyPrefs(audio);
    audio.addEventListener('loadedmetadata', () => {
      if (audio === mini && pendingSeek !== null && Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = clampTime(pendingSeek, audio.duration);
        pendingSeek = null;
      }
    });
    audio.addEventListener('waiting', () => {
      if (audio === active) setState('loading');
    });
    audio.addEventListener('volumechange', () => {
      if (audio !== active) return;
      prefs.volume = clampVolume(audio.volume);
      prefs.muted = Boolean(audio.muted);
      const sliderEl = document.getElementById('volSlider');
      if (sliderEl) sliderEl.value = prefs.muted ? 0 : prefs.volume;
      savePrefs();
    });
    audio.addEventListener('playing', () => onPlaying(audio));
    audio.addEventListener('pause', () => {
      if (leaving || audio !== active) return;
      if (bar.dataset.state !== 'error') setState('paused');
      remember(false);
      paint();
    });
    audio.addEventListener('error', () => {
      if (audio !== active) return;
      setState('error');
      remember(false);
      toast('Could not play this audio file');
      paint();
    });
    let saved = 0;
    audio.addEventListener('timeupdate', () => {
      if (audio !== active) return;
      if (audio === mini && Number.isFinite(audio.duration) && audio.duration > 0) {
        progress.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
      }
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
    if (e.code === 'Space') {
      e.preventDefault();
      if (audio.paused) {
        audio.play().catch((err) => {
          setState('paused');
          if (err?.name === 'NotAllowedError') toast('Tap play to start audio');
        });
      } else {
        audio.pause();
      }
      return;
    }
    if (e.code === 'ArrowLeft') audio.currentTime = clampTime(audio.currentTime - 10, audio.duration);
    if (e.code === 'ArrowRight') audio.currentTime = clampTime(audio.currentTime + 10, audio.duration);
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
      audio.volume = clampVolume(audio.volume + (e.code === 'ArrowUp' ? 0.1 : -0.1));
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
  addEventListener('storage', (e) => {
    if (e.key === 'mw:prefs') {
      Object.assign(prefs, read(localStorage, 'mw:prefs', {}));
      if (active) applyPrefs(active);
      paint();
    } else if (e.key === FAVS || e.key === RECENT) {
      paintSaved();
      paint();
    }
  });

  function setSleepTimer(minutes) {
    const mins = Number(minutes);
    sleepAt = Number.isFinite(mins) && mins > 0 ? Date.now() + Math.min(mins, 180) * 60000 : 0;
    write(sessionStorage, 'mw:sleep', sleepAt);
    toast(sleepAt ? `Pausing in ${Math.min(mins, 180)} min` : 'Sleep timer off');
    paint();
    return sleepAt;
  }

  function clearSleepTimer() {
    sleepAt = 0;
    write(sessionStorage, 'mw:sleep', 0);
    toast('Sleep timer off');
    paint();
  }

  window.mwPlayer = {
    describe,
    toast,
    trackKey,
    setSleepTimer,
    clearSleepTimer,
    getSleepAt: () => sleepAt,
    play(items, at = 0) {
      if (!Array.isArray(items) || !items.length) return;
      write(sessionStorage, 'mw:queue', items);
      pauseOthers(mini);
      const idx = Math.min(Math.max(at, 0), items.length - 1);
      load(items[idx]);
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

  if (track && isLocalAudio(track.src)) {
    pendingSeek = Number.isFinite(track.time) && track.time > 0 ? track.time : null;
    mini.src = track.src;
    if (track.playing) resume();
    else setState('paused');
    paint();
  } else if (track) {
    track = null;
    try { sessionStorage.removeItem(NOW); } catch {}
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
