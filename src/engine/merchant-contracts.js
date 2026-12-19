// @ts-check
// Kontrakty Kupców (the Bractwa module, #366; DECISIONS.md, „Moduł Bractw:
// plan przyjęty do budowy”, 13, the author's 2250): four contracts of the
// Kompania Kupców, each from its standing there on, for ever and without
// limits (data/settlement.json brotherhoodsModule.contracts):
//
// - Znajomy, Kontrakt skupu (`buyout`): the Kompania buys materials and
//   parts for `value` more than the Garbarnia and the Skup złomu pay.
// - Stały klient, Kontrakt na zamówienie (`order`): it brings any amount
//   of a herb, a material, a part or a mineral someone sold on the
//   Targowisko in the last days, at their average price and `value` more.
// - Zaufany, Kontrakt karawanowy (`caravan`): `value` more gold from every
//   exploration.
// - Przyjaciel, Kontrakt wymienny (`exchange`): `value` parts for one
//   material of the same rarity.
//
// The Kompania never pays more for a good than the residents ask for it,
// nor sells it for less than any of them pays: the rule of the game's
// design, „Najwyższa cena skupu u dowolnego NPC musi być niższa od
// najniższej ceny sprzedaży tego samego przedmiotu” (buyCeiling in
// market.js). So a part goes for at most what the orders pay for it, and a
// good the Kompania brings costs at least what the merchant Gościwit asks
// for it on his cheapest day.

import { buyCeiling } from './market.js';
import { brotherhoodStandingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, standing: number, name: string, text: string, value: number }} Contract */

// The kinds of goods the Kontrakt na zamówienie brings.
export const ORDER_KINDS = Object.freeze(['herb', 'material', 'part', 'mineral']);

/**
 * The contracts of the Kompania, none without the module.
 * @param {Content} content
 * @returns {Contract[]}
 */
export const contractsOf = (content) => content.settlement.brotherhoodsModule?.contracts ?? [];

/**
 * A contract by its id, null where the game has none such.
 * @param {string} id
 * @param {Content} content
 * @returns {Contract | null}
 */
export const contractOf = (id, content) => contractsOf(content).find((one) => one.id === id) ?? null;

/**
 * Whether the character (its Osada's reputation) has a contract: its
 * standing in the Kompania Kupców is the contract's or above.
 * @param {Record<string, number> | null | undefined} reputation
 * @param {string} id
 * @param {Content} content
 * @returns {boolean}
 */
export function contractOpen(reputation, id, content) {
  const contract = contractOf(id, content);
  return Boolean(contract) && brotherhoodStandingOf(reputation?.merchants ?? 0, content).index >= /** @type {Contract} */ (contract).standing;
}

/**
 * A contract's value for the character: its `value` where it has it, 0
 * otherwise (and without the module).
 * @param {Record<string, number> | null | undefined} reputation
 * @param {string} id
 * @param {Content} content
 * @returns {number}
 */
export const contractValue = (reputation, id, content) => (contractOpen(reputation, id, content) ? /** @type {Contract} */ (contractOf(id, content)).value : 0);

/**
 * What the Kompania pays for a piece under the Kontrakt skupu: `value`
 * more than `base`, what the Garbarnia or the Skup złomu pays the
 * character for it; for a part at most what the orders pay for it at best
 * (buyCeiling), below the price the Skup złomu's counter sells it at.
 * @param {{ kind: string, key: string }} good
 * @param {number} base
 * @param {Content} content
 * @returns {number}
 */
export function buyoutPrice(good, base, content) {
  const price = base * (1 + (contractOf('buyout', content)?.value ?? 0));
  return good.kind === 'part' ? Math.min(price, buyCeiling(good, content)) : price;
}

/**
 * The least the Kompania sells a piece of a good for: what the merchant
 * Gościwit asks on his cheapest day, `margin` times the most anyone pays
 * for it (buyCeiling) at the lowest `swing` (settlement.market.merchant).
 * @param {{ kind: string, key: string }} good
 * @param {Content} content
 * @returns {number}
 */
export function orderFloor(good, content) {
  const { margin, swing } = content.settlement.market.merchant;
  return Math.ceil(buyCeiling(good, content) * margin * swing[0]);
}

/**
 * What a piece costs under the Kontrakt na zamówienie: the average price
 * of a piece on the Targowisko (`average`, the gold paid for it over the
 * pieces sold in the last days) and `value` more, rounded up, never below
 * orderFloor; null where nobody sold it there in those days.
 * @param {{ kind: string, key: string }} good
 * @param {number | null} average
 * @param {Content} content
 * @returns {number | null}
 */
export function orderPrice(good, average, content) {
  if (!(average !== null && average > 0)) return null;
  const more = contractOf('order', content)?.value ?? 0;
  return Math.max(Math.ceil(average * (1 + more) - 1e-9), orderFloor(good, content));
}

/**
 * The parts the Kontrakt wymienny takes for `materials` materials.
 * @param {number} materials
 * @param {Content} content
 * @returns {number}
 */
export const exchangeParts = (materials, content) => materials * (contractOf('exchange', content)?.value ?? 0);
