// The Skrzynia Gildii (data/guilds.json `chest`; DECISIONS.md, "Skrzynia
// Gildii"; the author, 10.11.2026: „Wspólna skrzynia Gildii, w której można
// równocześnie zostawiać przedmioty bez przypisania do jakiegokolwiek
// gracza, zeby kazdy mogl wziąć lub z przypisaniem do konkretnego gracza w
// Gildii. Cel takiego rozwiązania to brak konieczności bycia online przez
// obydwu członków Gildii na raz.”): a member puts an item from its bag in
// the guild's chest "Dla wszystkich", for any member to take, or "Dla:" one
// member, for that one alone, and the one who put it may take it back while
// it waits. Up to `capacity` items in a guild's chest. What may go in is
// what the Skrzynia Konta (chest.js) and the Wymiana (trades.js) let move:
// an item of the bag, not worn, not on a rack of the Zbrojownia
// (requireOffRack), and not one a gem is being set in (by the character or
// by its Awatar, jewelcraft.js), since that work would set it in an item
// gone. An item keeps all its data (its upgrade, gem, rarity, Tier) and when
// it was made; the one who put it in takes it back as it was, any other
// character gets it marked as from a trade (data.traded), which its
// Encyklopedia leaves out, as a Wymiana's. Taking needs a place in the bag.
// The chest shows who put each item in, for whom and when, and its log the
// last `log` moves (who put or took what, and when). An item left for a
// member who leaves the guild is for all from then on, and a member who
// leaves no longer takes its own items back (chestReleased, in guildRemoval,
// guilds.js). A guild goes once its last member leaves, so the last member
// leaves only with the chest empty (lastLeavesEmpty, guilds.js: leaveGuild);
// the deletion of a character or an account, which ends a guild too,
// takes its chest and log with it (chestsGone).
//
// The guild that wins a war (guild-wars.js, 799 A) gets its war chest's
// items here, for all, from the war chest rather than from a member
// (`source` 'war'), and the log tells of them in the page's language.
//
// Items go in and come out from the players' Wymiana's level
// (community.json trade.minLevel), the character's own and that of the
// member an item is left for, as in both Wymiany and the Prośby Gildii (826 A,
// 830 A: „żeby nowe postacie z innych kont nie przekazywały zdobyczy głównej
// postaci”): a guild takes members from the 5th level, so without it a new
// character of another account passed its loot to the main one through the
// chest (the code review, 0.2.70). A character below it still takes back
// what it put in itself, and its yellow dot waits for the level.
//
// Beside the items the chest keeps what the Plecak has in its other pockets
// (the author, 25.12.2026: „Dodaj podziały w Skrzyni Gildii, tak by limit 50
// miejsc obejmował tylko przedmioty, a cała reszta kategorii była możliwa do
// działania tak jak w Plecaku.”): materials, parts, the Kowadło's scrolls,
// herbs, potions, minerals and the Spiżarnia's fish, crops and dishes, any
// number of them, none taking a place of the chest.
//
// Many things at once, as marked on the page: guild-chest-many.js.
//
// Each put and take counts among what the member did for its guild this week
// (guild-deeds.js), for its card; a thing back with the one who put it in
// counts neither way.
//
// Every put and take is one batch with assertions at its head (atomic.js):
// the character as read, still in the guild, the item still in its bag or
// still in the chest, so two taps at once move an item once, and none is
// lost or doubled; a batch that fails on them changes nothing.

import { canUse, chestTakes, countedForm, gearKey, itemName, itemView, tradedLeaving, wearFromOf, wearersOf } from '../engine/index.js';
import { assertion, raced, sameVersion } from './atomic.js';
import { bagCapacityOf, bagPlaces, characterView, itemPowers, itemsInSetting, loadPlayer, requireOffRack, requireUnbound, UNBOUND } from './characters.js';
import { GOODS_COLUMNS, goodView, heldOf } from './chest.js';
import { content } from './content.js';
import { nameColorOf } from './cosmetics.js';
import { deedDone, putNow, takenOut } from './guild-deeds.js';
import { mayIn, maySql, rankIdOf, rightRefused, rightsOfRank } from './guild-rights.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { noviceDay } from './guilds.js';
import { withoutFavorites } from './favorites.js';
import { ApiError, json, readJson } from './http.js';
import { numberText } from './i18n.js';
import { FOREIGN_KINDS, counted as added, foreign, takenOff, teamOf, teamView } from './market.js';
import { mineralColor } from './professions-view.js';
import { SCROLL_COLUMNS } from './scroll-goods.js';

export const rules = () => content().guilds.chest;
export const minLevel = () => content().community.trade.minLevel;
const words = () => rules().texts;
export const errors = () => words().errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
export const member = (context) => requireMember(context, errors());

// "50 przedmiotów", "50 ruchów": a number with its noun.
const counted = (count, forms) => `${numberText(count)} ${countedForm(count, forms)}`;
const capacityText = () => counted(rules().capacity, words().itemForms);
export const changed = () => new ApiError(409, 'changed', errors().changed);

// An item's name as the bag shows it, its upgrade after it ("Miecz +3"),
// and the Zaklinaczka's stars after that ("Miecz +10 ★★").
const titleOf = (item) => {
  const name = itemName(item, content());
  return item.upgrade > 0 ? `${name} +${item.upgrade}${item.stars > 0 ? ` ${'★'.repeat(item.stars)}` : ''}` : name;
};

// The goods in the chest, kind by kind as the Plecak's pockets (the scrolls
// with the parts, as both come from the Warsztat): the Spiżarnia's since
// 18.11.2026 (the author: „Skrzynia Konta, Skrzynia Gildii wszędzie”), the
// rest since 25.12.2026. A lot of one good is a row as an item's, its `data`
// naming it ({ goods: { kind, key, count, traded } }, `traded` of the pieces
// got from others before): one for each member who put some of it in, and for
// each member it waits for. A lot goes in and comes out by the item's rules,
// as many pieces as asked for (24.12.2026), and needs no place in the bag nor
// in the chest. The page's language names it.
export const KINDS = ['material', 'part', 'scroll', 'herb', 'potion', 'mineral', 'pantry'];
export const goodsOf = (data) => data?.goods ?? null;
const goodsTitle = (goods) => `${goodView(goods.kind, goods.key)?.name ?? goods.key} ×${numberText(goods.count)}`;
// What a move of the log moved (its `data`): an item, with its rarity's colour and the base
// of its picture, or pieces of a good.
export function movedView(data) {
  const lot = goodsOf(data);
  if (lot) return { name: goodsTitle(lot), color: null, base: null };
  return { name: titleOf(data), color: content().raritiesById[data.rarity]?.color ?? null, base: data.base };
}
// SQL for the rows of the chest that are items, and take its places, and for
// those of one good (its kind and key bound).
export const ITEMS = "json_extract(data, '$.goods') IS NULL";
const OF_GOOD = "json_extract(data, '$.goods.kind') = ? AND json_extract(data, '$.goods.key') = ?";

// A good's colour on its tile, its rarity's as in the bag; none for a herb, a
// potion, a scroll or the Spiżarnia's.
function colorOf(kind, key, view) {
  if (kind === 'mineral') return mineralColor(content().mineralsById[key]);
  const rarity = kind === 'material' ? view.rarity : kind === 'part' ? content().partsById[key].rarity : null;
  return content().raritiesById[rarity]?.color ?? null;
}

// The goods in the chest as the page shows them, a stack of each good as in
// the bag: the pieces for this character, those for all and those that wait
// for another member (`forId`) apart, with how many of them this character
// may take (`canTake`) and put in itself (`own`), and who put in how many.
// Those for this character first, then those for all; kind by kind, each in
// the game's order.
function stacksOf(rows, row, shut) {
  const stacks = new Map();
  for (const stored of rows) {
    const { kind, key, count } = goodsOf(stored.data);
    const view = KINDS.includes(kind) ? goodView(kind, key) : null;
    if (!view) continue;
    const id = `${kind}:${key}:${stored.for_member ?? ''}`;
    const stack = stacks.get(id) ?? { kind, key, view, forId: stored.for_member, forName: stored.for_member === null ? null : stored.for_name, forYou: stored.for_member === row.id, count: 0, own: 0, canTake: 0, from: new Map() };
    const mine = stored.put_by === row.id;
    const who = stored.put_by_now ?? stored.put_by_name;
    stack.count += count;
    if (mine) stack.own += count;
    if (mine || stack.forYou || (stored.for_member === null && !shut)) stack.canTake += count;
    stack.from.set(who, (stack.from.get(who) ?? 0) + count);
    stacks.set(id, stack);
  }
  const rank = (stack) => (stack.forYou ? 0 : stack.forId === null ? 1 : 2);
  return [...stacks.values()]
    .sort((a, b) => rank(a) - rank(b) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.view.rank - b.view.rank || a.view.sortName.localeCompare(b.view.sortName, 'pl') || (a.forId ?? 0) - (b.forId ?? 0))
    .map(({ view, from, ...stack }) => ({
      ...stack,
      name: view.name,
      color: colorOf(stack.kind, stack.key, view),
      ...(view.group && { group: view.group }),
      from: [...from].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    }));
}

// The card's words, with the rules' numbers filled in (all but the
// answers' errors).
export function cardTexts() {
  const { errors: _, ...texts } = words();
  const vars = { capacity: capacityText(), log: counted(rules().log, texts.moveForms), level: minLevel() };
  return { ...texts, how: texts.how.map((line) => filled(line, vars)), full: filled(texts.full, vars), level: filled(texts.level, vars) };
}

// Whether a gem is being set in the item now, by the character or by its
// Awatar Systemu (itemsInSetting in characters.js).
const inSetting = (player, itemId) => itemsInSetting(player).has(itemId);

// SQL for the member an item of the chest (`c`) waits for: its for_id
// while that character is in the guild, else NULL, for all.
export const FOR_MEMBER = 'CASE WHEN EXISTS (SELECT 1 FROM guild_members fm WHERE fm.character_id = c.for_id AND fm.guild_id = c.guild_id) THEN c.for_id END';

// Whether the character may take what is there for all: its right "chest"
// (guild-rights.js), which a Nowicjusz gets with its first days over, unless the
// leader has given the ranks other rights. Without it, until when it waits, or null
// where time alone brings it nothing.
const takesForAll = (guild, now) => mayIn(guild, 'chest', now);
const waitsUntil = (guild, now) => (rankIdOf(guild, now) === 'novice' && rightsOfRank('member', guild.rights).includes('chest') ? { date: noviceDay(guild.probationUntil) } : null);
function notForAll(guild, now) {
  const until = waitsUntil(guild, now);
  const refused = () => new ApiError(403, 'novice', filled(errors().novice, until ?? {}));
  return until ? refused() : rightRefused('chest', refused);
}

// Why a thing of the chest (`stored`, with its `for_member`) is not this
// character's to take, or null: it waits for another member, the character is
// below the level, or it is for all and its rank does not let it. What it put in
// itself it takes back always.
export function notForTaking(stored, row, guild, now) {
  if (stored.put_by === row.id) return null;
  if (stored.for_member !== null && stored.for_member !== row.id) return new ApiError(403, 'not_yours', filled(errors().notYours, { name: stored.for_name }));
  if (row.level < minLevel()) return new ApiError(403, 'chest_level', cardTexts().level);
  if (stored.for_member === null && !takesForAll(guild, now)) return notForAll(guild, now);
  return null;
}
// The same in SQL, of a row `c` as it is when the batch runs: the condition and its values.
export function forTaking(row, now) {
  const all = maySql('chest', now);
  return {
    sql: `(c.put_by = ? OR ${FOR_MEMBER} = ?
           OR (${FOR_MEMBER} IS NULL AND EXISTS (SELECT 1 FROM guild_members m WHERE m.character_id = ? AND ${all.sql})))`,
    binds: [row.id, row.id, row.id, ...all.binds],
  };
}

// Refuses items of the bag that stay out of the chest: one worn, on a rack of the
// Zbrojownia, with a gem being set in it, or bound to the account (#418, #453).
export function requireFree(player, ...items) {
  if (items.some((item) => item.equippedSlot)) throw new ApiError(409, 'equipped', errors().worn);
  requireOffRack(player, ...items);
  if (items.some((item) => inSetting(player, item.id))) throw new ApiError(409, 'setting_under_way', errors().setting);
  requireUnbound(...items);
}

export const chestFull = () => new ApiError(409, 'chest_full', filled(errors().full, { capacity: capacityText() }));

// The statements that keep the log of a guild's chest to its last `log`
// moves, for the batch that adds one.
export const logKept = (db, guildId) =>
  db
    .prepare('DELETE FROM guild_chest_log WHERE guild_id = ? AND id NOT IN (SELECT id FROM guild_chest_log WHERE guild_id = ? ORDER BY id DESC LIMIT ?)')
    .bind(guildId, guildId, rules().log);

// The chest for the page: its items, those waiting for this character
// first, then those for all, then those for others, the newest first in
// each, each with its card's view, who put it in (the name it has now while
// still in the guild, else the one it had then), for whom, when, and
// whether this character may take it; the guild's other members to leave
// an item for; the log of the last moves; the bag's items a gem is being
// set in (no "Włóż" for them); the rules and the words. With each item,
// who of the character's own can put it on now (`wearers`, as on the
// Targowisko: 'me' and its companions' ids) and from when the other
// companions can (`wearFrom`), and the companions with what they wear
// (`team`), so its card says who of them can wear it and compares it with
// what each of them wears (a player's remark, 12.11.2026: „W oknie skrzyni
// gildii można by również dać możliwość porównania eq swojego i swoich
// towarzyszy z włożonymi w skrzynię gildii”).
export async function chestView(db, player, guild, now) {
  const { row } = player;
  // One whose rank does not let it, a Nowicjusz (1062) above all, takes only
  // the items for it and its own (`shut`).
  const shut = !takesForAll(guild, now);
  const until = shut && waitsUntil(guild, now);
  const { chestNote, chestTake } = content().guilds.people.ranks.elsewhere;
  const team = teamOf(row);
  const [items, log, members] = await db.batch([
    db
      .prepare(
        `SELECT c.id, c.data, c.put_by, c.put_by_name, c.put_at, c.source, p.name AS put_by_now, ${FOR_MEMBER} AS for_member, f.name AS for_name
         FROM guild_chest c
         LEFT JOIN guild_members pm ON pm.character_id = c.put_by AND pm.guild_id = c.guild_id
         LEFT JOIN characters p ON p.id = pm.character_id
         LEFT JOIN characters f ON f.id = c.for_id
         WHERE c.guild_id = ? ORDER BY c.id DESC`,
      )
      .bind(guild.id),
    db.prepare('SELECT id, kind, name, for_name, data, created_at FROM guild_chest_log WHERE guild_id = ? ORDER BY id DESC LIMIT ?').bind(guild.id, rules().log),
    db
      .prepare(
        `SELECT c.id, c.name, c.class_id, c.level, c.cosmetics FROM guild_members m JOIN characters c ON c.id = m.character_id
         WHERE m.guild_id = ? AND m.character_id != ? ORDER BY c.name_key, c.id`,
      )
      .bind(guild.id, row.id),
  ]);
  const rank = (entry) => (entry.forYou ? 0 : entry.forName === null ? 1 : 2);
  const rows = items.results.map((stored) => ({ ...stored, data: JSON.parse(stored.data) }));
  const goods = stacksOf(rows.filter((stored) => goodsOf(stored.data)), row, shut);
  const entries = rows.filter((stored) => !goodsOf(stored.data)).map((stored) => {
    const item = stored.data;
    const mine = stored.put_by === row.id;
    const forYou = stored.for_member === row.id;
    const view = itemView(item, content());
    return {
      ...view,
      id: stored.id,
      from: stored.source === 'war' ? words().fromWar : (stored.put_by_now ?? stored.put_by_name),
      // Put in by this character: it takes it back as it was.
      own: mine,
      forName: stored.for_member === null ? null : stored.for_name,
      forYou,
      putAt: stored.put_at,
      canTake: (stored.for_member === null && !shut) || forYou || mine,
      // Its class can wear it, and from which level of the class.
      usable: canUse(item.base, gearKey(row.class_id, row.evolution, content()), content()),
      wornFrom: view.classLevel,
      wearers: wearersOf(item, team, content()),
      // From when the other companions can (wearFromOf), for the frame of
      // who can wear it on its card, as on the Targowisko's (2.12.2026).
      wearFrom: wearFromOf(item, team, content()),
    };
  });
  entries.sort((a, b) => rank(a) - rank(b) || b.putAt - a.putAt || b.id - a.id);
  return {
    guild: { name: guild.name, tag: guild.tag },
    capacity: rules().capacity,
    // Below the Wymiana's level: no "Włóż", and only its own items to take.
    locked: row.level < minLevel(),
    // The words of one who takes only the items for it, a Nowicjusz's with
    // till when, and what stands for "Weź" by an item for all.
    novice: until ? { note: filled(words().novice, until), take: filled(words().noviceTake, until) } : shut ? { note: chestNote, take: chestTake } : null,
    // The items alone take its places.
    count: entries.length,
    waiting: entries.filter((entry) => entry.forYou).length + goods.filter((stack) => stack.forYou).length,
    items: entries,
    goods,
    members: members.results.map((one) => ({ id: one.id, name: one.name, classId: one.class_id, level: one.level, nameColor: nameColorOf(one.cosmetics) })),
    team: teamView(team),
    log: log.results.map((move) => ({ id: move.id, kind: move.kind, name: move.name, forName: move.for_name, at: move.created_at, item: movedView(JSON.parse(move.data)) })),
    setting: [...itemsInSetting(player)].filter((id) => player.items.some((item) => item.id === id && !item.equippedSlot)),
    texts: cardTexts(),
  };
}

export const answer = async (db, player, guild, now, extra = {}) => json({ ...(await chestView(db, player, guild, now)), ...extra });

// Whether an item waits in the guild's chest for this character (`row`),
// for the yellow dot of the Gildia's "Skrzynia" (guild-todo.js): not below
// the level it takes items from.
export async function chestWaiting(db, row, guildId) {
  if (row.level < minLevel()) return false;
  const found = await db.prepare('SELECT 1 AS waiting FROM guild_chest WHERE guild_id = ? AND for_id = ? LIMIT 1').bind(guildId, row.id).first();
  return Boolean(found);
}

// GET /api/guild/chest: outside a guild, only the card's words (as the
// Wymiana's).
export async function getGuildChest(context) {
  const { player, guild, db } = await guildPlayer(context, errors());
  if (!guild) return json({ guild: null, texts: cardTexts() });
  return answer(db, player, guild, context.now);
}

// Runs a batch of the chest; one that fails on its assertions answers
// `explain()`, which reads again what changed.
async function guarded(db, statements, explain) {
  try {
    return await db.batch(statements);
  } catch (error) {
    if (raced(error)) throw await explain();
    throw error;
  }
}

// The member something is left for (`forId`), or null for all.
export async function memberFor(db, guild, row, forId) {
  if (forId === undefined || forId === null) return null;
  if (!Number.isInteger(forId)) throw new ApiError(400, 'invalid_member', errors().noMember);
  if (forId === row.id) throw new ApiError(400, 'self', errors().self);
  const found = await db
    .prepare('SELECT c.id, c.name, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? AND m.character_id = ?')
    .bind(guild.id, forId)
    .first();
  if (!found) throw new ApiError(404, 'no_member', errors().noMember);
  if (found.level < minLevel()) throw new ApiError(409, 'chest_level_other', filled(errors().levelOther, { name: found.name, level: minLevel() }));
  return found;
}

// POST /api/guild/chest/put { itemId, forId }: an item of the bag into the
// guild's chest, for all (`forId` null or left out) or for one other member
// of the guild, while the chest has room. The batch holds only while the
// character is as read and in the guild, the chest has room, the item is
// still in the bag and the member still in the guild: it copies the item's
// row as stored into the chest and the log, then takes it from the bag.
export async function putInGuildChest(context) {
  const { session, player, guild, db } = await member(context);
  const { row } = player;
  const now = context.now;
  const body = await readJson(context.request);
  if (row.level < minLevel()) throw new ApiError(403, 'chest_level', cardTexts().level);
  const item = player.items.find((candidate) => candidate.id === body.itemId);
  if (!item) throw new ApiError(404, 'item_not_found', errors().noItem);
  requireFree(player, item);
  const forMember = await memberFor(db, guild, row, body.forId);
  const { capacity } = rules();
  const stored = await db.prepare(`SELECT COUNT(*) AS count FROM guild_chest WHERE guild_id = ? AND ${ITEMS}`).bind(guild.id).first();
  if (stored.count >= capacity) throw chestFull();
  const forId = forMember?.id ?? null;
  await guarded(
    db,
    [
      sameVersion(db, row),
      assertion(
        db,
        `EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)
         AND (SELECT COUNT(*) FROM guild_chest WHERE guild_id = ? AND ${ITEMS}) < ?
         AND EXISTS (SELECT 1 FROM items WHERE id = ? AND character_id = ? AND slot IS NULL AND ${UNBOUND})
         AND (? IS NULL OR EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?))`,
        [row.id, guild.id, guild.id, capacity, item.id, row.id, forId, forId, guild.id],
      ),
      db
        .prepare(
          `INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, for_id, put_at, puts)
           SELECT ?, data, created_at, ?, ?, ?, ?, ? FROM items WHERE id = ? AND character_id = ? AND slot IS NULL`,
        )
        .bind(guild.id, row.id, row.name, forId, now, JSON.stringify([putNow(now)]), item.id, row.id),
      db
        .prepare("INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) SELECT ?, 'put', ?, ?, data, ? FROM items WHERE id = ? AND character_id = ? AND slot IS NULL")
        .bind(guild.id, row.name, forMember?.name ?? null, now, item.id, row.id),
      db.prepare('DELETE FROM items WHERE id = ? AND character_id = ? AND slot IS NULL').bind(item.id, row.id),
      // A favourite no longer, once in the chest (favorites.js), as in the
      // Skrzynia Konta: it comes out as an item without the star.
      db.prepare(`UPDATE characters SET favorites = ${withoutFavorites}, version = version + 1 WHERE id = ?`).bind(JSON.stringify([item.id]), row.id),
      deedDone(db, guild.id, row.id, 'chest_put', 1, now),
      logKept(db, guild.id),
    ],
    async () => {
      const [inBag, count, still] = await db.batch([
        db.prepare('SELECT 1 AS here FROM items WHERE id = ? AND character_id = ? AND slot IS NULL').bind(item.id, row.id),
        db.prepare(`SELECT COUNT(*) AS count FROM guild_chest WHERE guild_id = ? AND ${ITEMS}`).bind(guild.id),
        db.prepare('SELECT 1 AS here FROM guild_members WHERE character_id = ? AND guild_id = ?').bind(forId ?? 0, guild.id),
      ]);
      if (!inBag.results[0]) return new ApiError(404, 'item_not_found', errors().noItem);
      if (count.results[0].count >= capacity) return chestFull();
      if (forId !== null && !still.results[0]) return new ApiError(404, 'no_member', errors().noMember);
      return changed();
    },
  );
  const after = await loadPlayer(db, session.userId);
  return answer(db, after, guild, now, { character: characterView(after, now), text: filled(words().putDone, { item: titleOf(item) }) });
}

// GET /api/guild/chest/power?id=: in the simplified mode (1690 A), what an
// item of the guild's chest would give the character and each companion who
// can put it on now (itemPowers), asked for when its card unfolds.
export async function getGuildChestPower(context) {
  const { player, guild, db } = await member(context);
  const id = Number(new URL(context.request.url).searchParams.get('id'));
  const stored = Number.isSafeInteger(id) ? await db.prepare('SELECT data FROM guild_chest WHERE id = ? AND guild_id = ?').bind(id, guild.id).first() : null;
  const item = stored ? JSON.parse(stored.data) : null;
  if (!item || goodsOf(item)) throw new ApiError(404, 'not_in_chest', errors().gone);
  return json(itemPowers(player, item));
}

// POST /api/guild/chest/take { id, count }: an item of the guild's chest into the
// bag, while the bag has a place: one for all, one for this character, or
// one it put in itself (taken back as it was; to any other it comes as
// from a trade). The batch holds only while the character is as read and
// in the guild, and the item still in the chest and still its to take.
export async function takeFromGuildChest(context) {
  const { session, player, guild, db } = await member(context);
  const { row } = player;
  const now = context.now;
  const body = await readJson(context.request);
  const stored = Number.isInteger(body.id)
    ? await db
        .prepare(`SELECT c.id, c.data, c.put_by, c.puts, ${FOR_MEMBER} AS for_member, f.name AS for_name FROM guild_chest c LEFT JOIN characters f ON f.id = c.for_id WHERE c.id = ? AND c.guild_id = ?`)
        .bind(body.id, guild.id)
        .first()
    : null;
  if (!stored) throw new ApiError(404, 'not_in_chest', errors().gone);
  const refused = notForTaking(stored, row, guild, now);
  if (refused) throw refused;
  const item = JSON.parse(stored.data);
  // A lot of goods by its number, as a page opened before the pockets asks.
  const lot = goodsOf(item);
  if (lot) return takeLots(context, { session, player, guild, db }, [{ ...stored, goods: lot }], body.count ?? lot.count);
  if (bagPlaces(player) >= bagCapacityOf(player, now)) throw new ApiError(409, 'bag_full', errors().bagFull);
  const taking = forTaking(row, now);
  await guarded(
    db,
    [
      sameVersion(db, row),
      assertion(
        db,
        `EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)
         AND EXISTS (SELECT 1 FROM guild_chest c WHERE c.id = ? AND c.guild_id = ? AND ${taking.sql})`,
        [row.id, guild.id, stored.id, guild.id, ...taking.binds],
      ),
      db
        .prepare("INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) SELECT guild_id, 'take', ?, NULL, data, ? FROM guild_chest WHERE id = ? AND guild_id = ?")
        .bind(row.name, now, stored.id, guild.id),
      db
        .prepare(
          `INSERT INTO items (character_id, slot, data, created_at)
           SELECT ?, NULL, CASE WHEN put_by = ? THEN data ELSE json_set(data, '$.traded', 1) END, created_at FROM guild_chest WHERE id = ? AND guild_id = ?`,
        )
        .bind(row.id, row.id, stored.id, guild.id),
      db.prepare('DELETE FROM guild_chest WHERE id = ? AND guild_id = ?').bind(stored.id, guild.id),
      db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(row.id),
      ...takenOut(db, guild.id, row.id, [[{ own: stored.put_by === row.id, puts: stored.puts, pieces: 1, held: 1 }]], now).statements,
      logKept(db, guild.id),
    ],
    async () => {
      const still = await db.prepare('SELECT 1 AS here FROM guild_chest WHERE id = ? AND guild_id = ?').bind(stored.id, guild.id).first();
      return still ? changed() : new ApiError(404, 'not_in_chest', errors().gone);
    },
  );
  const after = await loadPlayer(db, session.userId);
  return answer(db, after, guild, now, { character: characterView(after, now), text: filled(words().takeDone, { item: titleOf(item) }) });
}

// POST /api/guild/chest/take-goods { kind, key, count, forId }: pieces of a
// stack of goods out of the chest: of those for all (`forId` null or left
// out), of those for this character, or back of those it left for another
// member.
export async function takeGoodsFromGuildChest(context) {
  const found = await member(context);
  const { player, guild, db } = found;
  const { row } = player;
  const { kind, key, count, forId = null } = await readJson(context.request);
  if (!KINDS.includes(kind) || typeof key !== 'string' || !goodView(kind, key)) throw new ApiError(404, 'not_in_chest', errors().gone);
  const { results } = await db
    .prepare(`SELECT c.id, c.data, c.put_by, c.puts, ${FOR_MEMBER} AS for_member, f.name AS for_name FROM guild_chest c LEFT JOIN characters f ON f.id = c.for_id WHERE c.guild_id = ? AND ${OF_GOOD} ORDER BY c.id`)
    .bind(guild.id, kind, key)
    .all();
  const lots = results.filter((stored) => stored.for_member === forId);
  if (lots.length === 0) throw new ApiError(404, 'not_in_chest', errors().gone);
  const free = lots.filter((stored) => stored.put_by === row.id || (row.level >= minLevel() && (forId === row.id || (forId === null && takesForAll(guild, context.now)))));
  if (free.length === 0) {
    if (row.level < minLevel()) throw new ApiError(403, 'chest_level', cardTexts().level);
    if (forId === null) throw notForAll(guild, context.now);
    throw new ApiError(403, 'not_yours', filled(errors().notYours, { name: lots[0].for_name }));
  }
  return takeLots(context, found, free.map((stored) => ({ ...stored, goods: goodsOf(JSON.parse(stored.data)) })), count);
}

// `count` pieces of the lots of one good (`lots`, all of them this
// character's to take) out of the chest to it: those it put in first, which
// come back as they were, then the others', the oldest first, which its
// Encyklopedia leaves out (chestTakes and foreign, as in the Skrzynia Konta).
// The batch holds only while the character is as read and in the guild, and
// every lot holds as many pieces as it was read with and is still its to take,
// so two takes at once never give a piece twice.
async function takeLots(context, { session, player, guild, db }, lots, count) {
  const { row } = player;
  const now = context.now;
  if (!Number.isSafeInteger(count) || count < 1) throw new ApiError(400, 'invalid_count', 'Wybierz co najmniej 1 sztukę.');
  const { kind, key } = lots[0].goods;
  const plan = chestTakes(
    lots.map(({ id, put_by: characterId, puts, goods }) => ({ id, characterId, puts, count: goods.count, traded: goods.traded ?? 0 })),
    row.id,
    count,
  );
  if (!plan) throw changed();
  const { puts, statements: counting } = takenOut(db, guild.id, row.id, [plan.takes.map((take) => ({ own: take.row.characterId === row.id, puts: take.row.puts, pieces: take.count, held: take.row.count }))], now);
  const taken = { kind, key, count };
  const scroll = kind === 'scroll' ? SCROLL_COLUMNS[key] : null;
  const column = scroll ?? GOODS_COLUMNS[kind];
  const gain = scroll ? { sql: `${scroll} + ?`, binds: [count] } : added(column, { [key]: count });
  const others = foreign(plan.foreign > 0 && !scroll ? { [kind]: { [key]: plan.foreign } } : {});
  const gone = plan.takes.filter((take) => take.gone).map((take) => take.row.id);
  const taking = forTaking(row, now);
  await guarded(
    db,
    [
      sameVersion(db, row),
      assertion(
        db,
        `EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)
         AND NOT EXISTS (SELECT 1 FROM json_each(?) AS n WHERE NOT EXISTS (
           SELECT 1 FROM guild_chest c WHERE c.id = json_extract(n.value, '$[0]') AND c.guild_id = ? AND json_extract(c.data, '$.goods.count') = json_extract(n.value, '$[1]')
             AND ${taking.sql}))`,
        [row.id, guild.id, JSON.stringify(plan.takes.map((take) => [take.row.id, take.row.count])), guild.id, ...taking.binds],
      ),
      db
        .prepare("INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) VALUES (?, 'take', ?, NULL, ?, ?)")
        .bind(guild.id, row.name, JSON.stringify({ goods: taken }), now),
      db.prepare(`UPDATE characters SET ${column} = ${gain.sql}, foreign_stacks = ${others.sql}, version = version + 1 WHERE id = ?`).bind(...gain.binds, ...others.binds, row.id),
      ...(gone.length > 0 ? [db.prepare('DELETE FROM guild_chest WHERE guild_id = ? AND id IN (SELECT value FROM json_each(?))').bind(guild.id, JSON.stringify(gone))] : []),
      ...plan.takes
        .map((take, index) => ({ ...take, puts: puts[0][index] }))
        .filter((take) => !take.gone)
        .map((take) =>
          db
            .prepare("UPDATE guild_chest SET data = json_set(data, '$.goods.count', CAST(? AS INTEGER), '$.goods.traded', CAST(? AS INTEGER)), puts = ? WHERE id = ? AND guild_id = ?")
            .bind(take.row.count - take.count, take.row.traded - take.traded, take.puts, take.row.id, guild.id),
        ),
      ...counting,
      logKept(db, guild.id),
    ],
    async () => {
      const still = await db.prepare(`SELECT 1 AS here FROM guild_chest WHERE guild_id = ? AND ${OF_GOOD} LIMIT 1`).bind(guild.id, kind, key).first();
      return still ? changed() : new ApiError(404, 'not_in_chest', errors().gone);
    },
  );
  const after = await loadPlayer(db, session.userId);
  return answer(db, after, guild, now, { character: characterView(after, now), text: filled(words().takeDone, { item: goodsTitle(taken) }) });
}

// POST /api/guild/chest/put-goods { kind, key, count, forId }: pieces of a
// good from the bag's pocket into the guild's chest, for all or for one other
// member, by the rules of an item's put (putInGuildChest) but its places: the
// Wymiana's level, the member in the guild, the character still holding the
// pieces. They join its own lot of that good for the same member, or make
// one; its own pieces go in first, so what it had got from others comes back
// so (tradedLeaving).
export async function putGoodsInGuildChest(context) {
  const { session, player, guild, db } = await member(context);
  const { row } = player;
  const now = context.now;
  const body = await readJson(context.request);
  if (row.level < minLevel()) throw new ApiError(403, 'chest_level', cardTexts().level);
  const { kind, key, count } = body;
  if (!KINDS.includes(kind) || typeof key !== 'string' || !goodView(kind, key)) throw new ApiError(404, 'item_not_found', errors().noItem);
  const column = GOODS_COLUMNS[kind];
  const held = heldOf(row, column, key);
  if (!Number.isSafeInteger(count) || count < 1 || count > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu.');
  const forMember = await memberFor(db, guild, row, body.forId);
  const forId = forMember?.id ?? null;
  const traded = FOREIGN_KINDS.includes(kind) ? tradedLeaving(JSON.parse(row.foreign_stacks ?? '{}')[`${kind}:${key}`] ?? 0, held, count) : 0;
  const scroll = kind === 'scroll' ? SCROLL_COLUMNS[key] : null;
  const off = scroll ? null : takenOff(column, { [key]: count });
  const lot = `guild_id = ? AND put_by = ? AND for_id IS ? AND ${OF_GOOD}`;
  const lotBinds = [guild.id, row.id, forId, kind, key];
  await guarded(
    db,
    [
      sameVersion(db, row),
      assertion(
        db,
        `EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)
         AND (? IS NULL OR EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?))
         AND ${scroll ? `(SELECT ${scroll} FROM characters WHERE id = ?) >= ?` : `COALESCE((SELECT json_extract(${column}, ?) FROM characters WHERE id = ?), 0) >= ?`}`,
        [row.id, guild.id, forId, forId, guild.id, ...(scroll ? [] : [`$."${key}"`]), row.id, count],
      ),
      db
        .prepare(`INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, for_id, put_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM guild_chest WHERE ${lot})`)
        .bind(guild.id, JSON.stringify({ goods: { kind, key, count: 0, traded: 0 } }), now, row.id, row.name, forId, now, ...lotBinds),
      db
        .prepare(
          `UPDATE guild_chest SET put_at = ?, data = json_set(data, '$.goods.count', CAST(json_extract(data, '$.goods.count') + ? AS INTEGER), '$.goods.traded', CAST(COALESCE(json_extract(data, '$.goods.traded'), 0) + ? AS INTEGER)),
             puts = json_insert(COALESCE(puts, '[]'), '$[#]', json(?))
           WHERE id = (SELECT MIN(id) FROM guild_chest WHERE ${lot})`,
        )
        .bind(now, count, traded, JSON.stringify(putNow(now, count)), ...lotBinds),
      db
        .prepare("INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) VALUES (?, 'put', ?, ?, ?, ?)")
        .bind(guild.id, row.name, forMember?.name ?? null, JSON.stringify({ goods: { kind, key, count } }), now),
      scroll
        ? db.prepare(`UPDATE characters SET ${scroll} = ${scroll} - ?, version = version + 1 WHERE id = ?`).bind(count, row.id)
        : db.prepare(`UPDATE characters SET ${column} = ${off.sql}, version = version + 1 WHERE id = ?`).bind(...off.binds, row.id),
      deedDone(db, guild.id, row.id, 'chest_put', 1, now),
      logKept(db, guild.id),
    ],
    async () => {
      const still = forId === null || (await db.prepare('SELECT 1 AS here FROM guild_members WHERE character_id = ? AND guild_id = ?').bind(forId, guild.id).first());
      return still ? changed() : new ApiError(404, 'no_member', errors().noMember);
    },
  );
  const after = await loadPlayer(db, session.userId);
  return answer(db, after, guild, now, { character: characterView(after, now), text: filled(words().putDone, { item: goodsTitle({ kind, key, count }) }) });
}

// The statements that put a war chest's items (guild-wars.js, 799 A) in the
// chest of the guild that won the war, for all, from the war chest, while
// the guild is there; past the chest's capacity too, as nothing of a reward
// may be lost (the capacity holds back only the members' own items). Each
// is a move of the log, and the log keeps its last `log` moves.
export function warChestStatements(db, guildId, items, now) {
  if (items.length === 0) return [];
  const there = 'EXISTS (SELECT 1 FROM guilds WHERE id = ?)';
  return [
    ...items.flatMap((item) => [
      db
        .prepare(`INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, for_id, put_at, source) SELECT ?, ?, ?, NULL, '', NULL, ?, 'war' WHERE ${there}`)
        .bind(guildId, JSON.stringify(item), now, now, guildId),
      db.prepare(`INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) SELECT ?, 'war', '', NULL, ?, ? WHERE ${there}`).bind(guildId, JSON.stringify(item), now, guildId),
    ]),
    logKept(db, guildId),
  ];
}

// The assertion, at the head of the batch that takes a character out of
// its guild (guilds.js: leaveGuild), that the guild keeps another member or
// its chest is empty: a guild nobody is in goes, and its chest with it, so
// the last member leaves only an empty chest (the simplest safe rule: no
// item is lost; a removal by the leader always leaves the leader in).
export const lastLeavesEmpty = (db, guildId, characterId) =>
  assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE guild_id = ? AND character_id != ?) OR NOT EXISTS (SELECT 1 FROM guild_chest WHERE guild_id = ?)', [
    guildId,
    characterId,
    guildId,
  ]);

// The words of the refusal of lastLeavesEmpty.
export const lastLeavesEmptyError = () => new ApiError(409, 'chest_not_empty', errors().leave);

// The statements for characters leaving their guilds (`characters`: SQL
// for their ids, with `binds`; guildRemoval, guilds.js): the items left for
// them are for all from now on, and those they put in are no longer theirs
// to take back.
export const chestReleased = (db, characters, binds) => [
  db.prepare(`UPDATE guild_chest SET for_id = NULL WHERE for_id IN (${characters})`).bind(...binds),
  db.prepare(`UPDATE guild_chest SET put_by = NULL WHERE put_by IN (${characters})`).bind(...binds),
];

// The statements that take the chests and logs of the guilds nobody is in
// any more, after guildRemoval took its characters out.
export const chestsGone = (db) => [
  db.prepare('DELETE FROM guild_chest WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
  db.prepare('DELETE FROM guild_chest_log WHERE guild_id NOT IN (SELECT guild_id FROM guild_members)'),
];
