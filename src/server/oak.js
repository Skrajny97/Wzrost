// What the privileges of the brotherhoods' oak (Teren Bractw, 3369) give a
// character in the rest of the game. A privilege is one of the leaves taken
// under the oak (brotherhood-oak.js in the engine), kept with the glade in
// brotherhood_places; loadPlayer puts them on the character's row
// (`row.leaves`), so whatever reads the row can ask. What a privilege needs
// to remember (the day it was last used, what the player chose for it) is
// kept in the Osada's state, under `oak`. Only where BROTHERHOODS is on;
// without it, and without the privilege, everything here is 0 or null.

import { questPeriod } from '../engine/index.js';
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
  };
}
