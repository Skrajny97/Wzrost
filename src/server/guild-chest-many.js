// Many things at once in the Skrzynia Gildii (guild-chest.js), as they are marked on its page
// since 28.12.2026 (3808; "Weź zaznaczone" and "Włóż zaznaczone", as in the Skrzynia Konta,
// chest.js): out of the chest (takeManyFromGuildChest) and into it (putManyInGuildChest), in
// one request each, by all the rules of a single thing: the level, the Nowicjusz's days, whom a
// thing waits for, the places of the bag and of the chest, what may leave the bag, how a thing
// comes back to the one who put it in and to the others, and a line of the log for each item
// and for each good. One thing marked that the character may not move refuses the request, as
// the page marks none of those.
//
// The goods go whole and take no place. The items come out in the order marked while the bag
// has places, and go in so while the chest has; the rest stay where they are. What another
// member took meanwhile, or the character no longer has, is passed over. The answer says how
// many moved of how many were asked for, how many were gone, and whether there was no room for
// the rest (`moved`).
//
// What moves moves in one batch, which holds only while the character is as read and each thing
// where it was (atomic.js), so two members who reach for the same things at once get each of
// them once. A batch that finds something changed under it reads all anew and tries again, a
// few times. The lists go into the statements as one JSON value each, so any number of things
// stays within D1's 100 bound values.

import { chestTakes, tradedLeaving } from '../engine/index.js';
import { assertion, raced, sameVersion } from './atomic.js';
import { bagCapacityOf, bagPlaces, characterView, loadPlayer, UNBOUND } from './characters.js';
import { GOODS_COLUMNS, goodView, heldOf } from './chest.js';
import { withoutFavorites } from './favorites.js';
import { deedDone, putNow, takenOut } from './guild-deeds.js';
import { answer, cardTexts, changed, chestFull, errors, FOR_MEMBER, forTaking, goodsOf, ITEMS, KINDS, logKept, member, memberFor, minLevel, notForTaking, requireFree, rules } from './guild-chest.js';
import { ApiError, readJson } from './http.js';
import { FOREIGN_KINDS, takenOff } from './market.js';
import { SCROLL_COLUMNS, scrollAdds } from './scroll-goods.js';
import { addedStacks } from './trades.js';

// More things than any chest shows, and how often a request tries while others move.
const MOST = 500;
const TRIES = 3;

const invalid = () => new ApiError(400, 'invalid_marks', errors().gone);
const wholeId = (id) => Number.isSafeInteger(id) && id > 0;

// The things a request marks: `items` by id and `goods` by kind and key (and out of the
// chest by whom they wait for, `forId`), at least one, each named once.
function askedMany({ items = [], goods = [] }, out) {
  if (!Array.isArray(items) || !Array.isArray(goods)) throw invalid();
  const all = items.length + goods.length;
  if (all === 0 || all > MOST || !items.every(wholeId)) throw invalid();
  const kinds = goods.map((one) => ({ kind: one?.kind, key: one?.key, forId: (out && one?.forId) || null }));
  if (!kinds.every(({ kind, key, forId }) => KINDS.includes(kind) && typeof key === 'string' && goodView(kind, key) && (forId === null || wholeId(forId)))) throw invalid();
  if (new Set(items).size !== items.length || new Set(kinds.map((one) => JSON.stringify(one))).size !== kinds.length) throw invalid();
  return { items, goods: kinds, all };
}

// Runs `move()`, which reads and writes, and again while its batch finds something changed.
async function again(move) {
  for (let tries = 1; ; tries += 1) {
    try {
      return await move();
    } catch (error) {
      if (!raced(error)) throw error;
      if (tries === TRIES) throw changed();
    }
  }
}

async function answered({ db, session, guild }, now, moved) {
  const after = await loadPlayer(db, session.userId);
  return answer(db, after, guild, now, { character: characterView(after, now), moved });
}

const IS_MEMBER = 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)';

/** POST /api/guild/chest/take-many { items: [id], goods: [{ kind, key, forId }] } */
export async function takeManyFromGuildChest(context) {
  const asked = askedMany(await readJson(context.request), true);
  return again(async () => {
    const found = await member(context);
    const { player, guild, db } = found;
    const { row } = player;
    const { now } = context;
    const { results } = await db
      .prepare(
        `SELECT c.id, c.data, c.put_by, c.puts, ${FOR_MEMBER} AS for_member, f.name AS for_name FROM guild_chest c LEFT JOIN characters f ON f.id = c.for_id
         WHERE c.guild_id = ? AND (c.id IN (SELECT value FROM json_each(?)) OR json_extract(c.data, '$.goods.kind') || ':' || json_extract(c.data, '$.goods.key') IN (SELECT value FROM json_each(?))) ORDER BY c.id`,
      )
      .bind(guild.id, JSON.stringify(asked.items), JSON.stringify(asked.goods.map(({ kind, key }) => `${kind}:${key}`)))
      .all();
    const rows = results.map((stored) => ({ ...stored, goods: goodsOf(JSON.parse(stored.data)) }));
    const itemRows = new Map(rows.filter((stored) => !stored.goods).map((stored) => [stored.id, stored]));
    const items = asked.items.map((id) => itemRows.get(id)).filter(Boolean);
    for (const stored of items) {
      const refused = notForTaking(stored, row, guild, now);
      if (refused) throw refused;
    }
    // Of a stack the pieces that are this character's to take: below the level, and of those
    // for another member, only its own.
    const goods = [];
    for (const { kind, key, forId } of asked.goods) {
      const lots = rows.filter((stored) => stored.goods?.kind === kind && stored.goods.key === key && stored.for_member === forId);
      if (lots.length === 0) continue;
      const free = lots.filter((stored) => !notForTaking(stored, row, guild, now));
      if (free.length === 0) throw notForTaking(lots[0], row, guild, now);
      const count = free.reduce((sum, stored) => sum + stored.goods.count, 0);
      const plan = chestTakes(
        free.map(({ id, put_by: characterId, goods: lot }) => ({ id, characterId, count: lot.count, traded: lot.traded ?? 0 })),
        row.id,
        count,
      );
      goods.push({ kind, key, count, lots: free, foreign: plan?.foreign ?? 0 });
    }
    const here = items.length + goods.length;
    if (here === 0) throw new ApiError(404, 'not_in_chest', errors().gone);
    const out = items.slice(0, Math.max(0, bagCapacityOf(player, now) - bagPlaces(player))).map((stored) => stored.id);
    if (out.length + goods.length === 0) throw new ApiError(409, 'bag_full', errors().bagFull);
    // What the character gets, column by column: the pieces of others as got from others.
    const adds = {};
    const others = {};
    const scrolls = {};
    for (const { kind, key, count, foreign } of goods) {
      if (kind === 'scroll') scrolls[key] = (scrolls[key] ?? 0) + count;
      else adds[GOODS_COLUMNS[kind]] = { ...adds[GOODS_COLUMNS[kind]], [key]: (adds[GOODS_COLUMNS[kind]]?.[key] ?? 0) + count };
      if (FOREIGN_KINDS.includes(kind) && foreign > 0) others[`${kind}:${key}`] = (others[`${kind}:${key}`] ?? 0) + foreign;
    }
    if (Object.keys(others).length > 0) adds.foreign_stacks = others;
    const columns = Object.entries(adds);
    const scrolled = scrollAdds(scrolls);
    const lots = goods.flatMap((good) => good.lots);
    const list = JSON.stringify(out);
    const taking = forTaking(row, now);
    // Each thing whole, for what the member did for its guild (guild-deeds.js).
    const whole = (stored) => ({ own: stored.put_by === row.id, puts: stored.puts, pieces: stored.goods?.count ?? 1, held: stored.goods?.count ?? 1 });
    const things = [...out.map((id) => [whole(itemRows.get(id))]), ...goods.map((good) => good.lots.map(whole))];
    await db.batch([
      sameVersion(db, row),
      assertion(
        db,
        `${IS_MEMBER} AND NOT EXISTS (SELECT 1 FROM json_each(?) AS n WHERE NOT EXISTS (
           SELECT 1 FROM guild_chest c WHERE c.id = json_extract(n.value, '$[0]') AND c.guild_id = ? AND json_extract(c.data, '$.goods.count') IS json_extract(n.value, '$[1]') AND ${taking.sql}))`,
        [row.id, guild.id, JSON.stringify([...out.map((id) => [id, null]), ...lots.map((stored) => [stored.id, stored.goods.count])]), guild.id, ...taking.binds],
      ),
      ...(out.length > 0
        ? [
            db
              .prepare("INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) SELECT c.guild_id, 'take', ?, NULL, c.data, ? FROM json_each(?) AS n JOIN guild_chest c ON c.id = n.value WHERE c.guild_id = ? ORDER BY n.key")
              .bind(row.name, now, list, guild.id),
            // One it put in itself comes back as it was, any other as from a trade.
            db
              .prepare(
                `INSERT INTO items (character_id, slot, data, created_at)
                 SELECT ?, NULL, CASE WHEN c.put_by = ? THEN c.data ELSE json_set(c.data, '$.traded', 1) END, c.created_at FROM json_each(?) AS n JOIN guild_chest c ON c.id = n.value WHERE c.guild_id = ? ORDER BY n.key`,
              )
              .bind(row.id, row.id, list, guild.id),
          ]
        : []),
      ...(goods.length > 0 ? [goodsLogged(db, guild, row.name, 'take', null, goods, now)] : []),
      db.prepare('DELETE FROM guild_chest WHERE guild_id = ? AND id IN (SELECT value FROM json_each(?))').bind(guild.id, JSON.stringify([...out, ...lots.map((stored) => stored.id)])),
      db
        .prepare(`UPDATE characters SET ${columns.map(([column]) => `${column} = ${addedStacks(column)}, `).join('')}version = version + 1${scrolled.sql} WHERE id = ?`)
        .bind(...columns.map(([, counts]) => JSON.stringify(counts)), ...scrolled.binds, row.id),
      ...takenOut(db, guild.id, row.id, things, now).statements,
      logKept(db, guild.id),
    ]);
    return answered(found, now, { count: out.length + goods.length, of: asked.all, gone: asked.all - here, full: out.length < items.length });
  });
}

/** POST /api/guild/chest/put-many { items: [itemId], goods: [{ kind, key }], forId } */
export async function putManyInGuildChest(context) {
  const body = await readJson(context.request);
  const asked = askedMany(body, false);
  return again(async () => {
    const found = await member(context);
    const { player, guild, db } = found;
    const { row } = player;
    const { now } = context;
    if (row.level < minLevel()) throw new ApiError(403, 'chest_level', cardTexts().level);
    const own = new Map(player.items.map((item) => [item.id, item]));
    const items = asked.items.map((id) => own.get(id)).filter(Boolean);
    requireFree(player, ...items);
    const goods = asked.goods.map(({ kind, key }) => ({ kind, key, count: heldOf(row, GOODS_COLUMNS[kind], key) })).filter(({ count }) => Number.isSafeInteger(count) && count > 0);
    const here = items.length + goods.length;
    if (here === 0) throw new ApiError(404, 'item_not_found', errors().noItem);
    const forMember = await memberFor(db, guild, row, body.forId);
    const forId = forMember?.id ?? null;
    const { capacity } = rules();
    const { count: taken } = await db.prepare(`SELECT COUNT(*) AS count FROM guild_chest WHERE guild_id = ? AND ${ITEMS}`).bind(guild.id).first();
    const into = items.slice(0, Math.max(0, capacity - taken)).map((item) => item.id);
    if (into.length + goods.length === 0) throw chestFull();
    // The stacks leave their columns whole, a scroll its own; the pieces got from others go
    // in marked so (tradedLeaving), to come back as they were.
    const got = JSON.parse(row.foreign_stacks ?? '{}');
    const leaving = {};
    const scrolls = {};
    for (const good of goods) {
      if (good.kind === 'scroll') scrolls[good.key] = -good.count;
      else leaving[GOODS_COLUMNS[good.kind]] = { ...leaving[GOODS_COLUMNS[good.kind]], [good.key]: good.count };
      good.traded = FOREIGN_KINDS.includes(good.kind) ? tradedLeaving(got[`${good.kind}:${good.key}`] ?? 0, good.count, good.count) : 0;
    }
    const columns = Object.entries(leaving).map(([column, counts]) => ({ column, ...takenOff(column, counts) }));
    const scrolled = scrollAdds(scrolls);
    const list = JSON.stringify(into);
    // Its own lots of the goods for the same member, and the pieces that join them.
    const pieces = JSON.stringify(goods.map(({ kind, key, count, traded }) => [kind, key, count, traded]));
    const OF_PIECE = "json_extract(c.data, '$.goods.kind') = json_extract(p.value, '$[0]') AND json_extract(c.data, '$.goods.key') = json_extract(p.value, '$[1]')";
    const OWN_LOT = 'c.guild_id = ? AND c.put_by = ? AND c.for_id IS ?';
    const lot = [guild.id, row.id, forId];
    const joined = (at) => `(SELECT json_extract(p.value, '$[${at}]') FROM json_each(?) AS p WHERE ${OF_PIECE})`;
    await db.batch([
      sameVersion(db, row),
      assertion(
        db,
        `${IS_MEMBER} AND (? IS NULL OR ${IS_MEMBER}) AND (SELECT COUNT(*) FROM guild_chest WHERE guild_id = ? AND ${ITEMS}) + ? <= CASE WHEN ? = 0 THEN 1e9 ELSE ? END
         AND (SELECT COUNT(*) FROM items WHERE character_id = ? AND slot IS NULL AND ${UNBOUND} AND id IN (SELECT value FROM json_each(?))) = ?`,
        [row.id, guild.id, forId, forId, guild.id, guild.id, into.length, into.length, capacity, row.id, list, into.length],
      ),
      ...(into.length > 0
        ? [
            db
              .prepare(
                `INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, for_id, put_at, puts)
                 SELECT ?, i.data, i.created_at, ?, ?, ?, ?, ? FROM json_each(?) AS n JOIN items i ON i.id = n.value WHERE i.character_id = ? AND i.slot IS NULL ORDER BY n.key`,
              )
              .bind(guild.id, row.id, row.name, forId, now, JSON.stringify([putNow(now)]), list, row.id),
            db
              .prepare("INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) SELECT ?, 'put', ?, ?, i.data, ? FROM json_each(?) AS n JOIN items i ON i.id = n.value WHERE i.character_id = ? AND i.slot IS NULL ORDER BY n.key")
              .bind(guild.id, row.name, forMember?.name ?? null, now, list, row.id),
            db.prepare('DELETE FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?))').bind(row.id, list),
          ]
        : []),
      ...(goods.length > 0
        ? [
            db
              .prepare(
                `INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, for_id, put_at)
                 SELECT ?, json_object('goods', json_object('kind', json_extract(p.value, '$[0]'), 'key', json_extract(p.value, '$[1]'), 'count', 0, 'traded', 0)), ?, ?, ?, ?, ? FROM json_each(?) AS p
                 WHERE NOT EXISTS (SELECT 1 FROM guild_chest c WHERE ${OWN_LOT} AND ${OF_PIECE}) ORDER BY p.key`,
              )
              .bind(guild.id, now, row.id, row.name, forId, now, pieces, ...lot),
            db
              .prepare(
                `UPDATE guild_chest AS c SET put_at = ?, data = json_set(c.data, '$.goods.count', CAST(json_extract(c.data, '$.goods.count') + ${joined(2)} AS INTEGER), '$.goods.traded', CAST(COALESCE(json_extract(c.data, '$.goods.traded'), 0) + ${joined(3)} AS INTEGER)),
                   puts = json_insert(COALESCE(c.puts, '[]'), '$[#]', json_array(?, ${joined(2)}))
                 WHERE c.id IN (SELECT MIN(c.id) FROM guild_chest c JOIN json_each(?) AS p ON ${OF_PIECE} WHERE ${OWN_LOT} GROUP BY p.key)`,
              )
              .bind(now, pieces, pieces, putNow(now)[0], pieces, pieces, ...lot),
            goodsLogged(db, guild, row.name, 'put', forMember?.name ?? null, goods, now),
          ]
        : []),
      // A favourite no longer, once in the chest, as at a single "Włóż".
      db
        .prepare(`UPDATE characters SET ${columns.map(({ column, sql }) => `${column} = ${sql}, `).join('')}favorites = ${withoutFavorites}, version = version + 1${scrolled.sql} WHERE id = ?`)
        .bind(...columns.flatMap(({ binds }) => binds), list, ...scrolled.binds, row.id),
      deedDone(db, guild.id, row.id, 'chest_put', into.length + goods.length, now),
      logKept(db, guild.id),
    ]);
    return answered(found, now, { count: into.length + goods.length, of: asked.all, gone: asked.all - here, full: into.length < items.length });
  });
}

// A line of the log for each good that moved, with how many pieces of it.
const goodsLogged = (db, guild, name, kind, forName, goods, now) =>
  db
    .prepare('INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) SELECT ?, ?, ?, ?, value, ? FROM json_each(?) ORDER BY key')
    .bind(guild.id, kind, name, forName, now, JSON.stringify(goods.map(({ kind: of, key, count }) => ({ goods: { kind: of, key, count } }))));
