// @ts-check
// The Osada (data/settlement.json), part I: the reputation with the
// brotherhoods and the relation with the residents, the Tablica zleceń, the
// Zaklinaczka's reforging of an affix and the Pustelnik's resets. Reputation
// never falls with time (the design document).
//
// Stored state: reputation { herbalists: 120 } and relations
// { headman: 14 } by id; the board, three slots of an order each or of the
// moment the next one comes (`readyAt`), this week's big order, and the
// count of orders delivered (`delivered`) for the Punkty Systemu of every
// third one. Orders are drawn from a seed of the character and the slot's
// turn, so a slot always gets the same order; the server gives the time
// and the seed.

import { knownPotions, potionPrice } from './brewing.js';
import { knownDishes } from './cooking.js';
import { heldOfRarity, knownStack, materialPrice, parseStack, piecesOfRarity, stackKey } from './crafting.js';
import { knownCrops } from './farming.js';
import { fireBuilding, fireTrade } from './fire.js';
import { knownFish } from './fishing.js';
import { affixShare, affixValue, imbuable, sellPrice, statKey } from './items.js';
import { easyPlace } from './hunt.js';
import { jewelCost, knownJewelPatterns } from './jewelcraft.js';
import { knownMinerals } from './mining.js';
import { knownHerbs, professionOpen, professionState } from './professions.js';
import { overlayTexts } from './overlay.js';
import { laterPeriod, questPeriod, samePeriod } from './quests.js';
import { createRng } from './rng.js';
import { exploringHourGold } from './pvp-arena.js';
import { timePointPrice } from './time-chamber.js';
import { partPrice, shopBuilding } from './shop.js';
import { countedForm, decimalText, say, word } from './text.js';
import { areaUnlocked } from './unlocks.js';
import { craftCost, knownPatterns } from './workshop.js';
import { weekCount, weekFactor, weekGains } from './weeks.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as the engine takes it. */
/** @typedef {Record<string, any>} Item An item as the gear keeps it. */
/** @typedef {{ minLevel: number } & Record<string, any>} Area An inner region (content.areas). */
/** @typedef {import('./rng.js').Rng} Rng */

/**
 * @param {string} rarityId
 * @param {Content} content
 */
const rarityIndex = (rarityId, content) => content.rarities.findIndex((/** @type {Record<string, any>} */ rarity) => rarity.id === rarityId);

// The standing at `points`: the last one reached, its place among the
// standings, the next one (null at the top) and the points still to it.
/**
 * @param {number} points
 * @param {Content} content
 */
export function standingOf(points, content) {
  /** @type {any[]} */
  const standings = content.settlement.standings;
  const index = standings.findLastIndex((/** @type {Record<string, any>} */ standing) => standing.points <= points);
  const next = standings[index + 1] ?? null;
  return { ...standings[index], index, next, toNext: next ? next.points - points : 0 };
}

// A character's points with each Bractwo, by its id: those of the relation
// with the resident who speaks for it (`resident` of the brotherhoods; the
// author, 25.12.2026: „wszystkie relacje będą opierały się na relacjach z
// mieszkańcami”). The Bractwa's perks and rewards go by them.
/**
 * @param {Record<string, number> | null | undefined} relations
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const guildPoints = (relations, content) =>
  Object.fromEntries(content.settlement.brotherhoods.map((/** @type {{ id: string, resident: string }} */ { id, resident }) => [id, relations?.[resident] ?? 0]));

// The relations with the residents, where the four who speak for a Bractwo are
// at least as high as what the character had with it before 0.8.85
// (`reputation`, by the Bractwo), when each had a reputation of its own.
// Nothing adds to that any more, so read so every time it changes nothing
// twice, and nobody loses a standing.
/**
 * @param {Record<string, number> | null | undefined} relations
 * @param {Record<string, number> | null | undefined} reputation
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function relationsWith(relations, reputation, content) {
  /** @type {Record<string, number>} */
  const all = { ...relations };
  for (const { id, resident } of content.settlement.brotherhoods) {
    const points = reputation?.[id] ?? 0;
    if (points > (all[resident] ?? 0)) all[resident] = points;
  }
  return all;
}

// The Osada's data with the Bractwa module laid in (#366, BROTHERHOODS): the
// words that are true only with it (`words`, at the places they stand in the
// Osada's data, as a translation; overlay.js) and the wanted posters' words of
// the creatures' trophies (#343, trophies.wantedTexts). Without a module, the
// data as it is.
/**
 * @param {Record<string, any>} settlement
 * @returns {Record<string, any>}
 */
export function withBrotherhoodsModule(settlement) {
  const { words, trophies } = settlement.brotherhoodsModule ?? {};
  return withTrophyWords(words ? overlayTexts(settlement, words) : settlement, trophies);
}

// The Osada's data with the wanted posters' words of the creatures' trophies
// (`trophies`, the module's, with `own` in place of some of them where the
// trophies come with the Chata: house.json, posters).
/**
 * @param {Record<string, any>} settlement
 * @param {Record<string, any> | undefined} trophies
 * @param {Record<string, string>} [own]
 * @returns {Record<string, any>}
 */
export const withTrophyWords = (settlement, trophies, own = {}) =>
  settlement.wanted && trophies?.wantedTexts ? { ...settlement, wanted: { ...settlement.wanted, texts: { ...settlement.wanted.texts, ...trophies.wantedTexts, ...own } } } : settlement;

// What a brotherhood's standing at `index` gives, in the words of the
// Osada's panel (brotherhoodsPanel.perks): the Kuźnia's discount for the
// Bractwo Kowali, the offers kept on the Targowisko for the Kompania
// Kupców, the perks of brotherhoodPerks, and for a brotherhood that posts
// orders, quality orders for materials and special orders from their
// standings.
/**
 * @param {Record<string, any>} brotherhood
 * @param {number} index
 * @param {Content} content
 */
export function brotherhoodPerks(brotherhood, index, content) {
  const { forge, market, orders, standings, brotherhoodsPanel } = content.settlement;
  const words = brotherhoodsPanel.perks;
  const fill = (/** @type {string} */ text, /** @type {Record<string, any>} */ vars) => text.replace(/\{(\w+)\}/g, (/** @type {string} */ _, /** @type {string} */ name) => String(vars[name] ?? ''));
  const from = (/** @type {string} */ id) => content.settlement.standings.findIndex((/** @type {Record<string, any>} */ standing) => standing.id === id);
  const perks = [];
  if (forge?.brotherhood === brotherhood.id) {
    const discount = forge.discount[Math.min(index, forge.discount.length - 1)];
    if (discount > 0) perks.push(fill(words.forge, { discount: Math.round(discount * 100) }));
  }
  // One offer more a standing (market.js, offerLimit).
  if (market?.brotherhood === brotherhood.id) perks.push(fill(words.market, { offers: market.offers + Math.min(index, standings.length - 1) }));
  // The perks of the answers 589–593 (brotherhoodPerks in the data), each
  // only where its number differs from the one without the brotherhood,
  // before the orders'.
  for (const [id, perk] of perkEntries(content)) {
    if (perk.brotherhood !== brotherhood.id) continue;
    const value = perkAt(perk, index);
    if (value === perkAt(perk, 0)) continue;
    perks.push(fill(words[id], { value: shownPerk(id, value, content), fights: plural(value, 'walkę', 'walki', 'walk', content), items: plural(value, 'przedmiot', 'przedmioty', 'przedmiotów', content) }));
  }
  if (brotherhood.goods.includes('material') && index >= from(orders.quality.from)) perks.push(words.quality);
  if (brotherhood.goods.length > 0 && index >= from(orders.special.from)) perks.push(words.special);
  return perks;
}

// The perks of the brotherhoods' standings (data/settlement.json
// brotherhoodPerks, the author's 589–593), without the data's own note.
/**
 * @param {Content} content
 */
const perkEntries = (content) => Object.entries(content.settlement.brotherhoodPerks ?? {}).filter(([id]) => id !== '$comment');
/**
 * @param {Record<string, any>} perk
 * @param {number} index
 */
const perkAt = (perk, index) => perk.byStanding[Math.min(index, perk.byStanding.length - 1)];

// A perk's number as the panel says it: shares in whole percents (the
// Targowisko's fee to a tenth, "4,5" in Polish, "4.5" in English), counts
// as they are.
/**
 * @param {string} id
 * @param {number} value
 * @param {Content} content
 */
function shownPerk(id, value, content) {
  if (id === 'marketFee') return decimalText(Math.round(value * 1000) / 10, content);
  if (id === 'potionFights' || id === 'wandererItems' || id === 'auctionHours') return String(value);
  return String(Math.round(value * 100));
}

// A noun after a count, in the content's language: in Polish its form of
// one, two to four (not 12 to 14), five and more (countedForm); in English
// one or the other of its two, the English of the three Polish forms as
// one key ("walkę|walki|walk": "fight|fights", word()), as the page's
// plural() takes them.
/**
 * @param {number} count
 * @param {string} one
 * @param {string} few
 * @param {string} many
 * @param {Content} content
 */
function plural(count, one, few, many, content) {
  const key = [one, few, many].join('|');
  const english = word(content, key);
  if (english === key) return countedForm(count, [one, few, many]);
  const [single, other = single] = english.split('|');
  return count === 1 ? single : other;
}

// A perk of a brotherhood's standing (brotherhoodPerks in the data, the
// author's 589–593): its number at the standing the character has with
// that brotherhood, by the Osada's reputation (settlement.reputation). An
// unknown perk is 0.
/**
 * @param {string} perkId
 * @param {Record<string, number>} reputation
 * @param {Content} content
 */
export function brotherhoodPerk(perkId, reputation, content) {
  const perk = content.settlement.brotherhoodPerks?.[perkId];
  if (!perk || perkId === '$comment') return 0;
  return perkAt(perk, standingOf(reputation?.[perk.brotherhood] ?? 0, content).index);
}

// Whether a brotherhood's standing has reached the one of `standingId`.
/**
 * @param {number} points
 * @param {string} standingId
 * @param {Content} content
 */
const reached = (points, standingId, content) =>
  standingOf(points, content).index >= content.settlement.standings.findIndex((/** @type {Record<string, any>} */ standing) => standing.id === standingId);

// The brotherhood that orders a kind of goods.
/**
 * @param {string} kind
 * @param {Content} content
 */
const brotherhoodOf = (kind, content) => content.settlement.brotherhoods.find((/** @type {Record<string, any>} */ brotherhood) => brotherhood.goods.includes(kind));

// What a Warsztat's item of a pattern costs to make at `level` at the
// cheapest: its common parts at the Lada złomiarza's top level and its
// resources at the fire spirit's.
/**
 * @param {string} baseId
 * @param {number} level
 * @param {Content} content
 */
export function craftBuyCost(baseId, level, content) {
  const { parts, resources } = craftCost(content.basesById[baseId], 'common', 1, level, content);
  const partGold = Object.entries(parts).reduce((sum, [partId, count]) => sum + count * partPrice(partId, /** @type {Record<string, any>} */ (shopBuilding(content)).maxLevel, content), 0);
  const resourceGold = Object.values(resources).reduce((sum, count) => sum + count, 0) * /** @type {Record<string, any>} */ (fireTrade(/** @type {Record<string, any>} */ (fireBuilding(content)).maxLevel, content)).unitGold;
  return partGold + resourceGold;
}

// What one piece of a good fetches on the market: the scrapper's price of a
// herb, a potion and a material, and the board's own prices of the camp's
// resources and of the parts, which the fire spirit and the Lada złomiarza
// sell for more. A Warsztat's item (`craft`, by its pattern) is priced at
// what making it at `level` costs at the cheapest, so an order pays below
// that and never for buying what it takes.
/**
 * @param {Record<string, any>} options
 * @param {Content} content
 * @param {number} [level]
 */
export function goodPrice({ kind, key }, content, level = 1) {
  const { orders } = content.settlement;
  if (kind === 'herb') return content.herbsById[key].price;
  if (kind === 'potion') return potionPrice(content.potionsById[key], content);
  if (kind === 'material') return materialPrice(parseStack(key).rarityId, content);
  if (kind === 'resource') return orders.resourceGold;
  if (kind === 'craft') return craftBuyCost(key, level, content);
  // The other Professions' goods (#459): a fish's, a crop's and a dish's
  // price in the Spiżarnia, a mineral's own, and a jewel at what its gem
  // and ore cost at the commonest rarity.
  if (kind === 'fish' || kind === 'crop' || kind === 'dish') return content.pantryById[key].price;
  if (kind === 'mineral') return content.mineralsById[key].price;
  if (kind === 'jewel') return jewelBuyCost(key, level, content);
  return orders.partGold * content.raritiesById[content.partsById[key].rarity].sell;
}

// What the gem and the ore of a common jewel of a pattern at `level` cost
// (#459), as a Warsztat's item is priced at its parts (craftBuyCost).
/**
 * @param {string} baseId
 * @param {number} level
 * @param {Content} content
 */
export function jewelBuyCost(baseId, level, content) {
  const cost = jewelCost(content.basesById[baseId], 'common', 1, content, level);
  return Object.entries(cost).reduce((sum, [mineralId, count]) => sum + content.mineralsById[mineralId].price * count, 0);
}

// What the scrapper pays for a common Warsztat's item of a pattern at `level`.
/**
 * @param {number} level
 * @param {Content} content
 */
export const craftSellPrice = (level, content) => sellPrice({ level, rarity: 'common' }, content);

// An order for any creatures' materials of a rarity, keyed "any:rare" (the
// author: "Powinno być prędzej oddaj 32 materiały pospolite/ileś
// rzadkich/unikalnych"): since #295 the universal material of that rarity
// (up to it any creature's material of that rarity but an elite's or a
// champion's trophy).
const ANY = 'any';
/**
 * @param {string} rarityId
 */
export const anyMaterialKey = (rarityId) => stackKey(ANY, rarityId);
/**
 * @param {Record<string, any>} options
 */
export const isAnyMaterial = ({ kind, key }) => kind === 'material' && parseStack(key).materialId === ANY;

// The goods of the Profesje, in the orders' order: the work of the content that gives
// each kind, and which of them a level of its profession knows, as its screen shows them.
/** @type {[string, string, (level: number, content: Content) => Record<string, any>[]][]} */
const PROFESSION_GOODS = [
  ['herb', 'gathering', knownHerbs],
  ['potion', 'brewing', knownPotions],
  // The other Professions (#459; the author, 18.12.2026: „zlecenia na
  // tablicy zlecen musza tez obejmować inne Profesje jak Gotowanie czy
  // Rybołówstwo bo sie powtarzaja mocno te zlecenia”).
  ['fish', 'fishing', knownFish],
  ['crop', 'farming', knownCrops],
  ['dish', 'cooking', knownDishes],
  ['mineral', 'mining', knownMinerals],
];

// What the character's own Profesje already get or make: of each profession open to it,
// the goods its level knows. An order asks for these (question 89 A), and since
// 28.12.2026 one may ask its guild for them alone (src/server/guild-requests.js).
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ kind: string, key: string }[]}
 */
export const professionGoods = ({ level, professions }, content) =>
  PROFESSION_GOODS.flatMap(([kind, work, known]) => {
    const id = content[work]?.profession;
    if (!id || !professionOpen(content.professionsById[id], level, content)) return [];
    return known(professionState(professions, id).level, content).map((good) => ({ kind, key: good.id }));
  });

// The profession a kind of goods comes from, null for one of none (a material, a scroll).
/**
 * @param {string} kind
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export function professionOfGoods(kind, content) {
  const work = PROFESSION_GOODS.find(([one]) => one === kind)?.[1];
  return work ? content.professionsById[content[work].profession] : null;
}

// The goods an order may ask for: only what the character can already get
// (question 89 A): what its Profesje know, minerals up to mineralTop, any
// materials of each
// species rarity of the ordinary creatures it has met (only the rarities
// anyMaterial names), the camp's resources and the parts up to the board's
// partRarity.
/**
 * @param {Character} character
 * @param {Content} content
 */
export function orderGoods(character, content) {
  const open = (/** @type {Record<string, any>} */ profession) => profession && professionOpen(content.professionsById[profession.profession], character.level, content);
  const top = rarityIndex(content.settlement.orders.mineralTop, content);
  const goods = professionGoods(character, content).filter(({ kind, key }) => {
    const rarity = kind === 'mineral' && content.mineralsById[key].rarity;
    return !rarity || rarityIndex(rarity, content) <= top;
  });
  // The author: "Te zlecenie powinny być losowane dla danej postaci na dany
  // poziom, powinno ich być albo dużo albo ogólne (raczej ogólne)".
  const met = new Set();
  for (const monsterId of character.met ?? []) {
    const monster = content.monstersById[monsterId];
    const material = content.materialsByMonster[monsterId];
    if (material && monster && !monster.elite && !monster.champion) met.add(material.rarity);
  }
  for (const rarity of content.rarities) {
    if (met.has(rarity.id) && content.settlement.orders.anyMaterial[rarity.id]) goods.push({ kind: 'material', key: anyMaterialKey(rarity.id) });
  }
  // The patterns of Rzemiosło the character knows (question 79 A: the
  // smiths order the Warsztat's items too).
  if (open(content.workshop)) {
    const level = professionState(character.professions, content.workshop.profession).level;
    for (const base of knownPatterns(level, character.patterns ?? [], content)) goods.push({ kind: 'craft', key: base.id });
  }
  // The jeweler's patterns it knows (#459): its jewels made from 0.8.11
  // on (`jewel`, craftJewels in jewelcraft.js).
  if (open(content.jewelcrafting)) {
    const level = professionState(character.professions, content.jewelcrafting.profession).level;
    for (const base of knownJewelPatterns(level, character.patterns ?? [], content)) goods.push({ kind: 'jewel', key: base.id });
  }
  for (const resource of content.resources) goods.push({ kind: 'resource', key: resource.id });
  const partTop = rarityIndex(content.settlement.orders.partRarity, content);
  for (const part of content.parts) if (rarityIndex(part.rarity, content) <= partTop) goods.push({ kind: 'part', key: part.id });
  return goods.filter((good) => brotherhoodOf(good.kind, content));
}

// Materials one rarity higher, for an order of quality, up to the last
// rarity anyMaterial names.
/**
 * @param {string} key
 * @param {Content} content
 */
function finer(key, content) {
  const { materialId, rarityId } = parseStack(key);
  const next = content.rarities[rarityIndex(rarityId, content) + 1];
  return next && content.settlement.orders.anyMaterial[next.id] ? stackKey(materialId, next.id) : key;
}

// The goods an order asks for: its own and, from 26.12.2026 on, those besides
// (`more`; the author on the Tablica: „niech będą bardziej zróżnicowane
// jeszcze i na przykład naprawde drogie wymagajace dwoch czy trzech z
// odkrytych przez gracza rzeczy”), each with its count, and `gold` of its own.
/**
 * @param {Record<string, any>} order
 * @returns {Record<string, any>[]}
 */
export const goodsOf = (order) => [order, ...(order.more ?? [])];

// The sentences an order may carry, as it stands: the week's of several goods
// those of the master who posts it, the day's those of its kind, any other
// those of its first good (orderStories).
/**
 * @param {Record<string, any>} order
 * @param {Content} content
 * @returns {string[]}
 */
export function storiesFor(order, content) {
  const { orders } = content.settlement;
  if (order.daily) return orders.daily.stories[order.kind];
  if (order.weekly && order.more) return orders.weekly.stories[order.brotherhood];
  return orderStories(order.kind, order.key, content);
}

// The sentences an order may carry: its kind's, and for a Warsztat's item
// also those of its slot (craftStories), so a sword is not wanted for
// guards in rags (the author: "Strażnicy palisady chodzą bez uzbrojenia"
// w przypadku Broni).
/**
 * @param {string} kind
 * @param {string} key
 * @param {Content} content
 */
export function orderStories(kind, key, content) {
  const { orders } = content.settlement;
  if (kind !== 'craft') return orders.stories[kind];
  const slot = content.bases.find((/** @type {Record<string, any>} */ base) => base.id === key)?.slot;
  return [...orders.stories.craft, ...orders.craftStories.filter((/** @type {Record<string, any>} */ story) => story.slots.includes(slot)).map((/** @type {Record<string, any>} */ story) => story.text)];
}

// The hours one potion takes to make at the first level of the professions:
// gathering its herbs at their perHour and brewing it.
/**
 * @param {Record<string, any>} potion
 * @param {Content} content
 */
const potionHours = (potion, content) =>
  Object.entries(potion.herbs).reduce((hours, [herbId, count]) => hours + count / content.herbsById[herbId].perHour, 0) + content.brewing.potionMinutes / 60;

// The share of an order's count a good asks for (the author: "przez noc
// popraw zlecenia i dopasuj je sensownie"): a herb as its perHour against
// the quickest herb's, so a slow herb is asked for in as many hours as a
// quick one, not in as many pieces; a potion as the hours of the quickest
// potion against its own; any materials and parts materialStep times fewer
// for each rarity above the first, for about the same gold.
/**
 * @param {Record<string, any>} options
 * @param {Content} content
 */
export function goodShare({ kind, key }, content) {
  const { orders } = content.settlement;
  if (kind === 'herb') return content.herbsById[key].perHour / Math.max(...content.herbs.map((/** @type {Record<string, any>} */ herb) => herb.perHour));
  if (kind === 'potion') return Math.min(...content.potions.map((/** @type {Record<string, any>} */ potion) => potionHours(potion, content))) / potionHours(content.potionsById[key], content);
  if (kind === 'material') return orders.materialStep ** rarityIndex(parseStack(key).rarityId, content);
  if (kind === 'part') return orders.materialStep ** rarityIndex(content.partsById[key].rarity, content);
  // A fish, a crop and a mineral as a herb, against the quickest of their
  // own kind; a dish as a potion, by the hours of its ingredients and its
  // cooking (#459).
  if (kind === 'fish' || kind === 'crop' || kind === 'mineral') {
    const list = /** @type {Record<string, Record<string, any>[]>} */ ({ fish: content.fish, crop: content.crops, mineral: content.minerals })[kind];
    const good = /** @type {Record<string, any>} */ (list.find((one) => one.id === key));
    return good.perHour / Math.max(...list.map((one) => one.perHour));
  }
  if (kind === 'dish') return Math.min(...content.dishes.map((/** @type {Record<string, any>} */ dish) => dishHours(dish, content))) / dishHours(content.dishesById[key], content);
  return 1;
}

// The hours one dish takes at the first level of the professions: gathering
// its ingredients at their perHour (a fish, a crop or a herb) and cooking it.
/**
 * @param {Record<string, any>} dish
 * @param {Content} content
 */
const dishHours = (dish, content) =>
  Object.entries(dish.ingredients).reduce((hours, [id, count]) => hours + count / (content.pantryById[id] ?? content.herbsById[id]).perHour, 0) + content.cooking.dishMinutes / 60;

// The hours one piece of a good takes at the first level of its profession: an
// herb, a fish, a crop and a mineral at their perHour, a potion and a dish with
// all that goes into them.
/**
 * @param {{ kind: string, key: string }} good
 * @param {Content} content
 * @returns {number}
 */
export function goodHours({ kind, key }, content) {
  if (kind === 'potion') return potionHours(content.potionsById[key], content);
  if (kind === 'dish') return dishHours(content.dishesById[key], content);
  return 1 / (content.herbsById[key] ?? content.mineralsById[key] ?? content.pantryById[key]).perHour;
}

// The most of a good an order asks for at the character's level, the
// week's or another.
/**
 * @param {Record<string, any>} options
 * @param {number} level
 * @param {boolean} weekly
 * @param {Content} content
 */
export function orderCeiling({ kind, key }, level, weekly, content) {
  const { orders } = content.settlement;
  const tuning = orders.counts[kind];
  const most = (tuning.max + tuning.perTenLevels * Math.floor(level / 10)) * (weekly ? (kind === 'material' ? orders.weekly.materials : orders.weekly.count) : 1);
  return Math.max(1, Math.round(most * goodShare({ kind, key }, content)));
}

// The rules of material and resource orders: 2 since 0.1.33 (the author's
// 584 B and C: materials five times dearer everywhere, resources asked for
// three times as many for the same gold). An order of theirs drawn by older
// rules, or by none (the material orders of 0.1.32 carried `scarce`), is
// drawn anew.
const ORDER_RULES = 2;
const REDRAWN = ['material', 'resource'];

// The gold an order adds for the character's level (#404, the author,
// 17.12.2026: „Nagrody ze zleceń z tablicy zleceń niech też trochę rosną
// wraz z poziomem postaci”): the gold of as many hours of exploring at that
// level (exploringHourGold) as the order pays for (`hours`, orderHours). It
// is paid for the order, not for its pieces, so the residents' prices, kept
// above the most anyone pays for a piece (buyCeiling, market.js), stay as
// they were. From 26.12.2026 (3546, the author: „trzeba wymyślić dodatkowe
// źródło zarobkowania dla ludzi”) an hour for an order of one good where it
// had been six minutes, three for one of two goods, and forty for the week's
// of three.
/**
 * @param {number} level
 * @param {number} hours
 * @param {Content} content
 */
export const orderLevelGold = (level, hours, content) => Math.round(hours * exploringHourGold(level, content));

// The hours of exploring an order pays for: the week's by how many of its
// goods the character knew enough for, those of one good as before by
// weekly.reward.
/**
 * @param {number} goods
 * @param {boolean} weekly
 * @param {Content} content
 */
export function orderHours(goods, weekly, content) {
  const { orders } = content.settlement;
  if (weekly) return goods > 1 ? (orders.weekly.hours * goods) / orders.weekly.goods : orders.levelReward * orders.weekly.reward;
  return goods > 1 ? orders.pair.hours : orders.levelReward;
}

// An order hung before the pay rose (no `hours` on it, for six minutes of
// exploring) pays as much more as an order of one good does now.
const HOURS_BEFORE = 0.1;
/**
 * @param {Record<string, any>} order
 * @param {Content} content
 */
function raised(order, content) {
  if (order.hours || !order.levelGold) return order;
  const share = content.settlement.orders.levelReward / HOURS_BEFORE;
  const levelGold = Math.round(order.levelGold * share);
  return { ...order, gold: order.gold - order.levelGold + levelGold, levelGold, hours: HOURS_BEFORE * share };
}

// An order drawn from `seed`: a brotherhood, each as likely as another, so
// each one's reputation grows at the same pace; one of its kinds of goods;
// a good of that kind; the count for the character's level and the good's
// share (goodShare), the gold (`pay` times the market price, and the
// level's reward besides, orderLevelGold) and the
// reputation, a quality one from the brotherhood's quality standing on
// (question 90 A), and one sentence of the one who orders (question 94 A).
// From 26.12.2026 on every third order (pair.chance) asks for two goods of the
// brotherhood, of two kinds where it has them, for more gold and twice the
// reputation, and the week's big one (`weekly`) for three of any kinds the
// character knows, posted by any of the four brotherhoods, the merchants
// too, who order nothing by themselves. `avoid`, the order a die draws anew
// (rerollOrder): never its goods again, nor its finer materials of quality,
// while the character can be asked for anything else. `inPlaceOf`, the order it
// may be exchanged for (orderSwaps): as many goods as that one asks for, and
// special only when that one is, of the `kinds` of goods it does not ask for.
/**
 * @param {{ character: Character, reputation?: Record<string, number>, seed: string, weekly?: boolean, avoid?: Record<string, any> | null, kinds?: string[] | null, inPlaceOf?: Record<string, any> | null, extra?: boolean }} options
 * @param {Content} content
 */
export function drawOrder({ character, reputation = {}, seed, weekly = false, avoid = null, kinds = null, inPlaceOf = null, extra = false }, content) {
  const { orders } = content.settlement;
  const rng = createRng(seed);
  const all = orderGoods(character, content);
  const old = avoid ? goodsOf(avoid) : [];
  /** @typedef {{ kind: string, key: string }} Good */
  const among = (/** @type {Good} */ good, /** @type {Record<string, any>[]} */ list) => list.some((one) => one.kind === good.kind && one.key === good.key);
  const others = all.filter((good) => !among(good, old));
  const open = others.length > 0 ? others : all;
  const goods = kinds ? open.filter((good) => kinds.includes(good.kind)) : open;
  if (goods.length === 0) return null;
  const big = weekly && new Set(goods.map((good) => good.kind)).size > 1;
  const ofBrotherhood = (/** @type {Record<string, any>} */ one) => (one.goods.length === 0 && big ? goods : goods.filter((good) => one.goods.includes(good.kind)));
  const brotherhood = rng.pick(content.settlement.brotherhoods.filter((/** @type {Record<string, any>} */ one) => ofBrotherhood(one).length > 0));
  const own = ofBrotherhood(brotherhood);
  const pick = (/** @type {Good[]} */ list) => {
    const kind = rng.pick([...new Set(list.map((good) => good.kind))]);
    return rng.pick(list.filter((good) => good.kind === kind));
  };
  const chosen = [pick(own)];
  const many = inPlaceOf ? goodsOf(inPlaceOf).length : weekly ? orders.weekly.goods : rng.chance(orders.pair.chance) ? 2 : 1;
  while (chosen.length < many) {
    const left = (weekly ? goods : own).filter((good) => !among(good, chosen));
    const fresh = left.filter((good) => !chosen.some((one) => one.kind === good.kind));
    if (left.length === 0) break;
    chosen.push(pick(fresh.length > 0 ? fresh : left));
  }
  const several = chosen.length > 1;
  const standing = reputation[brotherhood.id] ?? 0;
  let quality = false;
  const asked = chosen.map(({ kind, key: first }, index) => {
    const tuning = orders.counts[kind];
    let count = rng.int(tuning.min, tuning.max) + tuning.perTenLevels * Math.floor(character.level / 10);
    let key = first;
    if (index === 0 && kind === 'material' && !inPlaceOf && reached(standing, orders.quality.from, content) && rng.chance(orders.quality.chance)) {
      const better = finer(key, content);
      if (better !== key && !among({ kind, key: better }, [...old, ...chosen])) {
        key = better;
        quality = true;
      }
    }
    // Three times an ordinary order of each of the week's goods, twice of what
    // is made in the Warsztat or by the jeweler, and more of materials, of
    // which an ordinary one asks for a few (the author, 25.12.2026, of the
    // week's order: „powinny być jednak większe trochę”).
    if (weekly) count *= kind === 'material' ? orders.weekly.materials : !several ? orders.weekly.count : kind === 'craft' || kind === 'jewel' ? orders.weekly.made : orders.weekly.each;
    count = Math.max(1, Math.round(count * goodShare({ kind, key }, content)));
    // A material pays the same for a piece in every order, the week's and a
    // quality one too (the author, 4.11.2026: "Bez sensu ze zlecenia w osadzie
    // czasem chca tylko 30 kamienia, a jednoczesnie 8 czy 17 różnych
    // materialow z niskim wynagrodzeniem" and "a jednocześnie istnieje
    // Garbarnia więc trzeba z tym uważać"): the Garbarnia and Gościwit sell
    // above the most anyone pays (buyCeiling), so a piece paid more in one
    // order would raise their prices. A quality order gives more reputation.
    const rate = weekly && kind !== 'material' ? orders.weekly.reward / orders.weekly.count : 1;
    return {
      kind,
      key,
      count,
      gold: Math.max(1, Math.round(count * goodPrice({ kind, key }, content, character.level) * orders.pay[kind] * rate)),
      // The rules an order of materials or resources was drawn by, so one
      // drawn before is drawn anew (ORDER_RULES).
      ...(REDRAWN.includes(kind) && { rules: ORDER_RULES }),
      // The level a Warsztat's order pays for its items at, the character's,
      // so only items from it up count (3.12.2026: an item may be made at a
      // lower level, for less; craftLevels in workshop.js).
      ...((kind === 'craft' || kind === 'jewel') && { level: character.level }),
    };
  });
  const [own1, ...more] = asked;
  const hours = orderHours(chosen.length, weekly, content);
  const levelGold = orderLevelGold(character.level, hours, content);
  // From the special standing a brotherhood's order may be special
  // (question 82): more reputation and Punkty Systemu for the same goods
  // and gold, so it never pays for buying them.
  const special = inPlaceOf ? inPlaceOf.special === true : !weekly && !extra && reached(standing, orders.special.from, content) && rng.chance(orders.special.chance);
  const order = {
    ...own1,
    ...(more.length > 0 && { more }),
    brotherhood: brotherhood.id,
    gold: asked.reduce((sum, good) => sum + good.gold, 0) + levelGold,
    // The level's reward within the gold (#404), kept apart so the
    // scrapper's floor (orderGold) never swallows it.
    levelGold,
    hours,
    reputation: (weekly ? orders.weekly.reputation : orders.reputation * (special ? orders.special.reputation : 1) * (several ? orders.pair.reputation : 1)) * (quality ? orders.quality.reputation : 1),
    ...(weekly && { weekly: true }),
    ...(special && { special: true }),
    ...(extra && { extra: true }),
  };
  return { ...order, story: rng.pick(storiesFor(order, content)) };
}

// The order of the day (3546, the author, 25.12.2026: „trzeba wymyślić
// dodatkowe źródło zarobkowania dla ludzi, ale nieskomplikowane”): once a
// day the sołtys buys a pile of what everybody has too much of, common
// materials, offcuts, straps or what the camp is built of, for the gold of
// daily.hours of exploring at the character's level. It asks for something
// the character holds enough of already (`stocks`, settlementGoods on the
// server), whichever the day's draw falls on, and with nothing enough for
// what it is nearest to having. It pays for no Punkty Systemu.
/**
 * @param {{ character: Character, stocks?: Record<string, any> | null, seed: string }} options
 * @param {Content} content
 */
export function drawDaily({ character, stocks = null, seed }, content) {
  const { daily, reputation } = content.settlement.orders;
  const rng = createRng(seed);
  /** @type {{ kind: string, key: string, count: number }[]} */
  const asked = daily.goods.map((/** @type {Record<string, any>} */ good) => ({
    kind: good.kind,
    key: good.rarity ? anyMaterialKey(good.rarity) : good.key,
    count: Math.max(1, Math.round(good.base + good.perLevel * character.level)),
  }));
  const share = (/** @type {{ kind: string, key: string, count: number }} */ good) => (stocks ? goodStock(good, stocks, content) / good.count : 1);
  const enough = asked.filter((good) => share(good) >= 1);
  const good = enough.length > 0 ? rng.pick(enough) : asked.reduce((best, one) => (share(one) > share(best) ? one : best));
  const gold = orderLevelGold(character.level, daily.hours, content);
  const order = { ...good, brotherhood: /** @type {Record<string, any>} */ (brotherhoodOf(good.kind, content)).id, gold, levelGold: gold, hours: daily.hours, reputation, daily: true };
  return { ...order, story: rng.pick(storiesFor(order, content)) };
}

// What the privileges of the brotherhoods' oak (Teren Bractw, 3369) change
// on the board: `more` slots and `weeklyMore` orders of the week, whose
// orders (`extra`) give everything but Punkty Systemu, how many others an
// order may be exchanged for (`swaps`, orderSwaps), and `smaller`, the share
// of herbs, crops and potions an order asks for, for the same gold.
/** @typedef {{ more?: number, weeklyMore?: number, swaps?: number, smaller?: number }} BoardOak */
const SMALLER = ['herb', 'crop', 'potion'];

// An order asking for the smaller count, with the whole one it pays for
// (`full`, orderGold).
/**
 * @param {Record<string, any>} order
 * @param {BoardOak} oak
 */
function lighter(order, { smaller = 0 }) {
  if (smaller === 0) return order;
  const light = (/** @type {Record<string, any>} */ good) => (!good.full && SMALLER.includes(good.kind) ? { ...good, count: Math.ceil(good.count * smaller), full: good.count } : good);
  return { ...light(order), ...(order.more && { more: order.more.map(light) }) };
}

// An empty board: every slot waiting for its first order now.
export const emptyBoard = () => ({ slots: [], weekly: null, daily: null, delivered: 0, turn: 0 });

// How many orders the board can still give before `end`, each handed in the
// moment it comes: a slot's order now, or the one it waits for, then one
// every refillMinutes; the week's big order while not delivered, and the
// day's, today's while not delivered and one for each day begun after (an
// order's term only puts a new one in its place). The narrator's quests ask
// for no more orders than that (questOptions in quests.js).
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {number} end
 * @param {number} now
 * @param {Content} content
 * @param {BoardOak} [oak]
 * @returns {number}
 */
export function ordersBefore(stored, end, now, content, oak = {}) {
  const { orders } = content.settlement;
  const refill = orders.refillMinutes * 60000;
  /** @type {Record<string, any>} */
  const board = { ...emptyBoard(), ...stored };
  let count = 0;
  for (let index = 0; index < orders.open + (oak.more ?? 0); index += 1) {
    const slot = board.slots[index] ?? { readyAt: now };
    const from = slot.order ? now : Math.max(slot.readyAt ?? now, now);
    if (from < end) count += Math.ceil((end - from) / refill);
  }
  const { key } = questPeriod('weekly', now, content);
  for (const field of weeklies(oak)) {
    const week = board[field]?.period === key ? board[field] : null;
    if (!week || (!week.done && week.order)) count += 1;
  }
  const today = questPeriod('daily', now, content);
  if (!(board.daily?.period === today.key && board.daily.done)) count += 1;
  if (end > today.endsAt) count += Math.ceil((end - today.endsAt) / 86400000);
  return count;
}

// How many orders wait on the board at `now`: a slot's order, or the one
// whose moment has come (settleBoard puts it there at the next look). A
// day's quest asks only for orders waiting already, the day's own among
// them, not for those that come later in the day or the week's big order
// (questOptions in quests.js).
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {number} now
 * @param {Content} content
 * @param {BoardOak} [oak]
 * @returns {number}
 */
export function ordersReady(stored, now, content, oak = {}) {
  /** @type {Record<string, any>} */
  const board = { ...emptyBoard(), ...stored };
  let count = 0;
  for (let index = 0; index < content.settlement.orders.open + (oak.more ?? 0); index += 1) {
    const slot = board.slots[index] ?? { readyAt: now };
    if (slot.order || (slot.readyAt ?? now) <= now) count += 1;
  }
  if (!(board.daily?.period === questPeriod('daily', now, content).key && board.daily.done)) count += 1;
  return count;
}

// The board at `now`: each slot without an order gets one once its moment
// has come, and an order left for expireDays after it came goes, with a
// new one in its place at once (question 93: "B, ale terminy tygodniowe").
// The week's big order is this week's (drawn when the week comes, kept
// until delivered, then none until the next week), and the day's the
// narrator's day's in the same way (drawDaily; `stocks`, what the character
// holds, as goodStock reads it). `seed` is the character's.
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {{ character: Character, reputation: Record<string, number>, seed: string, oak?: BoardOak, stocks?: Record<string, any> | null }} options1
 * @param {number} now
 * @param {Content} content
 */
export function settleBoard(stored, { character, reputation, seed, oak = {}, stocks = null }, now, content) {
  const { orders } = content.settlement;
  /** @type {Record<string, any>} */
  const board = { ...emptyBoard(), ...stored };
  const term = orders.expireDays * 86400000;
  let turn = board.turn ?? 0;
  /** @type {Record<string, any>[]} */
  const slots = Array.from({ length: orders.open + (oak.more ?? 0) }, (_, index) => board.slots[index] ?? { readyAt: now });
  const settled = slots.map((first, index) => {
    let slot = first;
    // The terms gone by since an order went, while nobody looked: each
    // would draw an order only for it to go, so the last term's is drawn at
    // once, at its turn, as one by one (the code review: the work grew with
    // the board's age). With nothing to order the slot waits from the first.
    let skipped = 0;
    let gone = null;
    for (;;) {
      if (slot.order && outdated(slot.order, character, content)) slot = { readyAt: now };
      if (slot.order && slot.order.expiresAt <= now) {
        gone = slot.order.expiresAt;
        skipped = Math.floor((now - gone) / term);
        turn += skipped;
        slot = { readyAt: gone + skipped * term };
      }
      if (slot.order || slot.readyAt > now) return slot;
      turn += 1;
      const order = drawOrder({ character, reputation, seed: `${seed}:order:${turn}`, extra: index >= orders.open }, content);
      if (!order) {
        turn -= skipped;
        return skipped > 0 ? { readyAt: gone } : slot;
      }
      skipped = 0;
      slot = { order: { id: turn, ...order, expiresAt: slot.readyAt + term } };
    }
  });
  const { key } = questPeriod('weekly', now, content);
  // A later week's order stays as it is (laterPeriod in quests.js): a request
  // still of the week gone draws no order of its own over it.
  const weekOf = (/** @type {Record<string, any> | null} */ week, /** @type {Record<string, any>} */ draw) => {
    const kept =
      laterPeriod(week?.period, key) || (week?.period === key && (week.done || !week.order || !outdated(week.order, character, content)))
        ? /** @type {Record<string, any>} */ (week)
        : { period: key, order: drawOrder({ character, reputation, weekly: true, ...draw, seed: draw.seed }, content), done: false };
    return kept.order ? { ...kept, order: lighter(raised(freshStory(kept.order, content), content), oak) } : kept;
  };
  const today = questPeriod('daily', now, content).key;
  const daily =
    laterPeriod(board.daily?.period, today) || board.daily?.period === today
      ? board.daily.order
        ? { ...board.daily, order: freshStory(board.daily.order, content) }
        : board.daily
      : { period: today, order: drawDaily({ character, stocks, seed: `${seed}:daily:${today}` }, content), done: false };
  const weekly = weekOf(board.weekly, { seed: `${seed}:weekly:${key}` });
  const { weeklyMore: _, ...rest } = board;
  return {
    ...rest,
    slots: settled.map((slot) => (slot.order ? { ...slot, order: lighter(raised(freshStory(slot.order, content), content), oak) } : slot)),
    weekly,
    daily,
    // A second of the week, for another good than the first (the oak's
    // Drugie zlecenie tygodnia).
    ...((oak.weeklyMore ?? 0) > 0 && { weeklyMore: weekOf(board.weeklyMore ?? null, { seed: `${seed}:weekly-more:${key}`, extra: true, avoid: weekly.order }) }),
    turn,
  };
}

// An order hung before the rules of today, one for one creature's material
// or one asking for more than an order asks for now (orderCeiling), is
// drawn anew, the week's too (the author: "Zlecenia aktualne jeśli są z
// tych dziwacznych - przelosuj każdemu").
/**
 * @param {Record<string, any>} order
 * @param {Character} character
 * @param {Content} content
 */
const outdated = (order, character, content) =>
  goodsOf(order).some(
    (good) =>
      (good.kind === 'material' && !isAnyMaterial(good)) ||
      (REDRAWN.includes(good.kind) && (good.rules ?? 0) < ORDER_RULES) ||
      good.count > orderCeiling(good, character.level, order.weekly === true, content),
  );

// An order hung before its sentence was rewritten takes the new sentence
// closest to the old one (the most words alike from the start), so the
// board reads the corrected text at once.
/**
 * @param {Record<string, any>} order
 * @param {Content} content
 */
function freshStory(order, content) {
  const stories = storiesFor(order, content);
  if (!order.story || stories.includes(order.story)) return order;
  const words = order.story.split(' ');
  const alike = (/** @type {string} */ story) => {
    const other = story.split(' ');
    let same = 0;
    while (same < words.length && words[same] === other[same]) same += 1;
    return same;
  };
  return { ...order, story: stories.reduce((/** @type {string} */ best, /** @type {string} */ story) => (alike(story) > alike(best) ? story : best), stories[0]) };
}

// How many pieces of a good the character holds: herbs, potions, materials,
// resources and parts by key, as the store keeps them, the Warsztat's items
// in the bag by pattern (`crafted`: their levels) from the order's `level`
// up, and for any materials of a rarity all the stacks that count for them.
/**
 * @param {Record<string, any>} options
 * @param {Record<string, any>} stocks
 * @param {Content} content
 */
export function goodStock({ kind, key, level = 0 }, stocks, content) {
  if (isAnyMaterial({ kind, key })) return anyMaterialStacks(key, stocks.materials ?? {}, content).reduce((sum, [, count]) => sum + count, 0);
  if (kind === 'craft') return (stocks.crafted?.[key] ?? []).filter((/** @type {number} */ one) => one >= level).length;
  if (kind === 'jewel') return (stocks.jewels?.[key] ?? []).filter((/** @type {number} */ one) => one >= level).length;
  const store = /** @type {Record<string, any>} */ ({
    herb: stocks.herbs,
    potion: stocks.potions,
    material: stocks.materials,
    resource: stocks.resources,
    part: stocks.parts,
    fish: stocks.pantry,
    crop: stocks.pantry,
    dish: stocks.pantry,
    mineral: stocks.minerals,
  })[kind];
  return store?.[key] ?? 0;
}

// The stacks an order for any materials of a rarity takes from: since #295
// the one stack of the universal material in that rarity. Up to it they
// were the ordinary creatures' materials of the rarity, the biggest first
// and the Zaklinaczka's elements' last, without the elites' and champions'
// trophies.
/**
 * @param {string} key
 * @param {Record<string, number>} materials
 * @param {Content} content
 * @returns {[string, number][]}
 */
export function anyMaterialStacks(key, materials, content) {
  const { rarityId } = parseStack(key);
  return Object.entries(materials).filter(([stack, count]) => count > 0 && knownStack(stack, content) && parseStack(stack).rarityId === rarityId);
}

// The stacks a delivered order of materials takes, by key: its own, or for
// any materials anyMaterialStacks in their order until the count is met.
/**
 * @param {Record<string, any>} options
 * @param {Record<string, number>} materials
 * @param {Content} content
 */
export function materialsTaken({ key, count }, materials, content) {
  if (parseStack(key).materialId !== ANY) return { [key]: count };
  /** @type {Record<string, number>} */
  const taken = {};
  let left = count;
  for (const [stack, held] of anyMaterialStacks(key, materials, content)) {
    if (left === 0) break;
    taken[stack] = Math.min(held, left);
    left -= taken[stack];
  }
  return taken;
}

// The Warsztat's items of a pattern an order takes from the bag: the
// weakest first (rarity, upgrade, level), never one worn, nor one below the
// order's level (`least`, the level it pays for; goodStock). `mark` the
// field that tells them: `crafted` for the Warsztat's, `jewel` for the
// jeweler's (#459).
/**
 * @param {Item[]} items
 * @param {string} baseId
 * @param {number} count
 * @param {Content} content
 * @param {number} [least]
 * @param {'crafted' | 'jewel'} [mark]
 */
export function craftedFor(items, baseId, count, content, least = 0, mark = 'crafted') {
  const rank = (/** @type {Item} */ item) => content.rarities.findIndex((/** @type {Record<string, any>} */ rarity) => rarity.id === item.rarity);
  return items
    .filter((/** @type {Item} */ item) => /** @type {Record<string, any>} */ (item)[mark] && item.base === baseId && !item.equippedSlot && item.level >= least)
    .sort((/** @type {Item} */ a, /** @type {Item} */ b) => rank(a) - rank(b) || (a.upgrade ?? 0) - (b.upgrade ?? 0) || a.level - b.level || a.id - b.id)
    .slice(0, count);
}

// The ids of the week's orders, with the board's field of each: the week's,
// and the second one of the oak's privilege.
/** @type {Record<string, string>} */
export const WEEKLY = { weekly: 'weekly', 'weekly-more': 'weeklyMore' };
/** @param {unknown} orderId */
export const isWeekly = (orderId) => typeof orderId === 'string' && Object.hasOwn(WEEKLY, orderId);
// The id of the day's order.
export const DAILY = 'daily';
// The board's field of an order that hangs apart from the slots, by its id:
// the day's or the week's; null for a slot's.
/**
 * @param {unknown} orderId
 * @returns {string | null}
 */
export const periodOrder = (orderId) => (orderId === DAILY ? 'daily' : isWeekly(orderId) ? WEEKLY[/** @type {string} */ (orderId)] : null);
/** @param {BoardOak} oak */
const weeklies = (oak) => ((oak.weeklyMore ?? 0) > 0 ? ['weekly', 'weeklyMore'] : ['weekly']);

// The order of a slot, the day's or the week's, by its id (periodOrder).
/**
 * @param {Record<string, any>} board
 * @param {string} orderId
 * @returns {Record<string, any> | null}
 */
export function findOrder(board, orderId) {
  const field = periodOrder(orderId);
  if (field) return board[field] && !board[field].done ? board[field].order : null;
  return board.slots.find((/** @type {Record<string, any>} */ slot) => slot.order?.id === orderId)?.order ?? null;
}

// Whether the character holds all an order asks for.
/**
 * @param {Record<string, any>} order
 * @param {Record<string, any>} stocks
 * @param {Content} content
 */
export const orderStocked = (order, stocks, content) => goodsOf(order).every((good) => goodStock(good, stocks, content) >= good.count);

// Why an order cannot be delivered now, or null.
/**
 * @param {Record<string, any>} board
 * @param {string} orderId
 * @param {Record<string, any>} stocks
 * @param {Content} content
 */
export function deliverBlock(board, orderId, stocks, content) {
  const order = findOrder(board, orderId);
  if (!order) return { code: 'no_order', message: 'Tego zlecenia nie ma już na tablicy.' };
  if (!orderStocked(order, stocks, content)) return { code: 'not_enough', message: 'Brakuje Ci jeszcze tego, o co proszą.' };
  return null;
}

// What an order is worth to the one who asks, by its size alone: an ordinary
// one, one of two goods, the week's. A special order and one of quality say
// more on the order itself (`reputation`).
/**
 * @param {Record<string, any>} order
 * @param {Content} content
 * @returns {number}
 */
export function plainWorth(order, content) {
  const { orders } = content.settlement;
  return order.weekly ? orders.weekly.reputation : orders.reputation * ((order.more ?? []).length > 0 ? orders.pair.reputation : 1);
}

// The gold a special order or one of quality pays besides (question 82 and
// 90 A): since 0.8.85 its level's gold once more, where it had been twice the
// reputation. Known by what the order says it is worth, so one hung before
// pays it too. The week's order, which already pays for forty hours of
// exploring, and the day's pay nothing more.
/**
 * @param {Record<string, any>} order
 * @param {Content} content
 * @returns {number}
 */
export const fineGold = (order, content) => (!order.weekly && !order.daily && order.reputation > plainWorth(order, content) ? (order.levelGold ?? 0) : 0);

// The kinds of goods the scrapper buys.
const SCRAPPED = ['herb', 'potion', 'material', 'fish', 'crop', 'dish', 'mineral'];

// What an order pays now: its own gold, and for herbs, potions and
// materials at least overScrap times what the scrapper pays the character
// for them, with the camp's Skup bonus (`sellBonus`, question 236 A), good
// by good. The day's order pays its own gold, whatever it asks for.
/**
 * @param {Record<string, any>} order
 * @param {number} sellBonus
 * @param {Content} content
 */
export function orderGold(order, sellBonus, content) {
  if (order.daily) return order.gold;
  // The level's reward (#404) on top of whichever is more; an order drawn
  // before it has none.
  const levelGold = order.levelGold ?? 0;
  const more = order.more ?? [];
  const paid = (/** @type {Record<string, any>} */ good, /** @type {number} */ gold) =>
    SCRAPPED.includes(good.kind) ? Math.max(gold, Math.ceil(goodPrice(/** @type {any} */ (good), content) * (1 + sellBonus) * (good.full ?? good.count) * content.settlement.orders.overScrap)) : gold;
  const own = order.gold - levelGold - more.reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ good) => sum + good.gold, 0);
  return paid(order, own) + more.reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ good) => sum + paid(good, good.gold), 0) + levelGold;
}

// The Punkty Systemu an order pays whenever it is delivered, for its
// "Zapłata" line too: the week's order (`weekly`) its systemPoints.weekly,
// a special one its special.systemPoints, others none. Every
// systemPoints.every delivered order adds its points besides (deliverOrder),
// whichever it is.
/**
 * @param {Record<string, any>} order
 * @param {boolean} weekly
 * @param {Content} content
 */
export function orderSystemPoints(order, weekly, content) {
  const { orders } = content.settlement;
  // None of the oak's extra ones, nor the day's.
  if (order.extra || order.daily) return 0;
  return weekly ? orders.systemPoints.weekly : order.special ? orders.special.systemPoints : 0;
}

// Delivering an order (deliverBlock first): what it takes, what it gives (the
// gold, orderGold; the brotherhood's reputation, with the week's share of
// reputation, `week`, the week of the delivery, weeks.js, made whole
// fairly; the relation with the resident who posts the orders; and, for
// every systemPoints.every delivered order and for the week's, Punkty
// Systemu, question 91 A) and the board after, whose slot waits
// refillMinutes for the next order (question 88 A).
/**
 * @param {Record<string, any>} board
 * @param {string} orderId
 * @param {number} now
 * @param {Content} content
 * @param {number} [sellBonus]
 * @param {import('./weeks.js').Week | null} [week]
 */
export function deliverOrder(board, orderId, now, content, sellBonus = 0, week = null) {
  const { orders } = content.settlement;
  const order = /** @type {Record<string, any>} */ (findOrder(board, orderId));
  const weekly = isWeekly(orderId);
  const field = periodOrder(orderId);
  // The oak's extra orders and the day's count for no Punkty Systemu either.
  const counts = !field && !order.extra;
  const delivered = board.delivered + (counts ? 1 : 0);
  const systemPoints = orderSystemPoints(order, weekly, content) + (counts && delivered % orders.systemPoints.every === 0 ? orders.systemPoints.points : 0);
  return {
    board: {
      ...board,
      delivered,
      slots: field ? board.slots : board.slots.map((/** @type {Record<string, any>} */ slot) => (slot.order?.id === orderId ? { readyAt: now + orders.refillMinutes * 60000 } : slot)),
      ...(field && { [field]: { ...board[field], done: true } }),
    },
    take: goodsOf(order).map(({ kind, key, count, level }) => ({ kind, key, count, ...(level && { level }) })),
    gold: orderGold(order, sellBonus, content),
    reputation: weekGains({ [order.brotherhood]: order.reputation }, week, 'reputation', `order:${order.id}:${now}`),
    relation: { [orders.resident]: orders.relationGain },
    systemPoints,
  };
}

// The dice of the board (24.11.2026; a player's idea, „możliwość
// rollowania tablicy zleceń / poszukiwani”, and the author: „potrzeba
// jeszcze przelosowania tablicy poszukiwanych oraz zleceń (zamiast
// odrzucania i czekania 12 godzin)”): free, orders.reroll.perDay times a
// narrator's day (to midnight, Polish time), apart from the wanted
// posters' (wanted.js). The board keeps them (`rerolls`, { day, count }:
// the day of the last one and how many fell on it) as the Pustelnik's
// buys are kept (timePointsOffer): a record of a day later than `now`'s (a
// request begun before midnight, done after one of the new day) leaves
// none, so the limit never opens anew by going back a day.
/**
 * @param {Record<string, any> | null | undefined} board
 * @param {number} now
 * @param {Content} content
 */
export function orderRerolls(board, now, content) {
  const daily = content.settlement.orders.reroll.perDay;
  const day = questPeriod('daily', now, content).key;
  const kept = board?.rerolls;
  const used = typeof kept?.day === 'string' && kept.day > day ? daily : kept?.day === day ? kept.count : 0;
  return { daily, left: Math.max(0, daily - used), day, used };
}

// One order of the board drawn anew by its die, at once (orderRerolls
// first): drawn as a slot's next order is (drawOrder, at the board's next
// turn), asking for another good than the order it replaces while there
// is another (`avoid`), with a term of its own from now. The week's order,
// which cannot be rejected, cannot be drawn anew either. Null without such
// an order on the board or a reroll left today. `owner` as settleBoard's.
/**
 * @param {Record<string, any>} board
 * @param {unknown} orderId
 * @param {{ character: Character, reputation: Record<string, number>, seed: string, oak?: BoardOak }} owner
 * @param {number} now
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export function rerollOrder(board, orderId, { character, reputation, seed, oak = {} }, now, content) {
  const { orders } = content.settlement;
  const rerolls = orderRerolls(board, now, content);
  const old = periodOrder(orderId) ? null : board.slots.find((/** @type {Record<string, any>} */ slot) => slot.order && slot.order.id === orderId)?.order;
  if (!old || rerolls.left === 0) return null;
  const turn = (board.turn ?? 0) + 1;
  const order = drawOrder({ character, reputation, seed: `${seed}:order:${turn}`, avoid: old, extra: old.extra === true }, content);
  if (!order) return null;
  return {
    ...board,
    slots: board.slots.map((/** @type {Record<string, any>} */ slot) => (slot.order?.id === orderId ? { order: { id: turn, ...lighter(order, oak), expiresAt: now + orders.expireDays * 86400000 } } : slot)),
    turn,
    rerolls: { day: rerolls.day, count: rerolls.used + 1 },
  };
}

// What an order may be exchanged for (the oak's Zlecenia po Twojemu; a player,
// 26.12.2026: „opcja kliknięcia w materiał do oddania i wyboru innego, np z 2 czy
// 3 propozycji”, accepted as 3644): `oak.swaps` orders drawn as the board's are,
// for as many goods as it asks for, each of kinds neither the order nor another
// of them has, while the character knows such. The same ones however often they
// are looked at, each with an `id` of its own that says what it asks for, so what
// is chosen is what was seen. None once the order was exchanged (`swapped`), and
// none for the week's and the day's.
/**
 * @param {Record<string, any>} order
 * @param {{ character: Character, reputation: Record<string, number>, seed: string, oak?: BoardOak }} owner
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export function orderSwaps(order, { character, reputation, seed, oak = {} }, content) {
  const swaps = /** @type {Record<string, any>[]} */ ([]);
  if (order.swapped || order.weekly || order.daily) return swaps;
  const used = new Set(goodsOf(order).map((good) => good.kind));
  const known = new Set(orderGoods(character, content).map((good) => good.kind));
  while (swaps.length < (oak.swaps ?? 0)) {
    const kinds = [...known].filter((kind) => !used.has(kind));
    const drawn = drawOrder({ character, reputation, seed: `${seed}:swap:${order.id}:${swaps.length}`, kinds, inPlaceOf: order, extra: order.extra === true }, content);
    if (!drawn) break;
    const goods = goodsOf(drawn);
    for (const good of goods) used.add(good.kind);
    swaps.push({ id: `${order.id}/${goods.map((good) => `${good.kind}:${good.key}:${good.count}`).join('+')}`, ...lighter(drawn, oak) });
  }
  return swaps;
}

// The board with an order exchanged for the one of its swaps `choice` names, in
// its place and until its term. Null when there is no such order or swap.
/**
 * @param {Record<string, any>} board
 * @param {unknown} orderId
 * @param {unknown} choice
 * @param {{ character: Character, reputation: Record<string, number>, seed: string, oak?: BoardOak }} owner
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export function swapOrder(board, orderId, choice, owner, content) {
  const old = board.slots.find((/** @type {Record<string, any>} */ slot) => slot.order && slot.order.id === orderId)?.order;
  const chosen = old && orderSwaps(old, owner, content).find((one) => one.id === choice);
  if (!chosen) return null;
  const order = { ...chosen, id: old.id, expiresAt: old.expiresAt, swapped: true };
  return { ...board, slots: board.slots.map((/** @type {Record<string, any>} */ slot) => (slot.order?.id === orderId ? { order } : slot)) };
}

// Rejecting an order is free, and a new one comes after refillMinutes
// (question 92 A); the week's cannot be rejected.
/**
 * @param {Record<string, any>} board
 * @param {string} orderId
 * @param {number} now
 * @param {Content} content
 */
export function rejectOrder(board, orderId, now, content) {
  if (periodOrder(orderId) || !findOrder(board, orderId)) return null;
  const readyAt = now + content.settlement.orders.refillMinutes * 60000;
  return { ...board, slots: board.slots.map((/** @type {Record<string, any>} */ slot) => (slot.order?.id === orderId ? { readyAt } : slot)) };
}

// The Zaklinaczka's price of reforging an item's affix (question 99): gold
// for its level and rarity, growth times more for each reforging of the
// item before (`times`), but never more than maxGrowth times the first
// price (1.12.2026, a player's idea, the author: „tańsze zaklinanie
// kilkukrotne warto byłoby zrobić”), and creatures' materials of a rarity
// for the item's: common ones for rare and unique items, rare ones for epic
// and legendary; any materials of that rarity add up (481 B:
// piecesOfRarity in crafting.js).
/**
 * @param {Item} item
 * @param {number} times
 * @param {Content} content
 */
export function reforgeCost(item, times, content) {
  const { goldPerLevel, growth, maxGrowth = Infinity, materials } = content.settlement.reforge;
  const rarity = content.raritiesById[item.rarity];
  return {
    gold: Math.round(item.level * goldPerLevel * rarity.sell * Math.min(growth ** times, maxGrowth)),
    materials: materials[item.rarity] ?? null,
  };
}

// Why an item's affix cannot be reforged now, or null. `materials` are the
// character's, which pay for it.
/**
 * @param {Item} item
 * @param {number} affixIndex
 * @param {{ gold: number, materials: Record<string, number>, times: number }} options2
 * @param {Content} content
 */
export function reforgeBlock(item, affixIndex, { gold, materials, times }, content) {
  if (!item || !(item.affixes?.length > 0)) return { code: 'no_affixes', message: 'Ten przedmiot nie ma afiksów do zaklęcia.' };
  if (!Number.isInteger(affixIndex) || !item.affixes[affixIndex]) return { code: 'invalid_affix', message: 'Wybierz afiks do zaklęcia.' };
  const cost = reforgeCost(item, times, content);
  if (gold < cost.gold) return { code: 'not_enough_gold', message: 'Brakuje złota na zaklęcie.' };
  if (cost.materials && !piecesOfRarity(materials, cost.materials, content)) {
    const short = cost.materials.count - heldOfRarity(materials, cost.materials.rarity, content);
    return { code: 'not_enough_materials', message: `Brakuje ${short} szt. materiałów o rzadkości „${content.raritiesById[cost.materials.rarity].name}”.` };
  }
  return null;
}

// How many new affixes the Zaklinaczka offers to choose from at the
// character's relation with her: one, and more from the standings in
// reforge.choices on (question 97: "z czasem rozwoju Reputacji możliwość
// wybrania afiksu z 2-3 dostępnych").
/**
 * @param {number} points
 * @param {Content} content
 */
export function reforgeChoices(points, content) {
  const { index } = standingOf(points, content);
  const at = (/** @type {string} */ standingId) => content.settlement.standings.findIndex((/** @type {Record<string, any>} */ standing) => standing.id === standingId);
  return content.settlement.reforge.choices.reduce((/** @type {number} */ count, /** @type {Record<string, any>} */ step) => (index >= at(step.from) ? step.count : count), 1);
}

// The new affixes a reforging draws for the chosen one (question 97 A):
// `count` different ones among the other affixes of its kind (a prefix
// stays a prefix), never one the item already has, with the value its item
// level and rarity give that stat. Each of another stat than the others
// offered and than the affix it replaces: two affixes of one stat (the
// bear's and the wolf's prefix are both Siła) give the same, so a choice
// of „Siła i Siła” or Siła for Siła changed nothing (1.12.2026, a player's
// idea: „zaklinania bez powtórzeń”). The creature that names it stays, so
// the new affix comes from the place the item was found (question 98 A).
// A resistance an item kept from before #193 ("resist.fire") is the
// Odporność na magię too (statKey).
/**
 * @param {Item} item
 * @param {number} affixIndex
 * @param {number} count
 * @param {Rng} rng
 * @param {Content} content
 */
export function reforgeOptions(item, affixIndex, count, rng, content) {
  const old = item.affixes[affixIndex];
  let pool = (old.kind === 'prefix' ? content.prefixes : content.suffixes).filter(
    (/** @type {Record<string, any>} */ affix) => statKey(affix.stat) !== statKey(old.stat) && !item.affixes.some((/** @type {Record<string, any>} */ other) => other.id === affix.id),
  );
  const share = affixShare(item.level, item.rarity, content);
  const options = [];
  while (options.length < count && pool.length > 0) {
    const affix = rng.weighted(pool);
    pool = pool.filter((/** @type {Record<string, any>} */ other) => other.stat !== affix.stat);
    options.push({ ...old, id: affix.id, stat: affix.stat, value: affixValue(affix.stat, share, content.balance.items) });
  }
  return options;
}

// The item with one affix in place of the one at `affixIndex`.
/**
 * @param {Item} item
 * @param {number} affixIndex
 * @param {Record<string, any>} affix
 */
export const withAffix = (item, affixIndex, affix) => ({ ...item, affixes: item.affixes.map((/** @type {Record<string, any>} */ other, /** @type {number} */ index) => (index === affixIndex ? affix : other)) });

// The mark of an item's affixes, kept by a reforging whose choice waits on
// an item a hired companion wears (the server's pendingOf; gracz (poz. 213),
// 1.12.2026: „możliwość ulepszania zaklinania przedmiotów prosto z
// ekwipunku towarzyszy”). Such an item has no id of its own, as it lives in
// the Osada's record, and nothing but the choice changes its affixes while
// the choice waits (the Kowadło, a gem, the stars and the zaklęcie żywiołu
// leave them, and the Kuźnia waits for the choice), so another item put on
// in its place does not pass for it. A short mark, as settingMark's.
/**
 * @param {Item} item
 * @returns {string}
 */
export const affixesMark = (item) => createRng(JSON.stringify(item.affixes ?? [])).int(0, 2 ** 30).toString(36);

// Reforging with nothing to choose: the chosen affix draws anew. The other
// affixes, the upgrade and the level stay. Always succeeds (question 100 A).
/**
 * @param {Item} item
 * @param {number} affixIndex
 * @param {Rng} rng
 * @param {Content} content
 */
export function reforgeItem(item, affixIndex, rng, content) {
  const [affix] = reforgeOptions(item, affixIndex, 1, rng, content);
  return { ...withAffix(item, affixIndex, affix), reforged: (item.reforged ?? 0) + 1 };
}

// The Pustelnik's prices: a path reset (question 122 A), a change of
// evolution after the free first one and a stat reset from statsFromLevel
// on (question 124 A), null before. A paid change of evolution costs with
// the character's development (#546; the author, 21.12.2026: „wyceniana w
// zależności od rozwoju gracza, jego poziomów itp. i być droga bardzo”):
// evolutionGoldFactor gold times its level squared times its class level,
// about half as much again as the gold the characters of its level hold
// (the game census of 21.12.2026), never less than evolutionGold, rounded
// to a thousand, and each next one evolutionGrowth times as much (question
// 123 A; `paid` is the paid changes before).
/**
 * @param {number} level
 * @param {Content} content
 */
export const pathResetCost = (level, content) => level * content.settlement.hermit.pathGoldPerLevel;
/**
 * @param {number} paid
 * @param {{ level: number, classLevel: number }} character
 * @param {Content} content
 */
export function evolutionChangeCost(paid, { level, classLevel }, content) {
  const { evolutionGold, evolutionGoldFactor, evolutionGrowth } = content.settlement.hermit;
  const base = Math.max(evolutionGold, Math.round((evolutionGoldFactor * level * level * classLevel) / 1000) * 1000);
  return base * evolutionGrowth ** paid;
}
// The next change of evolution after `changes` of them: the first free (the
// author at E4: "tylko raz darmowo, a później baaaardzo baaaardzo drogo").
/**
 * @param {number} changes
 * @param {{ level: number, classLevel: number }} character
 * @param {Content} content
 */
export const evolutionChangePrice = (changes, character, content) => (changes > 0 ? evolutionChangeCost(changes - 1, character, content) : 0);
// The evolutions a change can go to: the class's others of the same stage.
// A character with its second form changes its first evolution and gets
// that one's second form with it.
/**
 * @param {Character} character
 * @param {Content} content
 */
export function evolutionChanges(character, content) {
  const current = character.evolution ? content.evolutionsById[character.evolution] : null;
  if (!current) return [];
  return content.evolutions.filter((/** @type {Record<string, any>} */ evolution) => evolution.classId === character.classId && evolution.id !== current.id && (evolution.stage ?? 1) === (current.stage ?? 1));
}
/**
 * @param {number} level
 * @param {Content} content
 */
export const statResetCost = (level, content) =>
  level >= content.settlement.hermit.statsFromLevel ? level * content.settlement.hermit.statsGoldPerLevel : null;

// The Pustelnik's Punkty Czasu for gold (the author, 10.11.2026: "do 30
// dziennie, 3000 złota za sztukę"): at most timePoints.daily a narrator's
// day, since #548 at a price that grows with the character's `level`
// (timePointPrice in time-chamber.js; the author, 21.12.2026: „skalowane do
// poziomu sensownie, 30 sztuk dalej”). `bought` is what the Osada keeps of
// the buys ({ day, count }: the day of the last one and how many fell on
// it); the answer has the price, the limit, what is left of it today and
// the record after `count` more. A record of a day later than `now`'s (a
// request begun before midnight and done after another one of the new day)
// leaves nothing to buy, so the record never goes back a day (the code
// review, 0.2.71: going back, it opened the limit anew).
/**
 * @param {Record<string, any> | null | undefined} bought
 * @param {number} now
 * @param {Content} content
 * @param {number} level
 */
export function timePointsOffer(bought, now, content, level) {
  const { daily } = content.settlement.hermit.timePoints;
  const gold = timePointPrice(level, content);
  const day = questPeriod('daily', now, content).key;
  const ahead = typeof bought?.day === 'string' && bought.day > day;
  const today = ahead ? daily : bought?.day === day ? bought.count : 0;
  return { gold, daily, left: Math.max(0, daily - today), after: (/** @type {number} */ count) => ({ day, count: today + count }) };
}

// The Karczma (part II, question 116): a mug costs mugGoldPerLevel gold for
// each level of the character, and with it the innkeeper tells where an
// elite or a champion lurks today. The place is one of the `newest` inner
// regions open to the character's class with an elite or a champion, not
// too easy for the character; the rumor names the champion where there is
// one, half the time, else the elite. One a day (the narrator's day), drawn
// from the character's seed and the day, so a second mug tells the same.
/**
 * @param {number} level
 * @param {Content} content
 */
export const mugCost = (level, content) => level * content.settlement.tavern.mugGoldPerLevel;

/**
 * @param {{ character: Character, seed: string }} options
 * @param {number} now
 * @param {Content} content
 */
export function drawRumor({ character, seed }, now, content) {
  const { rumor } = content.settlement.tavern;
  const day = questPeriod('daily', now, content);
  const areas = content.areas
    .filter((/** @type {Area} */ area) => areaUnlocked(area, character.classLevel, content) && (area.elite || area.champion) && !easyPlace(character.level, area, content))
    .sort((/** @type {Area} */ a, /** @type {Area} */ b) => b.minLevel - a.minLevel)
    .slice(0, rumor.newest);
  if (areas.length === 0) return null;
  const rng = createRng(`${seed}:rumor:${day.key}`);
  const area = rng.pick(areas);
  const monsterId = area.champion && (!area.elite || rng.chance(0.5)) ? area.champion : area.elite;
  return { day: day.key, areaId: area.id, monsterId, line: rng.int(0, rumor.lines.length - 1), used: false };
}

// Today's rumor as kept in the Osada, or null after the day it was told. A
// rumor of a later day counts as today's (laterPeriod in quests.js).
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {number} now
 * @param {Content} content
 */
export const rumorToday = (stored, now, content) => (samePeriod(stored?.day, questPeriod('daily', now, content).key) ? stored : null);

// The rumor's odds for an exploration of an inner region: rumor.factor
// times more elites and champions when it is today's, about this place and
// not yet used by an exploration, else 1.
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {string} areaId
 * @param {number} now
 * @param {Content} content
 */
export function rumorFactor(stored, areaId, now, content) {
  const rumor = rumorToday(stored, now, content);
  return rumor && !rumor.used && rumor.areaId === areaId ? content.settlement.tavern.rumor.factor : 1;
}

// The innkeeper's words: the line with the place's name and the creature,
// as the rumor's lines write it ({area}, {creature}: the creature as it is
// counted once, "odyńca").
/**
 * @param {Record<string, any>} rumor
 * @param {Content} content
 */
export function rumorText(rumor, content) {
  const area = content.areasById[rumor.areaId];
  const monster = content.monstersById[rumor.monsterId];
  const line = content.settlement.tavern.rumor.lines[rumor.line % content.settlement.tavern.rumor.lines.length];
  return line.replaceAll('{area}', area.name).replaceAll('{creature}', monster.counted[0]);
}

// A companion's gift of the week from its profession (part II, question
// 112 A: "raz w tygodniu prezent z jego profesji"): goods of the kind its
// profession makes (`goods` in companions.professions), of those the
// character already knows as an order does, and before the character's
// profession opens those of its first level; one of them, as many as
// `gifts` gives for the character's level. Drawn from the seed, the
// companion and the week, so it is the same all week; null once taken this
// week (`giftWeek`).
/**
 * @param {Record<string, any>} companion
 * @param {{ character: Character, seed: string }} options1
 * @param {number} now
 * @param {Content} content
 */
export function companionGift(companion, { character, seed }, now, content) {
  const { professions, gifts } = content.settlement.companions;
  const week = questPeriod('weekly', now, content).key;
  if (samePeriod(companion.giftWeek, week)) return null;
  const kind = professions.find((/** @type {Record<string, any>} */ one) => one.id === companion.profession)?.goods;
  let goods = orderGoods(character, content).filter((good) => good.kind === kind);
  if (goods.length === 0 && kind === 'herb') goods = knownHerbs(1, content).map((herb) => ({ kind, key: herb.id }));
  if (goods.length === 0 && kind === 'potion') goods = knownPotions(1, content).map((potion) => ({ kind, key: potion.id }));
  if (goods.length === 0) return null;
  const rng = createRng(`${seed}:gift:${companion.id}:${week}`);
  const { key } = rng.pick(goods);
  const tuning = gifts[kind];
  const count = rng.int(tuning.min, tuning.max) + Math.floor(tuning.perTenLevels * Math.floor(character.level / 10));
  return { week, kind, key, count };
}

// Jagna's Chata zielarki (part III, question 121 A): she buys herbs and
// potions for more than the scrapper (120 A: "wyspecjalizowani kupcy płacą
// więcej niż złomiarz"): his price with the camp's Skup bonus, and
// `premium` more by the standing of the relation with her.
/**
 * @param {number} points
 * @param {Content} content
 */
export function herbalistPremium(points, content) {
  const { premium } = content.settlement.herbalist;
  return premium[Math.min(standingOf(points, content).index, premium.length - 1)];
}

// What a resident who sells takes off the price at `points` of the
// relation with them (287 A: "Znajomy płaci 2,5% mniej, Stały klient 5%,
// Zaufany 7,5%, a Przyjaciel 10%"): Gościwit on the Targowisko, Jagna and
// Wszebor in the Garbarnia (tannery.js).
/**
 * @param {number} points
 * @param {Content} content
 */
export function relationDiscount(points, content) {
  const discounts = content.settlement.relationDiscount;
  return discounts[Math.min(standingOf(points, content).index, discounts.length - 1)];
}

// The reputation trade gives (120 A: the limit is on the reputation only):
// a point for every goldPerPointPerLevel gold times the character's level,
// at most `daily` a day. `stored` is the day's count so far ({ day, points,
// gold }); the answer has the points now and the day's count after them.
// The gold short of the next point waits for the day's next trade, so small
// trades add up (the author: "Kupiłem dwa materiały jednego typu i nie
// wzrosła relacja"); with the day's points all given, none is kept. The
// brotherhood's reputation takes the points with the week's share of
// reputation (`reputation`; `week`, the week of the trade, weeks.js), made
// whole fairly, while the resident's relation takes the points as they are.
/**
 * @param {number} gold
 * @param {number} level
 * @param {Record<string, any> | null | undefined} stored
 * @param {number} now
 * @param {Content} content
 * @param {Record<string, any>} [tuning]
 * @param {import('./weeks.js').Week | null} [week]
 */
export function tradePoints(gold, level, stored, now, content, tuning = content.settlement.herbalist.reputation, week = null) {
  const { daily } = tuning;
  const per = goldPerPoint(level, tuning);
  const day = questPeriod('daily', now, content).key;
  // A record of a later day: its points are all the day may give, and it
  // stays (laterPeriod in quests.js).
  if (laterPeriod(stored?.day, day)) return { points: 0, reputation: 0, trade: stored };
  const today = stored?.day === day;
  const before = today ? stored.points : 0;
  const total = (today ? (stored.gold ?? 0) : 0) + Math.max(0, gold);
  const points = Math.max(0, Math.min(daily - before, Math.floor(total / per)));
  const left = before + points >= daily ? 0 : total - points * per;
  return { points, reputation: weekCount(points, weekFactor(week, 'reputation'), `trade:${now}:${gold}`), trade: { day, points: before + points, gold: left } };
}

// The gold of trade a point takes at the character's level.
/**
 * @param {number} level
 * @param {Record<string, any>} tuning
 */
export const goldPerPoint = (level, tuning) => tuning.goldPerPointPerLevel * level;

// What the page says of the day's trade: the points so far out of the
// limit, the gold a point takes, and the gold still short of the next one
// (null with the day's points all given).
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {number} level
 * @param {number} now
 * @param {Content} content
 * @param {Record<string, any>} [tuning]
 */
export function tradeView(stored, level, now, content, tuning = content.settlement.herbalist.reputation) {
  const day = questPeriod('daily', now, content).key;
  const today = samePeriod(stored?.day, day);
  const points = today ? (stored?.points ?? 0) : 0;
  const per = goldPerPoint(level, tuning);
  return { today: points, daily: tuning.daily, perPoint: per, toNext: points >= tuning.daily ? null : per - (today ? (stored?.gold ?? 0) : 0) };
}

// The Zaklinaczka's zaklęcie żywiołu (part III, question 101 A; #342,
// 16.12.2026, the author: „to powinny być dodatkowe obrażenia (i odporności
// na pancerzu) liczone od danego przedmiotu”): a weapon strikes with extra
// damage of the element on top of every blow, weaponShare of it
// (combat.js; up to #342 it turned that share of the blow into the
// element), and an armour piece gets resistance to the element, resistShare
// of its own Odporność na magię (elementResistOf in items.js; from #193 to
// #342 the Odporność na magię whatever the element). Stored on the item as
// `imbue`: { element, share } on a weapon, { element } on armour.
/**
 * @param {Item} item
 * @param {string} element
 * @param {Content} content
 */
export function imbueEffect(item, element, content) {
  return item.slot === 'weapon' ? { element, share: content.settlement.imbue.weaponShare } : { element };
}

// What the zaklęcie costs: goldPerLevel gold for each level of the item
// times its rarity's sale multiplier, and partCount parts of the item's
// rarity, whatever the element (#308; the author, 13.12.2026: „Musisz
// edytować jej wymagania na części może tylko danej rzadkości”; up to
// 0.7.36 the element's material, since #295 the universal material in the
// element's rarity, or 20 Okruchy kryształu or 2 Bursztyny in its place).
/**
 * @param {Item} item
 * @param {Content} content
 */
export function imbueCost(item, content) {
  const { goldPerLevel, partCount } = content.settlement.imbue;
  const gold = Math.round(goldPerLevel * item.level * content.raritiesById[item.rarity].sell);
  return { gold, part: /** @type {string} */ (content.partsByRarity[item.rarity].id), count: partCount };
}

// Why the item cannot take the element now, or null.
/**
 * @param {Item} item
 * @param {string} element
 * @param {{ gold: number, parts?: Record<string, number> }} options2
 * @param {Content} content
 */
export function imbueBlock(item, element, { gold, parts = {} }, content) {
  const { elements } = content.settlement.imbue;
  if (!imbuable(item, content)) return { code: 'wrong_slot', message: 'Żywioł da się zakląć tylko w broń i w część pancerza.' };
  if (!elements.some((/** @type {Record<string, any>} */ one) => one.element === element)) return { code: 'invalid_element', message: 'Wybierz żywioł.' };
  if (item.imbue?.element === element) return { code: 'same_element', message: 'Ten przedmiot ma już ten żywioł.' };
  const cost = imbueCost(item, content);
  if (gold < cost.gold) return { code: 'not_enough_gold', message: 'Brakuje złota na zaklęcie.' };
  if ((parts[cost.part] ?? 0) < cost.count) return { code: 'not_enough_parts', message: `Brakuje części: ${content.partsById[cost.part].name} (potrzeba ${cost.count}).` };
  return null;
}
