// The Brama Wypraw with teams, roles and a leader (GUILD_TEAMS;
// src/server/guild-teams.js; DECISIONS.md, „Mapa za Bramą: drużyny z rolami,
// dowódcą i własną wyprawą”) through the API: who may join and who leads; the
// trips, by the leader's sign and by themselves; the common boss of Sunday;
// many taps at once; who leaves in the middle of a trip; and the start on
// every day of a week, with the fives of the Mapa there were.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { questPeriod, teamsOn, teamTrip, withTeamWords } from '../src/engine/index.js';
import { content as gameContent } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { getFiveTrip, getGuildMap, settleMaps, sitDown } from '../src/server/guild-map.js';
import { content } from './helpers/content.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const rules = content.guilds.map;
// The words since any classes make a team (29.12.2026).
const { texts } = teamsOn('2027-01-11', content).guilds.map.teams;
const MAPA = { GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', SETTLEMENT: 'on', EVOLUTIONS: 'on', THIRD_EVOLUTION: 'on' };
const FLAGS = { ...MAPA, GUILD_TEAMS: 'on' };
const TAPS = [['POST', '/api/guild/team/found'], ['POST', '/api/guild/team/ask'], ['POST', '/api/guild/team/withdraw'], ['POST', '/api/guild/team/answer'], ['POST', '/api/guild/team/dismiss'], ['POST', '/api/guild/team/leave'], ['POST', '/api/guild/team/go'], ['GET', '/api/guild/team/chance'], ['GET', '/api/guild/team/trips']];

describe('the words of the teams', () => {
  test("lie over the Mapa's, each at a place there is", () => {
    const guilds = withTeamWords(content.guilds);
    for (const [path, text] of Object.entries(rules.teams.words)) {
      const found = path.split('.').reduce((value, key) => (Array.isArray(value) ? value.find((one, index) => String(index) === key || one?.id === key) : value?.[key]), guilds);
      assert.equal(found, text, path);
    }
  });
});

describe('without their flag', () => {
  const { call, signUp } = useServer(MAPA);
  test('the teams are not there, and nothing of them is in what the page gets', async () => {
    const { cookie } = await signUp('zwiadowca');
    await call('POST', '/api/character', { cookie, body: { name: 'Zwiadowca', classId: 'warrior', appearance: 'male' } });
    for (const [method, path] of TAPS) assert.equal((await call(method, path, { cookie, ...(method === 'POST' && { body: {} }) })).status, 404, path);
    const { data } = await call('GET', '/api/content', { cookie });
    assert.equal(data.guildMap, true);
    assert.ok(!('guildTeams' in data));
    const said = JSON.stringify(data);
    for (const text of [texts.find.title, texts.found.button, rules.teams.words['board.places.gate.line']]) assert.ok(!said.includes(text), text);
    const lines = data.tutorial.lines.map((line) => line.id);
    assert.deepEqual([lines.includes('guild-map'), lines.includes('guild-teams')], [true, false]);
  });
});

describe('the teams through the API', () => {
  const { server, call, db, signUp } = useServer({ ...FLAGS, TEST_CLOCK: 'on' });
  const cookies = {};
  const week = '2027-01-11';
  const monday = questPeriod('weekly', Date.UTC(2027, 0, 12, 12), content).startsAt;
  const at = (day, hour, minute = 0) => monday + day * DAY + hour * HOUR + minute * 60000;
  let now = at(0, 9);
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const rows = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body, now });
  const cron = (when = now) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(when) });
  const ok = ({ status, data }) => {
    assert.ok(status < 300, JSON.stringify(data).slice(0, 400));
    return data;
  };
  const view = async (login) => ok(await as(login, 'GET', '/api/guild/map'));
  const tap = (login, name, body = {}) => as(login, 'POST', `/api/guild/team/${name}`, body);
  const codeOf = ({ data }) => data.error?.code ?? null;
  const said = ({ data }) => data.error?.message ?? null;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const PEOPLE = { ada: ['Ada', 'warrior'], borys: ['Borys', 'cleric'], cela: ['Cela', 'mage'], dobek: ['Dobek', 'archer'], ewa: ['Ewa', 'shadow'], franek: ['Franek', 'cleric'], gaja: ['Gaja', 'warrior'] };
  async function player(login, level = 40) {
    const [name, classId] = PEOPLE[login];
    ({ cookie: cookies[login] } = await signUp(login));
    ok(await as(login, 'POST', '/api/character', { name, classId, appearance: 'female' }));
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 5000, created_at = ?, seen_at = ? WHERE name = ?', level, level, monday - 30 * DAY, now, name);
  }
  // In the guild without its invitation: only the first of each test asks.
  async function member(login, level) {
    await player(login, level);
    await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT id, (SELECT id FROM guilds WHERE tag = 'PI'), 'member', ? FROM characters WHERE name = ?", monday - 20 * DAY, PEOPLE[login][0]);
  }
  const active = () => run('UPDATE characters SET seen_at = ?', now);
  // Everybody is still signed in, whatever the day.
  const signedIn = () => run('UPDATE sessions SET expires_at = ?', now + 90 * DAY);
  // How the trips on their way end.
  const wins = (won = 1) => run("UPDATE guild_fives SET won = ? WHERE state = 'road'", won);
  // A trip of a team there and back, won.
  async function trip(leader) {
    ok(await tap(leader, 'go'));
    await wins();
    now += 4 * HOUR;
  }
  // A piece of the server run here, in the test's own process: with these
  // flags, as `login` asks it.
  const here = async (flags, login, look, { path = '/api/guild/map', body } = {}) => {
    readFeatures(flags);
    const request = new Request(`https://insightrpg.com${path}`, { method: body ? 'POST' : 'GET', headers: { Cookie: cookies[login], 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
    return (await look({ env: { DB: await db() }, request, now })).json();
  };
  // What is due, settled here with a boss as easy, or as hard, as this, and
  // then `more` with it.
  async function settledHere(strength, more = () => null) {
    readFeatures(FLAGS);
    const { strengthByLevel } = gameContent().guilds.map.teams.creatures;
    const kept = strengthByLevel.boss;
    strengthByLevel.boss = [[1, strength, strength]];
    try {
      await settleMaps(await db(), now);
      return await more();
    } finally {
      strengthByLevel.boss = kept;
    }
  }
  const EASY = 1e-6;
  const HARD = 1e9;
  // Every team, as if it had passed the road of the week.
  async function roadPassed() {
    const { id: mapId, road } = await first('SELECT id, road FROM guild_maps WHERE week = ? AND road IS NOT NULL', week);
    const { places } = JSON.parse(road);
    for (const team of await rows('SELECT id, guild_id FROM guild_teams')) for (const [index] of places.entries()) await run("INSERT INTO guild_fives (map_id, guild_id, team_id, place, band, day, state, created_at, leaves_by, left_at, back_at, seed, crew, won, deed) VALUES (?, ?, ?, ?, 0, ?, 'home', 1, 1, 1, 1, 'x', '[]', 1, ?)", mapId, team.guild_id, team.id, 1000 + 10 * team.id + index, `past-${index}`, index % 2 === 0 ? 'guild' : 'chest');
  }

  beforeEach(async () => {
    now = at(0, 0, 30) - DAY * 3;
    await player('ada');
    ok(await as('ada', 'POST', '/api/guild/found', { name: 'Piątka', tag: 'PI' }));
    // A week with a road before this one, so this one's starts on Monday.
    await run("INSERT INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at, road, road_at) VALUES (999, '2027-01-04', 0, 'windfalls', '[]', '{\"places\":[],\"doors\":[]}', ?, '{}', ?)", monday - 7 * DAY, monday - 7 * DAY);
    now = at(0, 9);
    await signedIn();
    await active();
  });

  test('a guild that can make no team sees whom it lacks', async () => {
    const alone = await view('ada');
    assert.deepEqual(alone.week.small.lacks, ['attack']);
    assert.equal(alone.week.small.text, 'Do wyprawy potrzeba co najmniej dwóch osób, a w Twojej gildii nie ma jeszcze nikogo poza Tobą.');
    assert.deepEqual(alone.week.small.seats.map((one) => one?.name ?? null), ['Ada', null, null, null, null]);
    assert.equal(alone.week.small.invite, true);
    assert.equal(alone.week.places.length, 4);
    assert.equal(alone.week.own, undefined);
    const refused = await tap('ada', 'found');
    assert.deepEqual([refused.status, codeOf(refused), said(refused)], [409, 'small', alone.week.small.text]);
    // One too far away in levels is no help yet.
    await member('borys', 200);
    const apart = await view('ada');
    assert.deepEqual(apart.week.small.lacks, []);
    assert.match(apart.week.small.text, /najwyżej 50 poziomów, a powyżej 100\. poziomu 75\.$/);
    // Of any class near enough is one, also a Kleryk who never heals.
    await run("UPDATE characters SET class_level = 60, evolution = 'inquisitor' WHERE name = 'Borys'");
    const made = await view('ada');
    assert.equal(made.week.small, undefined);
    assert.deepEqual(made.week.teams, []);
    // Neither is one the Mapa's page is for: it is told so.
    assert.equal(made.map, null);
    assert.equal(made.noGuild, rules.texts.errors.changed);
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/seat', { place: 1, vote: 'guild' })), 'changed');
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/leave', { five: 1 })), 'changed');
  });

  test('who founds a team leads it, the others ask, and each class has its seats', async () => {
    for (const login of ['borys', 'cela', 'franek']) await member(login);
    const founded = await tap('ada', 'found');
    assert.equal(founded.status, 201);
    const { own } = founded.data.week;
    assert.deepEqual([own.leads, own.stop, own.lacks, own.done, own.lead], [true, 'lacks', ['attack'], 0, 0]);
    assert.deepEqual(own.seats.map((one) => one?.name ?? null), ['Ada', null, null, null, null]);
    assert.equal(codeOf(await tap('ada', 'found')), 'inTeam');
    assert.equal(said(await tap('ada', 'go')), texts.lacking.attack);
    // Borys sees the seat the team keeps for a Kleryk.
    const seen = await view('borys');
    const [team] = seen.week.teams;
    assert.deepEqual([team.seat, team.shut, team.asked, team.leader.name], [1, null, false, 'Ada']);
    assert.equal((await as('borys', 'GET', '/api/guild/todo')).data.todo.expedition, true);
    const asked = ok(await tap('borys', 'ask', { team: team.id }));
    assert.equal(asked.week.teams[0].asked, true);
    assert.equal((await as('borys', 'GET', '/api/guild/todo')).data.todo.expedition, false);
    ok(await tap('borys', 'withdraw', { team: team.id }));
    assert.equal((await view('borys')).week.teams[0].asked, false);
    for (const login of ['borys', 'franek', 'cela']) {
      now += 60000;
      ok(await tap(login, 'ask', { team: team.id }));
    }
    assert.equal(codeOf(await tap('cela', 'ask', { team: 77 })), 'noTeam');
    // The leader alone answers, and sees who they are.
    const asks = (await view('ada')).week.own.asking;
    assert.deepEqual(asks.map((one) => [one.name, one.className, one.level]), [['Borys', 'Kleryk', 40], ['Franek', 'Kleryk', 40], ['Cela', 'Mag', 40]]);
    assert.equal(asks[0].power, undefined);
    const borys = await idOf('Borys');
    assert.equal(codeOf(await tap('cela', 'answer', { character: borys, accept: true })), 'noTeamOwn');
    const taken = ok(await tap('ada', 'answer', { character: borys, accept: true })).week;
    assert.deepEqual(taken.own.seats.map((one) => one?.name ?? null), ['Ada', 'Borys', null, null, null]);
    assert.equal(taken.own.stop, null);
    assert.equal(codeOf(await tap('borys', 'answer', { character: await idOf('Cela'), accept: true })), 'notLeader');
    // The second Kleryk strikes; a no is a no until it asks again.
    ok(await tap('ada', 'answer', { character: await idOf('Franek'), accept: true }));
    assert.deepEqual((await view('franek')).week.own.seats.map((one) => one?.name ?? null), ['Ada', 'Borys', 'Franek', null, null]);
    assert.deepEqual(ok(await tap('ada', 'answer', { character: await idOf('Cela'), accept: false })).week.own.asking, []);
    assert.equal(codeOf(await tap('ada', 'answer', { character: await idOf('Cela'), accept: true })), 'noRequest');
    assert.equal(codeOf(await tap('borys', 'ask', { team: team.id })), 'inTeam');
    // The leader's list says the Moc of each in the simple mode.
    ok(await tap('cela', 'ask', { team: team.id }));
    const prefs = JSON.parse((await first("SELECT prefs FROM characters WHERE name = 'Ada'")).prefs ?? '{}');
    await run("UPDATE characters SET prefs = ? WHERE name = 'Ada'", JSON.stringify({ ...prefs, simple: true }));
    assert.ok((await view('ada')).week.own.asking[0].power > 0);
  });

  test('a full team, levels too far and the second character of an account stay out', async () => {
    for (const login of ['borys', 'cela', 'dobek', 'ewa']) await member(login);
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    for (const login of ['cela', 'dobek', 'ewa']) {
      ok(await tap(login, 'ask', { team: id }));
      ok(await tap('ada', 'answer', { character: await idOf(PEOPLE[login][0]), accept: true }));
    }
    await run("UPDATE characters SET class_level = 95 WHERE name = 'Borys'");
    assert.equal((await view('borys')).week.teams[0].shut, 'low');
    const far = await tap('borys', 'ask', { team: id });
    assert.equal(codeOf(far), 'levels');
    assert.match(said(far), /najwyżej o 50, a powyżej 100\. poziomu o 75\.$/);
    // As if Cela were another character of Borys's account.
    await run("UPDATE characters SET class_level = 40 WHERE name = 'Borys'");
    await run("UPDATE guild_team_members SET user_id = (SELECT user_id FROM characters WHERE name = 'Borys') WHERE character_id = ?", await idOf('Cela'));
    assert.equal((await view('borys')).week.teams[0].shut, 'account');
    assert.equal(codeOf(await tap('borys', 'ask', { team: id })), 'account');
    // The seat a Kleryk would heal in is for anybody, and with it taken there is none.
    await member('gaja');
    assert.deepEqual([(await view('gaja')).week.teams[0].seat, (await view('gaja')).week.teams[0].shut], [1, null]);
    ok(await tap('gaja', 'ask', { team: id }));
    ok(await tap('ada', 'answer', { character: await idOf('Gaja'), accept: true }));
    await member('franek');
    assert.deepEqual([(await view('franek')).week.teams[0].seat, (await view('franek')).week.teams[0].shut], [-1, 'noSeat']);
    const full = await tap('franek', 'ask', { team: id });
    assert.deepEqual([codeOf(full), said(full)], ['noSeat', texts.errors.noSeat]);
  });

  test('a trip: the sign, the vote on the way, home after four hours with a chest, one a day, and the next place', async () => {
    for (const login of ['borys', 'cela']) await member(login);
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    for (const login of ['borys', 'cela']) ok(await tap(login, 'ask', { team: id }));
    ok(await tap('ada', 'answer', { character: await idOf('Borys'), accept: true }));
    ok(await tap('ada', 'answer', { character: await idOf('Cela'), accept: true }));
    assert.equal((await as('ada', 'GET', '/api/guild/todo')).data.todo.expedition, true);
    assert.equal(codeOf(await tap('cela', 'go')), 'notLeader');
    const gone = await tap('ada', 'go');
    assert.equal(gone.status, 201);
    const { own, places } = gone.data.week;
    assert.deepEqual([own.stop, own.away.backAt, own.away.place.name, own.away.vote], ['away', at(0, 13), places[0].name, 'guild']);
    assert.match(own.away.place.deeds.guild.text, /^Boss w Sercu osłabnie o 9%\.$/);
    assert.equal(own.away.way.crew.length, 3);
    // Nobody is told how it ends.
    for (const login of ['ada', 'borys']) assert.ok(!/"won"/.test(JSON.stringify((await view(login)).week)), login);
    const [five] = await rows('SELECT id, place, state FROM guild_fives');
    assert.deepEqual([five.place, five.state], [1000 + 10 * id, 'road']);
    assert.equal((await as('ada', 'GET', `/api/guild/map/trip?five=${five.id}`)).status, 404);
    assert.equal(codeOf(await tap('ada', 'go')), 'away');
    assert.equal(codeOf(await tap('ada', 'dismiss', { character: await idOf('Cela') })), 'dismissAway');
    now = at(0, 12);
    for (const login of ['borys', 'cela']) ok(await as(login, 'POST', '/api/guild/map/vote', { five: five.id, vote: 'chest' }));
    assert.deepEqual((await view('ada')).week.own.away.votes.map((one) => [one.name, one.vote]), [['Ada', 'guild'], ['Borys', 'chest'], ['Cela', 'chest']]);
    await wins();
    now = at(0, 13);
    const home = await view('cela');
    assert.deepEqual([home.week.own.done, home.week.own.stop, home.week.own.lost, home.week.own.away], [1, 'wentToday', undefined, undefined]);
    assert.deepEqual(home.chests.map((one) => [one.name, one.second]), [[places[0].name, true]]);
    assert.match(home.holds, /25% szans na przedmiot/);
    assert.equal(codeOf(await as('cela', 'POST', '/api/guild/map/vote', { five: five.id, vote: 'guild' })), 'counted');
    // Each has its own chest, once.
    const taps = await Promise.all([1, 2, 3].map(() => as('cela', 'POST', '/api/guild/map/claim', { five: five.id })));
    assert.equal(taps.filter((one) => one.status === 200).length, 1);
    assert.equal(taps.find((one) => one.status === 200).data.chest.gold > 0, true);
    assert.equal((await view('ada')).chests.length, 1);
    const { trips } = ok(await as('borys', 'GET', '/api/guild/team/trips'));
    assert.deepEqual(trips.map((one) => [one.name, one.won, one.names, one.own]), [[places[0].name, true, ['Ada', 'Borys', 'Cela'], true]]);
    assert.equal(trips[0].did, content.guilds.map.kinds.find((kind) => kind.name === places[0].name).chest);
    // The Sława for the place, shared by who went.
    const { rows: ranking } = ok(await as('ada', 'GET', '/api/ranking/guilds?period=week'));
    assert.equal(ranking.find((one) => one.tag === 'PI').fame, rules.teams.fame.place);
    const people = ok(await as('ada', 'GET', '/api/guild/ranking'));
    assert.ok(JSON.stringify(people).includes('za każde miejsce, w którym wygra Wasza drużyna'));

    // Once a day; a loss leaves the place for the next one.
    assert.equal(codeOf(await tap('ada', 'go')), 'wentToday');
    now = at(1, 8);
    ok(await tap('ada', 'go'));
    await wins(0);
    now = at(1, 12);
    const lost = await view('ada');
    const [, second] = await rows('SELECT id, place FROM guild_fives ORDER BY id');
    assert.deepEqual([lost.week.own.done, lost.week.own.lost, second.place], [1, second.id, 1001 + 10 * id]);
    now = at(2, 8);
    await trip('ada');
    assert.equal((await view('ada')).week.own.done, 2);
  });

  test('at the end of the day who asked comes in, and a team goes by itself', async () => {
    for (const login of ['borys', 'cela', 'dobek', 'ewa', 'gaja', 'franek']) await member(login);
    ok(await tap('ada', 'found'));
    ok(await tap('gaja', 'found'));
    const [{ id }, { id: other }] = await rows('SELECT id FROM guild_teams ORDER BY id');
    for (const [index, login] of ['cela', 'franek', 'dobek', 'borys', 'ewa'].entries()) {
      now = at(0, 10, index);
      ok(await tap(login, 'ask', { team: id }));
    }
    // Franek asks the other team too, later: the first one takes him.
    ok(await tap('franek', 'ask', { team: other }));
    assert.equal((await view('ada')).week.due, at(1, 0));
    await cron(at(1, 0));
    now = at(1, 0);
    const own = (await view('ada')).week.own;
    assert.deepEqual(own.seats.map((one) => one?.name ?? null), ['Ada', 'Franek', 'Cela', 'Dobek', 'Borys']);
    assert.equal(own.away.backAt, at(1, 4));
    assert.equal((await rows('SELECT 1 FROM guild_team_requests')).length, 0);
    // Ewa found no seat; Gaja has nobody to go with, so she stays.
    assert.equal((await view('ewa')).week.own, undefined);
    assert.deepEqual([(await view('gaja')).week.own.stop, (await rows('SELECT 1 FROM guild_fives')).length], ['lacks', 1]);
    // It went on Monday's account: on Tuesday it goes again, and by itself.
    await wins();
    now = at(1, 9);
    assert.equal((await view('ada')).week.own.stop, null);
    await cron(at(2, 0));
    const days = await rows('SELECT day, left_at FROM guild_fives WHERE team_id = ? ORDER BY id', id);
    assert.deepEqual(days, [{ day: '2027-01-11', left_at: at(1, 0) }, { day: '2027-01-12', left_at: at(2, 0) }]);
  });

  // The author, 28.12.2026: „Ten hotfix będzie działał od jutra - jutrzejszej Bramy Wypraw”.
  test('until the midnight of 29.12.2026 a team needs its roles; then any classes go, stronger or weaker by who they are, and each trip is played back by its own day', async () => {
    const midnight = Date.UTC(2026, 11, 28, 23);
    now = midnight - 3 * HOUR;
    await run('DELETE FROM guild_maps');
    for (const login of ['borys', 'cela', 'dobek', 'ewa', 'franek', 'gaja']) await member(login);
    await active();
    const joins = async (login, leader) => {
      const { id } = (await view(leader)).week.own;
      ok(await tap(login, 'ask', { team: id }));
      ok(await tap(leader, 'answer', { character: await idOf(PEOPLE[login][0]), accept: true }));
    };
    ok(await tap('ada', 'found'));
    for (const login of ['cela', 'dobek']) await joins(login, 'ada');
    const before = (await view('ada')).week;
    assert.deepEqual([before.anyone, before.own.makeup, before.own.lacks], [undefined, undefined, ['healer']]);
    assert.equal(said(await tap('ada', 'go')), rules.teams.texts.lacking.healer);
    ok(await tap('gaja', 'found'));
    await joins('franek', 'gaja');
    ok(await tap('gaja', 'go'));
    // The end of the 28th is still that day's.
    await cron(midnight);
    assert.deepEqual((await rows('SELECT day FROM guild_fives')).map(({ day }) => day), ['2026-12-28']);
    now = midnight + 60000;
    const after = (await view('ada')).week;
    assert.deepEqual([after.anyone, after.own.lacks, after.own.stop, after.own.makeup.hint], [true, [], null, true]);
    // Two Wojownicy of one form would go weaker, one of every class goes twice as strong.
    for (const login of ['borys', 'ewa']) await joins(login, 'ada');
    assert.deepEqual((await view('ada')).week.own.makeup, { lines: ['Wzmocnienie: +100% HP i siły ciosów, bo każde z Was jest z innej klasy.'], weaker: false });
    ok(await tap('ada', 'go'));
    now = midnight + 9 * HOUR;
    await cron(now);
    const { road } = await first('SELECT road FROM guild_maps');
    const guard = JSON.parse(road).places[0];
    for (const [login, day, power] of [['gaja', '2026-12-28', 0], ['ada', '2026-12-29', 1]]) {
      const five = await first('SELECT * FROM guild_fives WHERE day = ? AND place % 10 = 0', day);
      const seen = ok(await as(login, 'GET', `/api/guild/map/trip?five=${five.id}`));
      const again = teamTrip({ fighters: JSON.parse(five.crew), guard, seed: five.seed, power, record: true }, gameContent());
      assert.deepEqual([seen.won, seen.fights[0].allies.map((one) => one.maxHp)], [again.won, again.fights[0].allies.map((one) => one.maxHp)], day);
    }
  });

  // The author, 31.12.2026: „Tak wydaj to”.
  test('from the midnight of 4.01.2027 the creatures on the road have twice the HP, and each trip is played back by its own day', async () => {
    const midnight = Date.UTC(2027, 0, 3, 23);
    now = midnight - 14 * HOUR;
    await run('DELETE FROM guild_maps');
    for (const login of ['borys', 'cela']) await member(login);
    await active();
    ok(await tap('ada', 'found'));
    const { id } = (await view('ada')).week.own;
    for (const login of ['borys', 'cela']) {
      ok(await tap(login, 'ask', { team: id }));
      ok(await tap('ada', 'answer', { character: await idOf(PEOPLE[login][0]), accept: true }));
    }
    for (const [day, sets, times] of [['2027-01-03', now, 1], ['2027-01-04', midnight + HOUR, 2]]) {
      now = sets;
      ok(await tap('ada', 'go'));
      now += 5 * HOUR;
      await cron(now);
      const five = await first('SELECT f.*, m.road FROM guild_fives f JOIN guild_maps m ON m.id = f.map_id WHERE f.day = ? AND f.place % 10 = 0', day);
      const seen = ok(await as('ada', 'GET', `/api/guild/map/trip?five=${five.id}`));
      const trip = (rules) => teamTrip({ fighters: JSON.parse(five.crew), guard: JSON.parse(five.road).places[0], seed: five.seed, record: true }, rules);
      const foes = ({ fights }) => fights[0].enemies.map((one) => one.maxHp);
      const [again, before] = [trip(teamsOn(day, gameContent())), trip(gameContent())];
      assert.deepEqual([five.won, seen.won, foes(seen)], [Number(again.won), again.won, foes(again)], day);
      for (const [index, hp] of foes(seen).entries()) assert.ok(Math.abs(hp - times * foes(before)[index]) <= 1, `${day}: ${hp} ${foes(before)[index]}`);
    }
  });

  test('two of one form make their team weaker, and its leader is told by how much', async () => {
    for (const login of ['borys', 'cela', 'dobek', 'gaja']) await member(login);
    await run("UPDATE characters SET evolution = 'guardian' WHERE name IN ('Ada', 'Gaja')");
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    const lines = [];
    for (const login of ['gaja', 'borys', 'cela', 'dobek']) {
      ok(await tap(login, 'ask', { team: id }));
      lines.push(ok(await tap('ada', 'answer', { character: await idOf(PEOPLE[login][0]), accept: true })).week.own.makeup);
    }
    const penalty = 'Kara: −25% HP i siły ciosów za powtórzone formy (Strażnik).';
    assert.deepEqual(lines[0], { lines: [penalty], weaker: true });
    assert.deepEqual(lines[3], { lines: ['Wzmocnienie: +50% HP i siły ciosów, bo macie Wojownika, Kleryka, który leczy, i troje atakujących.', penalty, 'Razem: +25% HP i siły ciosów.'], weaker: false });
  });

  test('on Sunday every team that passed the road strikes one boss: beaten, a reward for each and the great chest', async () => {
    for (const login of ['borys', 'cela', 'gaja', 'franek', 'dobek']) await member(login);
    ok(await tap('ada', 'found'));
    ok(await tap('gaja', 'found'));
    const [{ id }, { id: other }] = await rows('SELECT id FROM guild_teams ORDER BY id');
    for (const [login, team, leader] of [['borys', id, 'ada'], ['cela', id, 'ada'], ['franek', other, 'gaja']]) {
      ok(await tap(login, 'ask', { team }));
      ok(await tap(leader, 'answer', { character: await idOf(PEOPLE[login][0]), accept: true }));
    }
    // Before: how each team stands, and the HP they share.
    const { heart: before, heartAt } = (await view('ada')).week;
    assert.deepEqual([heartAt, before.weaker, before.teams.map((one) => one.state)], [at(6, 20), 0, ['road', 'road']]);
    await roadPassed();
    now = at(6, 15);
    await active();
    const ready = (await view('ada')).week;
    assert.deepEqual([ready.own.passed, ready.own.stop, ready.heart.today, ready.heart.weaker, ready.heart.teams.map((one) => one.state)], [true, 'passed', true, 18, ['ready', 'ready']]);
    assert.ok(Math.abs(ready.heart.hp / before.hp - 0.82) < 0.001, `${ready.heart.hp} z ${before.hp}`);
    assert.equal(codeOf(await tap('ada', 'go')), 'passed');

    now = at(6, 20);
    await settledHere(EASY);
    const won = await view('cela');
    const { result, own } = won.week;
    assert.deepEqual([result.won, result.left, result.drawn, result.item, own.passed], [true, 0, false, null, true]);
    assert.equal(result.teams.reduce((sum, one) => sum + one.percent, 0), 100);
    assert.deepEqual(result.teams.map((one) => [one.leader, one.own, one.seats.filter(Boolean).length]), [['Ada', true, 3], ['Gaja', false, 2]]);
    assert.equal(won.week.heart, undefined);
    assert.deepEqual(won.chests.map((one) => [Boolean(one.reward), Boolean(one.great)]), [[true, false], [false, true]]);
    // The reward is an item alone, kept to be shown; the great chest is there at once.
    const drawn = ok(await as('cela', 'POST', '/api/guild/map/claim', { five: result.five }));
    assert.deepEqual([drawn.chest.items.length, drawn.chest.gold, drawn.week.result.drawn, drawn.week.result.item.name], [1, 0, true, drawn.chest.items[0].name]);
    assert.ok(['epic', 'legendary', 'mythic', 'divine'].some((rarity) => content.raritiesById[rarity].name === drawn.week.result.item.rarityName));
    assert.equal(codeOf(await as('cela', 'POST', '/api/guild/map/claim', { five: result.five })), 'claimed');
    assert.equal(ok(await as('cela', 'POST', '/api/guild/map/claim', { week })).chest.great, true);
    // Dobek struck nothing: the great chest alone, and no reward.
    const watched = await view('dobek');
    assert.deepEqual([watched.week.result.five, watched.chests.map((one) => Boolean(one.great))], [undefined, [true]]);
    // The fight plays back to those who were there.
    const played = await settledHere(EASY, () => here(FLAGS, 'cela', getFiveTrip, { path: `/api/guild/map/trip?five=${result.five}` }));
    assert.deepEqual([played.won, played.fights.length, played.crew.length], [true, 1, 3]);
    assert.equal(codeOf(await as('cela', 'GET', `/api/guild/map/trip?five=${result.five}`)), 'otherRules');
    assert.equal((await rows("SELECT text FROM chat_messages WHERE chronicle LIKE '%teamsWon%'")).length, 1);
    const { rows: ranking } = ok(await as('ada', 'GET', '/api/ranking/guilds?period=week'));
    assert.equal(ranking.find((one) => one.tag === 'PI').fame, rules.teams.fame.heart);
    // Again by the minute's job: once is enough.
    await settledHere(EASY);
    assert.equal((await rows('SELECT 1 FROM guild_fives WHERE place = 999')).length, 2);

    // On Monday a new road, the same teams, and last week's chests still wait.
    now = at(7, 9);
    await signedIn();
    await active();
    const next = await view('borys');
    assert.deepEqual([next.week.own.done, next.week.places.length, next.week.day, next.week.teams.length, next.week.result], [0, 4, 0, 2, undefined]);
    assert.notEqual(next.week.land.id, won.week.land.id);
    assert.deepEqual(next.chests.map((one) => [Boolean(one.reward), Boolean(one.great)]), [[true, false], [false, true]]);
    ok(await as('borys', 'POST', '/api/guild/map/claim', { week }));
  });

  test('a boss that stands gives the great chest on Monday, by what they took, and no reward', async () => {
    await member('borys');
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    ok(await tap('borys', 'ask', { team: id }));
    ok(await tap('ada', 'answer', { character: await idOf('Borys'), accept: true }));
    await roadPassed();
    now = at(6, 21);
    await active();
    await settledHere(HARD);
    const stood = await view('ada');
    assert.equal(stood.week.result.won, false);
    assert.equal(stood.week.result.left + stood.week.result.teams[0].percent, 100);
    assert.deepEqual(stood.chests, []);
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/claim', { five: stood.week.result.five })), 'noChest');
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/claim', { week })), 'noChest');
    assert.equal((await rows("SELECT text FROM chat_messages WHERE chronicle LIKE '%teamsLost%'")).length, 1);
    // As if they had taken half of it.
    await run("UPDATE guild_maps SET heart = json_set(heart, '$.left', 0.5) WHERE week = ? AND heart IS NOT NULL", week);
    now = at(7, 9);
    await signedIn();
    const [great] = (await view('ada')).chests;
    assert.deepEqual([great.great, great.week], [true, week]);
    ok(await as('ada', 'POST', '/api/guild/map/claim', { week }));
  });

  test('nobody at the Serce: the boss stands, and there is no chest', async () => {
    await member('borys');
    ok(await tap('ada', 'found'));
    now = at(6, 17);
    await active();
    const late = (await view('ada')).week;
    assert.deepEqual([late.heart.over, late.heart.teams[0].state, late.own.stop], [true, 'late', 'closed']);
    assert.equal(codeOf(await tap('ada', 'go')), 'closed');
    now = at(6, 20);
    await cron(now);
    const { result } = (await view('ada')).week;
    assert.deepEqual([result.won, result.left, result.teams], [false, 100, []]);
    now = at(7, 9);
    await signedIn();
    assert.deepEqual((await view('ada')).chests, []);
    assert.equal((await rows("SELECT 1 FROM chat_messages WHERE chronicle LIKE '%teams%'")).length, 0);
  });

  test('on Sunday a team goes by itself at four, and is back for the boss', async () => {
    await member('borys');
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    ok(await tap('borys', 'ask', { team: id }));
    now = at(6, 10);
    // The days in between, as the scheduled job plays them; each lost.
    for (let day = 1; day <= 6; day++) {
      await cron(at(day, 0));
      await wins(0);
    }
    await active();
    const map = await first('SELECT id, road FROM guild_maps WHERE week = ? AND road IS NOT NULL', week);
    // Three of the four places are behind it.
    await run("UPDATE guild_fives SET won = 1, place = ? + (SELECT COUNT(*) FROM guild_fives o WHERE o.id < guild_fives.id) WHERE id IN (SELECT id FROM guild_fives ORDER BY id LIMIT 3)", 1000 + 10 * id);
    await cron(at(6, 5));
    assert.equal(JSON.parse(map.road).places.length, 4);
    assert.deepEqual([(await view('ada')).week.own.done, (await view('ada')).week.due], [3, at(6, 16)]);
    await cron(at(6, 16));
    await wins();
    now = at(6, 16, 1);
    const own = (await view('ada')).week.own;
    assert.deepEqual([own.away.backAt, (await view('ada')).week.heart.teams[0].state], [at(6, 20), 'away']);
    now = at(6, 20);
    await settledHere(EASY);
    const { week: over } = await view('ada');
    assert.deepEqual([over.result.won, over.own.done], [true, 4]);
  });

  test('a silent leader gives the lead to the one longest in the team, and so does one who leaves', async () => {
    for (const login of ['borys', 'cela', 'dobek']) await member(login);
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    for (const login of ['cela', 'borys', 'dobek']) {
      now += 60000;
      ok(await tap(login, 'ask', { team: id }));
      ok(await tap('ada', 'answer', { character: await idOf(PEOPLE[login][0]), accept: true }));
    }
    const leader = async () => (await first('SELECT c.name FROM guild_teams t JOIN characters c ON c.id = t.leader_id WHERE t.id = ?', id)).name;
    // Two days without Ada; Cela, the next one, was not there either.
    now = at(2, 12);
    await run("UPDATE characters SET seen_at = ? WHERE name IN ('Ada', 'Cela')", at(0, 11));
    await run("UPDATE characters SET seen_at = ? WHERE name IN ('Borys', 'Dobek')", now);
    await cron(at(2, 10));
    assert.equal(await leader(), 'Ada');
    await cron(at(2, 12));
    assert.equal(await leader(), 'Borys');
    // Nobody there at all: the lead stays.
    await run('UPDATE characters SET seen_at = 1');
    await cron(at(2, 13));
    assert.equal(await leader(), 'Borys');
    await active();
    assert.equal(ok(await tap('borys', 'leave')).week.own, undefined);
    assert.equal(await leader(), 'Ada');
    ok(await tap('ada', 'dismiss', { character: await idOf('Dobek') }));
    assert.equal(codeOf(await tap('ada', 'dismiss', { character: await idOf('Dobek') })), 'notInTeam');
    assert.equal(codeOf(await tap('ada', 'dismiss', { character: await idOf('Ada') })), 'notInTeam');
    ok(await tap('ada', 'leave'));
    assert.equal(await leader(), 'Cela');
    ok(await tap('cela', 'leave'));
    assert.deepEqual([(await rows('SELECT 1 FROM guild_teams')).length, (await rows('SELECT 1 FROM guild_team_requests')).length], [0, 0]);
    assert.equal(codeOf(await tap('cela', 'leave')), 'noTeamOwn');
    // A new team never takes the number of one that is gone.
    ok(await tap('cela', 'found'));
    assert.ok((await first('SELECT id FROM guild_teams')).id > id);
  });

  test('who leaves the team or the guild on the way keeps the chest, and the team goes on', async () => {
    for (const login of ['borys', 'cela', 'dobek']) await member(login);
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    for (const login of ['borys', 'cela', 'dobek']) {
      ok(await tap(login, 'ask', { team: id }));
      ok(await tap('ada', 'answer', { character: await idOf(PEOPLE[login][0]), accept: true }));
    }
    ok(await tap('ada', 'go'));
    await wins();
    const left = ok(await tap('cela', 'leave'));
    assert.deepEqual([left.week.own, left.week.teams[0].seat], [undefined, 3]);
    ok(await as('ada', 'POST', '/api/guild/kick', { characterId: await idOf('Dobek') }));
    // The leader of the guild's last team goes too: Borys leads what is left.
    await run("UPDATE guild_members SET role = 'leader' WHERE character_id = ?", await idOf('Borys'));
    await run("UPDATE guild_members SET role = 'member' WHERE character_id = ?", await idOf('Ada'));
    ok(await as('ada', 'POST', '/api/guild/leave'));
    const own = (await view('borys')).week.own;
    assert.deepEqual([own.leads, own.lacks, own.away.votes.length, own.seats.map((one) => one?.name ?? null)], [true, ['attack'], 4, [null, 'Borys', null, null, null]]);
    now = at(0, 13);
    assert.equal((await view('borys')).week.own.done, 1);
    for (const login of ['ada', 'borys', 'cela', 'dobek']) assert.equal((await view(login)).chests.length, 1, login);
    const outside = await view('ada');
    assert.deepEqual([outside.week, outside.noGuild], [null, texts.errors.noGuild]);
    ok(await as('ada', 'POST', '/api/guild/map/claim', { five: outside.chests[0].five }));
    assert.equal(codeOf(await tap('ada', 'found')), 'noGuild');
    // In another guild the same day it cannot go once more: the day's trip is behind it.
    assert.equal((await rows("SELECT 1 FROM guild_five_members WHERE day = '2027-01-11'")).length, 4);
    // The character removed for good leaves nothing behind.
    await member('ewa');
    ok(await tap('ewa', 'ask', { team: id }));
    ok(await as('borys', 'POST', '/api/guild/kick', { characterId: await idOf('Ewa') }));
    assert.equal((await rows('SELECT 1 FROM guild_team_requests')).length, 0);
  });

  test('of many taps at once the first counts: one seat, one trip, one team for each', async () => {
    for (const login of ['borys', 'cela', 'dobek', 'ewa', 'franek', 'gaja']) await member(login);
    ok(await tap('ada', 'found'));
    ok(await tap('gaja', 'found'));
    const [{ id }, { id: other }] = await rows('SELECT id FROM guild_teams ORDER BY id');
    const ids = Object.fromEntries(await Promise.all(Object.entries(PEOPLE).map(async ([login, [name]]) => [login, await idOf(name)])));
    for (const login of ['borys', 'cela', 'dobek', 'ewa', 'franek']) for (const team of [id, other]) ok(await tap(login, 'ask', { team }));
    // Both leaders take the same Kleryk.
    const both = await Promise.all([tap('ada', 'answer', { character: ids.borys, accept: true }), tap('gaja', 'answer', { character: ids.borys, accept: true })]);
    assert.deepEqual(both.map((one) => one.status).sort(), [200, 409], JSON.stringify(both.map(codeOf)));
    assert.equal((await rows('SELECT 1 FROM guild_team_members WHERE character_id = ?', ids.borys)).length, 1);
    // Ada takes three who strike at once, and a fourth: the last seat goes once.
    await run('UPDATE guild_team_members SET team_id = ? WHERE character_id = ?', id, ids.borys);
    const four = await Promise.all(['cela', 'dobek', 'ewa', 'franek'].map((login) => tap('ada', 'answer', { character: ids[login], accept: true })));
    assert.equal(four.filter((one) => one.status === 200).length, 3, JSON.stringify(four.map(codeOf)));
    assert.equal((await rows('SELECT 1 FROM guild_team_members WHERE team_id = ?', id)).length, 5);
    // Two signs at once, and one who leaves meanwhile: one trip, with who was in it.
    const signs = await Promise.all([tap('ada', 'go'), tap('ada', 'go'), tap('cela', 'leave')]);
    assert.equal(signs.slice(0, 2).filter((one) => one.status === 201).length, 1, JSON.stringify(signs.map(codeOf)));
    assert.equal((await rows('SELECT 1 FROM guild_fives')).length, 1);
    // Whoever has no team founds one twice at once, and asks at the same time.
    const free = (await rows('SELECT c.name FROM guild_members g JOIN characters c ON c.id = g.character_id WHERE c.id NOT IN (SELECT character_id FROM guild_team_members)')).map((one) => Object.keys(PEOPLE).find((login) => PEOPLE[login][0] === one.name));
    const [login] = free;
    await Promise.all([tap(login, 'found'), tap(login, 'found'), tap(login, 'ask', { team: other })]);
    assert.equal((await rows('SELECT 1 FROM guild_team_members WHERE character_id = ?', ids[login])).length, 1);
    assert.equal((await rows('SELECT 1 FROM guild_teams WHERE id NOT IN (SELECT team_id FROM guild_team_members)')).length, 0);
    assert.equal((await rows('SELECT 1 FROM guild_team_requests WHERE character_id IN (SELECT character_id FROM guild_team_members)')).length, 0);
  });

  test('the chance is counted from trial trips once for each make of the team, for its leader alone', async () => {
    await member('borys');
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    assert.equal(ok(await as('ada', 'GET', '/api/guild/team/chance')).chance, null);
    ok(await tap('borys', 'ask', { team: id }));
    assert.equal(ok(await tap('ada', 'answer', { character: await idOf('Borys'), accept: true })).week.own.chance, null);
    assert.equal(codeOf(await as('borys', 'GET', '/api/guild/team/chance')), 'notLeader');
    const { chance } = ok(await as('ada', 'GET', '/api/guild/team/chance'));
    assert.ok(chance >= 5 && chance <= 95 && chance % 5 === 0, String(chance));
    assert.equal((await view('ada')).week.own.chance, chance);
    assert.equal((await view('borys')).week.own.chance, undefined);
    // Kept as it was counted, until somebody grows.
    await run('UPDATE guild_teams SET chance = 1');
    assert.equal(ok(await as('ada', 'GET', '/api/guild/team/chance')).chance, 1);
    await run("UPDATE characters SET class_level = 45 WHERE name = 'Borys'");
    assert.equal(ok(await as('ada', 'GET', '/api/guild/team/chance')).chance % 5, 0);
  });

  // The game before the teams: the Mapa and its fives.
  const mapa = (login, look, body) => here(MAPA, login, look, { body });

  test('the teams come on any day: the road fits the days left, and the fives there are go on', async () => {
    for (const login of ['borys', 'cela', 'dobek', 'gaja']) await member(login);
    await run("DELETE FROM guild_maps WHERE week < ?", week);
    for (let day = 0; day <= 6; day++) {
      for (const table of ['guild_teams', 'guild_team_members', 'guild_team_requests', 'guild_five_members', 'guild_fives', 'guild_map_places', 'guild_maps']) await run(`DELETE FROM ${table}`);
      now = at(day, 9);
      await signedIn();
      await active();
      const { map } = await mapa('ada', getGuildMap);
      const [open] = map.places.filter((place) => place.state === 'open');
      // Two on their way, and one that waits in a five of its own later that day.
      await run('INSERT INTO guild_map_places (map_id, place, strength) SELECT id, ?, 0.0001 FROM guild_maps WHERE week = ? ON CONFLICT (map_id, place) DO UPDATE SET strength = excluded.strength', open.id, week);
      await mapa('ada', sitDown, { place: open.id, vote: 'guild' });
      await mapa('borys', sitDown, { place: open.id, vote: 'guild' });
      if (day < 6) {
        await run("UPDATE guild_fives SET leaves_by = ? WHERE state = 'waiting'", now + HOUR);
        now += HOUR;
        await mapa('ada', getGuildMap);
      }
      now += 60000;
      await mapa('gaja', sitDown, { place: open.id, vote: 'chest' });
      now += 60000;
      await mapa('cela', sitDown, { place: open.id, vote: 'guild' });
      const waiting = await rows("SELECT s.character_id FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id WHERE f.state = 'waiting'");

      // The release: the first minute's job makes the road and the teams.
      now += 60000;
      await cron(now);
      const { road, heart_at: heartAt } = await first('SELECT road, heart_at FROM guild_maps WHERE week = ?', week);
      assert.deepEqual([JSON.parse(road).days, JSON.parse(road).places.length, heartAt], [6 - day, rules.teams.places[6 - day], at(6, 20)], `dzień ${day}`);
      assert.equal((await rows("SELECT 1 FROM guild_fives WHERE state = 'waiting'")).length, 0);
      const seen = (await view('ada')).week;
      assert.equal(seen.teams.length, day < 6 ? 2 : 1, `dzień ${day}`);
      const people = seen.teams.map((team) => [team.leader.name, team.seats.filter(Boolean).map((one) => one.name)]);
      if (day < 6) {
        assert.deepEqual(people, [['Gaja', ['Gaja', 'Cela']], ['Ada', ['Ada', 'Borys']]]);
        // The one on its way ends by the old rules, with the old place's chest, and counts for the day.
        assert.equal(seen.own.away.place.name, open.name);
        assert.deepEqual([seen.own.stop, seen.own.done], ['away', 0]);
        await wins();
        now += 4 * HOUR;
        const home = await view('ada');
        assert.deepEqual([home.week.own.stop, home.week.own.done, home.chests.map((one) => one.name)], ['wentToday', 0, [open.name]]);
        assert.equal((await rows('SELECT 1 FROM guild_map_places WHERE done_at IS NOT NULL AND place = ?', open.id)).length, 1);
        if (day === 0) assert.ok(ok(await as('ada', 'POST', '/api/guild/map/claim', { five: home.chests[0].five })).chest.gold > 0);
      } else {
        assert.deepEqual(people, [['Ada', ['Ada', 'Borys', 'Gaja', 'Cela']]]);
        assert.equal(waiting.length, 4);
      }
      // Whoever was in no seat of theirs may join; and each is in one team.
      assert.equal((await rows('SELECT character_id FROM guild_team_members GROUP BY character_id HAVING COUNT(*) > 1')).length, 0);
    }
  });

  test('a week the Mapa won before the teams came keeps its great chest, one with that of the boss', async () => {
    await member('borys');
    // The Mapa was there the week before, the teams were not.
    await run('UPDATE guild_maps SET road = NULL, road_at = NULL WHERE week < ?', week);
    now = at(6, 14);
    await active();
    await mapa('ada', getGuildMap);
    // All of its doors are down; then come the teams, for the Sunday alone.
    const { id: mapId, map } = await first('SELECT id, map FROM guild_maps WHERE week = ?', week);
    for (const door of JSON.parse(map).doors) await run('INSERT INTO guild_map_places (map_id, place, done_at, fame) VALUES (?, ?, ?, 30)', mapId, 100 + door.band, now);
    await cron(now);
    const seen = await view('ada');
    assert.deepEqual([seen.week.places.length, seen.chests.map((one) => [one.great, one.week])], [1, [[true, week]]]);
    ok(await as('ada', 'POST', '/api/guild/map/claim', { week }));
    // Whatever becomes of the boss that evening, the week has one great chest.
    now = at(6, 21);
    await settledHere(EASY);
    assert.deepEqual((await view('ada')).chests, []);
    assert.equal((await view('borys')).chests.length, 1);
  });

  test('a guild founded in the middle of a week has a shorter road, and one with no teams has it at the first look', async () => {
    now = at(3, 9);
    await member('borys');
    await run('UPDATE guilds SET created_at = ?', at(3, 8));
    await cron(now);
    assert.equal(await first('SELECT 1 FROM guild_maps WHERE week = ?', week), null);
    assert.deepEqual((await view('ada')).week.places.length, rules.teams.places[3]);
  });

  test('with the teams off again the Mapa goes on, and theirs waits', async () => {
    await member('borys');
    ok(await tap('ada', 'found'));
    const [{ id }] = await rows('SELECT id FROM guild_teams');
    ok(await tap('borys', 'ask', { team: id }));
    ok(await tap('ada', 'answer', { character: await idOf('Borys'), accept: true }));
    ok(await tap('ada', 'go'));
    now = at(0, 14);
    const { map } = await mapa('ada', getGuildMap);
    assert.deepEqual([map.fives, map.places.every((place) => !place.opened)], [[], true]);
    readFeatures(MAPA);
    await settleMaps(await db(), now);
    assert.equal((await first('SELECT state FROM guild_fives')).state, 'road');
    // And back on: the trip comes home.
    assert.equal((await view('ada')).week.own.away, undefined);
  });

  test('a look asks the database at most three times in a row', async () => {
    await member('borys');
    ok(await tap('ada', 'found'));
    ok(await tap('borys', 'ask', { team: (await first('SELECT id FROM guild_teams')).id }));
    readFeatures(FLAGS);
    for (const login of ['ada', 'borys']) {
      const { DB, count } = rounds(await db());
      const answer = await getGuildMap({ env: { DB }, request: new Request('https://insightrpg.com/api/guild/map', { headers: { Cookie: cookies[login] } }), now });
      assert.ok(count() <= 3, `${login}: ${count()} w kolejce`);
      assert.deepEqual(JSON.parse(await answer.text()), await view(login));
    }
  });
});
