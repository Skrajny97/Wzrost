// The sieges going on as the Opiekun Grodu takes their place (closeSieges in
// src/server/guild-siege.js; the author, 1.01.2027: „A można po prostu te trwające Oblężenia
// zamknąć jakoś tak bez strat?”): played with the sieges on, then ended with the module
// turned on, as a release does it. Each ends once, whoever comes first, with the turn going on
// as its last: the Sława in the guild's week, the chests of those who fought, a line in each
// guild's Kronika. One nobody fought in goes to its defenders, one not begun to nobody, and no
// new ones are drawn.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { siegeChest, siegeRewards, siegeWeek } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { linesOf } from './helpers/how-lines.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const { siege: rules } = content.guilds;
const TURN = rules.turnHours * HOUR;
// A week ahead, so the same any day; the sieges of its second part began on Thursday.
const week = siegeWeek(Date.now() + 7 * DAY, content);
const thursday = week.phases[1].startsAt;
// Friday, 17:00: ten of its eighteen turns are over and the eleventh goes on.
const friday = thursday + DAY + 17 * HOUR;

describe('the sieges as the Opiekun comes', () => {
  const { server, call, db, signUp, turn } = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on' });
  const cookies = {};
  const ids = {};
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const first = async (sql, ...binds) => (await all(sql, ...binds))[0] ?? null;
  const as = (login, method, path, body, now) => call(method, path, { cookie: cookies[login], body, now });
  const cron = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  const release = () => turn({ GUILD_KEEPER: 'on', GUILD_BET: 'on' });

  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'male' }, now: week.startsAt - DAY });
    await run('UPDATE characters SET level = 150, gold = 5000 WHERE name = ?', name);
    await run('UPDATE sessions SET expires_at = ?', week.startsAt + 60 * DAY);
    ids[login] = (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  }

  // Two guilds of two, and their sieges of the week, drawn on Monday.
  beforeEach(async () => {
    await turn({});
    for (const [login, name] of [['alfa', 'Alfa'], ['adam', 'Adam'], ['beta', 'Beta'], ['bruno', 'Bruno']]) await player(login, name);
    for (const [leader, member, name, tag] of [['alfa', 'adam', 'Gontyna', 'GT'], ['beta', 'bruno', 'Wilcza Wataha', 'WW']]) {
      assert.equal((await as(leader, 'POST', '/api/guild/found', { name, tag }, week.startsAt - DAY)).status, 200);
      await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT ?, guild_id, 'member', 2 FROM guild_members WHERE character_id = ?", ids[member], ids[leader]);
    }
    await cron(week.startsAt + 600000);
  });

  const second = () => first('SELECT * FROM guild_sieges WHERE starts_at = ?', thursday);
  const purse = async (login) => first('SELECT gold, system_points FROM characters WHERE id = ?', ids[login]);
  const lines = async (login, now) => (await as(login, 'GET', '/api/guild/chronicle', undefined, now)).data.lines.map((line) => line.text).filter((text) => text.startsWith('Oblężenie'));
  const fameOf = async (tag, now) => (await as('alfa', 'GET', '/api/ranking/guilds?period=week', undefined, now)).data.rows.find((one) => one.tag === tag)?.fame ?? 0;

  test('one going on ends at once, with the orders of its turn, and everything it has brought is given once', async () => {
    await cron(friday - 2 * HOUR);
    const before = await second();
    assert.deepEqual([before.ended_at, before.turn, before.turns], [null, 9, 18]);
    // The walls have fallen, and both sides give their orders in the yard.
    const [walls, yard] = rules.rings;
    await run('UPDATE guild_sieges SET ring = 2, sections = ? WHERE id = ?', JSON.stringify(Object.fromEntries(rules.sections.map(({ id }) => [id, walls.sections.includes(id) ? 0 : 100]))), before.id);
    const attackers = before.attacker_tag === 'GT' ? ['alfa', 'adam'] : ['beta', 'bruno'];
    const defenders = before.attacker_tag === 'GT' ? ['beta', 'bruno'] : ['alfa', 'adam'];
    const order = (login, side, section, way) => as(login, 'POST', '/api/guild/siege/order', { side, section, way }, friday - HOUR + 60000);
    assert.equal((await order(attackers[0], 'attack', yard.sections[0], rules.ways.attack[0].id)).status, 200);
    assert.equal((await order(defenders[0], 'defend', yard.sections[1], rules.ways.defend[0].id)).status, 200);
    const fame = { GT: await fameOf('GT', friday), WW: await fameOf('WW', friday) };
    await run('UPDATE characters SET gold = 5000, system_points = 0');

    await release();
    // The cron twice at once, and a look at the guild.
    await Promise.all([cron(friday), cron(friday), as('alfa', 'GET', '/api/guild', undefined, friday)]);
    await cron(friday + 60000);
    const after = await second();
    assert.deepEqual([after.result, after.rings_taken, after.turn, after.ended_at], ['held', 1, 11, friday]);
    // The turn going on counted, with its two orders.
    const [last] = await all('SELECT results FROM guild_siege_turns WHERE siege_id = ? AND turn = 11', after.id);
    assert.equal(JSON.parse(last.results).rows.filter((one) => one.attack > 0 || one.defence > 0).length, 2);
    // A chest a ring for who gave an order, and nothing for who did not.
    const rewards = siegeRewards(1, content);
    const paid = async (login) => Object.values(await purse(login));
    const chest = (count) => { const { gold, systemPoints } = siegeChest(150, count, content); return [5000 + gold, systemPoints]; };
    assert.deepEqual([await paid(attackers[0]), await paid(attackers[1])], [chest(rewards.attack.chests), [5000, 0]]);
    assert.deepEqual([await paid(defenders[0]), await paid(defenders[1])], [chest(rewards.defend.chests), [5000, 0]]);
    // The Sława of the week, and how it ended in each guild's Kronika, in the sieges' own words.
    const [won, held] = [rewards.attack.fame, rewards.defend.fame];
    assert.deepEqual([(await fameOf(before.attacker_tag, friday + 60000)) - fame[before.attacker_tag], (await fameOf(before.defender_tag, friday + 60000)) - fame[before.defender_tag]], [won, held]);
    const names = { GT: 'Gontyna [GT]', WW: 'Wilcza Wataha [WW]' };
    assert.deepEqual(await lines(attackers[0], friday + 60000), [`Oblężenie skończone. Gród gildii ${names[before.defender_tag]} się obronił. Zdobyte pierścienie: 1 z 3. Twoja gildia zgarnia ${won} Sławy.`]);
    assert.deepEqual(await lines(defenders[0], friday + 60000), [`Oblężenie skończone. Wasz gród się obronił. Utrzymane pierścienie: 2 z 3. Twoja gildia zgarnia ${held} Sławy.`]);
    // The siege's page is gone; on Monday the week is written down with its Sława, and no new sieges come.
    assert.equal((await as('alfa', 'GET', '/api/guild/siege', undefined, friday + 60000)).status, 404);
    const count = (await first('SELECT COUNT(*) AS n FROM guild_sieges')).n;
    await cron(week.endsAt);
    await cron(week.endsAt + 60000);
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_sieges')).n, count);
    const written = await first('SELECT points FROM guild_fame WHERE week = ? AND guild_id = ?', week.key, before.attacker_id);
    assert.equal(written.points, fame[before.attacker_tag] + won);
  });

  test('one at the Sala Narad has its last duel, one nobody fought in goes to its defenders', async () => {
    await cron(friday - HOUR);
    const { id, attacker_id: attacker, defender_id: defender } = await second();
    // A first look at the guild is enough.
    await run('UPDATE guild_sieges SET ring = 3 WHERE id = ?', id);
    await release();
    assert.equal((await as('beta', 'GET', '/api/guild', undefined, friday)).status, 200);
    const hall = await second();
    assert.equal(hall.ended_at, friday);
    const [duel] = await all('SELECT results FROM guild_siege_turns WHERE siege_id = ? AND turn = ?', id, hall.turn);
    const { taken, score } = JSON.parse(duel.results).hall;
    assert.equal(taken, score.attack > score.defend);
    assert.deepEqual([hall.result, hall.rings_taken], taken ? ['taken', 3] : ['held', 2]);
    const fames = Object.fromEntries((await all('SELECT guild_id, fame FROM guild_siege_results WHERE siege_id = ?', id)).map((one) => [one.guild_id, one.fame]));
    assert.equal(fames[attacker] + fames[defender], rules.rewards.fame.reduce((sum, one) => sum + one, 0));
    // The week's first siege ended on Wednesday night, as always, with nothing done by anybody.
    const [idle] = await all('SELECT * FROM guild_sieges WHERE starts_at = ?', week.phases[0].startsAt);
    assert.deepEqual([idle.result, idle.rings_taken, idle.turn], ['held', 0, 18]);
  });

  test('one whose rival is gone ends with nothing, as it always did, and the Kronika opens', async () => {
    await cron(friday - HOUR);
    const { attacker_id: attacker, attacker_tag: tag } = await second();
    await run('DELETE FROM guild_members WHERE guild_id = ?', attacker);
    await run('UPDATE characters SET gold = 5000, system_points = 0');
    await release();
    await cron(friday);
    const gone = await second();
    assert.deepEqual([gone.result, gone.ended_at, gone.turn], ['void', friday, 11]);
    const left = tag === 'GT' ? 'beta' : 'alfa';
    assert.deepEqual(Object.values(await purse(left)), [5000, 0]);
    assert.deepEqual(await lines(left, friday), []);
  });

  test("the Opiekun and the bet with the Czart stand in the sieges' place: on the board, among the dots, in the Ranking and the FAQ", async () => {
    const get = async (path) => (await as('alfa', 'GET', path, undefined, friday)).data;
    const seen = async () => {
      const { guildBoard } = await get('/api/content');
      const { todo } = await get('/api/guild/todo');
      const { how } = (await get('/api/ranking/guilds?period=week')).texts;
      const { entries } = await get('/api/faq');
      const told = (texts) => [/Oblęż/, /Opiekun/, /Czart/].map((word) => texts.some((text) => word.test(text)));
      return {
        parts: ['siege', 'keeper'].filter((part) => guildBoard.places.some(({ parts }) => parts.includes(part))),
        shrine: guildBoard.places.find((place) => place.id === 'shrine').line,
        dots: ['keeper', 'bet'].filter((dot) => dot in todo),
        ranking: told(linesOf(how)),
        faq: told(entries.map((entry) => entry.question)),
      };
    };
    assert.deepEqual(await seen(), { parts: ['siege'], shrine: 'Patron tygodnia i głosowanie', dots: [], ranking: [true, false, false], faq: [false, false, false] });
    await release();
    assert.deepEqual(await seen(), { parts: ['keeper'], shrine: 'Patron tygodnia i Czart', dots: ['keeper', 'bet'], ranking: [false, true, true], faq: [false, true, true] });
    // On a Friday there is an egg to warm, and only the vote for the first contract.
    await cron(friday);
    assert.equal((await get('/api/guild/keeper')).keeper.stage, 'egg');
    const { bet, vote } = await get('/api/guild/bet');
    assert.deepEqual([bet.state, vote.offers.length], ['none', 3]);
  });

  test('on a Tuesday the one of the days to come is closed before it begins, for nobody', async () => {
    const tuesday = week.startsAt + DAY + 17 * HOUR;
    await cron(tuesday - HOUR);
    await release();
    await cron(tuesday);
    const [going, coming] = await all('SELECT * FROM guild_sieges ORDER BY starts_at');
    assert.deepEqual([going.result, going.ended_at, going.turn], ['held', tuesday, 11]);
    assert.deepEqual([coming.result, coming.ended_at, coming.turn], ['void', tuesday, 0]);
    assert.deepEqual((await all('SELECT siege_id FROM guild_siege_results')).map((one) => one.siege_id), [going.id, going.id]);
  });
});
