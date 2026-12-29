// The choice of the last horse in the Stajnia, once and for good (the author,
// 29.12.2026: „Jeden wybór, można do tego zrobić jakąś scenkę ze Stajennym”,
// „Niech gra tez ostrzega przed wyborem, że to ostateczny wybór”; stable.js in
// the engine and on the server): the inside of the stable with the three
// horses side by side, and under it the koniuszy's words. A tap on a horse
// brings it a step nearer and tells what it gives and costs, with „Wybieram
// tego konia”; the game asks once more before anything is paid, and then the
// chosen one stands there alone.
//
// The stable and the horses are drawn in whole pixels of the screen, as many
// for each (pixel-scene.js): as many as let the three stand in the window. A
// low window shows less of what is over them, down to a little over their heads
// (`least` rows), so that „Wybieram tego konia” stays in sight.

import { residentBust } from './art.js';
import { screenPixels } from './crest.js';
import { fill, h } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { paintAlone, paintPieces, pictureFrom, sized } from './pixel-scene.js';
import { follow } from './sharp.js';
import { playSound } from './sound.js';
import { call } from './state.js';
import { closeSheet, openSheet, withButton } from './ui.js';

// The stable, and where the horses stand in it: with so many of its columns in
// sight, the first column of each, and the row of each one's hooves. The one
// on the left is the nearest.
const STABLE = { src: '/art/places/stable-choice.png', width: 400, height: 240, least: 140 };
const STANDS = [
  [320, [42, 135, 225]],
  [360, [24, 136, 243]],
  [400, [4, 138, 263]],
];
const HOOVES = [231, 227, 223];
// The one looked at stands so many rows nearer than the rest.
const NEARER = 5;

// Where the three begin with `across` columns in sight.
export function standsAt(across) {
  const [from, to] = across < STANDS[1][0] ? [STANDS[0], STANDS[1]] : [STANDS[1], STANDS[2]];
  const part = Math.min(1, Math.max(0, (across - from[0]) / (to[0] - from[0])));
  return from[1].map((column, index) => Math.round(column + (to[1][index] - column) * part));
}

// How many of the screen's pixels one of the stable takes, with `own` of them
// across: the most that leave 360 of its columns in sight, or one more, as long
// as 320 are left, where it would end well short of the window's edges.
export function stablePixel(own) {
  const times = Math.max(1, Math.floor(own / STANDS[1][0]));
  return own / times > STABLE.width * 1.1 && own / (times + 1) >= STANDS[0][0] ? times + 1 : times;
}

// The stable with the horses, each a button; `pick(kind)`: a tap on one;
// `room()`: how high it may be, in the page's pixels. `show(id, alone)`: the
// one looked at, and whether it stands there alone, for the next `draw()`;
// `still(yes)`: whether the horses take no taps.
function horseStable(kinds, pick, room) {
  const inside = h('canvas', { class: 'horse-inside', 'aria-hidden': 'true' });
  const horses = kinds.map((kind, index) => {
    const drawn = h('canvas', { width: 0, height: 0, 'aria-hidden': 'true' });
    const stand = h('button', { type: 'button', class: 'horse-stand', 'aria-label': kind.name, 'aria-pressed': 'false', 'data-horse': kind.id, onClick: () => pick(kind) }, drawn);
    return { id: kind.id, index, stand, drawn, width: 0 };
  });
  const element = h('div', { class: 'horse-stable', role: 'group', 'aria-label': t('Trzy konie w stajni') }, inside, horses.map(({ stand }) => stand));
  let [looked, alone] = [null, false];

  function draw() {
    const ratio = screenPixels();
    const own = Math.round(element.clientWidth * ratio);
    if (!own) return;
    const times = stablePixel(own);
    const px = times / ratio;
    const seen = Math.min(STABLE.width, 2 * Math.floor(own / times / 2));
    const rows = Math.min(STABLE.height, Math.max(STABLE.least, Math.floor(room() / px)));
    // The first column in sight, and what is left beside them in the window.
    const left = (STABLE.width - seen) / 2;
    const beside = Math.floor((own - seen * times) / 2) / ratio;
    sized(inside, seen * times, rows * times);
    Object.assign(inside.style, { width: `${seen * px}px`, height: `${rows * px}px`, marginLeft: `${beside}px` });
    paintPieces(inside, [pictureFrom(STABLE.src).then((picture) => [picture, 0, 0])], { left, top: STABLE.height - rows, times }, { says: STABLE.src });
    const columns = standsAt(seen);
    for (const horse of horses) {
      const { id, index, stand, drawn, width } = horse;
      const near = looked === id;
      const [column, row] = near && alone ? [Math.round((STABLE.width - width) / 2), HOOVES[0]] : [columns[index], HOOVES[index] + (near ? NEARER : 0)];
      stand.style.setProperty('--x', `${beside + (column - left) * px}px`);
      stand.style.setProperty('--y', `${(row + 1 - STABLE.height) * px}px`);
      stand.style.zIndex = String(near ? horses.length + 1 : horses.length - index);
      stand.classList.toggle('is-back', looked !== null && !near);
      stand.classList.toggle('is-gone', alone && !near);
      stand.setAttribute('aria-pressed', String(near));
      const picture = pictureFrom(`/art/mounts/${id}.png`);
      picture.then(
        ({ naturalWidth }) => {
          horse.width = naturalWidth;
          return paintAlone(drawn, picture, times);
        },
        () => {},
      );
    }
  }

  return {
    element,
    draw,
    show(id, only = false) {
      [looked, alone] = [id, only];
      element.classList.add('is-moving');
    },
    still: (yes) => (element.inert = yes),
  };
}

/**
 * The scene in the game's window: the Stajnia as the server tells it (its
 * `kinds` with their prices, and the words of the `choice`); `groom`: the
 * koniuszy, a resident of the Osada; `gold` of the character; `trade`: whether
 * its mount goes in part-exchange; `gives(kind)`: the lines of what a horse
 * gives (stable.js); `apply(answer)`: the Osada takes the server's answer.
 */
export function openHorseChoice({ kinds, choice }, { groom, gold, trade, gives, apply }) {
  const words = h('div', { class: 'horse-words' });
  // As much of the window at its highest as all but the stable leaves.
  const scene = horseStable(kinds, look, () => {
    const body = scene.element.closest('.sheet-body');
    return (parseFloat(getComputedStyle(body.closest('dialog')).maxHeight) || Infinity) - 2 - (body.offsetHeight - scene.element.offsetHeight);
  });
  const heading = (text) => h('h2', { class: 'sheet-title horse-title', tabindex: '-1', text });
  const line = (text, look = null) => h('p', { class: look, text });
  // The koniuszy's words; his name over them only the first time.
  const said = (what, first = false) =>
    h(
      'div',
      { class: 'horse-said' },
      h('span', { class: 'horse-groom' }, residentBust(groom.id)),
      h('div', {}, line(`${groom.name}, ${groom.title}`, first ? 'settlement-resident-name' : 'visually-hidden'), line(t('„{line}”', { line: what }), 'settlement-greeting')),
    );

  // What it costs the character, with the reason when that is less than its price.
  function cost({ price }) {
    const vars = { gold: formatNumber(price) };
    return line(trade ? t('Cena: {gold} zł, z Twoim wierzchowcem w rozliczeniu.', vars) : t('Cena: {gold} zł', vars));
  }

  // What stands under the stable, which then takes the room left. A screen
  // reader is told of the horse tapped; the question, and what follows it, get
  // the focus on their heading instead (`led`).
  function say(parts, led = false) {
    words.setAttribute('aria-live', led ? 'off' : 'polite');
    fill(words, parts);
    scene.draw();
    if (led) words.querySelector('.horse-title')?.focus({ preventScroll: true });
  }

  function look(kind) {
    const short = kind.price - gold;
    const take = h('button', {
      type: 'button',
      class: 'button button--system horse-take',
      text: short > 0 ? t('Brakuje Ci {gold} zł', { gold: formatNumber(short) }) : t('Wybieram tego konia'),
      disabled: short > 0,
      onClick: () => ask(kind),
    });
    scene.show(kind.id);
    say([
      heading(kind.name),
      h('div', { class: 'horse-told' }, said(kind.line), gives(kind)),
      cost(kind),
      line(t('Wybierasz raz na zawsze. Dwóch pozostałych już nie kupisz.'), 'horse-warning'),
      take,
    ]);
  }

  function ask(kind) {
    const [one, other] = kinds.filter((each) => each !== kind).map((each) => each.genitive);
    const back = () => {
      scene.still(false);
      look(kind);
      words.querySelector('.horse-take')?.focus({ preventScroll: true });
    };
    scene.still(true);
    say(
      [
        heading(t('To ostateczny wybór')),
        line(t('{name} zostanie z Tobą na zawsze. Nigdy już nie kupisz {one} ani {other} i nic tego później nie zmieni.', { name: kind.name, one, other })),
        cost(kind),
        h(
          'div',
          { class: 'sheet-actions horse-answers' },
          h('button', { type: 'button', class: 'button button--world', text: t('Jeszcze się zastanowię'), onClick: back }),
          h('button', { type: 'button', class: 'button button--system', text: t('Wybieram na zawsze'), onClick: (event) => withButton(event.currentTarget, () => choose(kind)) }),
        ),
      ],
      true,
    );
  }

  async function choose(kind) {
    const answer = await call('POST', '/api/settlement/stable', { stage: kind.stage });
    playSound('coin');
    apply(answer);
    scene.show(kind.id, true);
    say(
      [
        heading(t('{name} jest Twój', { name: kind.name })),
        line(t('Koniuszy podaje Ci wodze.')),
        said(choice.closing),
        line(kind.work ? t('Działa od następnej eksploracji i od następnej pracy w Profesjach.') : t('Działa od następnej eksploracji.')),
        h('button', { type: 'button', class: 'button button--system', text: t('W drogę'), onClick: closeSheet }),
      ],
      true,
    );
  }

  const dialog = openSheet(h('div', { class: 'horse-choice' }, scene.element, words));
  // On a computer the window is as wide as the whole stable in whole pixels.
  const ratio = screenPixels();
  const times = Math.max(1, Math.floor((Math.min(900, window.innerWidth - 64) * ratio) / STABLE.width));
  dialog.style.setProperty('--horse-window', `${(STABLE.width * times) / ratio}px`);
  say([heading(t('Wybierz swojego konia')), said(choice.opening, true), line(t('Obejrzyj je spokojnie. To jeszcze nie jest wybór.'), 'muted')]);
  follow(scene.element, scene.draw);
}
