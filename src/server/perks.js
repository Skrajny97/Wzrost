// The Bractwa's perks of a character: the number a perk of brotherhoodPerks
// (data/settlement.json, the author's answers 589–593) gives at the
// character's standing with its Bractwo, from the reputation kept in the
// Osada's state.

import { brotherhoodPerk, campBonus, contractValue, giftValue, rankGoods } from '../engine/index.js';
import { content } from './content.js';
import { anvilDiscountWith } from './guild-lab.js';
import { leafOf } from './oak.js';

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

// What the masters' gifts (Dary) of an effect that the character holds give
// it: the gifts of the sixth and seventh chapters of the masters' tales
// (the Bractwa module, brotherhoodsModule.masters in data/settlement.json,
// giftValue), 0 without them and without the module (BROTHERHOODS), which
// leaves the Osada's state unread (engineCharacter asks for every fight).
export const giftOf = (row, effect) => (content().settlement.brotherhoodsModule ? giftValue(JSON.parse(row.settlement ?? '{}'), effect, content()) : 0);

// A share with a gift's share added, to four places (no float noise in what
// is saved); the share as it is without the gift.
const withGift = (share, gift) => (gift > 0 ? Math.round((share + gift) * 10000) / 10000 : share);

// The share more parts of the Stół rozbiórki: the rank in the Bractwo
// Kowali (rankGoodsOf) and the Gromowy młot (tableParts).
export const tableMoreOf = (row) => withGift(rankGoodsOf(row, 'smiths'), giftOf(row, 'tableParts'));

// A contract of the Kompania Kupców the character has: its value, 0
// without it and without the module (merchant-contracts.js).
export const contractOfRow = (row, contractId) => contractValue(JSON.parse(row.settlement ?? '{}').reputation ?? {}, contractId, content());

// The share more gold of explorations: the rank in the Kompania Kupców
// (rankGoodsOf), the Szlak Sobiesławy (explorationGold) and the Kontrakt
// karawanowy (caravan, from Zaufany in the Kompania).
export const explorationGoldOf = (row) => withGift(withGift(rankGoodsOf(row, 'merchants'), giftOf(row, 'explorationGold')), contractOfRow(row, 'caravan'));

// The points of chance more for every upgrade on the Kowadło: the Znak
// Twardosza (upgradeChance), 0.03 for 3 points.
export const anvilPlusOf = (row) => giftOf(row, 'upgradeChance');

// The share more the scrapper pays a character, wherever the camp's Skup
// złomu raises his price: the Skup's levels (`levels`, campLevels) and the
// Bursztynowa pieczęć (sellPrice).
export const sellBonusWith = (row, levels) => withGift(campBonus(levels, 'sellPrice', content()), giftOf(row, 'sellPrice'));

// What the scrapper pays a character for its items (sellPrice): his bonus
// (sellBonusWith), and with the oak's Zwrot za ulepszenia (oak.js) all the
// gold their upgrades took, at the price the character pays for them on the
// Kowadło, so selling never brings more than was spent.
export function sellTermsWith(player, levels) {
  const bonus = sellBonusWith(player.row, levels);
  const back = leafOf(player.row, 'gold-back');
  return back > 0 ? { bonus, refund: Math.max(content().balance.upgrades.sellRefund, back * (1 - anvilDiscountOf(player))) } : bonus;
}
