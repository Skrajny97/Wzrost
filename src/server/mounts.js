// A character's mount from the Stajnia, out of its row, for what asks for it
// beside the Stajnia itself (stable.js): the fights of an exploration
// (hunts.js), the works of the professions (guild-lab.js, professions.js) and
// the page. The rules are stable.js in the engine.

import { mountRiding, mountView } from '../engine/stable.js';
import { content } from './content.js';
import { settlementOn } from './features.js';

/** The character's mount (mountView), or null. */
export const mountFor = (row) => (settlementOn() ? mountView(JSON.parse(row.settlement ?? '{}'), content()) : null);

/** What it gives in the fights of an exploration that sets out now (mountRiding), or null. */
export const ridingOf = (row) => mountRiding(mountFor(row));

/** The mount an exploration or a work went on with, as its options keep it (its id and what it gave), with its name for the page; null for none. */
export function mountKept(kept) {
  const mount = kept && content().settlement.stable?.kinds?.find((one) => one.id === kept.id);
  return mount ? { ...kept, name: mount.name } : null;
}
