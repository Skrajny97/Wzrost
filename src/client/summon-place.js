// Where a summon's card stands in a fight's playback (arena.js summonPlace),
// and the most HP the card shows (summonMaxHp, below). A summon takes the
// foes' blows meant for its summoner, so it stands ahead of it: in the
// first free field ahead, the nearest first; with every field ahead taken,
// in the one with the fewest cards, the nearest of equals (the Pradruid's
// four stand two by two, not three in one column, 21.11.2026).
// The summoner's own field takes one too, before the summoner, where it has
// fewer cards than every field ahead (the author, 1270, 26.11.2026): the
// Ojciec Puszczy's five summons stand two, two and two beside it, not three
// in its middle column, and the board is a card lower.
// A tank (the ent, the oaks, the brown bear and the tur: the event's `tank`)
// stands at the front of the board, in the frontmost field ahead of its
// summoner, while that holds fewer than TANK_FIELD_MOST cards; it takes the
// foes' blows before the other summons (combat.js), so it stands before them
// (the author, #385, 16.12.2026: „I skoro Ent jest tankiem, to powinien stać
// na Przodzie, a Niedźwiedź na środku albo też na Przodzie”). With that
// field full it stands where any summon would: a column of four cards does
// not fit a phone (1270).

/** The most cards a field may hold for a tank to stand there too. */
export const TANK_FIELD_MOST = 3;

/**
 * The field a summon's card goes to: an index into `ahead` (how many cards
 * each field ahead of its summoner holds, the nearest first), or
 * `ahead.length` for the summoner's own field (`own` cards; null when it has
 * none to offer), or -1 when there is no field at all. A tank's (`tank`)
 * goes to the frontmost field ahead first (above).
 * @param {number[]} ahead
 * @param {number | null} own
 * @param {boolean} [tank]
 * @returns {number}
 */
export function summonField(ahead, own, tank = false) {
  const front = ahead.length - 1;
  if (tank && front >= 0 && ahead[front] < TANK_FIELD_MOST) return front;
  const free = ahead.indexOf(0);
  if (free >= 0) return free;
  const counts = own === null ? ahead : [...ahead, own];
  let best = -1;
  counts.forEach((count, index) => {
    if (best < 0 || count < counts[best]) best = index;
  });
  return best;
}

/**
 * The most HP a summon's card shows once its summon is called (an `up`
 * event, arena.js summonUp): the HP it comes with, but a card that stood
 * already keeps its own most. A knight of the Wieczny legion rises again
 * with half of its HP (`returns`), not with a new most: its card showed
 * 6 332 / 6 332 for a knight of 12 664 HP (2.12.2026). A summon called
 * again within a fight comes with the same HP as before.
 * @param {number | undefined} shown the card's most HP so far, none for a new card
 * @param {number} hp the HP the summon comes with
 * @returns {number}
 */
export const summonMaxHp = (shown, hp) => Math.max(shown ?? 0, hp);
