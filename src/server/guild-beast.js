// The Bestia Gildii (data/guilds.json, beast; src/engine/guild-beast.js;
// DECISIONS.md, "Bestia Gildii"; the author: "344 A"): a guild's weekly
// hunt on one huge beast, nobody having to play at the same time. A guild's
// beast of a week comes with the first look at it or attack on it in that
// week (from Monday, midnight in Poland, as the weekly quests): a champion
// drawn from the guild's and the week's seed, at the members' average level
// then, with HP for their number then. A character in a guild attacks it
// attacksPerDay times a Polish day, in whatever guild (a character that
// changes its guild gets no fresh attacks), whatever it is doing: at a
// profession's work, on an exploration and before its report is claimed
// too (the author: "powinienem móc atakować po resecie"), since an attack
// changes nothing of the character, so the report comes out the same, and
// the gear it fights with is the one the exploration keeps. An attack is one
// fight with the report at once; what the beast loses stays on its bar for
// the whole guild, and the hit that brings it to 0 is written down with
// who made it and when. No XP, gold or loot for an attack: every member of
// the guild while its beast stood, whether it attacked or not, and whoever
// hit the beast, opens a Skrzynia Bestii once for that week (the best of
// its beasts then), as soon as its beast fell and through the whole next
// week whatever came of it. Where Talia Systemu is on, an attack may
// leave a card (903, cards.js), which moves the character's version with
// its collection. Each save holds only while what was read
// still holds (atomic.js). A character removed and its id given again (the
// characters' ids are not AUTOINCREMENT) takes nothing of the one before:
// only what was written since the character was made counts. Before each
// attack the player picks "Cios" or "Podcięcie" (1203), and the classes of
// the day (1197) and the guild's rally (1199 A) make it hit harder
// (guild-strike.js); the hit that fells the beast writes the Kronika's line
// (1195 A, guild-chronicle.js).

import {
  GATE_STAGE,
  beastChest,
  beastChestTier,
  goldInChest,
  countedForm,
  denChestTier,
  beastJoinHp,
  gearKey,
  guildBeast,
  guildBeastFight,
  isUnlocked,
  itemName,
  joinShare,
  materialsText,
  materialView,
  questPeriod,
  rewardGoodsText,
  trialDay,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { cardGains, guildCard } from './cards.js';
import { chronicle } from './guild-chronicle.js';
import { boostsText, strikeAsked, strikePlan, strikeView } from './guild-strike.js';
import { bagCapacityOf, bagPlaces, characterView, engineCharacter, equippedItems, loadPlayer, requirePlayer, trophiesFor } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { guildDenOn } from './features.js';
import { guildOf } from './guilds.js';
import { sourceFamePoints } from './fame.js';
import { ApiError, json, readJson } from './http.js';
import { numberText } from './i18n.js';
import { goodsWrite } from './reward-goods.js';

const rules = () => content().guilds.beast;
const errors = () => rules().texts.errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const path = (key) => `$."${key}"`;

// The Bestia comes with the Gildie, with the Społeczność.
async function requireBeastPlayer(context) {
  const found = await requirePlayer(context);
  if (!isUnlocked('community', found.player.row.level, content())) {
    throw new ApiError(403, 'locked', filled(errors().locked, { level: content().unlocksById.community.level }));
  }
  return found;
}

// The week around `now`, the one before it and the end of the one after.
function weeksAround(now) {
  const current = questPeriod('weekly', now, content());
  const nextEndsAt = questPeriod('weekly', current.endsAt, content()).endsAt;
  const previous = questPeriod('weekly', current.startsAt - 1, content());
  return { current, previous, nextEndsAt };
}

// The guild's beast of the week, made by the first look at it or attack on
// it: at the members' character levels now, for their number now, the
// members it counts (`counted`) kept, as a joiner raises its HP later
// (beastJoin). The
// beasts of the weeks before the last one go then, with their hits and
// chests, of every guild: nothing of them shows or opens any more.
async function beastOf(db, guildId, now) {
  const { current, previous } = weeksAround(now);
  const read = () => db.prepare('SELECT * FROM guild_beasts WHERE guild_id = ? AND week = ?').bind(guildId, current.key).first();
  const found = await read();
  // In the Leże of the bosses none comes any more (GUILD_DEN).
  if (found || guildDenOn()) return found;
  const { results } = await db.prepare('SELECT m.character_id, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ?').bind(guildId).all();
  const beast = guildBeast({ seed: `${guildId}:${current.key}`, levels: results.map((member) => member.level) }, content());
  await db.batch([
    db.prepare('DELETE FROM guild_beast_hits WHERE beast_id IN (SELECT id FROM guild_beasts WHERE week < ?)').bind(previous.key),
    db.prepare('DELETE FROM guild_beasts WHERE week < ?').bind(previous.key),
    db.prepare('DELETE FROM guild_beast_chests WHERE week < ?').bind(previous.key),
    db
      .prepare('INSERT OR IGNORE INTO guild_beasts (guild_id, week, monster_id, area_id, level, members, max_hp, hp, created_at, counted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(guildId, current.key, beast.monsterId, beast.areaId, beast.level, beast.members, beast.maxHp, beast.maxHp, now, JSON.stringify(results.map((member) => member.character_id))),
  ]);
  return read();
}

// The statement that raises the guild's beast of the week, made already and
// still standing, for a character who has just joined the guild (at `now`,
// its joined_at): its share of the week left of a member's attacks
// (beastJoinHp), once a week for a character (`counted`), as weekJoin in
// guilds.js does for the Próby and the Wyprawa. None without a beast yet:
// the one made later counts the member anyway.
export async function beastJoin(db, guildId, characterId, now) {
  const { current } = weeksAround(now);
  const beast = await db.prepare('SELECT id, level FROM guild_beasts WHERE guild_id = ? AND week = ? AND hp > 0').bind(guildId, current.key).first();
  if (!beast) return [];
  const added = beastJoinHp(beast.level, joinShare(trialDay(now, content())), content());
  return [
    db
      .prepare(
        `UPDATE guild_beasts SET max_hp = max_hp + ?, hp = hp + ?, counted = json_insert(counted, '$[#]', ?)
         WHERE id = ? AND level = ? AND hp > 0
           AND EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ? AND joined_at = ?)
           AND NOT EXISTS (SELECT 1 FROM json_each(guild_beasts.counted) WHERE value = ?)`,
      )
      .bind(added, added, characterId, beast.id, beast.level, characterId, guildId, now, characterId),
  ];
}

// The engine's beast from its row.
const engineBeast = (row) => ({ monsterId: row.monster_id, areaId: row.area_id, level: row.level, hp: row.hp, maxHp: row.max_hp });

// The character's attacks on the day `day`, in any guild.
const attacksOn = (db, row, day) =>
  db.prepare('SELECT COUNT(*) AS count FROM guild_beast_hits WHERE character_id = ? AND day = ? AND created_at >= ?').bind(row.id, day, row.created_at);

// The Skrzynie Bestii the character may open now: one for each week of a
// beast it hunted with its guild and whose chest it has not opened, of the
// best result among those beasts (it may have changed its guild): this
// week's once the beast fell, last week's whatever came of it, none under
// the smallest share of the bar knocked off. Every member hunts, not only
// who attacked (the author, 18.11.2026: "Niech każdy w Gildii dostaje
// skrzynie bestii nie tylko ten kto atakował"): a beast's members are those
// it counts (`counted`: in the guild when it came, or joined while it
// stood), and whoever hit it. A member counted is this character only if
// the beast came after it was made, or if it is in that guild now (a
// removed character's id given again takes nothing of the one before).
const chestsOf = async (db, row, now) => chestsFrom(await db.batch(chestReads(db, row, now)), now);

// What they are found by: the beasts, and in the Leże its weeks (denReads).
function chestReads(db, row, now) {
  const { current, previous } = weeksAround(now);
  const beasts = db
    .prepare(
      `SELECT b.* FROM guild_beasts b
       WHERE b.week IN (?, ?)
         AND (b.id IN (SELECT h.beast_id FROM guild_beast_hits h WHERE h.character_id = ? AND h.created_at >= ?)
           OR (EXISTS (SELECT 1 FROM json_each(b.counted) WHERE value = ?)
             AND (b.created_at >= ? OR EXISTS (SELECT 1 FROM guild_members m WHERE m.character_id = ? AND m.guild_id = b.guild_id AND m.joined_at >= ?))))
         AND NOT EXISTS (SELECT 1 FROM guild_beast_chests x WHERE x.character_id = ? AND x.week = b.week AND x.created_at >= ?)
       ORDER BY b.id`,
    )
    .bind(previous.key, current.key, row.id, row.created_at, row.id, row.created_at, row.id, row.created_at, row.id, row.created_at);
  return [beasts, ...(guildDenOn() ? denReads(db, row, { current, previous }) : [])];
}

function chestsFrom([beasts, ...den], now) {
  const { current, nextEndsAt } = weeksAround(now);
  const rank = (tier) => rules().chests.indexOf(tier);
  const best = new Map();
  for (const beast of beasts.results) {
    if (beast.week === current.key && beast.hp > 0 && !guildDenOn()) continue;
    const tier = beastChestTier({ hp: beast.hp, maxHp: beast.max_hp }, content());
    if (!tier) continue;
    const known = best.get(beast.week);
    if (!known || rank(tier) < rank(known.tier)) best.set(beast.week, { beast, tier });
  }
  // In a week of the Leże of bosses (den_at) the bosses of the days beaten
  // count too, and the better of the two is the chest: only the week the
  // Leże changed in has a beast beside them.
  for (const { week, beaten, monster_id: monsterId, area_id: areaId, level } of denWeeks(den)) {
    const tier = denChestTier(beaten, content());
    const known = best.get(week);
    if (tier && (!known || rank(tier) <= rank(known.tier))) best.set(week, { beaten, beast: { id: 0, week, monster_id: monsterId, area_id: areaId, level, hp: 0, max_hp: 1 }, tier });
  }
  return [...best.values()]
    // A part of the chest of this week may still grow until its end.
    .filter(({ beast, tier }) => beast.week !== current.key || rank(tier) === 0)
    .map(({ beast, beaten, tier }) => ({
      week: beast.week,
      beast,
      tier,
      ...(beaten !== undefined && { beaten }),
      fallen: beast.hp <= 0,
      share: Math.floor(((beast.max_hp - beast.hp) / beast.max_hp) * 100),
      item: tier.item,
      until: beast.week === current.key ? nextEndsAt : current.endsAt,
    }));
}

// The bosses of the days that count for the character's Skrzynia Bestii in
// the last two weeks of the Leże (den_at), a row a week (`beaten`), with the
// week's Nemezis, from whose land its materials come: all its guild beat,
// for one in the guild when the last of them fell, as the whole guild has
// the chest of a fallen beast; else those it hit itself, in any guild; the
// more of the two. None for a week whose chest it has opened.
function denReads(db, row, { current, previous }) {
  const last = GATE_STAGE + content().guilds.gate.days.length;
  return [
    db
      .prepare(
        `SELECT e.week, e.level, e.guardians, COUNT(*) AS beaten, MAX(g.fallen_at) AS last, m.joined_at FROM guild_members m JOIN guild_expeditions e ON e.guild_id = m.guild_id AND e.week IN (?2, ?3)
         JOIN guild_expedition_guardians g ON g.expedition_id = e.id
         WHERE m.character_id = ?1 AND e.den_at IS NOT NULL AND g.stage > ${GATE_STAGE} AND g.stage <= ?5 AND g.hp <= 0
           AND NOT EXISTS (SELECT 1 FROM guild_beast_chests x WHERE x.character_id = ?1 AND x.week = e.week AND x.created_at >= ?4)
         GROUP BY e.id`,
      )
      .bind(row.id, previous.key, current.key, row.created_at, last),
    db
      .prepare(
        `SELECT e.week, e.level, e.guardians, COUNT(DISTINCT g.stage) AS beaten FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id JOIN guild_expeditions e ON e.id = g.expedition_id
         WHERE h.character_id = ?1 AND h.created_at >= ?4 AND e.week IN (?2, ?3) AND e.den_at IS NOT NULL AND g.stage > ${GATE_STAGE} AND g.stage <= ?5 AND g.hp <= 0
           AND NOT EXISTS (SELECT 1 FROM guild_beast_chests x WHERE x.character_id = ?1 AND x.week = e.week AND x.created_at >= ?4)
         GROUP BY e.week`,
      )
      .bind(row.id, previous.key, current.key, row.created_at, last),
  ];
}
function denWeeks([own, hit]) {
  if (!own) return [];
  const weeks = new Map();
  for (const one of [...own.results.filter((each) => each.joined_at <= each.last), ...hit.results]) {
    if (one.beaten > (weeks.get(one.week)?.beaten ?? 0)) weeks.set(one.week, one);
  }
  return [...weeks.values()].map(({ week, level, guardians, beaten }) => {
    const nemesis = JSON.parse(guardians).at(-1);
    return { week, level, beaten, monster_id: nemesis.monsterId, area_id: nemesis.areaId };
  });
}

// The Leże's own part of the page, read in one go: the Skrzynie Bestii the
// character may open now (chestsOf) as the Leże lists its chests, each with
// its title (`chests`); whether it has opened this week's (`opened`); and
// the beast its guild had as the Leże changed (`beast`).
export async function readDen(db, { row, guild, now }) {
  const texts = content().guilds.den.texts;
  const { current } = weeksAround(now);
  const [opened, beasts, ...found] = await db.batch([
    db.prepare('SELECT 1 FROM guild_beast_chests WHERE character_id = ? AND week = ? AND created_at >= ?').bind(row.id, current.key, row.created_at),
    db.prepare('SELECT * FROM guild_beasts WHERE guild_id = ? AND week = ?').bind(guild?.id ?? 0, current.key),
    ...chestReads(db, row, now),
  ]);
  return {
    opened: opened.results.length > 0,
    beast: beasts.results[0] ?? null,
    chests: chestsFrom(found, now).map((chest) => ({ week: chest.week, beast: true, monsterId: chest.beast.monster_id, title: denTitle(chest, texts), until: chest.until })),
  };
}

// The Skrzynia Bestii beside the arch of the Leże (guild-gate.js, client):
// how many of the bosses of the days the guild has beaten this week and how
// many there are, whether the chest waits or is opened already, what it
// would hold now for a character of `level` and what for all of them, in words; in the week the Leże
// changed in, how much of its beast's bar is gone, while that is worth
// more. `opened`, `beast`, `chests`: from readDen.
export function denView({ beaten, opened, beast, chests, level, now }) {
  const texts = content().guilds.den.texts;
  const { current } = weeksAround(now);
  const need = content().guilds.gate.days.length;
  const share = beast ? Math.floor(((beast.max_hp - beast.hp) / beast.max_hp) * 100) : 0;
  const tiers = rules().chests;
  const byBosses = denChestTier(beaten, content());
  const byBeast = beast && beastChestTier({ hp: beast.hp, maxHp: beast.max_hp }, content());
  const better = byBeast && (!byBosses || tiers.indexOf(byBeast) < tiers.indexOf(byBosses));
  const tier = better ? byBeast : byBosses;
  return {
    beaten,
    need,
    ready: chests.some((chest) => chest.week === current.key),
    opened,
    holds: tier ? filled(texts.holds, { contents: tierText(tier, level) }) : filled(texts.holdsNone, { least: tiers.at(-1).bosses }),
    ...(tier !== tiers[0] && { all: filled(texts.holdsAll, { need, contents: tierText(tiers[0], level) }) }),
    ...(better && { beast: filled(texts.beast, { share }) }),
    texts: { chest: texts.chest, line: texts.line, ready: texts.ready, opened: texts.opened, count: filled(texts.count, { beaten, need }) },
  };
}

// What a chest of a tier holds for a character of `level`, in words ("39 000
// złota, przedmiot, 12 materiałów, 4 paczki zapasów").
function tierText(tier, level) {
  const texts = content().guilds.den.texts;
  const gold = tier.gold ? goldInChest(tier.gold, level, content()) : 0;
  const pieces = (tier.ordinary ?? 0) + tier.materials;
  return [
    gold > 0 && filled(content().guilds.gate.texts.winGold, { gold: numberText(gold) }),
    tier.item && texts.item,
    pieces > 0 && filled(texts.materials, { count: pieces, materials: countedForm(pieces, content().guilds.gate.texts.pieceForms) }),
    tier.goods > 0 && filled(texts.goods, { count: tier.goods, goods: countedForm(tier.goods, texts.goodsForms) }),
  ]
    .filter(Boolean)
    .join(', ');
}

// A Skrzynia Bestii's title in the Leże: by its bosses, or by its beast.
const denTitle = (chest, texts) =>
  chest.beaten === undefined ? filled(texts.openedBeast, { share: chest.share }) : filled(texts.openedLine, { beaten: `${chest.beaten} ${countedForm(chest.beaten, texts.bossForms)}` });

// The words of the card (all but the answers' errors), with the rules'
// numbers filled in.
function cardTexts() {
  const words = Object.fromEntries(Object.entries(rules().texts).filter(([key]) => key !== 'errors'));
  return { ...words, rules: words.rules.map((line) => filled(line, { attacks: rules().attacksPerDay })) };
}

// The Bestia for the card: the guild's beast of the week (none outside a
// guild) with its monster, level, region and HP, and who felled it; the
// attacks the character has left today; the "Wkład tygodnia", who
// hit it with how much and how often, the most first (a character removed
// since is left out; its damage stays off the bar); the character's own
// part; the chests it may open; and the card's words.
export async function beastView(db, row, now) {
  const guild = await guildOf(db, row.id);
  const { current } = weeksAround(now);
  const day = questPeriod('daily', now, content()).key;
  const beast = guild ? await beastOf(db, guild.id, now) : null;
  const [used, hits, felled] = await db.batch([
    attacksOn(db, row, day),
    db
      .prepare(
        `SELECT h.character_id, c.name, SUM(h.damage) AS damage, COUNT(*) AS hits
         FROM guild_beast_hits h JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at
         WHERE h.beast_id = ? GROUP BY h.character_id ORDER BY damage DESC, MIN(h.id)`,
      )
      .bind(beast?.id ?? 0),
    db.prepare('SELECT name FROM characters WHERE id = ? AND created_at <= ?').bind(beast?.fallen_by ?? 0, beast?.fallen_at ?? 0),
  ]);
  const contribution = hits.results.map((hit) => ({ name: hit.name, damage: hit.damage, hits: hit.hits, own: hit.character_id === row.id }));
  const own = contribution.find((entry) => entry.own);
  const area = beast && content().areasById[beast.area_id];
  return {
    beast: beast && {
      week: beast.week,
      monsterId: beast.monster_id,
      name: content().monstersById[beast.monster_id]?.name ?? beast.monster_id,
      level: beast.level,
      hp: beast.hp,
      maxHp: beast.max_hp,
      fallen: beast.hp <= 0,
      fallenAt: beast.fallen_at,
      fallenBy: felled.results[0]?.name ?? null,
      regionName: area?.regionName ?? null,
      areaName: area?.name ?? null,
      members: beast.members,
      endsAt: current.endsAt,
    },
    attacks: { left: Math.max(0, rules().attacksPerDay - used.results[0].count), perDay: rules().attacksPerDay },
    contribution,
    own: { damage: own?.damage ?? 0, hits: own?.hits ?? 0 },
    chests: (await chestsOf(db, row, now)).map(({ week, fallen, share, item, until }) => ({ week, fallen, share, item, until })),
    texts: cardTexts(),
  };
}

// The Bestia for its card on the page: beastView, and in a guild the
// classes of the day, the rally and the podcięcia waiting on the beast
// (strikeView, guild-strike.js); `strike` null outside a guild. Not for
// the guild's dots (guild-todo.js), which need beastView alone.
export async function beastPage(db, row, now) {
  const view = await beastView(db, row, now);
  const guild = view.beast ? await guildOf(db, row.id) : null;
  if (!guild) return { ...view, strike: null };
  const beast = await db.prepare('SELECT id FROM guild_beasts WHERE guild_id = ? AND week = ?').bind(guild.id, view.beast.week).first();
  return { ...view, strike: await strikeView(db, { guild, row, target: beast && `beast:${beast.id}`, now }) };
}

// GET /api/guild/beast
export async function getGuildBeast(context) {
  const { player } = await requireBeastPlayer(context);
  return json(await beastPage(context.env.DB, player.row, context.now));
}

// POST /api/guild/beast/attack { kind }: one fight on the guild's beast, a
// Cios or a Podcięcie (`kind` "undercut"; 1203), as hard as the class of
// the day, the rally and a waiting podcięcie make it (strikePlan). Saved
// only while the character is as read, has an attack left today and the
// beast still stands (and the podcięcie it uses still waits): the hit,
// never more than the HP left then, and the HP it takes off the bar, with
// who felled the beast and when, and then the Kronika's line. Answers with
// the damage, the HP left, whether this hit felled it, its kind and
// bonuses, the fight's lines, its playback for the arena and the Bestia
// anew.
export async function attackGuildBeast(context) {
  const { player } = await requireBeastPlayer(context);
  const { row } = player;
  const db = context.env.DB;
  const now = context.now;
  const { kind, boosted } = await strikeAsked(context.request);
  const guild = await guildOf(db, row.id);
  if (!guild) throw new ApiError(409, 'no_guild', errors().noGuild);
  const day = questPeriod('daily', now, content()).key;
  // A page from before the Leże of the bosses may still ask for it.
  if (guildDenOn()) throw new ApiError(409, 'fallen', errors().fallen);
  const beast = await beastOf(db, guild.id, now);
  if (beast.hp <= 0) throw new ApiError(409, 'fallen', errors().fallen);
  const perDay = rules().attacksPerDay;
  if ((await attacksOn(db, row, day).first()).count >= perDay) throw new ApiError(409, 'no_attacks', errors().noAttacks);

  // The classes of the day, the rally and the podcięcia (guild-strike.js).
  const plan = await strikePlan(db, { guild, row, target: `beast:${beast.id}`, kind, boosted, now });
  // The Sala trofeów's bonus against the beast's creature counts.
  const trophies = trophiesFor(player, now, [beast.monster_id]);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const fight = guildBeastFight({ character: engineCharacter(row), equipped: equippedItems(player), name: row.name, beast: engineBeast(beast), seed, trophies, power: plan.power }, content());
  // A card the attack may leave (903, cards.js), from the attack's seed.
  const card = await guildCard(db, row, seed);
  const [, , , before, , , after] = await atomically(
    db,
    [
      sameVersion(db, row),
      assertion(db, '(SELECT COUNT(*) FROM guild_beast_hits WHERE character_id = ? AND day = ? AND created_at >= ?) < ?', [row.id, day, row.created_at, perDay]),
      assertion(db, '(SELECT hp FROM guild_beasts WHERE id = ?) > 0', [beast.id]),
      db.prepare('SELECT hp FROM guild_beasts WHERE id = ?').bind(beast.id),
      // The hit reads the HP before the bar goes down below.
      db
        .prepare('INSERT INTO guild_beast_hits (beast_id, character_id, day, damage, created_at) SELECT id, ?, ?, MIN(?, hp), ? FROM guild_beasts WHERE id = ?')
        .bind(row.id, day, fight.damage, now, beast.id),
      db
        .prepare(
          `UPDATE guild_beasts SET hp = MAX(0, hp - ?), fallen_at = CASE WHEN hp <= ? THEN ? ELSE fallen_at END, fallen_by = CASE WHEN hp <= ? THEN ? ELSE fallen_by END
           WHERE id = ? AND hp > 0`,
        )
        .bind(fight.damage, fight.damage, now, fight.damage, row.id, beast.id),
      db.prepare('SELECT hp FROM guild_beasts WHERE id = ?').bind(beast.id),
      // The podcięcie it uses or leaves (guild-strike.js).
      ...plan.statements,
      // Among the character's feats (achievements.js).
      ...featGains(db, row.id, { beastHits: 1 }),
      // The Kronika's line, when this hit felled the beast (1195 A).
      chronicle(db, guild.id, 'beastFell', { monster: beast.monster_id, name: row.name }, now, {
        characterId: row.id,
        once: `beast:${beast.id}`,
        when: { sql: '(SELECT hp FROM guild_beasts WHERE id = ?) <= 0 AND (SELECT fallen_by FROM guild_beasts WHERE id = ?) = ? AND (SELECT fallen_at FROM guild_beasts WHERE id = ?) = ?', binds: [beast.id, beast.id, row.id, beast.id, now] },
      }),
      // The attack's Punkty Sławy (fame.js).
      ...sourceFamePoints(db, row.id, 'beast', 1, now),
      // The card it left, a copy (cards.js).
      ...(card ? cardGains(db, row, card.ids, now, card.packs) : []),
    ],
    () => new ApiError(409, 'raced', errors().raced),
  );
  const hpBefore = before.results[0].hp;
  return json({
    attack: {
      damage: Math.min(fight.damage, hpBefore),
      hp: after.results[0].hp,
      fell: fight.damage >= hpBefore,
      won: fight.won,
      log: fight.log,
      fight: fight.replay,
      // A Cios or a podcięcie, and what made it harder or softer.
      kind,
      boosts: plan.boosts,
      boostsText: boostsText(plan.boosts),
    },
    // The card the attack left, with its words for the page's toast.
    ...(card && { cards: card.cards }),
    ...(await beastPage(db, row, now)),
  });
}

// POST /api/guild/beast/claim { week }: the Skrzynia Bestii of a week, once
// (chestsOf). Its item needs a place in the bag; the materials take none.
// The batch holds only while the character is as read, and the item comes
// only with the chest written down by it (as the weekly quests' chest:
// quests.js). The same week's chest holds the same, whenever it is opened.
export async function claimGuildBeastChest(context) {
  const { chest, after } = await openBeastChest(context);
  return json({ chest, character: characterView(after, context.now), ...(await beastPage(context.env.DB, after.row, context.now)) });
}

// The opening itself, for the Bestia's card and the Leże of the bosses
// (guild-expedition.js, claimDenChest): what the chest held and the player
// with it.
export async function openBeastChest(context) {
  const { session, player } = await requireBeastPlayer(context);
  const { row } = player;
  const db = context.env.DB;
  const now = context.now;
  const body = await readJson(context.request);
  const week = typeof body.week === 'string' ? body.week : '';
  const chest = (await chestsOf(db, row, now)).find((one) => one.week === week);
  if (!chest) {
    const opened = await db.prepare('SELECT 1 FROM guild_beast_chests WHERE character_id = ? AND week = ? AND created_at >= ?').bind(row.id, week, row.created_at).first();
    throw opened ? new ApiError(409, 'claimed', errors().claimed) : new ApiError(404, 'no_chest', errors().noChest);
  }
  if (chest.item && bagPlaces(player) >= bagCapacityOf(player, now)) {
    throw new ApiError(409, 'bag_full', errors().bagFull);
  }
  const { gold, item, materials, goods: supplies } = beastChest(
    {
      level: row.level,
      classId: gearKey(row.class_id, row.evolution, content()),
      classLevel: row.class_level,
      wornSlots: equippedItems(player).map((worn) => worn.slot),
      beast: engineBeast(chest.beast),
      tier: chest.tier,
      seed: `${row.id}:beast:${week}`,
    },
    content(),
  );
  const found = Object.entries(materials);
  const setMaterials = found.length > 0 ? `materials = json_set(materials, ${found.map(() => '?, COALESCE(json_extract(materials, ?), 0) + ?').join(', ')}), ` : '';
  // The supplies (0.6.93): all of them, as they take none of the bag's places.
  const goods = goodsWrite(supplies);
  await atomically(db, [
    sameVersion(db, row),
    // OR REPLACE: a chest written down for a removed character whose id
    // came back (chestsOf leaves it out).
    db.prepare('INSERT OR REPLACE INTO guild_beast_chests (character_id, week, beast_id, created_at) VALUES (?, ?, ?, ?)').bind(row.id, week, chest.beast.id, now),
    db
      .prepare(`UPDATE characters SET gold = gold + ?, ${setMaterials}version = version + 1${goods.sql} WHERE id = ? AND version = ?`)
      .bind(gold, ...found.flatMap(([key, count]) => [path(key), path(key), count]), ...goods.binds, row.id, row.version),
    ...(item
      ? [
          db
            .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, ? WHERE EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)')
            .bind(row.id, JSON.stringify(item), now, row.id, row.version + 1),
        ]
      : []),
  ]);
  const contents = [gold > 0 && filled(content().guilds.gate.texts.winGold, { gold: numberText(gold) }), item && itemName(item, content()), found.length > 0 && materialsText(materials, content()), goods.kept && rewardGoodsText(goods.kept, content())].filter(Boolean).join(', ');
  const after = await loadPlayer(db, session.userId);
  // The item came last, so its id is the highest of the character's: the
  // page finds it in the bag by it, for its card.
  const itemId = item && Math.max(...after.items.map((one) => one.id));
  return {
    after,
    chest: {
      week,
      ...(guildDenOn() && { title: denTitle(chest, content().guilds.den.texts) }),
      gold,
      item: item && { id: itemId, name: itemName(item, content()), rarity: item.rarity, color: content().raritiesById[item.rarity].color },
      materials: found.map(([key, count]) => {
        const view = materialView(key, count, content());
        return { key, materialId: view.materialId, name: view.name, label: view.label, color: view.color, rarityName: view.rarityName, count };
      }),
      goods: goods.list,
      text: filled(rules().texts.opened, { contents }),
    },
  };
}
