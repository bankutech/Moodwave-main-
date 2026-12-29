(() => {
  const PROFILES = {
    Happy:     { bpm: 120, chords: [[261.63, 329.63, 392.00, 493.88], [293.66, 369.99, 440.00, 587.33], [329.63, 392.00, 493.88, 659.25], [349.23, 440.00, 523.25, 698.46]], type: 'triangle', cutoff: 1400, pulse: 0.24 },
    Chill:     { bpm: 80,  chords: [[220.00, 261.63, 329.63, 392.00], [174.61, 220.00, 261.63, 329.63], [196.00, 246.94, 293.66, 392.00], [164.81, 196.00, 246.94, 329.63]], type: 'sine',     cutoff: 780,  pulse: 0.14 },
    Sad:       { bpm: 68,  chords: [[220.00, 261.63, 329.63],         [174.61, 220.00, 261.63],         [196.00, 246.94, 293.66],         [164.81, 196.00, 246.94]],         type: 'sine',     cutoff: 560,  pulse: 0.10 },
    Energetic: { bpm: 132, chords: [[146.83, 220.00, 293.66, 349.23], [174.61, 261.63, 349.23, 440.00], [196.00, 293.66, 392.00, 493.88], [164.81, 246.94, 329.63, 415.30]], type: 'sawtooth', cutoff: 1650, pulse: 0.34 },
    Focus:     { bpm: 88,  chords: [[196.00, 246.94, 293.66, 369.99], [164.81, 246.94, 329.63, 392.00], [174.61, 220.00, 293.66, 349.23], [146.83, 220.00, 293.66, 369.99]], type: 'sine',     cutoff: 920,  pulse: 0.16 },
    Night:     { bpm: 96,  chords: [[130.81, 196.00, 233.08, 311.13], [116.54, 174.61, 207.65, 293.66], [103.83, 155.56, 196.00, 261.63], [123.47, 185.00, 220.00, 293.66]], type: 'triangle', cutoff: 680,  pulse: 0.18 },
  };

  let ctx = null;
  let master = null;
  let filter = null;
  let analyser = null;
  let bins = null;
  let timer = 0;
  let step = 0;
  let playing = false;
  let volume = 0.65;
  let activeNodes = [];

  function ensureGraph() {
    if (ctx) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    ctx = new Ctor();
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 1.2;

    master = ctx.createGain();
    master.gain.value = 0.0001;

    analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.82;
    bins = new Uint8Array(analyser.frequencyBinCount);

    filter.connect(master);
    master.connect(analyser);
    analyser.connect(ctx.destination);
    return true;
  }

  function triggerPulse(profile) {
    if (!ctx || !playing) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.18);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(profile.pulse, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  function triggerChord(profile) {
    if (!ctx || !playing) return;
    const now = ctx.currentTime;
    const chord = profile.chords[step % profile.chords.length];
    const barDur = (60 / profile.bpm) * 4;
    filter.frequency.setTargetAtTime(profile.cutoff, now, 0.25);

    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'sine' : profile.type;
      osc.frequency.value = i === 0 ? freq * 0.5 : freq;
      osc.detune.value = (i - 1.5) * 4;
      const peak = i === 0 ? 0.11 : (profile.type === 'sawtooth' ? 0.024 : 0.042);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.35);
      g.gain.setTargetAtTime(peak * 0.65, now + barDur * 0.5, 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, now + barDur + 0.3);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + barDur + 0.4);
      activeNodes.push(osc);
    });
    activeNodes = activeNodes.slice(-16);
  }

  function start(mood = 'Night') {
    if (!ensureGraph()) return false;
    stop(true);
    const profile = PROFILES[mood] || PROFILES.Night;
    ctx.resume?.().catch(() => {});
    playing = true;
    step = 0;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.linearRampToValueAtTime(volume, now + 0.22);

    const beatMs = (60 / profile.bpm) * 1000;
    triggerChord(profile);
    triggerPulse(profile);
    let beat = 0;
    timer = setInterval(() => {
      if (!playing) return;
      beat++;
      if (beat % 4 === 0) {
        step++;
        triggerChord(profile);
      }
      if (beat % 2 === 0 || mood === 'Energetic' || mood === 'Happy') {
        triggerPulse(profile);
      }
    }, beatMs);
    return true;
  }

  function stop(immediate = false) {
    playing = false;
    if (timer) { clearInterval(timer); timer = 0; }
    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.0001, now, immediate ? 0.02 : 0.08);
    }
    if (immediate) {
      activeNodes.forEach((osc) => { try { osc.stop(); } catch {} });
      activeNodes = [];
    }
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (ctx && master && playing) {
      master.gain.setTargetAtTime(Math.max(0.0001, volume), ctx.currentTime, 0.05);
    }
  }

  function getBins() {
    if (!analyser || !bins || !playing) return null;
    analyser.getByteFrequencyData(bins);
    return bins;
  }

  function dispose() {
    stop(true);
    if (ctx) { ctx.close().catch(() => {}); ctx = null; }
    master = null; filter = null; analyser = null; bins = null;
  }

  window.mwSynth = {
    start,
    stop,
    setVolume,
    getBins,
    dispose,
    isPlaying: () => playing,
  };
})();
