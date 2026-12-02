// The Bractwa's perks of a character: the number a perk of brotherhoodPerks
// (data/settlement.json, the author's answers 589–593) gives at the
// character's standing with its Bractwo, from the reputation kept in the
// Osada's state.

import { brotherhoodPerk } from '../engine/index.js';
import { content } from './content.js';
import { anvilDiscountWith } from './guild-lab.js';

export const perkOf = (row, perkId) => brotherhoodPerk(perkId, JSON.parse(row.settlement ?? '{}').reputation ?? {}, content());

// The share of gold the Kowadło takes off for a character (as loaded by
// loadPlayer): its Bractwo Kowali's (590), then its guild's Kuźnia Gildii's
// (616 A, from the levels of its Siedziba) or, where the Gildia is a board,
// its Laboratorium's Kowalstwo's off the price that leaves, never past the
// half (guild-lab.js).
export const anvilDiscountOf = (player) => anvilDiscountWith(player, perkOf(player.row, 'anvilDiscount'));
