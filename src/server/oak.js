// What the privileges of the brotherhoods' oak (3369) give a character in the
// rest of the game. The oak stands in the Osada (DECISIONS.md, „Dąb Bractw w
// Osadzie”; settlement-oak.js in the engine), and its privileges taken are
// kept in the Osada's state, `oak.leaves`; where the Teren Bractw is on
// (BROTHERHOODS) it is that oak (brotherhood-oak.js), and they are kept with
// the glade in brotherhood_places. Either way loadPlayer puts them on the
// character's row (`row.leaves`), so whatever reads the row can ask. What a
// privilege needs to remember (the day it was last used, what the player
// chose for it) is kept in the Osada's state, under `oak`, and so are the
// drops that ripen the acorns there (`oak.drops`; relations.js adds them).
// Without the privilege everything here is 0 or null.

import { acornShare, bonusAcorns, isUnlocked, mealBonusText, oakAcorns, oakPrivileges, privilegesTaken, questPeriod, relationDrops, sideDish, sideMealOf, worthDrops } from '../engine/index.js';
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
// Below it nothing in the game speaks of acorns, and nothing ripens them.
export const oakAwake = (row) => osadaOakOn() && isUnlocked('oak', row.level, content());

// How much of an acorn so many drops are, in percent (acornShare), or nothing
// (undefined, so the page is told nothing) while the oak sleeps, and on the
// glade's, whose acorns ripen another way.
export const acornOf = (row, drops) => (oakAwake(row) ? acornShare(drops, content()) : undefined);

// How much of an acorn an order or a poster of this `worth` brings (worthDrops), and so many points of a relation (relationDrops).
export const worthAcorn = (row, worth) => acornOf(row, worthDrops(worth, content()));
export const relationAcorn = (row, points) => acornOf(row, relationDrops(points, content()));

// A day's trade with a resident (tradeView in the engine) with what its
// relation is of an acorn, so far today and at most.
export const tradeAcorns = (row, trade) => (oakAwake(row) ? { ...trade, acorn: { today: relationAcorn(row, trade.today), daily: relationAcorn(row, trade.daily) } } : trade);

const total = (points) => Object.values(points ?? {}).reduce((sum, one) => sum + one, 0);

// The report's line for the relation an event gave (its `relation`, by
// resident, and its `reputation`, by Bractwo), as part of an acorn; none
// without it.
export function acornLines(row, { relation, reputation } = {}) {
  const percent = relationAcorn(row, total(relation) + total(reputation));
  return percent > 0 ? [say(content().texts, 'oakAcorn', 0, { percent: decimalText(percent, content()) })] : [];
}

// The Osada's state with so many drops more, kept in it (`oak.drops`), once
// the oak is awake. The level is the one the character has before whatever
// brings them, so an exploration that ends with the oak's level brings none.
export const withDrops = (row, stored, drops) => (drops > 0 && oakAwake(row) ? withOakNotes(stored, { drops: (stored.oak?.drops ?? 0) + drops }) : stored);

// The acorns a character has for the standings of before (bonusAcorns), and
// all it has: those to spend and how ripe the next one is.
export const bonusOf = ({ reputation }) => bonusAcorns(reputation, content());
export const acornsOf = (row, stored) => oakAcorns({ drops: stored.oak?.drops, bonus: bonusOf(stored) }, osadaLeaves(row), content());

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
// settlement.js): the fourth order and the second one of the week, the orders
// one may be exchanged for, and the smaller counts; {} without them.
export function boardOak(row) {
  if (!row.leaves?.length) return {};
  return { more: leafOf(row, 'fourth-order'), weeklyMore: leafOf(row, 'second-weekly'), smaller: leafOf(row, 'smaller-orders'), swaps: leafOf(row, 'chosen-order') };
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
    // Ocalone łupy and Zwrot za ulepszenia: what the page says of a defeat
    // and of the price of an upgraded item.
    kept: leafOf(row, 'saved-loot') > 0,
    refund: leafOf(row, 'gold-back') > 0,
    // Druga potrawa: the second dish at work, or the dishes that may be one.
    side: sideView(row),
  };
}

// Whether an acorn waits to be spent on the Osada's oak.
export const acornWaits = (row, stored) => oakAwake(row) && acornsOf(row, stored).left > 0;
