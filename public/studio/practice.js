import { ctx, noteName, playMetronomeClick } from './engine.js';

export const LESSONS = [
  {
    id: 'strings-101',
    title: 'Open String Recognition',
    level: 'Beginner',
    summary: 'Learn the 6 open strings from thickest (6th E) to thinnest (1st e).',
    bpm: 70,
    steps: [
      { prompt: 'Pluck 6th string (Low E)', string: 5, fret: 0, midi: 40 },
      { prompt: 'Pluck 5th string (A)', string: 4, fret: 0, midi: 45 },
      { prompt: 'Pluck 4th string (D)', string: 3, fret: 0, midi: 50 },
      { prompt: 'Pluck 3rd string (G)', string: 2, fret: 0, midi: 55 },
      { prompt: 'Pluck 2nd string (B)', string: 1, fret: 0, midi: 59 },
      { prompt: 'Pluck 1st string (High e)', string: 0, fret: 0, midi: 64 },
    ],
  },
  {
    id: 'fret-finder',
    title: 'Fret & Note Finder',
    level: 'Beginner',
    summary: 'Locate key natural notes on the lower fretboard.',
    bpm: 72,
    steps: [
      { prompt: 'Play G on 6th string, Fret 3', string: 5, fret: 3, midi: 43 },
      { prompt: 'Play C on 5th string, Fret 3', string: 4, fret: 3, midi: 48 },
      { prompt: 'Play E on 4th string, Fret 2', string: 3, fret: 2, midi: 52 },
      { prompt: 'Play A on 3rd string, Fret 2', string: 2, fret: 2, midi: 57 },
      { prompt: 'Play C on 2nd string, Fret 1', string: 1, fret: 1, midi: 60 },
      { prompt: 'Play G on 1st string, Fret 3', string: 0, fret: 3, midi: 67 },
    ],
  },
  {
    id: 'chord-builder',
    title: 'Essential Chord Shapes',
    level: 'Beginner',
    summary: 'Hit the root & guide tones for Em, C, G, and D chords.',
    bpm: 68,
    steps: [
      { prompt: 'Em Root: 6th string open (E2)', string: 5, fret: 0, midi: 40, chord: 'Em' },
      { prompt: 'Em 5th: 5th string Fret 2 (B2)', string: 4, fret: 2, midi: 47, chord: 'Em' },
      { prompt: 'C Root: 5th string Fret 3 (C3)', string: 4, fret: 3, midi: 48, chord: 'C' },
      { prompt: 'C 3rd: 4th string Fret 2 (E3)', string: 3, fret: 2, midi: 52, chord: 'C' },
      { prompt: 'G Root: 6th string Fret 3 (G2)', string: 5, fret: 3, midi: 43, chord: 'G' },
      { prompt: 'D Root: 4th string open (D3)', string: 3, fret: 0, midi: 50, chord: 'D' },
    ],
  },
  {
    id: 'techniques-lab',
    title: 'Techniques Lab',
    level: 'Intermediate',
    summary: 'Practice hammer-ons, slides, and bends on the G & B strings.',
    bpm: 80,
    steps: [
      { prompt: 'Hammer-on target: G string Fret 2 (A3)', string: 2, fret: 2, midi: 57, technique: 'hammer' },
      { prompt: 'Hammer-on target: G string Fret 4 (B3)', string: 2, fret: 4, midi: 59, technique: 'hammer' },
      { prompt: 'Slide target: B string Fret 5 (E4)', string: 1, fret: 5, midi: 64, technique: 'slide' },
      { prompt: 'Bend target: B string Fret 8 (G4)', string: 1, fret: 8, midi: 67, technique: 'bend' },
      { prompt: 'Vibrato target: e string Fret 5 (A4)', string: 0, fret: 5, midi: 69, technique: 'vibrato' },
    ],
  },
  {
    id: 'pentatonic-drill',
    title: 'Minor Pentatonic Drill',
    level: 'Intermediate',
    summary: 'Original ascending 5th-position A minor pentatonic box exercise.',
    bpm: 76,
    steps: [
      { prompt: '6th string Fret 5 (A2)', string: 5, fret: 5, midi: 45 },
      { prompt: '6th string Fret 8 (C3)', string: 5, fret: 8, midi: 48 },
      { prompt: '5th string Fret 5 (D3)', string: 4, fret: 5, midi: 50 },
      { prompt: '5th string Fret 7 (E3)', string: 4, fret: 7, midi: 52 },
      { prompt: '4th string Fret 5 (G3)', string: 3, fret: 5, midi: 55 },
      { prompt: '4th string Fret 7 (A3)', string: 3, fret: 7, midi: 57 },
    ],
  },
];

// Autocorrelation monophonic pitch detector for Web Audio microphone input
export function detectPitch(buf, sampleRate, referenceHz = 440, minConfidence = 0.35) {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.018) return null;

  let r1 = 0;
  let r2 = buf.length - 1;
  const thres = 0.2;
  for (let i = 0; i < buf.length / 2; i++) if (Math.abs(buf[i]) < thres) { r1 = i; break; }
  for (let i = 1; i < buf.length / 2; i++) if (Math.abs(buf[buf.length - i]) < thres) { r2 = buf.length - i; break; }
  if (r2 <= r1 + 4) return null;
  const slice = buf.slice(r1, r2);
  const c = new Float32Array(slice.length);
  for (let i = 0; i < slice.length; i++) {
    for (let j = 0; j < slice.length - i; j++) c[i] += slice[j] * slice[j + i];
  }
  let d = 0;
  while (c[d] > c[d + 1] && d < c.length - 1) d++;
  let maxVal = -1;
  let maxPos = -1;
  for (let i = d; i < slice.length; i++) {
    if (c[i] > maxVal) { maxVal = c[i]; maxPos = i; }
  }
  if (maxPos <= 0 || c[0] <= 0) return null;
  const confidence = maxVal / c[0];
  if (confidence < minConfidence) return null;
  let refinedPos = maxPos;
  if (maxPos > 0 && maxPos < slice.length - 1) {
    const x1 = c[maxPos - 1];
    const x2 = c[maxPos];
    const x3 = c[maxPos + 1];
    const denom = 2 * (2 * x2 - x1 - x3);
    if (denom !== 0) refinedPos += (x1 - x3) / denom;
  }
  const ref = Number.isFinite(referenceHz) && referenceHz >= 415 && referenceHz <= 466 ? referenceHz : 440;
  const freq = sampleRate / refinedPos;
  if (!Number.isFinite(freq) || freq < 70 || freq > 1100) return null;
  const exactMidi = 69 + 12 * Math.log2(freq / ref);
  const midi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - midi) * 100);
  return { midi, freq, cents, confidence };
}

export function createPracticeController({ getGuitarState, onHighlightTarget, onSaveHistory, getHistory, onSelectChord }) {
  const container = document.getElementById('practicePanel');
  let activeLesson = LESSONS[0];
  let stepIdx = 0;
  let running = false;
  let stepStartedAt = 0;
  let hits = 0;
  let attempts = 0;
  let timingSum = 0;
  let micStream = null;
  let micSource = null;
  let micAnalyser = null;
  let micRaf = 0;
  let midiAccess = null;
  let metroTimer = 0;
  let metroBeat = 0;
  let bpmOverride = activeLesson.bpm;
  let refHz = 440;
  let lastMicMidi = null;
  let lastMicAt = 0;

  function activeBpm() {
    return Math.min(180, Math.max(40, Number(bpmOverride) || activeLesson.bpm));
  }

  function stopMetronome() {
    if (metroTimer) {
      clearInterval(metroTimer);
      metroTimer = 0;
    }
    metroBeat = 0;
  }

  function startMetronome() {
    stopMetronome();
    const tick = () => {
      playMetronomeClick(metroBeat % 4 === 0, ctx.currentTime);
      metroBeat++;
    };
    ctx.resume?.().catch(() => {});
    tick();
    metroTimer = setInterval(tick, Math.round(60000 / activeBpm()));
  }

  function toggleMetronome() {
    if (metroTimer) stopMetronome();
    else startMetronome();
    render();
  }

  function stopMic() {
    if (micRaf) { cancelAnimationFrame(micRaf); micRaf = 0; }
    if (micSource) { try { micSource.disconnect(); } catch {} micSource = null; }
    if (micAnalyser) { try { micAnalyser.disconnect(); } catch {} micAnalyser = null; }
    if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
    lastMicMidi = null;
  }

  function stopMidi() {
    if (!midiAccess) return;
    midiAccess.onstatechange = null;
    midiAccess.inputs?.forEach((input) => { input.onmidimessage = null; });
    midiAccess = null;
  }

  function currentTarget() {
    return activeLesson.steps[stepIdx] || activeLesson.steps[0];
  }

  function render() {
    if (!container) return;
    const history = getHistory();
    const target = currentTarget();
    const connection = navigator.onLine === false
      ? '<span class="note" role="status">Offline · active session stays local</span>'
      : '<span class="note" role="status">Online · session ready</span>';
    const acc = attempts ? Math.round((hits / attempts) * 100) : 100;
    const avgTiming = hits ? Math.round(timingSum / hits) : 100;

    container.innerHTML = `
      <div class="practice-grid">
        <div class="practice-card">
          <div class="practice-head">
            <span class="mw-tag">Guided Lessons</span>
            <span class="note">${activeLesson.level} · ${activeBpm()} BPM · ${connection}</span>
          </div>
          <div class="tools" id="lessonTabs">
            ${LESSONS.map((l) => `<button type="button" class="pill" data-lesson="${l.id}" aria-pressed="${l.id === activeLesson.id}">${l.title}</button>`).join('')}
          </div>
          <p class="note">${activeLesson.summary}</p>
          <div class="practice-target">
            <div>
              <div class="practice-label">Target Step ${stepIdx + 1} / ${activeLesson.steps.length}</div>
              <div class="practice-prompt">${target.prompt}</div>
              <div class="note">Expected: <b>${noteName(target.midi)}</b> · String ${6 - target.string} · Fret ${target.fret}</div>
            </div>
            <div class="practice-actions">
              <button type="button" class="pill" id="pracStart" aria-pressed="${running}">${running ? '■ Stop Practice' : '▶ Start Guided'}</button>
              <button type="button" class="pill" id="pracMetro" aria-pressed="${Boolean(metroTimer)}">${metroTimer ? '● Metro On' : '○ Metronome'}</button>
              <button type="button" class="pill" id="pracBpmDown" aria-label="Decrease tempo">−</button>
              <button type="button" class="pill" id="pracBpmUp" aria-label="Increase tempo">+</button>
              <button type="button" class="pill" id="pracCalib" aria-label="Tuning reference frequency">A4=${refHz}Hz</button>
              <button type="button" class="pill" id="pracMic" aria-pressed="${Boolean(micStream)}">${micStream ? '🎙 Mic Active' : '🎙 Enable Mic'}</button>
              <button type="button" class="pill" id="pracMidi">🎹 Connect MIDI</button>
            </div>
          </div>
          <div class="practice-feedback" id="pracFeedback" role="status">
            Click the highlighted 3D fret (cyan ring) or play the note via Mic / MIDI to score accuracy & timing.
          </div>
          <div class="practice-stats">
            <div><span>Accuracy</span><b>${acc}%</b></div>
            <div><span>Timing</span><b>${avgTiming}%</b></div>
            <div><span>Progress</span><b>${stepIdx}/${activeLesson.steps.length}</b></div>
          </div>
          <p class="note practice-limit">
            Note on Mic & MIDI: Microphone mode uses browser Web Audio monophonic pitch detection (works best for single notes in a quiet room; polyphonic chords are evaluated via the 3D fretboard or MIDI).
          </p>
        </div>

        <div class="practice-card">
          <div class="practice-head">
            <span class="mw-tag">Practice History</span>
            <span class="note">${history.length} sessions</span>
          </div>
          <div class="practice-history">
            ${history.length
              ? history.slice(0, 6).map((h) => `
                <div class="history-row">
                  <span>${h.title}</span>
                  <span>${h.accuracy}% acc · ${h.timingScore}% timing</span>
                </div>`).join('')
              : '<p class="note">Complete a lesson to record your accuracy and timing history.</p>'}
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLesson = LESSONS.find((l) => l.id === btn.dataset.lesson) || LESSONS[0];
        bpmOverride = activeLesson.bpm;
        if (metroTimer) startMetronome();
        resetSession();
      });
    });

    container.querySelector('#pracMetro')?.addEventListener('click', toggleMetronome);
    container.querySelector('#pracBpmDown')?.addEventListener('click', () => {
      bpmOverride = Math.max(40, activeBpm() - 5);
      if (metroTimer) startMetronome();
      render();
    });
    container.querySelector('#pracBpmUp')?.addEventListener('click', () => {
      bpmOverride = Math.min(180, activeBpm() + 5);
      if (metroTimer) startMetronome();
      render();
    });

    container.querySelector('#pracStart')?.addEventListener('click', () => {
      running = !running;
      if (running) {
        stepIdx = 0;
        hits = 0;
        attempts = 0;
        timingSum = 0;
        stepStartedAt = performance.now();
        syncTarget();
      } else {
        onHighlightTarget?.([]);
      }
      render();
    });

    container.querySelector('#pracCalib')?.addEventListener('click', () => {
      const refs = [440, 442, 432];
      refHz = refs[(refs.indexOf(refHz) + 1) % refs.length];
      render();
    });
    container.querySelector('#pracMic')?.addEventListener('click', toggleMic);
    container.querySelector('#pracMidi')?.addEventListener('click', connectMidi);
  }

  function resetSession() {
    stepIdx = 0;
    hits = 0;
    attempts = 0;
    timingSum = 0;
    stepStartedAt = performance.now();
    syncTarget();
    render();
  }

  function syncTarget() {
    const t = currentTarget();
    if (running && t) {
      onHighlightTarget?.([{ string: t.string, fret: t.fret }]);
      if (t.chord) onSelectChord?.(t.chord);
    } else {
      onHighlightTarget?.([]);
    }
  }

  function evaluateNote(midi, source = 'fretboard', cents = null) {
    if (!running) return;
    const target = currentTarget();
    if (!target) return;

    attempts++;
    const elapsed = (performance.now() - stepStartedAt) / 1000;
    const beatSec = 60 / activeBpm();
    const timingDelta = Math.abs(elapsed - beatSec);
    const timingLabel = elapsed < beatSec * 0.45 ? 'Early' : timingDelta < beatSec * 0.7 ? 'On Time' : 'Late';
    const stepTiming = Math.max(40, Math.round(100 - Math.min(60, timingDelta * 25)));
    const centNote = cents !== null ? ` ${cents >= 0 ? '+' : ''}${cents}¢` : '';

    const fbEl = document.getElementById('pracFeedback');
    if (midi === target.midi) {
      hits++;
      timingSum += stepTiming;
      if (fbEl) fbEl.textContent = `✓ ${noteName(midi)}${centNote} (${source}) — ${timingLabel} (+${stepTiming}% timing)`;
      stepIdx++;
      if (stepIdx >= activeLesson.steps.length) {
        const accuracy = Math.round((hits / Math.max(1, attempts)) * 100);
        const timingScore = Math.round(timingSum / Math.max(1, hits));
        onSaveHistory?.({
          lessonId: activeLesson.id,
          title: activeLesson.title,
          accuracy,
          timingScore,
          bpm: activeBpm(),
          at: Date.now(),
        });
        running = false;
        stepIdx = 0;
        onHighlightTarget?.([]);
        render();
        const doneEl = document.getElementById('pracFeedback');
        if (doneEl) doneEl.textContent = `★ Lesson Complete! Accuracy: ${accuracy}% · Timing: ${timingScore}%`;
        return;
      }
      stepStartedAt = performance.now();
      syncTarget();
      render();
      const nextEl = document.getElementById('pracFeedback');
      if (nextEl) nextEl.textContent = `✓ Nice! Next: ${currentTarget().prompt}`;
    } else if (fbEl) {
      fbEl.textContent = `✗ Played ${noteName(midi)}, expected ${noteName(target.midi)} (${timingLabel})`;
    }
  }

  async function toggleMic() {
    if (micStream) {
      stopMic();
      render();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      const fb = document.getElementById('pracFeedback');
      if (fb) fb.textContent = 'Microphone API is unavailable in this browser. Use the 3D fretboard or MIDI instead.';
      return;
    }
    try {
      await ctx.resume();
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micSource = ctx.createMediaStreamSource(micStream);
      micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 2048;
      micSource.connect(micAnalyser);
      const buf = new Float32Array(micAnalyser.fftSize);
      const listen = () => {
        if (!micStream || !micAnalyser) return;
        micAnalyser.getFloatTimeDomainData(buf);
        const detected = detectPitch(buf, ctx.sampleRate, refHz);
        const now = performance.now();
        if (detected !== null && (detected.midi !== lastMicMidi || now - lastMicAt > 450)) {
          lastMicMidi = detected.midi;
          lastMicAt = now;
          evaluateNote(detected.midi, 'mic', detected.cents);
        }
        micRaf = requestAnimationFrame(listen);
      };
      micRaf = requestAnimationFrame(listen);
      render();
    } catch {
      stopMic();
      const fb = document.getElementById('pracFeedback');
      if (fb) fb.textContent = 'Microphone permission denied. You can still practice using the 3D fretboard or MIDI.';
    }
  }

  async function connectMidi() {
    const btn = document.getElementById('pracMidi');
    if (!navigator.requestMIDIAccess) {
      if (btn) btn.textContent = 'MIDI unsupported';
      return;
    }
    try {
      stopMidi();
      midiAccess = await navigator.requestMIDIAccess();
      const bind = () => {
        if (!midiAccess) return;
        let count = 0;
        midiAccess.inputs.forEach((input) => {
          if (input.state === 'disconnected') { input.onmidimessage = null; return; }
          count++;
          input.onmidimessage = ({ data: [status, note, vel] }) => {
            if ((status & 0xf0) === 0x90 && vel > 0) evaluateNote(note, 'MIDI');
          };
        });
        const labelBtn = document.getElementById('pracMidi');
        if (labelBtn) labelBtn.textContent = count ? `🎹 MIDI (${count})` : '🎹 Plug in MIDI';
      };
      bind();
      midiAccess.onstatechange = bind;
    } catch {
      if (btn) btn.textContent = 'MIDI blocked';
    }
  }

  function stopAll() {
    running = false;
    stopMetronome();
    stopMic();
    stopMidi();
    onHighlightTarget?.([]);
  }
  window.addEventListener('pagehide', stopAll);
  window.addEventListener('online', render);
  window.addEventListener('offline', render);

  render();
  return {
    evaluateNote,
    refresh: render,
    stop: stopAll,
  };
}
