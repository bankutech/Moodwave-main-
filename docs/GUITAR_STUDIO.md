# Guitar Studio — Feature Architecture

Guitar Studio is a native MoodWave feature at `/guitar.html`. It uses the same
vanilla HTML/CSS/JS front end as the rest of MoodWave (no build step, no new
dependencies) and follows the existing "Neon Glass" design language: `#04020e`
background, `#d946ef` accent, `#ffcc33` highlight, Syne / Cormorant Garamond /
DM Mono typography, pill controls and the shared header, footer and cursor.

## Files

| File | Role |
| :--- | :--- |
| `public/guitar.html` | Page shell, navigation, stage and the four mode panels. |
| `public/guitar-studio.css` | All Guitar Studio styles (external file, CSP-safe). |
| `public/guitar/music.js` | Notes, MIDI, tunings, capo, chord shapes, techniques. |
| `public/guitar/audio.js` | Independent Web Audio guitar engine (acoustic + electric). |
| `public/guitar/tab.js` | ASCII tab parser, technique parsing, timing and loop maths. |
| `public/guitar/songs.js` | Original demonstrations and public-domain tunes. |
| `public/guitar/fretboard.js` | 3D CSS fretboard, strings, frets, markers, chord shapes. |
| `public/guitar/player.js` | Tab transport, scheduler, scrolling tab, canvas highway. |
| `public/guitar/practice.js` | Lessons, drills, guided practice, scoring, history. |
| `public/guitar/library.js` | Song search, filters, favourites, recent and resume. |
| `public/guitar/main.js` | Wires the stage, modes, controls and modules together. |

## Audio engine

`GuitarEngine` loads the existing CC BY 3.0 guitar samples from
`public/samples/guitar/` (credited in `public/samples/CREDITS.md`). Any MIDI note
is played by pitch-shifting the nearest sample with `playbackRate`, so every
string and fret has an accurate frequency. If a sample cannot load, the engine
falls back to a synthesised voice.

Signal path: voice gain -> acoustic or electric bus -> compressor -> output,
with a generated convolution reverb send. The electric bus adds a waveshaper,
low-pass and presence filter for an amp-like tone. Techniques use Web Audio
parameters: `detune` ramps for hammer-ons, pull-offs, slides and bends, an LFO
for vibrato, a low-pass and short envelope for palm muting, a noise burst for
muted notes and a soft octave voice for harmonics. Playback speed is handled by
the transport clock, so scheduled audio, visuals and tabs stay in sync.

## Tab player

The player runs on the AudioContext clock. A 25 ms look-ahead scheduler places
notes ahead of time; the rAF loop reads the same clock to highlight the
fretboard, the classic scrolling tab sheet and the canvas highway. Loop ranges
wrap in step space (`wrapStep`), so seeking, speed changes and loops never
break sync. Pausing, seeking, looping or changing speed stops live voices and
re-anchors the transport from the current position.

## Practice and evaluation

- **Fretboard taps** always work and are the most reliable input.
- **Web MIDI** uses `navigator.requestMIDIAccess`; it works in Chromium browsers
  and shows a clear status when unavailable.
- **Microphone** uses `getUserMedia` plus autocorrelation pitch detection. It
  detects one note at a time and is sensitive to noise and harmonics, so chord
  lessons and chord scoring require fretboard taps or MIDI. This limitation is
  shown in the interface.

Progress, favourites, recent songs and practice history are stored in
`localStorage` under `mw:guitar:*` keys, the same pattern the rest of MoodWave
uses for favourites and playlists. No database tables were added.

## Existing studio fix

`public/studio/engine.js` referenced undefined variables (`tone`, `ctx2`, `x`)
and did not pitch-shift samples, so the old Play page produced no guitar sound.
Those faults are fixed so the existing piano/guitar page keeps working.
