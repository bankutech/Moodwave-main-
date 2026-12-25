export function createLibraryController({ onLoadSong, getGuitarState, onToggleFav }) {
  const container = document.getElementById('libraryPanel');
  let songs = [];
  let search = '';
  let difficulty = 'All';
  let guitarType = 'All';

  async function fetchSongs() {
    try {
      const res = await fetch('/api/guitar/songs');
      if (res.ok) songs = await res.json();
    } catch {}
    render();
  }

  function filtered() {
    return songs.filter((s) => {
      if (difficulty !== 'All' && s.difficulty !== difficulty) return false;
      if (guitarType !== 'All' && s.guitarType !== guitarType) return false;
      if (search) {
        const q = search.toLowerCase();
        const hit = s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          s.techniques.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }

  function render() {
    if (!container) return;
    const state = getGuitarState();
    const favs = new Set(state.favSongs || []);
    const recent = state.recentSongs || [];
    const list = filtered();

    container.innerHTML = `
      <div class="lib-controls">
        <input type="search" id="libSearch" placeholder="Search songs, artists, or techniques (e.g. Slides, Bends)..." value="${search.replace(/"/g, '&quot;')}" aria-label="Search guitar songs">
        <div class="tools" style="margin:0">
          ${['All', 'Beginner', 'Intermediate', 'Advanced'].map((d) => `<button type="button" class="pill" data-diff="${d}" aria-pressed="${difficulty === d}">${d}</button>`).join('')}
        </div>
        <div class="tools" style="margin:0">
          ${['All', 'Acoustic', 'Electric', 'Classical'].map((g) => `<button type="button" class="pill" data-gtype="${g}" aria-pressed="${guitarType === g}">${g}</button>`).join('')}
        </div>
      </div>

      ${recent.length ? `
        <div class="lib-recent">
          <span class="mw-tag">Recently Played & Resume</span>
          <div class="tools" style="margin:8px 0 0">
            ${recent.slice(0, 4).map((r) => {
              const found = songs.find((s) => s.id === r.id);
              return found ? `<button type="button" class="pill" data-resume="${found.id}">▶ Resume: ${found.title}${r.lastStep ? ` (step ${r.lastStep})` : ''}</button>` : '';
            }).join('')}
          </div>
        </div>` : ''}

      <div class="lib-grid">
        ${list.length ? list.map((s) => `
          <article class="lib-card">
            <div class="lib-card-top">
              <div>
                <span class="mw-tag">${s.difficulty} · ${s.guitarType}</span>
                <h3>${s.title}</h3>
                <p class="note">${s.artist}</p>
              </div>
              <button type="button" class="pill lib-fav" data-fav="${s.id}" aria-pressed="${favs.has(s.id)}" aria-label="Favourite ${s.title}">${favs.has(s.id) ? '♥' : '♡'}</button>
            </div>
            <p class="note">${s.description}</p>
            <div class="lib-meta">
              <span>${s.tuning}</span>
              <span>${s.bpm} BPM</span>
              <span>Capo ${s.capo || 'off'}</span>
              <span>${s.durationLabel}</span>
            </div>
            <div class="lib-techs">
              ${s.techniques.map((t) => `<span class="tech-chip">${t}</span>`).join('')}
            </div>
            <div class="lib-actions">
              <button type="button" class="pill" data-play-song="${s.id}">▶ Open in 3D Studio</button>
            </div>
          </article>
        `).join('') : '<p class="note">No matching songs found. Try clearing filters.</p>'}
      </div>
    `;

    const searchEl = container.querySelector('#libSearch');
    searchEl?.addEventListener('input', (e) => {
      search = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const next = container.querySelector('#libSearch');
      next?.focus();
      next?.setSelectionRange(pos, pos);
    });

    container.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => { difficulty = b.dataset.diff; render(); }));
    container.querySelectorAll('[data-gtype]').forEach((b) => b.addEventListener('click', () => { guitarType = b.dataset.gtype; render(); }));
    container.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', () => { onToggleFav?.(b.dataset.fav); render(); }));
    container.querySelectorAll('[data-play-song]').forEach((b) => b.addEventListener('click', () => {
      const song = songs.find((s) => s.id === b.dataset.playSong);
      if (song) onLoadSong?.(song, 0);
    }));
    container.querySelectorAll('[data-resume]').forEach((b) => b.addEventListener('click', () => {
      const song = songs.find((s) => s.id === b.dataset.resume);
      const rec = recent.find((r) => r.id === b.dataset.resume);
      if (song) onLoadSong?.(song, rec?.lastStep || 0);
    }));
  }

  fetchSongs();
  return { refresh: render, getSongs: () => songs };
}
