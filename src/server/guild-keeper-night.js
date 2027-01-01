// The Nocna straż of the Opiekunowie Grodu (data/keeper.json `night`; the rules in
// src/engine/keeper-night.js; DECISIONS.md, „Opiekun Grodu”, 17): every evening but
// Sunday's a guild's Opiekun drives the creatures of the forest back, wave after wave.
// The minute's work (settleKeeperNight) counts each guild's night once
// (guild_keeper_nights, 0369), with loot waiting for every member who helped in the
// hours before (guild_keeper_loot), and on Sunday evening the three best guilds of the
// week have their Sława (guild_keeper_places, counted in guild-fame.js).

import { countedForm, keeperAt, keeperNight, keeperPlay, materialsText, nightBeast, nightFit, nightLoot, nightPlaces, questPeriod, rewardGoodsText, zoneTime } from '../engine/index.js';
import { featGains } from './achievements.js';
import { PHONES } from './apns.js';
import { assertion, atomically } from './atomic.js';
import { content } from './content.js';
import { toHex } from './encoding.js';
import { chronicle } from './guild-chronicle.js';
import { calledOf, gearRanks, keeperEffects } from './guild-keeper-week.js';
import { ApiError } from './http.js';
import { accountLanguage, runInLanguage } from './i18n.js';
import { goodsWrite } from './reward-goods.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
// How many guilds' nights a minute's work counts: all of them in the first few minutes.
const A_MINUTE = 30;

const rules = () => content().keeper;
const words = () => rules().texts;
const errors = () => words().errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const kindOf = (id) => rules().kinds.find((kind) => kind.id === id);
const changed = () => new ApiError(409, 'changed', errors().changed);
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
const path = (id) => `$."${id}"`;

// „14 fal”.
export const wavesText = (count) => filled(countedForm(count, words().waves.split('|')), { count });

// The night of the day around `now`, by the Polish clock: its date, its week (Monday's
// date) and when it comes, or none on a day without one.
export function nightOf(now) {
  const day = questPeriod('daily', now, content());
  const week = questPeriod('weekly', now, content());
  const { days, hour } = rules().night;
  const weekday = Math.round((day.startsAt - week.startsAt) / DAY);
  return { key: day.key, week: week.key, at: days.includes(weekday) ? zoneTime(week.startsAt, content().quests.timeZone, weekday, hour) : null };
}

// Whether an Opiekun stands guard: nobody does in a rage or with only an egg, unless the
// old one (`old`) still guards the gród.
const guards = (keeper, old) => (Boolean(old) || keeper.stage !== 'egg') && !keeper.gone && keeper.rageAt === null;
const oldOf = (row) => (row.old ? JSON.parse(row.old) : null);

// --- The minute's work ------------------------------------------------------------

// The night of one guild (`row` of guild_keepers): what its Opiekun drove back, written
// down once, a new record told in the guild's Kronika and loot for those who helped.
async function stand(db, row, night, now) {
  const keeper = keeperAt(JSON.parse(row.state), night.at, content());
  const old = oldOf(row);
  const guard = old ?? { kind: keeper.kind, stage: keeper.stage, name: row.name };
  const name = calledOf(guard);
  const raised = JSON.parse(row.raised).map(({ kind, name: given = null }) => ({ kind, name: given }));
  const beast = guards(keeper, old) ? nightBeast({ ...keeper, name, gear: gearRanks(row) }, content(), old && { ...old, name, gear: gearRanks(row) }) : null;
  const fought = beast && keeperNight(beast, newSeed(), content(), raised.length);
  const waves = fought?.waves ?? 0;
  const result = fought && { kind: guard.kind, stage: guard.stage, name: guard.name ?? null, hp: beast.hp, record: waves > row.record, fights: fought.fights, ...(raised.length && { raised }) };
  await atomically(
    db,
    [
      assertion(db, 'NOT EXISTS (SELECT 1 FROM guild_keeper_nights WHERE guild_id = ? AND night = ?)', [row.guild_id, night.key]),
      db
        .prepare('INSERT INTO guild_keeper_nights (guild_id, night, week, at, waves, result) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.guild_id, night.key, night.week, night.at, waves, result && JSON.stringify(result)),
      ...(waves > 0
        ? [
            db
              .prepare(
                `INSERT OR IGNORE INTO guild_keeper_loot (character_id, night, guild_id, waves, at)
                 SELECT k.character_id, ?1, ?2, ?3, ?4 FROM guild_keeper_cares k JOIN guild_members m ON m.character_id = k.character_id AND m.guild_id = k.guild_id
                 WHERE k.guild_id = ?2 AND k.helped_at > ?5`,
              )
              // (Told a moment later than now, as the others of its notices: guild-keeper.js, settle.)
              .bind(night.key, row.guild_id, waves, now + 1, night.at - rules().helper.hours * HOUR),
          ]
        : []),
      ...(waves > row.record
        ? [
            db.prepare('UPDATE guild_keepers SET record = ? WHERE guild_id = ? AND record < ?').bind(waves, row.guild_id, waves),
            chronicle(db, row.guild_id, 'keeperNight', { beast: guard.kind, ...(guard.name && { name: guard.name }), waves }, now, { once: `keeper:night:${night.key}` }),
          ]
        : []),
    ],
    changed,
  );
}

// The guilds by their nights of a week (nightPlaces), the best first.
async function standings(db, week) {
  const { results } = await db.prepare('SELECT n.guild_id, n.waves, n.at, g.name, g.tag, g.crest FROM guild_keeper_nights n JOIN guilds g ON g.id = n.guild_id WHERE n.week = ? AND n.waves > 0 ORDER BY n.at, n.guild_id').bind(week).all();
  const guilds = new Map();
  for (const row of results) {
    const one = guilds.get(row.guild_id) ?? { guildId: row.guild_id, name: row.name, tag: row.tag, best: 0, sum: 0, at: 0 };
    one.sum += row.waves;
    if (row.waves > one.best) [one.best, one.at] = [row.waves, row.at];
    guilds.set(row.guild_id, one);
  }
  return nightPlaces([...guilds.values()]);
}

// The nights whose hour has struck, and at the end of the week (`week` of keeperWeek in
// guild-keeper-week.js) its best guilds. The rows of the weeks before the last go.
export async function settleKeeperNight(db, week, now) {
  const night = nightOf(now);
  if (night.at !== null && now >= night.at) {
    const { results } = await db
      .prepare('SELECT * FROM guild_keepers k WHERE NOT EXISTS (SELECT 1 FROM guild_keeper_nights n WHERE n.guild_id = k.guild_id AND n.night = ?) ORDER BY k.guild_id LIMIT ?')
      .bind(night.key, A_MINUTE)
      .all();
    for (const row of results) await stand(db, row, night, now).catch((error) => console.error(error));
  }
  if (now < week.endsAt || (await db.prepare('SELECT 1 FROM guild_keeper_places WHERE week = ? LIMIT 1').bind(week.key).first())) return;
  const { places } = rules().night;
  const best = (await standings(db, week.key)).slice(0, places.length);
  if (best.length === 0) return;
  const before = questPeriod('weekly', now - 7 * DAY, content()).key;
  await atomically(
    db,
    [
      assertion(db, 'NOT EXISTS (SELECT 1 FROM guild_keeper_places WHERE week = ?)', [week.key]),
      ...best.flatMap(({ guildId, place, best: waves }) => [
        db.prepare('INSERT INTO guild_keeper_places (week, guild_id, place, waves, fame) VALUES (?, ?, ?, ?, ?)').bind(week.key, guildId, place, waves, places[place - 1]),
        chronicle(db, guildId, 'keeperPlace', { position: place, waves, fame: places[place - 1] }, now, { once: `keeper:place:${week.key}` }),
      ]),
      db.prepare('DELETE FROM guild_keeper_nights WHERE week < ?').bind(before),
      db.prepare('DELETE FROM guild_keeper_loot WHERE at < ?').bind(now - 2 * rules().night.loot.keptDays * DAY),
    ],
    changed,
  );
}

// --- The page ----------------------------------------------------------------------

const waitingAsked = (db, characterId, now) =>
  db.prepare('SELECT night, waves FROM guild_keeper_loot WHERE character_id = ? AND taken_at IS NULL AND at > ? ORDER BY night').bind(characterId, now - rules().night.loot.keptDays * DAY);

// The night watch for the guild's page: tonight's hour and strength while it is to
// come, the last night, the record, the character's loot and the guilds of the week.
export async function keeperNightView(db, { row, keeper }, characterId, now) {
  const night = nightOf(now);
  const [last, { results: waiting }, places] = await Promise.all([
    db.prepare('SELECT night, at, waves, result FROM guild_keeper_nights WHERE guild_id = ? AND result IS NOT NULL ORDER BY night DESC LIMIT 1').bind(row.guild_id).first(),
    waitingAsked(db, characterId, now).all(),
    standings(db, night.week),
  ]);
  const { shown } = rules().night;
  const result = last && JSON.parse(last.result);
  const view = ({ guildId, name, tag, best, place }) => ({ place, name, tag, waves: best, own: guildId === row.guild_id });
  const own = places.find((one) => one.guildId === row.guild_id);
  const stands = guards(keeper, oldOf(row));
  return {
    at: night.at !== null && now < night.at ? night.at : null,
    sunday: night.at === null,
    guards: stands,
    strength: stands ? Math.round(nightFit(keeper, content()) * 100) : null,
    // (`recent`: of this very night or the one before, as „Ostatniej nocy” says.)
    last: last && { at: last.at, waves: last.waves, text: wavesText(last.waves), record: result.record, recent: last.night >= questPeriod('daily', now - DAY, content()).key },
    record: row.record > 0 ? { waves: row.record, text: wavesText(row.record) } : null,
    loot: waiting.length ? { nights: waiting.length, waves: waiting.reduce((sum, one) => sum + one.waves, 0) } : null,
    fame: rules().night.places,
    ranking: [...places.slice(0, shown), ...(own && own.place > shown ? [own] : [])].map(view).map((one) => ({ ...one, text: wavesText(one.waves) })),
  };
}

// Whether the character has loot of a night to take (keeperTodo).
export const keeperLootWaits = async (db, characterId, now) => Boolean(await waitingAsked(db, characterId, now).first());

// The guild's last night to watch, wave by wave, or null.
export async function lastKeeperNight(db, guildId) {
  const last = await db.prepare('SELECT waves, result FROM guild_keeper_nights WHERE guild_id = ? AND result IS NOT NULL ORDER BY night DESC LIMIT 1').bind(guildId).first();
  if (!last) return null;
  const { kind: id, stage, name: given, hp, record, fights, raised = [] } = JSON.parse(last.result);
  const name = calledOf({ kind: id, name: given });
  const { blow, move, sizes, ...kind } = kindOf(id);
  const { areasById, monstersById } = content();
  const told = ({ name: title, line }) => ({ title, text: filled(line, { name }) });
  return {
    waves: last.waves,
    text: wavesText(last.waves),
    record,
    guard: { name, hp, art: `${id}-${stage}`, size: sizes[stage], play: keeperPlay(kind, stage), move: { fx: move.fx, tones: move.tones }, words: { hit: told(blow), own: told(move) } },
    // Those who came back, each for a wave (`by`, its number here).
    raised: raised.map((one) => {
      const other = kindOf(one.kind);
      const last = rules().stages.at(-1).id;
      return { name: calledOf(one), art: `${one.kind}-${last}`, size: other.sizes[last], play: keeperPlay(other, last), move: { fx: other.move.fx, tones: other.move.tones }, title: other.move.name };
    }),
    fights: fights.map(({ area, foes, hp: whole, blows, by = null }) => ({
      by,
      area: areasById[area]?.name ?? '',
      foes: foes.filter((foe) => monstersById[foe]),
      hp: whole,
      blows: blows.map((one) => ({ ...one, effects: keeperEffects(one.act, one.amount) })),
    })),
  };
}

// --- The loot ------------------------------------------------------------------------

// All the loot waiting for the character, taken at once: what was in it, or null.
export async function takeKeeperLoot(db, row, now) {
  const { results: waiting } = await waitingAsked(db, row.id, now).all();
  if (waiting.length === 0) return null;
  const all = waiting.map(({ night, waves }) => nightLoot({ level: row.level, waves, seed: `${row.id}:${night}` }, content()));
  const sum = (lists) => {
    const total = {};
    for (const list of lists) for (const [key, count] of Object.entries(list ?? {})) total[key] = (total[key] ?? 0) + count;
    return total;
  };
  const materials = sum(all.map((one) => one.materials));
  const goods = goodsWrite({ herbs: sum(all.map((one) => one.goods.herbs)), pantry: sum(all.map((one) => one.goods.pantry)), potions: sum(all.map((one) => one.goods.potions)) });
  const [gold, timePoints] = ['gold', 'timePoints'].map((key) => all.reduce((total, one) => total + one[key], 0));
  const found = Object.entries(materials);
  const setMaterials = found.length > 0 ? `materials = json_set(materials, ${found.map(() => '?, COALESCE(json_extract(materials, ?), 0) + ?').join(', ')}), ` : '';
  await atomically(
    db,
    [
      assertion(db, '(SELECT COUNT(*) FROM guild_keeper_loot WHERE character_id = ? AND taken_at IS NULL AND night IN (SELECT value FROM json_each(?))) = ?', [
        row.id,
        JSON.stringify(waiting.map((one) => one.night)),
        waiting.length,
      ]),
      db.prepare('UPDATE guild_keeper_loot SET taken_at = ? WHERE character_id = ? AND taken_at IS NULL').bind(now, row.id),
      db
        .prepare(`UPDATE characters SET ${setMaterials}gold = gold + ?, time_points = time_points + ?${goods.sql}, version = version + 1 WHERE id = ?`)
        .bind(...found.flatMap(([key, count]) => [path(key), path(key), count]), gold, timePoints, ...goods.binds, row.id),
      ...featGains(db, row.id, { keeperNights: waiting.length }),
    ],
    changed,
  );
  return { gold, timePoints, materials: found.length > 0 ? materialsText(materials, content()) : null, goods: goods.kept && rewardGoodsText(goods.kept, content()) };
}

// The notices of the loot that came after `from`, up to `to`, for the phones of those
// it waits for (keeperNotices in guild-keeper.js): Map of user id → notice.
export async function keeperLootNotices(db, from, to) {
  const { results } = await db
    .prepare(
      `SELECT l.night, l.waves, l.at, json_extract(n.result, '$.kind') AS kind, json_extract(n.result, '$.name') AS name, c.user_id, (SELECT u.language FROM users u WHERE u.id = c.user_id) AS language
       FROM guild_keeper_loot l JOIN characters c ON c.id = l.character_id JOIN guild_keeper_nights n ON n.guild_id = l.guild_id AND n.night = l.night
       WHERE l.at > ? AND l.at <= ? AND l.taken_at IS NULL AND c.role = 'player' AND c.user_id IN (${PHONES})`,
    )
    .bind(from, to)
    .all();
  return new Map(
    results.map((row) => [
      row.user_id,
      runInLanguage(accountLanguage(row.language), () => {
        const { title, body } = rules().notices.night;
        const vars = { name: calledOf(row), waves: wavesText(row.waves) };
        return { tag: `keeper-night-${row.night}`, url: '#/gildia/keeper', at: row.at, title: filled(title, vars), body: filled(body, vars) };
      }),
    ]),
  );
}
