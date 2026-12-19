// The Przechowalnia of the Warsztat and the Szlifiernia (842, the author,
// 12.11.2026: "Niech w warsztacie będzie przechowalnia niech to nie trafia
// od razu do plecaka i można od razu z pozycji przechowalni rozbierać i
// sprzedawać wyprodukowane albo wlozyc do plecaka jesli jest miejsce"): what
// the orders of the character and of its Awatar make waits here, out of the
// bag and with no limit (storage_items, migration 0120; workshop.js and
// jewelcraft.js put it there). The items marked on the page ({ ids }) go to
// the bag, all of them while it has room for all, to the scrapper for the
// bag's price, or onto the Stół rozbiórki, as the bag's "Rozbierz kilka"
// does (salvageOrders in crafting.js). Each counts only the items still
// there, so two taps at once do it once. Since 30.11.2026 the player
// chooses here where what is made goes (made_to_bag, madeItems): here, or
// into the bag while it has room.

import { campLevels, sellPrice } from '../engine/index.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { content } from './content.js';
import { bagCapacityOf, bagPlaces, characterView, itemPowers, loadPlayer, requirePlayer } from './characters.js';
import { markedIds, salvageOrders } from './crafting.js';
import { ApiError, json, readJson } from './http.js';
import { sellBonusWith } from './perks.js';

// The most of a body of marked items: the Przechowalnia has no limit, and
// a list of its items' ids outgrows the 4 KB of other bodies from about 500
// items (1.12.2026: a player could do nothing with about 1200 amulets there,
// „Za dużo danych w żądaniu”). 64 KB holds the ids of about 9000 items.
const MARKED_BYTES = 64 * 1024;

// The character and the items it marked, all of them still in its
// Przechowalnia.
async function marked(context) {
  const { session, player } = await requirePlayer(context);
  const ids = markedIds(await readJson(context.request, MARKED_BYTES), 'Zaznacz przedmioty w Przechowalni.');
  const items = ids.map((id) => player.stored.find((item) => item.id === id));
  if (items.includes(undefined)) throw new ApiError(404, 'item_not_found', 'Któregoś z tych przedmiotów nie ma już w Przechowalni.');
  return { session, player, ids, list: JSON.stringify(ids), items };
}

// The marked rows of the character's Przechowalnia, as SQL after WHERE.
const MARKED = 'character_id = ? AND id IN (SELECT value FROM json_each(?))';

const answer = async (context, session, result) => json({ ...result, character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });

// "Do plecaka": the marked items into the bag, all of them or none, while
// it has room for every one. Saved only while the character is as read and
// every item is still there, so the room counted is the bag's now.
// GET /api/professions/storage/power?id=: in the simplified mode (1690 A),
// what an item of the Przechowalnia would give the character and each
// companion who can put it on now (itemPowers), asked for when its card
// unfolds, as the Przechowalnia holds too many to count them all at once.
export async function getStoredPower(context) {
  const { player } = await requirePlayer(context);
  const id = Number(new URL(context.request.url).searchParams.get('id'));
  const item = player.stored.find((one) => one.id === id);
  if (!item) throw new ApiError(404, 'item_not_found', 'Tego przedmiotu nie ma już w Przechowalni.');
  return json(itemPowers(player, item));
}

export async function takeStored(context) {
  const { session, player, ids, list, items } = await marked(context);
  const { row } = player;
  const free = bagCapacityOf(player, context.now) - bagPlaces(player);
  if (items.length > free) {
    throw new ApiError(409, 'bag_full', `Na zaznaczone przedmioty (${items.length}) brakuje miejsca w plecaku: wolnych miejsc jest ${Math.max(0, free)}.`);
  }
  const db = context.env.DB;
  await atomically(db, [
    sameVersion(db, row),
    assertion(db, `(SELECT COUNT(*) FROM storage_items WHERE ${MARKED}) = ?`, [row.id, list, ids.length]),
    db.prepare('UPDATE characters SET version = version + 1 WHERE id = ? AND version = ?').bind(row.id, row.version),
    db.prepare(`INSERT INTO items (character_id, slot, data, created_at) SELECT character_id, NULL, data, created_at FROM storage_items WHERE ${MARKED} ORDER BY id`).bind(row.id, list),
    db.prepare(`DELETE FROM storage_items WHERE ${MARKED}`).bind(row.id, list),
  ]);
  return answer(context, session, { taken: { count: items.length } });
}

// A number written into a query, which must be a whole one.
const whole = (value) => {
  if (!Number.isSafeInteger(value)) throw new Error(`Not a whole number: ${value}`);
  return value;
};

// "Sprzedaj": the scrapper buys the marked items for the bag's price, with
// the Skup złomu's bonus (sellPrice). The gold is summed in the batch over
// the rows still there, as the bag's sale does (soldGold in inventory.js),
// so an item sold twice at once pays once. The answer tells the gold paid
// for the rows the batch took: one gone meanwhile pays nothing, and the
// others pay what they paid (the code review, 13.11.2026: the answer said
// 0 gold then). The prices go as one bound list of [id, price], not written
// into the query, so it stays short however many items there are (a query
// of D1 holds at most 100 KB).
export async function sellStored(context) {
  const { session, player, list, items } = await marked(context);
  const { row } = player;
  const bonus = sellBonusWith(player.row, campLevels(player.buildings, context.now, content()));
  const prices = JSON.stringify(items.map((item) => [whole(item.id), whole(sellPrice(item, content(), bonus))]));
  const db = context.env.DB;
  const [, gone] = await db.batch([
    db
      .prepare(
        `UPDATE characters SET gold = gold + (SELECT COALESCE(SUM(json_extract(p.value, '$[1]')), 0) FROM json_each(?) AS p
           WHERE json_extract(p.value, '$[0]') IN (SELECT id FROM storage_items WHERE ${MARKED})), version = version + 1 WHERE id = ?`,
      )
      .bind(prices, row.id, list, row.id),
    db.prepare(`DELETE FROM storage_items WHERE ${MARKED} RETURNING id`).bind(row.id, list),
  ]);
  const taken = new Set(gone.results.map((one) => one.id));
  const sold = items.filter((item) => taken.has(item.id));
  const gold = sold.reduce((sum, item) => sum + sellPrice(item, content(), bonus), 0);
  return answer(context, session, { sold: { count: sold.length, gold } });
}

// "Rozbierz": the marked items onto the Stół rozbiórki, as the bag's
// "Rozbierz kilka" (salvageOrders in crafting.js), all of them or none; an
// order taken off the queue gives them back here.
export async function salvageStored(context) {
  const { session, player, items } = await marked(context);
  return answer(context, session, { salvaged: await salvageOrders(context, player, items, { stored: true }) });
}

// "Gotowe przedmioty trafiają:" (the author, 30.11.2026: „Niech po
// zakończonym Rzemiośle i wszystkich innych adekwatnych działaniach np.
// Jubilerstwo - gracz, jeśli ma miejsce w Plecaku, ma prawo zdecydować czy
// rzecz wyląduje w Plecaku czy w Przechowalni”): { to: 'bag' } sends what
// the Warsztat and the Szlifiernia make into the bag while it has room, the
// rest here, and { to: 'storage' } all of it here, as before (842). Saved
// at once, as it comes, as a member's choice of potions for its Drużyna
// (parties.js): the claim of a work reads it with the character (madeItems).
export async function setDestination(context) {
  const { session, player } = await requirePlayer(context);
  const { to } = await readJson(context.request);
  if (to !== 'bag' && to !== 'storage') throw new ApiError(400, 'invalid_destination', 'Wybierz, dokąd mają trafiać gotowe przedmioty.');
  await context.env.DB.prepare('UPDATE characters SET made_to_bag = ? WHERE id = ?').bind(to === 'bag' ? 1 : 0, player.row.id).run();
  return answer(context, session, {});
}

// Where the items a work of the Warsztat or the Szlifiernia made (`items`)
// go at its claim, by the player's choice (setDestination): with the bag
// chosen, as many as its free places hold, the first made first, into the
// bag, and the rest into the Przechowalnia; otherwise all of them there, as
// before (842). Gives `bag`, how many went into the bag (null without the
// bag chosen, for the report's line, madeWhere in the engine), and the
// statements that put them there. The free places are those of the
// character as read: every claim's batch holds only while the character is
// still as read (workClaim in professions.js, the Awatar's claim and a
// Drużyna's claim for its member too), and the version moves with the bag,
// so no claim or take at the same moment fills it past its places.
export function madeItems(db, player, items, now) {
  const { row } = player;
  const free = () => bagCapacityOf(player, now) - bagPlaces(player);
  const bag = row.made_to_bag ? Math.min(items.length, Math.max(0, free())) : null;
  const intoBag = db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)');
  const intoStorage = db.prepare('INSERT INTO storage_items (character_id, data, created_at) VALUES (?, ?, ?)');
  return {
    bag,
    statements: items.map((item, index) => (index < (bag ?? 0) ? intoBag : intoStorage).bind(row.id, JSON.stringify(item), now)),
  };
}
