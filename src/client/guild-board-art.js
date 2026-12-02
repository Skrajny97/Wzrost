// The Gildia's board (1348 A; screens/guild.js) and the siege's field on it
// (guild-siege.js): where each place stands on the court and where each
// section of the siege lies on it. Fixed numbers only, no game data.
//
// The court's picture is 320 × 512 (art/guild-board/guild-court.png, 1368)
// and the board 360 wide, as the camp's: 360 × 576, the picture 1.125 times
// its size. A place's picture (128 × 96) fills a box PLOT_WIDTH × PLOT_HEIGHT
// as a camp building's does at its top look (camp-art.js), times its
// `scale`: the court's open ground between its trees, walls and cliff holds
// the eight places only below the camp's size, the halls bigger than the
// notice board and the shrine. Nothing stands on a tree, a wall, the ledge
// between the courtyards or the cliff (the author, of the camp: "Teraz
// widze ze stół rozbiórki stoi na drzewach"). The Brama Wypraw stands
// outside the gate, on the road the expeditions leave by.

export const BOARD_WIDTH = 360;
export const BOARD_HEIGHT = 576;
export const COURT_WIDTH = 320;
export const COURT_HEIGHT = 512;
export const PLOT_WIDTH = 94;
export const PLOT_HEIGHT = 75;

// Each place's middle on the board and its scale, by the place's id
// (data/guilds.json, board.places). The upper courtyard has the Sala Narad,
// the Kącina under the oak and the Laboratorium's tower by the east wall;
// the lower one the Tablica by the well, the Plac Wymiany by the east wall,
// the Leże Bestii by the west tower and the Namiot Wojenny before the gate.
// The rows keep their names (under the pictures) clear of each other.
export const PLACE_SPOTS = {
  hall: { x: 146, y: 118, scale: 0.8 },
  shrine: { x: 219, y: 150, scale: 0.58 },
  laboratory: { x: 277, y: 165, scale: 0.74 },
  notice: { x: 205, y: 268, scale: 0.6 },
  market: { x: 262, y: 294, scale: 0.7 },
  den: { x: 114, y: 314, scale: 0.72 },
  tent: { x: 200, y: 330, scale: 0.72 },
  gate: { x: 262, y: 505, scale: 0.74 },
};

// A place's picture box on the board, in percent of the board: its left,
// top and width; the picture fills its width at its own shape (4 : 3), its
// top a little below the box's, as a camp building stands in its box.
export function placeBox(id) {
  const spot = PLACE_SPOTS[id] ?? { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2, scale: 0.7 };
  const width = PLOT_WIDTH * spot.scale;
  const top = spot.y - (PLOT_HEIGHT * spot.scale) / 2 + 2.6 * spot.scale;
  return {
    left: `${(((spot.x - width / 2) / BOARD_WIDTH) * 100).toFixed(3)}%`,
    top: `${((top / BOARD_HEIGHT) * 100).toFixed(3)}%`,
    width: `${((width / BOARD_WIDTH) * 100).toFixed(3)}%`,
  };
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

// The share of the field's height at a row of the court's picture, and of
// its width at a column.
export const fieldX = (x) => `${((x / COURT_WIDTH) * 100).toFixed(3)}%`;
export const fieldY = (y) => `${(((y - FIELD_TOP) / (FIELD_BOTTOM - FIELD_TOP)) * 100).toFixed(3)}%`;

// The Sala Narad's picture on the field, in the court's pixels: its box on
// the board (PLACE_SPOTS.hall) taken back to the picture's size.
export function hallOnField() {
  const spot = PLACE_SPOTS.hall;
  const ratio = COURT_WIDTH / BOARD_WIDTH;
  const width = PLOT_WIDTH * spot.scale * ratio;
  const height = (width * 96) / 128;
  const top = (spot.y - (PLOT_HEIGHT * spot.scale) / 2 + 2.6 * spot.scale) * ratio;
  return { x: spot.x * ratio - width / 2, y: top, width, height };
}
