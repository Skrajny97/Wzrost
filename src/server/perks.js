// The Bractwa's perks of a character: the number a perk of brotherhoodPerks
// (data/settlement.json, the author's answers 589–593) gives at the
// character's standing with its Bractwo, from the reputation kept in the
// Osada's state.

import { brotherhoodPerk, rankGoods } from '../engine/index.js';
import { content } from './content.js';
import { anvilDiscountWith } from './guild-lab.js';

export const perkOf = (row, perkId) => brotherhoodPerk(perkId, JSON.parse(row.settlement ?? '{}').reputation ?? {}, content());

// The share more of a brotherhood's goods from the character's own work
// that its rank there gives (the Bractwa module, 1788 A and 1813: 2% a
// rank past Przyjaciel): Zielarze herbs from Zielarstwo and the Szklarnia,
// Kowale parts from the Stół rozbiórki, Łowcy materials from creatures and
// Kupcy gold from explorations. 0 without the module (BROTHERHOODS).
export const rankGoodsOf = (row, brotherhoodId) => rankGoods(JSON.parse(row.settlement ?? '{}').reputation?.[brotherhoodId] ?? 0, content());

// A perk of more goods (herbYield, materialDrops) with its brotherhood's
// rank added.
export const perkWithRank = (row, perkId) => perkOf(row, perkId) + rankGoodsOf(row, content().settlement?.brotherhoodPerks?.[perkId]?.brotherhood);

// The share of gold the Kowadło takes off for a character (as loaded by
// loadPlayer): its Bractwo Kowali's (590), then its guild's Kuźnia Gildii's
// (616 A, from the levels of its Siedziba) or, where the Gildia is a board,
// its Laboratorium's Kowalstwo's off the price that leaves, never past the
// half (guild-lab.js).
export const anvilDiscountOf = (player) => anvilDiscountWith(player, perkOf(player.row, 'anvilDiscount'));
