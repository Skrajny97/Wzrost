// @ts-check
// „Idź dalej sam” in the Labirynt (1492 A, the author's choice on the review
// page, 5.12.2026, at a player's proposal: „co się da to zautomatyzować żeby
// mniej czasu poświęcać grze”): the room the party goes into next on its own,
// the first of the safest way to the level's guardian, or why it stops
// (DECISIONS.md, "Labirynt: „Idź dalej sam”"). The board (labyrinth.js)
// enters the rooms one by one as so many taps would, each answered by the
// server as one tap's, and sums them up in one sheet.

// The weight of a room on the way by the danger of its fight against the
// party as it is now (the server's roomDanger, 899 A): any number of easy
// fights of a level weigh less than one even fight, and any number of even
// ones less than one deadly. A room without a fight weighs nothing, and a
// strong room (strongRooms) is never taken.
export const WALK_WEIGHTS = { easy: 1, even: 20, deadly: 400 };

// The rooms one tap goes through at most: a level has six rows before its
// guardian, and the walk stops before every guardian.
export const WALK_MOST = 12;

/**
 * @typedef {{ type: string, links: number[], danger?: string | null, strong?: boolean }} WalkRoom
 * @typedef {{ map: WalkRoom[][], row: number, reachable: number[], over?: string | null | false, pending?: object | null }} WalkView
 */

/**
 * @param {WalkRoom} room
 * @returns {number}
 */
const weightOf = (room) => (room.strong ? Infinity : (/** @type {Record<string, number>} */ (WALK_WEIGHTS)[room.danger ?? ''] ?? 0));

// The next step of „Idź dalej sam” from the Labirynt as the page has it:
// `{ room }`, the room of the next row to enter, or `{ stop }`, why the
// party stops there: "over" (the day's Labirynt over), "choice" (a
// blessing's choice or the merchant waits), "guardian" (the level's
// guardian next), "danger" (the safest way goes through a deadly fight or
// a strong room). The way: of the rooms the party may enter, the one whose
// cheapest way to the guardian's door weighs the least (WALK_WEIGHTS), the
// first on the board of those that weigh the same.
/**
 * @param {WalkView} view
 * @returns {{ room: number } | { stop: 'over' | 'choice' | 'guardian' | 'danger' }}
 */
export function safestStep(view) {
  if (view.over) return { stop: 'over' };
  if (view.pending) return { stop: 'choice' };
  const rows = view.map;
  const next = view.row + 1;
  if (next >= rows.length || view.reachable.length === 0) return { stop: 'over' };
  if (rows[next].some((room) => room.type === 'guardian')) return { stop: 'guardian' };
  // The weight of the cheapest way from each room of a row to the guardian's
  // door, from the row before the guardian's back to the next one.
  const last = rows.length - 2;
  let ahead = rows[last].map(weightOf);
  for (let row = last - 1; row >= next; row -= 1) {
    const after = ahead;
    ahead = rows[row].map((room) => weightOf(room) + Math.min(...room.links.map((link) => after[link] ?? Infinity)));
  }
  /** @type {{ room: number, weight: number } | null} */
  let best = null;
  for (const room of view.reachable) {
    const weight = ahead[room] ?? Infinity;
    if (!best || weight < best.weight) best = { room, weight };
  }
  if (!best || !Number.isFinite(best.weight) || rows[next][best.room]?.danger === 'deadly') return { stop: 'danger' };
  return { room: best.room };
}
