// The Bractwa's perks of a character: the number a perk of brotherhoodPerks
// (data/settlement.json, the author's answers 589–593) gives at the
// character's standing with the resident who speaks for its Bractwo; with the
// glade, by the Bractwo's own reputation, for some days also by the one of
// before (perksBy in fresh-start.js).

import { brotherhoodPerk, campBonus } from '../engine/index.js';
import { content } from './content.js';
import { osadaOf, perksBy } from './fresh-start.js';
import { anvilDiscountWith } from './guild-lab.js';
import { leafOf } from './oak.js';

export const perkOf = (row, perkId) => brotherhoodPerk(perkId, perksBy(osadaOf(row)), content());

// How much more often the elite and the champion come: by the standing with
// the Bractwo Łowców (591 B), and with the oak's Gruba zwierzyna (oak.js).
export const rareOddsOf = (row) => perkOf(row, 'rareOdds') + leafOf(row, 'big-game');

// The share of gold the Kowadło takes off for a character (as loaded by
// loadPlayer): its Bractwo Kowali's (590), then its guild's Kuźnia Gildii's
// (616 A, from the levels of its Siedziba) or, where the Gildia is a board,
// its Laboratorium's Kowalstwo's off the price that leaves, never past the
// half (guild-lab.js).
export const anvilDiscountOf = (player) => anvilDiscountWith(player, perkOf(player.row, 'anvilDiscount'));

// The share more the scrapper pays wherever the camp's Skup złomu raises his
// price, at the camp's `levels` (campLevels).
export const sellBonusAt = (levels) => campBonus(levels, 'sellPrice', content());

// What the scrapper pays a character for its items (sellPrice): his bonus
// (sellBonusAt), and with the oak's Zwrot za ulepszenia (oak.js) all the
// gold their upgrades took, at the price the character pays for them on the
// Kowadło, so selling never brings more than was spent.
export function sellTermsWith(player, levels) {
  const bonus = sellBonusAt(levels);
  const back = leafOf(player.row, 'gold-back');
  return back > 0 ? { bonus, refund: Math.max(content().balance.upgrades.sellRefund, back * (1 - anvilDiscountOf(player))) } : bonus;
}
