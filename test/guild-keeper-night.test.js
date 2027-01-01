// The Nocna straż of the Opiekun Grodu through the API (src/server/guild-keeper-night.js,
// GUILD_KEEPER; the rules of its own: keeper-night.test.js): every evening but Sunday's, once
// for each guild; nobody on guard with an egg or in a rage; loot for those who helped that day,
// taken once; the record in the guild's Kronika; and the best guilds of the week on Sunday.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { keeperEvent, keeperNeeds, questPeriod } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';
import { keeperNotices } from '../src/server/guild-keeper.js';
import { lastKeeperNight } from '../src/server/guild-keeper-night.js';
import { readFeatures } from '../src/server/features.js';
import { runInLanguage } from '../src/server/i18n.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const rules = content.keeper;
const english = JSON.parse(readFileSync(new URL('../data/en/keeper.json', import.meta.url), 'utf8'));
// A Monday at 12:00 in Poland, a week ahead, so the same any day.
const monday = questPeriod('weekly', Date.now() + 7 * DAY, content).startsAt + 12 * HOUR;

describe('the Nocna straż through the API', () => {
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
  // The night of the day `days` after Monday, by the Polish clock.
  const night = (days) => questPeriod('weekly', monday, content).startsAt + days * DAY + rules.night.hour * HOUR;
  const nights = () => all('SELECT * FROM guild_keeper_nights ORDER BY night');
  const lootOf = (name) => all('SELECT l.* FROM guild_keeper_loot l JOIN characters c ON c.id = l.character_id WHERE c.name = ? ORDER BY l.night', name);
  const purse = async (name) => (await all('SELECT gold, time_points, materials, potions FROM characters WHERE name = ?', name))[0];
  const feat = async (name, key) => (await all('SELECT COALESCE(json_extract(feats, ?), 0) AS n FROM characters WHERE name = ?', `$.${key}`, name))[0].n;

  test('at nine in the evening it drives the waves back, once, and those who helped that day have loot', async () => {
    await beast('adult', 90);
    assert.equal((await care('czlonek', 'play')).status, 200);
    let data = await view('czlonek');
    assert.deepEqual([data.night.at, data.night.guards, data.night.last, data.night.loot, data.night.record], [night(0), true, null, null, null]);
    assert.ok(data.night.strength > 90 && data.night.strength <= 100);
    await at(night(0) - 60000);
    await cron(clock);
    assert.equal((await nights()).length, 0);
    await at(night(0));
    await cron(clock);
    await cron(clock + 60000);
    const [row, ...others] = await nights();
    assert.equal(others.length, 0);
    assert.ok(row.waves > 5, `${row.waves} waves`);
    // Nobody has named it yet, so each of its readers knows it by its kind's name in their own
    // language.
    const { kind } = (await rowOf()).state;
    readFeatures({ GUILD_KEEPER: 'on', GUILD_BOARD: 'on', ENGLISH: 'on' });
    const base = await db();
    const guard = async (lang) => (await runInLanguage(lang, () => lastKeeperNight(base, row.guild_id))).guard.name;
    assert.deepEqual([JSON.parse(row.result).name, await guard('pl'), await guard('en')], [null, rules.kinds.find((one) => one.id === kind).name, english.kinds[kind].name]);
    // Loot for who helped, and for nobody else.
    assert.deepEqual([(await lootOf('Członek')).length, (await lootOf('Liderka')).length], [1, 0]);
    data = await view('czlonek');
    assert.deepEqual([data.night.at, data.night.last.waves, data.night.last.record, data.night.record.waves, data.night.loot], [null, row.waves, true, row.waves, { nights: 1, waves: row.waves }]);
    assert.deepEqual(data.night.ranking.map((one) => [one.place, one.name, one.waves, one.own]), [[1, 'Jajeczna', row.waves, true]]);
    assert.equal((await view('liderka')).night.loot, null);
    // To watch: every wave with its land and its creatures.
    const watch = (await as('liderka', 'GET', '/api/guild/keeper/night')).data.night;
    assert.deepEqual([watch.waves, watch.record, watch.fights.length], [row.waves, true, row.waves + 1]);
    for (const wave of watch.fights) assert.ok(wave.area && wave.foes.every((foe) => content.monstersById[foe]) && wave.blows.length > 0);
    assert.equal(watch.fights.at(-1).blows.at(-1).left, 0);
    // The loot is taken once.
    const before = await purse('Członek');
    const taken = await as('czlonek', 'POST', '/api/guild/keeper/loot');
    assert.equal(taken.status, 200);
    const after = await purse('Członek');
    assert.equal(after.gold - before.gold, rules.night.loot.goldPerLevel * 40 * row.waves);
    assert.equal(after.time_points - before.time_points, rules.night.loot.timePoints * row.waves);
    const pieces = (one) => Object.values(JSON.parse(one.materials ?? '{}')).reduce((sum, count) => sum + count, 0);
    assert.equal(pieces(after) - pieces(before), Math.floor(row.waves / rules.night.loot.perMaterial));
    assert.match(taken.data.text, /^Łupy z nocy: /);
    assert.equal(taken.data.night.loot, null);
    assert.equal((await as('czlonek', 'POST', '/api/guild/keeper/loot')).data.error.code, 'no_loot');
    // A night for its achievements, once.
    assert.deepEqual([await feat('Członek', 'keeperNights'), await feat('Liderka', 'keeperNights')], [1, 0]);
    // A record told in the Kronika.
    const lines = (await as('czlonek', 'GET', '/api/guild/chronicle')).data.lines.map((line) => line.text);
    assert.ok(lines.some((line) => /^Nocna straż: .+ odpiera \d+ (fal|fale|fala)\. To nowy rekord gildii!$/.test(line)), lines.join(' | '));
  });

  test('nobody stands guard with an egg or in a rage, and no evening comes on Sunday', async () => {
    await view();
    let data = await view();
    assert.deepEqual([data.night.guards, data.night.strength], [false, null]);
    await at(night(0));
    await cron(clock);
    assert.deepEqual((await nights()).map((one) => [one.waves, one.result]), [[0, null]]);
    assert.equal((await as('liderka', 'GET', '/api/guild/keeper/night')).data.error.code, 'no_night');
    // In a rage neither.
    await at(night(1) - HOUR);
    await beast('young', 0, { hungryAt: clock - 30 * HOUR, rageAt: clock - 2 * HOUR });
    await at(night(1));
    await cron(clock);
    assert.deepEqual((await nights()).map((one) => one.waves), [0, 0]);
    // Sunday: the other guild's Opiekun instead.
    await at(night(6) - 6 * HOUR);
    await beast('young');
    data = await view();
    assert.deepEqual([data.night.at, data.night.sunday], [null, true]);
    await at(night(6) + HOUR);
    await cron(clock);
    assert.equal((await nights()).filter((one) => one.waves > 0).length, 0);
  });

  test('a record is told only when it is beaten, and what was not taken for a week is gone', async () => {
    await at(night(0) - HOUR);
    await beast('elder', 90);
    assert.equal((await care('liderka', 'play')).status, 200);
    await at(night(0));
    await cron(clock);
    const [first] = await nights();
    await at(night(1) - HOUR);
    await beast('baby', 90);
    assert.equal((await care('liderka', 'play')).status, 200);
    await at(night(1));
    await cron(clock);
    const second = (await nights())[1];
    assert.ok(second.waves < first.waves);
    const data = await view();
    assert.deepEqual([data.night.record.waves, data.night.last.waves, data.night.last.record], [first.waves, second.waves, false]);
    assert.deepEqual(data.night.loot, { nights: 2, waves: first.waves + second.waves });
    assert.deepEqual(data.night.ranking.map((one) => one.waves), [first.waves]);
    const told = (await as('liderka', 'GET', '/api/guild/chronicle')).data.lines.filter((line) => /rekord gildii/.test(line.text));
    assert.equal(told.length, 1);
    await at(night(0) + rules.night.loot.keptDays * DAY + HOUR);
    assert.deepEqual((await view()).night.loot, { nights: 1, waves: second.waves });
  });

  test('its dot is lit while loot waits, and the phones of those who helped hear of it', async () => {
    await beast('adult', 90);
    await care('czlonek', 'play');
    await at(night(0));
    await cron(clock);
    // Nothing else calls: all its needs full and no adventure in this window.
    const calm = Array.from({ length: 200 }, (_, turn) => `calm${turn}`).find((seed) => !keeperEvent({ seed, stage: 'adult' }, clock, questPeriod('daily', clock, content).startsAt, content));
    await beast('adult', 100, { seed: calm });
    const dot = async (who) => (await as(who, 'GET', '/api/guild/todo')).data.todo.keeper;
    assert.deepEqual([await dot('czlonek'), await dot('liderka')], [true, false]);
    const user = (await all("SELECT user_id FROM characters WHERE name = 'Członek'"))[0].user_id;
    await run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ('https://x/1', ?, 'p', 'a', 0)", user);
    readFeatures({ GUILD_KEEPER: 'on', GUILD_BOARD: 'on' });
    const notices = await keeperNotices(await db(), clock - 60000, clock + 60000);
    assert.deepEqual([...notices.keys()], [user]);
    const [notice] = notices.get(user);
    assert.deepEqual([notice.title, notice.url], ['Łupy z Nocnej straży', '#/gildia/keeper']);
    assert.match(notice.body, /odpiera dziś \d+ fal/);
  });

  test('the leader lets the ancient one go: a new egg, the old one on guard with its whole bonus, then its gift and a wave every night', async () => {
    const letGo = (who) => as(who, 'POST', '/api/guild/keeper/next', {});
    await beast('adult');
    assert.equal((await letGo('liderka')).data.error.code, 'not_old');
    const { kind } = await beast('elder', 100, { growth: 12 * DAY, path: { strength: 30, stamina: 0, wisdom: 0 } });
    await run("UPDATE guild_keepers SET name = 'Grzmotek'");
    let data = await view('czlonek');
    assert.deepEqual([data.next, data.keeper.growth, data.raised.length], [null, null, 0]);
    assert.equal((await letGo('czlonek')).data.error.code, 'not_leader');
    assert.ok((await view('zastepca')).next.gift.length > 5);
    const gone = await letGo('zastepca');
    assert.equal(gone.status, 200);
    assert.deepEqual([gone.data.keeper.stage, gone.data.old.name, gone.data.old.art, gone.data.next], ['egg', 'Grzmotek', `${kind}-elder`, null]);
    assert.notEqual((await rowOf()).state.kind, kind);
    assert.equal((await letGo('liderka')).data.error.code, 'not_old');
    // Its whole bonus still, by the care for the egg, and it stands guard.
    data = await view();
    assert.deepEqual([data.bonus.whole, data.night.guards, data.keeper.name], [rules.stages.at(-1).bonus, true, rules.texts.egg]);
    await run("UPDATE guild_keepers SET state = json_set(state, '$.needs.warm', 40)");
    assert.equal((await care('czlonek', 'warm')).status, 200);
    await at(night(0));
    await cron(clock);
    const [first] = await nights();
    assert.deepEqual([JSON.parse(first.result).name, JSON.parse(first.result).stage], ['Grzmotek', 'elder']);
    // The phones hear who stood, and nothing of who is in the egg.
    await run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) SELECT 'https://x/1', user_id, 'p', 'a', 0 FROM characters WHERE name = 'Członek'");
    readFeatures({ GUILD_KEEPER: 'on', GUILD_BOARD: 'on' });
    const [[notice]] = [...(await keeperNotices(await db(), clock - 60000, clock + 60000)).values()];
    assert.match(notice.body, /^Grzmotek odpiera dziś/);
    // The young one grown: the old one goes, its gift stays, and it comes back at night.
    await at(night(1) - 2 * HOUR);
    const row = await rowOf();
    const young = { ...row.state, stage: 'young', at: clock - HOUR, stageAt: clock - HOUR, needs: { food: 100, play: 100, clean: 100, health: 100 }, growth: (rules.stages.find((one) => one.id === 'young').hours - 0.5) * HOUR, hungryAt: null, rageAt: null };
    await run('UPDATE guild_keepers SET state = ?, due_at = ?', JSON.stringify(young), clock - 1);
    // Raised, for the achievements, by those a week in the guild at least.
    await run("UPDATE guild_members SET joined_at = CASE WHEN character_id = (SELECT id FROM characters WHERE name = 'Członek') THEN ? ELSE ? END", clock - 8 * DAY, clock - DAY);
    await cron(clock);
    await cron(clock + 60000);
    assert.deepEqual([await feat('Członek', 'keeperRaised'), await feat('Liderka', 'keeperRaised')], [1, 0]);
    data = await view();
    assert.deepEqual([data.keeper.stage, data.old, data.raised.map((one) => [one.name, one.art])], ['adult', null, [['Grzmotek', `${kind}-elder`]]]);
    const lines = (await as('czlonek', 'GET', '/api/guild/chronicle')).data.lines.map((line) => line.text);
    const gift = rules.kinds.find((one) => one.id === kind).gift;
    assert.ok(lines.some((line) => line.startsWith(`Grzmotek odchodzi z grodu i zostawia Wam Dar: ${gift.name}.`)), lines.join(' | '));
    await at(night(1));
    await cron(clock);
    const watch = (await as('liderka', 'GET', '/api/guild/keeper/night')).data.night;
    assert.deepEqual([watch.raised.map((one) => one.name), watch.fights.at(-1).by, watch.waves], [['Grzmotek'], 0, watch.fights.length]);
  });

  test('on Sunday evening the best guilds of the week have their Sława', async () => {
    await beast('adult');
    await at(night(0));
    await cron(clock);
    const sunday = questPeriod('weekly', monday, content).startsAt + 6 * DAY + rules.week.ending.hour * HOUR;
    await at(sunday - 60000);
    await cron(clock);
    assert.equal((await all('SELECT * FROM guild_keeper_places')).length, 0);
    await at(sunday);
    await cron(clock);
    await cron(clock + 60000);
    const [place, ...rest] = await all('SELECT * FROM guild_keeper_places');
    assert.deepEqual([rest.length, place.place, place.fame], [0, 1, rules.night.places[0]]);
    const lines = (await as('czlonek', 'GET', '/api/guild/chronicle')).data.lines.map((line) => line.text);
    assert.ok(lines.some((line) => line.startsWith(`Nocna straż: 1. miejsce w tym tygodniu i ${rules.night.places[0]} Sławy dla gildii.`)), lines.join(' | '));
    const ranking = (await as('czlonek', 'GET', '/api/ranking/guilds?period=week')).data;
    assert.ok(JSON.stringify(ranking).includes('najlepszą Nocną strażą'), 'the ranking tells of it');
    // Its Sława of the week: of the place and of the Sunday's fight.
    const [{ fame }] = await all('SELECT fame FROM guild_keeper_results');
    assert.equal(ranking.rows.find((one) => one.name === 'Jajeczna').fame, rules.night.places[0] + fame);
  });
});
