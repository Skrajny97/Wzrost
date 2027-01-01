// The Oblężenie Grodu (data/guilds.json `siege`; the engine's guild-siege.js
// has the rules; DECISIONS.md, "Nowa Gildia: plac grodu i Oblężenia
// Grodów", 1376–1414), only where GUILD_BOARD is on (features.js), in the
// Namiot Wojenny of the Gildia's board (src/client/guild-siege.js).
//
// The week's sieges are drawn once a week, at the first run of the cron
// (or the first look) of the week, for every guild with members then: each
// attacks the next one of an order drawn by lot and defends against the one
// before it (siegePairs, 1378), the sieges in the parts of the week in turn.
// A siege's turns start at the midnight of its part's first day; a member
// gives one order a turn and may change it till the turn's end (1377). The
// cron resolves every turn that has ended (settleSieges), and a look at the
// page, an order or a donation resolves its guild's first, should the cron
// have missed them; each turn is one batch that holds only while the turn
// before is the last resolved and the orders (and at the Sala Narad the
// champions) are those read, so a turn is resolved once, whoever comes
// first, with what was given before it ended. Its clashes and the Sala
// Narad's duels are fights of the Arena (arenaDuel) of the characters as
// they are saved then, each kept with its playback, in Polish and, where
// English is on, in English, for "Obejrzyj walkę". The turn that ends a
// siege writes what it brought (1381 A, 1385 A): the Sława of each guild,
// counted in its Sława of the week (guild-fame.js), and the chests of each
// member who fought, their gold and Punkty Systemu given at once; the
// guild that took the whole fort shows the enemy's banner for
// rewards.bannerDays days. The machines (1379 A) are a siege's own: each
// member from the players' Wymiana's level on donates its own resources to
// its guild's, in one batch that holds only while the character holds them
// and the machine still lacks them. A week's rows go once the week after
// it is drawn.

import {
  championLineup,
  countedForm,
  defenderFight,
  fightingWay,
  hallDuels,
  hallRing,
  orderBase,
  orderStrength,
  SCOUT,
  scoutCount,
  sectionState,
  siegeChest,
  siegeClock,
  siegePairs,
  siegeRewards,
  siegeRules,
  siegeTurn,
  siegeTurnEnd,
  siegeTurnMs,
  siegeWeek,
} from '../engine/index.js';
import { arenaDuel } from '../engine/pvp-arena.js';
import { featGains } from './achievements.js';
import { assertion, atomically, raced } from './atomic.js';
import { characterView, engineCharacter, loadPlayer, walletOf } from './characters.js';
import { content, contentIn } from './content.js';
import { fromBase64, toBase64, toHex } from './encoding.js';
import { englishOn, guildKeeperOn, siegeTutorialOn, siegesOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { crestOf } from './tag-and-crest.js';
import { mayIn, requireRight, stillMay } from './guild-rights.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { language, numberText } from './i18n.js';

const DAY = 24 * 3600000;
const SIDES = /** @type {const} */ (['attack', 'defend']);
const rules = () => siegeRules(content());
const words = () => rules().texts;
const errors = () => words().errors;
// The errors of a character outside the Społeczność or a guild.
const memberErrors = () => content().guilds.seat.texts.errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const number = (value) => numberText(value);
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
const changed = () => new ApiError(409, 'changed', errors().changed);
const other = (side) => (side === 'attack' ? 'defend' : 'attack');
const minLevel = () => content().community.trade.minLevel;
const rivalText = (rival) => `${rival.name} [${rival.tag}]`;
const path = (id) => `$."${id}"`;
// A batch that failed on its assertion or on a row another run wrote
// meanwhile (the week drawn); any other error is one.
const lost = (error) => raced(error) || /UNIQUE constraint failed: guild_siege/i.test(String(error?.message ?? error));

// The sieges are there where GUILD_BOARD is on, till the Opiekun Grodu takes
// their place (siegesOn): those going on then are closed (closeSieges).
function requireBoard() {
  if (!siegesOn() || !rules()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// A fight's playback as kept: its JSON, gzipped, in base64 (as the guild
// wars' battles, guild-wars.js; the last fights of Najazdy, invasions.js).
export async function pack(value) {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'));
  return toBase64(new Uint8Array(await new Response(stream).arrayBuffer()));
}

export async function unpack(text) {
  const stream = new Blob([fromBase64(text)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

// The members of a guild as stored, in the order they joined, with their
// role in it.
async function membersOf(db, guildId) {
  const { results } = await db
    .prepare('SELECT c.*, m.role AS guild_role FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY m.joined_at, c.id')
    .bind(guildId)
    .all();
  return results;
}

// The fighters of characters (their rows), each as it is saved: its stats,
// skills, evolution and the items it wears (as the guild wars' fightersOf).
async function fightersOf(db, rows) {
  if (rows.length === 0) return new Map();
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

// A character as a turn's results keep it: who (with when it was made, as
// the database gives a removed one's id again), its name, class and level.
const personOf = (row) => ({ id: row.id, since: row.created_at, name: row.name, classId: row.class_id, level: row.level });

// --- The week's draw ---------------------------------------------------------

// The sieges of a week, drawn once, at its first run (or look): every guild
// with members then (siegePairs), each siege in its part of the week, its
// sections whole; a part whose first turn is over has none (the week the
// sieges come into the game, a part already under way, nearly over, would
// give its defenders its rings' Sława for nothing). The draw also takes the
// rows of the weeks before the one before. Two runs at once draw once: the
// week's row comes first in the batch.
async function drawSieges(db, now) {
  const game = content();
  const week = siegeWeek(now, game);
  if (await db.prepare('SELECT 1 FROM guild_siege_weeks WHERE week = ?').bind(week.key).first()) return;
  const { results } = await db.prepare('SELECT g.id, g.name, g.tag FROM guilds g WHERE EXISTS (SELECT 1 FROM guild_members m WHERE m.guild_id = g.id) ORDER BY g.id').all();
  const seed = newSeed();
  const byId = new Map(results.map((row) => [row.id, row]));
  const pairs = siegePairs(
    results.map((row) => row.id),
    seed,
    week.phases.length,
  ).filter((pair) => week.phases[pair.phase].startsAt + siegeTurnMs(game) > now);
  const sections = JSON.stringify(Object.fromEntries(rules().sections.map((section) => [section.id, 100])));
  const previous = siegeWeek(week.startsAt - 1, game).key;
  const old = 'SELECT id FROM guild_sieges WHERE week < ?';
  try {
    await db.batch([
      db
        .prepare('INSERT INTO guild_siege_weeks (week, seed, guilds, drawn_at) VALUES (?, ?, ?, ?)')
        .bind(week.key, seed, JSON.stringify(results.map(({ id, name, tag }) => ({ id, name, tag }))), now),
      ...pairs.map((pair, index) => {
        const attacker = byId.get(pair.attacker);
        const defender = byId.get(pair.defender);
        const phase = week.phases[pair.phase];
        return db
          .prepare(
            `INSERT INTO guild_sieges (week, phase, attacker_id, attacker_name, attacker_tag, defender_id, defender_name, defender_tag, seed, starts_at, turns, sections, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(week.key, pair.phase, attacker.id, attacker.name, attacker.tag, defender.id, defender.name, defender.tag, `${seed}:${index}`, phase.startsAt, phase.turns, sections, now);
      }),
      ...['guild_siege_orders', 'guild_siege_repeats', 'guild_siege_machines', 'guild_siege_champions', 'guild_siege_turns', 'guild_siege_fights', 'guild_siege_chests'].map((table) =>
        db.prepare(`DELETE FROM ${table} WHERE siege_id IN (${old})`).bind(previous),
      ),
      db.prepare('DELETE FROM guild_siege_results WHERE week < ?').bind(previous),
      db.prepare('DELETE FROM guild_sieges WHERE week < ?').bind(previous),
      db.prepare('DELETE FROM guild_siege_weeks WHERE week < ?').bind(previous),
    ]);
  } catch (error) {
    if (!lost(error)) throw error;
  }
}

// --- A turn's end ------------------------------------------------------------

// The rows of a turn's fights, ROWS to a statement, for D1's limit of bound
// values in one (5 a row).
const ROWS = 18;
function fightRows(db, siegeId, turn, fights) {
  const statements = [];
  for (let start = 0; start < fights.length; start += ROWS) {
    const chunk = fights.slice(start, start + ROWS);
    statements.push(
      db
        .prepare(`INSERT INTO guild_siege_fights (siege_id, turn, number, log, log_en) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?)').join(', ')}`)
        .bind(...chunk.flatMap((fight) => [siegeId, turn, fight.number, fight.log, fight.logEn])),
    );
  }
  return statements;
}

// Turn `turn` of a siege resolved (the turns before it are): with the ring
// under attack one of orders, its clashes and what the orders did on each
// section (siegeTurn); at the Sala Narad the champions' duels (hallDuels),
// each guild's put up by its leader or a deputy, or drawn by the server in
// the places left (championLineup, from the guild's and the turn's seed).
// Only the orders of the members of the order's guild count, each of its
// character as it is now, with its side's machines built by the turn's
// end. A guild gone makes the siege void. The turn that takes the Sala
// Narad, or the last one, ends the siege with its rewards (endStatements).
// In one batch that holds only while the turn before is the last resolved
// and the orders and the champions are as read.
async function resolveTurn(db, siege, turn, now) {
  const polish = contentIn('pl');
  const english = englishOn() ? contentIn('en') : null;
  const game = siegeRules(polish);
  const head = [assertion(db, '(SELECT turn FROM guild_sieges WHERE id = ? AND ended_at IS NULL) = ?', [siege.id, turn - 1])];
  const guilds = { attack: siege.attacker_id, defend: siege.defender_id };
  const rows = { attack: await membersOf(db, siege.attacker_id), defend: await membersOf(db, siege.defender_id) };
  if (rows.attack.length === 0 || rows.defend.length === 0) {
    await db.batch([...head, db.prepare("UPDATE guild_sieges SET turn = ?, result = 'void', rings_taken = 0, ended_at = ? WHERE id = ?").bind(turn, now, siege.id)]).catch((error) => {
      if (!lost(error)) throw error;
    });
    return;
  }
  const members = { attack: new Map(rows.attack.map((row) => [row.id, row])), defend: new Map(rows.defend.map((row) => [row.id, row])) };
  const memberOf = (id) => members.attack.get(id) ?? members.defend.get(id);
  const { results: orderRows } = await db.prepare('SELECT * FROM guild_siege_orders WHERE siege_id = ? AND turn = ?').bind(siege.id, turn).all();
  head.push(
    assertion(db, "(SELECT COUNT(*) || ':' || COALESCE(SUM(at), 0) FROM guild_siege_orders WHERE siege_id = ? AND turn = ?) = ?", [
      siege.id,
      turn,
      `${orderRows.length}:${orderRows.reduce((sum, row) => sum + row.at, 0)}`,
    ]),
  );
  const orders = orderRows.filter((row) => guilds[row.side] === row.guild_id && members[row.side]?.has(row.character_id));
  const sections = JSON.parse(siege.sections);
  const seed = `${siege.seed}:${turn}`;
  const last = turn >= siege.turns;
  // Each fight of the turn: its number, its fighters and its playback.
  const fights = [];
  let results;
  let after = { sections, ring: siege.ring };
  let end = null;
  // The orders given again for the next turn (repeatedOrders).
  let repeated = [];
  if (siege.ring < hallRing(polish)) {
    const { results: built } = await db.prepare('SELECT machine FROM guild_siege_machines WHERE siege_id = ? AND ready_at IS NOT NULL AND ready_at <= ?').bind(siege.id, siegeTurnEnd({ startsAt: siege.starts_at }, turn, polish)).all();
    const ready = new Set(built.map((row) => row.machine));
    const turnOrders = orders.map((row) => ({
      key: row.character_id,
      side: row.side,
      section: row.section,
      way: row.way,
      strength: orderStrength(members[row.side].get(row.character_id).level, row.side, row.section, row.way, ready, polish),
    }));
    const fighters = await fightersOf(
      db,
      turnOrders.filter((order) => fightingWay(order.side, order.way, polish)).map((order) => memberOf(order.key)),
    );
    const garrison = rows.defend.reduce((sum, row) => sum + orderBase(row.level, polish), 0) / rows.defend.length;
    const outcome = siegeTurn({ ring: siege.ring, sections, orders: turnOrders, fighters, seed, garrison }, polish);
    const person = (key) => personOf(memberOf(key));
    results = {
      rows: outcome.rows,
      clashes: outcome.clashes.map((clash) => ({
        section: clash.section,
        pairs: clash.fights.map((fight) => {
          fights.push({ number: fights.length, attacker: fighters.get(fight.attack), defender: fighters.get(fight.defend), seed: fight.seed, fight: fight.fight });
          return { attack: person(fight.attack), defend: person(fight.defend), result: fight.result, fight: fights.length - 1 };
        }),
        alone: clash.alone.map((one) => ({ ...person(one.key), side: one.side })),
      })),
    };
    after = { sections: outcome.sections, ring: outcome.ring };
    if (last) end = { result: 'held', taken: outcome.ring - 1 };
    // „Powtarzaj mój rozkaz” (1491 B): the orders of those who want them
    // repeated, given again for the next turn, while its ring has orders.
    if (!end && after.ring < hallRing(polish)) {
      const { results: repeats } = await db.prepare('SELECT character_id, at FROM guild_siege_repeats WHERE siege_id = ?').bind(siege.id).all();
      head.push(
        assertion(db, "(SELECT COUNT(*) || ':' || COALESCE(SUM(at), 0) FROM guild_siege_repeats WHERE siege_id = ?) = ?", [
          siege.id,
          `${repeats.length}:${repeats.reduce((sum, row) => sum + row.at, 0)}`,
        ]),
      );
      repeated = repeatedOrders(orders, new Set(repeats.map((row) => row.character_id)), after, polish);
    }
  } else {
    const { results: saved } = await db.prepare('SELECT guild_id, champions, set_at FROM guild_siege_champions WHERE siege_id = ?').bind(siege.id).all();
    head.push(
      assertion(db, "(SELECT COUNT(*) || ':' || COALESCE(SUM(set_at), 0) FROM guild_siege_champions WHERE siege_id = ?) = ?", [
        siege.id,
        `${saved.length}:${saved.reduce((sum, row) => sum + row.set_at, 0)}`,
      ]),
    );
    const { results: ordered } = await db.prepare('SELECT DISTINCT guild_id, character_id FROM guild_siege_orders WHERE siege_id = ?').bind(siege.id).all();
    const lineups = Object.fromEntries(
      SIDES.map((side) => {
        const guildId = guilds[side];
        const row = saved.find((one) => one.guild_id === guildId);
        const lineup = championLineup(
          {
            saved: row ? JSON.parse(row.champions) : [],
            members: rows[side].map((one) => one.id),
            ordered: ordered.filter((one) => one.guild_id === guildId && members[side].has(one.character_id)).map((one) => one.character_id),
            seed: `siege-hall:${siege.id}:${guildId}:${turn}`,
          },
          polish,
        );
        return [side, lineup];
      }),
    );
    const fighters = await fightersOf(db, [...lineups.attack.ids, ...lineups.defend.ids].map(memberOf));
    const duels = hallDuels({ attack: lineups.attack.ids.map((id) => fighters.get(id)), defend: lineups.defend.ids.map((id) => fighters.get(id)), seed }, polish);
    results = {
      hall: {
        attack: lineups.attack.ids.map((id) => personOf(memberOf(id))),
        defend: lineups.defend.ids.map((id) => personOf(memberOf(id))),
        drawn: { attack: lineups.attack.drawn, defend: lineups.defend.drawn },
        duels: duels.duels.map((duel, index) => {
          const [attacker, defender] = [lineups.attack.ids[index], lineups.defend.ids[index]];
          fights.push({ number: index, attacker: fighters.get(attacker), defender: fighters.get(defender), seed: duel.seed, fight: duel.fight });
          return { attack: personOf(memberOf(attacker)), defend: personOf(memberOf(defender)), result: duel.result, fight: index };
        }),
        score: { attack: duels.attack, defend: duels.defend },
        taken: duels.taken,
      },
    };
    if (duels.taken) {
      after = { sections: { ...sections, [game.rings.at(-1).sections[0]]: 0 }, ring: siege.ring };
      end = { result: 'taken', taken: game.rings.length };
    } else if (last) end = { result: 'held', taken: game.rings.length - 1 };
  }
  const kept = [];
  for (const fight of fights) {
    kept.push({
      number: fight.number,
      log: await pack(fight.fight),
      logEn: english ? await pack(arenaDuel({ attacker: fight.attacker, defender: fight.defender, seed: fight.seed }, english).fight) : null,
    });
  }
  const statements = [
    ...head,
    db.prepare('INSERT INTO guild_siege_turns (siege_id, turn, ring, results, resolved_at) VALUES (?, ?, ?, ?, ?)').bind(siege.id, turn, siege.ring, JSON.stringify(results), now),
    ...fightRows(db, siege.id, turn, kept),
    db
      .prepare('UPDATE guild_sieges SET turn = ?, ring = ?, sections = ?, result = ?, rings_taken = ?, ended_at = ? WHERE id = ?')
      .bind(turn, after.ring, JSON.stringify(after.sections), end?.result ?? null, end?.taken ?? null, end ? now : null, siege.id),
    ...(end ? await endStatements(db, siege, end.taken, rows, results, now) : []),
    ...(end && !siegesOn() ? endLines(db, siege, end, now) : []),
    ...repeated.flatMap((order) => orderStatements(db, siege, turn + 1, order, now)),
  ];
  try {
    await db.batch(statements);
  } catch (error) {
    if (!lost(error)) throw error;
  }
}

// The orders of a turn given again for the next (1491 B, „Powtarzaj mój
// rozkaz”): those of the members in `who` whose section still stands in
// the ring under attack after the turn (`after`), each as given, a
// scouting seeing then the rival's orders given again with them.
function repeatedOrders(orders, who, after, polish) {
  const open = new Set(siegeRules(polish).rings[after.ring - 1]?.sections ?? []);
  const kept = orders.filter((row) => who.has(row.character_id) && open.has(row.section) && (after.sections[row.section] ?? 100) > 0);
  return kept.map((row) => ({
    characterId: row.character_id,
    guildId: row.guild_id,
    side: row.side,
    section: row.section,
    way: row.way,
    seen: row.way === SCOUT ? scoutCount(kept.filter((one) => one.side === other(row.side)), other(row.side), row.section, polish) : null,
  }));
}

// An order of a member for a turn, in place of one given before in it: the
// statements that save it, its first of the turn counted for the
// achievements (achievements.js, from 0.6.26), one changed later in it no
// more.
function orderStatements(db, siege, turn, order, now) {
  return [
    ...featGains(db, order.characterId, { siegeOrders: 1 }, { sql: 'NOT EXISTS (SELECT 1 FROM guild_siege_orders WHERE siege_id = ? AND turn = ? AND character_id = ?)', binds: [siege.id, turn, order.characterId] }),
    db
      .prepare(
        `INSERT INTO guild_siege_orders (siege_id, turn, character_id, guild_id, side, section, way, seen, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (siege_id, turn, character_id) DO UPDATE SET guild_id = excluded.guild_id, side = excluded.side, section = excluded.section, way = excluded.way, seen = excluded.seen, at = excluded.at`,
      )
      .bind(siege.id, turn, order.characterId, order.guildId, order.side, order.section, order.way, order.seen, now),
  ];
}

// What a siege's end brings (siegeRewards, 1381 A): for each guild a row
// of its side, its rings and their Sława (in its Sława of the week,
// guild-fame.js), and for each of its members now who gave an order in the
// siege or fought in a duel for the Sala Narad (this turn's too, `results`)
// a chest for each ring it won, their gold and Punkty Systemu given at once
// and written down.
async function endStatements(db, siege, taken, rows, results, now) {
  const polish = contentIn('pl');
  const rewards = siegeRewards(taken, polish);
  const guilds = { attack: siege.attacker_id, defend: siege.defender_id };
  const { results: ordered } = await db.prepare('SELECT DISTINCT guild_id, character_id FROM guild_siege_orders WHERE siege_id = ?').bind(siege.id).all();
  const { results: hallTurns } = await db.prepare('SELECT results FROM guild_siege_turns WHERE siege_id = ? AND ring = ?').bind(siege.id, hallRing(polish)).all();
  const duelled = { attack: new Set(), defend: new Set() };
  for (const hall of [...hallTurns.map((row) => JSON.parse(row.results).hall), results.hall].filter(Boolean)) {
    for (const side of SIDES) for (const one of hall[side]) duelled[side].add(one.id);
  }
  const statements = [];
  for (const side of SIDES) {
    const guildId = guilds[side];
    const { rings, fame, chests } = rewards[side];
    statements.push(db.prepare('INSERT INTO guild_siege_results (siege_id, guild_id, week, side, rings, fame) VALUES (?, ?, ?, ?, ?, ?)').bind(siege.id, guildId, siege.week, side, rings, fame));
    if (chests === 0) continue;
    const fought = new Set([...ordered.filter((one) => one.guild_id === guildId).map((one) => one.character_id), ...duelled[side]]);
    for (const row of rows[side]) {
      if (!fought.has(row.id)) continue;
      const chest = siegeChest(row.level, chests, polish);
      statements.push(
        db.prepare('UPDATE characters SET gold = gold + ?, system_points = system_points + ?, version = version + 1 WHERE id = ?').bind(chest.gold, chest.systemPoints, row.id),
        db
          .prepare('INSERT INTO guild_siege_chests (siege_id, character_id, guild_id, chests, gold, system_points) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(siege.id, row.id, guildId, chests, chest.gold, chest.systemPoints),
      );
    }
  }
  return statements;
}

// Once the sieges have no page any more, each guild reads in its Kronika how the one that
// was closed (closeSieges) ended.
function endLines(db, siege, { result, taken }, now) {
  const rewards = siegeRewards(taken, contentIn('pl'));
  const rivals = { attack: { name: siege.defender_name, tag: siege.defender_tag }, defend: { name: siege.attacker_name, tag: siege.attacker_tag } };
  const guilds = { attack: siege.attacker_id, defend: siege.defender_id };
  return SIDES.map((side) =>
    chronicle(db, guilds[side], 'siegeClosed', { siege: { side, result, rival: rivalText(rivals[side]), rings: rewards[side].rings, fame: rewards[side].fame } }, now, { once: `siege:${siege.id}:${side}` }),
  );
}

// The Opiekun Grodu has taken the sieges' place (the author, 1.01.2027: „A można po prostu te
// trwające Oblężenia zamknąć jakoś tak bez strat?”): every siege still going on ends at once, the
// way every siege ends, with the Sława, the chests and the lines of the Kronika. Its turns that
// are over are resolved first; the one going on is its last, with the orders given by now. One that
// has not begun yet brings nobody anything. The cron does it, or sooner the first look at the guild
// (`characterId`: one of its members), and each siege once (resolveTurn).
export async function closeSieges(db, now, { characterId = null, until = Infinity } = {}) {
  if (!guildKeeperOn() || !rules()) return;
  const own = '(SELECT guild_id FROM guild_members WHERE character_id = ?)';
  const { results } = await db
    .prepare(`SELECT * FROM guild_sieges WHERE ended_at IS NULL${characterId === null ? '' : ` AND (attacker_id = ${own} OR defender_id = ${own})`} ORDER BY starts_at, id`)
    .bind(...(characterId === null ? [] : [characterId, characterId]))
    .all();
  let failure = null;
  for (const first of results) {
    let siege = first;
    while (siege && siege.ended_at === null && Date.now() <= until) {
      if (siege.starts_at > now) {
        await db.prepare("UPDATE guild_sieges SET result = 'void', rings_taken = 0, ended_at = ? WHERE id = ? AND ended_at IS NULL").bind(now, siege.id).run();
        break;
      }
      const turn = siege.turn + 1;
      const { due } = siegeClock({ startsAt: siege.starts_at, turns: siege.turns }, now, content());
      try {
        await resolveTurn(db, turn > due ? { ...siege, turns: turn } : siege, turn, now);
      } catch (error) {
        failure ??= error;
        break;
      }
      const next = await db.prepare('SELECT * FROM guild_sieges WHERE id = ?').bind(siege.id).first();
      if (!next || next.turn <= siege.turn) break;
      siege = next;
    }
  }
  if (failure) throw failure;
}

// What the sieges owe by `now`: this week's drawn (drawSieges), then every
// turn ended of every siege going on resolved, in order; with `guildId`,
// only that guild's (a look at its page). The cron runs it every minute
// (index.js), stopping at `until` (a moment of the server's clock) to leave
// the rest to the next minute. One siege's error leaves the others to be
// resolved; it is thrown after them.
export async function settleSieges(db, now, { guildId = null, until = Infinity } = {}) {
  if (!siegesOn() || !rules()) return;
  await drawSieges(db, now);
  const only = guildId === null ? '' : ' AND (attacker_id = ? OR defender_id = ?)';
  const { results } = await db
    .prepare(`SELECT * FROM guild_sieges WHERE ended_at IS NULL AND starts_at + (turn + 1) * ? <= ?${only} ORDER BY starts_at, id`)
    .bind(siegeTurnMs(content()), now, ...(guildId === null ? [] : [guildId, guildId]))
    .all();
  let failure = null;
  for (const first of results) {
    let siege = first;
    while (siege && siege.ended_at === null && siege.turn < siegeClock({ startsAt: siege.starts_at, turns: siege.turns }, now, content()).due) {
      if (Date.now() > until) break;
      try {
        await resolveTurn(db, siege, siege.turn + 1, now);
      } catch (error) {
        failure ??= error;
        break;
      }
      const next = await db.prepare('SELECT * FROM guild_sieges WHERE id = ?').bind(siege.id).first();
      // A turn another run resolved meanwhile is no step back.
      if (!next || next.turn <= siege.turn) break;
      siege = next;
    }
  }
  if (failure) throw failure;
}

// --- The page ------------------------------------------------------------------

// The guild's sieges of a week: the one it attacks in and the one it
// defends in, each null where it has none.
async function siegesOf(db, weekKey, guildId) {
  // With the crest of each guild now (guild-crest.js): its name and tag are
  // the siege's, written at its draw.
  const { results } = await db
    .prepare(
      `SELECT s.*, (SELECT crest FROM guilds WHERE id = s.attacker_id) AS attacker_crest, (SELECT crest FROM guilds WHERE id = s.defender_id) AS defender_crest
       FROM guild_sieges s WHERE s.week = ? AND (s.attacker_id = ? OR s.defender_id = ?)`,
    )
    .bind(weekKey, guildId, guildId)
    .all();
  return { attack: results.find((row) => row.attacker_id === guildId) ?? null, defend: results.find((row) => row.defender_id === guildId) ?? null };
}

// A character of a fight as the page shows it: its name, class and level,
// and whether it is the one who looks (its id and when it was made).
const shown = (one, viewer) => ({ name: one.name, classId: one.classId, level: one.level, ...(one.id === viewer.id && one.since === viewer.created_at && { own: true }) });
// A member as the champions' sheet lists it, with its id.
const memberView = (row, viewer) => ({ id: row.id, name: row.name, classId: row.class_id, level: row.level, ...(row.id === viewer.id && { own: true }) });
// A fight's address for its playback (getSiegeReplay).
const fightId = (siege, turn, number) => `${siege.id}:${turn}:${number}`;

// The clashes of the turn before (1388 A) from `side`'s view: each section
// where both guilds had fighting orders, with its pairs, the guild's member
// against the rival's, each won by the guild's member or not, or drawn,
// with its playback, and whoever had no pair; and the character's own
// clash: won, lost or drawn against whom, or without a pair when it gave a
// fighting order that had none; null without one.
function clashesView(siege, side, turn, results, ownOrder, viewer) {
  const rival = other(side);
  const sections = results.clashes.map((clash) => ({
    section: clash.section,
    pairs: clash.pairs.map((pair) => ({
      ours: shown(pair[side], viewer),
      theirs: shown(pair[rival], viewer),
      won: pair.result === side,
      ...(pair.result === 'draw' && { draw: true }),
      fight: fightId(siege, turn, pair.fight),
    })),
    alone: clash.alone.map((one) => ({ ...shown(one, viewer), ours: one.side === side })),
  }));
  const mine = sections.flatMap((one) => one.pairs).find((pair) => pair.ours.own);
  const fought = ownOrder && fightingWay(side, ownOrder.way, content());
  const own = mine ? { result: mine.draw ? 'draw' : mine.won ? 'won' : 'lost', rival: mine.theirs } : fought ? { result: 'alone' } : null;
  return { turn, sections, own };
}

// The Sala Narad's duel (1388 C) from `side`'s view: the guild's champions
// put up, in their order, of its members now; whether the character may
// put them up (its right "siege", guild-rights.js, while the siege goes on) and the
// members to choose from; and the duels of the last turn, if it had any:
// whether the server drew the guild's champions, each duel won by the
// guild's champion or not, or drawn, with its playback, the score and what
// they brought.
function hallView(siege, side, guild, members, viewer, saved, lastTurn, going, now) {
  const byId = new Map(members.map((row) => [row.id, row]));
  const champions = saved.filter((id) => byId.has(id)).map((id) => memberView(byId.get(id), viewer));
  const hall = lastTurn?.results.hall ?? null;
  const rival = other(side);
  const last = hall && {
    turn: lastTurn.turn,
    drawn: hall.drawn[side],
    ours: hall.score[side],
    theirs: hall.score[rival],
    duels: hall.duels.map((duel) => ({
      ours: shown(duel[side], viewer),
      theirs: shown(duel[rival], viewer),
      won: duel.result === side,
      ...(duel.result === 'draw' && { draw: true }),
      fight: fightId(siege, lastTurn.turn, duel.fight),
    })),
    // The attackers win the duels by taking the Sala Narad, the defenders
    // by holding it.
    result: (side === 'attack') === hall.taken ? 'won' : 'lost',
  };
  return { count: rules().champions, champions, canSet: going && mayIn(guild, 'siege', now), members: members.map((row) => memberView(row, viewer)), last };
}

// "3 skrzynie", "4 Punkty Systemu": a number with its noun.
const counted = (count, forms) => `${number(count)} ${countedForm(count, forms)}`;

// A siege's end from `side`'s view: its result in words and what it
// brought the guild and the character, and the banner taken.
async function endView(db, siege, side, guild, viewer) {
  const texts = words().end;
  const total = rules().rings.length;
  const rival = rivalText(side === 'attack' ? { name: siege.defender_name, tag: siege.defender_tag } : { name: siege.attacker_name, tag: siege.attacker_tag });
  if (siege.result === 'void') return { result: 'void', text: texts.void, lines: [] };
  const rings = side === 'attack' ? siege.rings_taken : total - siege.rings_taken;
  const taken = siege.result === 'taken';
  const text = filled(texts[side][taken ? 'taken' : 'held'], { rival, rings, total });
  const [fame, chest] = await db.batch([
    db.prepare('SELECT fame FROM guild_siege_results WHERE siege_id = ? AND guild_id = ?').bind(siege.id, guild.id),
    db.prepare('SELECT chests, gold, system_points FROM guild_siege_chests WHERE siege_id = ? AND character_id = ?').bind(siege.id, viewer.id),
  ]);
  const points = fame.results[0]?.fame ?? 0;
  const own = chest.results[0] ?? null;
  const lines = [];
  if (points === 0 && rings === 0) lines.push(texts.nothing);
  else {
    lines.push(filled(texts.fame, { fame: number(points) }));
    lines.push(
      own
        ? filled(texts.chests, { chests: number(own.chests), gold: number(own.gold), points: counted(own.system_points, words().pointForms) })
        : texts.noChests,
    );
  }
  if (taken && side === 'attack') lines.push(filled(texts.banner, { rival, days: rules().rewards.bannerDays }));
  return { result: siege.result, rings, total, text, lines };
}

// One side's siege for the page (the mock-ups' shape, 1387.3–1414): its
// state (waiting, going or ended), the rival, the turn and the time left,
// the ring under attack, each section's state and durability with the
// guild's orders there this turn, the character's strength and order, who
// of the guild gave an order and where, the results and the clashes of the
// last turn, the Sala Narad's duel once it is reached, this turn's
// scouting, the side's machines with what is collected for them, the
// rewards' line and, once it ended, what it brought. Null where the guild
// has no such siege this week.
async function sideView(db, siege, side, guild, members, viewer, now) {
  if (!siege) return null;
  const game = content();
  const rule = rules();
  const clock = siegeClock({ startsAt: siege.starts_at, turns: siege.turns }, now, game);
  const ended = siege.ended_at !== null;
  // A siege whose last turn has ended waits for the cron to resolve it.
  const state = ended ? 'ended' : clock.number === 0 ? 'waiting' : clock.number > siege.turns ? 'ended' : 'going';
  const current = state === 'going' ? clock.number : null;
  const durability = JSON.parse(siege.sections);
  const [orders, lastOrders, turnRow, machineRows, championRow, repeatRow] = await db.batch([
    db.prepare('SELECT * FROM guild_siege_orders WHERE siege_id = ? AND turn = ? AND guild_id = ?').bind(siege.id, current ?? -1, guild.id),
    db.prepare('SELECT * FROM guild_siege_orders WHERE siege_id = ? AND turn = ? AND character_id = ?').bind(siege.id, siege.turn, viewer.id),
    db.prepare('SELECT turn, ring, results FROM guild_siege_turns WHERE siege_id = ? AND turn = ?').bind(siege.id, siege.turn),
    db.prepare('SELECT machine, collected, ready_at FROM guild_siege_machines WHERE siege_id = ? AND guild_id = ?').bind(siege.id, guild.id),
    db.prepare('SELECT champions FROM guild_siege_champions WHERE siege_id = ? AND guild_id = ?').bind(siege.id, guild.id),
    db.prepare('SELECT 1 AS one FROM guild_siege_repeats WHERE siege_id = ? AND character_id = ?').bind(siege.id, viewer.id),
  ]);
  const byCharacter = new Map(orders.results.map((row) => [row.character_id, row]));
  const tally = {};
  for (const row of orders.results) {
    if (!members.some((member) => member.id === row.character_id)) continue;
    const ways = (tally[row.section] ??= {});
    ways[row.way] = (ways[row.way] ?? 0) + 1;
  }
  const lastTurn = turnRow.results[0] ? { turn: turnRow.results[0].turn, ring: turnRow.results[0].ring, results: JSON.parse(turnRow.results[0].results) } : null;
  const own = byCharacter.get(viewer.id) ?? null;
  const hallReached = siege.ring >= hallRing(game);
  const atHall = hallReached && (state === 'going' || Boolean(lastTurn?.results.hall));
  const rival =
    side === 'attack'
      ? { name: siege.defender_name, tag: siege.defender_tag, ...crestOf({ crest: siege.defender_crest }) }
      : { name: siege.attacker_name, tag: siege.attacker_tag, ...crestOf({ crest: siege.attacker_crest }) };
  return {
    side,
    state,
    phase: siege.phase,
    rival,
    startsAt: siege.starts_at,
    endsAt: siege.starts_at + siege.turns * siegeTurnMs(game),
    turn: { number: state === 'ended' ? siege.turn : clock.number, of: siege.turns, endsAt: clock.endsAt },
    ring: siege.ring,
    sections: Object.fromEntries(
      rule.sections.map((section) => {
        const ways = tally[section.id] ?? {};
        const value = durability[section.id] ?? 100;
        return [section.id, { state: sectionState(value), durability: value, ours: Object.values(ways).reduce((sum, count) => sum + count, 0), ways }];
      }),
    ),
    strength: orderBase(viewer.level, game),
    order: own && !hallReached ? { section: own.section, way: own.way } : null,
    // „Powtarzaj mój rozkaz” (1491 B): whether the character's order comes
    // back by itself in each next turn.
    repeat: repeatRow.results.length > 0,
    orders: {
      given: members.filter((member) => byCharacter.has(member.id)).length,
      of: members.length,
      members: members.map((member) => {
        const given = byCharacter.get(member.id);
        return { name: member.name, classId: member.class_id, level: member.level, own: member.id === viewer.id, order: given ? { section: given.section, way: given.way } : null };
      }),
    },
    // At the Sala Narad the turns have only the champions' duels.
    results: lastTurn && !lastTurn.results.hall ? { turn: lastTurn.turn, rows: lastTurn.results.rows } : null,
    clashes: lastTurn && !lastTurn.results.hall && !atHall ? clashesView(siege, side, lastTurn.turn, lastTurn.results, lastOrders.results[0] ?? null, viewer) : null,
    hall: atHall ? hallView(siege, side, guild, members, viewer, championRow.results[0] ? JSON.parse(championRow.results[0].champions) : [], lastTurn?.results.hall ? lastTurn : null, state === 'going', now) : null,
    scouting: orders.results
      .filter((row) => row.way === SCOUT)
      .map((row) => ({ section: row.section, count: row.seen ?? 0, by: members.find((member) => member.id === row.character_id)?.name ?? '', at: row.at }))
      .sort((a, b) => b.at - a.at),
    machines: rule.machines[side].map((machine) => {
      const row = machineRows.results.find((one) => one.machine === machine.id);
      const collected = JSON.parse(row?.collected ?? '{}');
      return {
        id: machine.id,
        ready: Boolean(row?.ready_at),
        progress: Object.fromEntries(Object.entries(machine.cost).map(([resource, need]) => [resource, [Math.min(need, collected[resource] ?? 0), need]])),
      };
    }),
    rewards: words().rewards[side],
    end: state === 'ended' && ended ? await endView(db, siege, side, guild, viewer) : null,
  };
}

// The siege's rules and words for the page: rings, sections, ways and
// machines with their words, the resources' names, and the rules' numbers
// in "Jak to działa?".
function siegeTexts() {
  const rule = rules();
  const { texts } = rule;
  const fame = rule.rings.map((ring, index) => `${ring.name}: ${number(rule.rewards.fame[index] ?? 0)}`).join(', ');
  const vars = { hours: rule.turnHours, level: minLevel(), fame, points: counted(rule.rewards.chest.systemPoints, texts.pointForms), days: rule.rewards.bannerDays };
  const { errors: _, ...rest } = texts;
  return { ...rest, how: texts.how.map((line) => filled(line, vars)) };
}

// The siege's tutorial with its clips (DECISIONS.md, "Nowa Gildia: plac
// grodu i Oblężenia Grodów", point 14), where SIEGE_TUTORIAL is on: its
// steps, each with its clip's name, title and tip, and its words; null
// where it is off (src/client/siege-tutorial.js).
function siegeTutorialView() {
  const tutorial = siegeTutorialOn() ? rules().tutorial : null;
  if (!tutorial) return null;
  return { steps: tutorial.steps.map(({ id, clip, title, text }) => ({ id, clip, title, text })), texts: tutorial.texts };
}

function siegeRulesView() {
  const { rings, sections, ways, machines } = rules();
  const resources = Object.fromEntries(content().resources.map((resource) => [resource.id, { name: resource.name, genitive: resource.genitive }]));
  return { rings, sections, ways, machines, resources, texts: siegeTexts(), tutorial: siegeTutorialView() };
}

// The side to show first: the one going on (the attack where both are),
// else the one to start first, else the one that ended last.
function firstSide(sides) {
  const of = (state) => SIDES.filter((side) => sides[side]?.state === state);
  const going = of('going');
  if (going.length > 0) return going[0];
  const waiting = of('waiting').sort((a, b) => sides[a].startsAt - sides[b].startsAt);
  if (waiting.length > 0) return waiting[0];
  const ended = of('ended').sort((a, b) => sides[b].endsAt - sides[a].endsAt);
  return ended[0] ?? 'attack';
}

// The guild's sieges for the page (`viewer`: the character's row): both
// sides of this week (sideView), the side to show first, why the guild has
// none (the guild alone, or made after the draw), the week's line, the
// banners taken lately and what the character may donate to the machines,
// with the rules and the words.
async function siegeAnswer(db, guild, viewer, now) {
  const game = content();
  const week = siegeWeek(now, game);
  // What waits for nothing else, asked at once; `banners`: the enemies' the
  // guild took, while they hang (bannerDays).
  const [all, sieges, drawn, { results: banners }] = await Promise.all([
    membersOf(db, guild.id),
    siegesOf(db, week.key, guild.id),
    db.prepare('SELECT guilds FROM guild_siege_weeks WHERE week = ?').bind(week.key).first(),
    db
      .prepare(
        `SELECT s.defender_name, s.defender_tag, (SELECT crest FROM guilds WHERE id = s.defender_id) AS crest, s.ended_at
         FROM guild_sieges s WHERE s.attacker_id = ? AND s.result = 'taken' AND s.ended_at > ? ORDER BY s.ended_at DESC`,
      )
      .bind(guild.id, now - rules().rewards.bannerDays * DAY)
      .all(),
  ]);
  // The character first, then as they joined.
  const members = [...all.filter((row) => row.id === viewer.id), ...all.filter((row) => row.id !== viewer.id)];
  const [attack, defend] = await Promise.all(SIDES.map((side) => sideView(db, sieges[side], side, guild, members, viewer, now)));
  const sides = { attack, defend };
  const none = sides.attack || sides.defend ? null : drawn && JSON.parse(drawn.guilds).length < 2 ? 'alone' : 'late';
  const base = siegeRulesView();
  const { texts } = base;
  const week_ =
    sieges.attack && sieges.defend
      ? filled(texts.week, {
          attack: rivalText({ name: sieges.attack.defender_name, tag: sieges.attack.defender_tag }),
          attackDays: texts.phaseDays[sieges.attack.phase] ?? '',
          defend: rivalText({ name: sieges.defend.attacker_name, tag: sieges.defend.attacker_tag }),
          defendDays: texts.phaseDays[sieges.defend.phase] ?? '',
        })
      : none
        ? texts.none[none]
        : SIDES.filter((side) => !sieges[side])
            .map((side) => texts.noSide[side])
            .join(' ');
  const wallet = walletOf(viewer);
  return {
    guild: { name: guild.name, tag: guild.tag },
    side: firstSide(sides),
    sides,
    none,
    banners: banners.map((row) => ({ guild: rivalText({ name: row.defender_name, tag: row.defender_tag }), ...crestOf(row), until: row.ended_at + rules().rewards.bannerDays * DAY })),
    donation: {
      locked: viewer.level < minLevel(),
      level: minLevel(),
      have: Object.fromEntries(game.resources.map((resource) => [resource.id, wallet[resource.id] ?? 0])),
      quick: game.guilds.seat.quick.resource,
      list: game.guilds.members.list,
    },
    ...base,
    texts: { ...texts, week: week_ },
  };
}

// The guild's sieges owed resolved first (settleSieges), the page shown
// whatever came of it.
const settleFor = (db, guild, now) => settleSieges(db, now, { guildId: guild.id }).catch((error) => console.error(error));

// GET /api/guild/siege: this week's attack and defence of the character's
// guild; outside a guild, only the rules and the words.
export async function getGuildSiege(context) {
  requireBoard();
  const { player, guild, db } = await guildPlayer(context, memberErrors());
  if (!guild) return json({ guild: null, ...siegeRulesView() });
  await settleFor(db, guild, context.now);
  return json(await siegeAnswer(db, guild, player.row, context.now));
}

// The guild's siege of `side` this week, going on: refused while it waits
// for its start, after its end, or while a turn ended is not resolved yet
// (the batch's assertion: the turn going on follows the last resolved).
async function goingSiege(db, guild, side, now) {
  const siege = (await siegesOf(db, siegeWeek(now, content()).key, guild.id))[side];
  if (!siege) throw new ApiError(409, 'no_siege', errors().noSiege);
  const clock = siegeClock({ startsAt: siege.starts_at, turns: siege.turns }, now, content());
  if (siege.ended_at !== null || clock.number > siege.turns) throw new ApiError(409, 'ended', errors().ended);
  if (clock.number === 0) throw new ApiError(409, 'waiting', errors().waiting);
  return { siege, turn: clock.number };
}

// The assertion that a siege goes on in `turn`: not ended, the turns before
// it resolved.
const stillGoing = (db, siege, turn) => assertion(db, '(SELECT turn FROM guild_sieges WHERE id = ? AND ended_at IS NULL) = ?', [siege.id, turn - 1]);
const stillMember = (db, characterId, guildId) => assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)', [characterId, guildId]);

// POST /api/guild/siege/order { side, section, way }: the character's order
// for this turn (1377), in place of the one given before in it: a way of
// fighting of its side, or scouting or a ruse instead (1380 A), on a
// section of the ring under attack still standing; none at the Sala Narad,
// which the champions' duels decide (1388 C). Scouting sees then how many of
// the rival stand there to fight, and its ruses (scoutCount). Answered with
// the siege.
export async function giveSiegeOrder(context) {
  requireBoard();
  const { player, guild, db } = await requireMember(context, memberErrors());
  const body = await readJson(context.request);
  const rule = rules();
  const side = body.side === 'defend' ? 'defend' : 'attack';
  const way = [...rule.ways[side], ...rule.ways.both].find((one) => one.id === body.way);
  const section = rule.sections.find((one) => one.id === body.section);
  if (!way || !section) throw new ApiError(400, 'invalid_order', rule.texts.sheet.pick);
  const now = context.now;
  await settleFor(db, guild, now);
  const { siege, turn } = await goingSiege(db, guild, side, now);
  if (siege.ring >= hallRing(content())) throw new ApiError(409, 'hall', rule.texts.hall.lead);
  if (!rule.rings[siege.ring - 1].sections.includes(section.id)) throw new ApiError(409, 'closed', rule.texts.sheet.closed);
  if ((JSON.parse(siege.sections)[section.id] ?? 100) <= 0) throw new ApiError(409, 'broken', errors().broken);
  let seen = null;
  if (way.id === SCOUT) {
    const { results } = await db.prepare('SELECT section, way FROM guild_siege_orders WHERE siege_id = ? AND turn = ? AND side = ?').bind(siege.id, turn, other(side)).all();
    seen = scoutCount(results, other(side), section.id, content());
  }
  await atomically(
    db,
    [
      stillMember(db, player.row.id, guild.id),
      stillGoing(db, siege, turn),
      ...orderStatements(db, siege, turn, { characterId: player.row.id, guildId: guild.id, side, section: section.id, way: way.id, seen }, now),
    ],
    changed,
  );
  const answer = await siegeAnswer(db, guild, player.row, now);
  return json({ ...answer, side, text: filled(rule.texts.sheet.sent, { order: filled(rule.texts.order.given, { way: way.name, section: section.name }) }) });
}

// POST /api/guild/siege/repeat { side, repeat }: „Powtarzaj mój rozkaz”
// (1491 B, the author's choice, 5.12.2026) on or off for the character in
// its guild's siege of `side` going on. While on, its order of each turn is
// given again for the next at the turn's end (resolveTurn) where its section
// still stands in the ring under attack, until it is changed or the
// repeating turned off. Turned on in a turn without its order, its last
// order of the siege is given at once, where its section still stands.
// None at the Sala Narad, which takes no orders. Answered with the siege.
export async function setSiegeRepeat(context) {
  requireBoard();
  const { player, guild, db } = await requireMember(context, memberErrors());
  const body = await readJson(context.request);
  const rule = rules();
  const side = body.side === 'defend' ? 'defend' : 'attack';
  const repeat = body.repeat === true;
  const now = context.now;
  await settleFor(db, guild, now);
  const { siege, turn } = await goingSiege(db, guild, side, now);
  if (siege.ring >= hallRing(content())) throw new ApiError(409, 'hall', rule.texts.hall.lead);
  const words = rule.texts.order;
  const statements = [stillMember(db, player.row.id, guild.id), stillGoing(db, siege, turn)];
  let text = words.repeatOff;
  if (repeat) {
    text = words.repeatOn;
    statements.push(
      db
        .prepare('INSERT INTO guild_siege_repeats (siege_id, character_id, at) VALUES (?, ?, ?) ON CONFLICT (siege_id, character_id) DO UPDATE SET at = excluded.at')
        .bind(siege.id, player.row.id, now),
    );
    const [own, last] = await db.batch([
      db.prepare('SELECT 1 FROM guild_siege_orders WHERE siege_id = ? AND turn = ? AND character_id = ?').bind(siege.id, turn, player.row.id),
      db.prepare('SELECT * FROM guild_siege_orders WHERE siege_id = ? AND turn < ? AND character_id = ? AND side = ? ORDER BY turn DESC LIMIT 1').bind(siege.id, turn, player.row.id, side),
    ]);
    const before = last.results[0];
    const standing = before && rule.rings[siege.ring - 1].sections.includes(before.section) && (JSON.parse(siege.sections)[before.section] ?? 100) > 0;
    if (own.results.length === 0 && standing) {
      let seen = null;
      if (before.way === SCOUT) {
        const { results } = await db.prepare('SELECT section, way FROM guild_siege_orders WHERE siege_id = ? AND turn = ? AND side = ?').bind(siege.id, turn, other(side)).all();
        seen = scoutCount(results, other(side), before.section, content());
      }
      statements.push(
        // Still none of this turn: a tap in another tab gives no second.
        assertion(db, 'NOT EXISTS (SELECT 1 FROM guild_siege_orders WHERE siege_id = ? AND turn = ? AND character_id = ?)', [siege.id, turn, player.row.id]),
        ...orderStatements(db, siege, turn, { characterId: player.row.id, guildId: guild.id, side, section: before.section, way: before.way, seen }, now),
      );
      const way = [...rule.ways[side], ...rule.ways.both].find((one) => one.id === before.way);
      const section = rule.sections.find((one) => one.id === before.section);
      text = filled(words.repeatGiven, { order: filled(words.given, { way: way?.name ?? before.way, section: section?.name ?? before.section }) });
    }
  } else statements.push(db.prepare('DELETE FROM guild_siege_repeats WHERE siege_id = ? AND character_id = ?').bind(siege.id, player.row.id));
  await atomically(db, statements, changed);
  return json({ ...(await siegeAnswer(db, guild, player.row, now)), side, text });
}

// POST /api/guild/siege/champions { side, champions: [id, …] }: the guild's
// champions for the Sala Narad's duels, in their order (1388 C), put up by
// one who may while the duels decide it: siege.champions of the
// guild's members, each once, or all of them in a smaller guild. They
// fight at the end of each turn until put up anew. Answered with the siege.
export async function setSiegeChampions(context) {
  requireBoard();
  const { player, guild, db } = await requireMember(context, memberErrors());
  const rule = rules();
  requireRight(guild, 'siege', context.now, () => new ApiError(403, 'not_leader', rule.texts.hall.who));
  const body = await readJson(context.request);
  const side = body.side === 'defend' ? 'defend' : 'attack';
  const now = context.now;
  await settleFor(db, guild, now);
  const { siege, turn } = await goingSiege(db, guild, side, now);
  if (siege.ring < hallRing(content())) throw new ApiError(409, 'closed', rule.rings.at(-1).locked);
  const members = new Set((await membersOf(db, guild.id)).map((row) => row.id));
  const champions = Array.isArray(body.champions) ? body.champions : [];
  const needed = Math.min(rule.champions, members.size);
  if (champions.length !== needed || new Set(champions).size !== needed || !champions.every((id) => members.has(id))) {
    throw new ApiError(400, 'invalid_champions', rule.texts.hall.sheet.hint);
  }
  await atomically(
    db,
    [
      stillMay(db, 'siege', player.row.id, guild.id, now),
      stillGoing(db, siege, turn),
      db
        .prepare(
          `INSERT INTO guild_siege_champions (siege_id, guild_id, champions, set_by, set_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (siege_id, guild_id) DO UPDATE SET champions = excluded.champions, set_by = excluded.set_by, set_at = excluded.set_at`,
        )
        .bind(siege.id, guild.id, JSON.stringify(champions), player.row.id, now),
    ],
    changed,
  );
  return json({ ...(await siegeAnswer(db, guild, player.row, now)), side, text: rule.texts.hall.sheet.saved });
}

// "300 drewna i 120 rudy żelaza": the amounts above nothing, in words.
function amountsText(amounts) {
  const { resourceAmount } = content().guilds.seat.texts;
  const parts = Object.entries(amounts)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => filled(resourceAmount, { count: number(count), genitive: content().resourcesById[id].genitive }));
  const { comma, and } = content().guilds.members.list;
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(comma)}${and}${parts.at(-1)}`;
}

// An amount of a donation from a request: a whole number from 0 up; none
// given is 0.
function amountOf(value) {
  if (value === undefined || value === null) return 0;
  if (!Number.isInteger(value) || value < 0) throw new ApiError(400, 'invalid_amount', errors().invalidAmount);
  return value;
}

// POST /api/guild/siege/donate { side, machine, resources: { id: count } }:
// a member from the players' Wymiana's level on (as the Siedziba's donors,
// 835 A) gives its own resources to one of its guild's machines of this
// week's siege of `side` (1379 A), any of the machine's resources it still
// lacks, before the siege ends: no more than the character holds and the
// machine still lacks; at least one piece. The machine built with it is
// ready from the turn that ends after. In one batch that holds only while
// the character holds them, is in the guild, the siege goes on and the
// machine still lacks them. Answered with the siege, the words and the
// character.
export async function donateToSiege(context) {
  requireBoard();
  const { session, player, guild, db } = await requireMember(context, memberErrors());
  const rule = rules();
  if (player.row.level < minLevel()) throw new ApiError(403, 'siege_level', filled(rule.texts.machines.sheet.level, { level: minLevel() }));
  const body = await readJson(context.request);
  const side = body.side === 'defend' ? 'defend' : 'attack';
  const machine = rule.machines[side].find((one) => one.id === body.machine);
  if (!machine) throw new ApiError(400, 'no_machine', errors().noMachine);
  const given = body.resources && typeof body.resources === 'object' ? body.resources : {};
  const amounts = Object.fromEntries(Object.keys(machine.cost).map((id) => [id, amountOf(given[id])]));
  if (Object.values(amounts).every((count) => count === 0)) throw new ApiError(400, 'nothing', errors().nothing);
  const now = context.now;
  await settleFor(db, guild, now);
  const siege = (await siegesOf(db, siegeWeek(now, content()).key, guild.id))[side];
  if (!siege) throw new ApiError(409, 'no_siege', errors().noSiege);
  if (siege.ended_at !== null || siegeClock({ startsAt: siege.starts_at, turns: siege.turns }, now, content()).number > siege.turns) throw new ApiError(409, 'ended', errors().ended);
  const row = await db.prepare('SELECT collected, ready_at FROM guild_siege_machines WHERE siege_id = ? AND machine = ?').bind(siege.id, machine.id).first();
  if (row?.ready_at) throw new ApiError(409, 'built', errors().built);
  const collected = JSON.parse(row?.collected ?? '{}');
  const wallet = walletOf(player.row);
  for (const [id, count] of Object.entries(amounts)) {
    const { genitive } = content().resourcesById[id];
    const have = wallet[id] ?? 0;
    if (count > have) throw new ApiError(409, 'not_enough', filled(errors().notEnough, { have: filled(content().guilds.seat.texts.resourceAmount, { count: number(have), genitive }) }));
    const room = machine.cost[id] - (collected[id] ?? 0);
    if (count > room) {
      throw new ApiError(
        409,
        'too_much',
        room > 0 ? filled(errors().tooMuch, { room: amountsText({ [id]: room }) }) : filled(rule.texts.machines.sheet.enough, { what: genitive.charAt(0).toUpperCase() + genitive.slice(1) }),
      );
    }
  }
  const ids = Object.keys(amounts).filter((id) => amounts[id] > 0);
  const onMachine = 'COALESCE((SELECT json_extract(collected, ?) FROM guild_siege_machines WHERE siege_id = ? AND machine = ?), 0)';
  const built = Object.keys(machine.cost)
    .map(() => 'COALESCE(json_extract(collected, ?), 0) >= ?')
    .join(' AND ');
  await atomically(
    db,
    [
      assertion(
        db,
        [
          ...ids.map(() => 'COALESCE((SELECT json_extract(resources, ?) FROM characters WHERE id = ?), 0) >= ?'),
          ...ids.map(() => `${onMachine} + ? <= ?`),
          'NOT EXISTS (SELECT 1 FROM guild_siege_machines WHERE siege_id = ? AND machine = ? AND ready_at IS NOT NULL)',
          '(SELECT ended_at FROM guild_sieges WHERE id = ?) IS NULL',
        ].join(' AND '),
        [
          ...ids.flatMap((id) => [path(id), player.row.id, amounts[id]]),
          ...ids.flatMap((id) => [path(id), siege.id, machine.id, amounts[id], machine.cost[id]]),
          siege.id,
          machine.id,
          siege.id,
        ],
      ),
      stillMember(db, player.row.id, guild.id),
      db
        .prepare(`UPDATE characters SET resources = ${ids.reduce((sql) => `json_set(${sql}, ?, COALESCE(json_extract(resources, ?), 0) - ?)`, 'resources')}, version = version + 1 WHERE id = ?`)
        .bind(...ids.flatMap((id) => [path(id), path(id), amounts[id]]), player.row.id),
      db
        .prepare(
          `INSERT INTO guild_siege_machines (siege_id, machine, guild_id, collected) VALUES (?, ?, ?, json_object(${ids.map(() => '?, ?').join(', ')}))
           ON CONFLICT (siege_id, machine) DO UPDATE SET collected = ${ids.reduce((sql) => `json_set(${sql}, ?, COALESCE(json_extract(collected, ?), 0) + ?)`, 'collected')}`,
        )
        .bind(siege.id, machine.id, guild.id, ...ids.flatMap((id) => [id, amounts[id]]), ...ids.flatMap((id) => [path(id), path(id), amounts[id]])),
      db
        .prepare(`UPDATE guild_siege_machines SET ready_at = ? WHERE siege_id = ? AND machine = ? AND ready_at IS NULL AND ${built}`)
        .bind(now, siege.id, machine.id, ...Object.entries(machine.cost).flatMap(([id, need]) => [path(id), need])),
    ],
    changed,
  );
  const after = await loadPlayer(db, session.userId);
  const answer = await siegeAnswer(db, guild, after.row, now);
  const ready = answer.sides[side]?.machines.find((one) => one.id === machine.id)?.ready;
  const text = [filled(rule.texts.machines.donated, { name: machine.accusative, amounts: amountsText(amounts) }), ready && filled(rule.texts.machines.built[side], { name: machine.name })].filter(Boolean).join(' ');
  return json({ ...answer, side, text, character: characterView(after, now) });
}

// GET /api/guild/siege/replay?fight=<siege>:<turn>:<number>: a clash's or a
// duel's playback (1388), of a siege of the character's guild, on the
// Arena's sand, in the page's language, from the guild's side: its member
// at the bottom.
export async function getSiegeReplay(context) {
  requireBoard();
  const { guild, db } = await requireMember(context, memberErrors());
  const asked = /^(\d+):(\d+):(\d+)$/.exec(new URL(context.request.url).searchParams.get('fight') ?? '');
  const missing = () => new ApiError(404, 'no_fight', errors().noFight);
  if (!asked) throw missing();
  const [siegeId, turn, fight] = asked.slice(1).map(Number);
  const row = await db
    .prepare('SELECT f.log, f.log_en, s.attacker_id FROM guild_siege_fights f JOIN guild_sieges s ON s.id = f.siege_id WHERE f.siege_id = ? AND f.turn = ? AND f.number = ? AND (s.attacker_id = ? OR s.defender_id = ?)')
    .bind(siegeId, turn, fight, guild.id, guild.id)
    .first();
  if (!row) throw missing();
  const log = await unpack(language() === 'en' && row.log_en ? row.log_en : row.log);
  const board = content().settlement.places.find((place) => place.id === 'arena')?.fightBoard ?? content().guilds.war.fightBoard;
  return json({ fight: row.attacker_id === guild.id ? log : defenderFight(log), board });
}
