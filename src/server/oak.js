// What the privileges of the brotherhoods' oak (Teren Bractw, 3369) give a
// character in the rest of the game. A privilege is one of the leaves taken
// under the oak (brotherhood-oak.js in the engine), kept with the glade in
// brotherhood_places; loadPlayer puts them on the character's row
// (`row.leaves`), so whatever reads the row can ask. What a privilege needs
// to remember (the day it was last used, what the player chose for it) is
// kept in the Osada's state, under `oak`. Only where BROTHERHOODS is on;
// without it, and without the privilege, everything here is 0 or null.

import { mealBonusText, questPeriod, sideDish, sideMealOf } from '../engine/index.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';

const powers = new WeakMap();
// The number of every privilege, by its id (data/brotherhood-place.json).
function numbers() {
  const { oak } = content().brotherhoodPlace;
  if (!powers.has(oak)) powers.set(oak, Object.fromEntries(oak.leaves.map((leaf) => [leaf.id, leaf.power])));
  return powers.get(oak);
}

// The number of a privilege the character has taken, 0 without it.
export const leafOf = (row, id) => (row?.leaves?.includes(id) && brotherhoodsOn() ? (numbers()[id] ?? 0) : 0);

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

// What the page tells of the privileges outside the glade, or null without
// any: Krótsza droga and Pełne juki while they wait for the day's
// exploration.
export function oakView(row, now) {
  if (!brotherhoodsOn() || !row.leaves?.length) return null;
  const notes = oakNotes(row);
  const today = oakDay(now);
  const shortcut = notes.shortcut !== today && leafOf(row, 'shortcut');
  return {
    shortcut: shortcut ? { minutes: shortcut, from: content().brotherhoodPlace.oak.shortcutFrom } : null,
    bags: notes.bags !== today && leafOf(row, 'full-bags') > 0,
    // Podwójna rozbiórka, while it waits for the day's item.
    twice: notes.twice !== today && leafOf(row, 'double-scrap') > 0,
    // Syta potrawa: how many times longer a dish works.
    longer: leafOf(row, 'hearty-meal') || null,
    // Druga potrawa: the second dish at work, or the dishes that may be one.
    side: sideView(row),
  };
}
