// Guitar Studio — interactive 3D CSS fretboard.
import { FRETS, MAX_CAPO, getTuning, midiToName, soundingMidi, chordShapeAt } from './music.js';

const INLAY_FRETS = [3, 5, 7, 9, 15];
const DOUBLE_INLAY = 12;

function make(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createFretboard({ container, onPluck, onHover, onLeave }) {
  const state = {
    tuningId: 'standard',
    capo: 0,
    labels: false,
    tilt: 34,
    guitarType: 'acoustic',
    shape: null,
  };
  const cells = []; // cells[string][fret]

  const scroll = make('div', 'fb-scroll');
  const stage = make('div', 'fb-stage');
  const neck = make('div', 'fb-neck');
  neck.setAttribute('role', 'group');
  neck.setAttribute('aria-label', 'Interactive guitar fretboard. Tap a string and fret to play.');

  const inlays = make('div', 'fb-inlays');
  inlays.setAttribute('aria-hidden', 'true');
  for (const fret of INLAY_FRETS) {
    const dot = make('span', 'fb-inlay');
    dot.style.gridColumn = String(fret);
    inlays.append(dot);
  }
  const double = make('span', 'fb-inlay-group');
  double.style.gridColumn = String(DOUBLE_INLAY);
  double.append(make('span', 'fb-inlay'), make('span', 'fb-inlay'));
  inlays.append(double);

  const capoBar = make('div', 'fb-capo');
  capoBar.setAttribute('aria-hidden', 'true');
  capoBar.append(make('span', 'fb-capo-label', 'CAPO'));

  const rows = make('div', 'fb-rows');
  const numbers = make('div', 'fb-fretnums');

  const openLabel = make('span', 'fb-num');
  numbers.append(openLabel);
  for (let f = 1; f <= FRETS; f++) {
    numbers.append(make('span', `fb-num${INLAY_FRETS.includes(f) || f === DOUBLE_INLAY ? ' mark' : ''}`, String(f)));
  }

  for (let s = 0; s < 6; s++) {
    const row = make('div', 'fb-string');
    row.dataset.s = String(s);
    row.style.setProperty('--gauge', `${(1.05 + s * 0.42).toFixed(2)}px`);
    const line = [];
    for (let f = 0; f <= FRETS; f++) {
      const btn = make('button', `fb-fret${f === 0 ? ' fb-open' : ''}`);
      btn.type = 'button';
      btn.dataset.s = String(s);
      btn.dataset.f = String(f);
      btn.tabIndex = f === 0 || f === 1 ? 0 : -1;
      if (f === 0) btn.append(make('span', 'fb-open-label'));
      btn.append(make('span', 'fb-marker'));
      line.push(btn);
    }
    cells.push(line);
    row.append(...line);
    rows.append(row);
  }

  neck.append(inlays, capoBar, rows, numbers);
  stage.append(neck);
  scroll.append(stage);
  container.replaceChildren(scroll);
  container.classList.add('fb-ready');

  function stringLabel(s) {
    return getTuning(state.tuningId).labels[s];
  }

  function cellNote(s, f) {
    return soundingMidi(s, f, state.tuningId, state.capo);
  }

  function updateLabels() {
    const tuning = getTuning(state.tuningId);
    numbers.firstChild.textContent = tuning.labels[0] || '';
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= FRETS; f++) {
        const btn = cells[s][f];
        const midi = cellNote(s, f);
        const name = midiToName(midi);
        const marker = btn.querySelector('.fb-marker');
        if (marker) marker.textContent = name;
        if (f === 0) {
          const label = btn.querySelector('.fb-open-label');
          if (label) label.textContent = stringLabel(s);
        }
        btn.setAttribute(
          'aria-label',
          f === 0
            ? `${stringLabel(s)} string, open${state.capo ? ` at capo ${state.capo}` : ''}, ${name}`
            : `${stringLabel(s)} string, fret ${f}, ${name}`
        );
      }
    }
  }

  function paintCapo() {
    const capo = state.capo;
    neck.classList.toggle('has-capo', capo > 0);
    neck.style.setProperty('--capo-pos', String((capo - 0.86) / FRETS));
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= FRETS; f++) {
        const btn = cells[s][f];
        btn.classList.toggle('barred', f > 0 && f < capo);
        btn.classList.toggle('capo-edge', capo > 0 && f === capo);
      }
    }
  }

  function paintShape() {
    container.querySelectorAll('.held').forEach((n) => n.classList.remove('held'));
    container.querySelectorAll('.fb-string.muted').forEach((n) => n.classList.remove('muted'));
    if (!state.shape) return;
    const shape = chordShapeAt(state.shape, state.capo);
    shape.forEach((absFret, s) => {
      const row = rows.children[s];
      if (absFret === null) {
        row?.classList.add('muted');
        return;
      }
      const btn = cells[s]?.[absFret];
      if (btn) btn.classList.add('held');
    });
  }

  function clearClass(cls, extra = []) {
    container.querySelectorAll(`.${cls}`).forEach((n) => n.classList.remove(cls));
    for (const c of extra) container.querySelectorAll(`.${c}`).forEach((n) => n.classList.remove(c));
  }

  function markCells(list, cls) {
    (list || []).forEach((item) => {
      const btn = cells[item.string]?.[item.fret];
      if (btn) btn.classList.add(cls);
    });
  }

  function highlightCurrent(list) {
    clearClass('current', ['active-string']);
    markCells(list, 'current');
    const strings = new Set((list || []).map((n) => n.string));
    strings.forEach((s) => rows.children[s]?.classList.add('active-string'));
  }

  function highlightUpcoming(list) {
    clearClass('upcoming');
    markCells(list, 'upcoming');
  }

  function pulse({ string, fret }) {
    const btn = cells[string]?.[fret];
    if (!btn) return;
    btn.classList.remove('hit');
    void btn.offsetWidth;
    btn.classList.add('hit');
    const row = rows.children[string];
    if (row) {
      row.classList.remove('vibrating');
      void row.offsetWidth;
      row.classList.add('vibrating');
    }
    clearTimeout(btn._hitTimer);
    clearTimeout(row?._vibTimer);
    btn._hitTimer = setTimeout(() => btn.classList.remove('hit'), 520);
    if (row) row._vibTimer = setTimeout(() => row.classList.remove('vibrating'), 420);
  }

  function clearHighlights() {
    clearClass('current', ['active-string']);
    clearClass('upcoming');
  }

  function showChord(name) {
    state.shape = name;
    paintShape();
  }

  function clearChord() {
    state.shape = null;
    paintShape();
  }

  function hoverInfo(btn) {
    const s = Number(btn.dataset.s);
    const f = Number(btn.dataset.f);
    const midi = cellNote(s, f);
    return {
      string: s,
      fret: f,
      midi,
      stringLabel: stringLabel(s),
      note: midiToName(midi),
      isOpen: f === 0 || f < state.capo,
    };
  }

  function triggerCell(btn) {
    const info = hoverInfo(btn);
    pulse({ string: info.string, fret: info.fret });
    onPluck?.(info);
  }

  function cellFromPoint(e) {
    const node = document.elementFromPoint(e.clientX, e.clientY)?.closest('.fb-fret');
    return node && rows.contains(node) ? node : null;
  }

  const pointers = new Map();
  rows.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button > 0) return;
    const btn = cellFromPoint(e);
    if (!btn) return;
    e.preventDefault();
    pointers.set(e.pointerId, btn);
    try {
      rows.setPointerCapture(e.pointerId);
    } catch {}
    triggerCell(btn);
  });
  rows.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const btn = cellFromPoint(e);
    if (!btn || pointers.get(e.pointerId) === btn) return;
    pointers.set(e.pointerId, btn);
    triggerCell(btn);
  });
  const releasePointer = (e) => pointers.delete(e.pointerId);
  rows.addEventListener('pointerup', releasePointer);
  rows.addEventListener('pointercancel', releasePointer);
  rows.addEventListener('lostpointercapture', releasePointer);

  rows.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const btn = e.target.closest?.('.fb-fret');
    if (!btn || !rows.contains(btn)) return;
    e.preventDefault();
    if (!e.repeat) triggerCell(btn);
  });

  rows.addEventListener('pointerover', (e) => {
    const btn = e.target.closest?.('.fb-fret');
    if (!btn || !rows.contains(btn)) return;
    onHover?.(hoverInfo(btn));
  });
  rows.addEventListener('pointerleave', () => onLeave?.());
  rows.addEventListener('focusin', (e) => {
    const btn = e.target.closest?.('.fb-fret');
    if (btn && rows.contains(btn)) onHover?.(hoverInfo(btn));
  });
  rows.addEventListener('focusout', (e) => {
    if (!rows.contains(e.relatedTarget)) onLeave?.();
  });

  // Initialize
  updateLabels();
  paintCapo();
  container.dataset.guitarType = state.guitarType;
  neck.style.setProperty('--tilt', `${state.tilt}deg`);
  neck.style.setProperty('--fret-count', String(FRETS));

  return {
    frts: FRETS,
    get state() {
      return { ...state };
    },
    setTuning(tuningId, capo = state.capo) {
      state.tuningId = getTuning(tuningId).id;
      state.capo = Math.max(0, Math.min(MAX_CAPO, Number(capo) || 0));
      updateLabels();
      paintCapo();
      paintShape();
    },
    setCapo(capo) {
      state.capo = Math.max(0, Math.min(MAX_CAPO, Number(capo) || 0));
      updateLabels();
      paintCapo();
      paintShape();
    },
    setLabels(on) {
      state.labels = Boolean(on);
      container.classList.toggle('show-labels', state.labels);
    },
    setTilt(deg) {
      state.tilt = Math.max(0, Math.min(58, Number(deg) || 0));
      neck.style.setProperty('--tilt', `${state.tilt}deg`);
    },
    setGuitarType(type) {
      state.guitarType = type === 'electric' ? 'electric' : 'acoustic';
      container.dataset.guitarType = state.guitarType;
    },
    highlightCurrent,
    highlightUpcoming,
    clearHighlights,
    pulse,
    showChord,
    clearChord,
    getChord: () => state.shape,
    getMidi(string, fret) {
      return soundingMidi(string, fret, state.tuningId, state.capo);
    },
    focusCell(string, fret) {
      cells[string]?.[fret]?.focus?.();
    },
  };
}
