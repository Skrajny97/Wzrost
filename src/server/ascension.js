// Gwiazdki at the Zaklinaczka in the Osada (1180 B–1184 A; the engine's
// ascension.js): the items at the Kowadło's highest upgrade, worn, worn by
// a hired companion (since 1.12.2026) or in the bag, with their stars and
// what the next one takes, and one try at it. The try is rolled with the
// server's fresh seed; a success sets the star, a failure takes the payment
// only, and the next try has a higher chance. Each try grows the relation with her, as her zaklęcia do.

import { createRng, itemLines, itemName, maxStars, maxUpgrade, nextStar, rollStar, starBlock, starCost, starStanding, wantsOf } from '../engine/index.js';
import { goodsAtHand } from './at-hand.js';
import { characterView, loadPlayer, requirePlayer, requireUnworn, settlementBoard } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { ApiError, json, readJson } from './http.js';
import { takenOff } from './market.js';
import { withRelation } from './relations.js';
import { companionChanged, companionItemOf, requireCompanionHome, requireOpen, serviceItems, settingFollows, settlementOf, settlementView, wearView } from './settlement.js';

const tuning = () => content().settlement.ascension;
// The parts the item's next star takes, those the character lacks from the
// Skrzynia Konta (at-hand.js).
const starHand = (context, player, item) => {
  const next = nextStar(item, content());
  return goodsAtHand(context.env.DB, player, next ? wantsOf('part', { [next.part]: next.count }) : [], context.now);
};

// What the page shows in the Zaklinaczka's "Gwiazdki" (the words come with
// the game's content, publicContent): whether her relation lets her set
// stars, and if not the standing and the points still to it; and each item
// at +10, the worn ones first, then those the hired companions wear, then
// the bag (serviceItems), with its stars and the next star's chance and
// price, the parts held beside it.
export function ascensionView(player, stored) {
  if (!tuning()) return null;
  const parts = JSON.parse(player.row.parts ?? '{}');
  const standing = starStanding(stored.relations?.[tuning().resident] ?? 0, content());
  const top = maxUpgrade(content());
  const entries = serviceItems(player, stored).filter(({ item }) => (item.upgrade ?? 0) >= top);
  return {
    open: standing.open,
    standing: standing.name,
    toGo: standing.toGo,
    items: entries.map((entry) => {
      const { item } = entry;
      const next = nextStar(item, content());
      return {
        id: item.id,
        name: itemName(item, content()),
        rarity: item.rarity,
        ...wearView(entry),
        stars: item.stars ?? 0,
        next: next && { star: next.star, chance: next.chance, gold: next.gold, part: next.part, partName: content().partsById[next.part].name, count: next.count, have: parts[next.part] ?? 0 },
      };
    }),
  };
}

// POST /api/settlement/stars { itemId, stars }: one try at the next star of
// an item at +10, a worn one at home (as every change of the gear), one in
// the bag also while away. `stars`: those the page showed on it, so a tap on
// a page gone stale is refused rather than paying for a star the player did
// not see (the next one's price is half again as much). The item changes only
// if it is as read (its stars and its last roll), the character too and the
// payment still there, and the payment goes only once this roll is saved:
// two taps at once make and pay one try. With { companionId, slot } in place
// of the item, the one a hired companion wears (ascendOnCompanion).
export async function ascendAtEnchantress(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'enchanter');
  const body = await readJson(context.request);
  if (body.companionId !== undefined) return ascendOnCompanion(context, session, player, body);
  const item = player.items.find((candidate) => String(candidate.id) === String(body.itemId));
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  requireUnworn(player, item, context.now);
  const changed = () => new ApiError(409, 'item_changed', tuning().texts.errors.changed);
  const stars = item.stars ?? 0;
  if (body.stars !== undefined && body.stars !== stars) throw changed();
  const stored = settlementOf(row);
  const { resident, relationGain } = tuning();
  const hand = await starHand(context, player, item);
  const block = starBlock(item, { gold: row.gold, parts: JSON.parse(hand.player.row.parts ?? '{}'), relation: stored.relations[resident] ?? 0 }, content());
  if (block) throw new ApiError(409, block.code, block.message);
  const cost = starCost(item, stars + 1, content());
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const outcome = rollStar(item, createRng(roll), content());
  const next = { ...stored, relations: withRelation(row, stored, { [resident]: relationGain }, context.now).relations };
  const pay = takenOff('parts', { [cost.part]: cost.count });
  const db = context.env.DB;
  const [saved] = await hand.run([
    db
      .prepare(
        `UPDATE items SET data = json_set(data, '$.stars', ?, '$.starTries', ?, '$.lastRoll', ?)
         WHERE id = ? AND character_id = ?
           AND COALESCE(json_extract(data, '$.stars'), 0) = ? AND COALESCE(json_extract(data, '$.lastRoll'), '') = ?
           AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ? AND gold >= ? AND ${pay.enough})`,
      )
      .bind(outcome.stars, outcome.tries, roll, item.id, row.id, stars, item.lastRoll ?? '', row.id, row.version, cost.gold, ...pay.enoughBinds),
    db
      .prepare(`UPDATE characters SET gold = gold - ?, parts = ${pay.sql}, settlement = ?, version = version + 1 WHERE id = ? AND EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)`)
      .bind(cost.gold, ...pay.binds, JSON.stringify(next), row.id, item.id, roll),
  ], changed);
  if (saved.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({
    ...hand.told,
    stars: starsResult(item.id, item, outcome, cost),
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// A try at the next star of the item a hired companion wears (gracz (poz.
// 213), 1.12.2026: „możliwość ulepszania zaklinania przedmiotów prosto z
// ekwipunku towarzyszy”), by the rules of the character's own items: the
// standing with her, the chances, the price, the stars the page showed and
// the relation's growth. While the companion is away on an exploration it
// waits, as at the Kowadło on its page; one in the Kwatery is served also
// while the character explores. The item, kept in the Osada's record, and
// the payment are saved in one statement, only while the character is as
// read, so two taps at once make and pay one try.
async function ascendOnCompanion(context, session, player, body) {
  const { row } = player;
  const stored = settlementOf(row);
  const { companion, slot, item, id } = companionItemOf(stored, body);
  requireCompanionHome(player, companion, context.now);
  const changed = () => new ApiError(409, 'item_changed', tuning().texts.errors.changed);
  const stars = item.stars ?? 0;
  if (body.stars !== undefined && body.stars !== stars) throw changed();
  const { resident, relationGain } = tuning();
  const hand = await starHand(context, player, item);
  const block = starBlock(item, { gold: row.gold, parts: JSON.parse(hand.player.row.parts ?? '{}'), relation: stored.relations[resident] ?? 0 }, content());
  if (block) throw new ApiError(409, block.code, block.message);
  const cost = starCost(item, stars + 1, content());
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const outcome = rollStar(item, createRng(roll), content());
  const starred = { ...item, stars: outcome.stars, starTries: outcome.tries, lastRoll: roll };
  const next = { ...companionChanged(stored, companion, slot, starred), relations: withRelation(row, stored, { [resident]: relationGain }, context.now).relations };
  const pay = takenOff('parts', { [cost.part]: cost.count });
  const saved = JSON.stringify(next);
  const db = context.env.DB;
  const [result] = await hand.run([
    db
      .prepare(`UPDATE characters SET gold = gold - ?, parts = ${pay.sql}, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ? AND ${pay.enough}`)
      .bind(cost.gold, ...pay.binds, saved, row.id, row.version, cost.gold, ...pay.enoughBinds),
    ...settingFollows(db, row, companion.id, slot, item, starred, saved),
  ], changed);
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({
    ...hand.told,
    stars: starsResult(id, item, outcome, cost),
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// A try's result for its sheet: the item (by its id in the lists), the
// stars before and after, what it cost, and each of the item's numbers
// before the try and now, as the comparisons count them (itemLines), for
// what a star raised.
function starsResult(itemId, item, outcome, cost) {
  const was = new Map(itemLines(item, content()).map((line) => [line.id, line.text]));
  const gains = itemLines({ ...item, stars: outcome.stars }, content()).map(({ id, label, text }) => ({ label, before: was.get(id) ?? null, after: text }));
  return {
    itemId,
    name: itemName(item, content()),
    result: outcome.result,
    from: item.stars ?? 0,
    to: outcome.stars,
    max: maxStars(content()),
    gold: cost.gold,
    part: { id: cost.part, name: content().partsById[cost.part].name, count: cost.count },
    gains,
  };
}
