// @ts-check
// The Targowisko (the Osada, part III, questions 237–242, all A): the
// players' offers as auctions and the residents' offers.
//
// Players put up items, herbs, potions, materials and parts (237 A). An
// offer lasts `hours`, with a starting price and, if its seller wants, a
// "Kup teraz" price (238 A), or with "Kup teraz" alone, without bidding
// (fixedPrice, 22.12.2026); a stack so put up may be sold by the piece too:
// its pieces at a price of their own, or all that is left (wholePrice). A bid
// holds the bidder's gold, and whoever it outbids gets theirs back at once.
// The Targowisko keeps `fee` of the price (239 A). A character keeps up to
// `offers` offers at once, and one more for each standing with the Kompania
// Kupców past the first (240 A). What comes
// from the Targowisko is worn as what comes from the Wymiana, from the
// item's level, and the characters of one account do not buy from one
// another (241). The residents (242 A): a merchant sells parts, herbs and
// rarer materials each day at the day's prices, and once a week, for a day,
// a wandering trader brings rare or epic items at the character's level.
// The server passes the time and the seeds.

import { potionPrice } from './brewing.js';
import { companionWearBlock, companionWearFrom } from './companions.js';
import { materialPrice, parseStack, stackKey } from './crafting.js';
import { cardRarity, effectById, isCard } from './cards.js';
import { baseClassLevel, canUse, equipBlock, itemLevelCap, randomItem, sellPrice, wearerLevel } from './items.js';
import { exploringHourGold } from './pvp-arena.js';
import { questPeriod } from './quests.js';
import { createRng } from './rng.js';
import { relationDiscount, standingOf } from './settlement.js';
import { partPrice } from './shop.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Offer An offer of the Targowisko, as the server reads it. */
/** @typedef {{ code: string, message: string }} Block Why something cannot be done. */
/** @typedef {{ key: string, startsAt: number, endsAt: number }} Period A day or a week (questPeriod, quests.js). */
/** @typedef {{ classId: string, classLevel: number, level?: number, companions?: Record<string, any>[] | null }} Team The character (its level too, for the level lock) and its hired companions. */

const DAY = 86400000;
/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
const tuning = (content) => content.settlement.market;

// How many offers a character keeps at once (240 A).
/**
 * @param {Record<string, number> | null | undefined} reputation
 * @param {Content} content
 * @returns {number}
 */
export function offerLimit(reputation, content) {
  const { offers, brotherhood } = tuning(content);
  return offers + standingOf(reputation?.[brotherhood] ?? 0, content).index;
}

// The least the next bid may be: the starting price, or the bid so far and
// `minRaise` of it more, at least a gold more.
/**
 * @param {Offer} offer
 * @param {Content} content
 * @returns {number}
 */
export function minimumBid(offer, content) {
  if (!offer.bid) return offer.startPrice;
  return Math.max(offer.bid + 1, Math.ceil(offer.bid * (1 + tuning(content).minRaise)));
}

// What the seller gets of a price: all but the Targowisko's fee (239 A), the
// one kept with the offer when it was put up (lower with the Kompania Kupców,
// 592) or the data's.
/**
 * @param {number} price
 * @param {Content} content
 * @param {number} [fee]
 * @returns {number}
 */
export const sellerShare = (price, content, fee = tuning(content).fee) => price - Math.ceil(price * fee);

// Whether an offer has "Kup teraz" alone, without bidding (the author,
// 22.12.2026: „włączyć możliwość sprzedawania na zasadzie tylko Kup teraz, bez
// licytacji”): its starting price is that of "Kup teraz", so no bid ever fits
// under it. One put up with the two the same before then is one as well.
/**
 * @param {Offer} offer
 * @returns {boolean}
 */
export const fixedPrice = ({ startPrice, buyNow }) => buyNow !== null && buyNow !== undefined && startPrice >= buyNow;

// The price of all that is left of an offer sold by the piece (`count` of the
// `listed` pieces put up; the author, 22.12.2026: „ustawić cenę za sztukę,
// choćby inną niż za komplet”): its share of the price of the whole
// (`buyNow`), rounded up, and never more than those pieces cost one by one.
/**
 * @param {Offer} offer
 * @returns {number}
 */
export const wholePrice = ({ buyNow, listed, count, piecePrice }) => Math.max(1, Math.min(Math.ceil((buyNow * count) / listed), count * piecePrice));

// How many pieces of a good (`count`) are bought from several sellers at once,
// from the cheapest (the author, 22.12.2026, 3175): `offers`, those of the good
// sold by the piece ({ id, count, listed, buyNow, piecePrice, endsAt }), at
// most `browse.sellers` of them in one purchase. At each step the seller whose
// pieces come out cheapest for what is still wanted, all of an offer at the
// price of its whole; the one that ends sooner where two ask the same.
// Returns who sells how many for how much (`parts`), how many there are in
// all (`count`, fewer than asked where there is no more) and the gold.
/**
 * @param {Offer[]} offers
 * @param {number} count
 * @param {Content} content
 * @returns {{ parts: { id: number, count: number, cost: number }[], count: number, gold: number }}
 */
export function piecesPlan(offers, count, content) {
  const rest = [...offers];
  /** @type {{ id: number, count: number, cost: number }[]} */
  const parts = [];
  let wanted = count;
  let gold = 0;
  while (wanted > 0 && rest.length > 0 && parts.length < tuning(content).browse.sellers) {
    const asks = rest.map((offer) => {
      const pieces = Math.min(wanted, offer.count);
      const cost = piecesCost(offer, pieces);
      return { offer, pieces, cost, each: cost / pieces };
    });
    asks.sort((a, b) => a.each - b.each || a.offer.endsAt - b.offer.endsAt || a.offer.id - b.offer.id);
    const [{ offer, pieces, cost }] = asks;
    parts.push({ id: offer.id, count: pieces, cost });
    wanted -= pieces;
    gold += cost;
    rest.splice(rest.indexOf(offer), 1);
  }
  return { parts, count: count - wanted, gold };
}

// What `pieces` of an offer sold by the piece cost: each its price, and all
// that is left the price of the whole.
/**
 * @param {Offer} offer
 * @param {number} pieces
 * @returns {number}
 */
export const piecesCost = (offer, pieces) => (pieces >= offer.count ? wholePrice(offer) : pieces * offer.piecePrice);

// What the seller gets for the next `cost` of gold paid for pieces of an
// offer that has taken `takings` already: the Targowisko's fee is counted on
// all of it together, as on one sale. Rounded up at each of many small
// sales, it would take a gold of every one of them.
/**
 * @param {number} takings
 * @param {number} cost
 * @param {Content} content
 * @param {number} [fee]
 * @returns {number}
 */
export const piecesShare = (takings, cost, content, fee = tuning(content).fee) => sellerShare(takings + cost, content, fee) - sellerShare(takings, content, fee);

// Why pieces of an offer cannot be bought, or null: as bidBlock's, and a
// whole number of them that is still there.
/**
 * @param {Offer | null | undefined} offer
 * @param {{ count: number, characterId: number, userId: number, gold: number, now: number }} purchase
 * @returns {Block | null}
 */
export function piecesBlock(offer, { count, characterId, userId, gold, now }) {
  if (!offer || offer.state !== 'open' || offer.endsAt <= now) return ENDED;
  if (offer.sellerId === characterId) return OWN_OFFER;
  if (offer.sellerUserId === userId) return SAME_ACCOUNT;
  if (!Number.isInteger(count) || count < 1) return { code: 'invalid_count', message: 'Podaj, ile sztuk kupujesz.' };
  if (count > offer.count) return { code: 'fewer_left', message: `Ktoś był szybszy. Zostało ${offer.count} szt.` };
  if (gold < piecesCost(offer, count)) return { code: 'not_enough_gold', message: 'Brakuje złota.' };
  return null;
}

// Why an offer cannot be put up, or null: a kind the Targowisko takes, a
// whole count the character holds, prices in whole gold, "Kup teraz" not
// below the starting price, and a free place among the character's offers.
// By the piece (`piecePrice`; never with bidding, the author, 22.12.2026: „nie
// może się licytować jako całość, bo wtedy się wszystko rozsypie”): two pieces
// of a stack at least, a whole price for each, and all of them together
// within the highest price of an offer, so that no more gold changes hands
// through one than through an auction.
/**
 * @param {{ kind: string, count: number, startPrice: number, buyNow?: number | null, hours?: number | null, piecePrice?: number | null }} listing
 * @param {number} held
 * @param {number} open
 * @param {number} limit
 * @param {Content} content
 * @param {number} [maxHours]
 * @returns {Block | null}
 */
export function listBlock({ kind, count, startPrice, buyNow, hours = null, piecePrice = null }, held, open, limit, content, maxHours = tuning(content).hours) {
  const { kinds, maxPrice, minHours } = tuning(content);
  if (!kinds.includes(kind)) return { code: 'invalid_kind', message: 'Tego nie wystawisz na Targowisku.' };
  if (!Number.isInteger(count) || count < 1 || count > held) return { code: 'not_enough', message: 'Nie masz tylu.' };
  if (kind === 'item' && count !== 1) return { code: 'not_enough', message: 'Przedmiot wystawia się pojedynczo.' };
  /** @param {number} value */
  const price = (value) => Number.isInteger(value) && value >= 1 && value <= maxPrice;
  if (piecePrice !== null) {
    if (kind === 'item' || count < 2) return { code: 'invalid_pieces', message: 'Na sztuki wystawisz co najmniej 2 sztuki.' };
    if (!price(piecePrice)) return { code: 'invalid_price', message: 'Podaj cenę za sztukę w złocie.' };
    if (piecePrice * count > maxPrice) return { code: 'invalid_price', message: `Wszystkie sztuki razem mogą kosztować najwyżej ${maxPrice} zł. Obniż cenę za sztukę albo wystaw mniej.` };
    if (!price(startPrice) || buyNow !== startPrice) return { code: 'invalid_price', message: 'Podaj cenę za całość w złocie.' };
  }
  if (!price(startPrice)) return { code: 'invalid_price', message: 'Podaj cenę wywoławczą w złocie.' };
  if (buyNow !== null && buyNow !== undefined && (!price(buyNow) || buyNow < startPrice)) {
    return { code: 'invalid_price', message: 'Cena „Kup teraz” nie może być niższa od wywoławczej.' };
  }
  // The seller chooses the auction's length, a whole number of hours (the
  // author: "Czas licytacji powinien moc byc do wyboru od 1h do 24h po
  // godzinie").
  if (hours !== null && (!Number.isInteger(hours) || hours < minHours || hours > maxHours)) {
    return { code: 'invalid_hours', message: `Licytacja trwa od ${minHours} do ${maxHours} godzin.` };
  }
  if (open >= limit) return { code: 'too_many', message: `Masz już ${limit} ofert na Targowisku. Wystawisz więcej, gdy któraś się skończy.` };
  return null;
}

/** @type {Block} */
const ENDED = { code: 'ended', message: 'Ta oferta już się skończyła.' };
/** @type {Block} */
const OWN_OFFER = { code: 'own_offer', message: 'To Twoja oferta.' };
// The characters of one account do not trade with one another (241).
/** @type {Block} */
const SAME_ACCOUNT = { code: 'same_account', message: 'Postacie z jednego konta nie kupują od siebie na Targowisku.' };

// Why a bid (or, with `buyNow`, a purchase) cannot be made, or null.
/**
 * @param {Offer | null | undefined} offer
 * @param {{ amount?: number, buyNow?: boolean, characterId: number, userId: number, gold: number, now: number }} bid
 * @param {Content} content
 * @returns {Block | null}
 */
export function bidBlock(offer, { amount, buyNow = false, characterId, userId, gold, now }, content) {
  if (!offer || offer.state !== 'open' || offer.endsAt <= now) return ENDED;
  if (offer.sellerId === characterId) return OWN_OFFER;
  if (offer.sellerUserId === userId) return SAME_ACCOUNT;
  // An offer sold by the piece is bought by piecesBlock's rules.
  if (offer.piecePrice || (!buyNow && fixedPrice(offer))) return { code: 'no_bids', message: 'Tej oferty się nie licytuje: kup ją od razu.' };
  if (buyNow) {
    if (!offer.buyNow) return { code: 'no_buy_now', message: 'Tej oferty nie da się kupić od razu.' };
    if (gold < offer.buyNow) return { code: 'not_enough_gold', message: 'Brakuje złota.' };
    return null;
  }
  if (offer.bidderId === characterId) return { code: 'leading', message: 'Twoja oferta już prowadzi.' };
  if (!Number.isInteger(amount) || /** @type {number} */ (amount) < minimumBid(offer, content)) return { code: 'low_bid', message: `Najmniej ${minimumBid(offer, content)} zł.` };
  if (offer.buyNow && /** @type {number} */ (amount) >= offer.buyNow) return { code: 'use_buy_now', message: 'Ta kwota sięga ceny „Kup teraz”: kup od razu.' };
  if (gold < /** @type {number} */ (amount)) return { code: 'not_enough_gold', message: 'Brakuje złota.' };
  return null;
}

// The most the camp's Skup złomu adds to the scrapper's prices, at its top.
/**
 * @param {Content} content
 * @returns {number}
 */
const topSellBonus = (content) =>
  content.buildings
    .filter((/** @type {Record<string, any>} */ building) => building.effect.kind === 'sellPrice')
    .reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ building) => sum + building.effect.perLevel * building.maxLevel, 0);

// The most any resident or the camp pays for one piece of a good. The design:
// "Najwyższa cena skupu u dowolnego NPC musi być niższa od najniższej ceny
// sprzedaży tego samego przedmiotu". The scrapper with the Skup złomu at its
// top, Jagna at her top premium, the tanner at his for materials,
// and the orders at their best (the week's; a material's piece pays the same
// in every order, 4.11.2026); for a mineral of Górnictwo the scrapper and
// the orders.
/**
 * @param {{ kind: string, key: string }} good
 * @param {Content} content
 * @returns {number}
 */
export function buyCeiling({ kind, key }, content) {
  const { orders, herbalist, tannery } = content.settlement;
  const skup = 1 + topSellBonus(content);
  const weekly = orders.weekly.reward / orders.weekly.count;
  if (kind === 'herb' || kind === 'potion') {
    const base = kind === 'herb' ? content.herbsById[key].price : potionPrice(content.potionsById[key], content);
    return Math.max(base * skup * (1 + Math.max(...herbalist.premium)), base * orders.pay[kind] * weekly, base * skup * orders.overScrap);
  }
  if (kind === 'mineral') {
    const base = content.mineralsById[key].price;
    return Math.max(base * skup, base * orders.pay.mineral * weekly, base * skup * orders.overScrap);
  }
  if (kind === 'material') {
    const { rarityId } = parseStack(key);
    const base = materialPrice(rarityId, content);
    // The Garbarnia's best premium, with the Bractwo Łowców's top perk on it
    // (591 C), so that nobody sells to Wszebor for more than he sells (since
    // #295 he buys every material).
    const hunters = Math.max(0, ...(content.settlement.brotherhoodPerks?.tanneryPremium?.byStanding ?? []));
    const tanner = tannery ? base * skup * (1 + Math.max(...tannery.premium) + hunters) : 0;
    return Math.max(base * skup, tanner, base * orders.pay.material, base * skup * orders.overScrap);
  }
  return orders.partGold * content.raritiesById[content.partsById[key].rarity].sell * orders.pay.part * weekly;
}

// The herbs the residents sell (the merchant and Jagna): those below
// Zielarstwo's masteryLevel. The herbs of the mastery (952.1, from the 100th
// level) are only gathered, so no character gets a herb of the 180th level
// long before its Zielarstwo knows it.
/**
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export function tradedHerbs(content) {
  const mastery = content.professionsById[content.gathering?.profession]?.masteryLevel ?? Infinity;
  return content.herbs.filter((/** @type {Record<string, any>} */ herb) => herb.level < mastery);
}

// The merchant's goods of the day (242 A), the same for everyone: a few
// herbs (tradedHerbs), materials of a few of materialRarities (since #295
// the universal one; before it, creatures' materials of those species
// rarities) and parts, each with the day's
// price, `margin` above the most anyone pays for it, a part never cheaper
// than the camp's counter at its first level, and swinging by the day (the
// day's `swing` comes along: a material's rise with the level swings with
// it, merchantPrice); `stock` pieces of each a character may buy that day.
/**
 * @param {number} now
 * @param {Content} content
 */
export function merchantStock(now, content) {
  const { merchant } = tuning(content);
  const day = /** @type {Period} */ (questPeriod('daily', now, content));
  const rng = createRng(`market:merchant:${day.key}`);
  /**
   * @param {any[]} list
   * @param {number} count
   * @returns {any[]}
   */
  const pick = (list, count) => {
    const pool = [...list];
    /** @type {any[]} */
    const picked = [];
    while (picked.length < count && pool.length > 0) picked.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
    return picked;
  };
  const goods = [
    ...pick(tradedHerbs(content), merchant.goods.herb).map((herb) => ({ kind: 'herb', key: herb.id })),
    ...pick(
      merchant.materialRarities.map((/** @type {string} */ rarityId) => stackKey(content.materials[0].id, rarityId)),
      merchant.goods.material,
    ).map((key) => ({ kind: 'material', key })),
    ...pick(
      content.parts.filter((/** @type {Record<string, any>} */ part) => merchant.partRarities.includes(part.rarity)),
      merchant.goods.part,
    ).map((part) => ({ kind: 'part', key: part.id })),
  ];
  return {
    day: day.key,
    endsAt: day.endsAt,
    goods: goods.map((good, index) => {
      const swing = rng.float(.../** @type {[number, number]} */ (merchant.swing));
      const price = Math.ceil(buyCeiling(good, content) * merchant.margin * swing);
      return { id: `${day.key}:${index}`, ...good, price: good.kind === 'part' ? Math.max(price, partPrice(good.key, 1, content)) : price, swing, stock: merchant.stock };
    }),
  };
}

// The share of the rise with the character's level that the merchant's
// material prices take at `points` of the relation with him
// (merchant.levelGrowth), as Wszebor's (tanneryLevelGrowth): all of it for
// a stranger, less the better he knows the character.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function merchantLevelGrowth(points, content) {
  const { levelGrowth } = tuning(content).merchant;
  return levelGrowth[Math.min(standingOf(points, content).index, levelGrowth.length - 1)];
}

// The merchant's price of a good for a character of `level` at `points` of
// the relation with him (287 A): the day's price less the standing's
// discount, a part still never below the camp's counter at its first
// level. A material's, as Wszebor's (tanneryPrice; 1658, which the author
// accepted on 11.12.2026): where `minutesPerSell` minutes of exploring at
// the character's level for each step of its rarity's `sell`, swung as the
// day's price, come to more, the price rises by the standing's share of the
// difference (merchantLevelGrowth). So it never falls below the price
// before 1658, and a better standing never pays more: its discount and its
// share are both smaller. A herb's the same way, as Jagna's (herbPrice): by
// what gathering it is worth at the character's level, swung alike.
/**
 * @param {{ kind: string, key: string, price: number, swing: number }} good
 * @param {number} points
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {number}
 */
export function merchantPrice(good, points, level, content) {
  const base = good.price * (1 - relationDiscount(points, content));
  if (good.kind === 'material') {
    const { minutesPerSell } = tuning(content).merchant;
    const byLevel = (minutesPerSell / 60) * content.raritiesById[parseStack(good.key).rarityId].sell * exploringHourGold(level, content) * good.swing;
    return Math.ceil(base + Math.max(0, byLevel - base) * merchantLevelGrowth(points, content));
  }
  if (good.kind === 'herb') return herbPrice(good.price, relationDiscount(points, content), merchantLevelGrowth(points, content), herbWorth(good.key, level, content) * good.swing);
  const price = Math.ceil(base);
  return good.kind === 'part' ? Math.max(price, partPrice(good.key, 1, content)) : price;
}

// What a herb is worth in exploring at the character's level: the gold an hour
// of it brings, for the part of an hour one piece takes to gather
// (herbalist.sell.gatherShare of it). So its price goes by the level as
// Wszebor's materials (the author, 26.12.2026: „zioła Jagny […] nie skalują się
// jeśli chodzi o zakup wraz z poziomem, a zdecydowanie powinny i to tak jak
// materiały u Wszebora”).
/**
 * @param {string} id the herb's
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {number}
 */
export const herbWorth = (id, level, content) => (content.settlement.herbalist.sell.gatherShare * exploringHourGold(level, content)) / content.herbsById[id].perHour;

// A herb's price for a character, Jagna's and Gościwit's: `price` less the
// relation's `discount`, and where its worth at the character's level
// (`byLevel`, herbWorth) comes to more, `growth` (the standing's share) of the
// difference on top, as Wszebor's materials (tanneryPrice). So it never falls
// below the old price, and a better standing never pays more: its discount is
// bigger and its share smaller.
/**
 * @param {number} price before the discount
 * @param {number} discount the relation's
 * @param {number} growth the standing's share of the rise
 * @param {number} byLevel
 * @returns {number}
 */
function herbPrice(price, discount, growth, byLevel) {
  const base = price * (1 - discount);
  return Math.ceil(base + Math.max(0, byLevel - base) * growth);
}

// The share of the rise with the character's level that Jagna's prices
// take at `points` of the relation with her (herbalist.sell.levelGrowth),
// as Wszebor's (tanneryLevelGrowth): all of it for a stranger, less the
// better she knows the character.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function herbalistLevelGrowth(points, content) {
  const { levelGrowth } = content.settlement.herbalist.sell;
  return levelGrowth[Math.min(standingOf(points, content).index, levelGrowth.length - 1)];
}

// Jagna's price of a herb for a character of `level` at `points` of the
// relation with her: `margin` above the most anyone pays for it ("Kup
// oczywiście zawsze drożej"), less the standing's discount (287 A), rising
// with the level by the standing's share (herbalistLevelGrowth) as Wszebor's
// prices do (herbPrice).
/**
 * @param {string} id the herb's
 * @param {number} points
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {number}
 */
export function herbalistPrice(id, points, level, content) {
  const top = buyCeiling({ kind: 'herb', key: id }, content) * content.settlement.herbalist.sell.margin;
  return herbPrice(top, relationDiscount(points, content), herbalistLevelGrowth(points, content), herbWorth(id, level, content));
}

// The herbs Jagna sells at the standing of the relation with her (the
// author: "Niech ma na początku 3 podstawowe zioła, a w miarę zwiekszania
// znajomości coraz więcej"): the first `stock` herbs by their Zielarstwo
// level, of those she sells at all (tradedHerbs, all of them to a friend),
// each at her price for a character of `level` (herbalistPrice). `next`
// names the standing that adds more, with them.
/**
 * @param {number} points
 * @param {number} level the character's level
 * @param {Content} content
 */
export function herbalistStock(points, level, content) {
  const { stock } = content.settlement.herbalist.sell;
  const standing = standingOf(points, content);
  /** @param {number} index */
  const countAt = (index) => stock[Math.min(index, stock.length - 1)];
  const herbs = [...tradedHerbs(content)].sort((a, b) => a.level - b.level || a.price - b.price);
  const count = countAt(standing.index);
  const more = standing.next ? herbs.slice(count, countAt(standing.index + 1)) : [];
  return {
    herbs: herbs.slice(0, count).map((herb) => ({ id: herb.id, price: herbalistPrice(herb.id, points, level, content) })),
    next: more.length > 0 ? { standing: standing.next.name, herbs: more.map((herb) => herb.id) } : null,
  };
}

// The wandering trader's day of the week (242 A), the same for everyone:
// the week's seed picks it.
/**
 * @param {number} now
 * @param {Content} content
 * @returns {Period}
 */
export function wandererDay(now, content) {
  const week = /** @type {Period} */ (questPeriod('weekly', now, content));
  const rng = createRng(`market:wanderer:${week.key}`);
  // Midday of the day drawn, so that a change of the clocks moves nothing.
  return /** @type {Period} */ (questPeriod('daily', week.startsAt + rng.int(0, 6) * DAY + DAY / 2, content));
}

// The wandering trader's items for a character, on his day (null on the
// others): `items` items at the character's level, of the rarities drawn by
// `rarities`, for its class, each `priceFactor` times what the scrapper pays.
// `day` is his day, unless the test version calls him for another.
// `count` items, more with the Kompania Kupców (592): the first ones are the
// same with any count. `rare`: one more, legendary or now and then mythic,
// with the brotherhoods' oak (Rzadki towar, 3369; `oak.goods`), last.
/**
 * @param {Record<string, any>} character
 * @param {number} now
 * @param {Content} content
 * @param {Period} [day]
 * @param {number} [count]
 * @param {boolean} [rare]
 */
export function wandererGoods(character, now, content, day = wandererDay(now, content), count = tuning(content).wanderer.items, rare = false) {
  if (now < day.startsAt || now >= day.endsAt) return { comes: day, goods: null };
  const { wanderer } = tuning(content);
  const rng = createRng(`market:wanderer:${day.key}:${character.seed}`);
  /** @param {string} id @param {import('./rng.js').Rng} dice @param {Record<string, number>} weights */
  const good = (id, dice, weights) => {
    const rarities = Object.entries(weights).map(([rarity, weight]) => ({ id: rarity, weight }));
    const item = randomItem(character.level, dice, content, /** @type {any} */ ({ classId: character.classId, maxClassLevel: character.classLevel ?? 1, rarityId: dice.weighted(rarities).id }));
    return { id: `${day.key}:${id}`, item, price: Math.round(sellPrice(item, content) * wanderer.priceFactor) };
  };
  const goods = Array.from({ length: count }, (_, index) => good(String(index), rng, wanderer.rarities));
  if (rare) goods.push(good('oak', createRng(`market:wanderer:${day.key}:${character.seed}:oak`), content.oak.goods));
  return { comes: day, goods };
}

// The ceiling the wandering trader's prices keep above: the scrapper with
// the Skup złomu at its top.
/**
 * @param {Record<string, any>} item
 * @param {Content} content
 * @returns {number}
 */
export const itemBuyCeiling = (item, content) => sellPrice(item, content, topSellBonus(content));

// The search over the players' offers (a player's remarks passed on by the
// author, 11.11.2026: "za chwilę każdy będzie wystawiał coś i strasznie
// ciężko będzie coś znaleźć"): which offers the Targowisko shows (`show`:
// all of them, "Dla mnie" or "Licytuję"), the kind of goods as a tab of
// its own (items, potions, herbs, materials, minerals or parts; "any" mixes
// them), the class that can use an item (any class, for a companion of
// another class), who of the character's own can put an item on now
// ("Dla mnie": the character, or one of its companions), the rarity, the
// category (an item's slot, as before), and the order: the soonest to end
// first, as before, or by the price of a piece, the cheapest or the
// dearest first, or the newest offers first (a player's remark the author
// passed on, 17.11.2026: „I w targowisku sortowanie od najnowszych
// dodanych?”), or, over items, by their level or their Tier (25.12.2026).
// The server reads the open offers in a light form and asks
// for the views of the page only, so the filters see every offer, not
// just the first hundred.
export const OFFER_SHOWS = ['all', 'for-me', 'bidding'];
export const OFFER_SORTS = ['ends', 'cheap', 'dear', 'new', 'high', 'low', 'tier', 'best'];
// The orders of a list of items only: by their level, by their Tier, the
// highest first, and by how much stronger each makes the one it is looked at
// for (`change`, the difference in Moc the server counts).
const ITEM_SORTS = ['high', 'low', 'tier', 'best'];

// The item levels "Na mój poziom" shows a character (a player's wish passed
// on by the author, 22.12.2026: „dodać więcej filtrowania przedmiotów np
// oprócz ceny i czasu dać jeszcze po lvlu”): up to the highest the level lock
// lets it wear (itemLevelCap), and down to `browse.nearShare` of the lower of
// its two levels. A fifth below, an item of the next rarity is about as
// strong as one at the level (rarities.json `budget` grows by a quarter a
// rarity); lower than that it falls behind.
/**
 * @param {{ level?: number, classLevel: number }} wearer
 * @param {Content} content
 * @returns {{ from: number, to: number }}
 */
export function levelsNear({ classLevel, level = classLevel }, content) {
  return { from: Math.max(1, Math.floor(Math.min(level, classLevel) * tuning(content).browse.nearShare)), to: itemLevelCap(wearerLevel({ level, classLevel }), content) };
}

// How an offer is sold, as the search tells them apart (22.12.2026):
// auctions, and those with "Kup teraz" alone (fixedPrice), by the piece among
// them.
/**
 * @param {Offer} offer
 * @returns {string}
 */
const offerWay = (offer) => (fixedPrice(offer) ? 'fixed' : 'auction');

// What a piece of an offer's goods costs now: its highest bid, or its
// starting price, over its count (an item is one piece); sold by the piece,
// the least it may cost: a piece alone, or its share of all that is left.
/**
 * @param {Offer} offer
 * @returns {number}
 */
export const piecePrice = (offer) => (offer.piecePrice ? Math.min(offer.piecePrice, wholePrice(offer) / offer.count) : (offer.bid ?? offer.startPrice) / Math.max(1, offer.count ?? 1));

// The rarity of an offer's goods (`kind`, `key`, and `item` of an item), or
// null: herbs and potions have none. A card of Talia Systemu has its
// creature's rarity, an effect card its own.
/**
 * @param {{ kind: string, key: string, item?: Record<string, any> | null } | Offer} goods
 * @param {Content} content
 * @returns {string | null}
 */
export function goodsRarity({ kind, key, item }, content) {
  if (kind === 'item') return item?.rarity ?? null;
  if (kind === 'card') return content.cards && isCard(key, content) ? cardRarity(key, content) : null;
  if (kind === 'effect-card') return content.cards ? (effectById(key, content)?.rarity ?? null) : null;
  if (kind === 'material') return parseStack(key).rarityId ?? null;
  if (kind === 'part') return content.partsById[key]?.rarity ?? null;
  if (kind === 'mineral') {
    const mineral = content.mineralsById[key];
    return mineral ? (mineral.rarity ?? mineral.for?.[0] ?? null) : null;
  }
  return null;
}

// Who of `team` can put `item` ({ base, slot, level }) on now: 'me', the
// character, as "Załóż" asks (equipBlock: its class, the item's Tier and
// the level lock), and the ids of its hired companions who can, as a
// companion's page asks (companionWearBlock: by the character's rules, at
// the character's levels, 1287 B). `team`: { classId, classLevel, level,
// companions }.
/**
 * @param {Record<string, any>} item
 * @param {Team} team
 * @param {Content} content
 * @returns {string[]}
 */
export function wearersOf(item, team, content) {
  return [
    ...(equipBlock(item, team.classId, team.classLevel, content, team.level ?? team.classLevel) === null ? ['me'] : []),
    ...(team.companions ?? []).filter((companion) => companionWearBlock(companion, item, content, { level: team.level ?? team.classLevel, classLevel: team.classLevel }) === null).map((companion) => companion.id),
  ];
}

// From when each companion of `team` who cannot put `item` on now can, in
// the team's order (companionWearFrom, at the character's levels): its id
// with `never`, or with the class level (`classLevel`) and the level of the
// character or its class (`level`) it is worn from, null where it needs
// none. For the frame on the item's card that says who of the character's
// companions can wear it (the author, 1.12.2026: „Może założyć: x i y”).
/**
 * @param {Record<string, any>} item
 * @param {Team} team
 * @param {Content} content
 * @returns {({ id: string } & ({ never: true } | { classLevel: number | null, level: number | null }))[]}
 */
export function wearFromOf(item, team, content) {
  const owner = { level: team.level ?? team.classLevel, classLevel: team.classLevel };
  return (team.companions ?? []).flatMap((companion) => {
    const from = companionWearFrom(companion, item, content, owner);
    return from ? [{ id: companion.id, ...from }] : [];
  });
}

// What a piece of an offer of goods costs (`each`): bought at once, or where it
// is only auctioned (`bid`) at the lowest bid that would lead now. Sold by the
// piece it is what one piece alone costs, the same on its tile and in its window,
// and `all` what a piece comes to for whoever takes all that is left, where that
// is less (the author, 2.01.2027, after a tile of 6000 and a window of 7000: „nie
// może tak być”); else null.
/**
 * @param {Offer} offer
 * @param {Content} content
 * @returns {{ bid: boolean, each: number, all: number | null }}
 */
export function pieceAsk(offer, content) {
  const bid = !offer.buyNow;
  if (!bid && offer.piecePrice) {
    const [each, all] = [piecesCost(offer, 1), wholePrice(offer) / offer.count];
    return { bid, each, all: all < each ? all : null };
  }
  return { bid, each: (bid ? minimumBid(offer, content) : /** @type {number} */ (offer.buyNow)) / offer.count, all: null };
}

// The goods on sale, one entry for each good however many offers there are: how
// many pieces and offers, and the lowest price of a piece (`from`, pieceAsk),
// that of a bid only where all of it is auctioned.
/**
 * @param {Offer[]} offers
 * @param {Content} content
 * @returns {{ kind: string, key: string, count: number, offers: number, from: number, bid: boolean }[]}
 */
export function goodsOnSale(offers, content) {
  /** @type {Map<string, { kind: string, key: string, count: number, offers: number, from: number, bid: boolean }>} */
  const goods = new Map();
  for (const offer of offers) {
    if (offer.kind === 'item') continue;
    const id = `${offer.kind}:${offer.key}`;
    const good = goods.get(id) ?? { kind: offer.kind, key: offer.key, count: 0, offers: 0, from: Infinity, bid: true };
    good.count += offer.count;
    good.offers += 1;
    const { bid, each } = pieceAsk(offer, content);
    if ((good.bid && !bid) || (good.bid === bid && each < good.from)) Object.assign(good, { from: each, bid });
    goods.set(id, good);
  }
  return [...goods.values()];
}

// What items like `item` were sold for lately (the author, 22.12.2026, 3175):
// of `sold` ({ slot, rarity, level, gold } of the last `averageDays` days), those
// of the same slot and rarity and of about its level (`similar` in the data), the
// middle price of them, so that one sale out of line moves nothing, and the
// lowest (`least`). Null where none was.
/**
 * @param {{ slot: string, rarity: string, level: number, gold: number }[]} sold
 * @param {Record<string, any>} item
 * @param {Content} content
 * @returns {{ gold: number, least: number, count: number, from: number, to: number } | null}
 */
export function similarPrice(sold, item, content) {
  const { levels, levelShare } = tuning(content).similar;
  const level = item.level ?? 1;
  const apart = Math.max(levels, Math.floor(level * levelShare));
  const [from, to] = [Math.max(1, level - apart), level + apart];
  const prices = sold
    .filter((one) => one.slot === item.slot && one.rarity === item.rarity && one.level >= from && one.level <= to)
    .map((one) => one.gold)
    .sort((a, b) => a - b);
  if (prices.length === 0) return null;
  const middle = Math.floor(prices.length / 2);
  return { gold: prices.length % 2 === 1 ? prices[middle] : Math.round((prices[middle - 1] + prices[middle]) / 2), least: prices[0], count: prices.length, from, to };
}

// How many entries of `list` fall on each key `keyOf` gives (null left out).
/**
 * @template T
 * @param {T[]} list
 * @param {(entry: T) => string | null | undefined} keyOf
 * @returns {Record<string, number>}
 */
function tally(list, keyOf) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const entry of list) {
    const key = keyOf(entry);
    if (key !== null && key !== undefined) counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

// An item offer's Tier, as its card names it (itemView): its number, '1' for
// Tier I, by the class level its base asks for (encyclopedia.json); none for
// stacks.
/**
 * @param {Offer} offer
 * @param {Content} content
 * @returns {string | null}
 */
export function offerTier(offer, content) {
  if (offer.kind !== 'item' || !offer.item?.base || !content.basesById[offer.item.base]) return null;
  const classLevel = baseClassLevel(offer.item.base, content);
  const index = content.encyclopedia.tiers.findLastIndex((/** @type {{ classLevel: number }} */ tier) => tier.classLevel <= classLevel);
  return index < 0 ? null : String(index + 1);
}

// An offer's category, as the chips over a mixed list name it: an item's
// slot, a stack's kind.
/**
 * @param {Offer} offer
 * @returns {string | undefined}
 */
const offerCategory = (offer) => (offer.kind === 'item' ? offer.item?.slot : kindTab(offer.kind));

// The tab of the goods an offer shows under: its kind's, but Talia
// Systemu's effect cards stand under the cards' one tab, "Karty" (the tabs
// in a row of three on a phone, 19.11.2026).
/**
 * @param {string} kind
 * @returns {string}
 */
export const kindTab = (kind) => (kind === 'effect-card' ? 'card' : kind);

/** @type {Record<string, (a: Offer, b: Offer) => number>} */
const ORDERS = {
  ends: (a, b) => a.endsAt - b.endsAt || a.id - b.id,
  cheap: (a, b) => piecePrice(a) - piecePrice(b) || a.endsAt - b.endsAt || a.id - b.id,
  dear: (a, b) => piecePrice(b) - piecePrice(a) || a.endsAt - b.endsAt || a.id - b.id,
  // The offers' ids grow as they are put up, so the highest is the newest.
  new: (a, b) => b.id - a.id,
  high: (a, b) => (b.item?.level ?? 0) - (a.item?.level ?? 0) || a.endsAt - b.endsAt || a.id - b.id,
  low: (a, b) => (a.item?.level ?? 0) - (b.item?.level ?? 0) || a.endsAt - b.endsAt || a.id - b.id,
  best: (a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity) || a.endsAt - b.endsAt || a.id - b.id || 0,
};

// The highest Tier first, by the class level an item's base asks for, which
// every Tier has its own of; within one the highest level first.
/**
 * @param {Content} content
 * @returns {(a: Offer, b: Offer) => number}
 */
const byTier = (content) => {
  /** @param {Offer} offer */
  const classLevel = ({ item }) => (item?.base && content.basesById[item.base] ? baseClassLevel(item.base, content) : 0);
  return (a, b) => classLevel(b) - classLevel(a) || ORDERS.high(a, b);
};

// The offers (`offers`: { id, kind, key, count, item: { base, slot, rarity,
// level } of an item, startPrice, buyNow, bid, endsAt, myBid, and piecePrice
// and listed of one sold by the piece }, the character's own
// left out) the search `asked` shows, for the character and its companions
// (`team`, as wearersOf). Each choice that does not fit what is there gives
// way: an unknown show, kind, class or person, a rarity or a category with
// nothing in it (as the category chips did, 2.11.2026), an unknown order.
// Over a list of items, the Tier too (offerTier; a player's remark passed on
// by the author, 12.11.2026: "żeby szybciej znaleźć przedmiot odpowiedni
// dla poziomu naszej postaci"), and how an offer is sold (offerWay), giving
// way the same. Over a list of items also their level: `level` "mine" for
// what the character can wear of about its level (levelsNear; of a class
// chosen, what that class can), or `from` and `to`; these stay as asked, also
// with nothing left, so a list never shows other levels than it says.
// The Targowisko's own screens (22.12.2026) ask for one `slot`, and under "Dla
// mnie" for a `fit`: "better" the items that make the one they are looked at
// for stronger (`change` of an offer, counted by the server for what it can
// wear), "near" those and what else is about its level (levelsNear).
// `limit` offers at most, `browse.page` without one, never past
// `browse.most`. Returns `view`, the search as it was made; `counts`, how
// many each choice holds where it stands (`shows` over all the offers,
// `people` the items each of the team can put on now, `kinds` and
// `classes` under "Wszystko", `near` for "Na mój poziom", `ways` but under "Licytuję", `tiers` over
// items, `rarities` and `categories` under the choices before them);
// `found`, how many it shows in all; `ids`, the offers of the page in their
// order; `wearers`, who can put each item of the page on; `near`, the levels
// of "Na mój poziom".
/**
 * @param {Offer[]} offers
 * @param {any} asked the search as the request asks it, unchecked
 * @param {Team} team
 * @param {Content} content
 */
export function browseOffers(offers, asked, team, content) {
  const { page, most } = tuning(content).browse;
  const items = offers.filter((offer) => offer.kind === 'item' && offer.item);
  const wearers = new Map(items.map((offer) => [offer.id, wearersOf(offer.item, team, content)]));
  /**
   * @param {Offer} offer
   * @param {string} who
   */
  const wears = (offer, who) => wearers.get(offer.id)?.includes(who) ?? false;
  const bidding = offers.filter((offer) => offer.myBid !== null && offer.myBid !== undefined);
  const people = Object.fromEntries(['me', ...(team.companions ?? []).map((companion) => companion.id)].map((who) => [who, items.filter((offer) => wears(offer, who)).length]));
  /** @type {Record<string, any>} */
  const counts = { shows: { all: offers.length, 'for-me': people.me, bidding: bidding.length }, people };
  const show = OFFER_SHOWS.includes(asked?.show) ? asked.show : 'all';
  /** @type {{ show: string, kind: string, classId: string | null, who: string | null, slot: string | null, fit: string | null, way: string | null, level: string | null, from: number | null, to: number | null, tier: string | null, rarity: string | null, category: string, sort: string, limit?: number }} */
  const view = { show, kind: 'any', classId: null, who: null, slot: null, fit: null, way: null, level: null, from: null, to: null, tier: null, rarity: null, category: 'all', sort: OFFER_SORTS.includes(asked?.sort) ? asked.sort : 'ends' };
  /** @type {Offer[]} */
  let shown;
  if (show === 'for-me') {
    view.kind = 'item';
    view.who = Object.hasOwn(people, asked?.who ?? '') ? asked.who : 'me';
    shown = items.filter((offer) => wears(offer, /** @type {string} */ (view.who)));
  } else if (show === 'bidding') {
    shown = bidding;
  } else {
    counts.kinds = {
      ...Object.fromEntries(
        tuning(content)
          .kinds.filter((/** @type {string} */ kind) => kindTab(kind) === kind)
          .map((/** @type {string} */ kind) => [kind, 0]),
      ),
      ...tally(offers, (offer) => kindTab(offer.kind)),
    };
    if (Object.hasOwn(counts.kinds, asked?.kind ?? '')) view.kind = asked.kind;
    shown = view.kind === 'any' ? offers : offers.filter((offer) => kindTab(offer.kind) === view.kind);
    if (view.kind === 'item') {
      counts.classes = Object.fromEntries(content.classes.map((/** @type {Record<string, any>} */ cls) => [cls.id, shown.filter((offer) => offer.item && canUse(offer.item.base, cls.id, content)).length]));
      if (Object.hasOwn(counts.classes, asked?.classId ?? '')) {
        view.classId = asked.classId;
        shown = shown.filter((offer) => offer.item && canUse(offer.item.base, /** @type {string} */ (view.classId), content));
      }
    }
  }
  const near = levelsNear(team, content);
  if (view.kind === 'item') {
    if (content.slotsById[asked?.slot] && !content.slotsById[asked.slot].locked) {
      view.slot = asked.slot;
      shown = shown.filter((offer) => offer.item?.slot === view.slot);
    }
    /** @param {Offer} offer */
    const better = (offer) => (offer.change ?? 0) > 0;
    counts.all = shown.length;
    counts.better = shown.filter(better).length;
    if (show === 'for-me' && ['better', 'near'].includes(asked?.fit)) {
      view.fit = asked.fit;
      shown = shown.filter((offer) => better(offer) || (view.fit === 'near' && (offer.item?.level ?? 1) >= near.from && (offer.item?.level ?? 1) <= near.to));
    }
    /**
     * @param {Offer} offer
     * @param {number | null} from
     * @param {number | null} to
     */
    const within = (offer, from, to) => (offer.item?.level ?? 1) >= (from ?? 1) && (offer.item?.level ?? 1) <= (to ?? Infinity);
    // In "Dla mnie" the list holds only what its wearer can put on already.
    /** @param {Offer} offer */
    const fits = (offer) => within(offer, near.from, near.to) && (show === 'for-me' || (view.classId ? canUse(offer.item?.base, view.classId, content, team.classLevel) : wears(offer, 'me')));
    const mine = shown.filter(fits);
    counts.near = mine.length;
    /** @param {unknown} value */
    const asLevel = (value) => (Number.isInteger(value) && Number(value) >= 1 ? Number(value) : null);
    if (asked?.level === 'mine') {
      view.level = 'mine';
      shown = mine;
    } else {
      const [from, to] = [asLevel(asked?.from), asLevel(asked?.to)];
      // The two the other way round mean the same.
      [view.from, view.to] = from !== null && to !== null && from > to ? [to, from] : [from, to];
      if (from !== null || to !== null) shown = shown.filter((offer) => within(offer, view.from, view.to));
    }
  } else if (ITEM_SORTS.includes(view.sort)) view.sort = 'ends';
  if (show !== 'bidding') {
    counts.ways = tally(shown, offerWay);
    if (counts.ways[asked?.way] > 0) {
      view.way = asked.way;
      shown = shown.filter((offer) => offerWay(offer) === view.way);
    }
  }
  if (view.kind === 'item') {
    counts.tiers = tally(shown, (offer) => offerTier(offer, content));
    if (counts.tiers[asked?.tier] > 0) {
      view.tier = asked.tier;
      shown = shown.filter((offer) => offerTier(offer, content) === view.tier);
    }
  }
  counts.rarities = tally(shown, (offer) => goodsRarity(offer, content));
  if (counts.rarities[asked?.rarity] > 0) {
    view.rarity = asked.rarity;
    shown = shown.filter((offer) => goodsRarity(offer, content) === view.rarity);
  }
  // The category chips stand over a list of items, or one that mixes kinds.
  if (view.kind === 'item' || view.kind === 'any') {
    counts.categories = tally(shown, offerCategory);
    if (counts.categories[asked?.category] > 0) {
      view.category = asked.category;
      shown = shown.filter((offer) => offerCategory(offer) === view.category);
    }
  }
  const limit = Number.isInteger(asked?.limit) && asked.limit > 0 ? Math.min(asked.limit, most) : page;
  view.limit = limit;
  const ids = [...shown].sort(view.sort === 'tier' ? byTier(content) : ORDERS[view.sort]).slice(0, limit).map((offer) => offer.id);
  // All the items the one shopping can put on now, whatever the search
  // shows (`fits`): what the server counts the changes of Moc for.
  const shopping = Object.hasOwn(people, asked?.who ?? '') ? asked.who : 'me';
  const fits = items.filter((offer) => wears(offer, shopping)).map((offer) => offer.id);
  return { view, counts, near, fits, found: shown.length, ids, wearers: Object.fromEntries(ids.filter((id) => wearers.has(id)).map((id) => [id, wearers.get(id)])) };
}
