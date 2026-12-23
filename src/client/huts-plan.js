// @ts-check
// Where everything stands on the Teren Bractw (brotherhood-place.js): the
// four huts with what is built of them, the oak, the terrace a dug cellar
// opens, all in the drawings' own pixels. On a phone the huts stand two and
// two with the oak between them, and the picture grows with them; on a wide
// board all four stand side by side with the oak in the middle. Pure: the
// same huts, the same plan.

/** @typedef {{ id: string, level: number, people: string[], ready: Record<string, any> | null, name: string, gives: string }} RoomView */
/** @typedef {{ id: string, name: string, floors: RoomView[], cellar: RoomView | null }} HutView A hut as the server shows it. */
/** @typedef {{ id: string, hut: string, floor: number, x: number, y: number, view: RoomView }} PlacedRoom */
/** @typedef {{ id: string, x: number, base: number, roof: { y: number, stage: number }, rooms: PlacedRoom[] }} PlacedHut */
/** @typedef {{ y: number, h: number, stairs: boolean }} Terrace */
/** @typedef {{ x: number, y: number }} Spot Its left side (the path's middle) and the ground under it. */
/** `waits`: where those under the oak stand, on its left and on its right. */
/** @typedef {{ width: number, height: number, wide: boolean, huts: PlacedHut[], rooms: PlacedRoom[], oak: { x: number, y: number }, wagon: Spot, mare: Spot, well: Spot, signpost: Spot, path: Spot, waits: number[], terraces: Terrace[], middle: number }} HutsPlan */

export const ROOM = { width: 136, height: 80 };
// A room with the floor under it, a roof over the top room, and a cellar
// with the turf above it and the earth below.
const FLOOR = 84;
const ROOF = 68;
const CELLAR = 108;
const OAK_HEIGHT = 152;
export const NARROW = 320;
export const WIDE = 762;
const ORDER = ['hunters', 'merchants', 'herbalists', 'smiths'];
// Where each hut stands on the wide board, from the left.
const WIDE_AT = /** @type {Record<string, number>} */ ({ hunters: 14, herbalists: 164, smiths: 462, merchants: 612 });
// A roof grows with the hut: from its third room, and with all four.
const roofStage = (/** @type {number} */ rooms) => (rooms >= 4 ? 3 : rooms >= 3 ? 2 : 1);

/**
 * @param {HutView[]} huts
 * @param {{ wide?: boolean, foot?: number }} [options] `foot`: rows of ground more under the last huts of the narrow board.
 * @returns {HutsPlan}
 */
export function hutsPlan(huts, { wide = false, foot = 0 } = {}) {
  const byId = Object.fromEntries(huts.map((hut) => [hut.id, hut]));
  const up = (/** @type {string} */ id) => byId[id].floors.length;
  const place = (/** @type {string} */ id, /** @type {number} */ x, /** @type {number} */ base) => {
    const { floors, cellar } = byId[id];
    /** @type {PlacedRoom[]} */
    const rooms = floors.map((view, floor) => ({ id: view.id, hut: id, floor, x, y: base - (floor + 1) * FLOOR, view }));
    if (cellar) rooms.push({ id: cellar.id, hut: id, floor: -1, x, y: base + 18, view: cellar });
    return { id, x, base, roof: { y: base - floors.length * FLOOR - ROOF, stage: roofStage(rooms.length) }, rooms };
  };
  if (wide) {
    const base = 26 + ROOF + Math.max(2, ...ORDER.map(up)) * FLOOR;
    const placed = ORDER.map((id) => place(id, WIDE_AT[id], base));
    const height = base + CELLAR + 6;
    return { width: WIDE, height, wide, huts: placed, rooms: placed.flatMap((hut) => hut.rooms), oak: { x: 301, y: base - OAK_HEIGHT + 8 }, wagon: { x: 386, y: base - OAK_HEIGHT - 16 }, mare: { x: 318, y: base - OAK_HEIGHT - 8 }, well: { x: 301, y: base - 6 }, signpost: { x: 340, y: base - OAK_HEIGHT - 62 }, path: { x: WIDE / 2, y: base }, waits: [352, 440], terraces: [{ y: base + 4, h: height - base - 4, stairs: false }], middle: WIDE / 2 };
  }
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
  return { width: NARROW, height: y + (terraces.some((one) => one.y > oak.y) ? 6 : 24) + foot, wide, huts: placed, rooms: placed.flatMap((hut) => hut.rooms), oak, wagon: { x: 240, y: oak.y + 104 }, mare: { x: 236, y: oak.y + 142 }, well: { x: 24, y: oak.y + 122 }, signpost: { x: 30, y: oak.y + 68 }, path: { x: NARROW / 2, y: oak.y + 178 }, waits: [98, 222], terraces, middle: NARROW / 2 };
}
