// The Opiekun Grodu through the API (src/server/guild-keeper.js, GUILD_KEEPER; the
// rules of its own: keeper.test.js): an egg for every guild, of a kind nobody else
// has, that tells no one whose it is; the members' helps, also two at one moment, each
// character's its own, and the first in a day also with everything full;
// its feeding out of the bag and the Skrzynia Konta; its hatching, growing, its rage
// with the toll and the dearer Laboratorium, its leaving, all without anybody in the
// game; its adventures, for the first who answers; its name; and the bonus of its
// guild on explorations and in the professions.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { keeperEvent, keeperNeeds, keeperPieces, keeperTaste, questPeriod } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';
import { keeperNotices } from '../src/server/guild-keeper.js';
import { readFeatures } from '../src/server/features.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const rules = content.keeper;
// A Monday at 12:00 in Poland, a week ahead, so the same any day.
const monday = questPeriod('weekly', Date.now() + 7 * DAY, content).startsAt + 12 * HOUR;

describe('the Opiekun Grodu through the API', () => {
  const { server, call, db, signUp } = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on', GUILD_KEEPER: 'on' });
  const cookies = {};
  let clock = monday;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body, now: clock });
  const rallyOf = async (login) => (await as(login, 'GET', '/api/guild/beast')).data.strike.rally;
  const set = (login, at) => as(login, 'POST', '/api/guild/rally', { at });
  const cron = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });

  async function player(login, name, classId = 'mage') {
    ({ cookie: cookies[login] } = await signUp(login));
    await made(login, name, classId);
  }
  // Another character of an account, the one played from now on.
  async function made(login, name, classId = 'mage') {
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId, appearance: 'female' } });
    // With the goods a help takes (data/keeper.json, `takes`).
    await run(`UPDATE characters SET level = 40, class_level = 40, gold = 100000, resources = '{"wood":5000,"stone":5000,"iron-ore":5000}', herbs = '{"comfrey":900}', minerals = '{"quartz":900}', materials = '{"material:common":900}' WHERE name = ?`, name);
  }

  beforeEach(async () => {
    for (const key of Object.keys(cookies)) delete cookies[key];
    clock = monday;
    await player('liderka', 'Liderka');
    await player('zastepca', 'Zastępca');
    await player('czlonek', 'Członek');
    await as('liderka', 'POST', '/api/guild/found', { name: 'Jajeczna', tag: 'JAJ' });
    const guildId = (await as('liderka', 'GET', '/api/guild')).data.guild.id;
    for (const [login, name] of [['zastepca', 'Zastępca'], ['czlonek', 'Członek']]) {
      await as('liderka', 'POST', '/api/guild/invite', { name });
      assert.equal((await as(login, 'POST', '/api/guild/accept', { guildId })).status, 200);
    }
    const deputy = (await as('liderka', 'GET', '/api/guild')).data.guild.members.find((member) => member.name === 'Zastępca');
    assert.equal((await as('liderka', 'POST', '/api/guild/role', { characterId: deputy.id, role: 'deputy' })).status, 200);
  });

  // Everyone in the game at `clock`, so the guild has three active members.
  const here = () => run('UPDATE users SET seen_at = ?', clock);
  const at = async (ms) => {
    clock = ms;
    await here();
  };
  const view = async (who = 'liderka') => (await as(who, 'GET', '/api/guild/keeper')).data;
  const care = (who, need) => as(who, 'POST', '/api/guild/keeper/care', { need });
  const feed = (who, id) => as(who, 'POST', '/api/guild/keeper/feed', { id });
  const rowOf = async () => {
    const row = (await all('SELECT * FROM guild_keepers ORDER BY guild_id'))[0];
    return { ...row, state: JSON.parse(row.state) };
  };
  // A seed whose Opiekun does not run off in the ten days after `clock`: one away can
  // be neither fed nor tended, so nothing is left to chance.
  const tame = () => {
    const windows = Array.from({ length: 60 }, (_, turn) => clock + turn * 4 * HOUR).map((now) => [now, questPeriod('daily', now, content).startsAt]);
    const runs = (seed) => ['young', 'adult', 'elder'].some((stage) => windows.some(([now, midnight]) => keeperEvent({ seed, stage }, now, midnight, content)?.id === 'runaway'));
    for (let turn = 0; ; turn += 1) if (!runs(`tame${turn}`)) return `tame${turn}`;
  };
  // The guild's Opiekun put in a form with all its needs at `value`, as if tended
  // at `clock`.
  async function beast(stage, value = 100, over = {}) {
    await view();
    const row = await rowOf();
    const needs = Object.fromEntries(keeperNeeds(stage, content).map((need) => [need.id, value]));
    const state = { ...row.state, seed: tame(), stage, at: clock, stageAt: clock, needs, growth: 0, hungryAt: null, rageAt: null, ...over };
    await run('UPDATE guild_keepers SET state = ?, kind = ?, due_at = NULL, event_done = NULL', JSON.stringify(state), state.kind);
    return state;
  }
  const need = (data, id) => data.needs.find((one) => one.id === id);

  test('an egg for every guild from the minute it is on, telling no one whose it is', async () => {
    await here();
    await cron(clock);
    const row = await rowOf();
    assert.equal(row.state.stage, 'egg');
    // The members' cards count the helps since this very day, whatever the migration wrote.
    const [{ since }] = await all("SELECT json_extract(value, '$.keeper') AS since FROM server_settings WHERE key = 'guild_card_since'");
    assert.equal(since, questPeriod('daily', monday, content).key);
    const data = await view('czlonek');
    assert.equal(data.keeper.name, rules.texts.egg);
    assert.match(data.keeper.art, /^egg-\d\d$/);
    assert.ok(!JSON.stringify(data).includes(row.kind), 'nothing of the answer names its kind');
    assert.deepEqual(data.needs.map((one) => [one.id, one.value]), [['warm', 100], ['company', 100]]);
    assert.deepEqual([data.care.left, data.care.of, data.canName, data.foods], [5, 5, false, []]);
    // Another guild's is of another kind.
    await run("INSERT INTO guilds (name, tag, leader_id, created_at) SELECT 'Druga', 'DRU', leader_id, created_at FROM guilds").catch(() => null);
    await cron(clock + 60000);
    const kinds = (await all('SELECT kind FROM guild_keepers')).map((one) => one.kind);
    assert.equal(new Set(kinds).size, kinds.length);
    // Outside a guild only the words.
    await player('samotnik', 'Samotnik');
    const alone = await as('samotnik', 'GET', '/api/guild/keeper');
    assert.deepEqual([alone.status, alone.data.guild, alone.data.texts.title], [200, null, 'Opiekun Grodu']);
    assert.equal((await care('samotnik', 'warm')).data.error.code, 'no_guild');
  });

  test('a help fills a need by its share of the guild, five wait and then one comes back every four hours', async () => {
    await here();
    await view();
    await at(monday + 9 * HOUR);
    assert.equal(Math.round(need(await view(), 'warm').value), 25);
    const done = await care('czlonek', 'warm');
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    assert.equal(done.data.text, rules.needs.egg[0].done);
    const worth = done.data.care.worth;
    assert.equal(worth, Math.round(rules.care.total / 3));
    assert.equal(Math.round(need(done.data, 'warm').value), Math.min(100, 25 + worth));
    assert.equal(done.data.care.left, 4);
    assert.equal(done.data.helpers.length, 1);
    assert.deepEqual([done.data.helpers[0].name, done.data.helpers[0].text, done.data.helpers[0].me], ['Członek', '1 pomoc', true]);
    assert.equal((await care('czlonek', 'food')).data.error.code, 'invalid_need', 'an egg does not eat');
    assert.equal((await care('czlonek', 'nic')).data.error.code, 'invalid_need');
    await run('UPDATE guild_keeper_cares SET kept = 0');
    const tired = await care('czlonek', 'company');
    assert.deepEqual([tired.status, tired.data.error.code], [409, 'tired']);
    assert.match(tired.data.error.message, /\d\d:\d\d/);
    await at(monday + 13 * HOUR + 60000);
    assert.equal((await care('czlonek', 'company')).status, 200);
  });

  // A player (1.01.2027): „Jajko nie powinno być tak, że każda moja postać może dać drewno i
  // materiał, a nie konto?”, and the author: „Tak powinno”.
  test('two characters of one account have helps of their own, and the second helps though the first has just filled everything', async () => {
    await here();
    await made('czlonek', 'Druga');
    const guildId = (await as('liderka', 'GET', '/api/guild')).data.guild.id;
    await as('liderka', 'POST', '/api/guild/invite', { name: 'Druga' });
    assert.equal((await as('czlonek', 'POST', '/api/guild/accept', { guildId })).status, 200);
    const play = async (name) => {
      const [{ id }] = await all('SELECT id FROM characters WHERE name = ?', name);
      assert.equal((await as('czlonek', 'POST', '/api/characters/choose', { id })).status, 200);
    };
    const stands = ({ care: helps, bonus, needs }) => [helps.left, helps.helped, bonus.share, ...needs.map((one) => one.value)];
    const woodOf = async (name) => JSON.parse((await all('SELECT resources FROM characters WHERE name = ?', name))[0].resources).wood;
    const wood = keeperPieces(rules.needs.egg[0].takes, 40);
    await view();
    await at(monday + 3 * HOUR);
    await play('Członek');
    for (const id of ['warm', 'company']) assert.equal((await care('czlonek', id)).status, 200);
    // Full, and closed to the one who has helped: a stray tap takes nothing.
    assert.deepEqual(stands(await view('czlonek')), [3, true, 1, 100, 100]);
    assert.equal((await care('czlonek', 'warm')).data.error.code, 'full');
    assert.equal(await woodOf('Członek'), 5000 - wood);
    // The other one of the account has all of its own, and its help counts though nothing is lacking.
    await play('Druga');
    assert.deepEqual(stands(await view('czlonek')), [5, false, rules.helper.others, 100, 100]);
    const given = await care('czlonek', 'warm');
    assert.equal(given.status, 200, JSON.stringify(given.data).slice(0, 300));
    assert.deepEqual([given.data.text, ...stands(given.data)], [rules.needs.egg[0].done, 4, true, 1, 100, 100]);
    assert.equal(await woodOf('Druga'), 5000 - wood, 'it takes what it always takes');
    assert.deepEqual(given.data.helpers.map((one) => [one.name, one.helps, one.me]), [['Członek', 2, false], ['Druga', 1, true]]);
    const counted = await all("SELECT c.name, w.keeper, json_extract(c.feats, '$.keeperHelps') AS feat FROM guild_member_weeks w JOIN characters c ON c.id = w.character_id WHERE w.keeper > 0 ORDER BY c.id");
    assert.deepEqual(counted.map((one) => [one.name, one.keeper, one.feat]), [['Członek', 2, 2], ['Druga', 1, 1]]);
    // Once: from then on the full ones are closed to it as well.
    assert.equal((await care('czlonek', 'company')).data.error.code, 'full');
    // Those of the first are as it left them.
    await play('Członek');
    assert.deepEqual(stands(await view('czlonek')), [3, true, 1, 100, 100]);
  });

  test('a full need takes the first help in a day of each, also its bowl, and no more', async () => {
    await at(monday);
    const dish = content.dishes[0].id;
    await run('UPDATE characters SET pantry = ?', JSON.stringify({ [dish]: 3 }));
    const dishes = async (name) => JSON.parse((await all('SELECT pantry FROM characters WHERE name = ?', name))[0].pantry)[dish];
    await beast('young', 100);
    // Two taps at one moment are one help.
    const taps = await Promise.all([care('liderka', 'health'), care('liderka', 'health')]);
    assert.deepEqual(taps.map((one) => one.data.error?.code ?? one.status).sort(), [200, 'full']);
    // Its food as well; of one fed when full nothing spills over.
    const fed = await feed('czlonek', dish);
    assert.equal(fed.status, 200, JSON.stringify(fed.data).slice(0, 300));
    assert.deepEqual([need(fed.data, 'food').value, fed.data.care.left, fed.data.bonus.share, await dishes('Członek')], [100, 4, 1, 2]);
    assert.equal((await feed('czlonek', dish)).data.error.code, 'full');
    assert.equal((await care('czlonek', 'health')).data.error.code, 'full');
    assert.equal(await dishes('Członek'), 2);
    // A training is a help too: whoever has had one today has the whole bonus already.
    assert.equal((await as('zastepca', 'POST', '/api/guild/keeper/train', { skill: rules.skills.list[0].id })).status, 200);
    assert.equal((await care('zastepca', 'play')).data.error.code, 'full');
    // One given in another guild works nothing in this one.
    await run("UPDATE guild_keeper_cares SET guild_id = guild_id + 100 WHERE character_id = (SELECT id FROM characters WHERE name = 'Zastępca')");
    assert.equal((await care('zastepca', 'play')).status, 200);
    // Almost a day later still closed, and after it open again.
    await at(monday + rules.helper.hours * HOUR - 60000);
    await beast('young', 100);
    assert.equal((await care('czlonek', 'play')).data.error.code, 'full');
    await at(monday + rules.helper.hours * HOUR);
    await beast('young', 100);
    assert.equal((await care('czlonek', 'play')).status, 200);
  });

  test('its dot is lit by an egg nobody has seen, a need low for who may help, an adventure, a duel or a chest', async () => {
    const lit = async (who = 'czlonek') => (await as(who, 'GET', '/api/guild/todo')).data.todo.keeper;
    await here();
    assert.equal(await lit(), true, 'the egg has not been looked at yet');
    await view();
    // A seed with no adventure at this hour, so nothing else decides.
    const calm = (stage) => {
      const { startsAt } = questPeriod('daily', clock, content);
      for (let turn = 0; ; turn += 1) if (!keeperEvent({ seed: `s${turn}`, stage }, clock, startsAt, content)) return `s${turn}`;
    };
    await beast('egg', 100, { seed: calm('egg') });
    assert.equal(await lit(), false, 'everything full');
    const seed = calm('adult');
    await beast('adult', 100, { seed });
    assert.equal(await lit(), false);
    await beast('adult', rules.care.asks - 1, { seed });
    assert.equal(await lit(), true, 'it lacks something and a help is left');
    await care('czlonek', 'play');
    await run('UPDATE guild_keeper_cares SET kept = 0, at = ?', clock);
    assert.deepEqual([await lit(), await lit('zastepca')], [false, true], 'no help left for one, one left for the other');
    await beast('adult', 100, { seed });
    await run("INSERT INTO guild_keeper_chests (character_id, week, guild_id, won, created_at) SELECT character_id, 'w', guild_id, 1, 0 FROM guild_members WHERE character_id = (SELECT id FROM characters WHERE name = 'Członek')");
    assert.deepEqual([await lit(), await lit('zastepca')], [true, false], 'a chest for one alone');
  });

  test('two who help at one moment both count', async () => {
    await at(monday);
    await beast('adult', 5);
    const both = await Promise.all([care('liderka', 'play'), care('czlonek', 'clean')]);
    assert.deepEqual(both.map((one) => one.status), [200, 200], JSON.stringify(both.map((one) => one.data.error)));
    const data = await view();
    const worth = data.care.worth;
    assert.deepEqual([need(data, 'play').value, need(data, 'clean').value].map(Math.round), [5 + worth, 5 + worth]);
    assert.equal(data.helpers.length, 2);
  });

  // „Pełna miska” and „Jak w rodzinie” in the place of the Oblężenia's two, which stay
  // where they were reached: to be claimed, or claimed with their titles.
  test('a help counts for its achievements, and those of the sieges stay with who reached them', async () => {
    await at(monday);
    await beast('adult', 5);
    await run("UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.keeperHelps', 9, '$.siegeOrders', 12) WHERE name = 'Liderka'");
    await run("UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.siegeOrders', 9) WHERE name = 'Członek'");
    const groupOf = async (who) => (await as(who, 'GET', '/api/achievements')).data.achievements.groups.find((group) => group.id === 'guild');
    const guild = async (who) => (await groupOf(who)).list.map((one) => [one.id, one.count, one.ready]);
    assert.ok(!(await groupOf('liderka')).since.includes('Oblężeni'), 'since when they count: no word of the sieges any more');
    const of = (list, ...ids) => list.filter(([id]) => ids.includes(id));
    assert.deepEqual(of(await guild('liderka'), 'under-the-walls', 'commander', 'full-bowl', 'one-of-the-family'), [['under-the-walls', 10, true], ['full-bowl', 9, false], ['one-of-the-family', 9, false]]);
    assert.deepEqual(of(await guild('czlonek'), 'under-the-walls', 'commander'), []);
    assert.equal((await care('liderka', 'play')).status, 200);
    assert.deepEqual(of(await guild('liderka'), 'full-bowl', 'one-of-the-family'), [['full-bowl', 10, true], ['one-of-the-family', 10, false]]);
    // A help refused counts for nothing.
    await run("UPDATE guild_keepers SET state = json_set(state, '$.needs.play', 100)");
    assert.equal((await care('liderka', 'play')).data.error.code, 'full');
    assert.deepEqual(of(await guild('liderka'), 'one-of-the-family'), [['one-of-the-family', 10, false]]);
    // Reached in the sieges' days: still to claim, and its title to wear.
    assert.equal((await as('liderka', 'POST', '/api/achievements/claim', { id: 'under-the-walls' })).status, 200);
    assert.equal((await as('liderka', 'POST', '/api/achievements/title', { id: 'under-the-walls' })).data.achievements.worn, 'Wojaczka');
    assert.deepEqual(of(await guild('liderka'), 'under-the-walls').length, 1);
  });

  test('it eats from the bag first and then from the Skrzynia Konta, and grows by what it eats', async () => {
    await at(monday);
    const state = await beast('young', 10);
    const { crops, dishes } = content;
    await run('UPDATE characters SET pantry = ? WHERE name = ?', JSON.stringify({ [crops[0].id]: 2, [dishes[0].id]: 1 }), 'Członek');
    const before = await view('czlonek');
    assert.deepEqual(before.foods.map((food) => [food.group, food.id, food.count, food.eats, food.taste]), [['dish', dishes[0].id, 1, 1, null]], 'two crops are less than a portion');
    assert.equal((await feed('czlonek', crops[0].id)).data.error.code, 'no_goods');
    const account = (await all('SELECT user_id, id FROM characters WHERE name = ?', 'Członek'))[0];
    await run("INSERT INTO chest_goods (user_id, character_id, kind, good, count) VALUES (?, ?, 'pantry', ?, 4)", account.user_id, account.id, crops[0].id);
    const fed = await feed('czlonek', crops[0].id);
    assert.equal(fed.status, 200, JSON.stringify(fed.data).slice(0, 300));
    const taste = keeperTaste(state, crops[0].id, content);
    assert.equal(fed.data.text, rules.texts.fed[taste]);
    assert.equal(fed.data.foods.find((food) => food.id === crops[0].id).taste, taste, 'the guild knows its taste now');
    assert.equal(JSON.parse((await all('SELECT pantry FROM characters WHERE name = ?', 'Członek'))[0].pantry)[crops[0].id] ?? 0, 0);
    assert.equal((await all('SELECT count FROM chest_goods WHERE good = ?', crops[0].id))[0].count, 3);
    const eaten = Math.max(1, Math.round(fed.data.care.worth * (taste === 'likes' ? 1 : rules.tastes[taste].worth)));
    assert.equal(Math.round(need(fed.data, 'food').value), Math.min(100, 10 + eaten));
    assert.deepEqual(fed.data.keeper.paths.map((path) => [path.id, path.value]), [['strength', 0], ['stamina', 100], ['wisdom', 0]]);
    assert.equal((await feed('czlonek', dishes[0].id)).status, 200);
    assert.ok((await rowOf()).state.path.strength > 0);
    assert.equal((await feed('czlonek', 'kamień')).data.error.code, 'invalid_food');
  });

  test('left alone the egg hatches within a week, then hunger, a rage with its toll, and it leaves', async () => {
    await here();
    await view();
    clock = monday + rules.stages[0].latest * HOUR;
    await run("UPDATE guild_keepers SET state = json_set(state, '$.seed', ?)", tame());
    clock = monday;
    const { kind } = await rowOf();
    await cron(monday + rules.stages[0].latest * HOUR + 30000);
    let row = await rowOf();
    assert.equal(row.state.stage, 'baby');
    assert.equal(row.kind, kind);
    const hatched = monday + rules.stages[0].latest * HOUR;
    clock = hatched + HOUR;
    await here();
    const data = await view();
    const name = content.keeper.kinds.find((one) => one.id === kind).name;
    assert.equal(data.keeper.name, name);
    assert.equal(data.keeper.art, `${kind}-baby`);
    // One member helped a day before the rage, on another need than its food.
    const hungry = hatched + 24 * (1 - rules.good / 100) * HOUR;
    await at(hungry - HOUR);
    assert.equal((await care('czlonek', 'play')).status, 200);
    // What the character's page tells wherever it is: nothing while the Opiekun is fed.
    const told = async (who) => (await as(who, 'GET', '/api/character')).data.keeperNews.map(({ text }) => text);
    assert.deepEqual(await told('liderka'), []);
    await run('UPDATE characters SET gold = 100000, resources = ?', JSON.stringify({ wood: 1000, stone: 10 }));
    const rage = hungry + rules.rage.hours * HOUR;
    clock = rage;
    await here();
    await cron(rage - 60000);
    assert.equal((await rowOf()).state.rageAt, null);
    // Its page warns of it, with the hour.
    clock = rage - 60000;
    const hour = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).format(rage);
    assert.equal((await view()).warning, `Nakarmcie go, bo dziś o ${hour} wpadnie w szał.`);
    // And whoever does not look there hears of it with the character, but for one who has helped
    // in the last day.
    assert.deepEqual(await told('liderka'), [`Opiekun Grodu jest głodny. Jeśli nikt go nie nakarmi, dziś o ${hour} wpadnie w szał i zabierze Ci część złota i zasobów.`]);
    clock = hungry + HOUR;
    assert.deepEqual([(await told('liderka')).length, await told('czlonek')], [1, []]);
    clock = rage;
    await cron(rage + 60000);
    row = await rowOf();
    assert.ok(Math.abs(row.state.rageAt - rage) < 2, 'to the minute it was due');
    const gold = Object.fromEntries((await all('SELECT name, gold, resources FROM characters')).map((one) => [one.name, [one.gold, JSON.parse(one.resources).wood, JSON.parse(one.resources).stone]]));
    assert.deepEqual(gold['Liderka'], [95000, 950, 10]);
    assert.deepEqual(gold['Członek'], [97500, 975, 10], 'half for who helped');
    clock = rage + 2 * 60000;
    const raging = await view('czlonek');
    assert.equal(raging.keeper.mood.id, 'rage');
    assert.equal(raging.toll, '2500 złota i 25 drewna');
    assert.deepEqual([raging.bonus.rage, raging.bonus.whole.gold, raging.warning], [true, 0, null]);
    // What it took is told the same way, for a week.
    assert.deepEqual(await told('liderka'), ['Opiekun Grodu wpadł w szał z głodu i zabrał Ci: 5000 złota i 50 drewna.']);
    clock = rage + 7 * DAY + 2 * 60000;
    assert.deepEqual(await told('liderka'), []);
    clock = rage + 2 * 60000;
    // Nothing more is taken, and in a week it goes.
    await cron(rage + DAY);
    assert.equal((await all("SELECT gold FROM characters WHERE name = 'Liderka'"))[0].gold, 95000);
    await cron(hungry + rules.leaves.hours * HOUR + 60000);
    row = await rowOf();
    assert.equal(row.state.stage, 'egg');
    assert.notEqual(row.kind, kind);
    const lines = (await all("SELECT chronicle FROM chat_messages WHERE chronicle LIKE '%keeper%' ORDER BY id")).map((line) => JSON.parse(line.chronicle).key);
    assert.deepEqual(lines, ['keeperHatched', 'keeperRage', 'keeperLeft']);
  });

  test('the members’ phones hear of its hatching, of its hunger at most once a day, of its rage and of its leaving', async () => {
    readFeatures({ GUILD_BOARD: 'on', GUILD_KEEPER: 'on' });
    await here();
    await view();
    const { user_id: phone } = (await all("SELECT user_id FROM characters WHERE name = 'Członek'"))[0];
    await run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ('https://x/1', ?, 'p', 'a', 0)", phone);
    // What the phones hear in the minutes after `ms`, each once.
    const heard = async (ms) => {
      await cron(ms);
      const told = [];
      for (let minute = 0; minute < 3; minute += 1) told.push(...[...(await keeperNotices(await db(), ms + (minute - 1) * 60000, ms + minute * 60000))].map(([id, notices]) => [id, ...notices.map((one) => one.title)]));
      return told;
    };
    const { notices } = rules;
    const hatched = monday + rules.stages[0].latest * HOUR;
    assert.deepEqual(await heard(hatched + 30000), [[phone, notices.hatched.title]]);
    const hungry = hatched + 24 * (1 - rules.good / 100) * HOUR;
    assert.deepEqual(await heard(hungry - 60000), []);
    assert.deepEqual(await heard(hungry + 30000), [[phone, notices.hungry.title]]);
    const [[, [notice]]] = [...(await keeperNotices(await db(), hungry, hungry + 120000))];
    assert.deepEqual([notice.url, /jutro o \d\d:\d\d wpadnie/.test(notice.body), /nawet 5%/.test(notice.body)], ['#/gildia/keeper', true, true]);
    // Fed a little and hungry again the same day: nothing more is heard of it.
    await beast('baby', rules.good + 1);
    const again = hungry + 60000;
    await run('UPDATE guild_keepers SET due_at = 0, state = json_set(state, ?, ?)', '$.at', again);
    assert.deepEqual(await heard(again + HOUR), []);
    assert.notEqual((await rowOf()).state.hungryAt, null);
    assert.deepEqual(await heard(again + 26 * HOUR), [[phone, notices.rage.title]]);
    assert.deepEqual(await heard(again + 8 * 24 * HOUR), [[phone, notices.left.title]]);
    assert.equal((await rowOf()).state.stage, 'egg');
  });

  test('no rage comes without a warning: hungry again the same day, they hear of it once the first word has had its rest', async () => {
    readFeatures({ GUILD_BOARD: 'on', GUILD_KEEPER: 'on' });
    await at(monday);
    const { user_id: phone } = (await all("SELECT user_id FROM characters WHERE name = 'Członek'"))[0];
    await run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ('https://x/1', ?, 'p', 'a', 0)", phone);
    const body = async (ms) => {
      await cron(ms);
      return [...(await keeperNotices(await db(), ms, ms + 60000)).values()].flat().map((one) => one.body);
    };
    // Hungry at noon, fed at once, and hungry again at three.
    await beast('adult', 100, { needs: { food: rules.good, play: 90, clean: 90, health: 90 } });
    await run('UPDATE guild_keepers SET due_at = ?', monday);
    assert.match((await body(monday))[0], /jutro o 12:00/);
    const again = monday + 3 * HOUR;
    const { state } = await rowOf();
    await run('UPDATE guild_keepers SET state = ?, due_at = ?', JSON.stringify({ ...state, at: again, needs: { ...state.needs, food: rules.good }, hungryAt: null }), again);
    assert.deepEqual(await body(again), []);
    const row = await rowOf();
    assert.ok(Math.abs(row.due_at - (monday + rules.notices.restHours * HOUR)) < 60000, 'the word waits for its rest');
    // A help on another need in the meantime keeps it waiting.
    await at(again + HOUR);
    assert.equal((await care('czlonek', 'play')).status, 200);
    assert.equal((await rowOf()).due_at, row.due_at);
    assert.match((await body(row.due_at + 30000))[0], /dziś o 15:00/);
    assert.deepEqual(await body(row.due_at + HOUR), []);
    // The rage that takes gold says so; the next within the week has nothing to take.
    assert.equal((await body(again + 24 * HOUR + 60000))[0], rules.notices.rage.body.replace('{dearer}', '25'));
    await at(again + 30 * HOUR);
    await beast('adult', 100, { needs: { food: 0, play: 90, clean: 90, health: 90 }, hungryAt: clock - 24 * HOUR });
    await run('UPDATE guild_keepers SET due_at = ?', clock);
    assert.equal((await body(clock))[0], rules.notices.rageAgain.body.replace('{dearer}', '25'));
    // Hungry once more that week: the word of it threatens nobody's gold.
    await at(again + 50 * HOUR);
    await beast('adult', 100, { needs: { food: rules.good, play: 90, clean: 90, health: 90 } });
    await run('UPDATE guild_keepers SET due_at = ?', clock);
    const [word] = await body(clock);
    assert.ok(word.includes('znowu wpadnie w szał') && !word.includes('złota'), word);
  });

  test('a full meal ends the rage, and within a week no other takes anything', async () => {
    await at(monday);
    await beast('adult', 100, { needs: { food: 0, play: 90, clean: 90, health: 90 }, hungryAt: monday - 30 * HOUR });
    await run('UPDATE guild_keepers SET due_at = ?', monday);
    assert.equal((await view()).keeper.mood.id, 'rage', 'whoever looks first writes it down');
    const [{ gold }] = await all("SELECT gold FROM characters WHERE name = 'Liderka'");
    assert.ok(gold < 100000);
    await run('UPDATE characters SET pantry = ?', JSON.stringify(Object.fromEntries(content.dishes.map((dish) => [dish.id, 5]))));
    const { state: raging } = await rowOf();
    const liked = content.dishes.find((dish) => keeperTaste(raging, dish.id, content) === 'likes');
    let data = (await feed('zastepca', liked.id)).data;
    for (let turn = 0; data.keeper.mood.id === 'rage' && turn < 4; turn += 1) data = (await feed('liderka', liked.id)).data;
    assert.notEqual(data.keeper.mood.id, 'rage');
    const again = await rowOf();
    await run('UPDATE guild_keepers SET state = ?, due_at = ?', JSON.stringify({ ...again.state, needs: { ...again.state.needs, food: 0 }, hungryAt: monday - 30 * HOUR, rageAt: null }), monday);
    const before = (await all("SELECT gold FROM characters WHERE name = 'Liderka'"))[0].gold;
    assert.equal((await view()).keeper.mood.id, 'rage');
    assert.equal((await all("SELECT gold FROM characters WHERE name = 'Liderka'"))[0].gold, before);
  });

  test('the Laboratorium costs a quarter more while it rages, and as much as before once it has eaten', async () => {
    await at(monday);
    await beast('adult');
    const lab = async () => (await as('liderka', 'GET', '/api/guild/laboratory')).data;
    const calm = await lab();
    assert.equal(calm.dearer, undefined);
    const technology = calm.buildings[0].id;
    await beast('adult', 100, { needs: { food: 0, play: 90, clean: 90, health: 90 }, hungryAt: monday - 30 * HOUR, rageAt: monday - 6 * HOUR });
    const dear = await lab();
    assert.match(dear.dearer, /o 25% droższe/);
    assert.equal(dear.buildings[0].next.cost.gold, Math.ceil(calm.buildings[0].next.cost.gold * 1.25));
    const given = await as('liderka', 'POST', '/api/guild/laboratory/donate', { buildingId: technology, gold: 1000 });
    assert.equal(given.status, 200, JSON.stringify(given.data).slice(0, 300));
    assert.equal(given.data.buildings[0].next.collected.gold, 1000, 'as much of the dearer price');
    assert.equal((await all('SELECT gold FROM guild_seat WHERE building_id = ?', technology))[0].gold, 800);
    await beast('adult');
    assert.equal((await lab()).buildings[0].next.collected.gold, 800);
  });

  test('its name is for the leader and the deputies, once it has hatched', async () => {
    await here();
    const name = (who, text) => as(who, 'POST', '/api/guild/keeper/name', { name: text });
    assert.equal((await name('liderka', 'Burzan')).data.error.code, 'unhatched');
    await beast('baby');
    assert.equal((await name('czlonek', 'Burzan')).status, 403);
    const named = await name('zastepca', 'Burzan');
    assert.equal(named.status, 200, JSON.stringify(named.data).slice(0, 200));
    assert.equal(named.data.keeper.name, 'Burzan');
    assert.equal((await view('czlonek')).keeper.name, 'Burzan');
    assert.equal((await name('liderka', 'X')).data.error.code, 'invalid_name');
  });

  test('the first to answer its adventure has the reward; a runaway is found by who comes back', async () => {
    await here();
    const state = await beast('adult');
    // The first adventure of the coming days, of each sort.
    const { keeperEvent } = await import('../src/engine/index.js');
    const found = (away) => {
      for (let hour = 1; hour < 3000; hour += 1) {
        const now = monday + hour * HOUR;
        const event = keeperEvent({ ...state, at: now }, now, questPeriod('daily', now, content).startsAt, content);
        if (event && Boolean(rules.events.list.find((one) => one.id === event.id).away) === away) return { now, event: rules.events.list.find((one) => one.id === event.id) };
      }
      throw new Error('no such adventure');
    };
    const plain = found(false);
    await at(plain.now);
    await beast('adult', 40, { seed: state.seed, kind: state.kind });
    const data = await view('czlonek');
    assert.equal(data.event.id, plain.event.id);
    const [{ gold, time_points: points }] = await all("SELECT gold, time_points FROM characters WHERE name = 'Członek'");
    const answered = await as('czlonek', 'POST', '/api/guild/keeper/event', {});
    assert.equal(answered.status, 200, JSON.stringify(answered.data).slice(0, 300));
    const { goldPerLevel, timePoints } = rules.events.rewards[plain.event.reward];
    const after = (await all("SELECT gold, time_points FROM characters WHERE name = 'Członek'"))[0];
    assert.deepEqual([after.gold - gold, after.time_points - points], [goldPerLevel * 40, timePoints]);
    assert.equal(answered.data.event, null);
    assert.equal((await as('liderka', 'POST', '/api/guild/keeper/event', {})).data.error.code, 'too_late');
    const away = found(true);
    await at(away.now);
    await beast('adult', 40, { seed: state.seed, kind: state.kind });
    const gone = await view();
    assert.deepEqual([gone.keeper.mood.id, gone.event.away, gone.event.action], ['away', true, null]);
    assert.equal((await care('liderka', 'play')).data.error.code, 'away');
    assert.equal((await as('liderka', 'POST', '/api/guild/keeper/event', {})).data.error.code, 'too_late');
    // The first back from an exploration brings it home; the next finds nothing.
    for (const who of ['czlonek', 'zastepca']) {
      clock = away.now - 2 * HOUR;
      assert.equal((await as(who, 'POST', '/api/hunts', { regionId: content.regions[0].id, minutes: 60 })).status, 201);
    }
    await at(away.now);
    await run('UPDATE guild_keepers SET due_at = NULL, event_done = NULL');
    const report = async (who) => (await as(who, 'POST', '/api/hunts/claim', {})).data.report.system;
    const name = content.keeper.kinds.find((one) => one.id === state.kind).name;
    assert.ok((await report('czlonek')).some((line) => line.startsWith(away.event.done.replace('{name}', name))), 'told in the report');
    assert.ok(!(await report('zastepca')).some((line) => line.includes(name)));
    assert.notEqual((await view()).keeper.mood.id, 'away');
  });

  test('the week: a rival on Thursday, duels for the Opiekun, the fight on Sunday, its chests and its Sława', async () => {
    await here();
    await beast('adult');
    await cron(clock);
    assert.equal((await view()).week.state, 'before');
    assert.equal((await as('czlonek', 'POST', '/api/guild/keeper/duel', {})).data.error.code, 'no_fight');
    // A second guild, of one player, its Opiekun hatched too.
    await player('rywal', 'Rywal');
    await as('rywal', 'POST', '/api/guild/found', { name: 'Druga', tag: 'DRU' });
    await here();
    await cron(clock);
    const week = questPeriod('weekly', monday, content);
    const thursday = week.startsAt + 3 * DAY;
    const both = async (ms) => {
      clock = ms;
      await here();
      for (const row of await all('SELECT * FROM guild_keepers')) {
        const state = JSON.parse(row.state);
        const needs = Object.fromEntries(keeperNeeds('adult', content).map((one) => [one.id, 100]));
        await run('UPDATE guild_keepers SET state = ?, due_at = NULL WHERE guild_id = ?', JSON.stringify({ ...state, stage: 'adult', at: clock, stageAt: clock, needs, growth: 0, hungryAt: null, rageAt: null }), row.guild_id);
      }
    };
    await both(thursday - HOUR);
    await cron(clock);
    assert.equal((await all('SELECT COUNT(*) AS count FROM guild_keeper_fights'))[0].count, 0, 'not before Thursday');
    await both(thursday + 1000);
    await cron(clock);
    await cron(clock + 60000);
    const fights = await all('SELECT * FROM guild_keeper_fights');
    assert.equal(fights.length, 1);
    let data = await view('czlonek');
    assert.deepEqual([data.week.state, data.week.other.guild, data.week.other.wild, data.week.own.won, data.week.duels.left], ['on', 'Druga', false, 0, 1]);
    assert.equal((await as('czlonek', 'GET', '/api/guild/todo')).data.todo.keeper, true, 'a duel waits');
    // A duel a day; the strongest member against the rival's weak one.
    await run("UPDATE characters SET level = 5, class_level = 5 WHERE name = 'Rywal'");
    const duel = await as('czlonek', 'POST', '/api/guild/keeper/duel', {});
    assert.equal(duel.status, 200, JSON.stringify(duel.data).slice(0, 300));
    assert.deepEqual([duel.data.duel.name, duel.data.week.duels.left], ['Rywal', 0]);
    assert.ok(duel.data.duel.fight.events.length > 0);
    assert.equal(duel.data.week.own.won, duel.data.duel.result === 'win' ? 1 : 0);
    const feat = async (name) => (await all(`SELECT COALESCE(json_extract(feats, '$.${name}'), 0) AS n FROM characters WHERE name = 'Członek'`))[0].n;
    assert.equal(await feat('keeperDuels'), duel.data.duel.result === 'win' ? 1 : 0);
    assert.equal((await as('czlonek', 'POST', '/api/guild/keeper/duel', {})).data.error.code, 'no_duels');
    // On Saturday two more wait. The bars stay full, and a help given to them counts.
    await both(thursday + 2 * DAY + HOUR);
    assert.equal((await view('czlonek')).week.duels.left, 2);
    assert.equal((await care('zastepca', 'play')).status, 200);
    const sunday = fights[0].ends_at;
    assert.equal(new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long', hour: '2-digit' }).format(sunday), 'niedziela, 20');
    await both(sunday);
    await cron(sunday - 60000);
    assert.equal((await view()).week.state, 'on');
    await cron(sunday + 30000);
    await cron(sunday + 90000);
    clock = sunday + 120000;
    data = await view('czlonek');
    assert.equal(data.week.state, 'after');
    const results = await all('SELECT * FROM guild_keeper_results ORDER BY guild_id');
    assert.deepEqual(results.map((one) => one.fame).sort((one, other) => one - other), [rules.week.fame.lost, rules.week.fame.won]);
    assert.equal(Boolean(results[0].won), data.week.won);
    const { fight } = (await as('czlonek', 'GET', '/api/guild/keeper/fight')).data;
    assert.equal(fight.won, data.week.won);
    assert.ok(fight.turns.every((turn) => typeof turn.text === 'string' && turn.text.length > 5));
    // Kept with the names their guilds gave them, and none here: the kind's is the reader's.
    const [kept] = await all('SELECT result FROM guild_keeper_fights');
    const sides = JSON.parse(kept.result).sides;
    assert.deepEqual(sides.map((side) => side.name), [null, null]);
    assert.deepEqual(fight.sides.map((side) => side.name).sort(), sides.map((side) => rules.kinds.find((one) => one.id === side.kind).name).sort());
    const mirrored = (await as('rywal', 'GET', '/api/guild/keeper/fight')).data.fight;
    assert.deepEqual([mirrored.won, mirrored.sides[0].guild], [!fight.won, 'Druga']);
    // The chest of the one who duelled, once, and of the one who helped; none for those who did nothing.
    assert.notEqual((await view('zastepca')).week.chest, null);
    assert.equal((await view('liderka')).week.chest, null);
    assert.equal((await as('liderka', 'POST', '/api/guild/keeper/chest', {})).data.error.code, 'no_chest');
    const [{ gold }] = await all("SELECT gold FROM characters WHERE name = 'Członek'");
    const opened = await as('czlonek', 'POST', '/api/guild/keeper/chest', {});
    assert.equal(opened.status, 200, JSON.stringify(opened.data).slice(0, 300));
    const chest = rules.week.chests[data.week.won ? 'won' : 'lost'];
    assert.equal(opened.data.reward.gold, chest.goldPerLevel * 40);
    assert.equal((await all("SELECT gold FROM characters WHERE name = 'Członek'"))[0].gold - gold, chest.goldPerLevel * 40);
    assert.equal((await as('czlonek', 'POST', '/api/guild/keeper/chest', {})).data.error.code, 'no_chest');
    assert.equal(await feat('keeperWins'), data.week.won ? 1 : 0);
    const ranking = (await as('czlonek', 'GET', '/api/ranking/guilds?period=week')).data;
    assert.ok(JSON.stringify(ranking).includes('niedzielnej walce'), 'the ranking tells of it');
    assert.equal((await as('czlonek', 'GET', '/api/guild/siege')).status, 404, 'the sieges are gone');
  });

  test('a guild whose rival is gone meets a wild Opiekun as grown as its own, and its members duel those of other guilds', async () => {
    const thursday = questPeriod('weekly', monday, content).startsAt + 3 * DAY + HOUR;
    for (const [login, name, guild, tag] of [['rywal', 'Rywal', 'Druga', 'DRU'], ['trzeci', 'Trzeci', 'Trzecia', 'TRZ']]) {
      await player(login, name);
      await as(login, 'POST', '/api/guild/found', { name: guild, tag });
    }
    await at(thursday);
    await cron(clock);
    // (Each guild's: the third has an egg again, so the first two are a pair.)
    await beast('baby');
    await run("DELETE FROM guild_keepers WHERE guild_id = (SELECT id FROM guilds WHERE tag = 'TRZ')");
    await cron(clock + 60000);
    assert.equal((await view()).week.other.guild, 'Druga');
    assert.equal((await as('rywal', 'POST', '/api/guild/leave', {})).status, 200);
    const data = await view('czlonek');
    assert.deepEqual([data.week.state, data.week.other.wild, data.week.other.art.split('-').at(-1)], ['on', true, 'baby']);
    const duel = await as('czlonek', 'POST', '/api/guild/keeper/duel', {});
    assert.deepEqual([duel.status, duel.data.duel?.name], [200, 'Trzeci']);
  });

  test('a help of the last week still opens its Skrzynia Sławy after the first help of the new one', async () => {
    const sunday = questPeriod('weekly', monday, content).endsAt - 6 * HOUR;
    await at(sunday);
    await beast('adult', 50);
    assert.equal((await care('czlonek', 'play')).status, 200);
    await at(sunday + 7 * HOUR);
    await cron(clock);
    await run('UPDATE guild_fame SET points = 2500');
    const last = async (who) => (await as(who, 'GET', '/api/guild/fame-chest')).data.last.state;
    assert.deepEqual([await last('czlonek'), await last('zastepca')], ['ready', 'unearned']);
    await beast('adult', 50);
    assert.equal((await care('czlonek', 'play')).status, 200);
    assert.equal(await last('czlonek'), 'ready');
    assert.equal((await as('czlonek', 'POST', '/api/guild/fame-chest/claim', { week: questPeriod('weekly', monday, content).key })).status, 200);
  });

  test('a guild alone meets a wild Opiekun, and its members duel those of other guilds', async () => {
    await at(questPeriod('weekly', monday, content).startsAt + 3 * DAY + HOUR);
    await beast('young');
    await cron(clock);
    const data = await view();
    assert.deepEqual([data.week.state, data.week.other.wild, data.week.other.guild], ['on', true, null]);
    assert.equal((await as('liderka', 'POST', '/api/guild/keeper/duel', {})).data.error.code, 'no_rival', 'nobody plays in another guild here');
  });

  test('the bonus goes with an exploration: whole after a help, half without', async () => {
    await at(monday);
    await beast('adult');
    const seatOf = async (who, name) => {
      const started = await as(who, 'POST', '/api/hunts', { regionId: content.regions[0].id, minutes: 60 });
      assert.equal(started.status, 201, JSON.stringify(started.data).slice(0, 200));
      const [row] = await all("SELECT a.options FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = ? AND a.kind = 'hunt'", name);
      return JSON.parse(row.options).seat;
    };
    const { gold, xp } = rules.stages.find((stage) => stage.id === 'adult').bonus;
    assert.deepEqual([(await seatOf('liderka', 'Liderka')).gold, (await seatOf('zastepca', 'Zastępca')).xp], [gold / 2, xp / 2]);
    await beast('adult', 60);
    assert.equal((await care('czlonek', 'play')).status, 200);
    const seat = await seatOf('czlonek', 'Członek');
    assert.deepEqual([seat.gold, seat.xp, seat.keeper], [gold, xp, { gold, xp }]);
    // Told as its own, not as the technologies' or the buildings' of the guild.
    clock = monday + 2 * HOUR;
    const { system } = (await as('czlonek', 'POST', '/api/hunts/claim', {})).data.report;
    assert.ok(system.includes('Opiekun Grodu: +12% XP i +12% złota z wyprawy.'), system.join(' | '));
    assert.ok(!system.some((line) => /Technologie|Budynki/.test(line)), system.join(' | '));
  });

  test('the works of the professions end sooner, and their cards say by whom', async () => {
    await at(monday);
    await beast('adult', 60);
    await run('UPDATE characters SET level = 60, class_level = 60');
    assert.equal((await care('czlonek', 'play')).status, 200);
    const { work } = rules.stages.find((stage) => stage.id === 'adult').bonus;
    const { professions } = (await as('czlonek', 'GET', '/api/character')).data.character;
    assert.deepEqual([professions.haste, professions.keeperHaste], [work, work]);
    const started = await as('czlonek', 'POST', '/api/professions/gather', { herbs: ['comfrey'], minutes: 60 });
    assert.equal(started.status, 201, JSON.stringify(started.data).slice(0, 300));
    const { activity } = started.data.character;
    assert.deepEqual([activity.keeper, Math.round((activity.endsAt - activity.startedAt) / 60000)], [work, Math.round(60 * (1 - work))]);
  });
});
