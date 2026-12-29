import { loadInstrument, ctx } from './engine.js';
import { createPiano } from './piano.js';
import { createGuitar } from './guitar.js';

const PIANO = [2, 3, 4, 5, 6].flatMap((o) => ['C', 'Ds', 'Fs', 'A'].map((n) => n + o)).concat('C7');
const GUITAR = ['E2', 'G2', 'As2', 'Cs3', 'E3', 'G3', 'As3', 'Cs4', 'E4', 'G4', 'As4', 'Cs5'];
const status = document.getElementById('loading');
let current = location.hash === '#guitar' ? 'guitar' : 'piano';
const rigs = {};

async function open(name) {
  Object.values(rigs).forEach((rig) => rig?.silence?.());
  current = name;
  history.replaceState(null, '', `#${name}`);
  document.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === name));
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  status.textContent = rigs[name] ? '' : 'Loading ' + name + '…';
  if (name in rigs) return;
  rigs[name] = null;
  try {
    const voice = await loadInstrument(name, name === 'piano' ? PIANO : GUITAR, (p) => {
      if (current === name) status.textContent = `Loading ${name} ${Math.round(p * 100)}%`;
    });
    const make = name === 'piano' ? createPiano : createGuitar;
    rigs[name] = make(voice, () => current === name);
    if (current === name) status.textContent = '';
    document.body.dataset[`${name}Ready`] = '1';
  } catch (err) {
    delete rigs[name];
    if (current === name) status.textContent = 'Could not load the instrument. Check your connection and switch tabs to retry.';
    console.error(err);
  }
}

document.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => open(t.dataset.tab)));
addEventListener('hashchange', () => {
  const next = location.hash === '#guitar' ? 'guitar' : 'piano';
  if (next !== current) open(next);
});
addEventListener('pointerdown', () => ctx.resume(), { once: true });
document.addEventListener('play', () => Object.values(rigs).forEach((rig) => rig?.silence?.()), true);
open(current);
