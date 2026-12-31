// What stands round the board of a fight of the Opiekunowie (guild-keeper-fight.js,
// guild-keeper-night.js; the author, 31.12.2026, of the Sunday's fight: „trzeba nazwać te
// ataki (…) te linie opisu są zbyt basic i cały taki jakby hud zbyt basic, powinno być
// bardziej fancy”): both sides' medallions with their HP in the sky, a plate that flies in
// with the name of a kind's own move, and under the board a panel with each move's name, a
// line of it and what it brought. The frames are of carved oak, gold and amber (PixelLab;
// art/keeper/hud-*.png), each of their pixels a whole number of the screen's.

import { screenPixels } from './crest.js';
import { h } from './dom.js';
import { FACE, KEEPER_FACES } from './keeper-faces.js';

const picture = (path) => `url("/art/${path}.png")`;

// The sizes of the frames' pixels in a window `room` wide: as large as two medallions with
// their bars fit into, and the plate over about two thirds of it.
export function hudPixels(room) {
  const ratio = screenPixels();
  const whole = (count) => `${Math.max(1, count) / ratio}px`;
  return { '--hud': whole(Math.floor((room * ratio + 0.5) / 538)), '--plate': whole(Math.round((room * ratio) / 345)) };
}

// A face for a medallion or for the panel: the head of an Opiekun ({ art, size, play }),
// or a creature of a wave ({ foe }).
export function hudFace({ art, size, play, foe }, className = '') {
  if (foe) return h('span', { class: `keeper-face keeper-face--foe ${className}`, vars: { '--face': picture(`monsters/${foe}`) } });
  const [x, y] = KEEPER_FACES[art] ?? [0, 0];
  const [columns, rows] = play === 'loop' ? [8, 3] : [9, 1];
  return h('span', { class: `keeper-face ${className}`, vars: { '--face': picture(`keeper/${art}`), '--fx': String(x), '--fy': String(y), '--fw': String(size[0] * columns), '--fh': String(size[1] * rows), '--side': String(FACE) } });
}

// A face in its ring of oak and gold.
export const hudMedal = (face) => h('span', { class: 'keeper-medal' }, hudFace(face), h('span', { class: 'keeper-medal-ring' }));

/**
 * One side of the fight in the sky: its face, its name, its HP and a word under it.
 * @param {{ name: string, note: string, hp: number, right?: boolean }} side with what hudFace takes
 */
export function hudSide({ name, note, hp, right = false, ...face }) {
  const fill = h('span', { class: 'keeper-hp-fill' });
  const late = h('span', { class: 'keeper-hp-late' });
  const bar = h('span', { class: 'keeper-hp', role: 'meter', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '100' }, late, fill);
  const medal = hudMedal(face);
  // (A long name takes smaller letters: twenty of them may stand in a hundred pixels.)
  const title = h('span', { class: 'keeper-hud-name', text: name, vars: { '--letters': String(name.length) } });
  const line = h('span', { class: 'keeper-hud-note', text: note });
  const element = h('div', { class: `keeper-hud-side${right ? ' keeper-hud-side--right' : ''}` }, medal, h('div', { class: 'keeper-hud-words' }, title, bar, line));
  let whole = hp;
  function set(left) {
    const part = whole > 0 ? Math.round((left / whole) * 1000) / 10 : 0;
    bar.setAttribute('aria-valuenow', String(Math.round(part)));
    bar.classList.toggle('keeper-hp--low', part > 0 && part <= 25);
    for (const one of [fill, late]) one.style.setProperty('--share', String(part / 100));
  }
  // Another one in its place: the next wave of a night.
  function change({ name: next, note: words, hp: strong, ...other }) {
    [title.textContent, line.textContent, whole] = [next, words, strong];
    title.style.setProperty('--letters', String(next.length));
    bar.setAttribute('aria-label', next);
    medal.firstChild.replaceWith(hudFace(other));
    set(strong);
  }
  return { element, set, change };
}

// The plate with the name of a kind's own move, in its tones; it goes out by itself.
export function hudPlate() {
  const element = h('p', { class: 'keeper-plaque', 'aria-hidden': 'true' });
  function show(text, tones) {
    const next = h('span', { class: 'keeper-plaque-name', text, vars: { '--light': tones[0], '--tone': tones[1], '--deep': tones[3] } });
    element.replaceChildren(next);
    element.classList.remove('keeper-plaque--on');
    // (Read once, so the same animation begins anew.)
    void element.offsetWidth;
    element.classList.add('keeper-plaque--on');
  }
  return { element, show, hide: () => element.classList.remove('keeper-plaque--on') };
}

// The panel under the board: whose move and what it is, or the end of the fight.
export function hudPanel() {
  const element = h('div', { class: 'keeper-panel', 'aria-live': 'polite' });
  const show = ({ art = null, title, text = null, effects = [], tones = null, end = false }) =>
    element.replaceChildren(
      ...[
        art && h('span', { class: 'keeper-panel-art' }, art),
        h(
          'div',
          { class: `keeper-panel-words${end ? ' keeper-panel-words--end' : ''}`, vars: tones ? { '--light': tones[0], '--tone': tones[1] } : {} },
          h('p', { class: 'keeper-panel-title', text: title }),
          text && h('p', { class: 'keeper-panel-text', text }),
          effects.length > 0 && h('p', { class: 'keeper-panel-effects' }, effects.map((effect) => h('span', { class: 'keeper-panel-effect', text: effect }))),
        ),
      ].filter(Boolean),
    );
  return { element, show };
}

// The picture of a kind's own move, for the panel.
export const moveEmblem = (kind) => h('img', { class: 'keeper-emblem', src: `/art/keeper/move-${kind}.png`, alt: '', width: 48, height: 48, draggable: 'false' });
