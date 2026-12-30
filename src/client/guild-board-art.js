// The Gildia's board (1348 A; screens/guild.js) and the siege's field on it
// (guild-siege.js): where each place stands on the court and where each
// section of the siege lies on it. Fixed numbers only, no game data.
//
// The court's picture is 320 × 512 (art/guild-board/guild-court.png, 1368)
// and the board 360 wide, as the camp's: 360 × 576, the picture 1.125 times
// its size. A place's picture (128 × 96) fills a box PLOT_WIDTH × PLOT_HEIGHT
// as a camp building's does at its top look (camp-art.js), times its
// `scale`: the court's open ground between its trees, walls and cliff holds
// the places only below the camp's size, the halls bigger than the
// notice board and the shrine. Nothing stands on a tree, a wall, the ledge
// between the courtyards or the cliff (the author, of the camp: "Teraz
// widze ze stół rozbiórki stoi na drzewach"). The Brama Wypraw stands
// outside the gate, on the road the expeditions leave by.

// [Nowy Gród]
import { COURT } from './guild-court-plan.js';
// [/Nowy Gród]

export const BOARD_WIDTH = 360;
export const BOARD_HEIGHT = 576;
export const COURT_WIDTH = 320;
export const COURT_HEIGHT = 512;
export const PLOT_WIDTH = 94;
export const PLOT_HEIGHT = 75;

// Each place's middle on the board and its scale, by the place's id
// (data/guilds.json, board.places), and where its name stands: `side`,
// below, above, left or right of its picture's drawn part (ART_BOXES),
// moved along that side by `shift` board units. The upper courtyard has
// the Sala Narad, the Tablica at the foot of the oak and the Laboratorium's
// tower by the east wall; the Kącina stands by the west wall under the
// ledge; the lower courtyard has the Namiot Wojenny below the well, the
// Plac Wymiany by the east wall and the Leże Bestii by the west tower. No
// name covers a place's picture, another name, a wall or a tower, at any
// width: the names were placed for their biggest share of the board, a
// 320 px phone's, in the longer of the Polish and the English (the review
// of the mock-ups, 2.12.2026: names over the Laboratorium, the Namiot
// Wojenny and the battlements).
export const PLACE_SPOTS = {
  hall: { x: 142, y: 118, scale: 0.8, side: 'below', shift: 0 },
  notice: { x: 223, y: 148, scale: 0.6, side: 'above', shift: 0 },
  laboratory: { x: 277, y: 165, scale: 0.74, side: 'below', shift: -32 },
  shrine: { x: 89, y: 232, scale: 0.5, side: 'below', shift: 16 },
  tent: { x: 218, y: 294, scale: 0.72, side: 'below', shift: 0 },
  market: { x: 266, y: 290, scale: 0.7, side: 'above', shift: -24 },
  den: { x: 126, y: 326, scale: 0.72, side: 'above', shift: 4 },
  gate: { x: 262, y: 505, scale: 0.74, side: 'below', shift: 0 },
  // The Opiekun Grodu watches the drawbridge, on the grass between the moat and the cliff.
  keeper: { x: 160, y: 462, scale: 0.62, side: 'below', shift: 0 },
};

// The drawn part of each place's picture in its 128 × 96 frame: left, top,
// right and bottom, by the picture's id (art/guild-board, art/guild).
export const ART_BOXES = {
  'guild-hall': [13, 7, 118, 87],
  'guild-notice': [14, 5, 112, 90],
  'guild-laboratory': [25, 1, 111, 87],
  'guild-shrine': [13, 2, 115, 87],
  'guild-war-tent': [8, 5, 99, 89],
  'guild-market': [13, 8, 120, 87],
  'guild-den': [6, 9, 119, 88],
  'guild-gate': [14, 1, 115, 93],
  'guild-keeper': [2, 32, 126, 90],
};
const FRAME = [128, 96];
const spotOf = (id) => PLACE_SPOTS[id] ?? { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2, scale: 0.7, side: 'below', shift: 0 };
const percent = (value) => `${value.toFixed(3)}%`;

// A place's picture box on the board, in percent of the board: its left,
// top and width; the picture fills its width at its own shape (4 : 3), its
// top a little below the box's, as a camp building stands in its box.
export function placeBox(id) {
  const spot = spotOf(id);
  const width = PLOT_WIDTH * spot.scale;
  const top = spot.y - (PLOT_HEIGHT * spot.scale) / 2 + 2.6 * spot.scale;
  return {
    left: percent(((spot.x - width / 2) / BOARD_WIDTH) * 100),
    top: percent((top / BOARD_HEIGHT) * 100),
    width: percent((width / BOARD_WIDTH) * 100),
  };
}

// Where a place's name stands, in percent of its picture's box: the side
// (styles.css, .guild-place-label--<side>, which makes the point the
// name's top middle, bottom middle, right middle or left middle) and the
// point, a board unit off the drawn part of the picture (`art`), moved by
// the shift along that side.
export function placeLabel(id, art) {
  const spot = spotOf(id);
  const [left, top, right, bottom] = ART_BOXES[art] ?? [0, 0, ...FRAME];
  const width = PLOT_WIDTH * spot.scale;
  // Board units in percent of the box's width and of its height (4 : 3).
  const across = (units) => (units / width) * 100;
  const down = (units) => (units / (width * 0.75)) * 100;
  const middle = ((left + right) / 2 / FRAME[0]) * 100;
  const level = ((top + bottom) / 2 / FRAME[1]) * 100;
  const side = spot.side ?? 'below';
  const shift = spot.shift ?? 0;
  if (side === 'above') return { side, left: percent(middle + across(shift)), top: percent((top / FRAME[1]) * 100 - down(1)) };
  if (side === 'left') return { side, left: percent((left / FRAME[0]) * 100 - across(1)), top: percent(level + down(shift)) };
  if (side === 'right') return { side, left: percent((right / FRAME[0]) * 100 + across(1)), top: percent(level + down(shift)) };
  return { side: 'below', left: percent(middle + across(shift)), top: percent((bottom / FRAME[1]) * 100 + down(1)) };
}

// The gold dot of a place where something waits: inside the top right
// corner of the picture's drawn part, clear of a name above or beside it.
export function placeDot(art) {
  const [, top, right] = ART_BOXES[art] ?? [0, 0, ...FRAME];
  return { left: percent((right / FRAME[0]) * 100 - 10), top: percent((top / FRAME[1]) * 100 + 8) };
}

// The siege's field: the court's picture, cut to the stronghold with a
// little of the hill under its gate (FIELD_TOP to FIELD_BOTTOM of the
// picture's 512 rows), in the court's own pixels.
export const FIELD_TOP = 6;
export const FIELD_BOTTOM = 430;

// Each section of the siege (data/guilds.json, siege.sections) on the
// court: `walls`, the wall's run as a line, or `area`, a ring's ground as a
// shape, or `box`, the gatehouse, and `label`, where its tag stands, with
// `align` left or right for the two side walls, whose tags lean inwards
// from the field's edges. The North Tower is the north wall with its two
// towers. The Sala Narad is the hall's picture on its place of the board.
export const SIEGE_SECTIONS = {
  gate: { box: [132, 314, 88, 88], label: [176, 405] },
  'west-wall': { walls: [[116, 58], [57, 99], [54, 262], [60, 302], [136, 340]], label: [6, 196], align: 'left' },
  'east-wall': { walls: [[218, 50], [271, 92], [277, 262], [270, 302], [216, 340]], label: [314, 196], align: 'right' },
  'north-tower': { walls: [[112, 46], [126, 44], [205, 42], [219, 44]], label: [166, 25] },
  'upper-yard': { area: [[66, 104], [118, 66], [218, 70], [264, 108], [266, 150], [240, 186], [180, 160], [160, 152], [66, 146]], label: [226, 110] },
  'lower-yard': { area: [[64, 154], [160, 158], [180, 168], [240, 196], [266, 202], [266, 262], [258, 300], [218, 328], [138, 330], [72, 298], [62, 262]], label: [176, 286] },
  hall: { hall: true, label: [128, 142] },
};

// The Sala Narad's picture on the field, in the court's pixels: its box on
// the board (PLACE_SPOTS.hall) taken back to the picture's size.
function hallOnField() {
  const spot = PLACE_SPOTS.hall;
  const ratio = COURT_WIDTH / BOARD_WIDTH;
  const width = PLOT_WIDTH * spot.scale * ratio;
  const height = (width * 96) / 128;
  const top = (spot.y - (PLOT_HEIGHT * spot.scale) / 2 + 2.6 * spot.scale) * ratio;
  return { x: spot.x * ratio - width / 2, y: top, width, height };
}

// The court as the field shows it (guild-siege.js): the size of its picture and the
// rows in sight, how many of its pixels a unit of the marks takes, whose lines
// styles.css draws in the units of this picture, the Sala Narad's box and the sections.
export const COURT_FIELD = { width: COURT_WIDTH, height: COURT_HEIGHT, top: FIELD_TOP, bottom: FIELD_BOTTOM, unit: 1, hall: hallOnField(), sections: SIEGE_SECTIONS };
// [Nowy Gród]
// And that of the new board, on its own castle.
const [x, y, width, height] = COURT.places.hall.box;
export const DRAWN_FIELD = { width: COURT.width, height: COURT.height, ...COURT.siege, unit: COURT.width / COURT_WIDTH, hall: { x, y, width, height } };
// [/Nowy Gród]
