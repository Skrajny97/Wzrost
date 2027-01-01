// The growth of the Opiekun Grodu through the API (src/server/guild-keeper.js and
// guild-keeper-cost.js, GUILD_KEEPER; the rules of its own: keeper-growth.test.js): what the
// helps and the trainings take from the members, how many of these a day has, and the gear the
// guild forges together (the author, 31.12.2026: „każda inwestycja powinna cos zabierac
// czlonkom na rzecz pozniejszych stalych bonusow”); and that a training and a large enough
// payment for the gear give what a help gives, and take none (1.01.2027: „1 A”).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { careWorth, gearCost, gearHelp, keeperEvent, keeperNeeds, keeperPieces, keeperSkill, questPeriod } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const rules = content.keeper;
// A Monday at 12:00 in Poland, a week ahead, so the same any day.
const monday = questPeriod('weekly', Date.now() + 7 * DAY, content).startsAt + 12 * HOUR;

describe('the growth of the Opiekun Grodu through the API', () => {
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

  const train = (who, skill) => as(who, 'POST', '/api/guild/keeper/train', { skill });
  const give = (who, id, amounts) => as(who, 'POST', '/api/guild/keeper/gear', { id, ...amounts });
  const goodsOf = async (name) => {
    const [row] = await all('SELECT gold, resources, herbs, minerals, materials, pantry FROM characters WHERE name = ?', name);
    return { gold: row.gold, ...Object.fromEntries(['resources', 'herbs', 'minerals', 'materials', 'pantry'].map((kind) => [kind, JSON.parse(row[kind] ?? '{}')])) };
  };
  const skillOf = (id) => rules.skills.list.find((one) => one.id === id);

  test('a help takes what its need is made of, and nothing from one who has too little', async () => {
    await here();
    await beast('young', 10);
    const before = await goodsOf('Członek');
    const data = await view('czlonek');
    const wood = keeperPieces(rules.needs.beast.find((one) => one.id === 'clean').takes, 40);
    assert.deepEqual([need(data, 'clean').cost.count, need(data, 'clean').cost.text, need(data, 'food').cost], [wood, `${wood} drewna`, null]);
    assert.equal((await care('czlonek', 'clean')).status, 200);
    assert.equal((await goodsOf('Członek')).resources.wood, before.resources.wood - wood);
    assert.equal((await care('czlonek', 'play')).status, 200);
    assert.equal((await goodsOf('Członek')).materials['material:common'], 900 - keeperPieces(rules.needs.beast.find((one) => one.id === 'play').takes, 40));
    // The simplest herb first, and of the next one what is missing.
    const herbs = keeperPieces(rules.needs.beast.find((one) => one.id === 'health').takes, 40);
    const [simple, , later] = [...content.herbs].sort((one, other) => one.level - other.level);
    await run('UPDATE characters SET herbs = ? WHERE name = ?', JSON.stringify({ [later.id]: 50, [simple.id]: 2 }), 'Członek');
    assert.equal((await care('czlonek', 'health')).status, 200);
    assert.deepEqual((await goodsOf('Członek')).herbs, { [later.id]: 50 - herbs + 2 });
    await run("UPDATE characters SET herbs = '{}' WHERE name = 'Członek'");
    const kept = (await view('czlonek')).care.left;
    const poor = await care('czlonek', 'health');
    assert.deepEqual([poor.status, poor.data.error.code, poor.data.error.message], [409, 'no_goods', `Potrzebujesz: ${herbs} ziół.`]);
    assert.equal((await view('czlonek')).care.left, kept, 'no help is lost');
  });

  test('a training takes gold and the goods of its skill, three times a day, and the level it comes to stays', async () => {
    await here();
    const claws = skillOf('claws');
    await beast('young', 80, { skills: { claws: rules.skills.cost.base - 1 } });
    const before = await goodsOf('Członek');
    const seen = (await view('czlonek')).growth;
    const ore = keeperPieces(claws.takes, 40);
    const gold = rules.skills.goldPerLevel * 40;
    assert.deepEqual([seen.left, seen.gold, seen.skills[0].cost.count, seen.skills[0].level], [rules.skills.perDay, gold, ore, 0]);
    const done = await train('czlonek', 'claws');
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    assert.equal(done.data.text, 'Cios: poziom 1!');
    assert.deepEqual([done.data.growth.left, done.data.growth.skills[0].level], [rules.skills.perDay - 1, 1]);
    const after = await goodsOf('Członek');
    assert.deepEqual([after.gold, after.resources['iron-ore']], [before.gold - gold, before.resources['iron-ore'] - ore]);
    assert.equal(done.data.care.left, rules.care.kept, 'a training takes no help');
    assert.equal((await rowOf()).state.skills.claws, rules.skills.cost.base - 1 + careWorth(3, content));
    for (let turn = 1; turn < rules.skills.perDay; turn += 1) assert.equal((await train('czlonek', 'magic')).status, 200);
    assert.equal((await train('czlonek', 'magic')).data.error.code, 'tired');
    // Everybody has trainings of their own, and new ones the next day.
    assert.equal((await train('zastepca', 'magic')).status, 200);
    const { skills } = (await rowOf()).state;
    await at(monday + DAY);
    assert.equal((await train('czlonek', 'magic')).status, 200);
    assert.ok((await rowOf()).state.skills.magic > skills.magic);
    assert.equal(keeperSkill((await rowOf()).state.skills.claws, content).level, 1);
  });

  test('two members training at one moment both count', async () => {
    await here();
    await beast('young', 80, { skills: {} });
    const both = await Promise.all([train('czlonek', 'hide'), train('zastepca', 'hide')].map((one) => one.then(({ status, data }) => [status, data.error?.code])));
    // Neither has fish: asked for, none is taken.
    assert.deepEqual(both, [[409, 'not_enough'], [409, 'not_enough']]);
    const fish = [...content.fish].sort((one, other) => one.level - other.level)[0].id;
    await run('UPDATE characters SET pantry = ?', JSON.stringify({ [fish]: 60 }));
    const now = await Promise.all([train('czlonek', 'hide'), train('zastepca', 'hide')]);
    assert.deepEqual(now.map(({ status }) => status), [200, 200]);
    assert.equal((await rowOf()).state.skills.hide, 2 * careWorth(3, content));
    for (const name of ['Członek', 'Zastępca']) assert.equal((await goodsOf(name)).pantry[fish], 60 - keeperPieces(skillOf('hide').takes, 40));
  });

  // What a member's deeds for the Opiekun count as: its row, the achievements and the card.
  const counted = async (name) => {
    const [row] = await all("SELECT c.id, COALESCE(json_extract(c.feats, '$.keeperHelps'), 0) AS feats, k.kept, k.helps, k.helped_at FROM characters c LEFT JOIN guild_keeper_cares k ON k.character_id = c.id WHERE c.name = ?", name);
    const [week] = await all('SELECT COALESCE(SUM(keeper), 0) AS n FROM guild_member_weeks WHERE character_id = ?', row.id);
    return { feats: row.feats, card: week.n, helps: row.helps ?? 0, kept: row.kept, helpedAt: row.helped_at };
  };

  test('a training counts as a help, and takes none of the five', async () => {
    await here();
    const state = await beast('adult', 80);
    const whole = rules.stages.find((one) => one.id === 'adult').bonus;
    const before = await view('czlonek');
    assert.deepEqual([before.bonus.share, before.helpers], [rules.helper.others, []]);
    // Two taps at once are two trainings, each with its gold, its help and no more.
    const both = await Promise.all([train('czlonek', 'claws'), train('czlonek', 'claws')]);
    assert.deepEqual(both.map(({ status }) => status), [200, 200]);
    assert.deepEqual(await counted('Członek'), { feats: 2, card: 2, helps: 2, kept: rules.care.kept, helpedAt: clock });
    const after = await view('czlonek');
    assert.deepEqual([after.bonus.whole.gold, after.bonus.share, after.care.left], [whole.gold, 1, rules.care.kept]);
    assert.deepEqual(after.helpers.map((one) => [one.name, one.text]), [['Członek', '2 pomoce']]);
    assert.deepEqual(after.needs.map((one) => one.value), keeperNeeds('adult', content).map((one) => state.needs[one.id]), 'it feeds and washes nobody');
    // A help after it still takes one of the five.
    assert.equal((await care('czlonek', 'play')).data.care.left, rules.care.kept - 1);
    assert.equal((await train('czlonek', 'claws')).data.care.left, rules.care.kept - 1);
    assert.equal((await counted('Członek')).feats, 4);
  });

  test('a payment for the gear counts as a help once it is large enough, and one of them a day', async () => {
    await here();
    await beast('adult', 80);
    await run('UPDATE characters SET gold = 1000000');
    const least = gearHelp(40, content);
    assert.deepEqual(least, { gold: rules.skills.goldPerLevel * 40, resource: keeperPieces(rules.needs.beast.find((one) => one.id === 'clean').takes, 40) });
    const [plate] = (await view('czlonek')).growth.gear;
    assert.equal(plate.helps, `Raz dziennie wpłata co najmniej 4000 złota albo ${least.resource} rudy żelaza liczy się jak pomoc.`);
    // A few coins are welcome, but no help.
    assert.equal((await give('czlonek', 'plate', { gold: least.gold - 1, resource: least.resource - 1 })).status, 200);
    assert.deepEqual([(await counted('Członek')).feats, (await view('czlonek')).bonus.share], [0, rules.helper.others]);
    const paid = await give('czlonek', 'plate', { gold: least.gold });
    assert.deepEqual([paid.data.bonus.share, paid.data.care.left], [1, rules.care.kept]);
    assert.deepEqual(await counted('Członek'), { feats: 1, card: 1, helps: 1, kept: rules.care.kept, helpedAt: clock });
    // The next the same day gives the same, and is not counted; the goods are as good as gold.
    await at(clock + HOUR);
    const two = await Promise.all([give('czlonek', 'caps', { resource: least.resource }), give('czlonek', 'collar', { gold: least.gold })]);
    assert.ok(two.every(({ status }) => status === 200 || status === 409), JSON.stringify(two.map(({ status }) => status)));
    assert.deepEqual(await counted('Członek'), { feats: 1, card: 1, helps: 1, kept: rules.care.kept, helpedAt: clock });
    // Another member has a day of its own, and everybody a new one tomorrow.
    assert.equal((await give('zastepca', 'collar', { resource: least.resource })).status, 200);
    assert.equal((await counted('Zastępca')).feats, 1);
    await at(clock + DAY);
    assert.equal((await give('czlonek', 'plate', { gold: least.gold })).status, 200);
    assert.deepEqual([(await counted('Członek')).feats, (await counted('Członek')).helps], [2, 2]);
  });

  test('who trains or pays has the loot of the night, the chest of the Sunday and half of the toll', async () => {
    await here();
    await beast('adult', 90);
    await run('UPDATE characters SET gold = 1000000');
    assert.equal((await train('czlonek', 'claws')).status, 200);
    assert.equal((await give('zastepca', 'plate', { gold: gearHelp(40, content).gold })).status, 200);
    const night = questPeriod('weekly', monday, content).startsAt + rules.night.hour * HOUR;
    await at(night);
    await cron(clock);
    assert.deepEqual((await all('SELECT c.name FROM guild_keeper_loot l JOIN characters c ON c.id = l.character_id ORDER BY c.name')).map((one) => one.name), ['Członek', 'Zastępca']);
    // The toll of a rage that day: half for both, the whole for the one who did nothing.
    const gold = async (name) => (await goodsOf(name)).gold;
    await run('UPDATE characters SET gold = 1000000');
    await beast('adult', 90, { needs: { food: 0, play: 90, clean: 90, health: 90 }, hungryAt: clock - rules.rage.hours * HOUR });
    await run('UPDATE guild_keepers SET due_at = ?', clock);
    await run('UPDATE guild_members SET joined_at = 1');
    await cron(clock + 60000);
    const whole = 1000000 * rules.rage.toll;
    assert.deepEqual([await gold('Liderka'), await gold('Członek'), await gold('Zastępca')], [1000000 - whole, 1000000 - whole / 2, 1000000 - whole / 2]);
    // The Sunday's fight against a wild one: a chest for both.
    await beast('adult', 100);
    const week = questPeriod('weekly', monday, content);
    await at(week.startsAt + 3 * DAY);
    await cron(clock);
    const [fight] = await all('SELECT ends_at FROM guild_keeper_fights');
    await beast('adult', 100);
    await at(fight.ends_at);
    await cron(clock);
    await cron(clock + 60000);
    assert.deepEqual((await all('SELECT c.name FROM guild_keeper_chests k JOIN characters c ON c.id = k.character_id ORDER BY c.name')).map((one) => one.name), ['Członek', 'Zastępca']);
  });

  test('an egg learns nothing, nor does one that knows it all, and without the gold there is no training', async () => {
    await here();
    await view();
    assert.equal((await train('czlonek', 'claws')).data.error.code, 'unhatched');
    assert.equal((await train('czlonek', 'nic')).data.error.code, 'invalid_skill');
    await beast('young', 80, { skills: { claws: 1e6 } });
    assert.equal((await train('czlonek', 'claws')).data.error.code, 'full');
    await run("UPDATE characters SET gold = 3 WHERE name = 'Członek'");
    const poor = await train('czlonek', 'magic');
    assert.deepEqual([poor.data.error.code, (await goodsOf('Członek')).minerals.quartz], ['not_enough', 900]);
  });

  test('the gear: everybody gives as much as they like up to what the rank takes, the last of it brings the rank, and it stays with the guild', async () => {
    await here();
    await beast('adult', 90);
    const cost = gearCost(0, content);
    await run('UPDATE characters SET gold = ?', cost.gold);
    const first = await give('czlonek', 'plate', { gold: 1000, resource: 100 });
    assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 300));
    const plate = first.data.growth.gear.find((one) => one.id === 'plate');
    assert.deepEqual([plate.rank, plate.next.gold.given, plate.next.resource.given], [0, 1000, 100]);
    assert.deepEqual([(await goodsOf('Członek')).gold, (await goodsOf('Członek')).resources['iron-ore']], [cost.gold - 1000, 4900]);
    assert.equal((await give('czlonek', 'plate', {})).data.error.code, 'nothing');
    assert.equal((await give('czlonek', 'plate', { gold: -5 })).data.error.code, 'invalid_amount');
    assert.equal((await give('czlonek', 'zbroja', { gold: 5 })).data.error.code, 'invalid_piece');
    assert.equal((await give('zastepca', 'plate', { gold: cost.gold })).data.error.code, 'too_much');
    assert.equal((await give('zastepca', 'plate', { gold: cost.gold - 1000 })).status, 200);
    const risen = await give('liderka', 'plate', { resource: cost.resource - 100 });
    assert.equal(risen.data.text, 'Pancerz: 1. ranga!');
    const { growth } = risen.data;
    assert.deepEqual([growth.gear[0].rank, growth.gear[0].next.gold.given], [1, 0]);
    assert.ok(growth.percent > 0);
    assert.equal((await all("SELECT COUNT(*) AS n FROM chat_messages WHERE chronicle LIKE '%keeperGear%'"))[0].n, 1, 'told in the Kronika once');
    // Another one takes its place: what the guild has forged stays, and half of the levels this
    // one learnt pass on, though the egg cannot train yet.
    await beast('elder', 90, { skills: { claws: 640 } });
    const gone = await as('liderka', 'POST', '/api/guild/keeper/next', {});
    assert.equal(gone.status, 200, JSON.stringify(gone.data).slice(0, 300));
    assert.deepEqual([gone.data.growth.egg, gone.data.growth.gear[0].rank, gone.data.growth.skills[0].level], [true, 1, 2]);
    assert.ok(gone.data.growth.skills.slice(1).every((one) => one.level === 0));
  });
});
