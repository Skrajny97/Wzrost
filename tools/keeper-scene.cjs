// A guild's Opiekun Grodu made in the local database of a dev server (npm run dev, with
// GUILD_KEEPER on), for tools/layout-check.cjs: the grown one of the longest name with
// everything on its page at once, whatever the day: hungry, an adventure waiting, three
// nights' loot to take, the last night to watch with two of the raised coming back, the
// Sunday's fight with Krucza Straż won and its chest, and the decision whether it stays.
// Its fight and its night are the engine's own. The rival guilds are those of
// tools/siege-scene.cjs (rivalsSql first).
//
//   keeperSql({ leader, helpers, now })   the rows, once a run (a promise)

const { weekKey } = require('./siege-scene.cjs');

const HOUR = 3600000;
const DAY = 24 * HOUR;
const NAME = 'Wielkomocny Grzmotek';
const RAISED = [
  { kind: 'falofoka', name: 'Plusk' },
  { kind: 'jantar', name: 'Nieposkromiony Żar' },
  { kind: 'zelazny-wilk', name: null },
];

const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;
const json = (value) => quote(JSON.stringify(value));
const characterId = (name) => `(SELECT id FROM characters WHERE name = ${quote(name)})`;
const guildOf = (name) => `(SELECT guild_id FROM guild_members WHERE character_id = ${characterId(name)})`;
const guildBy = (tag) => `(SELECT id FROM guilds WHERE tag = '${tag}')`;

async function keeperSql({ leader, helpers, now }) {
  const { content } = await import('../test/helpers/content.js');
  const { keeperBeast, keeperEvent, keeperFight, newKeeper } = await import('../src/engine/keeper.js');
  const { keeperNight, nightBeast } = await import('../src/engine/keeper-night.js');
  const { questPeriod } = await import('../src/engine/index.js');
  const week = weekKey(now);
  const midnight = questPeriod('daily', now, content).startsAt;
  const nightOf = (back) => questPeriod('daily', now - back * DAY, content).key;
  const kind = 'gwiazdozwierz';
  const named = (one) => one.name ?? content.keeper.kinds.find(({ id }) => id === one.kind).name;
  const grown = (seed) => ({ ...newKeeper(seed, now, content), kind, stage: 'elder', needs: { food: 34, play: 72, clean: 88, health: 100 }, growth: 12 * DAY, path: { strength: 5, stamina: 3, wisdom: 8 }, stageAt: now - 30 * DAY });
  // A seed with an adventure just now, and not one that takes it away from home.
  const keeper = Array.from({ length: 400 }, (_, turn) => grown(`layout${turn}`)).find((one) => !['runaway', undefined].includes(keeperEvent(one, now, midnight, content)?.id)) ?? grown('layout');
  const night = keeperNight(nightBeast({ ...keeper, name: NAME }, content), 'layout', content, RAISED.length);
  const watched = { kind, stage: 'elder', name: NAME, hp: nightBeast({ ...keeper, name: NAME }, content).hp, record: true, fights: night.fights, raised: RAISED.map((one) => ({ kind: one.kind, name: named(one) })) };
  const beasts = [
    keeperBeast({ ...keeper, name: NAME }, 0.1, content),
    keeperBeast({ kind: 'paprorys', stage: 'elder', name: 'Leśna Królewna Mgła', path: { strength: 1, stamina: 1, wisdom: 1 }, needs: keeper.needs, rageAt: null, growth: 0 }, 0, content),
  ];
  const fight = Array.from({ length: 40 }, (_, turn) => keeperFight(beasts, `layout${turn}`, content)).find((one) => one.winner === 0);
  const side = (id, tag, guild, own, name, won, hp) => ({ id, wild: false, kind: own, stage: 'elder', name, guild, tag, won, hp });
  const result = { winner: 0, sides: [side(0, 'GIL', 'Gildia o bardzo długiej nazwie', kind, NAME, 12, beasts[0].hp), side(0, 'KS', 'Krucza Straż', 'paprorys', 'Leśna Królewna Mgła', 9, beasts[1].hp)], turns: fight.turns };
  const own = guildOf(leader);
  const care = (name, helps, kept) =>
    `INSERT OR REPLACE INTO guild_keeper_cares (character_id, guild_id, kept, at, helped_at, week, helps, toll) VALUES (${characterId(name)}, ${own}, ${kept}, ${now - HOUR}, ${now - HOUR}, '${week}', ${helps}, NULL)`;
  const stood = (guild, back, waves, seen) => `INSERT OR REPLACE INTO guild_keeper_nights (guild_id, night, week, at, waves, result) VALUES (${guild}, '${nightOf(back)}', '${week}', ${now - back * DAY}, ${waves}, ${seen ? json(seen) : 'NULL'})`;
  return [
    `INSERT OR REPLACE INTO guild_keepers (guild_id, kind, name, state, due_at, event_done, tolled_at, told, version, record, old, raised)
     VALUES (${own}, '${kind}', ${quote(NAME)}, ${json(keeper)}, NULL, NULL, NULL, NULL, 1, ${night.waves}, NULL, ${json(RAISED)})`,
    care(leader, 12, 3),
    ...helpers.map((name, index) => care(name, 123 - index * 40, 5)),
    stood(own, 1, night.waves, watched),
    stood(guildBy('WW'), 1, night.waves + 3),
    stood(guildBy('KS'), 1, 17),
    ...[1, 2, 3].map((back) => `INSERT OR REPLACE INTO guild_keeper_loot (character_id, night, guild_id, waves, at, taken_at) VALUES (${characterId(leader)}, '${nightOf(back)}', ${own}, ${night.waves}, ${now - back * DAY}, NULL)`),
    `INSERT OR REPLACE INTO guild_keeper_fights (week, guild_id, rival_id, wild, seed, starts_at, ends_at, ended_at, result)
     VALUES ('${week}', ${own}, ${guildBy('KS')}, NULL, 'layout', ${now - 3 * DAY}, ${now - HOUR}, ${now - HOUR}, ${json(result)})`,
    `INSERT OR REPLACE INTO guild_keeper_chests (character_id, week, guild_id, won, created_at, opened_at) VALUES (${characterId(leader)}, '${week}', ${own}, 1, ${now - HOUR}, NULL)`,
  ];
}

module.exports = { keeperSql };
