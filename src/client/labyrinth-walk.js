// @ts-check
// „Idź dalej sam” in the Labirynt (1492 A, the author's choice on the review
// page, 5.12.2026, at a player's proposal: „co się da to zautomatyzować żeby
// mniej czasu poświęcać grze”): the room the party goes into next on its own,
// the first of the safest way to the level's guardian, or why it stops
// (DECISIONS.md, "Labirynt: „Idź dalej sam”"). The board (labyrinth.js)
// enters the rooms one by one as so many taps would, each answered by the
// server as one tap's, and sums them up in one sheet.
//
// From the character's level 100 (#391, the author, 16.12.2026: „Niech "Idź
// dalej sam" w Labiryncie zacznie przechodzić cały Labirynt sam wybierając
// wszystkie opcje automatycznie, próbując wybrać najlepsze z dostępnych”,
// „Niech ta opcja będzie jednak dostępna od poziomu 100”) the walk goes
// through the whole Labirynt (wholeStep): the guardians and the deadly
// fights too, the blessings and the merchant's wares chosen on its own,
// until the day's Labirynt is over (DECISIONS.md, "Labirynt: „Idź dalej
// sam” przez cały Labirynt").

// The weight of a room on the way by the danger of its fight against the
// party as it is now (the server's roomDanger, 899 A): any number of easy
// fights of a level weigh less than one even fight, and any number of even
// ones less than one deadly. A room without a fight weighs nothing, and a
// strong room (strongRooms) is never taken: a row has one at most, so there
// is always a way round it.
export const WALK_WEIGHTS = { easy: 1, even: 20, deadly: 400 };

// The rooms one tap goes through at most: a level has six rows before its
// guardian, and the walk stops before every guardian.
export const WALK_MOST = 12;

// The moves the whole walk (#391) makes in one tap at most: four levels of
// seven rooms, a choice or two after many of them, with room to spare. The
// day's Labirynt is over long before.
export const WHOLE_MOST = 120;

/**
 * @typedef {{ type: string, links: number[], danger?: string | null, strong?: boolean }} WalkRoom
 * @typedef {{ kind: string, choices?: { id: string }[], heal?: boolean, blessing?: boolean, prices?: { heal: number, blessing: number } }} WalkPending
 * @typedef {{ hp: number, maxHp: number }} WalkFighter
 * @typedef {{ whole?: boolean, blessings?: string[], healBelow?: number }} WalkRules
 * @typedef {{ map: WalkRoom[][], row: number, reachable: number[], over?: string | null | false, pending?: WalkPending | null, fighters?: WalkFighter[], walk?: WalkRules | null }} WalkView
 * @typedef {{ room: number } | { stop: 'over' | 'choice' | 'guardian' | 'danger' }} WalkStep
 * @typedef {WalkStep | { blessing: string } | { buy: 'heal' | 'blessing' } | { leave: true }} WholeStep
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
// first on the board of those that weigh the same. `whole` (the whole walk,
// #391): the guardian is entered, and a deadly fight too when the safest way
// goes through one.
/**
 * @param {WalkView} view
 * @param {boolean} [whole]
 * @returns {WalkStep}
 */
export function safestStep(view, whole = false) {
  if (view.over) return { stop: 'over' };
  if (view.pending) return { stop: 'choice' };
  const rows = view.map;
  const next = view.row + 1;
  if (next >= rows.length || view.reachable.length === 0) return { stop: 'over' };
  if (rows[next].some((room) => room.type === 'guardian')) {
    if (!whole) return { stop: 'guardian' };
    return { room: view.reachable.find((index) => rows[next][index]?.type === 'guardian') ?? view.reachable[0] };
  }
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
  if (!best || !Number.isFinite(best.weight)) return { stop: 'danger' };
  if (!whole && rows[next][best.room]?.danger === 'deadly') return { stop: 'danger' };
  return { room: best.room };
}

// The blessing the whole walk takes of those offered: the first of them in
// `order` (the data's walk.blessings, best first, as the server sends it for
// the party: without the companions' own when no companion goes), or the
// first offered when none of them is there.
/**
 * @param {{ id: string }[]} choices
 * @param {string[]} order
 * @returns {string}
 */
export function bestBlessing(choices, order) {
  const offered = choices.map((choice) => choice.id);
  return order.find((id) => offered.includes(id)) ?? offered[0];
}

// Whether a fighter of the party, a fallen companion too, has less than
// walk.healBelow of its maximum HP: the merchant's healing is worth its gold.
/**
 * @param {WalkView} view
 * @returns {boolean}
 */
export function partyWounded(view) {
  const below = view.walk?.healBelow ?? 0;
  return (view.fighters ?? []).some((fighter) => fighter.maxHp > 0 && fighter.hp < fighter.maxHp * below);
}

// The next move of the whole walk (#391), with `gold` the character's gold
// now: a blessing chosen ({ blessing }), the merchant's healing while the
// party is wounded and the choice of a blessing, each while the gold is
// there ({ buy }), then on from the merchant ({ leave }), or the next room
// of the safest way, guardians and deadly fights too (safestStep). It
// stops only when the day's Labirynt is over ({ stop: "over" }), or at a
// choice it does not know ({ stop: "choice" }).
/**
 * @param {WalkView} view
 * @param {number} gold
 * @returns {WholeStep}
 */
export function wholeStep(view, gold) {
  const pending = view.pending;
  if (view.over || !pending) return safestStep(view, true);
  const choices = pending.choices ?? [];
  if (choices.length > 0) return { blessing: bestBlessing(choices, view.walk?.blessings ?? []) };
  if (pending.kind !== 'merchant') return { stop: 'choice' };
  const prices = pending.prices ?? { heal: Infinity, blessing: Infinity };
  if (!pending.heal && gold >= prices.heal && partyWounded(view)) return { buy: 'heal' };
  if (!pending.blessing && gold >= prices.blessing) return { buy: 'blessing' };
  return { leave: true };
}
