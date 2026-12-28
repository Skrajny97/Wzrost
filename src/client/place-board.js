// A board of places: its ground, the places on it and what stands between them,
// painted together in whole pixels of the screen, as the camp's board is
// (pixel-scene.js). Whose board it is says the plan given to it, which names the
// folder of its pictures too: the Osada's (osada-board-plan.js), written by
// tools/place-board-art.py. What one reads and taps lies over it, laid by the page of
// the board with `placeOver`.

import { lightOn } from './board-light.js';
import { h } from './dom.js';
import { desktopLayout } from './layout-mode.js';
import { fitBoard, once, paintPieces, pictureFrom, pixelScene } from './pixel-scene.js';

// A picture turned round.
const turnedFrom = (src) =>
  once(`turned ${src}`, async () => {
    const picture = await pictureFrom(src);
    const canvas = Object.assign(document.createElement('canvas'), { width: picture.naturalWidth, height: picture.naturalHeight });
    const paint = canvas.getContext('2d');
    paint.scale(-1, 1);
    paint.drawImage(picture, -canvas.width, 0);
    return canvas;
  });

const burning = ({ hour }) => hour !== 'day';

/**
 * What to draw, from the back to the front by its foot: the ground, then what stands
 * on it, each { src, box, turned }. A place that has not opened yet has a grey
 * picture of its own, and a burning torch no snow on it.
 */
export function thingsOn(plan, board) {
  const { winter, places } = board;
  const src = (name, snowed = winter) => `${plan.art}${name}${snowed ? '-snow' : ''}.png`;
  const things = [
    ...places.map(({ id, shut }) => ({ src: src(shut ? `${id}-grey` : id), box: plan.places[id].box })),
    ...plan.props.map(({ art, box, turned }) => ({ src: src(art), box, turned })),
    ...(plan.torches ?? []).map(({ lit, unlit }) => (burning(board) ? { src: src('torch', false), box: lit } : { src: src('torch-off'), box: unlit })),
  ];
  const foot = ({ box: [, y, , rows] }) => y + rows;
  return [{ src: src('ground'), box: [0, 0, plan.width, plan.height] }, ...things.sort((a, b) => foot(a) - foot(b))];
}

// Where the windows, the lamps and the fires of what stands on it are; a place that has
// not opened yet has none.
function shinesOn(plan, { winter, places }) {
  const things = [...places.filter(({ shut }) => !shut).map(({ id }) => ({ art: id, box: plan.places[id].box })), ...plan.props];
  return things.flatMap(({ art, box: [x, y, columns], turned }) =>
    (plan.shines[winter ? `${art}-snow` : art] ?? []).map(([column, row, ...more]) => [x + (turned ? columns - 1 - column : column), y + row, ...more]),
  );
}

// The flame of each burning torch and its glow, each at its own beat (the author:
// „pochodnie [...] które będą działać jak małe ogniska”); by day they are put out.
const flamesOf = (plan, board, { box }) =>
  burning(board) &&
  plan.torches?.map(({ lit }, at) =>
    h(
      'span',
      { class: 'board-torch', 'aria-hidden': 'true', vars: box(lit) },
      h('span', { class: 'board-torch-glow', style: { animationDelay: `${-at * 0.61}s` } }),
      h('span', { class: 'board-torch-flame', style: { animationDelay: `${-at * 0.29}s` } }),
    ),
  );

// The tabs on a phone's edges (.edge-tabs) hang over the board: names keep clear of
// them, the calendar's on the left and the friends' on the right.
const TABS = { left: 27, right: 32 };
function clearOfTabs(element) {
  const { left, right } = element.getBoundingClientRect();
  const phone = !desktopLayout();
  const clear = { left: phone ? TABS.left - left : 1, right: phone ? TABS.right - (document.documentElement.clientWidth - right) : 1 };
  for (const [side, room] of Object.entries(clear)) element.style.setProperty(`--clear-${side}`, `${Math.max(1, room)}px`);
}

/**
 * The board: its element and `draw(board)`, a board being { winter, hour, places }:
 * whether it lies under the snow, the light of the hour (dayPart, scenes.js) and the
 * places shown, each { id, shut }, `shut` while it has not opened yet. `over(places)`:
 * what the page lays on it, told where the pixels of the drawing fall; `again()`: the
 * room for it has changed (pixel-scene.js).
 */
export function placeBoard({ plan, label, over, again }) {
  const { element, draw } = pixelScene({ kind: 'place-board', label, again });
  return {
    element,
    draw(board) {
      element.className = `pixel-scene place-board place-board--${board.hour}`;
      return draw({
        width: plan.width,
        rows: plan.height,
        fit: (own, room, phone, ratio) => fitBoard(plan, own, phone, ratio),
        over(places) {
          clearOfTabs(element);
          return [flamesOf(plan, board, places), over(places)];
        },
        paint(canvas, place) {
          const things = thingsOn(plan, board);
          const light = { width: plan.width, rows: plan.height, hour: board.hour, sun: board.winter ? 0.5 : 0.3, warm: shinesOn(plan, board) };
          const pieces = things.map(({ src, box: [x, y], turned }) => (turned ? turnedFrom : pictureFrom)(src).then((image) => [image, x, y]));
          return paintPieces(canvas, pieces, place, { light: lightOn(light), says: [things, light] });
        },
      });
    },
  };
}

/**
 * What lies over one place of the board: its name under the drawing, with a line of
 * its own under that (`below`: the padlock and the level of one that has not opened
 * yet) and the gold dot while something `waits` there. `link`: what the page gives it,
 * its address and what a tap does; one without an address is no link.
 */
export function placeOver({ box, px }, { box: stands, dot: [x, y] }, { name, below = null, shut = false, waits = false, ...link }) {
  return h(
    link.href ? 'a' : 'div',
    { ...link, class: `board-place${shut ? ' board-place--shut' : ''}`, vars: box(stands) },
    h('span', { class: 'board-place-name' }, name, below),
    h('span', { class: 'board-place-dot', hidden: !waits, 'aria-hidden': 'true', style: { left: `${x * px}px`, top: `${y * px}px` } }),
  );
}
