// Wearing, taking off, throwing away, selling and upgrading items.

import {
  baseClassLevel,
  bestGear,
  campBonus,
  campLevels,
  combatValues,
  compareWithoutUpgrades,
  powerJudge,
  powerVerdict,
  createRng,
  equipBlock,
  gearKey,
  valueChanges,
  gearVerdict,
  heldOfRarity,
  itemName,
  missingFor,
  piecesOfRarity,
  rollUpgrade,
  sellPrice,
  upgradeView,
  wearLevelFor,
  wantsOf,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { content } from './content.js';
import {
  bagCapacityOf,
  bagItems,
  bagPlaces,
  characterPower,
  characterView,
  engineCharacter,
  equippedItems,
  gearSetsOf,
  loadPlayer,
  questStatements,
  rackedIds,
  requireOffRack,
  requireNotExploring,
  requirePlayer,
  requireSimple,
  requireUnworn,
  simpleOn,
  walletOf,
  WEAR_ITEM,
} from './characters.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { markedIds } from './crafting.js';
import { toHex } from './encoding.js';
import { favoriteIds, favoriteRefusal, requireUnmarked, unmarked } from './favorites.js';
import { trialProgress } from './guild-trials.js';
import { upgradeFamePoints } from './fame.js';
import { ApiError, json, readJson } from './http.js';
import { goodsAtHand, wantOfRarity } from './at-hand.js';
import { takenOff } from './market.js';
import { weekFactorFor } from './weeks.js';
import { anvilDiscountOf, sellTermsWith } from './perks.js';
import { addTo } from './professions.js';

// A number written into a query, which must be a whole one.
const whole = (value) => {
  if (!Number.isSafeInteger(value)) throw new Error(`Not a whole number: ${value}`);
  return value;
};

// The scrapper's price for the stored `items`, summed in SQL over the items
// still in the bag, so an item sold twice at the same moment pays once, and
// one put on, into the Skrzynia Konta or anywhere else meanwhile pays
// nothing. Each price is sellPrice() in the engine, written into the query
// as a whole number (it keeps the bound values under D1's limit); `bonus`
// is the scrapper's terms (sellTermsWith).
export function soldGold(characterId, items, bonus) {
  const prices = items.map((item) => `WHEN ${whole(item.id)} THEN ${whole(sellPrice(item, content(), bonus))}`).join(' ');
  return {
    sql: `(SELECT COALESCE(SUM(CASE id ${prices} ELSE 0 END), 0)
           FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?)))`,
    // One list however full the bag: D1 takes a hundred bound values a query.
    binds: [characterId, JSON.stringify(items.map((item) => item.id))],
  };
}

const sellBonusOf = (player, now) => sellTermsWith(player, campLevels(player.buildings, now, content()));

// The gem set in an item the character loses with it, by id, or null (the
// author's 757 B, 10.11.2026: „kamień wypada i wraca do Twoich
// minerałów”): it goes back to the character's minerals in the batch that
// takes the item, and the answer names it. A gem the data no longer knows
// goes with the item.
export const fallenGem = (item) => (item.gem && content().mineralsById[item.gem] ? item.gem : null);

// A fallen gem as the page names it.
export const gemNamed = (id) => ({ id, name: content().mineralsById[id].name });

// The gems of `items` the character loses, counted by id, for addTo
// ('minerals', …) in professions.js.
export function fallenGems(items) {
  const gems = {};
  for (const item of items) {
    const gem = fallenGem(item);
    if (gem) gems[gem] = (gems[gem] ?? 0) + 1;
  }
  return gems;
}

// The change of the characters row that gives back the gems of the stored
// `items` the scrapper buys, each counted from the items still in the bag
// as the batch runs, before the statement that takes them (gemBack for one
// item): an item put into the Skrzynia Konta or on meanwhile keeps its gem
// (the code review, 12.11.2026: a ruby in the chest and in the minerals).
export function gemsBackSql(characterId, items) {
  const byGem = new Map();
  for (const item of items) {
    const gem = fallenGem(item);
    if (gem) byGem.set(gem, [...(byGem.get(gem) ?? []), whole(item.id)]);
  }
  if (byGem.size === 0) return { sql: '', binds: [] };
  const entries = [...byGem];
  const still = (ids) => `(SELECT COUNT(*) FROM items WHERE character_id = ${whole(characterId)} AND slot IS NULL AND id IN (${ids.join(', ')}))`;
  return {
    sql: `, minerals = json_set(minerals, ${entries.map(([, ids]) => `?, COALESCE(json_extract(minerals, ?), 0) + ${still(ids)}`).join(', ')})`,
    binds: entries.flatMap(([gem]) => [`$."${gem}"`, `$."${gem}"`]),
  };
}

// The change of the characters row that gives back the gem of `item` while
// the item is still the character's, before the statement that takes it:
// so an item sold or thrown away twice at the same moment gives it once.
function gemBack(item, characterId) {
  const gem = fallenGem(item);
  if (!gem) return { sql: '', binds: [] };
  const path = `$."${gem}"`;
  return {
    sql: ', minerals = CASE WHEN EXISTS (SELECT 1 FROM items WHERE id = ? AND character_id = ? AND slot IS NULL) THEN json_set(minerals, ?, COALESCE(json_extract(minerals, ?), 0) + 1) ELSE minerals END',
    binds: [item.id, characterId, path, path],
  };
}

function findItem(player, id) {
  const item = player.items.find((candidate) => String(candidate.id) === id);
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  return item;
}

// The character as it is now; `racked`, the items taken off that went back
// onto the Zbrojownia's racks and not into the bag, each with its id and
// name, so the page says where they went (#444, 17.12.2026: a player looked
// everywhere for an item of a saved set that „Załóż” had taken off).
async function respond(context, session, racked = []) {
  return json({
    character: characterView(await loadPlayer(context.env.DB, session.userId), context.now),
    ...(racked.length > 0 && { racked: racked.map((item) => ({ id: item.id, name: itemName(item, content()) })) }),
  });
}

// Worn and taken off at home or at a profession's work; an exploration
// keeps what it set out with (characters.js: requireNotExploring).
export async function equipItem(context) {
  const { session, player } = await requirePlayer(context);
  requireNotExploring(player, context.now);
  const item = findItem(player, context.params.id);
  if (item.equippedSlot) throw new ApiError(409, 'already_equipped', 'Ten przedmiot jest już założony.');
  // Every item, an own find or one from a Wymiana, the Targowisko or the
  // Skrzynia Konta, is worn from its Tier, the class level its base asks
  // for (the author: "Niech przedmioty z Wymian i Targowiska działają w
  // oparciu o Tiery a nie poziomy samej broni"), and since 24.11.2026 only
  // up to the level lock's allowance above the higher of the character's
  // level and its class level (the author: „Pomijając Tier powinna być też
  // blokada poziomem na ~30-50 w górę, by nie robić potencjału na
  // smurfkonta”). The rules are equipBlock's in the engine, which the
  // Targowisko's "Dla mnie" and the slot's list of items to wear ask too.
  const block = equipBlock(item, gearKey(player.row.class_id, player.row.evolution, content()), player.row.class_level, content(), player.row.level);
  if (block === 'slot_locked') throw new ApiError(403, 'slot_locked', 'Ten slot jest jeszcze zablokowany.');
  if (block === 'wrong_class') throw new ApiError(403, 'wrong_class', 'Twoja klasa nie może używać tego przedmiotu.');
  if (block === 'class_level') throw new ApiError(403, 'class_level', `Ten przedmiot założysz od poziomu klasy ${baseClassLevel(item.base, content())}.`);
  if (block === 'item_level') throw new ApiError(403, 'item_level', `Ten przedmiot założysz od ${wearLevelFor(item.level, content())}. poziomu postaci albo klasy.`);

  // Whatever was in the slot goes back to the bag first; an item taken from
  // a Zbrojownia's rack frees no place there, so one the sets do not keep
  // needs the room.
  const racked = rackedIds(player.row);
  const replaced = player.items.find((candidate) => candidate.equippedSlot === item.slot);
  if (racked.has(item.id) && replaced && !racked.has(replaced.id)) {
    if (bagPlaces(player) >= bagCapacityOf(player, context.now)) throw new ApiError(409, 'bag_full', 'Plecak jest pełny.');
  }
  const db = context.env.DB;
  // The character's version moves with what it wears (the code review,
  // 12.11.2026): a batch of another request that counts on the worn items
  // as read (an item of a win put on in a slot seen empty, towers.js and
  // hunts.js) then asks for a retry instead of breaking. And the swap holds
  // only while the character is as read and the item still in its bag (the
  // code review, 10.12.2026: an item put up on the Targowisko meanwhile left
  // the slot empty and the bag past its places).
  await atomically(db, [
    assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND EXISTS (SELECT 1 FROM items WHERE id = ? AND character_id = ? AND slot IS NULL)', [
      player.row.id,
      player.row.version,
      item.id,
      player.row.id,
    ]),
    db.prepare('UPDATE items SET slot = NULL WHERE character_id = ? AND slot = ?').bind(player.row.id, item.slot),
    db.prepare(WEAR_ITEM).bind(item.slot, item.id, player.row.id),
    db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(player.row.id),
  ]);
  return respond(context, session, replaced && racked.has(replaced.id) ? [replaced] : []);
}

export async function unequipItem(context) {
  const { session, player } = await requirePlayer(context);
  requireNotExploring(player, context.now);
  const item = findItem(player, context.params.id);
  if (!item.equippedSlot) throw new ApiError(409, 'not_equipped', 'Ten przedmiot nie jest założony.');
  const capacity = bagCapacityOf(player, context.now);
  // An item of a saved set goes back onto the Zbrojownia's rack.
  const racked = rackedIds(player.row).has(item.id);
  if (!racked && bagPlaces(player) >= capacity) {
    throw new ApiError(409, 'bag_full', 'Plecak jest pełny.');
  }
  const db = context.env.DB;
  // Only as the bag was counted (the code review, 10.12.2026: two at once
  // filled it past its places).
  await atomically(db, [
    sameVersion(db, player.row),
    db.prepare('UPDATE items SET slot = NULL WHERE id = ? AND character_id = ?').bind(item.id, player.row.id),
    db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(player.row.id),
  ]);
  return respond(context, session, racked ? [item] : []);
}

// „Załóż najlepsze” in the simplified mode (#287): what bestGear in the
// engine picks from the bag for the character by the Moc, as the bag's
// marks count it (characterView: powerJudge on the same character and
// gear), from the items it may wear now (equipBlock), with the weapon
// first, since what it uses changes what the rest gives.
function bestPicks(player) {
  const { row } = player;
  const key = gearKey(row.class_id, row.evolution, content());
  const candidates = bagItems(player).filter((item) => equipBlock(item, key, row.class_level, content(), row.level) === null);
  const open = content()
    .slots.filter((slot) => !slot.locked)
    .map((slot) => slot.id);
  const slots = [...open.filter((id) => id === 'weapon'), ...open.filter((id) => id !== 'weapon')];
  const character = engineCharacter(row);
  return bestGear((gear) => powerJudge(character, gear, content()), equippedItems(player), candidates, slots);
}

// What „Załóż najlepsze” would put on: each pick's slot, its id, the id of
// what the slot holds now (`off`, null when empty) and its share of the
// rise of the Moc (`change`), with the Moc now (`before`) and after
// (`after`).
export async function bestGearPlan(context) {
  const { player } = await requirePlayer(context);
  requireSimple(player);
  const { picks, before, after } = bestPicks(player);
  const wornIn = (slot) => player.items.find((one) => one.equippedSlot === slot)?.id ?? null;
  return json({ before, after, picks: picks.map(({ item, change }) => ({ slot: item.slot, id: item.id, off: wornIn(item.slot), change })) });
}

// { ids }: „Załóż najlepsze” puts on what bestGearPlan showed, the same
// items only: when the bag or what the character wears changed meanwhile
// and the picks differ, it puts nothing on and the page asks again (409).
// Every pick comes from the bag, so what it replaces takes its place there
// (or goes back onto the Zbrojownia's rack, an item of a saved set): the
// bag never needs more room. One batch, while the character is as read and
// every pick still in its bag (as equipItem).
export async function equipBest(context) {
  const { session, player } = await requirePlayer(context);
  requireSimple(player);
  requireNotExploring(player, context.now);
  const body = await readJson(context.request);
  const { picks } = bestPicks(player);
  if (picks.length === 0) throw new ApiError(409, 'nothing_better', 'Nic w plecaku nie podniesie Mocy postaci.');
  const ids = picks.map(({ item }) => item.id);
  const asked = Array.isArray(body.ids) ? body.ids : [];
  if (asked.length !== ids.length || !ids.every((id) => asked.includes(id))) {
    throw new ApiError(409, 'picks_changed', 'Plecak albo założone przedmioty się zmieniły. Sprawdź jeszcze raz.');
  }
  const { row } = player;
  const racked = rackedIds(row);
  const off = picks.map(({ item }) => player.items.find((one) => one.equippedSlot === item.slot)).filter((one) => one && racked.has(one.id));
  const db = context.env.DB;
  await atomically(db, [
    assertion(db, `(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT COUNT(*) FROM items WHERE character_id = ? AND slot IS NULL AND id IN (${ids.map(() => '?').join(', ')})) = ?`, [
      row.id,
      row.version,
      row.id,
      ...ids,
      ids.length,
    ]),
    ...picks.flatMap(({ item }) => [
      db.prepare('UPDATE items SET slot = NULL WHERE character_id = ? AND slot = ?').bind(row.id, item.slot),
      db.prepare(WEAR_ITEM).bind(item.slot, item.id, row.id),
    ]),
    db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(row.id),
  ]);
  return respond(context, session, off);
}

// A favourite stays (favorites.js): its star comes off first. So it does
// below, at the scrapper's. The gem set in the item falls out and goes
// back to the minerals (757 B), as from an item sold.
export async function discardItem(context) {
  const { session, player } = await requirePlayer(context);
  const item = findItem(player, context.params.id);
  if (item.equippedSlot) throw new ApiError(409, 'equipped', 'Najpierw zdejmij ten przedmiot.');
  requireOffRack(player, item);
  requireUnmarked(player, 'discard', item);
  const db = context.env.DB;
  const gem = gemBack(item, player.row.id);
  const results = await atomically(
    db,
    [
      unmarked(db, player.row.id, [item.id]),
      // The version moves with the bag, also without a gem to give back.
      db.prepare(`UPDATE characters SET version = version + 1${gem.sql} WHERE id = ?`).bind(...gem.binds, player.row.id),
      db.prepare('DELETE FROM items WHERE id = ? AND character_id = ? AND slot IS NULL').bind(item.id, player.row.id),
    ],
    () => favoriteRefusal('discard'),
  );
  const gone = results.at(-1).meta.changes === 1;
  return json({
    ...(gone && fallenGem(item) && { discarded: { gem: gemNamed(fallenGem(item)) } }),
    character: characterView(await loadPlayer(db, session.userId), context.now),
  });
}

// The scrapper buys every item in the bag of a rarity up to the chosen one
// ({ maxRarity }), or the items marked in the bag ({ ids }: sellMarked).
export async function sellItems(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  if (body.ids !== undefined) return sellMarked(context, session, player, body);
  const limit = content().rarities.findIndex((rarity) => rarity.id === body.maxRarity);
  if (limit === -1) throw new ApiError(400, 'invalid_rarity', 'Wybierz rzadkość.');
  const rank = (item) => content().rarities.findIndex((rarity) => rarity.id === item.rarity);
  // Upgraded items, and those with a gem set in them, are not sold by the
  // handful: too much went into them. Nor are the favourites (favorites.js).
  const marked = favoriteIds(player.row);
  const sold = bagItems(player).filter((item) => !(item.upgrade > 0) && !item.gem && !marked.has(item.id) && rank(item) <= limit);
  let count = 0;
  if (sold.length > 0) {
    // One transaction: the gold is counted from the items still there, then
    // they go, so a second tap at the same moment pays nothing twice; and
    // none of them is sold if it became a favourite meanwhile.
    const db = context.env.DB;
    const ids = sold.map((item) => item.id);
    const price = soldGold(player.row.id, sold, sellBonusOf(player, context.now));
    const results = await atomically(
      db,
      [
        unmarked(db, player.row.id, ids),
        db
          .prepare(`UPDATE characters SET gold = gold + ${price.sql}, version = version + 1 WHERE id = ?`)
          .bind(...price.binds, player.row.id),
        db.prepare('DELETE FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?))').bind(player.row.id, JSON.stringify(ids)),
      ],
      () => favoriteRefusal('sell'),
    );
    count = results[2].meta.changes;
  }
  const bonus = sellBonusOf(player, context.now);
  const gold = count === sold.length ? sold.reduce((sum, item) => sum + sellPrice(item, content(), bonus), 0) : 0;
  return json({
    sold: { count, gold },
    character: characterView(await loadPlayer(context.env.DB, session.userId), context.now),
  });
}

// The words of "Zaznacz do sprzedaży" in the request's language
// (data/buildings.json: the Skup złomu's `pick`).
const pickTexts = () => content().buildings.find((building) => building.effect.kind === 'sellPrice').pick;

// The marked items' rows: the character's, in its bag, as SQL after WHERE,
// with the character's id and the ids as a JSON list bound.
const MARKED_IN_BAG = 'character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?))';

// "Zaznacz do sprzedaży" in the bag (a player's idea the author wants,
// 19.11.2026: „możliwość zaznaczania ich w plecaku do sprzedaży wybranych a
// nie całych rzadkości”): the scrapper buys the items marked ({ ids }), each
// for the price of its card with the Skup złomu's bonus (sellPrice). Every
// one must be the character's and in its bag: not worn, not on a
// Zbrojownia's rack and not a favourite. Upgraded ones and those with a gem
// set in them sell too, as from their cards, chosen one by one as they are,
// and the gem falls out and goes back to the minerals (757 B). All or none:
// the batch holds only while the character is as read and every marked item
// is still in its bag, so a second tap at the same moment sells nothing
// twice and says the character changed meanwhile; an id the character no
// longer has in its bag sells nothing either (a page that still shows an
// item sold elsewhere asks for the character again).
async function sellMarked(context, session, player, body) {
  const { errors } = pickTexts();
  const ids = markedIds(body, errors.none);
  const items = ids.map((id) => player.items.find((item) => item.id === id));
  if (items.includes(undefined)) throw new ApiError(404, 'item_not_found', errors.gone);
  if (items.some((item) => item.equippedSlot)) throw new ApiError(409, 'equipped', errors.worn);
  requireOffRack(player, ...items);
  requireUnmarked(player, 'sell', ...items);
  const { row } = player;
  const bonus = sellBonusOf(player, context.now);
  const list = JSON.stringify(ids);
  const prices = items.map((item) => `WHEN ${whole(item.id)} THEN ${whole(sellPrice(item, content(), bonus))}`).join(' ');
  const gems = gemsBackSql(row.id, items);
  const db = context.env.DB;
  await atomically(db, [
    sameVersion(db, row),
    assertion(db, `(SELECT COUNT(*) FROM items WHERE ${MARKED_IN_BAG}) = ?`, [row.id, list, ids.length]),
    db
      .prepare(`UPDATE characters SET gold = gold + (SELECT COALESCE(SUM(CASE id ${prices} ELSE 0 END), 0) FROM items WHERE ${MARKED_IN_BAG})${gems.sql}, version = version + 1 WHERE id = ?`)
      .bind(row.id, list, ...gems.binds, row.id),
    db.prepare(`DELETE FROM items WHERE ${MARKED_IN_BAG}`).bind(row.id, list),
  ]);
  return json({
    sold: {
      count: items.length,
      gold: items.reduce((sum, item) => sum + sellPrice(item, content(), bonus), 0),
      gems: items.map(fallenGem).filter(Boolean).map(gemNamed),
    },
    character: characterView(await loadPlayer(db, session.userId), context.now),
  });
}

// The scrapper buys one item from the bag, an upgraded one too: the "Sprzedaj"
// of its card (the author: "nie mogę sprzedać ulepszonych ... ani w skupie
// ani nigdzie"). The price is counted from the item still there, as above,
// and so is the gem set in it, which falls out and goes back to the
// minerals (757 B).
export async function sellItem(context) {
  const { session, player } = await requirePlayer(context);
  const item = findItem(player, context.params.id);
  if (item.equippedSlot) throw new ApiError(409, 'equipped', 'Najpierw zdejmij ten przedmiot.');
  requireOffRack(player, item);
  requireUnmarked(player, 'sell', item);
  const db = context.env.DB;
  const bonus = sellBonusOf(player, context.now);
  const price = soldGold(player.row.id, [item], bonus);
  const gem = gemBack(item, player.row.id);
  const results = await atomically(
    db,
    [
      unmarked(db, player.row.id, [item.id]),
      db.prepare(`UPDATE characters SET gold = gold + ${price.sql}${gem.sql}, version = version + 1 WHERE id = ?`).bind(...price.binds, ...gem.binds, player.row.id),
      db.prepare('DELETE FROM items WHERE id = ? AND character_id = ? AND slot IS NULL').bind(item.id, player.row.id),
    ],
    () => favoriteRefusal('sell'),
  );
  const count = results[2].meta.changes;
  return json({
    sold: { count, gold: count === 1 ? sellPrice(item, content(), bonus) : 0, ...(count === 1 && fallenGem(item) && { gem: gemNamed(fallenGem(item)) }) },
    character: characterView(await loadPlayer(context.env.DB, session.userId), context.now),
  });
}

// What wearing the item (or taking it off) would change: the combat values the
// stats screen shows, now and after, each change as the game shows it, and
// the verdict by every attribute's worth in a fight, as the Moc counts it
// (gearVerdict in preview.js, 1713 A; before, along the class's proposed
// path of points). With
// `?upgrades=off`, "Bez ulepszeń i kamieni" on a bag item's card: the changes
// and the verdict as if nothing had been put into it or the item worn in its
// slot, and those two items' lines so, for the card's comparison
// (compareWithoutUpgrades in preview.js).
export async function previewItem(context) {
  const { player } = await requirePlayer(context);
  const item = findItem(player, context.params.id);
  const character = engineCharacter(player.row);
  const worn = equippedItems(player);
  if (!item.equippedSlot && new URL(context.request.url).searchParams.get('upgrades') === 'off') {
    // In the simplified mode the two items' Moc so, too (itemPowers in characters.js).
    const power = simpleOn(player.row) && characterPower(player, item, true);
    return json({ itemId: item.id, equipped: false, ...compareWithoutUpgrades(character, worn, item, content()), ...(power && { power }) });
  }
  const after = item.equippedSlot
    ? worn.filter((candidate) => candidate.id !== item.id)
    : [...worn.filter((candidate) => candidate.equippedSlot !== item.slot), item];
  const nowValues = combatValues(character, worn, content());
  const afterValues = combatValues(character, after, content());
  const view = (values) => ({
    damage: `${values.damageMin}–${values.damageMax}`,
    damageAverage: Math.round(values.damage * values.spell * 10) / 10,
    reduction: Math.round(values.reduction * 100),
    maxHp: values.maxHp,
    dodge: Math.round(values.dodge * 1000) / 10,
    crit: Math.round(values.crit * 1000) / 10,
  });
  // In the simplified mode (Ustawienia), the card's Moc (1690 A): the
  // character's now and after, the item's own (the character's with it
  // against its slot empty) and that of what its slot holds (null for an
  // empty slot or for the item worn itself), and the verdict by it alone.
  const judge = simpleOn(player.row) ? powerJudge(character, worn, content()) : null;
  const held = judge && !item.equippedSlot && worn.some((candidate) => candidate.slot === item.slot);
  const power = judge && {
    now: judge.now,
    after: item.equippedSlot ? judge.now - judge.worn(item.slot) : judge.power(item),
    item: item.equippedSlot ? judge.worn(item.slot) : judge.of(item).item,
    worn: held ? judge.worn(item.slot) : null,
  };
  return json({
    itemId: item.id,
    equipped: Boolean(item.equippedSlot),
    now: view(nowValues),
    after: view(afterValues),
    changes: valueChanges(nowValues, afterValues).changes,
    verdict: power ? powerVerdict(power.after - power.now) : gearVerdict(character, worn, after, content()),
    ...(power && { power }),
  });
}

// What a try at upgrading `item` takes of the goods (upgradePlan below),
// those the character lacks from the Skrzynia Konta (goodsAtHand): the ore,
// the materials and the Zwoje asked for; nothing where no try can be made.
export function upgradeHand(db, player, item, body, now) {
  const { level, next } = upgradeView(item, campBonus(campLevels(player.buildings, now, content()), 'upgradeCap', content()), content(), null, anvilDiscountOf(player));
  const scrolls = next && { ...(body.ward === true && next.breakChance > 0 && { 'ward-scroll': 1 }), ...(body.steady === true && level > 0 && { 'steady-scroll': 1 }) };
  const wants = next ? [...wantsOf('resource', { 'iron-ore': next.cost['iron-ore'] }), ...wantOfRarity(next.materials), ...wantsOf('scroll', scrolls)] : [];
  return goodsAtHand(db, player, wants, now);
}

// What one try at upgrading `item` on the camp's Kowadło takes, checked
// against what the character holds, or the error of what it lacks: the
// Kowadło's next level (`view`) with its price in gold and iron ore, from
// materialFrom on also pieces of materials of the item's rarity, any of
// them added up (481 B), the most plentiful material first (`taken`, by
// key: piecesOfRarity in the engine; nothing below materialFrom), and a
// Zwój ochronny where the item may break and the player asked for it
// (`body.ward`). The same for an item a companion wears, paid by the
// character (settlement.js). `week`: the factor of the week's upgrade
// chance now, with the guild's patron's from the Kącina (weeks.js, 1201
// A), for the try (rollUpgrade).
export function upgradePlan(player, item, body, now) {
  const cap = campBonus(campLevels(player.buildings, now, content()), 'upgradeCap', content());
  const week = weekFactorFor(player.row, now, 'upgrade');
  // Less gold with the Bractwo Kowali (590) and the guild's Kuźnia Gildii
  // (616 A), as the item card shows.
  const view = upgradeView(item, cap, content(), null, anvilDiscountOf(player), week);
  if (view.level >= view.max) throw new ApiError(409, 'max_upgrade', 'Ten przedmiot ma już najwyższe ulepszenie.');
  if (!view.next) {
    throw new ApiError(
      409,
      'anvil_level',
      view.cap === 0 ? 'Najpierw zbuduj Kowadło w obozie.' : `Kowadło na poziomie ${view.cap} ulepsza tylko do +${view.cap}.`,
    );
  }
  const { cost } = view.next;
  if (missingFor(cost, walletOf(player.row)).length > 0) {
    throw new ApiError(409, 'not_enough', 'Brakuje złota albo rudy żelaza na to ulepszenie.');
  }
  // `ward`: a Zwój ochronny on the Kowadło, only where the item may break.
  const warded = body.ward === true && view.next.breakChance > 0;
  if (warded && player.row.scrolls < 1) throw new ApiError(409, 'no_scroll', 'Nie masz Zwoju ochronnego. Zrobisz go w Systemowym Warsztacie albo kupisz u kowala w Kuźni.');
  // `steady`: a Zwój utrwalenia, only where a failure would take a level.
  const steady = body.steady === true && view.level > 0;
  if (steady && (player.row.steady_scrolls ?? 0) < 1) throw new ApiError(409, 'no_steady_scroll', 'Nie masz Zwoju utrwalenia. Zrobisz go w Systemowym Warsztacie albo kupisz u kowala w Kuźni.');
  const need = view.next.materials;
  const materials = JSON.parse(player.row.materials ?? '{}');
  const taken = need ? piecesOfRarity(materials, need, content()) : {};
  if (!taken) {
    const short = need.count - heldOfRarity(materials, need.rarity, content());
    throw new ApiError(409, 'no_material', `Brakuje ${short} szt. materiałów tej samej rzadkości co przedmiot (${content().raritiesById[need.rarity].name}).`);
  }
  return { view, cost, warded, steady, taken, week };
}

// A try's payment (upgradePlan) as the characters row's SQL: gold, iron ore,
// the scroll and the materials go (`set`, with its `binds`), and `enough`
// holds (with `enoughBinds`) while they are all there.
export function upgradePayment({ cost, warded, steady = false, taken }) {
  const ore = '$."iron-ore"';
  const materials = takenOff('materials', taken);
  return {
    set: `gold = gold - ?, resources = json_set(resources, ?, COALESCE(json_extract(resources, ?), 0) - ?), scrolls = scrolls - ?, steady_scrolls = steady_scrolls - ?, materials = ${materials.sql}`,
    binds: [cost.gold, ore, ore, cost['iron-ore'], warded ? 1 : 0, steady ? 1 : 0, ...materials.binds],
    enough: `gold >= ? AND COALESCE(json_extract(resources, ?), 0) >= ? AND scrolls >= ? AND steady_scrolls >= ? AND ${materials.enough}`,
    enoughBinds: [cost.gold, ore, cost['iron-ore'], warded ? 1 : 0, steady ? 1 : 0, ...materials.enoughBinds],
  };
}

// One try at upgrading an item on the camp's Kowadło, paid in gold and iron
// ore, from materialFrom on also in materials of the item's rarity, and
// rolled with a fresh seed (rollUpgrade in the engine). A failure takes the
// payment and a level, and from +7 on may break the item.
export async function upgradeItem(context) {
  const { session, player } = await requirePlayer(context);
  const item = findItem(player, context.params.id);
  // An item worn is upgraded at home; one in the bag also while away.
  requireUnworn(player, item, context.now);
  const body = context.request.headers.get('Content-Type') ? await readJson(context.request) : {};
  const db = context.env.DB;
  const hand = await upgradeHand(db, player, item, body, context.now);
  const plan = upgradePlan(hand.player, item, body, context.now);
  const { view, cost, warded, steady, taken } = plan;
  const row = player.row;
  const pay = upgradePayment(plan);
  // A Zbrojownia's set forgets an item that breaks.
  const sets = gearSetsOf(row);
  const inSet = sets.some((set) => set?.items.includes(item.id));

  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const outcome = rollUpgrade(item, createRng(roll), content(), { warded, steady, week: plan.week });
  // A broken item's gem falls out and goes back to the minerals (757 B),
  // with the payment of this try, which holds only with the item broken.
  const gem = outcome.result === 'broken' ? fallenGem(item) : null;
  const gemSet = gem ? addTo('minerals', { [gem]: 1 }) : { sql: '', binds: [] };
  const forget =
    outcome.result === 'broken' && inSet
      ? JSON.stringify({ ...JSON.parse(row.fortress ?? '{}'), sets: sets.map((set) => set && { ...set, items: set.items.filter((id) => id !== item.id) }) })
      : null;
  // The item changes only if it is as seen here (its level and last roll) and
  // the price (and the scroll) is still there; the payment only if this roll
  // was saved, and a broken item goes after that. So two taps at once make
  // and pay one try.
  const statements = [
    db
      .prepare(
        `UPDATE items SET data = json_set(data, '$.upgrade', ?, '$.lastRoll', ?)
         WHERE id = ? AND character_id = ?
           AND COALESCE(json_extract(data, '$.upgrade'), 0) = ? AND COALESCE(json_extract(data, '$.lastRoll'), '') = ?
           AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND ${pay.enough})`,
      )
      .bind(outcome.upgrade, roll, item.id, row.id, view.level, item.lastRoll ?? '', row.id, ...pay.enoughBinds),
    db
      .prepare(
        `UPDATE characters SET ${pay.set}${gemSet.sql}${forget ? ', fortress = ?' : ''}, version = version + 1 WHERE id = ? AND EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)`,
      )
      .bind(...pay.binds, ...gemSet.binds, ...(forget ? [forget] : []), row.id, item.id, roll),
    // An upgrade that came off moves the Próby Gildii's trial on, only with
    // this roll saved (guild-trials.js).
    ...trialProgress(db, row.id, { upgrades: outcome.result === 'success' ? 1 : 0 }, context.now, {
      sql: "EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)",
      binds: [item.id, roll],
    }),
    // Its Punkty Sławy (fame.js), the same way.
    ...upgradeFamePoints(db, row.id, outcome, context.now, { sql: "EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)", binds: [item.id, roll] }),
    // An upgrade that came off, counted among the feats the same way.
    ...featGains(db, row.id, { upgrades: outcome.result === 'success' ? 1 : 0 }, { sql: "EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)", binds: [item.id, roll] }),
    // And for the month's quest of the upgrades (quests.js, from 0.8.115).
    ...questStatements(db, player, context.now, { upgrades: outcome.result === 'success' ? 1 : 0 }, {
      sql: "EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)",
      binds: [item.id, roll],
    }),
  ];
  if (outcome.result === 'broken') {
    statements.push(db.prepare("DELETE FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?").bind(item.id, roll));
  }
  // The Zbrojownia's sets without the broken item are written whole, as
  // read: then all of it holds only while the character is as read, so
  // nothing the Warownia saved meanwhile (a training claimed, herbs
  // collected, a set saved) is undone.
  const itemChanged = () => new ApiError(409, 'item_changed', 'Przedmiot albo zapasy zmieniły się w międzyczasie. Spróbuj jeszcze raz.');
  const head = forget ? [sameVersion(db, row)] : [];
  const results = await hand.run([...head, ...statements], itemChanged);
  if (results[head.length].meta.changes !== 1) throw itemChanged();
  return json({
    ...hand.told,
    upgrade: {
      itemId: item.id,
      name: itemName(item, content()),
      result: outcome.result,
      from: view.level,
      to: outcome.upgrade,
      cost,
      // The pieces of materials it took, by key.
      ...(Object.keys(taken).length > 0 && { materials: taken }),
      ...(warded && { warded: true }),
      ...(outcome.saved && { saved: true }),
      ...(steady && { steadied: true }),
      ...(outcome.kept && { kept: true }),
      ...(gem && { gem: gemNamed(gem) }),
    },
    character: characterView(await loadPlayer(db, session.userId), context.now),
  });
}
