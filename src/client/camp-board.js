// The new board of the Obóz and the Warownia (CAMP_BOARD; DECISIONS.md, „Nowa
// plansza Obozu i Warowni”): the ground with its buildings, the camp's decorations
// and winter's snow, painted together from camp-board-plan.js and
// art/camp-board/ in whole pixels of the screen (pixel-scene.js). What one reads
// and taps lies over it (screens/camp.js); the lights are here. A camp is
// { level, fortress, winter, style, buildings, decorations }: its level, whether it
// is a Warownia, whether it lies in the winter look, the look of the whole of it
// worn (#292), what stands on it, each { id, level, look, outside, underway }, and
// the pictures of the decorations kept on.

import { CAMP } from './camp-board-plan.js';
import { lightOn } from './board-light.js';
import { buildingTier } from './camp-art.js';
import { screenPixels } from './crest.js';
import { h } from './dom.js';
import { fitBoard, paintPieces, pictureFrom, pixelScene, sized } from './pixel-scene.js';

const fileOf = (name) => `/art/camp-board/${name}.png`;

// The look of the whole camp the board is drawn in: the one worn, where the board
// has it, else the camp's own. Winter lays its snow over the camp's own alone;
// another keeps its colours and has only the season's lights.
const skinOf = ({ style }) => (style && Object.hasOwn(CAMP.skins, style) ? style : 'own');
const nameIn = (camp, name) => (skinOf(camp) === 'own' ? `${name}${camp.winter ? '-snow' : ''}` : `${skinOf(camp)}-${name}`);
const planOf = (camp) => CAMP.skins[skinOf(camp)];

// Which of its looks a building has: none for its empty place. The house has one
// for each of its levels; the Kwatery and some of the Warownia's say theirs.
function lookOf(camp, { id, level = 1, look = null }) {
  const looks = planOf(camp).looks[id];
  const wanted = level < 1 ? 0 : id === 'house' ? level : (look ?? buildingTier(level));
  return Math.min(wanted, looks.length - 1);
}
// The look of the house from outside shows in every look of the camp: each draws it
// in a way of its own.
const fileName = ({ id, outside }, look) => (look === 0 ? 'plot' : `${id}-${look}${CAMP.outside.includes(outside) ? `-${outside}` : ''}`);

// Whether the board has a place for a building.
export const onBoard = (id) => Object.hasOwn(CAMP.skins.own.looks, id);
// A building's drawing where it stands: [first column, first row, columns, rows, its
// scaffold]. What one comes to the camp to tap stands at the top of the board, in reach
// without scrolling, and lower what works by itself (a player and the author,
// 29.12.2026; DECISIONS.md, „Obóz: na górze to, w co się klika”). In the Warownia its own
// buildings take most of the places at the top, so many of the camp's stand elsewhere.
function placeOf(camp, building) {
  const [x, y, ...size] = planOf(camp).looks[building.id][lookOf(camp, building)];
  const [across, down] = (camp.fortress && CAMP.stronghold[building.id]) || [0, 0];
  return [x + across, y + down, ...size];
}
// Its box [first column, first row, columns, rows].
export const boxOf = (camp, building) => placeOf(camp, building).slice(0, 4);
const footOf = ([, y, , rows]) => y + rows;
const middleOf = ([x, , columns]) => x + Math.floor(columns / 2);

// How many rows over a building's drawing what shows on it for a while begins (the
// time left of its build, the bubble of its store): so that it covers no more of
// the drawing than it has to, but never the name of the building above it nor the
// button in the board's corner.
const RAISED = 26;
const NAME = { rows: 32, columns: 150 };
const CORNER = { rows: 54, columns: 210 };
export function raisedOver(camp, building) {
  const box = boxOf(camp, building);
  const names = camp.buildings.map((other) => boxOf(camp, other)).filter((other) => footOf(other) < footOf(box) && Math.abs(middleOf(other) - middleOf(box)) < NAME.columns);
  return box[1] - Math.max(box[1] - RAISED, box[0] < CORNER.columns ? CORNER.rows : 0, ...names.map((other) => footOf(other) + NAME.rows));
}

// A building's drawing and the scaffold before one being built, each [file's name,
// first column, first row, columns, rows].
function piecesOf(camp, building) {
  const look = lookOf(camp, building);
  const [x, y, columns, rows, before] = placeOf(camp, building);
  const own = [nameIn(camp, fileName(building, look)), x, y, columns, rows];
  if (!building.underway) return [own];
  const [wide, high] = planOf(camp).scaffolds[before - 1];
  return [own, [nameIn(camp, `scaffold-${before}`), x + Math.floor(columns / 2) - Math.floor(wide / 2), y + rows - high, wide, high]];
}

// What to draw on the ground, the same way, from the back to the front by its
// foot. The string by the campfire hangs behind the fire, with winter's lights, or
// else only for the podłaźniczka.
export function thingsOf(camp) {
  const plan = planOf(camp);
  const things = [];
  const put = (piece, depth) => things.push({ piece, depth });
  for (const building of camp.buildings) piecesOf(camp, building).forEach((piece, at) => put(piece, footOf(boxOf(camp, building)) + 0.2 * at));
  const fire = camp.buildings.find(({ id }) => id === 'campfire');
  const behind = footOf(fire ? boxOf(camp, fire) : plan.looks.campfire.at(-1));
  // Neither lies under the snow.
  const strung = camp.winter ? 'lights' : camp.decorations.includes('podlaznniczka') && 'string';
  if (strung) put([nameIn({ style: camp.style }, strung), ...plan[strung]], behind - 0.1);
  for (const art of camp.decorations) {
    for (const [name, ...box] of plan.decorations[art] ?? []) put([nameIn(camp, name), ...box], art === 'podlaznniczka' ? behind + 0.1 : footOf(box));
  }
  return things.sort((a, b) => a.depth - b.depth).map(({ piece }) => piece);
}
const groundOf = (camp) => nameIn(camp, camp.fortress ? CAMP.grounds.at(-1) : CAMP.grounds[Math.min(buildingTier(camp.level), CAMP.grounds.length - 1) - 1]);
export const rowsOf = (camp) => (camp.fortress ? CAMP.heights.fortress : CAMP.heights.camp);

const paint = (canvas, pieces, place, board = null) =>
  paintPieces(canvas, pieces.map(([name, x, y]) => pictureFrom(fileOf(name)).then((image) => [image, x, y])), place, { light: board && lightOn(board), says: board && [pieces, board] });

// Where its windows, lamps and fires stand on the board, whatever look its house has
// from outside.
function shinesOn(camp, cold = '') {
  const { shines } = planOf(camp);
  return camp.buildings.flatMap((building) => {
    const [x, y] = boxOf(camp, building);
    const name = nameIn(camp, fileName({ id: building.id }, lookOf(camp, building)));
    return (shines[`${name}${cold}`] ?? []).map(([column, row, ...more]) => [x + column, y + row, ...more]);
  });
}
const lightOf = (camp) => ({ width: CAMP.width, rows: rowsOf(camp), hour: camp.hour, sun: camp.winter || skinOf(camp) !== 'own' ? 0.5 : 0.3, warm: shinesOn(camp), cold: shinesOn(camp, ' cold') });

// Two names of a row may run into each other where the letters are larger than the board's
// own, as a phone's owner may set them: then those of two words stand in two lines
// (styles.css). A pixel or two of their frames is no matter.
const NAMES_MEET = 3;
function partNames(element) {
  element.classList.remove('camp-scene--tight');
  const names = [...element.querySelectorAll('.camp-plot-label')].map((name) => name.getBoundingClientRect());
  const meet = (one, other) => Math.min(one.right, other.right) - Math.max(one.left, other.left) >= NAMES_MEET && one.top < other.bottom && other.top < one.bottom;
  if (names.some((one, at) => names.slice(at + 1).some((other) => meet(one, other)))) element.classList.add('camp-scene--tight');
}

/**
 * The board: its element and `draw(camp)`, with the light of the camp's `hour`
 * (dayPart, scenes.js). `over(camp, places)`: what the page lays on it, over its
 * lights; `again()`: the room for it has changed (pixel-scene.js).
 */
export function campScene({ label, over, again }) {
  const { element, draw } = pixelScene({ kind: 'camp-scene', label, again });
  document.fonts?.ready.then(() => partNames(element));
  return {
    element,
    draw(camp) {
      const skin = skinOf(camp);
      element.className = `pixel-scene camp-scene camp-board--${camp.hour}${skin === 'own' ? '' : ` camp-board--style-${skin}`}`;
      const painted = draw({
        width: CAMP.width,
        rows: rowsOf(camp),
        fit: (own, room, phone, ratio) => fitBoard(CAMP, own, phone, ratio),
        over: (places) => [lightsOf(camp, places), fireOf(camp, places), over(camp, places)],
        paint: (canvas, place) => paint(canvas, [[groundOf(camp), 0, 0], ...thingsOf(camp)], place, lightOf(camp)),
      });
      partNames(element);
      return painted;
    },
  };
}

// ---- Some of it alone ----

// A canvas of its own with some of the drawings: the piece of the board in `box`,
// `times` of the screen's pixels to one of theirs, or `px` of the page's.
function alone(pieces, [left, top, columns, rows], { times, px = times / screenPixels() }) {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  sized(canvas, columns * times, rows * times);
  Object.assign(canvas.style, { width: `${columns * px}px`, height: `${rows * px}px` });
  paint(canvas, pieces, { left, top, times }).catch(() => {});
  return canvas;
}
// The box that holds them all.
function around(pieces) {
  const [left, top] = [1, 2].map((at) => Math.min(...pieces.map((piece) => piece[at])));
  return [left, top, Math.max(...pieces.map(([, x, , columns]) => x + columns)) - left, Math.max(...pieces.map(([, , y, , rows]) => y + rows)) - top];
}

/** What moves on the board, as large as it stands there (`size`, pixel-scene.js): the Zbieracz Systemu. */
export function thingOn(camp, building, size) {
  const pieces = piecesOf(camp, building);
  return alone(pieces, around(pieces), size);
}

/** A building with its scaffold on its own screen: about two of the page's pixels to one of its own, fewer where a phone is too narrow for that. */
export function buildingAlone(camp, building) {
  const pieces = piecesOf(camp, building);
  const box = around(pieces);
  const across = (Math.min(480, document.documentElement.clientWidth) - 80) * screenPixels();
  return alone(pieces, box, { times: Math.max(1, Math.min(Math.round(2 * screenPixels()), Math.floor(across / box[2]))) });
}

/** The house where it stands in the camp, on its ground, in the look of the camp worn: for the window that picks its look, as large as there is room for `across` and `down` the page. */
const YARD = [188, 216, 164, 142];
export function houseInCamp(camp, house, { across, down }) {
  const [, , columns, rows] = YARD;
  const times = Math.max(1, Math.floor(Math.min(across / columns, down / rows) * screenPixels()));
  return alone([[groundOf(camp), 0, 0], ...piecesOf(camp, { ...house, id: 'house' })], YARD, { times });
}

/** The files of the drawings alone, for the lists that name them: a building's at a level, and a decoration's with its size. */
export const buildingFile = (id, level) => (onBoard(id) ? fileOf(`${id}-${lookOf({}, { id, level })}`) : null);
export function decorationFile(camp, art) {
  const [name, , , columns, rows] = planOf(camp).decorations[art]?.[0] ?? [];
  return name ? { src: fileOf(nameIn(camp, name)), columns, rows } : null;
}
export const styleFile = (look) => fileOf(`style-${look}`);

// ---- The lights ----

const LAMPS = { yellow: '#ffd56b', red: '#ff7a5c', green: '#8ee6a8', blue: '#8cc4ff' };
const SVG_NS = 'http://www.w3.org/2000/svg';
const circle = (x, y, r, fill, opacity) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${opacity ? ` opacity="${opacity}"` : ''}></circle>`;

// The lamps of winter, one twinkling after another, and what glows in a decoration
// from dusk to dawn (styles.css: .camp-light, .camp-decor-glow), in the board's
// own pixels.
function lightsOf(camp, { left, seen }) {
  const lamps = camp.winter ? CAMP.lamps.map(([x, y, colour], at) => `<g class="camp-light camp-light--${at}">${circle(x, y, 7, LAMPS[colour], 0.22)}${circle(x, y, 4, LAMPS[colour], 0.45)}</g>`) : [];
  const glows = camp.decorations.flatMap((art) => (planOf(camp).glows[art] ?? []).map(([x, y, r, colour]) => `<g class="camp-decor-glow">${circle(x, y, 1.9 * r, colour, 0.18)}${circle(x, y, r, colour, 0.35)}</g>`));
  if (lamps.length + glows.length === 0) return null;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `${left} 0 ${seen} ${rowsOf(camp)}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'camp-scene-lights');
  // Numbers and colours of the plan and of this file alone.
  svg.innerHTML = [...lamps, ...glows].join('');
  return svg;
}

// The flickering glow of the campfire and its smoke, where the fire burns in each
// of its looks (.camp-fire-glow, .camp-smoke); the reactor of the camp of the
// future only glows.
function fireOf(camp, { box }) {
  const fire = camp.buildings.find(({ id, level }) => id === 'campfire' && level > 0);
  if (!fire) return null;
  const [x, y, r] = planOf(camp).fires[lookOf(camp, fire) - 1];
  const wide = 5 * r;
  return h('span', { class: 'camp-hearth', 'aria-hidden': 'true', vars: box([x - wide / 2, y - wide / 2, wide, wide]) }, h('span', { class: 'camp-fire-glow' }), h('span', { class: 'camp-smoke' }), h('span', { class: 'camp-smoke camp-smoke--late' }));
}
