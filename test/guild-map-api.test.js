// The Mapa za Bramą through the API (GUILD_MAP; src/server/guild-map.js;
// DECISIONS.md, „Mapa za Bramą”): seats and votes, also many taps at once;
// fives that set out full, with nobody left to wait for, and at their hour;
// who goes in one on its way, and what is told only when it is home; the
// roads, the doors of the Serce and the chests, each opened once; and the start
// on every day of a week.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { equipBlock, goldInChest, greatShare, questPeriod, withMapWords } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const rules = content.guilds.map;
const EASY = 0.0001;
const HARD = 1e7;

describe('the words of the Mapa', () => {
  test('lie over the Leże\'s, each at a place there is', () => {
    const guilds = withMapWords(content.guilds);
    for (const [path, text] of Object.entries(rules.words)) {
      const found = path.split('.').reduce((value, key) => (Array.isArray(value) ? value.find((one, index) => String(index) === key || one?.id === key) : value?.[key]), guilds);
      assert.equal(found, text, path);
    }
  });
});

describe('without its flag', () => {
  const { call, signUp } = useServer({ GUILD_GATE: 'on', GUILD_DEN: 'on' });
  test('the Mapa is not there', async () => {
    const { cookie } = await signUp('zwiadowca');
    for (const [method, path] of [['GET', '/api/guild/map'], ['POST', '/api/guild/map/seat'], ['POST', '/api/guild/map/claim']]) assert.equal((await call(method, path, { cookie, ...(method === 'POST' && { body: {} }) })).status, 404);
  });
});

describe('the Mapa through the API', () => {
  const { server, call, db, signUp } = useServer({ GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', SETTLEMENT: 'on', TEST_CLOCK: 'on' });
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
  const seat = (login, place, vote = 'guild') => as(login, 'POST', '/api/guild/map/seat', { place, vote });
  const codeOf = ({ data }) => data.error?.code ?? null;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  // Every place of every map as easy, or as hard, as this.
  const strength = async (value) => {
    for (const map of await rows('SELECT id, map FROM guild_maps')) {
      const { places, doors } = JSON.parse(map.map);
      for (const id of [...places.map((place) => place.id), ...doors.map((door) => 100 + door.band)]) await run('INSERT INTO guild_map_places (map_id, place, strength) VALUES (?, ?, ?) ON CONFLICT (map_id, place) DO UPDATE SET strength = excluded.strength', map.id, id, value);
    }
  };
  const NAMES = { ada: 'Ada', borys: 'Borys', cela: 'Cela', dobek: 'Dobek', ewa: 'Ewa', franek: 'Franek', gaja: 'Gaja' };
  async function player(login, { level = 40, name = NAMES[login] } = {}) {
    ({ cookie: cookies[login] } = await signUp(login));
    ok(await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' }));
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 5000, created_at = ?, seen_at = ? WHERE name = ?', level, level, monday - 30 * DAY, now, name);
  }
  async function join(login) {
    await as('ada', 'POST', '/api/guild/invite', { name: NAMES[login] });
    const { invites } = ok(await as(login, 'GET', '/api/guild'));
    ok(await as(login, 'POST', '/api/guild/accept', { guildId: invites[0].guildId }));
  }
  const active = () => run('UPDATE characters SET seen_at = ?', now);
  // Members without an account behind them in the test: only echoes.
  async function echoes(count, level = 40) {
    const { id: guildId } = await first("SELECT id FROM guilds WHERE tag = 'PI'");
    const template = await first('SELECT * FROM characters WHERE name = ?', 'Ada');
    for (let index = 0; index < count; index++) {
      const { meta } = await run("INSERT INTO users (login, email, password_hash, created_at, seen_at) VALUES (?, ?, 'x', ?, ?)", `echo${index}`, `echo${index}@probny.invalid`, monday - 30 * DAY, now);
      const copy = { ...template, id: null, user_id: meta.last_row_id, name: `Echo ${index}`, level, class_level: level };
      if ('name_key' in copy) copy.name_key = `echo ${index}`;
      const keys = Object.keys(copy);
      const made = await run(`INSERT INTO characters (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...keys.map((key) => copy[key]));
      await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', ?)", made.meta.last_row_id, guildId, monday - 20 * DAY);
    }
  }

  beforeEach(async () => {
    now = at(0, 0, 30) - DAY * 3;
    await player('ada');
    await player('borys', { level: 45 });
    ok(await as('ada', 'POST', '/api/guild/found', { name: 'Piątka', tag: 'PI' }));
    await join('borys');
    // A week with a map before this one, so this one starts on Monday.
    await run("INSERT INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at) VALUES (999, '2027-01-04', 0, 'windfalls', '[]', '{\"places\":[],\"doors\":[]}', ?)", monday - 7 * DAY);
    now = at(0, 9);
    await active();
  });

  test('a guild of two sees its map, sits down, and its five goes with nobody left to wait for', async () => {
    const seen = await view('ada');
    assert.deepEqual([seen.map.places.length, seen.map.bands.length, seen.map.day, seen.map.starts], [3, 1, 0, 0]);
    assert.deepEqual(seen.map.places.map((place) => place.state), ['open', 'near', 'fog']);
    assert.equal(seen.map.places[2].name, undefined);
    assert.equal(seen.map.advice, 1);
    assert.equal(seen.map.places[0].levels, 'poz. 40–45');
    assert.match(seen.holds, /^Za wygraną każdy z Was zgarnie skrzynię: \d+ złota, 6 materiałów i 12% szans na przedmiot, od epickiego do mitycznego\.$/);
    assert.equal((await as('ada', 'GET', '/api/guild/todo')).data.todo.expedition, true);
    await strength(EASY);

    // The road beyond is shut, and so is the Serce.
    assert.equal(codeOf(await seat('ada', 2)), 'shut');
    assert.equal(codeOf(await seat('ada', 100)), 'heartShut');
    assert.equal(codeOf(await seat('ada', 77)), 'noPlace');
    const sat = await seat('ada', 1, 'chest');
    assert.equal(sat.status, 201);
    const [five] = sat.data.map.fives;
    assert.deepEqual([five.state, five.own, five.vote, five.people.length, five.leavesBy], ['waiting', true, 'chest', 1, at(1, 0)]);
    assert.equal(codeOf(await seat('ada', 1)), 'seated');
    assert.equal((await as('ada', 'GET', '/api/guild/todo')).data.todo.expedition, false);

    now = at(0, 10);
    const both = ok(await seat('borys', 1, 'chest'));
    assert.deepEqual([both.map.fives[0].state, both.map.fives[0].backAt], ['road', at(0, 14)]);
    // Nobody is told how it ends before it is home.
    assert.equal(both.map.fives[0].won, undefined);
    assert.equal((await as('ada', 'GET', '/api/guild/map/trip?five=1')).status, 404);
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/claim', { five: 1 })), 'noChest');
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/leave', { five: 1 })), 'gone');

    // One changes its mind on the way: a tie, so the guild's deed.
    now = at(0, 13, 59);
    ok(await as('borys', 'POST', '/api/guild/map/vote', { five: 1, vote: 'guild' }));
    now = at(0, 14);
    assert.equal(codeOf(await as('borys', 'POST', '/api/guild/map/vote', { five: 1, vote: 'chest' })), 'counted');
    const home = await view('ada');
    assert.deepEqual([home.map.fives[0].state, home.map.fives[0].won, home.map.fives[0].deed], ['home', true, 'guild']);
    assert.deepEqual(home.map.places.map((place) => place.state), ['taken', 'open', 'near']);
    assert.equal(home.map.places[0].deeds.guild.done, 1);

    // The fights as they went, with who was there.
    const trip = ok(await as('borys', 'GET', '/api/guild/map/trip?five=1'));
    assert.deepEqual([trip.won, trip.fights.length, trip.crew.map((one) => one.role)], [true, 3, ['seat', 'seat']]);
    assert.ok(trip.fights.at(-1).events.length > 0);
    // Fought again they win, but by the rules of its day this five fell: a line
    // in place of an end that never was.
    await run('UPDATE guild_fives SET won = 0 WHERE id = 1');
    const other = await as('borys', 'GET', '/api/guild/map/trip?five=1');
    assert.deepEqual([other.status, codeOf(other), other.data.error.message], [409, 'otherRules', rules.texts.errors.otherRules]);
    await run('UPDATE guild_fives SET won = 1 WHERE id = 1');

    // Its chest, once, however many taps.
    assert.equal(home.chests.length, 1);
    const taps = await Promise.all([1, 2, 3].map(() => as('ada', 'POST', '/api/guild/map/claim', { five: 1 })));
    assert.equal(taps.filter((tap) => tap.status === 200).length, 1, JSON.stringify(taps.map(codeOf)));
    const { chest, character, chests } = taps.find((tap) => tap.status === 200).data;
    assert.equal(chest.materials.reduce((sum, one) => sum + one.count, 0), rules.chest.pieces);
    assert.equal(character.gold, 5000 - content.guilds.found.gold + chest.gold);
    assert.deepEqual(chests, []);
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/claim', { five: 1 })), 'claimed');
    // One trip among its feats (achievements.js), however many taps.
    assert.deepEqual((await rows("SELECT json_extract(feats, '$.gateTrips') AS n FROM characters WHERE json_extract(feats, '$.gateTrips') IS NOT NULL")).map((one) => one.n), [1]);
    // The Kronika tells of the road.
    assert.equal((await rows("SELECT text FROM chat_messages WHERE chronicle LIKE '%mapRoad%'")).length, 1);
    // The Sława of the place, split between the two.
    const { rows: ranking } = ok(await as('ada', 'GET', '/api/ranking/guilds?period=week'));
    assert.equal(ranking.find((one) => one.tag === 'PI').fame, rules.fame.place);
  });

  // For the scene of the five going, the faces and its window (the page's
  // guild-map.js, scenes.js).
  test('who sits in a five on its way sees everybody who went, as they looked when they set out, and nothing of how it ends', async () => {
    for (const login of ['cela', 'dobek']) {
      await player(login, { level: login === 'cela' ? 160 : 60 });
      await join(login);
    }
    const companion = (id, name, classId, skills) => ({ id, name, classId, appearance: 'male', skills, traits: [], profession: 'herbalism', gear: [], relation: 0 });
    const dress = (name, { evolution = null, settlement = {}, cosmetics = {} }) => run('UPDATE characters SET level = 62, class_level = 60, evolution = ?, settlement = ?, cosmetics = ? WHERE name = ?', evolution, JSON.stringify(settlement), JSON.stringify(cosmetics), name);
    await dress('Ada', { evolution: 'guardian', settlement: { mount: 2, companions: [companion('a', 'Mir', 'mage', ['fireball', 'frost-gust']), companion('b', 'Bor', 'archer', ['aimed-shot', 'arrow-rain'])] }, cosmetics: { owned: ['stag', 'aura-ember', 'trail-fire', 'fox', 'raven'], mountSkin: 'stag', aura: 'aura-ember', trail: 'trail-fire', pets: ['fox', 'raven'] } });
    await dress('Borys', { settlement: { companions: [companion('c', 'Lech', 'cleric', ['prayer-of-health', 'blessing'])] }, cosmetics: { owned: ['winter-warrior'], outfit: 'winter-warrior' } });
    // Away for long, so nobody waits for him: his echo goes.
    await dress('Dobek', { settlement: { mount: 1 }, cosmetics: { owned: ['perun'], outfit: 'perun' } });
    await run('UPDATE characters SET seen_at = ? WHERE name = ?', now - 30 * DAY, 'Dobek');
    const { map } = await view('ada');
    const { id } = map.places.find((place) => place.own && place.state === 'open');
    await strength(HARD);
    assert.equal(ok(await seat('ada', id)).map.fives[0].way, undefined, 'it waits');
    // Told with the seat that sends it off: those who sat down, the echo, the
    // companions.
    const [gone] = ok(await seat('borys', id)).map.fives;
    const { areaId } = JSON.parse((await first('SELECT map FROM guild_maps WHERE week = ?', week)).map).places.find((place) => place.id === id);
    const plain = { level: 60, classId: 'warrior', appearance: 'female', skin: content.defaultSkin, evolution: null, outfit: null, form: null, mount: null, mountSkin: null, aura: null, trail: null, pets: [] };
    const ada = { ...plain, role: 'seat', name: 'Ada', evolution: 'guardian', mount: 'horse', mountSkin: 'stag', aura: 'aura-ember', trail: 'trail-fire', pets: ['fox', 'raven'] };
    const borys = { ...plain, role: 'seat', name: 'Borys', outfit: 'winter-warrior' };
    const dobek = { ...plain, role: 'echo', name: 'Dobek', outfit: 'perun', mount: 'pony' };
    // Each companion in its form's look, and riding when its own character does.
    const mates = [['Mir', 'mage', 'elementalist', true], ['Lech', 'cleric', 'healer', false]].map(([name, classId, form, rides]) => ({ role: 'companion', name, classId, appearance: 'male', form, rides }));
    // Oneself as one looks now, without what the page has anyway.
    const self = ({ mount, mountSkin, aura, trail, pets, ...one }) => ({ ...one, own: true });
    assert.deepEqual([gone.state, gone.way], ['road', { areaId, crew: [ada, self(borys), dobek, ...mates] }]);
    // The copies went, so what they put on or take off since changes nothing.
    await run("UPDATE characters SET cosmetics = '{}', settlement = '{}'");
    now += HOUR;
    const [own] = (await view('ada')).map.fives;
    assert.deepEqual(own.way, { areaId, crew: [self(ada), borys, dobek, ...mates] });
    // Nothing of its end, nor of the copies' gear and numbers.
    assert.deepEqual(Object.keys(own).sort(), ['backAt', 'band', 'canVote', 'id', 'leavesBy', 'name', 'own', 'people', 'place', 'state', 'vote', 'way']);
    // Not to one who only looks on, nor to one whose echo went.
    for (const login of ['cela', 'dobek']) {
      const [seen] = (await view(login)).map.fives;
      assert.deepEqual([seen.state, seen.own, seen.way], ['road', false, undefined], login);
    }
    // A five that set out before there was this scene kept neither mounts nor ornaments.
    const { crew } = await first('SELECT crew FROM guild_fives');
    await run('UPDATE guild_fives SET crew = ?', JSON.stringify(JSON.parse(crew).map(({ mount, mountSkin, aura, trail, pets, pet, rides, ...one }) => one)));
    const [before] = (await view('borys')).map.fives;
    const bare = { mount: null, mountSkin: null, aura: null, trail: null, pets: [] };
    assert.deepEqual(before.way, { areaId, crew: [{ ...ada, ...bare }, { ...self(borys), outfit: null }, { ...dobek, ...bare }, ...mates.map(({ rides, ...mate }) => mate)] });
    now += 3 * HOUR;
    const [home] = (await view('ada')).map.fives;
    assert.deepEqual([home.state, home.won, home.way], ['home', false, undefined]);
    // The same people in the window of its fights, the companions in the same look.
    const trip = ok(await as('ada', 'GET', '/api/guild/map/trip?five=1'));
    assert.deepEqual(trip.crew.map((one) => [one.role, one.name, one.level, one.form]), [['seat', 'Ada', 60, null], ['seat', 'Borys', 60, null], ['echo', 'Dobek', 60, null], ['companion', 'Mir', 60, 'elementalist'], ['companion', 'Lech', 60, 'healer']]);
  });

  test('most of a five chooses the second chest, and a beaten five brings nothing', async () => {
    await view('ada');
    await strength(EASY);
    await seat('ada', 1, 'chest');
    ok(await seat('borys', 1, 'chest'));
    now = at(0, 15);
    const home = await view('ada');
    assert.deepEqual([home.map.fives[0].deed, home.map.places[0].deeds.chest.done, home.map.places[1].state], ['chest', 1, 'near']);
    assert.equal(home.chests[0].second, true);
    const { chest } = ok(await as('ada', 'POST', '/api/guild/map/claim', { five: 1 }));
    assert.equal(chest.materials.reduce((sum, one) => sum + one.count, 0), 2 * rules.chest.pieces);

    // The next day the chest is gone, so a five that wants it does the guild's.
    now = at(1, 9);
    await active();
    await seat('ada', 1, 'chest');
    ok(await seat('borys', 1, 'chest'));
    now = at(1, 14);
    const [before, second] = (await view('ada')).map.fives;
    // The page tells its choice from what was left.
    assert.deepEqual([before.deed, before.swapped, second.deed, second.swapped], ['chest', false, 'guild', true]);

    now = at(2, 9);
    await active();
    await strength(HARD);
    await seat('ada', 2);
    ok(await seat('borys', 2));
    now = at(2, 14);
    const lost = await view('ada');
    assert.deepEqual([lost.map.fives[2].won, lost.map.fives[2].deed, lost.map.places[1].state], [false, null, 'open']);
    assert.equal(lost.chests.some((one) => one.five === 3), false);
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/claim', { five: 3 })), 'noChest');
  });

  test('waits for those who play until midnight, takes echoes and then goes by itself', async () => {
    await echoes(3);
    await view('ada');
    await strength(EASY);
    ok(await seat('ada', 1));
    // A seat given back, and taken again.
    ok(await as('ada', 'POST', '/api/guild/map/leave', { five: 1 }));
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_fives')).n, 0);
    ok(await seat('ada', 1));
    now = at(0, 23, 59);
    await cron();
    assert.equal((await first('SELECT state FROM guild_fives')).state, 'waiting');
    await cron(at(1, 0));
    const gone = await first('SELECT state, left_at, back_at, crew FROM guild_fives');
    assert.deepEqual([gone.state, gone.left_at, gone.back_at], ['road', at(1, 0), at(1, 4)]);
    const crew = JSON.parse(gone.crew);
    assert.deepEqual(crew.map((one) => one.role), ['seat', 'echo', 'echo', 'echo', 'echo']);
    assert.equal(new Set(crew.map((one) => one.id)).size, 5);
    // A new day has begun and its seat is free, but its dot waits till the
    // five is back (the author, 25.12.2026); one with nobody away has it.
    const dot = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.todo.expedition;
    now = at(1, 0, 30);
    assert.deepEqual([await dot('ada'), await dot('borys')], [false, true]);
    // With the job late, or never run, a look finds it all done at its hour.
    now = at(1, 12);
    const home = await view('borys');
    assert.deepEqual([home.map.fives[0].state, home.map.fives[0].backAt, home.map.places[1].state], ['home', at(1, 4), 'open']);
    // Only who sat has the chest.
    assert.equal(home.chests.length, 0);
    const { chests } = await view('ada');
    assert.equal(chests.length, 1);
    assert.equal(await dot('ada'), true);
    ok(await as('ada', 'POST', '/api/guild/map/claim', { five: chests[0].five }));
    // Its chest taken, the seat of the day is what waits.
    assert.equal(await dot('ada'), true);
  });

  test('many taps at once: five to a five, one seat each, one account once in a five, and it sets out once', async () => {
    for (const login of ['cela', 'dobek', 'ewa', 'franek', 'gaja']) {
      await player(login);
      await join(login);
    }
    await active();
    await view('ada');
    await strength(EASY);
    const logins = Object.keys(NAMES);
    // Everyone taps at once, twice, each at the place shown first.
    const taps = await Promise.all([...logins, ...logins].map((login) => seat(login, 1)));
    assert.equal(taps.filter((tap) => tap.status === 201).length, 7, JSON.stringify(taps.map((tap) => [tap.status, codeOf(tap)])));
    assert.ok(taps.filter((tap) => tap.status !== 201).every((tap) => codeOf(tap) === 'seated'), JSON.stringify(taps.map(codeOf)));
    const fives = await rows('SELECT f.id, f.state, COUNT(*) AS n, COUNT(DISTINCT s.user_id) AS accounts FROM guild_fives f JOIN guild_five_members s ON s.five_id = f.id GROUP BY f.id ORDER BY n DESC');
    // The seventh sat down with nobody left to wait for, so both are gone.
    assert.deepEqual(fives.map((five) => [five.n, five.accounts, five.state]), [[5, 5, 'road'], [2, 2, 'road']]);

    // Coming home, the job and the looks at once count its deed once.
    now = at(0, 14);
    await Promise.all([cron(), ...logins.slice(0, 4).map((login) => view(login))]);
    const { map } = await view('ada');
    assert.equal(map.fives.filter((five) => five.state === 'home').length, 2);
    assert.equal(map.places[0].deeds.guild.done + map.places[0].deeds.chest.done, Math.min(2, map.places[0].deeds.guild.need + map.places[0].deeds.chest.need));
    assert.equal((await rows("SELECT text FROM chat_messages WHERE chronicle LIKE '%mapRoad%'")).length, map.places[0].opened ? 1 : 0);
  });

  test('two characters of one account sit in two fives, and no more than two fives of a band wait', async () => {
    // A guild of thirty, all of one band: three roads and more.
    await player('cela');
    await join('cela');
    await echoes(27);
    await active();
    await view('ada');
    const { places } = JSON.parse((await first('SELECT map FROM guild_maps WHERE week = ?', week)).map);
    const open = places.filter((place) => place.after === null).map((place) => place.id);
    assert.ok(open.length >= 3, `${open}`);
    ok(await seat('ada', open[0]));
    // As if the one who sits there were another character of Borys's account.
    const { user_id: owner } = await first('SELECT user_id FROM characters WHERE name = ?', 'Borys');
    await run('UPDATE guild_five_members SET user_id = ?', owner);
    assert.equal(codeOf(await seat('borys', open[0])), 'account');
    ok(await seat('borys', open[1]));
    assert.equal(codeOf(await seat('cela', open[2])), 'twoOpen');
    ok(await seat('cela', open[0]));
  });

  test('a place is for its band, and the strong ones wait for the road the weaker open', async () => {
    await echoes(4, 160);
    await view('ada');
    const { map } = await view('ada');
    assert.equal(map.bands.length, 2);
    const theirs = map.places.find((place) => place.band === 1 && place.state === 'open');
    assert.equal(codeOf(await seat('ada', theirs.id)), 'notBand');
    assert.equal(theirs.seat, undefined);
    const next = map.places.find((place) => place.after === map.places.find((one) => one.own && one.state === 'open').id);
    assert.equal(next.band, 1);
  });

  // The whole road of a guild of two, the Serce on Sunday, and the great chest.
  test('the Serce opens on Sunday at the end of a road, its door falls, and everyone has the great chest once', async () => {
    await view('ada');
    await strength(EASY);
    for (const [day, place] of [[0, 1], [1, 2], [2, 3]]) {
      now = at(day, 9);
      await active();
      ok(await seat('ada', place));
      ok(await seat('borys', place));
    }
    now = at(2, 14);
    const reached = await view('ada');
    assert.equal(reached.map.heart.reached, true);
    assert.equal(codeOf(await seat('ada', 100)), 'heartShut');
    assert.equal((await rows("SELECT 1 FROM chat_messages WHERE chronicle LIKE '%mapHeart%'")).length, 1);

    // On Sunday a seat at the door beside the day's own.
    now = at(6, 9);
    await active();
    assert.equal((await view('ada')).map.advice, 100);
    ok(await seat('ada', 1));
    ok(await seat('ada', 100));
    assert.equal(codeOf(await seat('ada', 100)), 'doorSeated');
    ok(await seat('borys', 100));
    now = at(6, 13);
    const fallen = await view('borys');
    assert.equal(fallen.map.heart.doors[0].fallen, true);
    assert.equal(codeOf(await seat('borys', 100)), 'doorFell');
    // Every door fell, so the great chest is there at once, also for one who sat in no five; not for who came after.
    const taps = await Promise.all([1, 2, 3].map(() => as('ada', 'POST', '/api/guild/map/claim', { week })));
    assert.equal(taps.filter((tap) => tap.status === 200).length, 1, JSON.stringify(taps.map(codeOf)));
    const { chest } = taps.find((tap) => tap.status === 200).data;
    assert.equal(chest.items.length, 1);
    assert.equal(chest.great, true);
    // With the first great chest comes the background, and the aura is four chests away.
    assert.deepEqual(chest.gifts, [{ id: 'bg-expedition', kind: 'background', name: 'Za Bramą' }]);
    assert.equal(chest.round.chests, 1);
    assert.equal((await view('ada')).road.opened, 1);
    assert.deepEqual(JSON.parse((await first("SELECT cosmetics FROM characters WHERE name = 'Ada'")).cosmetics).owned, ['bg-expedition']);
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/claim', { week })), 'claimed');
    now += 60000;
    await player('cela');
    await join('cela');
    assert.equal((await view('cela')).chests.length, 0);
    assert.equal(codeOf(await as('cela', 'POST', '/api/guild/map/claim', { week })), 'noChest');
    const { rows: ranking } = ok(await as('ada', 'GET', '/api/ranking/guilds?period=week'));
    assert.equal(ranking.find((one) => one.tag === 'PI').fame, 3 * rules.fame.place + rules.fame.heart);
    const own = ok(await as('ada', 'GET', '/api/guild/ranking'));
    assert.ok(JSON.stringify(own).includes('Brama'));

    // A new map on Monday, in another land; last week's chest waits a week more, also for one who left.
    ok(await as('borys', 'POST', '/api/guild/leave'));
    now = at(7, 9);
    const next = await view('ada');
    assert.notEqual(next.map.land.id, reached.map.land.id);
    assert.deepEqual([next.map.day, next.map.starts, next.map.fives.length], [0, 0, 0]);
    const gone = await view('borys');
    assert.equal(gone.map, null);
    assert.ok(gone.chests.some((one) => one.great && one.week === week));
    assert.equal((await as('borys', 'POST', '/api/guild/map/claim', { week })).status, 200);
    // And two weeks later nothing of it is left.
    now = at(14, 9);
    await run('UPDATE sessions SET expires_at = ?', now + DAY);
    await view('ada');
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_maps WHERE week = ?', week)).n, 0);
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_fives')).n, 0);
  });

  test('the fifth great chest gives the aura, and one of a removed character counts for nobody', async () => {
    await view('ada');
    const { id: mapId } = await first('SELECT id FROM guild_maps WHERE week = ?', week);
    await run('INSERT INTO guild_map_places (map_id, place, done_at, fame) VALUES (?, 100, ?, 60) ON CONFLICT (map_id, place) DO UPDATE SET done_at = excluded.done_at', mapId, now);
    const id = await idOf('Ada');
    await run("UPDATE characters SET cosmetics = '{\"owned\":[\"bg-expedition\",\"bg-dawn\"]}' WHERE id = ?", id);
    for (const [index, past] of ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'].entries()) await run('INSERT INTO guild_map_chests (character_id, week, map_id, claimed_at) VALUES (?, ?, 999, ?)', id, past, index === 0 ? 1 : now - index * DAY);
    // Four of its own: the first was opened by who had this id before.
    await run('UPDATE characters SET created_at = ? WHERE id = ?', now - 30 * DAY, id);
    assert.equal((await view('ada')).road.opened, 4);
    const { chest } = ok(await as('ada', 'POST', '/api/guild/map/claim', { week }));
    assert.deepEqual(chest.gifts.map((gift) => gift.id), ['aura-expedition']);
    assert.deepEqual(JSON.parse((await first('SELECT cosmetics FROM characters WHERE id = ?', id)).cosmetics).owned, ['bg-expedition', 'bg-dawn', 'aura-expedition']);
    // It puts them on as any other ornament.
    assert.equal((await as('ada', 'POST', '/api/cosmetics/wear', { kind: 'aura', id: 'aura-expedition' })).status, 200);
  });

  // The great chest of this week waiting for Ada, with `before` opened ones
  // behind her, and nothing of what they gave.
  async function greatAfter(before, { owned = ['bg-expedition', 'aura-expedition'], weeks = [week] } = {}) {
    const id = await idOf('Ada');
    await run("UPDATE characters SET created_at = 1, achievements = '{}', cosmetics = ? WHERE id = ?", JSON.stringify({ owned }), id);
    await run('DELETE FROM items WHERE character_id = ?', id);
    await run('DELETE FROM guild_map_chests');
    if (before > 0) await (await db()).batch(await Promise.all(Array.from({ length: before }, async (_, index) => (await db()).prepare('INSERT INTO guild_map_chests (character_id, week, map_id, claimed_at) VALUES (?, ?, 999, ?)').bind(id, `past-${index}`, index + 1))));
    for (const one of weeks) await run('INSERT INTO guild_map_places (map_id, place, done_at, fame) SELECT id, 100, ?, 60 FROM guild_maps WHERE week = ? AND guild_id <> 999 ON CONFLICT (map_id, place) DO UPDATE SET done_at = excluded.done_at', now, one);
    return id;
  }
  const claimGreat = (which = week) => as('ada', 'POST', '/api/guild/map/claim', { week: which });
  const itemsOf = async (id) => (await rows('SELECT id, data FROM items WHERE character_id = ? ORDER BY id', id)).map((one) => ({ id: one.id, ...JSON.parse(one.data) }));

  test('the great chests of round numbers bring an item of a set rarity, once, and the road goes on past the fiftieth', async () => {
    await view('ada');
    for (const [number, rarity] of [[2, null], [3, 'legendary'], [5, 'legendary'], [10, 'mythic'], [15, 'legendary'], [50, 'divine'], [55, 'legendary'], [100, 'divine']]) {
      const id = await greatAfter(number - 1);
      const { chest, character, road } = ok(await claimGreat());
      const own = await itemsOf(id);
      assert.equal(road.opened, number);
      if (!rarity) {
        assert.deepEqual([own.length, chest.round], [1, undefined], String(number));
        continue;
      }
      assert.equal(own.length, 2, String(number));
      const gift = own.at(-1);
      assert.equal(gift.rarity, rarity, String(number));
      assert.equal(equipBlock(gift, 'warrior', 40, content, 40), null, String(number));
      assert.deepEqual([chest.round.chests, chest.round.item], [number, gift.id]);
      assert.deepEqual(chest.items.map((one) => one.id), own.map((one) => one.id));
      assert.ok(character.bag.some((one) => one.id === gift.id && one.rarity === rarity));
      // The title comes with the fiftieth alone, and can be worn at once.
      assert.deepEqual(chest.round.titles, number === 50 || number === 55 || number === 100 ? ['Strażniczka Bramy'] : []);
      assert.equal(Boolean(JSON.parse((await first('SELECT achievements FROM characters WHERE id = ?', id)).achievements)['gate-warden']), number >= 50);
    }
    // Who had the title already gets no second one.
    const id = await greatAfter(54);
    await run("UPDATE characters SET achievements = '{\"gate-warden\":7}' WHERE id = ?", id);
    assert.deepEqual(ok(await claimGreat()).chest.round.titles, []);
    assert.equal(JSON.parse((await first('SELECT achievements FROM characters WHERE id = ?', id)).achievements)['gate-warden'], 7);
    const { achievements } = ok(await as('ada', 'GET', '/api/achievements'));
    const warden = achievements.groups.find((group) => group.id === 'guild').list.find((one) => one.id === 'gate-warden');
    assert.deepEqual([warden.done, warden.title], [true, 'Strażniczka Bramy']);
    ok(await as('ada', 'POST', '/api/achievements/title', { id: 'gate-warden' }));
  });

  test('the item of a round number is the same at every try, comes once from many taps, and waits with the chest for room in the bag', async () => {
    await view('ada');
    const id = await greatAfter(9);
    // Three taps at once: one chest, two items.
    const taps = await Promise.all([claimGreat(), claimGreat(), claimGreat()]);
    assert.equal(taps.filter((tap) => tap.status === 200).length, 1, JSON.stringify(taps.map(codeOf)));
    const drawn = await itemsOf(id);
    assert.equal(drawn.length, 2);
    const { data: filler } = await first('SELECT data FROM items WHERE character_id = ? ORDER BY id LIMIT 1', id);
    // One free place is not enough for two items: nothing is opened, and the text says why.
    await greatAfter(9);
    const capacity = content.balance.items.bagSlots;
    await (await db()).batch(await Promise.all(Array.from({ length: capacity - 1 }, async () => (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(id, filler, now))));
    const short = await claimGreat();
    assert.deepEqual([short.status, codeOf(short), short.data.error.message], [409, 'bagFull', rules.texts.errors.bagShort]);
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_map_chests')).n, 9);
    await run('DELETE FROM items WHERE id = (SELECT MIN(id) FROM items WHERE character_id = ?)', id);
    ok(await claimGreat());
    assert.deepEqual((await itemsOf(id)).slice(-2).map(({ id: _, ...item }) => item), drawn.map(({ id: _, ...item }) => item));
  });

  test('two great chests opened at once are two numbers: the item of the tenth comes once', async () => {
    await view('ada');
    // Last week's map of this guild, its Serce taken too.
    await run("INSERT INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at) SELECT guild_id, '2027-01-04', starts, land_id, bands, map, created_at FROM guild_maps WHERE week = ? AND guild_id <> 999", week);
    await run('UPDATE guild_members SET joined_at = 1');
    const both = ['2027-01-04', week];
    const id = await greatAfter(9, { weeks: both });
    assert.deepEqual((await view('ada')).chests.filter((one) => one.great).map((one) => one.week).sort(), both);
    const taps = await Promise.all(both.map((one) => claimGreat(one)));
    assert.ok(taps.some((tap) => tap.status === 200), JSON.stringify(taps.map(codeOf)));
    for (const [index, tap] of taps.entries()) if (tap.status !== 200) ok(await claimGreat(both[index]));
    const own = await itemsOf(id);
    assert.equal(own.length, 3);
    assert.equal((await view('ada')).road.opened, 11);
  });

  test('the road shows every chest of its stretch that brings something, and the next stretch after it', async () => {
    await view('ada');
    await greatAfter(0, { owned: [] });
    const { road } = await view('ada');
    assert.equal(road.opened, 0);
    assert.deepEqual(road.gifts.map((gift) => gift.chests), [1, 3, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
    assert.deepEqual(road.gifts.map((gift) => gift.item?.rarity ?? null), [null, 'legendary', 'legendary', 'mythic', 'legendary', 'mythic', 'legendary', 'mythic', 'legendary', 'mythic', 'legendary', 'divine']);
    assert.deepEqual(road.gifts.flatMap((gift) => gift.ornaments.map((one) => [gift.chests, one.id])), [[1, 'bg-expedition'], [5, 'aura-expedition'], [10, 'stone-warden'], [20, 'frame-gate'], [25, 'simargl-pup'], [30, 'bear'], [40, 'bg-heart']]);
    assert.deepEqual(road.gifts.at(-1).titles, ['Strażniczka Bramy']);
    for (const { item } of road.gifts) if (item) assert.ok(content.basesById[item.look] && item.name && item.color, JSON.stringify(item));
    await greatAfter(50);
    const after = (await view('ada')).road;
    assert.deepEqual([after.opened, after.gifts.map((gift) => gift.chests)], [50, [55, 60, 65, 70, 75, 80, 85, 90, 95, 100]]);
  });

  test('the tenth brings the Kamienny Strażnik beside its item, the twenty-fifth the Młody Simargł, and they go along at once', async () => {
    await view('ada');
    for (const [number, pet, name, owned] of [[10, 'stone-warden', 'Chowaniec: Kamienny Strażnik', ['bg-expedition', 'aura-expedition']], [25, 'simargl-pup', 'Chowaniec: Młody Simargł', ['bg-expedition', 'aura-expedition', 'stone-warden', 'frame-gate']]]) {
      const id = await greatAfter(number - 1, { owned });
      const { chest } = ok(await claimGreat());
      assert.deepEqual([chest.gifts, chest.items.length], [[{ id: pet, kind: 'pet', name }], 2]);
      assert.deepEqual(JSON.parse((await first('SELECT cosmetics FROM characters WHERE id = ?', id)).cosmetics).owned, [...owned, pet]);
      ok(await as('ada', 'POST', '/api/cosmetics/pets', { pets: [pet], portrait: pet }));
    }
  });

  test('an ornament put on the road later comes with the next great chest, also for who is past its number', async () => {
    await view('ada');
    const id = await greatAfter(7, { owned: ['bg-expedition'] });
    const { chest } = ok(await claimGreat());
    assert.deepEqual([chest.round.chests, chest.round.item, chest.gifts.map((gift) => gift.id)], [8, null, ['aura-expedition']]);
    assert.deepEqual(JSON.parse((await first('SELECT cosmetics FROM characters WHERE id = ?', id)).cosmetics).owned, ['bg-expedition', 'aura-expedition']);
  });

  test('a five fights with the Sala Trofeów of each of its people, as in the other fights of the guild', async () => {
    const seen = await view('ada');
    const { monsterId } = seen.map.places[0];
    const creature = content.monstersById[monsterId];
    const id = await idOf('Ada');
    await run('UPDATE characters SET met = ? WHERE id = ?', JSON.stringify(Object.values(content.monstersById).filter((one) => one.family === creature.family).map((one) => one.id)), id);
    await run("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at) VALUES (?, 'trophy-hall', 10, 1, 1, 1)", id);
    await strength(EASY);
    ok(await seat('ada', 1));
    ok(await seat('borys', 1));
    const crew = JSON.parse((await first('SELECT crew FROM guild_fives')).crew);
    const own = crew.find((one) => one.id === id);
    assert.ok(own.trophies[monsterId] > 0, JSON.stringify(own.trophies));
    assert.deepEqual(crew.find((one) => one.id !== id && one.role === 'seat').trophies, {});
  });

  test('a full bag leaves the great chest shut, and a removed character leaves nothing behind', async () => {
    await view('ada');
    await strength(EASY);
    const { id: mapId } = await first('SELECT id FROM guild_maps WHERE week = ?', week);
    await run('INSERT INTO guild_map_places (map_id, place, done_at, fame) VALUES (?, 100, ?, 60) ON CONFLICT (map_id, place) DO UPDATE SET done_at = excluded.done_at', mapId, now);
    const id = await idOf('Ada');
    const item = JSON.stringify({ base: 'sword', slot: 'weapon', level: 1, rarity: 'common', affixes: [], min: 1, max: 2 });
    await (await db()).batch(await Promise.all(Array.from({ length: 200 }, async () => (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(id, item, now))));
    assert.equal(codeOf(await as('ada', 'POST', '/api/guild/map/claim', { week })), 'bagFull');
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_map_chests')).n, 0);
    ok(await seat('ada', 1));
    ok(await as('ada', 'DELETE', '/api/character'));
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_five_members')).n, 0);
    // The five it left empty goes away at its hour, and holds up nothing.
    now = at(1, 9);
    await cron();
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_fives')).n, 0);
  });

  test('on Saturday the fives go by 20:00, on Sunday at noon and by 20:00, and later none', async () => {
    await echoes(3);
    now = at(5, 15);
    await active();
    await view('ada');
    await strength(EASY);
    assert.equal(ok(await seat('ada', 1)).map.fives[0].leavesBy, at(5, 20));
    now = at(5, 20, 30);
    await cron();
    assert.equal(ok(await seat('borys', 1)).map.fives[1].leavesBy, at(6, 0));
    now = at(6, 8);
    await active();
    assert.equal(ok(await seat('ada', 1)).map.fives.at(-1).leavesBy, at(6, 12));
    now = at(6, 13);
    await active();
    assert.equal(ok(await seat('borys', 1)).map.fives.at(-1).leavesBy, at(6, 20));
    now = at(6, 20);
    await player('cela');
    await join('cela');
    assert.equal(codeOf(await seat('cela', 1)), 'closed');
    const { map } = await view('cela');
    assert.equal(map.leavesBy, null);
    assert.equal(map.fives.at(-1).state, 'road');
    // The last ones come home as the week ends, and count for it.
    now = at(7, 9);
    await view('ada');
    assert.equal((await first("SELECT COUNT(*) AS n FROM guild_fives WHERE state <> 'home'")).n, 0);
  });

  // The release on each day of a week, at three hours: no guild has a map
  // of the week before, so the first look of any guild is the first day.
  const HOURS = [5 * 60000, 13 * HOUR + 40 * 60000, 23 * HOUR + 55 * 60000];
  for (let day = 0; day < 7; day++) {
    test(`the first map of the game starts on day ${day + 1} of the week, and the next one is whole`, async () => {
      await run('DELETE FROM guild_maps');
      now = monday + day * DAY + HOURS[day % 3];
      await active();
      const { map } = await view('ada');
      assert.deepEqual([map.day, map.starts], [day, day]);
      assert.ok(map.places.length >= 1 && map.places.length <= rules.size.rows[6 - day], `${map.places.length}`);
      assert.equal(map.heart.doors.length, day === 6 ? 0 : 1);
      assert.equal(map.places[0].state, 'open');
      // A guild whose first look comes later that week has the same first day; one founded later its own.
      const later = Math.min(monday + 6 * DAY + 10 * HOUR, now + DAY);
      await run('DELETE FROM guild_maps');
      await run("INSERT INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at) VALUES (998, ?, ?, 'windfalls', '[]', '{\"places\":[],\"doors\":[]}', ?)", week, day, now);
      if (later > now) {
        now = later;
        assert.equal((await view('ada')).map.starts, day);
        await run('DELETE FROM guild_maps WHERE guild_id <> 998');
        await run('UPDATE guilds SET created_at = ?', now);
        assert.equal((await view('ada')).map.starts, Math.floor((now - monday) / DAY));
      }
      if (day < 6) {
        // The great chest is smaller by the days gone.
        const { id: mapId, map: text } = await first('SELECT id, map FROM guild_maps WHERE guild_id <> 998');
        const { days } = JSON.parse(text);
        if (days > 0) {
          await run('INSERT INTO guild_map_places (map_id, place, done_at) VALUES (?, 100, ?)', mapId, now);
          const { chest } = ok(await as('ada', 'POST', '/api/guild/map/claim', { week }));
          const whole = goldInChest(rules.great.gold, 40, content);
          assert.equal(chest.gold, Math.round(whole * greatShare({ doors: 1, fallen: 1, days })));
        }
      }
      now = at(7, 0, 5);
      await active();
      const next = await view('ada');
      assert.deepEqual([next.map.starts, next.map.places.length, next.map.heart.doors.length], [0, 3, 1]);
    });
  }
});
