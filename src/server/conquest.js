// Podbój, the Ziemie Niczyje of the new Gildia (1415–1428, 1433–1436;
// CONQUEST, features.js; data/guilds.json `conquest`; the rules in
// src/engine/conquest.js; the tables of migration 0191; the page in
// src/client/guild-conquest.js, the Namiot Wojenny's third part, 1434 A;
// DECISIONS.md, "Nowa Gildia: Podbój").
//
// The map holds one copy of each of the nine kinds for every started
// guildsPerCopy guilds with minActive members active in the last activeDays
// days (1427 C; 5 since 0.6.83, the author: "kopie były częstsze niż jedna
// na każde rozpoczęte 9 gildii"; 6 since 0.8.31, the author: "Zamiast 5
// gildii z 3 członkami daj 6"), made at its first look or run and counted
// anew whenever a territory comes back to the System, and by the cron every
// hour on the hour, so that more guilds playing (or a new guildsPerCopy)
// show on the map within the hour. A free territory is kept by its
// guardian: each guild that strikes it has a bar of its own, sized from its
// active members and their level as it first strikes (1425 A); the first
// guild to empty its bar takes the territory, and the other guilds' bars of
// it go. A character has attacksPerDay Podbój attacks a Polish day, from
// midnight, for the guardians and the echoes' duels together; a blow is a
// "Cios" or a "Podcięcie" with the classes of the day and the rally, as at
// the Bestia (guild-strike.js). A held territory is defended by the echoes
// of three of its guild's members (those who dealt the guardian the most,
// after a takeover those who broke the echoes, topped up with the
// strongest active members); another guild with a free place and none of
// that kind challenges an echo to a duel of the Arena (arenaDuel): a won
// one breaks the echo for that guild, and once its guild has broken all of
// them the territory passes to it, shielded for protectionHours (1426 A).
// An echo of a character since removed is broken already. Where
// CONQUEST_BARS is on, the defenders are struck as the guardian instead, each
// with an HP bar for every guild (conquest-defenders.js). A territory held
// holdHours goes back to the System by itself (1428 B): the cron's
// every-minute run (settleConquest), and every look, settle it.
//
// The loot (1424 A; since 0.8.124 by 4032-A, conquestShares): a taking brings
// a quarter of the day's to every member there is then, takingsPerDay times
// a member's Polish day at most and each time for another kind; an attack a
// part to who made it, won or lost; and when a hold ends, by its clock or
// by a takeover, each member of the guild then has the rest for the hours it
// was in the guild meanwhile, with the bonus after bonusHours in a row. All
// of it is rows of conquest_chests (migrations 0191 and 0386), which make one
// chest for each kind of territory (conquestWaiting): it opens once it holds a
// quarter of a day's loot, drawn then at the character's level (conquestChest),
// and a smaller one waits for more. The Kronika tells the guild's takings and
// losses. Off (CONQUEST), every route answers "not found" and the cron does
// nothing.

import {
  arenaDuel,
  conquestBonus,
  conquestChest,
  conquestCopies,
  conquestDefenders,
  conquestEndsAt,
  conquestGuardianFight,
  conquestGuardianHp,
  conquestHourly,
  conquestKind,
  conquestProfession,
  conquestRace,
  conquestShares,
  conquestSurplus,
  conquestTerritoryName,
  conquestPayout,
  conquestWaiting,
  countedForm,
  gateStrength,
  goodsEmpty,
  materialView,
  materialsText,
  professionState,
  questPeriod,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { characterView, engineCharacter, equippedItems, loadPlayer, trophiesFor } from './characters.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { defendersView, strikeDefender } from './conquest-defenders.js';
import { conquestBarsOn, conquestOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { crestOf } from './tag-and-crest.js';
import { boostsText, strikeChoice, strikePlan, strikeView, undercutsOn } from './guild-strike.js';
import { guildPlayer } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { numberText } from './i18n.js';
import { scrollAdds } from './scroll-goods.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const rules = () => content().guilds.conquest;
const words = () => rules().texts;
const errors = () => words().errors;
export const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const path = (key) => `$."${key}"`;
// A territory's name in the request's language: "Kopalnia II".
const territoryName = (territory) => conquestTerritoryName(territory.kind, territory.copy, content());
// A kind's name, as its chest has: "Kopalnia".
const kindName = (kindId) => conquestKind(kindId, content())?.name ?? kindId;
// A guild's bar of a guardian, as the strike plan names its target
// (guild-strike.js): the podcięcia wait on it.
export const targetOf = (territory, guildId) => `conquest:${territory.id}:${territory.tenure}:${guildId}`;
// The character's attacks of the day (a Polish day), duels included.
export const attacksToday = (db, row, day) => db.prepare('SELECT COUNT(*) AS count FROM conquest_attacks WHERE character_id = ? AND day = ? AND at >= ?').bind(row.id, day, row.created_at);
export const attacksAssertion = (db, row, day) =>
  assertion(db, '(SELECT COUNT(*) FROM conquest_attacks WHERE character_id = ? AND day = ? AND at >= ?) < ?', [row.id, day, row.created_at, rules().attacksPerDay]);

function requireConquest() {
  if (!conquestOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// --- The map --------------------------------------------------------------

// The guilds that may take territories (1427 C): those with minActive
// members whose accounts were in the game in the last activeDays days.
async function qualifyingGuilds(db, now) {
  const { minActive, activeDays } = rules();
  const found = await db
    .prepare(
      `SELECT COUNT(*) AS count FROM (
         SELECT m.guild_id FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
         WHERE COALESCE(u.seen_at, 0) >= ? GROUP BY m.guild_id HAVING COUNT(*) >= ?)`,
    )
    .bind(now - activeDays * DAY, minActive)
    .first();
  return found?.count ?? 0;
}

// The map's copies counted anew (at its first look, and whenever a
// territory comes back to the System): the copies missing of each kind come
// as the System's, numbered on from the highest; a kind with more than it
// should have loses its free copies of the highest numbers (a held one
// goes once it is back; endsAfterTaking sees that it comes back).
async function recountCopies(db, now) {
  const copies = conquestCopies(await qualifyingGuilds(db, now), content());
  const { results } = await db.prepare('SELECT kind, copy, guild_id FROM conquest_territories').all();
  const statements = [];
  for (const kind of rules().kinds) {
    const mine = results.filter((row) => row.kind === kind.id).sort((a, b) => a.copy - b.copy);
    let next = (mine.at(-1)?.copy ?? 0) + 1;
    for (let count = mine.length; count < copies; count += 1, next += 1) {
      statements.push(db.prepare('INSERT OR IGNORE INTO conquest_territories (kind, copy, tenure, guild_id, since) VALUES (?, ?, 1, NULL, ?)').bind(kind.id, next, now));
    }
    const extra = mine.length - copies;
    if (extra > 0) {
      for (const row of mine.filter((one) => one.guild_id === null).slice(-extra)) {
        statements.push(db.prepare('DELETE FROM conquest_territories WHERE kind = ? AND copy = ? AND guild_id IS NULL').bind(row.kind, row.copy));
      }
    }
  }
  if (statements.length > 0) await db.batch(statements);
}

// The kinds of the held territories with more copies on the map than they
// should have now (`territories`: at least the kind and the holder of each).
// The guilds are counted only where a held kind has more than one copy, as
// one is never too many.
async function surplusKinds(db, territories, now) {
  const copies = new Map();
  for (const { kind } of territories) copies.set(kind, (copies.get(kind) ?? 0) + 1);
  const held = [...new Set(territories.filter((one) => one.guild_id !== null).map((one) => one.kind))].filter((kind) => copies.get(kind) > 1);
  if (held.length === 0) return new Set();
  const qualifying = await qualifyingGuilds(db, now);
  return new Set(held.filter((kind) => conquestSurplus({ copies: copies.get(kind), qualifying }, content())));
}

// When `territory`, taken at `now`, goes back to the System
// (conquestEndsAt): a surplus copy taken from another guild on time.
async function endsAfterTaking(db, territory, now) {
  if (territory.guild_id === null) return conquestEndsAt({ now, endsAt: null, surplus: false }, content());
  const { results } = await db.prepare('SELECT kind, guild_id FROM conquest_territories WHERE kind = ?').bind(territory.kind).all();
  const surplus = (await surplusKinds(db, results, now)).has(territory.kind);
  return conquestEndsAt({ now, endsAt: territory.ends_at, surplus }, content());
}

// The members of a guild with when they joined, their level and whether
// their accounts were in the game in the last activeDays days.
async function membersOf(db, guildId, now) {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.level, m.joined_at, COALESCE(u.seen_at, 0) >= ? AS active
       FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id WHERE m.guild_id = ?`,
    )
    .bind(now - rules().activeDays * DAY, guildId)
    .all();
  return results.map((row) => ({ id: row.id, level: row.level, joinedAt: row.joined_at, active: Boolean(row.active) }));
}

// How hard each member of a guild hits against the usual of its level, as the
// Leże measured it at its last bosses, the latest first (guild-gate.js); a
// member it has not measured is not there.
const measuresStatement = (db, guildId) =>
  db
    .prepare('SELECT g.strengths FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE e.guild_id = ? AND g.strengths IS NOT NULL ORDER BY g.id DESC LIMIT 3')
    .bind(guildId);
function measuredBy(results) {
  const measured = new Map();
  for (const one of results) for (const [id, strength] of JSON.parse(one.strengths)) measured.set(id, [...(measured.get(id) ?? []), strength]);
  return measured;
}

// A guild's strength for a guardian's bar (1425 A, 3734): its active members
// (at least one), their rounded average level (all members' while none is
// active) and how hard each of them hits (gateStrength), the usual of its
// level for one the Leże has not measured.
function strengthOf(members, measured) {
  const active = members.filter((member) => member.active);
  const counted = active.length > 0 ? active : members;
  const level = counted.length > 0 ? Math.round(counted.reduce((sum, member) => sum + member.level, 0) / counted.length) : 1;
  const strengths = active.map(({ id }) => {
    const [last, ...before] = measured.get(id) ?? [1];
    return gateStrength(last, before, content());
  });
  return { members: Math.max(1, active.length), level: Math.max(1, level), strengths };
}

// The statements that end a hold of `territory` at `to`: the loot of each
// member of its guild for its hours in it meanwhile (conquestPayout; one
// who left the guild has none), and the tenure's defenders, breaks and
// bars gone. A hold begun before 0.8.124 gave nothing as it was taken, so
// its taking's loot comes with the hours.
async function holdEnds(db, territory, to, now) {
  const members = await membersOf(db, territory.guild_id, now);
  const paid = conquestPayout({ from: territory.since, to, members }, content());
  const shares = conquestShares(content());
  const before = territory.looted ? 0 : shares.taking;
  return [
    ...paid.map((member) =>
      db
        .prepare("INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at, source, loot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'hold', ?)")
        .bind(member.id, territory.guild_id, territory.kind, territory.copy, member.hours, member.bonus ? 1 : 0, territory.since, to, now, before + shares.hour * member.hours),
    ),
    db.prepare('DELETE FROM conquest_defenders WHERE territory_id = ? AND tenure <= ?').bind(territory.id, territory.tenure),
    db.prepare('DELETE FROM conquest_breaks WHERE territory_id = ? AND tenure <= ?').bind(territory.id, territory.tenure),
    db.prepare('DELETE FROM conquest_bars WHERE territory_id = ? AND tenure <= ?').bind(territory.id, territory.tenure),
    db.prepare('DELETE FROM conquest_defender_bars WHERE territory_id = ? AND tenure <= ?').bind(territory.id, territory.tenure),
  ];
}

// The loot of `territory` taken at `now`, to every member of `guild` there is
// then (4032-A): only to whom it is not the same kind again that Polish day,
// nor more than takingsPerDay of them, so that two guilds passing territories
// to and fro have no more of it than one that keeps its own. Counted for the
// member, not the guild, so joining another guild for its taking brings
// nothing more either.
function takingLoot(db, territory, guild, now) {
  const today = "FROM conquest_chests x WHERE x.character_id = m.character_id AND x.source = 'taking' AND x.day = ?6 AND x.created_at >= c.created_at";
  return db
    .prepare(
      `INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at, source, loot, day)
       SELECT m.character_id, ?1, ?2, ?3, 0, 0, ?4, ?4, ?4, 'taking', ?5, ?6 FROM guild_members m JOIN characters c ON c.id = m.character_id
       WHERE m.guild_id = ?1 AND (SELECT COUNT(*) ${today}) < ?7 AND NOT EXISTS (SELECT 1 ${today} AND x.kind = ?2)`,
    )
    .bind(guild.id, territory.kind, territory.copy, now, conquestShares(content()).taking, questPeriod('daily', now, content()).key, rules().takingsPerDay);
}

// The loot of an attack of the character's (`row`) on `territory`, won or lost
// (4032-A), for the batch that makes the attack.
export const attackLoot = (db, row, guild, territory, now) =>
  db
    .prepare("INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at, source, loot) VALUES (?1, ?2, ?3, ?4, 0, 0, ?5, ?5, ?5, 'attack', ?6)")
    .bind(row.id, guild.id, territory.kind, territory.copy, now, conquestShares(content()).attack);

// What of a strike's loot waits for the character, in words: for the attack
// (`attack`, whether one was made) and for the territory if it was taken with it
// and its loot came to the character.
export async function lootWords(db, row, territory, { attack, taken, now }) {
  const taking = taken && (await db.prepare("SELECT 1 FROM conquest_chests WHERE character_id = ? AND source = 'taking' AND kind = ? AND created_at = ?").bind(row.id, territory.kind, now).first());
  if (!attack && !taking) return null;
  const { lootWaits, lootFor } = words();
  return filled(lootWaits, { what: lootFor[attack && taking ? 'both' : taking ? 'taking' : 'attack'], territory: kindName(territory.kind) });
}

// The holds whose clocks ran out (1428 B) paid and their territories back
// with the System, a fresh guardian each, the copies counted anew (and so
// by the cron's run on every hour, `cron`); and the map made at its first
// run. A guild disbanded gives its territories back at once (its members
// have gone, so nobody's chest comes). Each end holds only while the
// territory is as read (its tenure), so two runs at once end it once. The
// cron's every minute, and every look.
export async function settleConquest(db, now, { cron = false } = {}) {
  if (!conquestOn()) return;
  const [made, { results: ended }] = await db.batch([
    db.prepare('SELECT COUNT(*) AS count FROM conquest_territories'),
    db.prepare('SELECT * FROM conquest_territories t WHERE t.guild_id IS NOT NULL AND (t.ends_at <= ? OR NOT EXISTS (SELECT 1 FROM guilds g WHERE g.id = t.guild_id))').bind(now),
  ]);
  if (!made.results[0]?.count) {
    await recountCopies(db, now);
    return;
  }
  for (const territory of ended) {
    const to = Math.min(territory.ends_at, now);
    try {
      await atomically(db, [
        assertion(db, '(SELECT tenure FROM conquest_territories WHERE id = ?) = ?', [territory.id, territory.tenure]),
        chronicle(db, territory.guild_id, 'conquestEnded', { territory: { kind: territory.kind, copy: territory.copy }, hours: Math.floor((to - territory.since) / HOUR) }, now, {
          once: `conquest:${territory.id}:${territory.tenure}:ended`,
        }),
        ...(await holdEnds(db, territory, to, now)),
        db.prepare('UPDATE conquest_territories SET guild_id = NULL, tenure = tenure + 1, since = ?, ends_at = NULL, shield_until = NULL WHERE id = ? AND tenure = ?').bind(to, territory.id, territory.tenure),
      ]);
    } catch (error) {
      // Ended meanwhile by another run.
      if (!(error instanceof ApiError)) throw error;
    }
  }
  if (ended.length > 0 || (cron && now % HOUR < MINUTE)) await recountCopies(db, now);
}

// --- The page's view ------------------------------------------------------

// The fighters of characters (their rows): each as it is saved, its stats,
// skills, evolution and the items it wears (as the sieges' fightersOf).
export async function fightersOf(db, rows) {
  const ids = [...new Set(rows.map((row) => row.id))];
  const { results } = await db
    .prepare(`SELECT id, character_id, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (SELECT value FROM json_each(?)) ORDER BY id`)
    // One list however many: D1 takes a hundred bound values a query.
    .bind(JSON.stringify(ids))
    .all();
  const worn = new Map(ids.map((id) => [id, []]));
  for (const item of results) worn.get(item.character_id).push({ id: item.id, equippedSlot: item.slot, ...JSON.parse(item.data) });
  return new Map(rows.map((row) => [row.id, { character: engineCharacter(row), equipped: worn.get(row.id), name: row.name }]));
}

// The defenders of the territories' current tenures, in their order, each
// with its character as it is now (`alive` null when it was removed: its
// echo counts as broken).
const defendersStatement = (db) =>
  db.prepare(
    `SELECT d.territory_id, d.tenure, d.character_id, d.place, d.card_hp, c.id AS alive, c.name, c.level, c.class_id, c.appearance, c.skin, c.evolution
     FROM conquest_defenders d JOIN conquest_territories t ON t.id = d.territory_id AND t.tenure = d.tenure
     LEFT JOIN characters c ON c.id = d.character_id AND c.created_at <= t.since
     ORDER BY d.territory_id, d.place`,
  );

// The profession a territory's goods come from, by name, and the member's
// level in it: only the goods it revealed come in the chests (#463).
function knownGoods(kindId, professions, game) {
  const id = conquestProfession(kindId);
  if (!id) return null;
  return { profession: game.professionsById[id]?.name ?? id, level: professionState(professions, id).level };
}

// What a character sees of the map: every territory with its holder and
// clock, a free one's guardian with the guild's own bar of it (or the bar
// it would have), the podcięcia waiting on it and the race (1435 B), a held
// one's defenders with those the guild has broken; the guild's part; the
// character's attacks and takings' loot left today, its strike's bonuses and
// its chests, those that open first; and the loot of each kind at its level,
// an hour of it and the bonus (of the goods its professions know, #463).
export async function conquestView(db, player, guild, now) {
  const { row } = player;
  const game = content();
  const professions = JSON.parse(row.professions ?? '{}');
  const conquest = rules();
  const day = questPeriod('daily', now, game).key;
  // The guild's members and its Wezwanie wait for none of the map's rows.
  const [map, members, strike] = await Promise.all([
    db.batch([
      db.prepare('SELECT t.*, g.name AS guild_name, g.tag AS guild_tag, g.crest FROM conquest_territories t LEFT JOIN guilds g ON g.id = t.guild_id ORDER BY t.kind, t.copy'),
      db.prepare('SELECT b.* FROM conquest_bars b JOIN conquest_territories t ON t.id = b.territory_id AND t.tenure = b.tenure AND t.guild_id IS NULL'),
      defendersStatement(db),
      db.prepare('SELECT b.territory_id, b.defender_id FROM conquest_breaks b JOIN conquest_territories t ON t.id = b.territory_id AND t.tenure = b.tenure WHERE b.guild_id = ?').bind(guild?.id ?? 0),
      attacksToday(db, row, day),
      waitingLoot(db, row),
      measuresStatement(db, guild?.id ?? 0),
      db.prepare("SELECT kind FROM conquest_chests WHERE character_id = ? AND source = 'taking' AND day = ? AND created_at >= ?").bind(row.id, day, row.created_at),
    ]),
    guild ? membersOf(db, guild.id, now) : [],
    guild ? strikeView(db, { guild, row, target: null, now }) : null,
  ]);
  const [{ results: territories }, { results: bars }, { results: defenders }, { results: breaks }, used, { results: waiting }, { results: measures }, { results: takings }] = map;
  const surplus = await surplusKinds(db, territories, now);
  const strength = strengthOf(members, measuredBy(measures));
  const active = members.filter((member) => member.active).length;
  const broken = new Set(breaks.map((one) => `${one.territory_id}:${one.defender_id}`));
  const ownBars = guild ? bars.filter((bar) => bar.guild_id === guild.id) : [];
  // The defenders' bars (CONQUEST_BARS), with the podcięcia waiting on them.
  const bared = conquestBarsOn() ? await defendersView(db, { guild, row, territories, defenders, broken }) : null;
  const struckHeld = bared && guild ? territories.filter((territory) => bared.get(territory.id)?.assault.started) : [];
  const targets = [...ownBars.map((bar) => targetOf({ id: bar.territory_id, tenure: bar.tenure }, guild.id)), ...struckHeld.map((territory) => targetOf(territory, guild.id))];
  const undercuts = guild ? await undercutsOn(db, targets, row) : new Map();
  return {
    level: row.level,
    guild: guild && {
      id: guild.id,
      tag: guild.tag,
      name: guild.name,
      ...crestOf(guild),
      active,
      qualifies: active >= conquest.minActive,
      held: territories.filter((territory) => territory.guild_id === guild.id).length,
    },
    attacks: { left: Math.max(0, conquest.attacksPerDay - (used.results[0]?.count ?? 0)), perDay: conquest.attacksPerDay },
    // The loot of takings the character may still have today, and the kinds
    // it has had it for.
    takings: { left: Math.max(0, conquest.takingsPerDay - takings.length), perDay: conquest.takingsPerDay, kinds: takings.map((one) => one.kind) },
    strike,
    territories: territories.map((territory) => {
      const kind = conquestKind(territory.kind, game);
      const base = { id: territory.id, kind: territory.kind, copy: territory.copy, name: territoryName(territory) };
      if (territory.guild_id === null) {
        const own = ownBars.find((bar) => bar.territory_id === territory.id);
        const maxHp = own ? own.max_hp : conquestGuardianHp({ ...strength, kind }, game);
        return {
          ...base,
          holder: null,
          guardian: {
            monsterId: kind.monster,
            name: game.monstersById[kind.monster]?.name ?? kind.monster,
            level: own ? own.level : strength.level,
            maxHp,
            hp: own ? own.hp : maxHp,
            started: Boolean(own),
          },
          race: conquestRace(
            bars.filter((bar) => bar.territory_id === territory.id).map((bar) => ({ guildId: bar.guild_id, hp: bar.hp, maxHp: bar.max_hp })),
            guild?.id ?? 0,
          ),
          undercuts: (own && undercuts.get(targetOf(territory, guild.id))) ?? null,
        };
      }
      return {
        ...base,
        holder: { id: territory.guild_id, tag: territory.guild_tag, name: territory.guild_name, ...crestOf(territory), own: territory.guild_id === guild?.id },
        since: territory.since,
        endsAt: territory.ends_at,
        // One of a kind with a copy too many: gone once it is back.
        surplus: surplus.has(territory.kind),
        shieldUntil: territory.shield_until,
        bonusAt: territory.since + conquest.bonusHours * HOUR,
        defenders: defenders
          .filter((one) => one.territory_id === territory.id)
          .map((one) =>
            one.alive === null
              ? { id: one.character_id, gone: true, broken: true }
              : {
                  id: one.character_id,
                  name: one.name,
                  level: one.level,
                  classId: one.class_id,
                  appearance: one.appearance,
                  skin: one.skin,
                  evolution: one.evolution,
                  broken: broken.has(`${territory.id}:${one.character_id}`),
                  ...bared?.get(territory.id).defenders.get(one.character_id),
                },
          ),
        ...(bared && { assault: bared.get(territory.id).assault, undercuts: undercuts.get(targetOf(territory, guild?.id)) ?? null }),
      };
    }),
    loot: Object.fromEntries(conquest.kinds.map((kind) => [kind.id, { hourly: conquestHourly(kind.id, row.level, row.class_level, game, professions), bonus: conquestBonus(kind.id, row.level, game, professions), known: knownGoods(kind.id, professions, game) }])),
    chests: conquestWaiting(waiting, game)
      .map(({ kind, ids, loot, ready, takings: taken, hours, attacks, bonuses }) => ({ id: ids[0], kind, name: kindName(kind), loot, ready, takings: taken, hours, attacks, bonus: bonuses > 0 }))
      .sort((a, b) => Number(b.ready) - Number(a.ready)),
  };
}

// The loot waiting for a character (its rows of conquest_chests not opened
// yet), of one kind of territory or of them all.
const waitingLoot = (db, row, kind = null) =>
  db.prepare('SELECT id, kind, copy, hours, bonus, source, loot FROM conquest_chests WHERE character_id = ?1 AND opened_at IS NULL AND created_at >= ?2 AND (?3 IS NULL OR kind = ?3) ORDER BY id').bind(row.id, row.created_at, kind);

// Whether something waits in Podbój for the guild's dots (guild-todo.js):
// a chest with enough in it to open, or an attack left today while the guild
// strikes a guardian, or another guild's defenders (CONQUEST_BARS), whose
// territory it may still take: not with all its maxHeld territories held
// (the author, 22.12.2026: „Podboje nie powinny się świecić na żółto
// powiadomieniem, jeśli Gildia ma wszystkie 3 tereny możliwe zajęte”), nor
// one of that kind, nor with too few active members,
// as the attack would be refused then (takeRefusal). The members are read
// only once everything else says there is an attack to make.
export async function conquestTodo(db, row, guild, now) {
  if (!conquestOn() || !guild) return false;
  const day = questPeriod('daily', now, content()).key;
  const { taking, hour, least } = conquestShares(content());
  const [chest, used, own] = await db.batch([
    // As conquestWaiting counts it, a row with no `loot` of its own included.
    db
      .prepare('SELECT 1 FROM conquest_chests WHERE character_id = ? AND opened_at IS NULL AND created_at >= ? GROUP BY kind HAVING SUM(COALESCE(loot, ? + ? * hours)) >= ? LIMIT 1')
      .bind(row.id, row.created_at, taking, hour, least - 1e-6),
    attacksToday(db, row, day),
    // The kinds the guild holds, and those of the guardians it strikes and
    // of the lands whose defenders it strikes.
    db
      .prepare(
        `SELECT t.kind, t.guild_id IS NOT NULL AND t.guild_id = ?1 AS held FROM conquest_territories t
         WHERE t.guild_id = ?1 OR (t.guild_id IS NULL AND EXISTS (SELECT 1 FROM conquest_bars b WHERE b.territory_id = t.id AND b.tenure = t.tenure AND b.guild_id = ?1 AND b.hp > 0))
           OR (?2 AND t.guild_id IS NOT NULL AND EXISTS (SELECT 1 FROM conquest_defender_bars b WHERE b.territory_id = t.id AND b.tenure = t.tenure AND b.guild_id = ?1 AND b.hp > 0))`,
      )
      .bind(guild.id, conquestBarsOn() ? 1 : 0),
  ]);
  if (chest.results.length > 0) return true;
  if ((used.results[0]?.count ?? 0) >= rules().attacksPerDay) return false;
  const held = own.results.filter((one) => one.held);
  if (!own.results.some((one) => !one.held && !placeRefusal(held, one.kind))) return false;
  return !activeRefusal(await membersOf(db, guild.id, now));
}

// --- The routes -----------------------------------------------------------

// A character with the Społeczność and its guild (or null), the map
// settled at `now`.
async function conquestPlayer(context) {
  requireConquest();
  const found = await guildPlayer(context, errors());
  await settleConquest(found.db, context.now);
  return found;
}

// GET /api/guild/conquest: the map as the character sees it.
export async function getConquest(context) {
  const { player, guild, db } = await conquestPlayer(context);
  return json({ conquest: await conquestView(db, player, guild, context.now) });
}

// The territory a request names ({ territory }: its id), as stored now.
async function territoryOf(db, body) {
  const id = Number(body.territory);
  const territory = Number.isInteger(id) ? await db.prepare('SELECT * FROM conquest_territories WHERE id = ?').bind(id).first() : null;
  if (!territory) throw new ApiError(404, 'no_territory', errors().noTerritory);
  return territory;
}

// What stops the character's guild from taking one more territory of
// `kind`, or null: fewer than minActive active members, maxHeld held, one
// of that kind held (1418 A, 1427 C).
const takeRefusal = (members, held, kind) => activeRefusal(members) ?? placeRefusal(held, kind);

function activeRefusal(members) {
  const conquest = rules();
  if (members.filter((member) => member.active).length >= conquest.minActive) return null;
  return new ApiError(409, 'not_qualified', filled(errors().notQualified, { count: conquest.minActive, days: conquest.activeDays }));
}

function placeRefusal(held, kind) {
  const conquest = rules();
  if (held.some((one) => one.kind === kind)) return new ApiError(409, 'kind_taken', words().kindTaken);
  if (held.length >= conquest.maxHeld) return new ApiError(409, 'full', filled(words().full, { max: conquest.maxHeld }));
  return null;
}

// The guild's members and what stops it from taking one more territory of
// `kind`.
async function guildState(db, guild, kind, now) {
  const members = await membersOf(db, guild.id, now);
  const { results: held } = await db.prepare('SELECT kind FROM conquest_territories WHERE guild_id = ?').bind(guild.id).all();
  return { members, refusal: takeRefusal(members, held, kind) };
}

// The statements that hold a batch to the guild's places: still fewer than
// maxHeld territories and none of `kind`.
export const placesHold = (db, guildId, kind) => [
  assertion(db, '(SELECT COUNT(*) FROM conquest_territories WHERE guild_id = ?) < ?', [guildId, rules().maxHeld]),
  assertion(db, 'NOT EXISTS (SELECT 1 FROM conquest_territories WHERE guild_id = ? AND kind = ?)', [guildId, kind]),
];

// A territory taken by `guild` at `now` from its tenure as read: its new
// tenure with the guild, its clock to `ends` (endsAfterTaking; 24 h, a
// surplus copy's as it was) and the shield within it, its defenders
// (`defenders`, character ids, in their order), the old tenures' bars,
// breaks and defenders gone, and the taking's loot to the guild's members
// (takingLoot). Holds only while the territory is still at that tenure (the
// batch's assertions say so first).
function takeStatements(db, territory, guild, defenders, now, ends) {
  const next = territory.tenure + 1;
  return [
    db
      .prepare('UPDATE conquest_territories SET guild_id = ?, tenure = ?, since = ?, ends_at = ?, shield_until = ?, looted = 1 WHERE id = ? AND tenure = ?')
      .bind(guild.id, next, now, ends, Math.min(ends, now + rules().protectionHours * HOUR), territory.id, territory.tenure),
    ...defenders.map((characterId, place) => db.prepare('INSERT OR IGNORE INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (?, ?, ?, ?)').bind(territory.id, next, characterId, place)),
    db.prepare('DELETE FROM conquest_bars WHERE territory_id = ? AND tenure < ?').bind(territory.id, next),
    db.prepare('DELETE FROM conquest_breaks WHERE territory_id = ? AND tenure < ?').bind(territory.id, next),
    db.prepare('DELETE FROM conquest_defenders WHERE territory_id = ? AND tenure < ?').bind(territory.id, next),
    db.prepare('DELETE FROM conquest_defender_bars WHERE territory_id = ? AND tenure < ?').bind(territory.id, next),
    takingLoot(db, territory, guild, now),
  ];
}

// A free territory taken by the guild whose bar of its guardian is empty,
// if it is still free and the guild still has a place for it: its
// defenders those who dealt the guardian the most in this tenure, topped
// up with the strongest active members. Whether it was taken.
async function capture(db, { territory, guild, row, members, now }) {
  const { results: hits } = await db
    .prepare('SELECT character_id, SUM(damage) AS damage FROM conquest_attacks WHERE territory_id = ? AND tenure = ? AND guild_id = ? GROUP BY character_id')
    .bind(territory.id, territory.tenure, guild.id)
    .all();
  const chosen = conquestDefenders({ hits: hits.map((hit) => ({ characterId: hit.character_id, damage: hit.damage })), members }, rules().defenders);
  const ends = await endsAfterTaking(db, territory, now);
  try {
    await atomically(db, [
      assertion(db, 'EXISTS (SELECT 1 FROM conquest_territories WHERE id = ? AND tenure = ? AND guild_id IS NULL)', [territory.id, territory.tenure]),
      assertion(db, '(SELECT hp FROM conquest_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ?) <= 0', [territory.id, territory.tenure, guild.id]),
      ...placesHold(db, guild.id, territory.kind),
      chronicle(db, guild.id, 'conquestTaken', { territory: { kind: territory.kind, copy: territory.copy }, name: row.name }, now, {
        characterId: row.id,
        once: `conquest:${territory.id}:${territory.tenure}:taken`,
      }),
      ...takeStatements(db, territory, guild, chosen, now, ends),
    ]);
    return true;
  } catch (error) {
    // Another guild was first, or the guild's places filled meanwhile.
    if (!(error instanceof ApiError)) throw error;
    return false;
  }
}

// POST /api/guild/conquest/attack { territory, kind }: a Podbój attack on a
// free territory's guardian, on the guild's own bar of it (made with the
// first blow), as a "Cios" or a "Podcięcie" (guild-strike.js). The blow
// that empties the bar takes the territory for the guild, if no other
// guild took it meanwhile; a bar emptied while the guild had no place for
// it takes the territory at the next tap, with no attack used. No XP; the
// attack's loot goes into the character's chest of that kind (attackLoot); the
// fight played back at once, as the Bestia's.
export async function attackConquest(context) {
  const { player, guild, db } = await conquestPlayer(context);
  if (!guild) throw new ApiError(409, 'no_guild', words().noGuild);
  const { row } = player;
  const now = context.now;
  const game = content();
  const body = await readJson(context.request);
  const { kind: kindOfStrike, boosted } = strikeChoice(body);
  const territory = await territoryOf(db, body);
  if (territory.guild_id !== null) throw new ApiError(409, 'held', conquestBarsOn() ? words().bars.errors.held : errors().held);
  const kind = conquestKind(territory.kind, game);
  const { members, refusal } = await guildState(db, guild, territory.kind, now);
  if (refusal) throw refusal;
  const found = await db.prepare('SELECT * FROM conquest_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ?').bind(territory.id, territory.tenure, guild.id).first();
  if (found && found.hp <= 0) {
    if (!(await capture(db, { territory, guild, row, members, now }))) throw new ApiError(409, 'raced', errors().raced);
    const lootText = await lootWords(db, row, territory, { attack: false, taken: true, now });
    return json({
      attack: { damage: 0, hp: 0, maxHp: found.max_hp, taken: true, text: filled(words().taken, { territory: territoryName(territory) }), lootText },
      conquest: await conquestView(db, player, guild, now),
    });
  }
  const day = questPeriod('daily', now, game).key;
  if ((await attacksToday(db, row, day).first()).count >= rules().attacksPerDay) throw new ApiError(409, 'no_attacks', errors().noAttacks);
  const strength = found ? null : strengthOf(members, measuredBy((await measuresStatement(db, guild.id).all()).results));
  const bar = found ?? { level: strength.level, members: strength.members, max_hp: conquestGuardianHp({ ...strength, kind }, game) };
  const hp = found ? found.hp : bar.max_hp;
  const plan = await strikePlan(db, { guild, row, target: targetOf(territory, guild.id), kind: kindOfStrike, boosted, now });
  const fight = conquestGuardianFight(
    {
      character: engineCharacter(row),
      equipped: equippedItems(player),
      name: row.name,
      guardian: { monsterId: kind.monster, level: bar.level, hp, maxHp: bar.max_hp },
      seed: toHex(crypto.getRandomValues(new Uint8Array(16))),
      trophies: trophiesFor(player, now, [kind.monster]),
      power: plan.power,
    },
    game,
  );
  const where = [territory.id, territory.tenure, guild.id];
  const results = await atomically(
    db,
    [
      sameVersion(db, row),
      attacksAssertion(db, row, day),
      assertion(db, 'EXISTS (SELECT 1 FROM conquest_territories WHERE id = ? AND tenure = ? AND guild_id IS NULL)', [territory.id, territory.tenure]),
      ...placesHold(db, guild.id, territory.kind),
      db
        .prepare('INSERT OR IGNORE INTO conquest_bars (territory_id, tenure, guild_id, level, members, max_hp, hp, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(...where, bar.level, bar.members, bar.max_hp, bar.max_hp, now),
      assertion(db, '(SELECT hp FROM conquest_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ?) > 0', where),
      db
        .prepare(
          `INSERT INTO conquest_attacks (character_id, guild_id, territory_id, tenure, kind, damage, day, at)
           SELECT ?, ?, ?, ?, ?, MIN(?, hp), ?, ? FROM conquest_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ?`,
        )
        .bind(row.id, guild.id, territory.id, territory.tenure, kindOfStrike, fight.damage, day, now, ...where),
      // The attack counts for the achievements (achievements.js, from 0.6.26).
      ...featGains(db, row.id, { conquestAttacks: 1 }),
      attackLoot(db, row, guild, territory, now),
      db.prepare('UPDATE conquest_bars SET hp = MAX(0, hp - ?) WHERE territory_id = ? AND tenure = ? AND guild_id = ?').bind(fight.damage, ...where),
      db.prepare('SELECT hp FROM conquest_bars WHERE territory_id = ? AND tenure = ? AND guild_id = ?').bind(...where),
      ...plan.statements,
    ],
    () => new ApiError(409, 'raced', errors().raced),
  );
  const left = results[results.length - 1 - plan.statements.length].results[0]?.hp ?? 0;
  const dealt = Math.min(fight.damage, hp);
  const taken = left <= 0 && (await capture(db, { territory, guild, row, members, now }));
  const lootText = await lootWords(db, row, territory, { attack: true, taken, now });
  return json({
    attack: {
      damage: dealt,
      hp: left,
      maxHp: bar.max_hp,
      taken,
      won: fight.won,
      fight: fight.replay,
      kind: kindOfStrike,
      boosts: plan.boosts,
      boostsText: boostsText(plan.boosts),
      lootText,
      text: [
        filled(words().struck, { damage: numberText(dealt), name: game.monstersById[kind.monster]?.name ?? kind.monster }),
        taken && filled(words().taken, { territory: territoryName(territory) }),
        left <= 0 && !taken && words().emptied,
      ]
        .filter(Boolean)
        .join(' '),
    },
    conquest: await conquestView(db, player, guild, now),
  });
}

// The defenders of a held territory whose characters are still there (their
// whole rows), in their order, each with the HP of its card once written
// down (conquest-defenders.js).
export async function standingDefenders(db, territory) {
  const { results } = await db
    .prepare(
      `SELECT c.*, d.card_hp FROM conquest_defenders d JOIN characters c ON c.id = d.character_id AND c.created_at <= ?
       WHERE d.territory_id = ? AND d.tenure = ? ORDER BY d.place`,
    )
    .bind(territory.since, territory.id, territory.tenure)
    .all();
  return results;
}

// A held territory passed to `guild`, which has beaten all its defenders, if
// it is still the other guild's and the guild has a place for it: its new
// defenders those of `hits` (without them, those who struck the most off
// the defenders' bars in this tenure), topped up with the strongest active
// members; the old guild's members get their chests for the hours held,
// and the Kronika of both its line (`line`, the winner's). Whether it passed.
export async function passOver(db, { territory, guild, row, members, hits = null, now, line = 'conquestWon' }) {
  const struck =
    hits ??
    (
      await db
        .prepare('SELECT character_id AS characterId, SUM(damage) AS damage FROM conquest_attacks WHERE territory_id = ? AND tenure = ? AND guild_id = ? AND damage > 0 GROUP BY character_id')
        .bind(territory.id, territory.tenure, guild.id)
        .all()
    ).results;
  const chosen = conquestDefenders({ hits: struck, members }, rules().defenders);
  const loser = await db.prepare('SELECT name, tag FROM guilds WHERE id = ?').bind(territory.guild_id).first();
  const place = { kind: territory.kind, copy: territory.copy };
  const ends = await endsAfterTaking(db, territory, now);
  try {
    await atomically(db, [
      assertion(db, 'EXISTS (SELECT 1 FROM conquest_territories WHERE id = ? AND tenure = ? AND guild_id = ?)', [territory.id, territory.tenure, territory.guild_id]),
      ...placesHold(db, guild.id, territory.kind),
      chronicle(db, guild.id, line, { territory: place, name: row.name, tag: loser?.tag ?? '', guild: loser?.name ?? '' }, now, {
        characterId: row.id,
        once: `conquest:${territory.id}:${territory.tenure}:won`,
      }),
      chronicle(db, territory.guild_id, 'conquestLost', { territory: place, tag: guild.tag, guild: guild.name, hours: Math.floor((now - territory.since) / HOUR) }, now, {
        once: `conquest:${territory.id}:${territory.tenure}:lost`,
      }),
      ...(await holdEnds(db, territory, now, now)),
      ...takeStatements(db, territory, guild, chosen, now, ends),
    ]);
    return true;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return false;
  }
}

// POST /api/guild/conquest/challenge { territory, defender }: a Podbój
// attack on another guild's territory, a duel of the Arena with the echo
// of one of its defenders (the character as saved, full HP, no potions,
// arenaDuel). A won duel breaks the echo for the challenger's guild; when
// its guild has broken all of them, the territory passes to it (if still
// the other guild's): the old guild's members get their chests for the
// hours held, the new defenders are those who broke the echoes.
export async function challengeConquest(context) {
  const { player, guild, db } = await conquestPlayer(context);
  if (!guild) throw new ApiError(409, 'no_guild', words().noGuild);
  const { row } = player;
  const now = context.now;
  const game = content();
  const body = await readJson(context.request);
  const territory = await territoryOf(db, body);
  if (territory.guild_id === null) throw new ApiError(409, 'not_held', errors().notHeld);
  if (territory.guild_id === guild.id) throw new ApiError(409, 'own', errors().own);
  if ((territory.shield_until ?? 0) > now) throw new ApiError(409, 'shielded', words().shielded);
  const { members, refusal } = await guildState(db, guild, territory.kind, now);
  if (refusal) throw refusal;
  if (conquestBarsOn()) return strikeDefender({ db, player, guild, members, territory, body, now });
  const day = questPeriod('daily', now, game).key;
  if ((await attacksToday(db, row, day).first()).count >= rules().attacksPerDay) throw new ApiError(409, 'no_attacks', errors().noAttacks);
  // The echoes standing: the defenders whose characters are still there.
  const standing = await standingDefenders(db, territory);
  const echo = standing.find((one) => one.id === Number(body.defender));
  if (!echo) throw new ApiError(404, 'no_defender', errors().noDefender);
  const already = await db
    .prepare('SELECT 1 FROM conquest_breaks WHERE territory_id = ? AND tenure = ? AND guild_id = ? AND defender_id = ?')
    .bind(territory.id, territory.tenure, guild.id, echo.id)
    .first();
  if (already) throw new ApiError(409, 'broken', errors().broken);
  const fighters = await fightersOf(db, [row, echo]);
  const duel = arenaDuel({ attacker: fighters.get(row.id), defender: fighters.get(echo.id), seed: toHex(crypto.getRandomValues(new Uint8Array(16))) }, game);
  const won = duel.result === 'win';
  await atomically(
    db,
    [
      sameVersion(db, row),
      attacksAssertion(db, row, day),
      assertion(db, 'EXISTS (SELECT 1 FROM conquest_territories WHERE id = ? AND tenure = ? AND guild_id = ? AND COALESCE(shield_until, 0) <= ?)', [territory.id, territory.tenure, territory.guild_id, now]),
      ...placesHold(db, guild.id, territory.kind),
      db
        .prepare('INSERT INTO conquest_attacks (character_id, guild_id, territory_id, tenure, kind, defender_id, result, day, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(row.id, guild.id, territory.id, territory.tenure, 'duel', echo.id, duel.result, day, now),
      ...featGains(db, row.id, { conquestAttacks: 1 }),
      attackLoot(db, row, guild, territory, now),
      ...(won
        ? [db.prepare('INSERT OR IGNORE INTO conquest_breaks (territory_id, tenure, guild_id, defender_id, breaker_id, at) VALUES (?, ?, ?, ?, ?, ?)').bind(territory.id, territory.tenure, guild.id, echo.id, row.id, now)]
        : []),
    ],
    () => new ApiError(409, 'raced', errors().raced),
  );
  let taken = false;
  if (won) {
    const { results: breaks } = await db
      .prepare('SELECT defender_id, breaker_id FROM conquest_breaks WHERE territory_id = ? AND tenure = ? AND guild_id = ? ORDER BY at, defender_id')
      .bind(territory.id, territory.tenure, guild.id)
      .all();
    if (standing.every((one) => breaks.some((cut) => cut.defender_id === one.id))) {
      // All the echoes broken: the territory passes, its new defenders those
      // who broke them (the first first), topped up with the strongest
      // active members.
      taken = await passOver(db, { territory, guild, row, members, hits: breaks.map((cut, index) => ({ characterId: cut.breaker_id, damage: breaks.length - index })), now });
    }
  }
  const said = { win: words().duelWon, loss: words().duelLost, draw: words().duelDraw }[duel.result];
  const lootText = await lootWords(db, row, territory, { attack: true, taken, now });
  return json({
    duel: {
      result: duel.result,
      name: echo.name,
      taken,
      fight: duel.fight,
      text: [filled(said, { name: echo.name }), taken && filled(words().takenBack, { territory: territoryName(territory) })].filter(Boolean).join(' '),
      lootText,
    },
    conquest: await conquestView(db, player, guild, now),
  });
}

// What a chest held, in words: "2 400 złota, 12 × Kwarc, 3 × Szafir".
function goodsText(goods) {
  const game = content();
  if (goodsEmpty(goods)) return words().nothing;
  const counted = (stacks, byId) => Object.entries(stacks).map(([id, count]) => `${numberText(count)} × ${byId[id]?.name ?? id}`);
  const scrolls = Object.fromEntries([game.workshop?.scroll, game.workshop?.steadyScroll].filter(Boolean).map((scroll) => [scroll.id, scroll]));
  return [
    goods.gold > 0 && filled(words().goldCount, { count: numberText(goods.gold) }),
    ...counted(goods.resources, game.resourcesById),
    Object.keys(goods.materials).length > 0 && materialsText(goods.materials, game),
    ...counted(goods.parts, game.partsById),
    ...counted(goods.minerals, game.mineralsById),
    ...counted(goods.herbs, game.herbsById),
    ...counted(goods.pantry, game.pantryById),
    ...counted(goods.scrolls, scrolls),
    (goods.timePoints ?? 0) > 0 && `${numberText(goods.timePoints)} ${countedForm(goods.timePoints, words().timePointForms)}`,
  ]
    .filter(Boolean)
    .join(', ');
}

// The same for the page's slots (guild-chest-open.js): the materials as the
// bag names them, the rest each with its kind, name and count.
function goodsHeld(goods) {
  const game = content();
  const scrolls = Object.fromEntries([game.workshop?.scroll, game.workshop?.steadyScroll].filter(Boolean).map((scroll) => [scroll.id, scroll]));
  const named = (kind, stacks, byId) =>
    Object.entries(stacks ?? {})
      .filter(([, count]) => count > 0)
      .map(([id, count]) => ({ kind, id, name: byId[id]?.name ?? id, count }));
  return {
    gold: goods.gold,
    timePoints: goods.timePoints ?? 0,
    materials: Object.entries(goods.materials)
      .filter(([, count]) => count > 0)
      .map(([key, count]) => {
        const { materialId, name, label, color, rarityName } = materialView(key, count, game);
        return { key, materialId, name, label, color, rarityName, count };
      }),
    goods: [
      ...named('resource', goods.resources, game.resourcesById),
      ...named('part', goods.parts, game.partsById),
      ...named('mineral', goods.minerals, game.mineralsById),
      ...named('herb', goods.herbs, game.herbsById),
      ...named('pantry', goods.pantry, game.pantryById),
      ...named('scroll', goods.scrolls, scrolls),
    ],
  };
}

// POST /api/guild/conquest/claim { chest }: a chest opened, once: that of the
// kind of territory of the row `chest`, with all that waits for the character of
// that kind (conquestWaiting), if it is enough to open. Its loot is drawn at the
// character's level now (conquestChest) and given, written down with the first
// of its rows, in one batch that holds only while the character and the rows are
// as read. Also outside the guild it was earned in.
export async function claimConquestChest(context) {
  requireConquest();
  const { session, player, guild, db } = await guildPlayer(context, errors());
  const { row } = player;
  const now = context.now;
  const body = await readJson(context.request);
  const id = Number(body.chest);
  const chest = Number.isInteger(id) ? await db.prepare('SELECT * FROM conquest_chests WHERE id = ? AND character_id = ? AND created_at >= ?').bind(id, row.id, row.created_at).first() : null;
  if (!chest) throw new ApiError(404, 'no_chest', errors().noChest);
  if (chest.opened_at !== null) throw new ApiError(409, 'claimed', errors().claimed);
  const [gathered] = conquestWaiting((await waitingLoot(db, row, chest.kind).all()).results, content());
  if (!gathered?.ready) throw new ApiError(409, 'chest_small', errors().small);
  const { ids, loot, bonuses } = gathered;
  const goods = conquestChest(
    { kind: chest.kind, level: row.level, classLevel: row.class_level, hours: loot, bonuses, seed: `${row.id}:conquest:${ids[0]}-${ids.at(-1)}-${ids.length}`, professions: JSON.parse(row.professions ?? '{}') },
    content(),
  );
  // Each JSON column of stacks with its counts added one by one, so what
  // changed meanwhile elsewhere stays.
  const sets = [];
  const binds = [];
  for (const column of ['resources', 'materials', 'parts', 'minerals', 'herbs', 'pantry']) {
    const found = Object.entries(goods[column]);
    if (found.length === 0) continue;
    sets.push(`${column} = json_set(COALESCE(${column}, '{}'), ${found.map(() => `?, COALESCE(json_extract(COALESCE(${column}, '{}'), ?), 0) + ?`).join(', ')})`);
    binds.push(...found.flatMap(([key, count]) => [path(key), path(key), count]));
  }
  if (goods.gold > 0) {
    sets.push('gold = gold + ?');
    binds.push(goods.gold);
  }
  // The Skarbiec's Time Points (#535).
  if ((goods.timePoints ?? 0) > 0) {
    sets.push('time_points = time_points + ?');
    binds.push(goods.timePoints);
  }
  const scrolls = scrollAdds(goods.scrolls);
  // One list however many: D1 takes a hundred bound values a query.
  const list = JSON.stringify(ids);
  await atomically(db, [
    sameVersion(db, row),
    assertion(db, '(SELECT COUNT(*) FROM conquest_chests WHERE id IN (SELECT value FROM json_each(?)) AND opened_at IS NULL) = ?', [list, ids.length]),
    db.prepare('UPDATE conquest_chests SET opened_at = ?, contents = CASE WHEN id = ? THEN ? END WHERE id IN (SELECT value FROM json_each(?))').bind(now, ids[0], JSON.stringify(goods), list),
    db.prepare(`UPDATE characters SET ${[...sets, 'version = version + 1'].join(', ')}${scrolls.sql} WHERE id = ? AND version = ?`).bind(...binds, ...scrolls.binds, row.id, row.version),
  ]);
  const after = await loadPlayer(db, session.userId);
  return json({
    chest: { id: ids[0], goods, held: goodsHeld(goods), text: filled(words().opened, { territory: kindName(chest.kind), contents: goodsText(goods) }) },
    character: characterView(after, now),
    conquest: await conquestView(db, after, guild, now),
  });
}
