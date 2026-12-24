// The Brama Wypraw as a week of bosses (GUILD_GATE; the engine's
// guild-gate.js has the rules, data/guilds.json `gate` the numbers and the
// words; DECISIONS.md, "Brama Wypraw: tydzień bossów"; the author,
// 22.12.2026: „każdego dnia trzeba działać i jak uda się wszystkie bossy
// dzień po dniu w tygodniu pokonać to na końcu tygodnia jest jeden główny
// boss tygodnia”). It answers for the Wyprawa Gildii's tab and routes
// (guild-expedition.js) in a week that is one of bosses, and keeps its
// tables: the week as a route with `gate_at`, a boss as a guardian whose
// stage is GATE_STAGE and its place in the week (11 Monday's to 17, the
// boss of the week's), each attack as a hit, each chest opened as a chest.
//
// A boss comes with the first look at it on its day or later. Its bar takes
// the measure of the members then (gateMeasure): the server fights it once
// with each one whose character was in the game in the last activeDays
// days, and with the one who looks, as they are saved. That is up to
// size.max fights of a few milliseconds, once a boss and guild. Each
// attack is one fight at the character's own level, attacksPerDay a Polish
// day on all the bosses together, saved only while the character, its place
// in the guild and the boss are as read (atomic.js). Once a boss fell,
// every member who was in the guild then opens the same chest, and so does
// whoever attacked it and has left since (gateChests); a character opens
// one chest a week and stage, whatever its guild.

import {
  GATE_STAGE,
  countedForm,
  expeditionLevel,
  gateBosses,
  gateChestPlan,
  gateFight,
  gateMaxHp,
  gateMeasure,
  gateRarities,
  gateStates,
  gateStrength,
  gateWeekly,
  questPeriod,
  trialDay,
} from '../engine/index.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { cardGains, guildCard } from './cards.js';
import { engineCharacter, equippedItems, trophiesFor } from './characters.js';
import { fightersOf } from './conquest.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { sourceFamePoints } from './fame.js';
import { guildDenOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { boostsText, strikePlan } from './guild-strike.js';
import { ApiError } from './http.js';
import { numberText } from './i18n.js';

const rules = () => content().guilds.gate;
const words = () => rules().texts;
const errors = () => words().errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const DAY = 24 * 3600000;

const monsterName = (id) => content().monstersById[id]?.name ?? id;

// The day of the week (0 Monday) the bosses of `current` start on: Monday,
// but in the week they first came to the game, where it is the day of the
// first guild's look at them, the day of the release that turned them on
// (or of this look, when it is the first). No guild has a week of bosses
// before it then (the last week's rows are kept, clearedBefore), so no date
// is set anywhere, and a later release changes nothing.
async function startsOn(db, { current, previous }, now) {
  const row = await db
    .prepare('SELECT EXISTS (SELECT 1 FROM guild_expeditions WHERE week = ? AND gate_at IS NOT NULL) AS before, (SELECT MIN(gate_at) FROM guild_expeditions WHERE week = ? AND gate_at IS NOT NULL) AS first')
    .bind(previous.key, current.key)
    .first();
  return row.before ? 0 : trialDay(row.first ?? now, content());
}

// The guild's week of bosses, made by the first look at it: the bosses
// drawn for it (not last week's), and the members' average level, at which
// the bars are kept. A route of minutes the week already had (`found`) ends
// at once and becomes it: its guardians that fell stay beside the bosses,
// with their chests and their Sława, the one standing and its minutes go.
// `old` clears the rows of the weeks before the last one
// (guild-expedition.js).
export async function makeGateWeek(db, guildId, weeks, now, { found, old }) {
  const { current, previous } = weeks;
  const [members, before] = await db.batch([
    db.prepare('SELECT c.level, COALESCE(c.seen_at, 0) >= ? AS active FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ?').bind(now - rules().activeDays * DAY, guildId),
    db.prepare('SELECT guardians FROM guild_expeditions WHERE guild_id = ? AND week = ?').bind(guildId, previous.key),
  ]);
  const starts = await startsOn(db, weeks, now);
  const active = members.results.filter((member) => member.active);
  const level = expeditionLevel((active.length > 0 ? active : members.results).map((member) => member.level));
  const avoid = before.results.flatMap((route) => JSON.parse(route.guardians).map((guardian) => guardian.monsterId));
  const bosses = gateBosses({ seed: `${guildId}:${current.key}`, avoid }, content());
  const land = content().areasById[bosses[0].areaId].regionId;
  await db.batch([
    ...old,
    found
      ? db
          .prepare('UPDATE guild_expeditions SET land_id = ?, level = ?, guardians = ?, active = ?, gate_at = ?, starts = ?, den_at = ? WHERE id = ? AND gate_at IS NULL')
          .bind(land, level, JSON.stringify(bosses), Math.max(1, active.length), now, starts, guildDenOn() ? now : null, found.id)
      : db
          .prepare('INSERT OR IGNORE INTO guild_expeditions (guild_id, week, land_id, level, guardians, active, counted, gate_at, starts, den_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(guildId, current.key, land, level, JSON.stringify(bosses), Math.max(1, active.length), '[]', now, starts, guildDenOn() ? now : null, now),
  ]);
}

// A boss that comes now: measured with the members in the game lately and
// the one who looks (`row`), each beside its last strengths of these two
// weeks (gateStrength), and written down once, however many look at once.
async function comeBoss(db, { guild, row, route, stage, now }) {
  const boss = JSON.parse(route.guardians)[stage - 1];
  const [members, past] = await db.batch([
    db
      .prepare('SELECT c.* FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? AND (c.seen_at >= ? OR c.id = ?) ORDER BY c.id')
      .bind(guild.id, now - rules().activeDays * DAY, row.id),
    db.prepare('SELECT g.strengths FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE e.guild_id = ? AND g.strengths IS NOT NULL ORDER BY g.id DESC LIMIT 3').bind(guild.id),
  ]);
  const before = new Map();
  for (const one of past.results) for (const [id, strength] of JSON.parse(one.strengths)) before.set(id, [...(before.get(id) ?? []), strength]);
  const fighters = await fightersOf(db, members.results);
  const strengths = members.results.map((member) => [member.id, Number(gateMeasure({ ...fighters.get(member.id), boss, seed: `${route.id}:${stage}:${member.id}` }, content()).toPrecision(4))]);
  const maxHp = gateMaxHp({ stage, level: route.level, strengths: strengths.map(([id, strength]) => gateStrength(strength, before.get(id) ?? [], content())) }, content());
  await db
    .prepare(
      `INSERT OR IGNORE INTO guild_expedition_guardians (expedition_id, stage, monster_id, area_id, level, members, need, max_hp, hp, strengths, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    )
    .bind(route.id, GATE_STAGE + stage, boss.monsterId, boss.areaId, route.level, strengths.length, maxHp, maxHp, JSON.stringify(strengths), now)
    .run();
}

// The bosses of a week that came, by their places in it (1 to 7).
const bossesOf = (db, routeId) =>
  db
    .prepare(
      `SELECT g.id, g.stage - ${GATE_STAGE} AS stage, g.monster_id, g.area_id, g.level, g.max_hp, g.hp, g.fallen_at, c.name AS fallen_name FROM guild_expedition_guardians g
       LEFT JOIN characters c ON c.id = g.fallen_by AND c.created_at <= g.fallen_at WHERE g.expedition_id = ? AND g.stage > ${GATE_STAGE} ORDER BY g.stage`,
    )
    .bind(routeId);

// SQL of a character's attacks on bosses on a day, in any guild (its id, the
// day and when it was made): not those of the same day on a route's
// guardian, before the bosses came.
const USED_SQL = `SELECT COUNT(*) FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id
  WHERE h.character_id = ? AND h.day = ? AND h.created_at >= ? AND g.stage > ${GATE_STAGE}`;

// Where the week (`route`) stands: its bosses' rows and states
// (gateStates), those standing before the Brama now, the one waiting the
// longest first, and the character's attacks today. A boss whose day has
// come comes now.
async function gateState(db, { guild, row, route, now }) {
  const day = trialDay(now, content());
  const today = questPeriod('daily', now, content());
  const read = async () => {
    const [bosses, used] = await db.batch([
      bossesOf(db, route.id),
      db.prepare(`SELECT (${USED_SQL}) AS count`).bind(row.id, today.key, row.created_at),
    ]);
    const states = gateStates({ day, starts: route.starts, fallen: bosses.results.filter((boss) => boss.hp <= 0).map((boss) => boss.stage) }, content());
    return { bosses: new Map(bosses.results.map((boss) => [boss.stage, boss])), used: used.results[0].count, states };
  };
  const open = (states) => states.flatMap((state, index) => (state === 'today' || state === 'late' ? [index + 1] : []));
  let found = await read();
  const missing = open(found.states).filter((stage) => !found.bosses.has(stage));
  for (const stage of missing) await comeBoss(db, { guild, row, route, stage, now });
  if (missing.length > 0) found = await read();
  const left = Math.max(0, rules().attacksPerDay - found.used);
  return { ...found, day, today, left, standing: open(found.states).filter((stage) => found.bosses.has(stage)) };
}

// The chests of bosses the character may open, this week's and the last
// one's: those it attacked, in whatever guild, and those that fell while it
// was in its guild. The first part starts from the character's own hits, the
// second from its guild's two weeks, so neither reads the other guilds' (it
// runs on every look at the guild's dots).
export const GATE_CHESTS_SQL = `SELECT g.id AS boss, g.stage, g.monster_id, g.area_id, e.week
  FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id JOIN guild_expeditions e ON e.id = g.expedition_id
  WHERE h.character_id = ?1 AND h.day >= ?2 AND h.created_at >= ?4 AND g.stage > ${GATE_STAGE} AND g.hp <= 0
  UNION
  SELECT g.id AS boss, g.stage, g.monster_id, g.area_id, e.week
  FROM guild_members m JOIN guild_expeditions e ON e.guild_id = m.guild_id AND e.week IN (?2, ?3) JOIN guild_expedition_guardians g ON g.expedition_id = e.id
  WHERE m.character_id = ?1 AND g.stage > ${GATE_STAGE} AND g.hp <= 0 AND m.joined_at <= g.fallen_at
  ORDER BY week, stage, boss`;

// The chests opened as a half before 0.8.64 (the author, 23.12.2026: „B:
// tak, każdy z nich dostanie brakującą połowę złota i materiałów”): those
// written down by the old code (`whole` 0, migration 0292) of a boss the
// character never attacked. The other half of each waits as a chest of its
// own, `half`, until the last day of the one it belongs to, whatever guild
// the character is in now. The bosses came on 22.12.2026, so all of them are
// of that week and open until the end of the next one: this query, `half`
// here, in guild-expedition.js and guild-gate.js of the page, gateOtherHalf,
// `chestHalf` and `chestHalfLine` can go from Monday 4 January 2027 on.
const GATE_HALVES_SQL = `SELECT g.id AS boss, g.stage, g.monster_id, g.area_id, x.week, 1 AS half
  FROM guild_expedition_chests x JOIN guild_expedition_guardians g ON g.id = x.guardian_id
  WHERE x.character_id = ?1 AND x.week IN (?2, ?3) AND x.stage > ${GATE_STAGE} AND x.whole = 0 AND x.claimed_at >= ?4
    AND NOT EXISTS (SELECT 1 FROM guild_expedition_hits h WHERE h.character_id = x.character_id AND h.guardian_id = x.guardian_id AND h.created_at >= ?4)`;

export async function gateChests(db, row, { current, previous, nextEndsAt }) {
  const [found, opened, halves] = await db.batch([
    db.prepare(GATE_CHESTS_SQL).bind(row.id, previous.key, current.key, row.created_at),
    db.prepare('SELECT week, stage FROM guild_expedition_chests WHERE character_id = ? AND claimed_at >= ?').bind(row.id, row.created_at),
    db.prepare(GATE_HALVES_SQL).bind(row.id, previous.key, current.key, row.created_at),
  ]);
  const seen = new Set(opened.results.map((one) => `${one.week}:${one.stage}`));
  return [...found.results, ...halves.results]
    .flatMap((one) => {
      const key = `${one.week}:${one.stage}`;
      if (!one.half && seen.has(key)) return [];
      seen.add(key);
      // The boss's place in its week; `stage` stays the one written down.
      const boss = one.stage - GATE_STAGE;
      const weekly = gateWeekly(boss, content());
      const named = { day: words().dayNames[boss - 1], name: monsterName(one.monster_id) };
      const title = one.half ? filled(words().chestHalf, weekly ? { ...named, day: words().nemesis } : named) : filled(weekly ? words().chestNemesis : words().chest, named);
      return [
        {
          id: one.boss,
          week: one.week,
          stage: one.stage,
          boss,
          guardian: { monsterId: one.monster_id, areaId: one.area_id },
          gate: true,
          weekly,
          item: false,
          half: one.half === 1,
          title: [title, one.week !== current.key && words().chestPast].filter(Boolean).join(', '),
          until: one.week === current.key ? nextEndsAt : current.endsAt,
        },
      ];
    })
    .sort((a, b) => a.week.localeCompare(b.week) || a.stage - b.stage);
}

// What the chest of a boss may hold for a character of `row`'s level,
// in one line ("1928 złota, 6 materiałów, przedmiot epicki–mityczny (15%
// szans)").
function prize(stage, row) {
  const plan = gateChestPlan({ stage, level: row.level, classLevel: row.class_level }, content());
  const texts = words();
  const { items } = rules();
  const drawn = Object.keys(gateRarities(gateWeekly(stage, content()) ? items.week : items.day, row.level)).map((id) => content().raritiesById[id].name.toLowerCase());
  const count = plan.fine || plan.pieces;
  const percent = (chance) => Math.round(chance * 100);
  return [
    filled(texts.winGold, { gold: numberText(plan.gold) }),
    count > 0 && filled(texts.winPieces, { count, materials: countedForm(count, plan.fine ? texts.fineForms : texts.pieceForms) }),
    plan.itemChance > 0 && filled(plan.itemChance < 1 ? texts.winItemChance : texts.winItem, { from: drawn[0], to: drawn.at(-1), percent: percent(plan.itemChance) }),
    plan.goodsChance > 0 && filled(texts.winGoods, { percent: percent(plan.goodsChance) }),
  ]
    .filter(Boolean)
    .join(', ');
}

// The Sława of a boss of the day and of the Nemezis, in the Leże
// (data/guilds.json, den.fame) and in the Brama (fame.expedition).
export function gateFame() {
  const { fame, den } = content().guilds;
  return guildDenOn() ? den.fame : { perBoss: fame.expedition.perGuardian, nemesis: fame.expedition.bossOfWeek };
}

// The tab's words with the rules' numbers in "Jak to działa?".
function gateTexts() {
  const { errors: _, how, howMissed, ...texts } = words();
  const { perBoss, nemesis } = gateFame();
  const { attacksPerDay, activeDays, missedWaits } = rules();
  const numbers = { attacks: `${attacksPerDay} ${countedForm(attacksPerDay, texts.attackForms)}`, days: activeDays, fame: perBoss, fameLast: nemesis };
  const lines = [how[0], howMissed[missedWaits ? 'waits' : 'closes'], ...how.slice(1), ...(guildDenOn() ? [content().guilds.den.texts.how] : [])];
  return { ...texts, how: lines.map((line) => filled(line, numbers)) };
}

// The week for the tab: every boss with its picture, day and state, its bar
// once it came, whether its chest waits, and until it falls what that may
// hold; the attacks left; and midnight. `chests` are all
// the character may open (guild-expedition.js, chestView). Outside a guild
// no bosses.
export async function gateView(db, { row, guild, route, chests, now }) {
  const texts = gateTexts();
  const perDay = rules().attacksPerDay;
  if (!guild) return { gate: { bosses: [] }, expedition: null, attacks: { left: 0, perDay }, chests, texts };
  const state = await gateState(db, { guild, row, route, now });
  const waiting = new Set(chests.filter((chest) => chest.gate && chest.week === route.week).map((chest) => chest.boss));
  const bosses = JSON.parse(route.guardians).map((boss, index) => {
    const stage = index + 1;
    const came = state.bosses.get(stage);
    const standing = state.standing.includes(stage);
    return {
      stage,
      weekly: gateWeekly(stage, content()),
      monsterId: boss.monsterId,
      name: monsterName(boss.monsterId),
      land: content().areasById[boss.areaId]?.regionId ?? null,
      state: state.states[index],
      standing,
      chest: waiting.has(stage),
      ...(came && { hp: came.hp, maxHp: came.max_hp, fallenAt: came.fallen_at, fallenBy: came.fallen_name ?? null }),
      ...(!(came && came.hp <= 0) && { prize: filled(texts.prizeLine, { prize: prize(stage, row) }) }),
    };
  });
  return {
    gate: { week: route.week, day: state.day, starts: route.starts, midnight: state.today.endsAt, bosses },
    expedition: null,
    attacks: { left: state.left, perDay },
    chests,
    texts,
  };
}

// Who attacked the guild's bosses of a week how many times, the damage they
// dealt (the author, 22.12.2026: „W Atakach nie pokazuje też ile kto zadał
// obrażeń a powinno”) and their part of all of it, each boss's in parts of
// its bar, the most first.
export async function gateContribution(db, { row, guild, week }) {
  const { results } = await db
    .prepare(
      `SELECT h.character_id, c.name, COUNT(*) AS attacks, SUM(h.damage) AS damage, SUM(CAST(h.damage AS REAL) / g.max_hp) AS part
       FROM guild_expeditions e JOIN guild_expedition_guardians g ON g.expedition_id = e.id JOIN guild_expedition_hits h ON h.guardian_id = g.id
       LEFT JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at
       WHERE e.guild_id = ? AND e.week = ? AND g.stage > ${GATE_STAGE} GROUP BY h.character_id ORDER BY part DESC, h.character_id`,
    )
    .bind(guild.id, week)
    .all();
  const total = results.reduce((sum, one) => sum + one.part, 0);
  return results
    .filter((one) => one.name)
    .map((one) => ({ name: one.name, attacks: `${one.attacks} ${countedForm(one.attacks, words().attackForms)}`, own: one.character_id === row.id, damage: one.damage, share: total > 0 ? one.part / total : 0 }));
}

// The ids of a guild's bosses standing in a week, for the podcięcia waiting
// on them (guild-expedition.js, gatePage).
export const gateTargets = (db, guildId, week) =>
  db.prepare(`SELECT g.id, g.stage - ${GATE_STAGE} AS stage FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE e.guild_id = ? AND e.week = ? AND g.hp > 0 AND g.stage > ${GATE_STAGE} ORDER BY g.stage`).bind(guildId, week);

// One attack on the boss of `stage` standing before the Brama (else the
// one waiting the longest): a fight at the character's own level, as hard
// as the class of the day, the rally and a waiting podcięcie make it
// (strikePlan). Saved only while the character is as read, still in the
// guild, with an attack left and the boss standing: the hit, never more
// than the bar had left, the bar, who felled it, the Kronika's line then
// and a card of Talia Systemu it may leave. Gives the attack for the answer
// and the card.
export async function attackGate(db, { player, guild, route, kind, stage: asked, now }) {
  const { row } = player;
  const state = await gateState(db, { guild, row, route, now });
  const stage = asked ?? state.standing[0];
  if (!state.standing.includes(stage)) throw new ApiError(409, 'no_boss', errors().noBoss);
  if (state.left <= 0) throw new ApiError(409, 'no_attacks', errors().noAttacks);
  const boss = state.bosses.get(stage);
  const plan = await strikePlan(db, { guild, row, target: `guardian:${boss.id}`, kind, now });
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const fight = gateFight(
    {
      character: engineCharacter(row),
      equipped: equippedItems(player),
      name: row.name,
      boss: { monsterId: boss.monster_id, areaId: boss.area_id, level: boss.level, hp: boss.hp, maxHp: boss.max_hp },
      seed,
      trophies: trophiesFor(player, now, [boss.monster_id]),
      power: plan.power,
    },
    content(),
  );
  const weekly = gateWeekly(stage, content());
  const card = await guildCard(db, row, seed);
  const [, , , , before, , , after] = await atomically(
    db,
    [
      sameVersion(db, row),
      assertion(db, `(${USED_SQL}) < ?`, [row.id, state.today.key, row.created_at, rules().attacksPerDay]),
      assertion(db, '(SELECT hp FROM guild_expedition_guardians WHERE id = ?) > 0', [boss.id]),
      assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)', [row.id, guild.id]),
      db.prepare('SELECT hp FROM guild_expedition_guardians WHERE id = ?').bind(boss.id),
      // The hit reads the bar before it goes down below.
      db
        .prepare('INSERT INTO guild_expedition_hits (guardian_id, character_id, day, damage, created_at) SELECT id, ?, ?, MIN(?, hp), ? FROM guild_expedition_guardians WHERE id = ?')
        .bind(row.id, state.today.key, fight.damage, now, boss.id),
      db
        .prepare(
          `UPDATE guild_expedition_guardians SET hp = MAX(0, hp - ?), fallen_at = CASE WHEN hp <= ? THEN ? ELSE fallen_at END, fallen_by = CASE WHEN hp <= ? THEN ? ELSE fallen_by END
           WHERE id = ? AND hp > 0`,
        )
        .bind(fight.damage, fight.damage, now, fight.damage, row.id, boss.id),
      db.prepare('SELECT hp FROM guild_expedition_guardians WHERE id = ?').bind(boss.id),
      ...plan.statements,
      // In the Leże an attack brings the character the Punkty Sławy the one
      // on the Bestia did (fame.js).
      ...(guildDenOn() ? sourceFamePoints(db, row.id, 'beast', 1, now) : []),
      chronicle(db, guild.id, weekly ? 'gateLast' : 'gateFell', { monster: boss.monster_id, name: row.name, stage }, now, {
        characterId: row.id,
        once: `guardian:${boss.id}`,
        when: {
          sql: '(SELECT hp FROM guild_expedition_guardians WHERE id = ?) <= 0 AND (SELECT fallen_by FROM guild_expedition_guardians WHERE id = ?) = ? AND (SELECT fallen_at FROM guild_expedition_guardians WHERE id = ?) = ?',
          binds: [boss.id, boss.id, row.id, boss.id, now],
        },
      }),
      ...(card ? cardGains(db, row, card.ids, now, card.packs) : []),
    ],
    () => new ApiError(409, 'raced', errors().raced),
  );
  const hpBefore = before.results[0].hp;
  const damage = Math.min(fight.damage, hpBefore);
  return {
    attack: {
      stage,
      name: monsterName(boss.monster_id),
      damage,
      part: damage / boss.max_hp,
      hp: after.results[0].hp,
      fell: damage >= hpBefore,
      last: damage >= hpBefore && weekly,
      won: fight.won,
      log: fight.log,
      fight: fight.replay,
      kind,
      boosts: plan.boosts,
      boostsText: boostsText(plan.boosts),
    },
    ...(card && { cards: card.cards }),
  };
}
