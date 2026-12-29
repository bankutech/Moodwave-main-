import { ctx, wake, noteName, playMetronomeClick, setGuitarVolume } from './engine.js';
import { parseTab, TUNINGS } from './tab.js';
import { createFretboard3D } from './fretboard3d.js';
import { createPracticeController } from './practice.js';
import { createLibraryController } from './library.js';

const CHORDS = {
  C: [0, 1, 0, 2, 3, null],
  D: [2, 3, 2, 0, null, null],
  Dm: [1, 3, 2, 0, null, null],
  E: [0, 0, 1, 2, 2, 0],
  Em: [0, 0, 0, 2, 2, 0],
  F: [1, 1, 2, 3, 3, 1],
  G: [3, 0, 0, 0, 2, 3],
  A: [0, 2, 2, 2, 0, null],
  Am: [0, 1, 2, 2, 0, null],
};

const DEFAULT_TAB = `e|------0-------0-|------1-------1-|------0-------0-|------3-------3-|
B|----1---1---1---|----1---1---1---|----1---1---1---|----0---0---0---|
G|--2-------2-----|--2-------2-----|--0-------0-----|--0-------0-----|
D|----------------|3---------------|2---------------|0---------------|
A|0---------------|----------------|3---------------|2---------------|
E|----------------|1---------------|----------------|3---------------|`;

function readGuitarState() {
  try {
    return JSON.parse(localStorage.getItem('mw:guitar')) || { favSongs: [], recentSongs: [], practiceHistory: [] };
  } catch {
    return { favSongs: [], recentSongs: [], practiceHistory: [] };
  }
}

function writeGuitarState(next) {
  try {
    localStorage.setItem('mw:guitar', JSON.stringify(next));
  } catch {}
}

export function createGuitar(voice, active) {
  const fbContainer = document.getElementById('fretboard3d');
  const canvas = document.getElementById('highway');
  const playBtn = document.getElementById('tabPlay');
  const restartBtn = document.getElementById('tabRestart');
  const seekRange = document.getElementById('tabSeek');
  const speed = document.getElementById('speed');
  const capoInput = document.getElementById('capo');
  const tuningSelect = document.getElementById('tuningSelect');
  const toneSelect = document.getElementById('toneSelect');
  const countInBtn = document.getElementById('countIn');
  const bassBtn = document.getElementById('bassToggle');
  const tabText = document.getElementById('tabText');
  const loopFrom = document.getElementById('loopFrom');
  const loopTo = document.getElementById('loopTo');
  const hudCurrent = document.getElementById('hudCurrent');
  const hudNext = document.getElementById('hudNext');
  const hudHover = document.getElementById('hudHover');
  const songBadge = document.getElementById('activeSongTitle');
  const backingSongSelect = document.getElementById('backingSong');
  const backingFileInput = document.getElementById('backingFile');
  const guitarVolInput = document.getElementById('guitarVol');
  const backingVolInput = document.getElementById('backingVol');
  const backingOffsetInput = document.getElementById('backingOffset');
  const backingStatus = document.getElementById('backingStatus');

  const backingAudio = new Audio();
  backingAudio.preservesPitch = true;
  backingAudio.volume = 0.7;
  let backingObjectUrl = null;
  let hasBacking = false;

  // Populate MoodWave songs as selectable backing tracks
  fetch('/songs')
    .then((r) => (r.ok ? r.json() : []))
    .then((rows) => {
      if (!Array.isArray(rows) || !backingSongSelect) return;
      rows.forEach((row) => {
        if (!row.audio_url) return;
        backingSongSelect.add(new Option(`${row.title}${row.artist ? ` — ${row.artist}` : ''}`, row.audio_url));
      });
    })
    .catch(() => {});

  backingSongSelect?.addEventListener('change', () => {
    if (backingObjectUrl) { URL.revokeObjectURL(backingObjectUrl); backingObjectUrl = null; }
    const src = backingSongSelect.value;
    backingAudio.pause();
    if (!src) {
      hasBacking = false;
      backingAudio.removeAttribute('src');
      if (backingStatus) backingStatus.textContent = '';
      return;
    }
    backingAudio.src = src;
    hasBacking = true;
    if (backingStatus) backingStatus.textContent = 'MoodWave track ready';
    if (transport) syncBackingToStep(position(), true);
  });

  backingFileInput?.addEventListener('change', () => {
    const file = backingFileInput.files?.[0];
    if (!file) return;
    if (backingObjectUrl) URL.revokeObjectURL(backingObjectUrl);
    backingObjectUrl = URL.createObjectURL(file);
    backingAudio.src = backingObjectUrl;
    hasBacking = true;
    if (backingSongSelect) backingSongSelect.value = '';
    if (backingStatus) backingStatus.textContent = `Loaded: ${file.name}`;
    if (transport) syncBackingToStep(position(), true);
  });

  guitarVolInput?.addEventListener('input', () => {
    const val = Number(guitarVolInput.value);
    setGuitarVolume(val / 100);
    document.getElementById('guitarVolOut').textContent = `${val}%`;
  });

  backingVolInput?.addEventListener('input', () => {
    const val = Number(backingVolInput.value);
    backingAudio.volume = val / 100;
    document.getElementById('backingVolOut').textContent = `${val}%`;
  });

  function syncBackingToStep(step, shouldPlay) {
    if (!hasBacking) return;
    const offsetSec = (Number(backingOffsetInput?.value) || 0) / 1000;
    const targetSec = Math.max(0, step * stepSeconds() + offsetSec);
    backingAudio.playbackRate = Number(speed.value) / 100;
    if (Number.isFinite(targetSec)) {
      try { backingAudio.currentTime = targetSec; } catch {}
    }
    if (shouldPlay) backingAudio.play().catch(() => {});
  }

  const ringing = [];
  let capo = 0;
  let tuningName = 'Standard';
  let tone = 'acoustic';
  let bpm = 88;
  let shape = null;
  let song = parseTab(DEFAULT_TAB);
  let activeSongMeta = { id: 'obsidian-arpeggio', title: 'Obsidian Arpeggio' };
  let pausedStep = 0;
  let transport = null;
  let countIn = false;
  let bassOn = true;
  let subMode = 'stage';

  const getTuning = () => TUNINGS[tuningName] || TUNINGS.Standard;

  const fb3d = createFretboard3D(fbContainer, {
    onPluck(s, f) {
      wake();
      pluck(s, f);
      const real = Math.max(f, capo);
      const midi = getTuning().open[s] + real;
      practice?.evaluateNote(midi, 'fretboard');
    },
    onHover({ label, fret, note }) {
      if (hudHover) hudHover.textContent = `${label} string · Fret ${fret} · ${note}`;
    },
  });

  function pluck(string, fret, velocity = 0.85, when = ctx.currentTime, from, technique = 'normal') {
    const { open } = getTuning();
    const real = Math.max(fret, capo);
    ringing[string]?.stop(0.06, when);
    const slideFromMidi = from === undefined ? undefined : open[string] + Math.max(from, capo);
    ringing[string] = voice(open[string] + real, velocity, when, slideFromMidi, { tone, technique });

    const delayMs = Math.max(0, (when - ctx.currentTime) * 1000);
    setTimeout(() => {
      fb3d.pluck(string, real, technique);
    }, delayMs);
  }

  function strum(direction = 1) {
    wake();
    const frets = shape ? CHORDS[shape] : [0, 0, 0, 0, 0, 0];
    const order = [5, 4, 3, 2, 1, 0];
    if (direction < 0) order.reverse();
    let i = 0;
    order.forEach((s) => {
      if (frets[s] === null) return;
      pluck(s, frets[s] + capo, 0.78, ctx.currentTime + i++ * 0.022);
    });
  }

  function arpeggiate() {
    wake();
    const frets = shape ? CHORDS[shape] : [0, 0, 0, 0, 0, 0];
    const order = [5, 3, 2, 1, 0, 1, 2, 3];
    order.forEach((s, i) => {
      if (frets[s] === null) return;
      pluck(s, frets[s] + capo, 0.74, ctx.currentTime + i * 0.14);
    });
  }

  function paintChord() {
    fb3d.setChord(shape ? CHORDS[shape] : null);
    document.querySelectorAll('[data-chord]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.chord === shape));
  }

  // Chord Bar
  const chordBar = document.getElementById('chords');
  Object.keys(CHORDS).forEach((name, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill';
    btn.dataset.chord = name;
    btn.innerHTML = `${name}<small>${i + 1}</small>`;
    btn.addEventListener('click', () => {
      shape = shape === name ? null : name;
      paintChord();
      if (shape) strum(1);
    });
    chordBar.append(btn);
  });

  document.getElementById('strumDown').addEventListener('click', () => strum(1));
  document.getElementById('strumUp').addEventListener('click', () => strum(-1));
  document.getElementById('strumArp').addEventListener('click', arpeggiate);

  // Camera presets
  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-cam]').forEach((b) => b.setAttribute('aria-pressed', b === btn));
      fb3d.setCamera(btn.dataset.cam);
    });
  });

  // Tuning & Tone & Capo
  Object.keys(TUNINGS).forEach((name) => tuningSelect.add(new Option(name, name)));
  tuningSelect.addEventListener('change', () => {
    tuningName = tuningSelect.value;
    const t = getTuning();
    fb3d.setTuning(t.open, t.labels);
  });

  toneSelect.addEventListener('change', () => {
    tone = toneSelect.value;
  });

  capoInput.addEventListener('input', () => {
    capo = Number(capoInput.value);
    document.getElementById('capoOut').textContent = capo || 'off';
    fb3d.setCapo(capo);
    paintChord();
  });

  countInBtn.addEventListener('click', () => {
    countIn = !countIn;
    countInBtn.setAttribute('aria-pressed', countIn);
  });

  bassBtn.addEventListener('click', () => {
    bassOn = !bassOn;
    bassBtn.setAttribute('aria-pressed', bassOn);
  });

  // Sub-mode switching (Stage / Practice / Library)
  function switchSubMode(mode) {
    subMode = mode;
    document.querySelectorAll('[data-subtab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.subtab === mode));
    document.querySelectorAll('[data-subpanel]').forEach((p) => { p.hidden = p.dataset.subpanel !== mode; });
    if (mode !== 'practice') practice?.stop();
  }
  document.querySelectorAll('[data-subtab]').forEach((b) => b.addEventListener('click', () => switchSubMode(b.dataset.subtab)));

  // Transport & Looping
  function bounds() {
    const last = Math.max(1, song.bars.length - 1);
    const from = Math.min(Math.max(Number(loopFrom.value) || 1, 1), last);
    const to = Math.min(Math.max(Number(loopTo.value) || last, from), last);
    return [song.bars[from - 1], song.bars[to]];
  }

  const stepSeconds = () => (60 / bpm / 4) * (100 / Number(speed.value));

  function position() {
    if (!transport) return pausedStep;
    const [start, end] = transport.range;
    const span = Math.max(1, end - start);
    if (ctx.currentTime < transport.at) return transport.from;
    const passed = transport.from + (ctx.currentTime - transport.at) / transport.step;
    return start + (((passed - start) % span + span) % span);
  }

  function schedule() {
    if (!transport) return;
    const [start, end] = transport.range;
    const span = Math.max(1, end - start);
    while (transport.at + (transport.next - transport.from) * transport.step < ctx.currentTime + 0.14) {
      const local = start + (((transport.next - start) % span + span) % span);
      const when = transport.at + (transport.next - transport.from) * transport.step;
      const stepNotes = song.notes.filter((n) => n.step === local);

      stepNotes.forEach((n) => {
        pluck(n.string, n.fret, 0.85, when, n.from, n.technique || 'normal');
      });

      // Subtle 4-string bass root accompaniment on low-string hits or bar boundaries
      if (bassOn && stepNotes.length && (song.bars.includes(local) || stepNotes.some((n) => n.string >= 4))) {
        const lowest = stepNotes.reduce((a, b) => (b.string > a.string ? b : a));
        const bassMidi = getTuning().open[lowest.string] + Math.max(lowest.fret, capo) - 12;
        voice(bassMidi, 0.55, when, undefined, { tone: 'bass' });
      }

      transport.next++;
    }
  }

  function start(from = pausedStep) {
    wake();
    stop(false);
    const range = bounds();
    const startStep = Math.min(Math.max(from, range[0]), Math.max(range[0], range[1] - 1));
    const stepDur = stepSeconds();
    let offset = 0.08;

    if (countIn) {
      const beatSec = stepDur * 4;
      for (let b = 0; b < 4; b++) playMetronomeClick(b === 0, ctx.currentTime + 0.08 + b * beatSec);
      offset += 4 * beatSec;
    }

    transport = {
      range,
      from: startStep,
      next: startStep,
      at: ctx.currentTime + offset,
      step: stepDur,
      timer: setInterval(schedule, 25),
    };
    playBtn.textContent = '⏸ Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    if (hasBacking) {
      const delayMs = Math.max(0, offset * 1000);
      setTimeout(() => { if (transport) syncBackingToStep(startStep, true); }, delayMs);
    }
    schedule();
  }

  function stop(savePos = true) {
    backingAudio.pause();
    if (!transport) return;
    if (savePos) pausedStep = Math.floor(position());
    clearInterval(transport.timer);
    transport = null;
    ringing.forEach((v) => v?.stop(0.15));
    playBtn.textContent = '▶ Play tab';
    playBtn.setAttribute('aria-pressed', 'false');
    saveRecentProgress(pausedStep);
  }

  function saveRecentProgress(step) {
    if (!activeSongMeta) return;
    const st = readGuitarState();
    const nextRecent = [
      { id: activeSongMeta.id, title: activeSongMeta.title, lastStep: step, playedAt: Date.now() },
      ...(st.recentSongs || []).filter((r) => r.id !== activeSongMeta.id),
    ].slice(0, 12);
    writeGuitarState({ ...st, recentSongs: nextRecent });
    library?.refresh();
  }

  function loadTab(text, meta = null, startStep = 0) {
    const parsed = parseTab(text);
    const status = document.getElementById('tabStatus');
    if (!parsed.notes.length) {
      status.textContent = 'No notes found. Paste six tab lines that each contain a | bar.';
      return;
    }
    stop(false);
    song = parsed;
    pausedStep = startStep;
    if (meta) {
      activeSongMeta = { id: meta.id, title: meta.title };
      if (songBadge) songBadge.textContent = `${meta.title} · ${meta.bpm} BPM`;
      bpm = meta.bpm || 88;
      if (meta.tuning && TUNINGS[meta.tuning]) {
        tuningName = meta.tuning;
        tuningSelect.value = meta.tuning;
        const t = getTuning();
        fb3d.setTuning(t.open, t.labels);
      }
      if (meta.guitarType) {
        tone = meta.guitarType.toLowerCase();
        toneSelect.value = tone;
      }
      capo = meta.capo || 0;
      capoInput.value = capo;
      document.getElementById('capoOut').textContent = capo || 'off';
      fb3d.setCapo(capo);
    } else if (songBadge) {
      songBadge.textContent = 'Custom Tab';
    }
    loopFrom.value = 1;
    loopTo.value = loopFrom.max = loopTo.max = Math.max(1, song.bars.length - 1);
    seekRange.max = Math.max(1, song.length - 1);
    seekRange.value = startStep;
    status.textContent = `${song.notes.length} notes · ${Math.max(1, song.bars.length - 1)} bars`;
    saveRecentProgress(startStep);
  }

  playBtn.addEventListener('click', () => (transport ? stop(true) : start(pausedStep)));
  restartBtn.addEventListener('click', () => {
    pausedStep = bounds()[0];
    seekRange.value = pausedStep;
    if (transport) start(pausedStep);
  });

  seekRange.addEventListener('input', () => {
    pausedStep = Number(seekRange.value);
    if (transport) start(pausedStep);
    else syncBackingToStep(pausedStep, false);
  });

  [speed, loopFrom, loopTo].forEach((node) => node.addEventListener('input', () => {
    document.getElementById('speedOut').textContent = `${speed.value}%`;
    if (transport) start(bounds()[0]);
  }));

  document.getElementById('loadTab').addEventListener('click', () => loadTab(tabText.value, null, 0));

  // Click on scrolling highway canvas to seek
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const head = rect.width * 0.2;
    const gap = 24;
    const clickedStep = Math.round(position() + (e.clientX - rect.left - head) / gap);
    pausedStep = Math.min(Math.max(0, clickedStep), Math.max(0, song.length - 1));
    seekRange.value = pausedStep;
    if (transport) start(pausedStep);
  });

  // Keyboard shortcuts
  addEventListener('keydown', (e) => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, textarea, select')) return;
    const n = Number(e.code.replace('Digit', ''));
    if (n >= 1 && n <= 9) { shape = Object.keys(CHORDS)[n - 1]; paintChord(); }
    if (e.code === 'ArrowDown') { e.preventDefault(); if (!e.repeat) strum(1); }
    if (e.code === 'ArrowUp') { e.preventDefault(); if (!e.repeat) strum(-1); }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) (transport ? stop(true) : start(pausedStep)); }
  });

  // Practice & Library Controllers
  const practice = createPracticeController({
    getGuitarState: readGuitarState,
    onHighlightTarget(targets) { fb3d.setUpcoming(targets); },
    onSelectChord(name) { if (CHORDS[name]) { shape = name; paintChord(); } },
    onSaveHistory(entry) {
      const st = readGuitarState();
      const practiceHistory = [entry, ...(st.practiceHistory || [])].slice(0, 40);
      writeGuitarState({ ...st, practiceHistory });
    },
    getHistory: () => readGuitarState().practiceHistory || [],
  });

  const library = createLibraryController({
    getGuitarState: readGuitarState,
    onToggleFav(id) {
      const st = readGuitarState();
      const favs = new Set(st.favSongs || []);
      if (favs.has(id)) favs.delete(id); else favs.add(id);
      writeGuitarState({ ...st, favSongs: [...favs] });
    },
    onLoadSong(item, step = 0) {
      tabText.value = item.tab;
      loadTab(item.tab, item, step);
      switchSubMode('stage');
    },
  });

  // Initial load
  tabText.value = DEFAULT_TAB;
  loadTab(DEFAULT_TAB, { id: 'obsidian-arpeggio', title: 'Obsidian Arpeggio', bpm: 88, tuning: 'Standard', guitarType: 'Acoustic', capo: 0 }, 0);

  // Synchronized 2D Tab Highway + 3D Lookahead Loop
  const g = canvas.getContext('2d');
  let lastUpcomingKey = '';
  function draw() {
    requestAnimationFrame(draw);
    if (!active() || document.hidden || !canvas.clientWidth) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);

    const now = position();
    if (transport) seekRange.value = Math.floor(now);

    const head = width * 0.2;
    const gap = 24;
    const y = (s) => 20 + s * ((height - 40) / 5);
    const { labels, open } = getTuning();

    g.font = '600 11px "DM Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    // String lines + labels
    labels.forEach((lbl, s) => {
      g.fillStyle = 'rgba(255,255,255,.12)';
      g.fillRect(28, y(s), width - 28, 1);
      g.fillStyle = 'rgba(255,255,255,.45)';
      g.fillText(lbl, 14, y(s));
    });

    // Bar markers
    g.fillStyle = 'rgba(255,255,255,.16)';
    song.bars.forEach((b) => g.fillRect(head + (b - now) * gap - gap / 2, 10, 1, height - 20));

    // Playhead
    g.fillStyle = '#d946ef';
    g.fillRect(head, 4, 2, height - 8);

    const curNotes = [];
    let nextNote = null;

    song.notes.forEach((n) => {
      const dist = n.step - now;
      if (Math.abs(dist) < 0.6) curNotes.push(n);
      if (dist > 0.4 && (!nextNote || n.step < nextNote.step)) nextNote = n;

      const x = head + dist * gap;
      if (x < 24 || x > width + 24) return;
      const isActive = Math.abs(dist) < 0.6;
      const isTech = n.technique && n.technique !== 'normal';

      g.fillStyle = isActive ? '#ffcc33' : isTech ? '#2c1845' : '#1b1530';
      g.beginPath();
      g.arc(x, y(n.string), 10, 0, Math.PI * 2);
      g.fill();

      if (isTech && !isActive) {
        g.strokeStyle = '#00c8ff';
        g.lineWidth = 1.5;
        g.stroke();
      }

      g.fillStyle = isActive ? '#04020e' : '#fff';
      const label = n.technique === 'mute' ? 'x' : String(n.fret);
      g.fillText(label, x, y(n.string) + 1);

      const badge = { hammer: 'h', pull: 'p', slide: '/', bend: 'b', vibrato: '~' }[n.technique];
      if (badge) {
        g.fillStyle = '#00c8ff';
        g.fillText(badge, x - 14, y(n.string) - 4);
      }
    });

    // Update 3D upcoming cyan lookahead cues & HUD
    const upcoming = nextNote ? song.notes.filter((n) => n.step === nextNote.step) : [];
    const key = upcoming.map((n) => `${n.string}:${n.fret}`).join(',');
    if (key !== lastUpcomingKey && subMode === 'stage') {
      lastUpcomingKey = key;
      fb3d.setUpcoming(upcoming);
    }

    if (hudCurrent) {
      hudCurrent.textContent = curNotes.length
        ? curNotes.map((n) => `${labels[n.string]}${n.fret} (${noteName(open[n.string] + Math.max(n.fret, capo))}${n.technique ? ` · ${n.technique}` : ''})`).join(' · ')
        : '—';
    }
    if (hudNext) {
      hudNext.textContent = upcoming.length
        ? upcoming.map((n) => `${labels[n.string]}${n.fret}`).join(' ')
        : 'End';
    }
  }

  draw();
  paintChord();

  return {
    silence() {
      stop(true);
      practice?.stop();
      ringing.forEach((v) => v?.stop(0.1));
    },
  };
}
