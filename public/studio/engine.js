const NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];

export const toMidi = (name) => {
  const [, note, octave] = name.match(/^([A-G]s?)(\d)$/);
  return NAMES.indexOf(note) + (Number(octave) + 1) * 12;
};

export const noteName = (midi) => `${NAMES[((midi % 12) + 12) % 12].replace('s', '♯')}${Math.floor(midi / 12) - 1}`;
export const midiToFreq = (midi) => 440 * (2 ** ((midi - 69) / 12));

export const ctx = new (window.AudioContext || window.webkitAudioContext)();
const master = ctx.createDynamicsCompressor();
master.threshold.value = -14;
master.ratio.value = 6;
master.connect(ctx.destination);

const masterAnalyser = ctx.createAnalyser();
masterAnalyser.fftSize = 64;
masterAnalyser.smoothingTimeConstant = 0.78;
master.connect(masterAnalyser);

export function getMasterSpectrum(out) {
  if (!out || ctx.state !== 'running') {
    if (out) out.fill(0);
    return false;
  }
  masterAnalyser.getByteFrequencyData(out);
  for (let i = 0; i < out.length; i++) {
    if (out[i] > 2) return true;
  }
  return false;
}

const guitarBus = ctx.createGain();
guitarBus.gain.value = 1;
guitarBus.connect(master);

export function setGuitarVolume(value) {
  guitarBus.gain.setTargetAtTime(Math.min(1, Math.max(0, Number(value) || 0)), ctx.currentTime, 0.02);
}

const room = ctx.createConvolver();
const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.4, ctx.sampleRate);
for (let ch = 0; ch < 2; ch++) {
  const data = impulse.getChannelData(ch);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
}
room.buffer = impulse;
const wet = ctx.createGain();
wet.gain.value = 0.16;
room.connect(wet).connect(master);

// Soft-clipping curve for electric guitar tone
const driveCurve = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const x = (i * 2) / 256 - 1;
  driveCurve[i] = ((3 + 12) * x * 20 * (Math.PI / 180)) / (Math.PI + 12 * Math.abs(x));
}

export const wake = () => {
  if (ctx.state !== 'running') return ctx.resume();
  return Promise.resolve();
};

export function playMetronomeClick(accent = false, when = ctx.currentTime) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(accent ? 1200 : 850, when);
  gain.gain.setValueAtTime(accent ? 0.28 : 0.16, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
  osc.connect(gain).connect(master);
  osc.start(when);
  osc.stop(when + 0.06);
}

export async function loadInstrument(folder, names, onProgress) {
  let done = 0;
  const bank = await Promise.all(names.map(async (name) => {
    const res = await fetch(`samples/${folder}/${name}.mp3`);
    if (!res.ok) throw new Error(`Missing sample ${name}`);
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    onProgress?.(++done / names.length);
    return { midi: toMidi(name), buffer };
  }));

  function voice(midi, velocity = 0.8, when = ctx.currentTime, slideFrom, options = {}) {
    const { tone = 'acoustic', technique = 'normal', duration = 1.6 } = options;
    const isMuted = technique === 'mute';
    const isHammerOrPull = technique === 'hammer' || technique === 'pull';
    const isBend = technique === 'bend';
    const isVibrato = technique === 'vibrato';

    if (tone === 'electric' || tone === 'bass') {
      return synthGuitarVoice(midi, velocity, when, slideFrom, { tone, isMuted, isHammerOrPull, isBend, isVibrato, duration });
    }

    const near = bank.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = near.buffer;

    const rate = (note) => 2 ** ((note - near.midi) / 12);
    source.playbackRate.setValueAtTime(rate(midi), when);

    if (slideFrom !== undefined) {
      source.playbackRate.setValueAtTime(rate(slideFrom), when);
      source.playbackRate.exponentialRampToValueAtTime(rate(midi), when + 0.14);
    } else if (isBend) {
      source.playbackRate.setValueAtTime(rate(midi), when);
      source.playbackRate.exponentialRampToValueAtTime(rate(midi + 2), when + 0.18);
      source.playbackRate.exponentialRampToValueAtTime(rate(midi + 1.8), when + 0.45);
    }

    let lfo;
    if (isVibrato) {
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 5.5;
      lfoGain.gain.value = 0.015 * rate(midi);
      lfo.connect(lfoGain).connect(source.playbackRate);
      lfo.start(when + 0.06);
    }

    filter.type = 'lowpass';
    if (isMuted) {
      filter.frequency.setValueAtTime(750, when);
    } else if (tone === 'classical') {
      filter.frequency.setValueAtTime(1100 + velocity * 5500, when);
    } else {
      filter.frequency.setValueAtTime(1500 + velocity * velocity * 12000, when);
    }

    const peak = velocity * (isHammerOrPull ? 0.65 : isMuted ? 0.72 : 1);
    gain.gain.setValueAtTime(isHammerOrPull ? peak * 0.6 : peak, when);
    if (isHammerOrPull) gain.gain.linearRampToValueAtTime(peak, when + 0.03);
    if (isMuted) gain.gain.exponentialRampToValueAtTime(0.01, when + 0.16);

    source.connect(filter).connect(gain);
    gain.connect(guitarBus);
    if (!isMuted) gain.connect(room);
    source.start(when);

    return {
      stop(release = 0.3, at = ctx.currentTime) {
        const t = Math.max(at, when);
        gain.gain.setTargetAtTime(0, t, release / 4);
        source.stop(t + release * 2);
        lfo?.stop(t + release * 2);
      },
    };
  }

  voice.bank = bank;
  return voice;
}

function synthGuitarVoice(midi, velocity, when, slideFrom, opts) {
  const { tone, isMuted, isHammerOrPull, isBend, isVibrato } = opts;
  const isBass = tone === 'bass';
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const shaper = ctx.createWaveShaper();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = isBass ? 'triangle' : 'sawtooth';
  osc2.type = isBass ? 'sine' : 'triangle';

  const targetFreq = midiToFreq(midi);
  const startFreq = slideFrom !== undefined ? midiToFreq(slideFrom) : targetFreq;

  osc1.frequency.setValueAtTime(startFreq, when);
  osc2.frequency.setValueAtTime(startFreq * (isBass ? 1 : 2), when);

  if (slideFrom !== undefined) {
    osc1.frequency.exponentialRampToValueAtTime(targetFreq, when + 0.14);
    osc2.frequency.exponentialRampToValueAtTime(targetFreq * (isBass ? 1 : 2), when + 0.14);
  } else if (isBend) {
    const bendFreq = midiToFreq(midi + 2);
    osc1.frequency.exponentialRampToValueAtTime(bendFreq, when + 0.18);
    osc2.frequency.exponentialRampToValueAtTime(bendFreq * 2, when + 0.18);
  }

  let lfo;
  if (isVibrato) {
    lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.5;
    lfoGain.gain.value = targetFreq * 0.014;
    lfo.connect(lfoGain).connect(osc1.frequency);
    lfo.start(when + 0.05);
  }

  shaper.curve = driveCurve;
  shaper.oversample = '2x';

  filter.type = 'lowpass';
  filter.Q.value = isBass ? 1.5 : 2.8;
  filter.frequency.setValueAtTime(isBass ? 600 : isMuted ? 700 : 3400, when);
  filter.frequency.exponentialRampToValueAtTime(isBass ? 240 : isMuted ? 320 : 1200, when + (isMuted ? 0.14 : 0.8));

  const peak = velocity * (isBass ? 0.45 : isHammerOrPull ? 0.25 : 0.34);
  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(peak, when + (isHammerOrPull ? 0.025 : 0.008));
  gain.gain.exponentialRampToValueAtTime(0.001, when + (isMuted ? 0.18 : 1.5));

  const mix2 = ctx.createGain();
  mix2.gain.value = isBass ? 0.5 : 0.3;

  osc1.connect(isBass ? filter : shaper);
  osc2.connect(mix2).connect(isBass ? filter : shaper);
  if (!isBass) shaper.connect(filter);
  filter.connect(gain);
  gain.connect(guitarBus);
  if (!isMuted && !isBass) gain.connect(room);

  osc1.start(when);
  osc2.start(when);

  const autoEnd = when + (isMuted ? 0.22 : 1.6);
  osc1.stop(autoEnd);
  osc2.stop(autoEnd);
  lfo?.stop(autoEnd);

  return {
    stop(release = 0.2, at = ctx.currentTime) {
      const t = Math.max(at, when);
      gain.gain.setTargetAtTime(0, t, release / 4);
      try {
        osc1.stop(t + release * 2);
        osc2.stop(t + release * 2);
        lfo?.stop(t + release * 2);
      } catch {}
    },
  };
}
