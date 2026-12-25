// Guitar Studio — shared music theory, tunings, chords and technique metadata.
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const FRETS = 16; // fret cells drawn after the open-string column (frets 1..16)
export const MAX_CAPO = 7;

export function midiToName(midi, flats = false) {
  const names = flats ? FLAT_NAMES : NOTE_NAMES;
  const n = Math.round(midi);
  return `${names[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
}

export function nameToMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d+)$/.exec(String(name).trim());
  if (!m) return NaN;
  const semis = LETTERS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return semis + (Number(m[3]) + 1) * 12;
}

export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

// Sample files use "s" for sharp, e.g. "Cs4.mp3".
export function sampleNameToMidi(name) {
  return nameToMidi(String(name).replace(/s(?=\d+$)/, '#'));
}

export function midiToSampleName(midi) {
  return midiToName(midi).replace('#', 's');
}

// Tunings are stored high-to-low (string 0 = high e, string 5 = low E) so the
// index matches tablature rows directly.
export const TUNINGS = {
  standard: { id: 'standard', name: 'Standard', notes: 'E A D G B E', open: [64, 59, 55, 50, 45, 40], labels: ['e', 'B', 'G', 'D', 'A', 'E'] },
  dropD: { id: 'dropD', name: 'Drop D', notes: 'D A D G B E', open: [64, 59, 55, 50, 45, 38], labels: ['e', 'B', 'G', 'D', 'A', 'D'] },
  eb: { id: 'eb', name: 'Half-step down', notes: 'Eb Ab Db Gb Bb Eb', open: [63, 58, 54, 49, 44, 39], labels: ['eb', 'Bb', 'Gb', 'Db', 'Ab', 'Eb'] },
  dadgad: { id: 'dadgad', name: 'DADGAD', notes: 'D A D G A D', open: [62, 57, 55, 50, 45, 38], labels: ['d', 'a', 'g', 'D', 'A', 'D'] },
  openG: { id: 'openG', name: 'Open G', notes: 'D G D G B D', open: [62, 59, 55, 50, 43, 38], labels: ['d', 'B', 'G', 'D', 'G', 'D'] },
  openD: { id: 'openD', name: 'Open D', notes: 'D A D F# A D', open: [62, 57, 54, 50, 45, 38], labels: ['d', 'A', 'F#', 'D', 'A', 'D'] },
};

export const DEFAULT_TUNING = 'standard';

export function getTuning(id) {
  return TUNINGS[id] || TUNINGS.standard;
}

// Pitch of a fret relative to the nut plus an optional capo.
export function noteAt(string, fret, tuningId = 'standard', capo = 0) {
  return getTuning(tuningId).open[string] + fret + capo;
}

// Pitch of an absolute fret position on the neck (capo shifts the open pitch).
export function soundingMidi(string, boardFret, tuningId = 'standard', capo = 0) {
  return getTuning(tuningId).open[string] + Math.max(boardFret, capo);
}

export const HARMONIC_OFFSETS = { 12: 12, 7: 19, 5: 24, 4: 28, 3: 31, 9: 16 };

export function harmonicMidi(string, touchFret, tuningId = 'standard', capo = 0) {
  const offset = HARMONIC_OFFSETS[touchFret] ?? 12;
  return getTuning(tuningId).open[string] + capo + offset;
}

// Chord shapes are written low-to-high: [low E, A, D, G, B, high e].
// null means "do not play this string"; 0 means open; numbers are frets
// relative to the capo.
export const CHORDS = {
  C: { full: 'C major', shape: [null, 3, 2, 0, 1, 0] },
  Cadd9: { full: 'C add 9', shape: [null, 3, 2, 0, 3, 3] },
  Cmaj7: { full: 'C major seventh', shape: [null, 3, 2, 0, 0, 0] },
  D: { full: 'D major', shape: [null, null, 0, 2, 3, 2] },
  Dm: { full: 'D minor', shape: [null, null, 0, 2, 3, 1] },
  D7: { full: 'D seventh', shape: [null, null, 0, 2, 1, 2] },
  E: { full: 'E major', shape: [0, 2, 2, 1, 0, 0] },
  Em: { full: 'E minor', shape: [0, 2, 2, 0, 0, 0] },
  Em7: { full: 'E minor seventh', shape: [0, 2, 2, 0, 3, 0] },
  E7: { full: 'E seventh', shape: [0, 2, 0, 1, 0, 0] },
  F: { full: 'F major', shape: [1, 3, 3, 2, 1, 1] },
  Fmaj7: { full: 'F major seventh', shape: [null, null, 3, 2, 1, 0] },
  G: { full: 'G major', shape: [3, 2, 0, 0, 0, 3] },
  G7: { full: 'G seventh', shape: [3, 2, 0, 0, 0, 1] },
  A: { full: 'A major', shape: [null, 0, 2, 2, 2, 0] },
  Am: { full: 'A minor', shape: [null, 0, 2, 2, 1, 0] },
  Am7: { full: 'A minor seventh', shape: [null, 0, 2, 0, 1, 0] },
  A7: { full: 'A seventh', shape: [null, 0, 2, 0, 2, 0] },
  B7: { full: 'B seventh', shape: [null, 2, 1, 2, 0, 2] },
};

export const CHORD_NAMES = Object.keys(CHORDS);

// High-to-low order, matching STRING indexes (0 = high e, 5 = low E).
export function chordOnStrings(name) {
  const chord = CHORDS[name];
  return chord ? [...chord.shape].reverse() : null;
}

// Absolute fret positions for a chord shape with the current capo.
export function chordShapeAt(name, capo = 0) {
  const shape = chordOnStrings(name);
  return shape ? shape.map((f) => (f === null ? null : f + capo)) : null;
}

// Sounding MIDI notes of a chord shape for the current tuning and capo.
export function chordMidis(name, tuningId = 'standard', capo = 0) {
  const shape = chordOnStrings(name);
  if (!shape) return [];
  const open = getTuning(tuningId).open;
  return shape
    .map((f, string) => (f === null ? null : open[string] + f + capo))
    .filter((v) => v !== null);
}

export function chordPitchClasses(name) {
  return [...new Set(chordMidis(name).map((m) => ((m % 12) + 12) % 12))].sort((a, b) => a - b);
}

// Find a playable position for a MIDI note on the neck.
export function findPosition(midi, tuningId = 'standard', capo = 0, maxFret = FRETS) {
  const open = getTuning(tuningId).open;
  let best = null;
  for (let string = 0; string < 6; string++) {
    const fret = midi - open[string];
    if (fret < capo || fret > maxFret) continue;
    if (!best || fret < best.fret) best = { string, fret };
  }
  return best;
}

export const TECHNIQUES = {
  hammer: { label: 'Hammer-on', glyph: 'h', hint: 'Pick the first note, then sound the next fret with the fretting hand without picking again.' },
  pull: { label: 'Pull-off', glyph: 'p', hint: 'Pick the higher note, then pull the finger away to sound the lower fret.' },
  slide: { label: 'Slide', glyph: '/', hint: 'Keep the string pressed and move the finger to the next fret.' },
  bend: { label: 'Bend', glyph: 'b', hint: 'Push or pull the string sideways to raise the pitch.' },
  vibrato: { label: 'Vibrato', glyph: '~', hint: 'Rock the fretting finger to make the pitch flutter.' },
  pm: { label: 'Palm mute', glyph: 'PM', hint: 'Rest the side of the picking hand on the strings near the bridge.' },
  open: { label: 'Open string', glyph: 'o', hint: 'Play the string without pressing a fret.' },
  arpeggio: { label: 'Arpeggio', glyph: 'arp', hint: 'Play the chord notes one after another.' },
  chord: { label: 'Chord', glyph: 'chord', hint: 'Sound several notes together.' },
  harmonic: { label: 'Harmonic', glyph: '◇', hint: 'Touch the string lightly above the fret wire and pick.' },
  dead: { label: 'Muted note', glyph: 'x', hint: 'Touch the strings without pressing them down to make a percussive sound.' },
};
