// @ts-check
// Where everything stands on the Teren Bractw (brotherhood-place.js): the
// four huts with what is built of them, the oak, the terrace a dug cellar
// opens, all in the drawings' own pixels. Three arrangements:
// - `wide`: all four side by side with the oak in the middle, for a computer
//   and for whichever phone has 700 pixels across;
// - `row`: the four wall to wall in one row and the oak behind them, with the
//   yard round it above the roofs. A phone shows the whole glade so, however
//   much of it is built (the author, 25.12.2026: „zbyt rozciągnięte, trzeba
//   przewijać na telefonie i mało widać, także wypadałoby oddalić widok”);
// - `narrow`: two and two with the oak between them, growing downwards, for a
//   narrow window on a plain monitor, where a drawing's pixel cannot be less
//   than one of the screen's.
// Pure: the same huts, the same plan.

/** @typedef {{ id: string, level: number, people: string[], ready: Record<string, any> | null, name: string, gives: string }} RoomView */
/** @typedef {{ id: string, name: string, floors: RoomView[], cellar: RoomView | null }} HutView A hut as the server shows it. */
/** @typedef {{ id: string, hut: string, floor: number, x: number, y: number, side: number, view: RoomView }} PlacedRoom `side`: how much of the drawing is cut off at each side. */
/** @typedef {{ id: string, x: number, base: number, roof: { y: number, stage: number }, rooms: PlacedRoom[] }} PlacedHut */
/** @typedef {{ y: number, h: number, stairs: boolean }} Terrace */
/** @typedef {{ x: number, y: number }} Spot Its left side (the path's middle) and the ground under it. */
/** `waits`: where those under the oak stand, on its left and on its right, and `stand` the ground there; `table`: the ground under a feast's. */
/** @typedef {{ kind: 'narrow' | 'row' | 'wide' | 'square', width: number, height: number, wide: boolean, huts: PlacedHut[], rooms: PlacedRoom[], oak: { x: number, y: number }, wagon: Spot, mare: Spot, well: Spot, signpost: Spot, path: Spot, waits: number[], stand: number, table: number, terraces: Terrace[], middle: number, woods?: number[][] }} HutsPlan `woods`: from where to where the wood stands behind the huts of a square. */

export const ROOM = { width: 136, height: 80 };
// A room with the floor under it, a roof over the top room, and a cellar
// with the turf above it and the earth below.
const FLOOR = 84;
const ROOF = 68;
const CELLAR = 108;
const OAK_HEIGHT = 152;
export const NARROW = 320;
export const WIDE = 762;
// From how many pixels across the four stand in a row, and from how many
// there is room for the oak between them; and the widest the wide board gets.
export const ROW_LEAST = 536;
export const WIDE_LEAST = 700;
export const WIDE_MOST = 860;
const ORDER = ['hunters', 'merchants', 'herbalists', 'smiths'];
// The huts from the left, where they stand side by side.
export const ACROSS = ['hunters', 'herbalists', 'smiths', 'merchants'];
// The yard over the roofs of a row: as low as the wagon and the oak's crown
// can be, and as high as the whole oak.
const YARD = { least: 78, most: 128 };
// How much longer the wide board's path can be.
const PATH_MOST = 44;
// A roof grows with the hut: from its third room, and with all four.
const roofStage = (/** @type {number} */ rooms) => (rooms >= 4 ? 3 : rooms >= 3 ? 2 : 1);
// The Strażnica is narrower than the others: so much of its rooms' drawings
// is cut off on each side.
const HUNTERS_SIDE = 8;

/**
 * @param {HutView[]} huts
 * @param {{ kind?: 'narrow' | 'row' | 'wide' | 'square', across?: number, tall?: number, foot?: number }} [options] `across`: the width of a row, or of a wide board; `tall`: how many rows there is room for, which a row's yard and a wide board's path fill; `foot`: rows of ground more under the last huts of the narrow board.
 * @returns {HutsPlan}
 */
export function hutsPlan(huts, { kind = 'narrow', across = WIDE, tall = 0, foot = 0 } = {}) {
  const byId = Object.fromEntries(huts.map((hut) => [hut.id, hut]));
  const up = (/** @type {string} */ id) => byId[id].floors.length;
  const place = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ base) => {
    const { floors, cellar } = byId[id];
    const side = id === 'hunters' ? HUNTERS_SIDE : 0;
    /** @type {PlacedRoom[]} */
    const rooms = floors.map((view, floor) => ({ id: view.id, hut: id, floor, x, y: base - (floor + 1) * FLOOR, side, view }));
    // At the board's edge the cellar is as narrow as its hut.
    if (cellar) rooms.push({ id: cellar.id, hut: id, floor: -1, x, y: base + 18, side: kind === 'row' || kind === 'square' ? side : 0, view: cellar });
    return { id, x, base, roof: { y: base - floors.length * FLOOR - ROOF, stage: roofStage(rooms.length) }, rooms };
  };
  if (kind === 'row') return inRow({ byId, up, place, across, tall });
  if (kind === 'square') return inSquare({ byId, up, place, across });
  if (kind === 'wide') return sideBySide({ up, place, across, tall });
  /** @type {PlacedHut[]} */
  const placed = [];
  /** @type {Terrace[]} */
  const terraces = [];
  let oak = { x: 80, y: 0 };
  let y = 14;
  [ORDER.slice(0, 2), ORDER.slice(2)].forEach((row, index) => {
    const base = y + ROOF + Math.max(...row.map(up)) * FLOOR;
    row.forEach((id, side) => placed.push(place(id, side === 0 ? 8 : 176, base)));
    const dug = row.some((id) => byId[id].cellar);
    if (dug) terraces.push({ y: base + 4, h: CELLAR - 4, stairs: true });
    y = base + (dug ? CELLAR : 8);
    if (index === 0) {
      oak = { x: 80, y: y + 2 };
      y += OAK_HEIGHT - 8;
    }
  });
  return { kind, width: NARROW, height: y + (terraces.some((one) => one.y > oak.y) ? 6 : 24) + foot, wide: false, huts: placed, rooms: placed.flatMap((hut) => hut.rooms), oak, wagon: { x: 240, y: oak.y + 104 }, mare: { x: 236, y: oak.y + 142 }, well: { x: 24, y: oak.y + 122 }, signpost: { x: 30, y: oak.y + 68 }, path: { x: NARROW / 2, y: oak.y + 178 }, waits: [98, 222], stand: oak.y + 146, table: oak.y + 150, terraces, middle: NARROW / 2 };
}

/** @typedef {{ up: (id: string) => number, place: (id: string, x: number, base: number) => PlacedHut, across: number, tall: number }} Placing */

/**
 * The wide board: the huts in two pairs with the oak between them, as far
 * apart as the board is wide. With rows to spare the path over the oak is a
 * little longer, so the names of what stands there have room.
 * @param {Placing} placing
 * @returns {HutsPlan}
 */
function sideBySide({ up, place, across, tall }) {
  const width = Math.max(WIDE_LEAST, Math.min(WIDE_MOST, across));
  const more = width - WIDE;
  const huts = 26 + ROOF + Math.max(2, ...ACROSS.map(up)) * FLOOR;
  const longer = Math.max(0, Math.min(PATH_MOST, tall - huts - CELLAR - 6));
  const base = huts + longer;
  const margin = Math.round(14 + more * 0.22);
  const gap = Math.round(14 + more * 0.12);
  const left = [margin, margin + ROOM.width + gap];
  const at = [...left, width - left[1] - ROOM.width, width - left[0] - ROOM.width];
  const placed = ACROSS.map((id, index) => place(id, at[index], base));
  const height = base + CELLAR + 6;
  const middle = Math.round(width / 2);
  const oak = { x: middle - 80, y: base - OAK_HEIGHT + 8 };
  return { kind: 'wide', width, height, wide: true, huts: placed, rooms: placed.flatMap((hut) => hut.rooms), oak, wagon: { x: middle + 5, y: base - OAK_HEIGHT - 16 }, mare: { x: middle - 63, y: base - OAK_HEIGHT - 8 }, well: { x: middle - 80, y: base - 6 }, signpost: { x: middle - 41, y: base - OAK_HEIGHT - 62 - longer }, path: { x: middle, y: base }, waits: [middle - 29, middle + 59], stand: oak.y + 146, table: oak.y + 132, terraces: [{ y: base + 4, h: height - base - 4, stairs: false }], middle };
}

/**
 * The four in one row, wall to wall where the board has no pixel to spare,
 * and over them the yard with the oak behind the roofs of the middle two.
 * @param {Placing & { byId: Record<string, HutView> }} placing
 * @returns {HutsPlan}
 */
function inRow({ byId, up, place, across, tall }) {
  const width = Math.max(ROW_LEAST, Math.min(WIDE_LEAST - 1, across));
  const dug = ACROSS.some((id) => byId[id].cellar);
  const house = ROOF + Math.max(...ACROSS.map(up)) * FLOOR + (dug ? CELLAR - 2 : 14);
  const yard = Math.max(YARD.least, Math.min(YARD.most, tall - house));
  const base = yard + ROOF + Math.max(...ACROSS.map(up)) * FLOOR;
  // Each hut with its walls, two pixels on each side.
  const walls = ACROSS.map((id) => ROOM.width + 4 - (id === 'hunters' ? HUNTERS_SIDE * 2 : 0));
  const spare = width - walls.reduce((sum, wall) => sum + wall, 0);
  // Without a pixel to spare they share their walls; the more there is, the
  // farther from one another the two pairs stand.
  const shares = spare > 0 ? [0.1, 0.12, 0.56, 0.12] : [0, 0.25, 0.5, 0.25];
  let x = 0;
  const placed = ACROSS.map((id, index) => {
    x += Math.round(spare * shares[index]);
    const hut = place(id, x + 2 - (id === 'hunters' ? HUNTERS_SIDE : 0), base);
    x += walls[index];
    return hut;
  });
  const height = yard + house;
  const middle = Math.round((placed[1].x + ROOM.width + placed[2].x) / 2);
  const far = (/** @type {number} */ off) => middle + Math.round(off * (1 + (width - ROW_LEAST) / 900));
  // The oak's foot is hidden behind the roofs in a low yard.
  const oak = { x: middle - 80, y: Math.max(-4, yard - 126) };
  return { kind: 'row', width, height, wide: true, huts: placed, rooms: placed.flatMap((hut) => hut.rooms), oak, wagon: { x: far(148), y: yard - 3 }, mare: { x: far(82), y: yard - 2 }, well: { x: far(-192), y: yard - 3 }, signpost: { x: far(-130), y: yard - 4 }, path: { x: middle, y: yard - 1 }, waits: [middle - 57, middle + 55], stand: yard - 1, table: yard - 3, terraces: [{ y: base + 4, h: height - base - 4, stairs: false }], middle };
}

/**
 * Two and two, the oak in the street between the upper ones, as wide as its
 * crown, and under it the yard with all that stands there: the well and the
 * signpost on the hunters' side, the wagon and the mare on the merchants'.
 * The wood comes down behind the upper huts as far as the crown.
 * @param {{ byId: Record<string, HutView>, up: (id: string) => number, place: (id: string, x: number, base: number) => PlacedHut, across: number }} placing
 * @returns {HutsPlan}
 */
function inSquare({ byId, up, place, across }) {
  const width = across;
  const middle = Math.round(width / 2);
  /** @type {PlacedHut[]} */
  const placed = [];
  /** @type {Terrace[]} */
  const terraces = [];
  const [first, second] = [ORDER.slice(0, 2), ORDER.slice(2)];
  const put = (/** @type {string[]} */ row, /** @type {number} */ base) => {
    row.forEach((id, side) => placed.push(place(id, side > 0 ? width - 4 - ROOM.width : id === 'hunters' ? 4 - HUNTERS_SIDE : 4, base)));
    const dug = row.some((id) => byId[id].cellar);
    if (dug) terraces.push({ y: base + 4, h: CELLAR - 4, stairs: placed.length === 2 });
    return dug;
  };
  const upper = 14 + ROOF + Math.max(...first.map(up)) * FLOOR;
  const yard = upper + (put(first, upper) ? CELLAR + 70 : 74);
  const lower = yard + ROOF + Math.max(...second.map(up)) * FLOOR;
  const height = lower + (put(second, lower) ? CELLAR - 2 : 14);
  const oak = { x: middle - 80, y: upper - OAK_HEIGHT + 12 };
  return { kind: 'square', width, height, wide: true, huts: placed, rooms: placed.flatMap((hut) => hut.rooms), oak, woods: [[0, Math.max(40, oak.y - 14)], [yard + 14, Math.max(yard + 60, lower - 70)]], wagon: { x: width - 78, y: yard - 4 }, mare: { x: width - 142, y: yard - 2 }, well: { x: 18, y: yard - 6 }, signpost: { x: 74, y: yard - 8 }, path: { x: middle, y: yard - 4 }, waits: [middle - 48, middle + 48], stand: yard - 8, table: yard - 6, terraces, middle };
}
