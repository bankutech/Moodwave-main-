// Guitar Studio — independent Web Audio guitar engine.
// Free and open-source: uses the CC BY 3.0 samples already bundled in
// public/samples/guitar (see public/samples/CREDITS.md), with a synthesised
// fallback if a sample is missing. No external services or paid APIs.
import { midiToFreq, sampleNameToMidi } from './music.js';

const SAMPLE_NAMES = ['E2', 'G2', 'As2', 'Cs3', 'E3', 'G3', 'As3', 'Cs4', 'E4', 'G4', 'As4', 'Cs5'];
const SAMPLE_PATH = 'samples/guitar/';

export class GuitarEngine {
  constructor() {
    this.ctx = null;
    this.samples = [];
    this.ready = false;
    this.initPromise = null;
    this.preset = 'acoustic';
    this.volume = 0.85;
    this.reverbAmount = 0.22;
    this.voices = new Set();
    this.stringVoices = new Map();
    this.master = null;
    this.acousticBus = null;
    this.electricBus = null;
    this.wet = null;
    this.convolver = null;
    this.reverbSend = null;
  }

  get supported() {
    return Boolean(typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
  }

  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  get state() {
    return this.ctx ? this.ctx.state : 'closed';
  }

  init(onProgress) {
    if (this.ready) return Promise.resolve();
    if (this.initPromise) return this.initPromise;
    this.initPromise = this._init(onProgress).catch((err) => {
      this.initPromise = null;
      console.error('Guitar audio could not start:', err);
      throw err;
    });
    return this.initPromise;
  }

  async _init(onProgress) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('Web Audio is not supported in this browser');
    this.ctx = new AC({ latencyHint: 'interactive' });
    this._buildGraph();
    onProgress?.(0);
    await this._loadSamples(onProgress);
    this.ready = true;
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 20;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // Reverb bus with a generated impulse response (no external assets).
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this._impulse(2.4, 2.6);
    this.wet = ctx.createGain();
    this.wet.gain.value = this.reverbAmount;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1;
    this.reverbSend.connect(this.convolver);
    this.convolver.connect(this.wet);
    this.wet.connect(this.master);

    // Acoustic bus: gentle tone shaping.
    const aIn = ctx.createGain();
    const aHp = ctx.createBiquadFilter();
    aHp.type = 'highpass';
    aHp.frequency.value = 65;
    const aLp = ctx.createBiquadFilter();
    aLp.type = 'lowpass';
    aLp.frequency.value = 7600;
    aIn.connect(aHp).connect(aLp);
    aLp.connect(this.master);
    const aSend = ctx.createGain();
    aSend.gain.value = 0.24;
    aLp.connect(aSend).connect(this.reverbSend);
    this.acousticBus = aIn;

    // Electric bus: amp-like waveshaper, low-pass and presence lift.
    const eIn = ctx.createGain();
    const eHp = ctx.createBiquadFilter();
    eHp.type = 'highpass';
    eHp.frequency.value = 95;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this._distortionCurve(16);
    shaper.oversample = '2x';
    const eLp = ctx.createBiquadFilter();
    eLp.type = 'lowpass';
    eLp.frequency.value = 4300;
    eLp.Q.value = 0.7;
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 1900;
    presence.Q.value = 0.9;
    presence.gain.value = 3;
    eIn.connect(eHp).connect(shaper).connect(eLp).connect(presence);
    presence.connect(this.master);
    const eSend = ctx.createGain();
    eSend.gain.value = 0.13;
    presence.connect(eSend).connect(this.reverbSend);
    this.electricBus = eIn;
  }

  _impulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * duration));
    const buffer = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  _distortionCurve(amount = 18) {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = amount;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * Math.PI / 180) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  async _loadSamples(onProgress) {
    const ctx = this.ctx;
    let done = 0;
    const total = SAMPLE_NAMES.length;
    const tick = () => {
      done += 1;
      onProgress?.(done / total);
    };
    const banks = await Promise.all(SAMPLE_NAMES.map(async (name) => {
      try {
        const res = await fetch(`${SAMPLE_PATH}${name}.mp3`);
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.arrayBuffer();
        const buffer = await ctx.decodeAudioData(data);
        tick();
        return { name, midi: sampleNameToMidi(name), buffer };
      } catch (err) {
        tick();
        return null;
      }
    }));
    this.samples = banks.filter(Boolean).sort((a, b) => a.midi - b.midi);
  }

  async resume() {
    if (!this.ctx) return false;
    if (this.ctx.state === 'running') return true;
    try {
      await this.ctx.resume();
    } catch {
      // Browser refused to resume (no user gesture yet).
    }
    return this.ctx.state === 'running';
  }

  async ensureReady(onProgress) {
    if (!this.ready) await this.init(onProgress);
    await this.resume();
    return this.ready;
  }

  setPreset(preset) {
    this.preset = preset === 'electric' ? 'electric' : 'acoustic';
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v)));
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.now(), 0.02);
  }

  setReverb(amount) {
    this.reverbAmount = Math.max(0, Math.min(1, Number(amount)));
    if (this.wet) this.wet.gain.setTargetAtTime(this.reverbAmount, this.now(), 0.05);
  }

  _nearestSample(midi) {
    if (!this.samples.length) return null;
    let best = this.samples[0];
    let bestDist = Math.abs(best.midi - midi);
    for (let i = 1; i < this.samples.length; i++) {
      const dist = Math.abs(this.samples[i].midi - midi);
      if (dist < bestDist) {
        best = this.samples[i];
        bestDist = dist;
      }
    }
    return best;
  }

  _makeMuted(opts, targetBus) {
    const ctx = this.ctx;
    const { start, vel, string } = opts;
    const voiceGain = ctx.createGain();
    voiceGain.connect(targetBus);
    const length = Math.floor(ctx.sampleRate * 0.09);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 300 + vel * 120;
    band.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vel * 0.55, start + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
    noise.connect(band).connect(g).connect(voiceGain);
    noise.start(start);
    noise.stop(start + 0.13);
    return this._trackVoice({ nodes: [noise], gain: voiceGain, start, stopEnd: start + 0.14, string, midi: null });
  }

  _trackVoice({ nodes, lfos = [], gain, filter = null, start, stopEnd, string, midi }) {
    const ctx = this.ctx;
    const voice = {
      start,
      stopEnd,
      string,
      midi,
      done: false,
      stop: (at = ctx.currentTime, release = 0.1) => {
        if (voice.done) return;
        const t = Math.max(at, ctx.currentTime, start);
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setTargetAtTime(0.0001, t, Math.max(0.008, release / 3));
        } catch {}
        for (const node of [...nodes, ...lfos]) {
          try {
            node.stop(t + Math.max(0.05, release * 2.2));
          } catch {}
        }
        voice.done = true;
      },
    };
    this.voices.add(voice);
    if (string !== null && string !== undefined) this.stringVoices.set(string, voice);
    const delay = Math.max(0, (stopEnd - ctx.currentTime) * 1000) + 450;
    voice.cleanupTimer = setTimeout(() => this._forget(voice), delay);
    return voice;
  }

  _forget(voice) {
    this.voices.delete(voice);
    if (voice.string !== null && voice.string !== undefined && this.stringVoices.get(voice.string) === voice) {
      this.stringVoices.delete(voice.string);
    }
    clearTimeout(voice.cleanupTimer);
  }

  // Schedule one plucked note. All pitch movement uses `detune` (cents) on the
  // source nodes, so samples and synthesised oscillators share the same logic.
  pluck(options = {}) {
    if (!this.ready || !this.ctx) return null;
    const ctx = this.ctx;
    const {
      string = null,
      midi = null,
      when = ctx.currentTime + 0.006,
      duration = 2.2,
      velocity = 0.8,
      technique = null,
      fromMidi = null,
      bend = 0,
      vibrato = false,
      vibratoDepth = 20,
      pm = false,
      palmMute = false,
      harmonic = false,
      muted = false,
      release = 0.28,
      slideTime = 0.15,
      preset = null,
    } = options;

    if (!muted && midi === null) return null;
    const start = Math.max(when, ctx.currentTime + 0.001);
    const palm = Boolean(pm || palmMute);
    const bus = (preset || this.preset) === 'electric' ? this.electricBus : this.acousticBus;
    const vel = Math.max(0.05, Math.min(1.25, velocity));

    // Stop an earlier ringing note on the same string at the new note start.
    if (string !== null && string !== undefined) {
      const prev = this.stringVoices.get(string);
      if (prev && prev.start <= start + 0.004 && !prev.done) prev.stop(start, 0.07);
    }

    if (muted) return this._makeMuted({ start, vel, string }, bus);

    const voiceFilter = ctx.createBiquadFilter();
    if (palm) {
      voiceFilter.type = 'lowpass';
      voiceFilter.frequency.value = 620 + vel * 280;
      voiceFilter.Q.value = 0.7;
    }
    const voiceGain = ctx.createGain();
    if (palm) voiceFilter.connect(voiceGain);
    voiceGain.connect(bus);

    const nodes = [];
    const lfos = [];
    const detuneParams = [];

    // Pitch movement relative to the target note, in cents.
    let detuneStart = 0;
    let detuneEnd = 0;
    let moveTime = 0;
    if (fromMidi !== null && fromMidi !== undefined && fromMidi !== midi) {
      detuneStart = (fromMidi - midi) * 100;
      moveTime = technique === 'slide' ? slideTime : 0.05;
    }
    if (bend > 0) {
      detuneEnd = bend * 100;
      moveTime = Math.min(0.26, Math.max(0.1, duration * 0.55));
    }

    const applyDetune = (param) => {
      detuneParams.push(param);
      param.setValueAtTime(detuneStart, start);
      if (moveTime > 0) {
        const target = detuneEnd || 0;
        const whenEnd = start + moveTime;
        if (target === detuneStart) {
          param.setValueAtTime(target, whenEnd);
        } else {
          param.exponentialRampToValueAtTime(Math.max(0.0001, Math.abs(target)) * Math.sign(target || 1) || 0.0001, whenEnd);
        }
      }
    };

    // Simpler, robust detune ramp: linear interpolation in cents.
    const setDetune = (param) => {
      detuneParams.push(param);
      param.setValueAtTime(detuneStart, start);
      if (moveTime > 0) param.linearRampToValueAtTime(detuneEnd || 0, start + moveTime);
    };

    const sample = this._nearestSample(midi);
    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample.buffer;
      src.playbackRate.setValueAtTime(2 ** ((midi - sample.midi) / 12), start);
      setDetune(src.detune);
      src.connect(palm ? voiceFilter : voiceGain);
      nodes.push(src);
    } else {
      // Synthesised fallback voice.
      const freq = midiToFreq(midi);
      const presetType = (preset || this.preset) === 'electric';
      const osc1 = ctx.createOscillator();
      osc1.type = presetType ? 'sawtooth' : 'triangle';
      osc1.frequency.setValueAtTime(freq, start);
      setDetune(osc1.detune);
      const osc2 = ctx.createOscillator();
      osc2.type = presetType ? 'square' : 'sawtooth';
      osc2.frequency.setValueAtTime(freq * 1.002, start);
      setDetune(osc2.detune);
      const mix1 = ctx.createGain();
      mix1.gain.value = 0.55;
      const mix2 = ctx.createGain();
      mix2.gain.value = presetType ? 0.22 : 0.14;
      osc1.connect(mix1);
      osc2.connect(mix2);
      mix1.connect(palm ? voiceFilter : voiceGain);
      mix2.connect(palm ? voiceFilter : voiceGain);
      nodes.push(osc1, osc2);
    }

    // Shared vibrato LFO added to every detune param.
    if (vibrato) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 5.3;
      const depth = ctx.createGain();
      depth.gain.value = vibratoDepth * (harmonic ? 0.4 : 1);
      lfo.connect(depth);
      for (const param of detuneParams) depth.connect(param);
      lfo.start(start);
      lfos.push(lfo);
    }

    const attack = technique === 'hammer' || technique === 'pull' ? 0.006 : 0.004;
    const peak = vel * (palm ? 0.78 : 0.92) * (harmonic ? 0.62 : 1);
    const relAt = start + Math.max(0.06, duration);
    const bodyEnd = Math.min(relAt, start + 0.42);
    const gain = voiceGain.gain;
    gain.setValueAtTime(0.0001, start);
    gain.linearRampToValueAtTime(Math.max(0.0002, peak), start + attack);
    if (bodyEnd > start + attack + 0.02) {
      gain.exponentialRampToValueAtTime(Math.max(0.0003, peak * (palm ? 0.35 : 0.52)), bodyEnd);
    }
    gain.setTargetAtTime(0.0001, Math.max(bodyEnd, relAt), Math.max(0.02, release / 3.2));

    const stopEnd = relAt + Math.max(0.12, release * 2.2);
    for (const node of nodes) {
      try {
        node.start(start);
        node.stop(stopEnd + 0.04);
      } catch {}
    }
    for (const lfo of lfos) {
      try {
        lfo.stop(stopEnd + 0.04);
      } catch {}
    }

    return this._trackVoice({ nodes, lfos, gain: voiceGain, filter: voiceFilter, start, stopEnd, string, midi });
  }

  // Strum a chord shape given as high-to-low frets (null = skip string).
  strum({ frets, open, capo = 0, direction = 1, when = this.now() + 0.012, spread = 0.02, ...rest }) {
    const order = direction >= 0 ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5];
    let i = 0;
    const handles = [];
    for (const s of order) {
      const shapeFret = frets[s];
      if (shapeFret === null || shapeFret === undefined) continue;
      const absFret = Math.max(capo, shapeFret + capo);
      handles.push(this.pluck({
        string: s,
        midi: open[s] + absFret,
        when: when + i * spread,
        ...rest,
      }));
      i += 1;
    }
    return handles;
  }

  // Light metronome click for guided practice count-ins.
  click(when = this.now() + 0.01, accent = false) {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx;
    const start = Math.max(when, ctx.currentTime + 0.001);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1600 : 1100, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(accent ? 0.16 : 0.09, start + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.06);
    osc.connect(g).connect(this.master);
    osc.start(start);
    osc.stop(start + 0.08);
  }

  stopString(string, at = null, release = 0.06) {
    if (!this.ctx) return;
    const voice = this.stringVoices.get(string);
    if (voice && !voice.done) voice.stop(at ?? this.ctx.currentTime, release);
  }

  panic() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const voice of [...this.voices]) voice.stop(now, 0.04);
    this.voices.clear();
    this.stringVoices.clear();
  }
}

export { SAMPLE_NAMES };
