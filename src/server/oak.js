// What the privileges of the brotherhoods' oak (3369) give a character in the
// rest of the game. The oak stands in the Osada (DECISIONS.md, „Dąb Bractw w
// Osadzie”; settlement-oak.js in the engine), and its privileges taken are
// kept in the Osada's state, `oak.leaves`; where the Teren Bractw is on
// (BROTHERHOODS) it is that oak (brotherhood-oak.js), and they are kept with
// the glade in brotherhood_places. Either way loadPlayer puts them on the
// character's row (`row.leaves`), so whatever reads the row can ask. What a
// privilege needs to remember (the day it was last used, what the player
// chose for it) is kept in the Osada's state, under `oak`. Without the
// privilege everything here is 0 or null.

import { acornShare, isUnlocked, mealBonusText, oakAcorns, oakPrivileges, privilegesTaken, questPeriod, reputationSum, sideDish, sideMealOf } from '../engine/index.js';
import { decimalText, say } from '../engine/text.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';

const powers = new WeakMap();
// The number of every privilege of either oak, by its id
// (data/brotherhood-place.json, and data/settlement.json's `oak.instead`).
function numbers() {
  const { oak } = content();
  if (!powers.has(oak)) powers.set(oak, Object.fromEntries([...oak.leaves, ...oakPrivileges(content())].map(({ id, power }) => [id, power])));
  return powers.get(oak);
}

// The number of a privilege the character has taken, 0 without it.
export const leafOf = (row, id) => (row?.leaves?.includes(id) ? (numbers()[id] ?? 0) : 0);

// Whether the oak stands in the Osada: where the glade has none of its own.
export const osadaOakOn = () => Boolean(content().settlement?.oak) && !brotherhoodsOn();

// The privileges a character's row says it has taken in the Osada.
export const osadaLeaves = (row) => privilegesTaken(oakNotes(row).leaves, content());

// Whether it is awake for this character: from its level on (data/unlocks.json).
// Below it nothing in the game speaks of acorns.
export const oakAwake = (row) => osadaOakOn() && isUnlocked('oak', row.level, content());

// How much of an acorn so much reputation is, in percent (acornShare), or
// nothing (undefined, so the page is told nothing) while the oak sleeps, and
// on the glade's, whose acorns ripen another way.
export const acornOf = (row, points) => (oakAwake(row) ? acornShare(points, content()) : undefined);

// A day's trade with a resident (tradeView in the engine) with what its
// reputation is of an acorn, so far today and at most.
export const tradeAcorns = (row, trade) => (oakAwake(row) ? { ...trade, acorn: { today: acornOf(row, trade.today), daily: acornOf(row, trade.daily) } } : trade);

// The report's line for the reputation an event gave (`reputation`, by the
// Bractwo), as part of an acorn; none without it.
export function acornLines(row, reputation) {
  const percent = acornOf(row, Object.values(reputation ?? {}).reduce((sum, points) => sum + points, 0));
  return percent > 0 ? [say(content().texts, 'oakAcorn', 0, { percent: decimalText(percent, content()) })] : [];
}

// The Osada's state with some reputation gained (`gained`, by the Bractwo).
// Every place that gives reputation writes it through here, as what is gained
// below the oak's level ripens no acorns: the sum so far is kept with it
// (`oak.from`), and from that level on it stays as it was. The level is the
// one the character has before whatever gives the reputation.
export function withReputation(row, stored, gained) {
  const reputation = { ...stored.reputation };
  for (const [id, points] of Object.entries(gained)) reputation[id] = (reputation[id] ?? 0) + points;
  const next = { ...stored, reputation };
  const sum = reputationSum(reputation, content());
  return sum > 0 && osadaOakOn() && !oakAwake(row) ? withOakNotes(next, { from: sum }) : next;
}

// The acorns of an Osada's state: those to spend and how ripe the next one is.
export const acornsOf = (row, { reputation, oak }) => oakAcorns(reputation, osadaLeaves(row), content(), oak?.from);

// What the character's privileges remember.
export const oakNotes = (row) => JSON.parse(row.settlement ?? '{}').oak ?? {};

// The Osada's state (as an object) with something its privileges remember
// changed; what is null goes.
export const withOakNotes = (stored, notes) => ({ ...stored, oak: Object.fromEntries(Object.entries({ ...stored.oak, ...notes }).filter(([, value]) => value !== null && value !== undefined)) });

// The narrator's day at `now`, as the quests have it.
export const oakDay = (now) => questPeriod('daily', now, content()).key;

// The second dish at work with its bonus and the time it still works for
// (`current`), and the dishes that may go along as one (`dishes`), while the
// character has the privilege; null without it and without one at work.
function sideView(row) {
  const now = content().cooking ? sideMealOf(row.meal, content()) : null;
  if (!now && leafOf(row, 'two-meals') === 0) return null;
  const dish = now && content().dishesById[now.dish];
  return {
    current: now && { id: dish.id, name: dish.name, bonus: mealBonusText(dish, content()), left: now.left },
    dishes: leafOf(row, 'two-meals') > 0 ? content().dishes.filter(sideDish).map((one) => one.id) : [],
  };
}

// What the privileges change on the Osada's board (BoardOak in the engine's
// settlement.js): the fourth order and the second one of the week, the kinds
// of goods the player asked for, and the smaller counts; {} without them.
export function boardOak(row) {
  if (!row.leaves?.length) return {};
  const kinds = leafOf(row, 'chosen-order') > 0 ? (oakNotes(row).orders ?? null) : null;
  return { more: leafOf(row, 'fourth-order'), weeklyMore: leafOf(row, 'second-weekly'), smaller: leafOf(row, 'smaller-orders'), kinds };
}

// What the page tells of the privileges outside the oak, or null without
// any: Krótsza droga and Pełne juki while they wait for the day's
// exploration.
export function oakView(row, now) {
  if (!row.leaves?.length) return null;
  const notes = oakNotes(row);
  const today = oakDay(now);
  const shortcut = notes.shortcut !== today && leafOf(row, 'shortcut');
  return {
    shortcut: shortcut ? { minutes: shortcut, from: content().oak.shortcutFrom } : null,
    bags: notes.bags !== today && leafOf(row, 'full-bags') > 0,
    // Podwójna rozbiórka, while it waits for the day's item.
    twice: notes.twice !== today && leafOf(row, 'double-scrap') > 0,
    // Druga potrawa: the second dish at work, or the dishes that may be one.
    side: sideView(row),
  };
}

// Whether an acorn waits to be spent on the Osada's oak.
export const acornWaits = (row, stored) => oakAwake(row) && acornsOf(row, stored).left > 0;
