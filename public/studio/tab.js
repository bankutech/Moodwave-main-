export const TUNINGS = {
  Standard: { open: [64, 59, 55, 50, 45, 40], labels: ['e', 'B', 'G', 'D', 'A', 'E'] },
  'Drop D': { open: [64, 59, 55, 50, 45, 38], labels: ['e', 'B', 'G', 'D', 'A', 'D'] },
  'Open G': { open: [62, 59, 55, 50, 43, 38], labels: ['d', 'B', 'G', 'D', 'G', 'D'] },
  DADGAD: { open: [62, 57, 55, 50, 45, 38], labels: ['d', 'A', 'G', 'D', 'A', 'D'] },
};

const TECHNIQUE_TOKEN = {
  h: 'hammer',
  p: 'pull',
  '/': 'slide',
  '\\': 'slide',
  b: 'bend',
  '~': 'vibrato',
};

export function parseTab(text) {
  const rows = String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[A-Ga-g#b]?\s*\|[-\d|hpbrx/\\~().\s]*$/.test(l));

  const notes = [];
  const bars = [0];
  let step = 0;

  for (let block = 0; block + 6 <= rows.length; block += 6) {
    const lines = rows.slice(block, block + 6).map((l) => l.slice(l.indexOf('|') + 1));
    const width = Math.max(...lines.map((l) => l.length));

    for (let col = 0; col < width; col++) {
      if (lines.every((l) => l[col] === '|' || l[col] === undefined)) {
        if (bars.at(-1) !== step) bars.push(step);
        continue;
      }

      lines.forEach((line, string) => {
        const ch = line[col] || '';
        const prev = line[col - 1] || '';

        if (ch === 'x' || ch === 'X') {
          notes.push({ step, string, fret: 0, technique: 'mute' });
          return;
        }

        if (!/\d/.test(ch) || /\d/.test(prev)) return;
        const match = line.slice(col).match(/^(\d+)([b~])?/);
        if (!match) return;
        const fret = Number(match[1]);
        if (fret > 24) return;

        let technique = 'normal';
        let from;

        if (/[\/\\]/.test(prev)) {
          technique = 'slide';
          from = notes.findLast((n) => n.string === string)?.fret;
        } else if (prev === 'h' || prev === 'p') {
          technique = TECHNIQUE_TOKEN[prev];
          from = notes.findLast((n) => n.string === string)?.fret;
        } else if (match[2] && TECHNIQUE_TOKEN[match[2]]) {
          technique = TECHNIQUE_TOKEN[match[2]];
        }

        notes.push({
          step,
          string,
          fret,
          ...(technique !== 'normal' ? { technique } : {}),
          ...(from !== undefined ? { from } : {}),
        });
      });

      step++;
    }
  }

  if (bars.at(-1) !== step) bars.push(step);
  return { notes, bars, length: step };
}
