// Where the places of the Mapa za Bramą stand on its picture
// (guild-map.js), in hundredths of it: on a phone the roads lead from the
// Brama at the bottom up to the Serce, on a wide screen from the left to
// the right. The places of a row stand beside each other, one a road, and
// every other one a little further along, so no two names meet.

// How far a road's places stray to its sides, by how many roads there are.
const SWAY = [0, 15, 8, 4, 2.5];

/**
 * @param {{ roads: number, rows: number, wide?: boolean }} map
 * @returns {{ gate: { x: number, y: number }, heart: { x: number, y: number }, spot: (road: number, row: number) => { x: number, y: number } }}
 */
export function mapPlan({ roads, rows, wide = false }) {
  const sway = SWAY[Math.min(roads, SWAY.length - 1)];
  // Along the way: the Brama, the rows, the Serce, all as far apart.
  const [first, last] = wide ? [8, 90] : [91, 13];
  const along = (/** @type {number} */ step) => first + ((last - first) * step) / (rows + 1);
  // Across it: a road each in its own strip.
  const across = (/** @type {number} */ road, /** @type {number} */ row) => (100 * (road + 0.5)) / roads + (row % 2 === 0 ? -1 : 1) * sway * (roads % 2 === 0 || road % 2 === 0 ? 1 : -1);
  const spot = (/** @type {number} */ road, /** @type {number} */ row) => {
    const step = row + 1 + (roads > 2 && road % 2 === 1 ? 0.12 : 0);
    // On a wide screen the names under the lowest places need their room.
    return wide ? { x: along(step), y: 0.9 * across(road, row) } : { x: across(road, row), y: along(step) };
  };
  return wide ? { gate: { x: first, y: 48 }, heart: { x: last, y: 45 }, spot } : { gate: { x: 50, y: first }, heart: { x: 50, y: last }, spot };
}

/**
 * A road's piece as an SVG path in the picture's hundredths, bent a little
 * to one side and the next one to the other.
 * @param {{ x: number, y: number }} from
 * @param {{ x: number, y: number }} to
 * @param {number} turn 1 or -1
 */
export function roadPath(from, to, turn) {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const bend = 0.16 * turn;
  const middle = { x: (from.x + to.x) / 2 - dy * bend, y: (from.y + to.y) / 2 + dx * bend };
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}Q${middle.x.toFixed(1)} ${middle.y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}
