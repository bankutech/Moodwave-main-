import { ctx, wake, noteName } from './engine.js';
import { createPiano3D } from './piano3d.js';

const LOWER = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM'];
const UPPER = ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'];
const BLACK = new Set([1, 3, 6, 8, 10]);

export function createPiano(voice, active) {
  const board = document.getElementById('keys');
  const sustainBtn = document.getElementById('sustain');
  const recordBtn = document.getElementById('record');
  const playBtn = document.getElementById('playback');
  const sounding = new Map();
  const held = new Set();
  const pointers = new Map();
  const typed = new Map();
  let base = 48;
  let pedal = false;
  let take = [];
  let recordedAt = null;
  let replay = [];

  const keyFor = (midi) => board.querySelector(`[data-midi="${midi}"]`);
  const log = (type, midi, velocity) => { if (recordedAt !== null) take.push({ type, midi, velocity, at: performance.now() - recordedAt }); };

  const stage3d = document.getElementById('piano3d');
  const noteBadge = document.getElementById('pianoActiveNote');
  let p3d = null;

  function down(midi, velocity = 0.8) {
    wake();
    sounding.get(midi)?.stop(0.08);
    sounding.set(midi, voice(midi, velocity));
    held.add(midi);
    keyFor(midi)?.classList.add('down');
    p3d?.setKey(midi, true);
    if (noteBadge) noteBadge.textContent = noteName(midi);
    log('down', midi, velocity);
  }

  function release(midi) {
    sounding.get(midi)?.stop(0.35);
    sounding.delete(midi);
  }

  function up(midi) {
    held.delete(midi);
    keyFor(midi)?.classList.remove('down');
    p3d?.setKey(midi, false);
    log('up', midi);
    if (!pedal) release(midi);
  }

  function setPedal(on) {
    pedal = on;
    sustainBtn.setAttribute('aria-pressed', on);
    if (!on) [...sounding.keys()].filter((m) => !held.has(m)).forEach(release);
  }

  function build() {
    const octaves = innerWidth < 700 ? 2 : 3;
    const whites = [];
    for (let midi = base; midi <= base + octaves * 12; midi++) if (!BLACK.has(midi % 12)) whites.push(midi);
    const hints = new Map();
    LOWER.forEach((code, i) => hints.set(base + i, code.replace(/Key|Digit/, '')));
    UPPER.forEach((code, i) => hints.set(base + 12 + i, code.replace(/Key|Digit/, '')));
    const make = (midi, cls) => {
      const key = document.createElement('button');
      key.type = 'button';
      key.className = `key ${cls}${held.has(midi) ? ' down' : ''}`;
      key.dataset.midi = midi;
      key.setAttribute('aria-label', noteName(midi));
      key.innerHTML = `<b>${noteName(midi)}</b><i>${hints.get(midi) || ''}</i>`;
      return key;
    };
    const width = 100 / whites.length;
    const nodes = [];
    whites.forEach((midi, i) => {
      const white = make(midi, 'white');
      white.style.cssText = `left:${i * width}%;width:${width}%`;
      nodes.push(white);
      if (BLACK.has((midi + 1) % 12) && i < whites.length - 1) {
        const black = make(midi + 1, 'black');
        black.style.cssText = `left:${(i + 1) * width - width * 0.31}%;width:${width * 0.62}%`;
        nodes.push(black);
      }
    });
    board.replaceChildren(...nodes);
    document.getElementById('range').textContent = `${noteName(base)} – ${noteName(base + octaves * 12)}`;
    p3d?.rebuild(base, octaves);
  }

  if (stage3d) {
    p3d = createPiano3D(stage3d, {
      onNoteDown: (m, v) => down(m, v),
      onNoteUp: (m) => up(m),
      onHover: (label) => { if (noteBadge && !held.size) noteBadge.textContent = label; },
    });
    document.querySelectorAll('[data-pcam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        p3d?.setCamera(btn.dataset.pcam);
        document.querySelectorAll('[data-pcam]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      });
    });
    window.addEventListener('pagehide', () => p3d?.dispose());
  }

  const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.key');
  const strike = (e, key) => {
    const box = key.getBoundingClientRect();
    return Math.min(1, 0.35 + ((e.clientY - box.top) / box.height) * 0.7);
  };
  board.addEventListener('pointerdown', (e) => {
    const key = under(e);
    if (!key) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, Number(key.dataset.midi));
    down(Number(key.dataset.midi), strike(e, key));
  });
  board.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const key = under(e);
    const midi = key ? Number(key.dataset.midi) : null;
    if (midi === pointers.get(e.pointerId)) return;
    if (pointers.get(e.pointerId) !== null) up(pointers.get(e.pointerId));
    pointers.set(e.pointerId, midi);
    if (midi !== null) down(midi, strike(e, key));
  });
  const lift = (e) => {
    if (pointers.get(e.pointerId) != null) up(pointers.get(e.pointerId));
    pointers.delete(e.pointerId);
  };
  board.addEventListener('pointerup', lift);
  board.addEventListener('pointercancel', lift);

  const shift = (dir) => { base = Math.min(Math.max(base + dir * 12, 36), 60); build(); };
  document.getElementById('octDown').addEventListener('click', () => shift(-1));
  document.getElementById('octUp').addEventListener('click', () => shift(1));
  sustainBtn.addEventListener('click', () => setPedal(!pedal));
  document.getElementById('labels').addEventListener('click', (e) => {
    const on = board.classList.toggle('labelled');
    e.currentTarget.setAttribute('aria-pressed', on);
  });

  addEventListener('keydown', (e) => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, textarea, select')) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) setPedal(true); return; }
    if (e.code === 'ArrowLeft') return shift(-1);
    if (e.code === 'ArrowRight') return shift(1);
    const lower = LOWER.indexOf(e.code);
    const upper = UPPER.indexOf(e.code);
    if (lower < 0 && upper < 0) return;
    e.preventDefault();
    if (e.repeat || typed.has(e.code)) return;
    const midi = lower >= 0 ? base + lower : base + 12 + upper;
    typed.set(e.code, midi);
    down(midi);
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space' && active()) setPedal(false);
    if (!typed.has(e.code)) return;
    up(typed.get(e.code));
    typed.delete(e.code);
  });

  function silence() {
    [...held].forEach(up);
    typed.clear();
    pointers.clear();
    setPedal(false);
    stopReplay();
  }
  addEventListener('blur', silence);

  function stopReplay() {
    if (!replay.length) return;
    replay.forEach(clearTimeout);
    replay = [];
    [...held].forEach(up);
    playBtn.textContent = '▶ Play take';
  }

  recordBtn.addEventListener('click', () => {
    stopReplay();
    const starting = recordedAt === null;
    if (starting) take = [];
    recordedAt = starting ? performance.now() : null;
    recordBtn.setAttribute('aria-pressed', starting);
    recordBtn.textContent = starting ? '■ Stop' : '● Record';
    playBtn.disabled = starting || !take.length;
  });
  playBtn.addEventListener('click', () => {
    if (replay.length) return stopReplay();
    wake();
    playBtn.textContent = '■ Stop';
    replay = take.map((n) => setTimeout(() => (n.type === 'down' ? down(n.midi, n.velocity) : up(n.midi)), n.at));
    replay.push(setTimeout(stopReplay, (take.at(-1)?.at || 0) + 400));
  });

  const midiBtn = document.getElementById('midi');
  if (!navigator.requestMIDIAccess) midiBtn.hidden = true;
  midiBtn.addEventListener('click', async () => {
    try {
      const access = await navigator.requestMIDIAccess();
      const bind = () => access.inputs.forEach((input) => {
        input.onmidimessage = ({ data: [status, a, b] }) => {
          const type = status & 0xf0;
          if (type === 0x90 && b) down(a, b / 127);
          else if (type === 0x80 || type === 0x90) up(a);
          else if (type === 0xb0 && a === 64) setPedal(b >= 64);
        };
      });
      bind();
      access.onstatechange = bind;
      midiBtn.textContent = access.inputs.size ? `MIDI: ${access.inputs.size} connected` : 'MIDI: plug in a keyboard';
    } catch {
      midiBtn.textContent = 'MIDI blocked';
    }
  });

  addEventListener('resize', build);
  build();
  return { silence, ctx };
}
