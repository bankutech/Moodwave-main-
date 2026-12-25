// Guitar Studio — ASCII guitar tablature parser and timing helpers.
//
// Supported notation (one character column = one 16th-note step):
//   h  hammer-on            2h4
//   p  pull-off             4p2
//   /  \  s  slide           2/4, 2---/4, 4\2
//   b  ^  bend              7b9 (bend up to fret 9), 7b (half step), 7^ (whole step)
//   ~  vibrato              7~~~
//   x  muted / dead note    x
//   <> natural harmonic     <12>
//   PM palm mute marker     turns palm muting on until the end of the bar
// A bar line "|" does not use a step. Notes in the same column form a chord.

const TAB_LINE = /^[A-Ga-g][#b]?\s*\|/;
const BARE_LINE = /^[|\-\d\shpbrsxPM/\\~().^<>]+$/i;
const TECH_LETTERS = 'hHpPsS';

function isTabLine(raw) {
  const line = String(raw).replace(/\r$/, '').trimEnd();
  if (!line.includes('|')) return false;
  if (TAB_LINE.test(line)) return true;
  return BARE_LINE.test(line) && (line.match(/-/g) || []).length >= 3;
}

function splitBlocks(text) {
  const rows = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let current = [];
  const flush = () => {
    if (current.length >= 6) {
      for (let i = 0; i + 6 <= current.length; i += 6) blocks.push(current.slice(i, i + 6));
    }
    current = [];
  };
  for (const row of rows) {
    if (isTabLine(row)) current.push(row);
    else flush();
  }
  flush();
  return blocks;
}

export function parseTab(text) {
  const notes = [];
  let bars = [0];
  let step = 0;

  for (const block of splitBlocks(text)) {
    const lines = block.map((line) => line.slice(line.indexOf('|') + 1));
    const width = Math.max(...lines.map((l) => l.length));
    const lastOnString = new Array(6).fill(null);
    const skip = new Array(6).fill(-1);
    let pmMode = false;

    for (let col = 0; col < width; col++) {
      const atBar = lines.every((line) => line[col] === '|' || line[col] === undefined);
      if (atBar) {
        if (bars[bars.length - 1] !== step && step > 0) bars.push(step);
        lastOnString.fill(null);
        pmMode = false;
        continue;
      }

      // Palm-mute markers ("PM" or "P.M.") switch palm muting on for this bar.
      for (let s = 0; s < 6; s++) {
        if (skip[s] > col) continue;
        const marker = /^(P\.?M\.?)/.exec(lines[s].slice(col));
        if (marker) {
          pmMode = true;
          skip[s] = col + marker[0].length;
        }
      }

      for (let s = 0; s < 6; s++) {
        if (skip[s] > col) continue;
        const line = lines[s];
        const ch = line[col];
        if (ch === undefined) continue;

        // Natural harmonic <12>
        if (ch === '<') {
          const m = /^<(\d{1,2})>/.exec(line.slice(col));
          if (m) {
            const fret = Number(m[1]);
            if (fret <= 24) {
              notes.push({
                step, string: s, fret, from: undefined, bend: 0, vibrato: false,
                pm: pmMode, harmonic: true, muted: false, technique: 'harmonic',
              });
              lastOnString[s] = fret;
            }
            skip[s] = col + m[0].length;
            continue;
          }
        }

        // Muted / dead note
        if (ch === 'x' || ch === 'X') {
          notes.push({
            step, string: s, fret: 0, from: undefined, bend: 0, vibrato: false,
            pm: pmMode, harmonic: false, muted: true, technique: 'dead',
          });
          continue;
        }

        if (!/[0-9]/.test(ch)) continue;
        if (/[0-9]/.test(line[col - 1] || '')) continue; // second digit of a fret number

        const fm = /^\d{1,2}/.exec(line.slice(col));
        const fret = Number(fm[0]);
        let cursor = col + fm[0].length;
        if (fret > 24) {
          skip[s] = cursor;
          continue;
        }

        const prevChar = line[col - 1] || '';
        const prev = lastOnString[s];
        let technique = null;
        let from;
        if (prevChar === 'h' || prevChar === 'H') {
          technique = 'hammer';
          if (prev !== null) from = prev;
        } else if (prevChar === 'p' || prevChar === 'P') {
          technique = 'pull';
          if (prev !== null) from = prev;
        } else if (prevChar === '/' || prevChar === '\\' || prevChar === 's' || prevChar === 'S') {
          technique = 'slide';
          if (prev !== null) from = prev;
        }

        // Bend: 7b9, 7b, 7^, 7b(9)
        let bend = 0;
        const bendMatch = /^(b|\^)(\(?\d{1,2}\)?)?/.exec(line.slice(cursor));
        if (bendMatch) {
          const targetText = bendMatch[2]?.replace(/[()]/g, '');
          const target = targetText ? Number(targetText) : null;
          bend = target !== null ? Math.max(0.5, Math.min(6, target - fret)) : (bendMatch[1] === '^' ? 2 : 1);
          if (!(bend > 0)) bend = 1;
          cursor += bendMatch[0].length;
          technique = 'bend';
        }

        // Vibrato: 7~~~
        let vibrato = false;
        const vibMatch = /^~+/.exec(line.slice(cursor));
        if (vibMatch) {
          vibrato = true;
          cursor += vibMatch[0].length;
        }

        skip[s] = Math.max(skip[s], cursor);
        const note = {
          step, string: s, fret, from, bend, vibrato, pm: pmMode,
          harmonic: false, muted: false,
          technique: technique || (vibrato ? 'vibrato' : null),
        };
        notes.push(note);
        lastOnString[s] = fret;
      }
      step++;
    }
  }

  if (!bars.length || bars[0] !== 0) bars = [0];
  bars = [...new Set(bars)].filter((stepIndex) => stepIndex <= step).sort((a, b) => a - b);
  if (barEnding(step) && bars[bars.length - 1] !== step) bars.push(step);
  if (bars.length < 2) bars = [0, step];

  notes.sort((a, b) => a.step - b.step || a.string - b.string);
  return { notes, bars, length: step };
}

// Keep bars ending at the final step when notes exist.
function barEnding(step) {
  return step > 0;
}

export function groupByStep(notes) {
  const map = new Map();
  for (const note of notes) {
    if (!map.has(note.step)) map.set(note.step, []);
    map.get(note.step).push(note);
  }
  return map;
}

// Seconds per step (one tab column) at a tempo and speed percentage.
export function stepDuration(bpm = 96, speedPct = 100) {
  const safeBpm = Math.max(30, Math.min(240, Number(bpm) || 96));
  const safeSpeed = Math.max(10, Number(speedPct) || 100);
  return (60 / safeBpm / 4) * (100 / safeSpeed);
}

export function formatTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

// Wrap a step index into a looping range [start, end).
export function wrapStep(u, start, end) {
  const span = end - start;
  if (!(span > 0)) return start;
  return start + ((((u - start) % span) + span) % span);
}

export function findBarIndex(bars, step) {
  const count = Math.max(0, bars.length - 1);
  for (let i = 0; i < count; i++) {
    if (step < bars[i + 1]) return i;
  }
  return Math.max(0, count - 1);
}
