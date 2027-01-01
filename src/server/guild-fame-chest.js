// The Skrzynia Sławy (the author's 1385 A, the mock-up 1387.7; the engine's
// guild-fame-chest.js makes a chest, data/guilds.json `fameChest` has the
// numbers and the words; DECISIONS.md, "Nowa Gildia: Laboratorium, Skrzynia
// Sławy i Tablica"), where the Gildia is a board (GUILD_BOARD, features.js):
// over the board the guild's Sława of this week, counted from its sources
// as the ranking counts it (guild-fame.js), with the tiers of the chest;
// and from Monday the character's chest for the week before, once, until
// the week's end. Its tier is the one the guild's Sława of that week
// reached, of the tiers that counted that week (`since`), as written on
// Monday (guild_fame; championOf writes it, should no look have written it
// yet); a character opens it in the guild it is
// in now, if it did something for that guild in that week: a Próba done, a
// gift in the Prośby, an offer of the Wymiana taken (its giver or its
// taker), a help with a member's build or work, an attack on the Bestia or
// on a guardian of the Wyprawa, an order in the Oblężenie and, where
// CONQUEST is on, an attack of Podbój (the sources keep that week's rows
// through the next one). The opening is one
// batch that holds only while the character is as read, with the chest
// written down by it (guild_fame_chests, 0183), so two taps open it once;
// its item needs a place in the bag, as the Skrzynia Bestii's. A character
// removed and its id given again takes nothing of the one before.

import { fameChest, fameChestNext, fameChestTier, fameChestTiers, gearKey, itemName, materialsText, materialView, questPeriod, rewardGoodsText } from '../engine/index.js';
import { atomically, sameVersion } from './atomic.js';
import { bagCapacityOf, bagPlaces, characterView, equippedItems, loadPlayer } from './characters.js';
import { seenOf } from './chat.js';
import { content } from './content.js';
import { descriptionView, guildDescriptionAsked } from './descriptions.js';
import { conquestOn, guildBoardOn, guildForumOn, guildKeeperOn, siegesOn } from './features.js';
import { changesCrest } from './guild-crest.js';
import { championOf, guildWeekFame } from './guild-fame.js';
import { newestNoticeAsked, newestNoticeView } from './guild-forum.js';
import { crestOf } from './tag-and-crest.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { goodsWrite } from './reward-goods.js';
import { guildRenamingAsked, guildRenamingLine } from './refused-names.js';
import { numberText } from './i18n.js';

const rules = () => content().guilds.fameChest;
const words = () => rules().texts;
const errors = () => words().errors;
// The guild's own refusals: no Społeczność yet, no guild.
const guildErrors = () => content().guilds.seat.texts.errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const path = (key) => `$."${key}"`;
// The parts of the Gildia with a switch of their own: told only where they are on.
const PART_ON = { conquest: conquestOn, keeper: guildKeeperOn, siege: siegesOn };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = (tier) => ROMAN[Number(tier.id) - 1] ?? tier.id;
// A tier as the page names it: its id, its numeral and whether its chest is
// the golden one.
const named = (tier) => ({ id: tier.id, roman: roman(tier), golden: tier.golden === true });

function requireBoard() {
  if (!guildBoardOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// The week around `now` and the one before it.
function weeksAround(now) {
  const current = questPeriod('weekly', now, content());
  return { current, previous: questPeriod('weekly', current.startsAt - 1, content()) };
}

// Whether the character (`row`) did something for the guild `guildId` in
// `week` (its key and bounds): one of the parts of the chest's rule, each
// from its source's rows of that week written since the character was made
// (a Podbój attack, on a guardian or an echo, counts as one, conquest.js; a help with the
// Opiekun Grodu as written by weeks, guild-deeds.js, since its own row knows only the last
// week with one).
async function earnedIn(db, row, guildId, week) {
  const since = row.created_at;
  const found = await db
    .prepare(
      `SELECT
         EXISTS (SELECT 1 FROM guild_trials WHERE guild_id = ?1 AND week = ?3 AND state = 'done' AND character_id = ?2 AND taken_at >= ?6)
         OR EXISTS (SELECT 1 FROM guild_gifts WHERE guild_id = ?1 AND giver_id = ?2 AND created_at >= ?4 AND created_at < ?5 AND created_at >= ?6)
         OR EXISTS (SELECT 1 FROM guild_offers WHERE guild_id = ?1 AND state = 'taken' AND closed_at >= ?4 AND closed_at < ?5 AND closed_at >= ?6 AND (taker_id = ?2 OR character_id = ?2))
         OR EXISTS (SELECT 1 FROM guild_helps WHERE guild_id = ?1 AND week = ?3 AND helper_id = ?2 AND created_at >= ?6)
         OR EXISTS (SELECT 1 FROM guild_beast_hits h JOIN guild_beasts b ON b.id = h.beast_id WHERE b.guild_id = ?1 AND b.week = ?3 AND h.character_id = ?2 AND h.created_at >= ?6)
         OR EXISTS (SELECT 1 FROM guild_expedition_hits h JOIN guild_expedition_guardians s ON s.id = h.guardian_id JOIN guild_expeditions e ON e.id = s.expedition_id
                    WHERE e.guild_id = ?1 AND e.week = ?3 AND h.character_id = ?2 AND h.created_at >= ?6)
         OR EXISTS (SELECT 1 FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id JOIN guild_maps m ON m.id = f.map_id WHERE m.guild_id = ?1 AND m.week = ?3 AND s.character_id = ?2 AND s.sat_at >= ?6)
         OR EXISTS (SELECT 1 FROM guild_siege_orders WHERE guild_id = ?1 AND character_id = ?2 AND at >= ?4 AND at < ?5 AND at >= ?6)
         OR EXISTS (SELECT 1 FROM guild_member_weeks WHERE guild_id = ?1 AND character_id = ?2 AND week = ?3 AND keeper > 0)
         OR EXISTS (SELECT 1 FROM guild_keeper_duels WHERE guild_id = ?1 AND character_id = ?2 AND week = ?3 AND at >= ?6)
         OR EXISTS (SELECT 1 FROM conquest_attacks WHERE guild_id = ?1 AND character_id = ?2 AND at >= ?4 AND at < ?5 AND at >= ?6) AS earned`,
    )
    .bind(guildId, row.id, week.key, week.startsAt, week.endsAt, since)
    .first();
  return Boolean(found?.earned);
}

// The guild's Sława of the week before `now` as written on Monday, and
// whether it is written yet (the first look of the week writes it, every
// guild's at once: championOf).
async function lastFame(db, guildId, week, now) {
  const read = () =>
    db.prepare('SELECT EXISTS (SELECT 1 FROM guild_fame WHERE week = ?1) AS done, (SELECT points FROM guild_fame WHERE week = ?1 AND guild_id = ?2) AS points').bind(week.key, guildId).first();
  let found = await read();
  if (!found.done) {
    await championOf(db, now);
    found = await read();
  }
  return { done: Boolean(found.done), fame: found.points ?? 0 };
}

// The character's chest for the week before `now`, in the guild it is in:
// the week, the guild's Sława of it, the tier that reached and the chest's
// state: `ready` to open, `opened` already, `unearned` (the character did
// nothing for the guild that week), `below` (the guild reached no tier) or
// `pending` (the week's Sława is not written yet).
export async function lastChest(db, player, guild, now) {
  const { previous } = weeksAround(now);
  const { row } = player;
  const [{ done, fame }, opened] = await Promise.all([
    lastFame(db, guild.id, previous, now),
    db.prepare('SELECT tier FROM guild_fame_chests WHERE character_id = ? AND week = ? AND created_at >= ?').bind(row.id, previous.key, row.created_at).first(),
  ]);
  if (!done) return { week: previous.key, state: 'pending', fame: 0, tier: null };
  if (opened) return { week: previous.key, state: 'opened', fame, tier: rules().tiers.find((tier) => tier.id === opened.tier) ?? null };
  const tier = fameChestTier(fame, previous.key, content());
  if (!tier) return { week: previous.key, state: 'below', fame, tier: null };
  return { week: previous.key, state: (await earnedIn(db, row, guild.id, previous)) ? 'ready' : 'unearned', fame, tier };
}

// The line of the chest of the week before, for its state.
function lastText(last) {
  const texts = words();
  const first = rules().tiers[0];
  if (last.state === 'ready') return filled(texts.ready, { fame: numberText(last.fame), tier: roman(last.tier) });
  if (last.state === 'opened') return texts.claimed;
  if (last.state === 'below') return filled(texts.below, { fame: numberText(last.fame), first: numberText(first.fame) });
  if (last.state === 'pending') return texts.pending;
  return texts.unearned;
}

// The strip's and the sheet's answer: the guild's Sława of this week
// (`guildFame`: the page keeps an answer's `fame` as the Punkty Sławy's,
// state.js), the tiers with what each holds, the tier reached and what the
// next one lacks, whether the character is below the low levels' line,
// the parts that earn a chest, the chest of the week before (its state and
// its line) and the words.
async function chestView({ env, now }, player, guild) {
  const db = env.DB;
  const userId = player.row.user_id;
  const { lowLevel, parts, texts } = rules();
  const { current } = weeksAround(now);
  // The board's own words of the guild beside them, and its newest announcement.
  const said = guild && db.batch([guildRenamingAsked(db, guild.id), guildDescriptionAsked(db, guild.id, userId, guild, now), ...(guildForumOn() ? [newestNoticeAsked(db, guild.id, userId)] : [])]);
  const [fame, last, told] = guild ? await Promise.all([guildWeekFame(db, guild.id, current), lastChest(db, player, guild, now), said]) : [0, null];
  const reached = fameChestTier(fame, current.key, content());
  const next = fameChestNext(fame, current.key, content());
  return {
    // `renaming`: the line under the board's title while the guild's leader
    // has its name to change (refused-names.js); `canCrest`: whether the
    // character may change the crest beside it (guild-crest.js) and the
    // guild's description under it (descriptions.js), or null for none;
    // `notice`: the newest announcement (guild-forum.js), or null.
    guild: guild && {
      name: guild.name,
      tag: guild.tag,
      ...crestOf(guild),
      canCrest: changesCrest(guild, now),
      renaming: guildRenamingLine(told[0].results[0]),
      description: descriptionView(told[1].results[0], { env, userId, links: true }),
      notice: newestNoticeView(told[2]?.results[0], { env, userId, seen: seenOf(player.row.chat_seen).notice }),
    },
    guildFame: fame,
    tiers: fameChestTiers(current.key, content()).map((tier) => ({ ...named(tier), fame: tier.fame, points: tier.points, contents: tier.contents })),
    reached: reached?.id ?? null,
    next: next && { id: next.id, roman: roman(next), missing: next.fame - fame },
    low: player.row.level < lowLevel.below,
    // Podbój's attacks only where it is on (CONQUEST, conquest.js).
    parts: parts.filter((part) => PART_ON[part]?.() ?? true),
    last: last && { week: last.week, state: last.state, fame: last.fame, tier: last.tier && named(last.tier), text: lastText(last) },
    texts: { ...texts, low: filled(texts.low, { level: lowLevel.below }) },
  };
}

// GET /api/guild/fame-chest.
export async function getGuildFameChest(context) {
  requireBoard();
  const { player, guild } = await guildPlayer(context, guildErrors());
  return json(await chestView(context, player, guild));
}

// POST /api/guild/fame-chest/claim { week }: the character opens its chest
// of the week before, once (lastChest), its item into the bag, which needs
// a place for it; the gold, the Punkty Systemu and the materials onto the
// character. The same week's chest holds the same, whenever it is opened.
export async function claimFameChest(context) {
  requireBoard();
  const { session, player, guild, db } = await requireMember(context, guildErrors());
  const body = await readJson(context.request);
  const now = context.now;
  const { row } = player;
  const last = await lastChest(db, player, guild, now);
  if (body.week !== last.week || last.state !== 'ready') {
    throw last.state === 'opened' && body.week === last.week ? new ApiError(409, 'claimed', errors().claimed) : new ApiError(404, 'no_chest', errors().noChest);
  }
  const { tier } = last;
  if (tier.item && bagPlaces(player) >= bagCapacityOf(player, now)) {
    throw new ApiError(409, 'bag_full', errors().bagFull);
  }
  const chest = fameChest(
    {
      level: row.level,
      classId: gearKey(row.class_id, row.evolution, content()),
      classLevel: row.class_level,
      wornSlots: equippedItems(player).map((worn) => worn.slot),
      tier,
      seed: `${row.id}:fame:${last.week}`,
    },
    content(),
  );
  const found = Object.entries(chest.materials);
  const setMaterials = found.length > 0 ? `, materials = json_set(materials, ${found.map(() => '?, COALESCE(json_extract(materials, ?), 0) + ?').join(', ')})` : '';
  // The supplies (0.6.93): all of them, as they take none of the bag's places.
  const goods = goodsWrite(chest.goods);
  await atomically(db, [
    sameVersion(db, row),
    // OR REPLACE: a chest written down for a removed character whose id
    // came back (lastChest leaves it out).
    db.prepare('INSERT OR REPLACE INTO guild_fame_chests (character_id, week, guild_id, tier, created_at) VALUES (?, ?, ?, ?, ?)').bind(row.id, last.week, guild.id, tier.id, now),
    db
      .prepare(`UPDATE characters SET gold = gold + ?, system_points = system_points + ?${setMaterials}${goods.sql}, version = version + 1 WHERE id = ? AND version = ?`)
      .bind(chest.gold, chest.points, ...found.flatMap(([key, count]) => [path(key), path(key), count]), ...goods.binds, row.id, row.version),
    ...(chest.item
      ? [
          db
            .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, ? WHERE EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)')
            .bind(row.id, JSON.stringify(chest.item), now, row.id, row.version + 1),
        ]
      : []),
    // The chests of the weeks before the last one are no longer needed.
    db.prepare('DELETE FROM guild_fame_chests WHERE week < ?').bind(last.week),
  ]);
  const after = await loadPlayer(db, session.userId);
  // The item came last, so its id is the highest of the character's: the
  // page finds it in the bag by it, for its card.
  const itemId = chest.item && Math.max(...after.items.map((one) => one.id));
  const materials = found.map(([key, count]) => {
    const view = materialView(key, count, content());
    return { key, materialId: view.materialId, name: view.name, label: view.label, color: view.color, rarityName: view.rarityName, count };
  });
  const texts = words();
  const contents = [
    filled(texts.goldAmount, { count: numberText(chest.gold) }),
    filled(texts.points, { count: numberText(chest.points) }),
    found.length > 0 && materialsText(chest.materials, content()),
    goods.kept && rewardGoodsText(goods.kept, content()),
    chest.item && itemName(chest.item, content()),
  ].filter(Boolean);
  return json({
    chest: {
      week: last.week,
      tier: named(tier),
      gold: chest.gold,
      points: chest.points,
      materials,
      item: chest.item && { id: itemId, name: itemName(chest.item, content()), rarity: chest.item.rarity, color: content().raritiesById[chest.item.rarity].color },
      goods: goods.list,
      text: filled(texts.opened, { contents: contents.join(', ') }),
    },
    character: characterView(after, now),
    ...(await chestView(context, after, guild)),
  });
}
