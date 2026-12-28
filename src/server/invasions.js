// Najazdy, the Walka's sixth square (the author, 22.12.2026: „ktoś komuś
// zaburza wyprawę i musi z nim stoczyć walkę, ale to daje super nagrody,
// jeśli się wygra z Najeźdźcą”; the rules in src/engine/invasions.js, the
// numbers and the words in data/invasions.json; DECISIONS.md, „Najazdy”), only
// where INVASIONS is on, from the Arena's level.
//
// A character chooses once, free, whether its Szczelina is open (`rifts`);
// changing that later costs Punkty Systemu. An exploration of an open one
// is written down as it sets out with the strength its side will have in the
// last fight (`rift_trips`), so the list of targets counts nobody's numbers.
// A Najeźdźca picks one of them (`invasions`) and is saved as it is then;
// the explorer's character is locked from its departure to its report, so
// neither can dress up after the attack. The fight is fought once the
// exploration has ended: by the minute's cron, or by whoever comes first,
// the explorer's report (hunts.js) or a look at the module. The cellar of the
// explorer's Chata (house.js) lowers what a lost defence costs: by its level
// as the Najeźdźca attacked, kept with the invasion (`cellar`). The explorer's
// part comes with its report, the Najeźdźca's waits here for „Odbierz”.

import { areaFor, classNameOf, companionFormId, defenderFight, gearKey, materialView, mountStage, questPeriod } from '../engine/index.js';
import {
  explorerPower,
  foreseenSide,
  honorRank,
  honorSteps,
  invaderPenalty,
  invasionBand,
  invasionChance,
  invasionChest,
  invasionFight,
  invasionHonor,
  invasionPower,
  invasionRatio,
  invasionReach,
  invasionRules,
  invasionSide,
  invasionSideWord,
  invasionsLeft,
  invasionThreat,
  invasionTime,
  invasionToll,
  invasionTrials,
  tollShare,
  withToll,
} from '../engine/invasions.js';
import { itemName, itemView } from '../engine/items.js';
import { decimalText } from '../engine/text.js';
import { PHONES } from './apns.js';
import { assertion, atomically, raced } from './atomic.js';
import { characterView, engineCharacter, equippedItems, loadCharacter, loadPlayer, lookOfRow, requirePlayer } from './characters.js';
import { content, contentIn } from './content.js';
import { invasionsOn } from './features.js';
import { cellarOf, houseSql } from './house.js';
import { pack, unpack } from './guild-siege.js';
import { ApiError, json, readJson } from './http.js';
import { accountLanguage } from './i18n.js';
import { rowUnlocked } from './kept.js';
import { addTo } from './professions.js';
import { OWN_CHARACTERS } from './roles.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const rules = () => invasionRules(content());
const texts = () => rules().texts;
const unlockLevel = () => content().unlocksById.arena.level;
const today = (now) => questPeriod('daily', now, content());
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const error = (status, code, vars = {}) => new ApiError(status, code, filled(texts()[code], vars));
const fighterOf = (player) => ({ character: engineCharacter(player.row), equipped: equippedItems(player), name: player.row.name });

export const invasionsHere = () => invasionsOn() && Boolean(rules());

function requireInvasions(row) {
  if (!invasionsHere()) throw new ApiError(404, 'not_found', 'Najazdów jeszcze nie ma.');
  if (!rowUnlocked('arena', row)) throw error(403, 'locked', { level: unlockLevel() });
}

// ---- An exploration that may be invaded ----

// How a character of a row looks, for its portrait, and its class's name.
const lookOf = (row) => {
  const { outfit = null, form = null } = row.cosmetics ? lookOfRow(row) : {};
  return { classId: row.class_id, appearance: row.appearance, skin: row.skin ?? content().defaultSkin, evolution: content().evolutionsById[row.evolution] ? row.evolution : null, outfit, form };
};
const className = (row) => classNameOf({ classId: row.class_id, evolution: row.evolution, appearance: row.appearance }, content());

// Who goes along on an exploration, from its options (hunts.js): the hired
// companions, or the echoes of the Przymierze (the trip's others), for the
// engine (`companions`, `echoes`, with the potions taken along) and for the
// list's faces (`party`).
function partyOf(options, level, classLevel) {
  const trip = options.party?.copies === true && options.party.roster?.length > 0 ? options.party : null;
  const echoes = trip ? trip.roster.slice(1) : [];
  const companions = trip ? [] : (options.companions ?? []);
  const potions = trip ? (trip.roster[0].potions ?? {}) : (options.potions ?? {});
  const looks = new Map((trip?.looks ?? []).map((look) => [look.id, look]));
  return {
    companions,
    echoes,
    potions,
    healBelow: trip ? trip.roster[0].healBelow : options.healBelow,
    party: [
      ...companions.map((one) => ({ kind: 'companion', name: one.name, classId: one.classId, appearance: one.appearance, form: companionFormId(one, { level, classLevel }, content()) })),
      ...echoes.map((one) => {
        const { classId, appearance, skin, evolution, outfit, form } = looks.get(one.id) ?? { ...one.character };
        return { kind: 'echo', name: one.name, classId, appearance, skin, evolution: evolution ?? null, outfit: outfit ?? null, form: form ?? null };
      }),
    ],
  };
}

// The statement that writes an exploration down for the list as it sets out
// (hunts.js: beginHunt, parties.js: setOut), for the start's own batch:
// `draft` its activity's row, `run` the exploration as it was simulated.
// None for one too short; nothing written for a character whose Szczelina
// is not open.
export function riftTrip(db, player, draft, run) {
  if (!invasionsHere() || !run || !rowUnlocked('arena', player.row) || draft.minutes < rules().target.minutes) return [];
  const options = JSON.parse(draft.options);
  if (options.quick || options.quarry) return [];
  const { level, classLevel } = options.levels ?? { level: player.row.level, classLevel: player.row.class_level };
  const side = partyOf(options, level, classLevel);
  const power = Math.round(explorerPower(run, { fighter: fighterOf(player), ...side }, content()));
  return [
    db
      .prepare('INSERT OR REPLACE INTO rift_trips (character_id, seed, level, power, party) SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM rifts WHERE character_id = ? AND open = 1)')
      .bind(player.row.id, draft.seed, level, power, JSON.stringify(side.party), player.row.id),
  ];
}

// Its row gone with the exploration, for the batch of its report or its
// call back.
export const riftTripGone = (db, characterId) => (invasionsHere() ? [db.prepare('DELETE FROM rift_trips WHERE character_id = ?').bind(characterId)] : []);

// SQL: whether a Najeźdźca waits at the end of the exploration of `character`
// with `seed` (columns or `?`).
export const invadedSql = (character, seed) => `EXISTS (SELECT 1 FROM invasions WHERE target_id = ${character} AND seed = ${seed} AND settled_at IS NULL)`;
export const breakRefused = () => error(409, 'breakError');

// ---- The last fight ----

// The invasion of an exploration as the database has it, or none.
export const invasionRead = (db, characterId, seed) => db.prepare('SELECT * FROM invasions WHERE target_id = ? AND seed = ?').bind(characterId, seed);

// Who set out on the exploration of `player` (the explorer: its row, gear and
// activity), for its last fight: the character at the levels it set out with
// and those who went along (partyOf).
function setOut(player) {
  const { row, activity } = player;
  const options = JSON.parse(activity.options ?? '{}');
  const { level, classLevel } = options.levels ?? { level: row.level, classLevel: row.class_level };
  const { companions, echoes, potions, healBelow } = partyOf(options, level, classLevel);
  const own = fighterOf(player);
  return { fighter: { ...own, character: { ...own.character, level, classLevel } }, companions, echoes, potions, healBelow };
}

// How many times stronger the character of `row` (`fighter`) is than the
// side of the exploration `trip` (tripsStatement), by trial fights of the two
// (invasionTrials): what the card of the target shows and what the attack
// goes by. The trials have the exploration's and the Najeźdźca's seed, so
// every look finds the same, as long as the Najeźdźca is as it was.
// null for an exploration that is over.
async function triedRatio(db, trip, row, fighter) {
  const reckoned = reckonedRatio(trip, row.level, invasionPower(fighter, content()));
  const [explorer, kept] = await Promise.all([loadCharacter(db, trip.id), db.prepare(HUNT_END).bind(trip.id, trip.seed).first('hunt')]);
  if (!explorer?.activity || explorer.activity.seed !== trip.seed || !kept) return null;
  const side = foreseenSide(JSON.parse(kept), setOut(explorer), content());
  return invasionTrials({ ...side, invader: fighter, reckoned, seed: `${trip.seed}:${row.id}` }, content());
}
// How an exploration ends for those who went (invasionSide), out of the whole
// of it as it was simulated.
const HUNT_END = `SELECT json_object(${['result', 'hpEnd', 'maxHp', 'manaEnd', 'companions', 'partners', 'potionsUsed'].map((key) => `'${key}', json_extract(hunt, '$.${key}')`).join(', ')}) AS hunt FROM hunt_runs WHERE character_id = ? AND seed = ?`;
// And by the strengths alone, as the list has it, for one of `power` at `level`.
const reckonedRatio = (trip, level, power) => invasionRatio({ power, level }, { power: trip.power, level: trip.trip_level }, content());

// What an invasion comes to: who won, the fight, what each side gets and
// what the lost defence costs. `player` is the explorer (its row, gear and
// activity) and `hunt` its exploration as it was simulated when it set out.
// 'none', with nothing for anyone, where it ended without a last fight.
function outcomeOf(invasion, player, hunt) {
  const { row, activity } = player;
  const none = { winner: 'none', fight: null, prize: null };
  if (!hunt || !activity || activity.seed !== invasion.seed) return none;
  const party = setOut(player);
  const { level, classLevel } = party.fighter.character;
  const side = invasionSide(hunt, party);
  if (!side) return none;
  const { fighter: invader } = JSON.parse(invasion.invader);
  const penalty = invaderPenalty(invasion.ratio, content());
  const fought = invasionFight({ ...side, invader, penalty, seed: `${invasion.seed}:${invasion.id}` }, content());
  const honor = invasionHonor(invasion.ratio, fought.winner, content());
  const lost = fought.winner === 'invader';
  const toll = lost ? { ...invasionToll(hunt, invasion.ratio, content(), invasion.cellar), percent: tollPercent(invasion.ratio, invasion.cellar) } : null;
  const chest = lost
    ? null
    : invasionChest(
        {
          ratio: invasion.ratio,
          level,
          classId: gearKey(row.class_id, row.evolution, content()),
          classLevel,
          wornSlots: party.fighter.equipped.map((item) => item.slot),
          areaId: hunt.areaId,
          seed: `${invasion.seed}:${invasion.id}`,
        },
        content(),
      );
  return {
    winner: fought.winner,
    fight: { ...fought.fight, hpBefore: fought.hpBefore, hpAfter: fought.hpAfter },
    prize: lost ? { ...honor, toll } : { ...honor, chest },
  };
}

// The statements that settle an invasion, once: the first holds only while
// nobody has settled it (a batch that loses the race fails whole). The fight
// is kept packed (guild-siege.js): some 26 KB as it is, 167 KB at most, and
// under 5 KB and 22 KB packed.
async function settleStatements(db, invasion, outcome, now) {
  const fight = outcome.fight ? await pack(outcome.fight) : null;
  return [
    assertion(db, '(SELECT settled_at FROM invasions WHERE id = ?) IS NULL', [invasion.id]),
    db
      .prepare('UPDATE invasions SET winner = ?, settled_at = ?, fight = ?, prize = ? WHERE id = ?')
      .bind(outcome.winner, now, fight, outcome.prize ? JSON.stringify(outcome.prize) : null, invasion.id),
  ];
}

// The invasions whose exploration has ended, fought and settled: of the
// invader or the explorer `of`, or everyone's (the cron), at most `most` in
// a run. One whose exploration is gone without a report ends without a
// fight.
async function settleEnded(db, now, { of = null, most = 20 } = {}) {
  const { results } = await db
    .prepare(
      `SELECT i.*, h.hunt FROM invasions i LEFT JOIN activities a ON a.character_id = i.target_id AND a.seed = i.seed
         LEFT JOIN hunt_runs h ON h.character_id = i.target_id AND h.seed = i.seed
       WHERE i.settled_at IS NULL AND (a.ends_at IS NULL OR a.ends_at <= ?)${of ? ' AND (i.invader_id = ? OR i.target_id = ?)' : ''} ORDER BY i.id LIMIT ?`,
    )
    .bind(now, ...(of ? [of, of] : []), most)
    .all();
  // Side by side: each asks for its own explorer and writes its own row.
  await Promise.all(
    results.map(async ({ hunt, ...invasion }) => {
      const player = await loadCharacter(db, invasion.target_id);
      if (!player) return;
      try {
        await db.batch(await settleStatements(db, invasion, outcomeOf(invasion, player, hunt && JSON.parse(hunt)), now));
      } catch (failure) {
        // Settled meanwhile by the report or a look.
        if (!raced(failure)) throw failure;
      }
    }),
  );
}

// The cron's part (index.js): the last fights due this minute, and at the
// top of the hour the old ones forgotten.
export async function settleInvasions(db, now) {
  if (!invasionsHere()) return;
  await settleEnded(db, now, { most: 25 });
  if (Math.floor(now / 60000) % 60 === 0) await db.prepare('DELETE FROM invasions WHERE settled_at < ?').bind(now - rules().limits.keepDays * DAY).run();
}

// ---- The explorer's report (hunts.js: huntClaim) ----

// An invaded exploration's last fight for its report: settled before, or
// now with the claim. `row` is the invasion as read (invasionRead), or null.
// Gives null for one without a last fight, else `apply(hunt)`: the
// exploration with the Skrzynia Szczeliny or less the toll, `show(report,
// hunt)`: the fight, its words and its spoils on the report, and
// `statements(now)`: those that settle it and give the Honor and the
// Odłamki, for the claim's batch.
export async function invasionClaim(db, row, player, hunt, now) {
  if (!row) return null;
  const open = row.settled_at === null;
  const outcome = open ? outcomeOf(row, player, hunt) : { winner: row.winner, fight: row.fight ? await unpack(row.fight) : null, prize: JSON.parse(row.prize ?? 'null') };
  const settle = open ? await settleStatements(db, row, outcome, now) : [];
  const done = db.prepare('UPDATE invasions SET target_done_at = ? WHERE id = ?').bind(now, row.id);
  if (outcome.winner === 'none') return { statements: () => [...settle, done], apply: (one) => one, show: () => {} };
  const { fight, prize } = outcome;
  const won = outcome.winner === 'target';
  const { look, level, fighter } = JSON.parse(row.invader);
  const { name } = fighter;
  return {
    apply(one) {
      if (!won) return withToll(one, prize.toll);
      const materials = { ...(one.materials ?? {}) };
      for (const [key, count] of Object.entries(prize.chest.materials)) materials[key] = (materials[key] ?? 0) + count;
      return { ...one, gold: one.gold + prize.chest.gold, materials, items: prize.chest.item ? [...one.items, prize.chest.item] : one.items };
    },
    show(report) {
      const at = report.minutes * 60000;
      report.summary.fights += 1;
      report.fights.push({ t: at, invasion: true, elite: false, champion: false, tough: false, won, hpBefore: fight.hpBefore, hpAfter: fight.hpAfter, xp: 0, gold: 0, materials: [], chests: 0, allies: fight.allies, enemies: fight.enemies, events: fight.events });
      report.keyFight = { index: report.fights.length - 1 };
      const words = texts();
      const entry = filled(words.entry, { name, className: classOf(look), level });
      report.entries.push({ t: at, type: 'fight', fight: report.fights.length - 1, text: `${entry} ${won ? words.entryWon : words.entryLost}` });
      // Its words come with it, as the report's other parts have theirs.
      const penalty = percent(invaderPenalty(row.ratio, content()));
      const handicap = penalty > 0 ? filled(words.withPenalty, { penalty }) : penalty < 0 ? filled(words.withBoost, { boost: -penalty }) : null;
      report.invasion = {
        won,
        fight: report.fights.length - 1,
        invader: { name, level, className: classOf(look), ...look },
        ...prizeView(prize, won),
        texts: {
          title: won ? words.wonDefence : words.lostDefence,
          text: filled(won ? words.wonDefenceText : words.lostDefenceText, { name, toll: decimalText(tollTaken(prize), content()) }),
          penalty: handicap,
          prize: won ? words.chest : words.taken,
          revenge: won || row.revenge ? null : filled(words.revengeReport, { hours: rules().limits.revengeHours }),
          shards: words.shards,
          honor: words.honor,
          watch: words.watch,
        },
      };
    },
    statements: () => [
      ...settle,
      done,
      ...(won
        ? [db.prepare('UPDATE rifts SET honor = honor + ?, shards = shards + ?, defended = defended + 1 WHERE character_id = ?').bind(prize.honor, prize.shards, player.row.id)]
        : []),
    ],
  };
}

// ---- What the page shows ----

const percent = (share) => Math.round(share * 100);
// The toll of an invasion in per cent, to a tenth: 10, 5.5, 1.6.
const tollPercent = (ratio, cellar) => Math.round(tollShare(ratio, content(), cellar) * 1000) / 10;
// And the one a settled invasion took, kept with it: the whole 10% before 0.8.76.
const tollTaken = (prize) => prize?.toll?.percent ?? percent(rules().toll);
// The class's name of one kept by its look, in the request's language.
const classOf = (look) => (look ? classNameOf(look, content()) : '');
const materialsOf = (materials) => Object.entries(materials ?? {}).map(([key, count]) => materialView(key, count, content()));

// What a won or lost last fight brought or cost, for one side.
function prizeView(prize, won) {
  const from = won ? (prize?.chest ?? prize?.toll) : prize?.toll;
  return {
    ...(won && { honor: prize.honor, shards: prize.shards }),
    gold: from?.gold ?? 0,
    materials: materialsOf(from?.materials),
    item: won && prize?.chest?.item ? { ...itemView(prize.chest.item, content()), name: itemName(prize.chest.item, content()) } : null,
  };
}

// The rows behind the page, in one batch: the character's Szczelina with the
// invasions of its day, the explorations it could invade, its own invasions
// under way and its last results.
async function read(db, row, now) {
  const { from, to } = invasionBand(row.level, content());
  const { limits } = rules();
  const day = today(now).key;
  const counted = (whose) => `(SELECT COUNT(*) FROM invasions d WHERE d.${whose} AND d.day = ? AND d.revenge = 0 AND COALESCE(d.winner, '') <> 'none')`;
  const [rift, trips, own] = await db.batch([
    db
      .prepare(
        `SELECT r.*, ${counted('invader_id = ?')} AS made, ${houseSql('me.id')} AS house FROM (SELECT ? AS id) me LEFT JOIN rifts r ON r.character_id = me.id`,
      )
      .bind(row.id, day, row.id),
    tripsStatement(db, row, now, { where: 't.level BETWEEN ? AND ?', binds: [from, to] }),
    db
      .prepare(
        `SELECT i.id, i.target_id, i.invader_id, i.created_at, i.revenge, i.ratio, i.cellar, i.winner, i.settled_at, i.prize, i.invader_done_at, i.fight IS NOT NULL AS replay,
           json_extract(i.invader, '$.level') AS invader_level, json_extract(i.invader, '$.look') AS invader_look, json_extract(i.invader, '$.fighter.name') AS invader_name,
           a.ends_at, o.name, o.level, o.class_id, o.appearance, o.skin, o.evolution, o.cosmetics
         FROM invasions i LEFT JOIN activities a ON a.character_id = i.target_id AND a.seed = i.seed
           LEFT JOIN characters o ON o.id = CASE WHEN i.invader_id = ? THEN i.target_id ELSE i.invader_id END
         WHERE i.invader_id = ? OR (i.target_id = ? AND i.target_done_at IS NOT NULL) ORDER BY i.id DESC LIMIT ?`,
      )
      .bind(row.id, row.id, row.id, HISTORY + limits.made * 2),
  ]);
  return { rift: rift.results[0], trips: trips.results, own: own.results };
}
// How many past fights the page keeps in view.
const HISTORY = 10;
// The most explorations of a band read for one look at the list.
const MOST_READ = 60;

// The explorations of others with an open Szczelina that the character of
// `row` may invade by the rules of the day: under way for a while yet, of
// another account, outside its guild, with nobody blocked between the two,
// not invaded yet, the explorer below its day's limit and the two not met
// today; or a rewanż's, outside the limits: one for a lost defence, and none
// for a lost rewanż, so two characters cannot trade wins without end. `where`
// picks among them.
function tripsStatement(db, row, now, { where, binds }) {
  const { target, limits } = rules();
  const day = today(now).key;
  const guilds = 'SELECT 1 FROM guild_members g JOIN guild_members m ON m.guild_id = g.guild_id WHERE g.character_id = ? AND m.character_id = t.character_id';
  const blocks = 'SELECT 1 FROM chat_blocks b WHERE (b.user_id = ? AND b.blocked_id = c.user_id) OR (b.user_id = c.user_id AND b.blocked_id = ?)';
  const revenge = `EXISTS (SELECT 1 FROM invasions l WHERE l.target_id = ? AND l.invader_id = t.character_id AND l.winner = 'invader' AND l.revenge = 0 AND l.settled_at >= ?
    AND NOT EXISTS (SELECT 1 FROM invasions w WHERE w.target_id = t.character_id AND w.invader_id = l.target_id AND w.revenge = 1 AND w.created_at > l.settled_at AND COALESCE(w.winner, '') <> 'none'))`;
  return db
    .prepare(
      `SELECT * FROM (
         SELECT t.character_id AS id, t.seed, t.level AS trip_level, t.power, t.party, a.region_id, a.minutes, a.ends_at,
           c.name, c.level, c.class_id, c.class_level, c.appearance, c.skin, c.evolution, c.cosmetics, ${houseSql('c.id')} AS house, ${revenge} AS revenge,
           (SELECT COUNT(*) FROM invasions d WHERE d.target_id = t.character_id AND d.day = ? AND d.revenge = 0 AND COALESCE(d.winner, '') <> 'none') AS received,
           EXISTS (SELECT 1 FROM invasions p WHERE p.day = ? AND ((p.target_id = t.character_id AND p.invader_id = ?) OR (p.target_id = ? AND p.invader_id = t.character_id)) AND COALESCE(p.winner, '') <> 'none') AS met
         FROM rift_trips t JOIN activities a ON a.character_id = t.character_id AND a.seed = t.seed AND a.kind = 'hunt'
           JOIN rifts r ON r.character_id = t.character_id AND r.open = 1 JOIN characters c ON c.id = t.character_id
         WHERE ${where} AND a.ends_at >= ? AND a.minutes >= ? AND c.${OWN_CHARACTERS} AND c.user_id <> ?
           AND NOT EXISTS (${guilds}) AND NOT EXISTS (${blocks}) AND NOT EXISTS (SELECT 1 FROM invasions x WHERE x.target_id = t.character_id AND x.seed = t.seed)
         ORDER BY ABS(t.level - ?), a.ends_at LIMIT ?)
       WHERE revenge = 1 OR (received < ? AND met = 0)`,
    )
    .bind(row.id, now - limits.revengeHours * HOUR, day, day, row.id, row.id, ...binds, now + target.secondsLeft * 1000, target.minutes, row.user_id, row.id, row.user_id, row.user_id, row.level, MOST_READ, limits.received);
}

// One of those explorations as the list shows it, by the strengths alone
// (reckonedRatio): how strong its side is (`side`) and why it cannot be
// invaded, if so (`reach`); and as its window does (getTarget), by the trial
// fights (triedRatio): the chance, the penalty or, below zero, the
// strengthening, and what a win brings.
function targetView(trip, ratio, now) {
  const chance = invasionChance(ratio, content());
  const area = areaFor(trip.region_id, trip.level, content());
  return {
    id: trip.id,
    name: trip.name,
    level: trip.level,
    className: className(trip),
    ...lookOf(trip),
    area: { id: area?.id ?? null, name: area?.name ?? '' },
    endsAt: trip.ends_at,
    party: JSON.parse(trip.party),
    ratio,
    reach: invasionReach(ratio, content()),
    side: invasionSideWord(ratio, content()),
    chance: percent(chance),
    threat: invasionThreat(chance, content()),
    penalty: percent(invaderPenalty(ratio, content())),
    ...invasionHonor(ratio, 'invader', content()),
    toll: tollPercent(ratio, cellarOf(trip.house, now)),
    revenge: Boolean(trip.revenge),
  };
}

// A past or coming fight of the character from its own side; `avenged`:
// whether it has already taken its rewanż for it.
function fightView(one, characterId, avenged) {
  const invading = one.invader_id === characterId;
  const won = one.winner === (invading ? 'invader' : 'target');
  const prize = JSON.parse(one.prize ?? 'null');
  const kept = invading ? null : JSON.parse(one.invader_look ?? 'null');
  // `card`: a character still in the game, whose card the page opens.
  const other = one.name ? { card: true, name: one.name, level: one.level, className: className(one), ...lookOf(one) } : { name: one.invader_name, level: one.invader_level, className: classOf(kept), ...kept };
  return {
    id: one.id,
    side: invading ? 'invader' : 'target',
    result: one.winner === null ? 'coming' : one.winner === 'none' ? 'none' : won ? 'won' : 'lost',
    other,
    at: one.settled_at ?? one.ends_at,
    revenge: Boolean(one.revenge),
    penalty: percent(invaderPenalty(one.ratio, content())),
    toll: prize?.toll ? tollTaken(prize) : tollPercent(one.ratio, one.cellar),
    replay: Boolean(one.replay),
    ...(prize && prizeView(prize, won)),
    // The Najeźdźca's spoils wait for „Odbierz”; whoever lost has seen it
    // once the page showed it.
    waiting: invading && one.settled_at !== null && one.invader_done_at === null,
    ...(!invading && one.winner === 'invader' && !one.revenge && !avenged && { revengeUntil: one.settled_at + rules().limits.revengeHours * HOUR }),
  };
}

function shopView(rift, row) {
  const owned = JSON.parse(rift?.goods ?? '[]');
  const worn = JSON.parse(row.cosmetics ?? '{}');
  return rules().shop.map((good) => ({
    id: good.id,
    kind: good.kind,
    name: named(good.name, row.appearance),
    description: good.description,
    shards: good.shards,
    honor: good.honor,
    owned: owned.includes(good.id),
    worn: good.kind === 'title' ? row.title === good.id : worn[good.kind] === good.id,
    // A mount's look dresses one from the Stajnia, as in the Sklep Systemu.
    ...(good.kind === 'mountSkin' && !hasMount(row) && { noMount: true }),
  }));
}
// A mount from the Stajnia, kept with the character's Osada.
const hasMount = (row) => mountStage(JSON.parse(row.settlement ?? '{}'), content()) > 0;
// A rank's or a title's name in the character's form.
const named = (name, appearance) => (Array.isArray(name) ? name[appearance === 'female' ? 1 : 0] : name);

// The Punkty Czasu for the Honor: what waits to be taken, and the places as the
// rewards show them (the last SHOWN_STEPS), each with the rank it brings, if any.
const SHOWN_STEPS = 12;
const honorDue = (rift) => honorSteps(rift.honor ?? 0, content()).filter((step) => step.honor <= (rift.honor ?? 0) && step.honor > (rift.honor_taken ?? 0));
const pointsOf = (steps) => steps.reduce((sum, step) => sum + step.timePoints, 0);
function honorGiftsView(rift, row) {
  const honor = rift.honor ?? 0;
  const steps = honorSteps(honor, content()).slice(-SHOWN_STEPS);
  return {
    waiting: pointsOf(honorDue(rift)),
    steps: steps.map((step) => {
      const rank = rules().ranks.find((one) => one.honor === step.honor);
      return { ...step, state: step.honor <= (rift.honor_taken ?? 0) ? 'taken' : step.honor <= honor ? 'waiting' : 'ahead', ...(rank && { rank: named(rank.name, row.appearance) }) };
    }),
  };
}

// GET /api/invasions' answer, from the module's rows and the character.
function view({ rift, trips, own }, player, now) {
  const { row } = player;
  const { target } = rules();
  const power = invasionPower(fighterOf(player), content());
  const targets = rift.open === 1 ? trips.map((trip) => targetView(trip, reckonedRatio(trip, row.level, power), now)) : [];
  // The nearest in strength first, so the strong leave the weak to those who
  // can reach no one else.
  const far = (one) => Math.abs(Math.log(one.ratio / rules().strength.even));
  const within = targets.filter((one) => !one.reach).sort((a, b) => Number(b.revenge) - Number(a.revenge) || far(a) - far(b) || a.endsAt - b.endsAt);
  const taken = own.filter((one) => one.invader_id === row.id && one.revenge && one.winner !== 'none');
  const fights = own.map((one) => fightView(one, row.id, taken.some((later) => later.target_id === one.invader_id && later.created_at > one.settled_at)));
  const honor = rift.honor ?? 0;
  const { rank, next, share } = honorRank(honor, content());
  const { limits, price, penalty } = rules();
  return {
    open: rift.open === null ? null : rift.open === 1,
    price,
    busy: player.activity?.kind === 'hunt' || fights.some((one) => one.result === 'coming'),
    left: invasionsLeft(rift.made ?? 0, content()),
    made: limits.made,
    honor,
    rank: { id: rank.id, name: named(rank.name, row.appearance) },
    next: next && { id: next.id, name: named(next.name, row.appearance), honor: next.honor },
    share,
    honorGifts: honorGiftsView(rift, row),
    shards: rift.shards ?? 0,
    targets: within.slice(0, target.shown).map(({ ratio: _, reach: __, ...one }) => one),
    beyond: targets.length - within.length,
    underway: fights.filter((one) => one.result === 'coming').sort((a, b) => a.at - b.at),
    history: fights.filter((one) => one.result !== 'coming').sort((a, b) => b.at - a.at).slice(0, HISTORY),
    shop: shopView(rift, row),
    // The toll at most of this explorer, whatever the Najeźdźca's Kara.
    numbers: { toll: tollPercent(penalty.edge, cellarOf(rift.house, now)), most: percent(penalty.most), boost: percent(penalty.boost), ...invasionBand(row.level, content()), made: limits.made, received: limits.received, hours: limits.revengeHours },
    texts: texts(),
  };
}

// What lights the module's dot on the Walka (GET /api/character): 'choice'
// until the character has chosen whether its Szczelina is open (one choice
// early in the game, the author), then how many of its invasions have an
// answer it has not seen or a reward it has not taken, with one more while
// Punkty Czasu for its Honor wait. The numbers behind it are read with the
// character, in the one question of every request (characters.js,
// playerStatements), only where the module is here.
export const invasionNewsSql = (id) =>
  invasionsHere()
    ? `, (SELECT honor FROM rifts WHERE character_id = ${id}) AS rift_honor, (SELECT honor_taken FROM rifts WHERE character_id = ${id}) AS rift_honor_taken,
       (SELECT COUNT(*) FROM invasions WHERE invader_id = ${id} AND settled_at IS NOT NULL AND invader_done_at IS NULL) AS invasions_waiting`
    : '';
export function invasionNews(row, read) {
  if (!invasionsHere() || !rowUnlocked('arena', row)) return 0;
  if (!read || read.rift_honor === null) return 'choice';
  return read.invasions_waiting + (honorDue({ honor: read.rift_honor, honor_taken: read.rift_honor_taken }).length > 0 ? 1 : 0);
}

// The page's answer for the character of `row`: `player`, it as it is, or a
// promise of it read again after an action, waited for beside the module's
// rows. The results that bring nothing to take are marked as seen, so their
// dot goes out. `extra(player)`: what else the answer has.
async function answer(db, row, player, now, extra = () => ({})) {
  let [rows, loaded] = await Promise.all([read(db, row, now), player]);
  // A last fight nobody has settled yet, before the cron comes.
  if (rows.own.some((one) => one.settled_at === null && (one.ends_at === null || one.ends_at <= now))) {
    await settleEnded(db, now, { of: row.id });
    rows = await read(db, row, now);
  }
  const invasions = view(rows, loaded, now);
  const seen = invasions.history.filter((one) => one.waiting && one.result !== 'won').map((one) => one.id);
  if (seen.length > 0) await db.prepare('UPDATE invasions SET invader_done_at = ? WHERE id IN (SELECT value FROM json_each(?))').bind(now, JSON.stringify(seen)).run();
  return json({ invasions, invasionNews: invasions.open === null ? 'choice' : invasions.history.filter((one) => one.waiting && one.result === 'won').length + (invasions.honorGifts.waiting > 0 ? 1 : 0), ...extra(loaded) });
}

// ---- The routes ----

// GET /api/invasions: the module.
export async function getInvasions(context) {
  const { player } = await requirePlayer(context);
  requireInvasions(player.row);
  return answer(context.env.DB, player.row, player, context.now);
}

// POST /api/invasions/gate { open }: the Szczelina opened or left shut. The
// first choice is free and may be made any time, and an exploration already
// under way comes onto the list with it (on the first evening more than a
// third had set out before their Szczelina opened); a change costs `price`
// Punkty Systemu and waits for the exploration's report and for the
// character's invasions under way.
export async function setRift(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireInvasions(row);
  const { open } = await readJson(context.request);
  if (typeof open !== 'boolean') throw new ApiError(400, 'invalid_choice', 'Wybierz, czy Szczelina ma być otwarta.');
  const db = context.env.DB;
  const now = context.now;
  const text = open ? texts().opened : texts().shut;
  const made = await db.prepare('INSERT INTO rifts (character_id, open, chosen_at) VALUES (?, ?, ?) ON CONFLICT (character_id) DO NOTHING').bind(row.id, open ? 1 : 0, now).run();
  if (made.meta.changes === 1) {
    const { activity } = player;
    if (open && activity?.kind === 'hunt') {
      const run = await db.prepare('SELECT hunt FROM hunt_runs WHERE character_id = ? AND seed = ?').bind(row.id, activity.seed).first('hunt');
      const listed = riftTrip(db, player, activity, run && JSON.parse(run));
      if (listed.length > 0) await db.batch(listed);
    }
    return answer(db, row, player, now, () => ({ text }));
  }
  const { price } = rules();
  if (player.activity?.kind === 'hunt') throw error(409, 'gateBusy');
  if (row.system_points < price) throw error(409, 'pointsError');
  await atomically(
    db,
    [
      assertion(
        db,
        `(SELECT open FROM rifts WHERE character_id = ?) <> ? AND (SELECT system_points FROM characters WHERE id = ?) >= ?
           AND NOT EXISTS (SELECT 1 FROM activities WHERE character_id = ? AND kind = 'hunt') AND NOT EXISTS (SELECT 1 FROM invasions WHERE settled_at IS NULL AND (invader_id = ? OR target_id = ?))`,
        [row.id, open ? 1 : 0, row.id, price, row.id, row.id, row.id],
      ),
      db.prepare('UPDATE rifts SET open = ?, changed_at = ? WHERE character_id = ?').bind(open ? 1 : 0, now, row.id),
      db
        .prepare('UPDATE characters SET system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?)), version = version + 1 WHERE id = ?')
        .bind(price, price, row.id),
      db.prepare('DELETE FROM rift_trips WHERE character_id = ?').bind(row.id),
    ],
    () => error(409, 'gateBusy'),
  );
  return answer(db, row, loadPlayer(db, session.userId), now, (after) => ({ text, character: characterView(after, now) }));
}

// The exploration of the character `id` as the character of `player` may
// invade it now, everything asked anew, as the list may be old (`trip`); the
// character as it would fight (`fighter`) and how many invasions it has made
// today (`made`).
async function targetNow(db, player, id, now) {
  const { row } = player;
  if (!Number.isSafeInteger(id)) throw error(409, 'goneError');
  const [rift, found] = await db.batch([
    db.prepare(`SELECT (SELECT open FROM rifts WHERE character_id = ?) AS open, (${MADE}) AS made`).bind(row.id, row.id, today(now).key),
    tripsStatement(db, row, now, { where: 't.character_id = ?', binds: [id] }),
  ]);
  if (rift.results[0].open !== 1) throw error(403, 'shutError');
  const trip = found.results[0];
  const { from, to } = invasionBand(row.level, content());
  if (!trip || trip.trip_level < from || trip.trip_level > to || !invasionTime({ minutes: trip.minutes, endsAt: trip.ends_at }, now, content())) throw error(409, 'goneError');
  const fighter = fighterOf(player);
  if (invasionReach(reckonedRatio(trip, row.level, invasionPower(fighter, content())), content())) throw error(409, 'goneError');
  return { trip, fighter, made: rift.results[0].made };
}
const MADE = `SELECT COUNT(*) FROM invasions WHERE invader_id = ? AND day = ? AND revenge = 0 AND COALESCE(winner, '') <> 'none'`;

// GET /api/invasions/targets/:id: one exploration within reach for its
// window, with the penalty or the strengthening its trial fights found and
// the chance that leaves: one in two but where the limits of those leave one
// side the stronger. Always told (the author, 28.12.2026).
export async function getTarget(context) {
  const { player } = await requirePlayer(context);
  requireInvasions(player.row);
  const db = context.env.DB;
  const { trip, fighter } = await targetNow(db, player, Number(context.params.id), context.now);
  const ratio = await triedRatio(db, trip, player.row, fighter);
  if (ratio === null) throw error(409, 'goneError');
  const { ratio: _, reach: __, side: ___, ...target } = targetView(trip, ratio, context.now);
  return json({ target });
}

// POST /api/invasions/attack { id, penalty }: the exploration under way of
// the character `id` invaded. The batch holds only while the exploration
// goes on, nobody has invaded it and the day's limits still allow it.
// `penalty`: the one its window showed, in percent; when the character has
// changed since and the trial fights find another, the attack waits for a
// new look at it.
export async function invade(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireInvasions(row);
  const body = await readJson(context.request);
  const id = Number(body.id);
  const db = context.env.DB;
  const now = context.now;
  const day = today(now).key;
  const { limits } = rules();
  const { trip, fighter, made } = await targetNow(db, player, id, now);
  const revenge = trip.revenge === 1;
  if (!revenge && invasionsLeft(made, content()) <= 0) throw error(409, 'noneLeft');
  const ratio = await triedRatio(db, trip, row, fighter);
  if (ratio === null) throw error(409, 'goneError');
  if (Number.isFinite(body.penalty) && body.penalty !== percent(invaderPenalty(ratio, content()))) throw error(409, 'changedError');
  try {
    await db.batch([
      assertion(
        db,
        `EXISTS (SELECT 1 FROM activities WHERE character_id = ? AND seed = ? AND ends_at >= ?) AND EXISTS (SELECT 1 FROM rifts WHERE character_id = ? AND open = 1)
           AND (? = 1 OR ((${MADE}) < ? AND (SELECT COUNT(*) FROM invasions WHERE target_id = ? AND day = ? AND revenge = 0 AND COALESCE(winner, '') <> 'none') < ?))`,
        [id, trip.seed, now, id, revenge ? 1 : 0, row.id, day, limits.made, id, day, limits.received],
      ),
      db
        .prepare('INSERT INTO invasions (target_id, seed, invader_id, day, created_at, revenge, ratio, cellar, invader) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, trip.seed, row.id, day, now, revenge ? 1 : 0, ratio, cellarOf(trip.house, now), JSON.stringify({ fighter, look: lookOf(row), level: row.level })),
    ]);
  } catch (failure) {
    if (raced(failure)) throw error(409, 'goneError');
    if (/UNIQUE/i.test(String(failure?.message))) throw error(409, 'takenError');
    throw failure;
  }
  return answer(db, row, player, now, () => ({ attacked: { id, endsAt: trip.ends_at } }));
}

// POST /api/invasions/claim { id }: the spoils of one of the character's won
// invasions, once: the toll's gold and materials, the Honor and the
// Odłamki Szczeliny.
export async function claimInvasion(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireInvasions(row);
  const { id } = await readJson(context.request);
  const db = context.env.DB;
  const now = context.now;
  const invasion = Number.isSafeInteger(id) ? await db.prepare("SELECT id, prize FROM invasions WHERE id = ? AND invader_id = ? AND winner = 'invader' AND invader_done_at IS NULL").bind(id, row.id).first() : null;
  if (!invasion) throw error(409, 'nothingError');
  const prize = JSON.parse(invasion.prize);
  const materials = addTo('materials', prize.toll.materials);
  await atomically(
    db,
    [
      assertion(db, '(SELECT invader_done_at FROM invasions WHERE id = ?) IS NULL', [id]),
      db.prepare('UPDATE invasions SET invader_done_at = ? WHERE id = ?').bind(now, id),
      db.prepare('UPDATE rifts SET honor = honor + ?, shards = shards + ?, won = won + 1 WHERE character_id = ?').bind(prize.honor, prize.shards, row.id),
      db.prepare(`UPDATE characters SET gold = gold + ?${materials.sql}, version = version + 1 WHERE id = ?`).bind(prize.toll.gold, ...materials.binds, row.id),
    ],
    () => error(409, 'nothingError'),
  );
  return answer(db, row, loadPlayer(db, session.userId), now, (after) => ({ claimed: { id, ...prizeView(prize, true) }, text: texts().claimed, character: characterView(after, now) }));
}

// POST /api/invasions/honor: the Punkty Czasu for the Honor, all that wait at
// once.
export async function claimHonor(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireInvasions(row);
  const db = context.env.DB;
  const now = context.now;
  const rift = await db.prepare('SELECT honor, honor_taken FROM rifts WHERE character_id = ?').bind(row.id).first();
  const due = rift ? honorDue(rift) : [];
  if (due.length === 0) throw error(409, 'nothingError');
  const points = pointsOf(due);
  await atomically(
    db,
    [
      assertion(db, '(SELECT honor_taken FROM rifts WHERE character_id = ?) = ?', [row.id, rift.honor_taken]),
      db.prepare('UPDATE rifts SET honor_taken = ? WHERE character_id = ?').bind(due.at(-1).honor, row.id),
      db.prepare('UPDATE characters SET time_points = time_points + ?, version = version + 1 WHERE id = ?').bind(points, row.id),
    ],
    () => error(409, 'nothingError'),
  );
  return answer(db, row, loadPlayer(db, session.userId), now, (after) => ({ points, character: characterView(after, now) }));
}

// GET /api/invasions/fights/:id: the last fight of one of the character's
// invasions or defences, for its playback, its own side at the bottom
// (defenderFight); of a defence once its report is claimed.
export async function getInvasionFight(context) {
  const { player } = await requirePlayer(context);
  requireInvasions(player.row);
  const id = Number(context.params.id);
  const { row } = player;
  const found = Number.isSafeInteger(id)
    ? await context.env.DB.prepare('SELECT invader_id, fight FROM invasions WHERE id = ? AND settled_at IS NOT NULL AND (invader_id = ? OR (target_id = ? AND target_done_at IS NOT NULL))').bind(id, row.id, row.id).first()
    : null;
  if (!found?.fight) throw new ApiError(404, 'no_replay', 'Tej walki nie ma już w zapisie.');
  const fight = await unpack(found.fight);
  return json({ fight: found.invader_id === row.id ? defenderFight(fight) : fight });
}

// POST /api/invasions/buy { id }: a reward for the Odłamki Szczeliny, once,
// from its Honor on. A title goes among the character's own, to be worn
// like those of the achievements (achievements.js); the frame, the aura and
// the steed among its cosmetics (data/cosmetics.json, `event`: "invasions"),
// worn as those of the Sklep Systemu.
export async function buyRiftGood(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireInvasions(row);
  const { id } = await readJson(context.request);
  const good = rules().shop.find((one) => one.id === id);
  if (!good || (good.kind === 'mountSkin' && !hasMount(row))) throw error(409, 'shopError');
  const db = context.env.DB;
  const now = context.now;
  await atomically(
    db,
    [
      assertion(db, '(SELECT shards >= ? AND honor >= ? AND NOT EXISTS (SELECT 1 FROM json_each(goods) WHERE value = ?) FROM rifts WHERE character_id = ?) = 1', [good.shards, good.honor, id, row.id]),
      db.prepare("UPDATE rifts SET shards = shards - ?, goods = json_insert(goods, '$[#]', ?) WHERE character_id = ?").bind(good.shards, id, row.id),
      good.kind === 'title'
        ? db.prepare('UPDATE characters SET achievements = json_set(COALESCE(achievements, ?), ?, ?), version = version + 1 WHERE id = ?').bind('{}', `$."${id}"`, now, row.id)
        : db
            .prepare(
              `UPDATE characters SET cosmetics = json_set(COALESCE(cosmetics, '{}'), '$.owned', json_insert(COALESCE(json_extract(cosmetics, '$.owned'), json_array()), '$[#]', ?)), version = version + 1 WHERE id = ?`,
            )
            .bind(id, row.id),
    ],
    () => error(409, 'shopError'),
  );
  return answer(db, row, loadPlayer(db, session.userId), now, (after) => ({ text: filled(texts().bought, { name: named(good.name, row.appearance) }), character: characterView(after, now) }));
}

// ---- On the phone ----

// Whether the phones stay quiet at `now`: from limits.quiet[0] to quiet[1],
// Polish time.
function quietNow(now) {
  const [from, to] = rules().limits.quiet;
  const hour = Math.floor((now - today(now).startsAt) / HOUR);
  return hour >= from || hour < to;
}

// The notices of the last fights settled from `from` up to `to` (push.js):
// to the Najeźdźca how it went, and to the explorer in place of the usual
// word that its exploration has ended (the same tag). None at night: the
// results wait in the game.
export async function invasionNotices(db, from, to) {
  if (!invasionsHere() || quietNow(to)) return new Map();
  const { results } = await db
    .prepare(
      `SELECT i.winner, i.settled_at, i.target_id, i.invader_id, c.id, c.user_id, t.name AS target_name, (SELECT u.language FROM users u WHERE u.id = c.user_id) AS language
       FROM invasions i JOIN characters c ON c.id IN (i.invader_id, i.target_id) JOIN characters t ON t.id = i.target_id
       WHERE i.settled_at > ? AND i.settled_at <= ? AND i.winner IN ('target', 'invader') AND c.role = 'player' AND c.user_id IN (${PHONES})
         AND (c.id = i.invader_id AND i.invader_done_at IS NULL OR c.id = i.target_id AND i.target_done_at IS NULL)
       ORDER BY i.id`,
    )
    .bind(from, to)
    .all();
  const due = new Map();
  for (const one of results) {
    const words = invasionRules(contentIn(accountLanguage(one.language))).texts;
    const invading = one.id === one.invader_id;
    const key = invading ? (one.winner === 'invader' ? 'pushWon' : 'pushLost') : one.winner === 'target' ? 'pushDefenceWon' : 'pushDefenceLost';
    const notice = {
      tag: invading ? 'invasion' : 'hunt',
      url: invading ? '#/najazdy' : '#/walka',
      at: one.settled_at,
      title: words[`${key}Title`],
      body: filled(words[`${key}Body`], { name: one.target_name }),
    };
    due.set(one.user_id, [...(due.get(one.user_id) ?? []), notice]);
  }
  return due;
}
