// Somebody else's Obóz or Warownia, to look at from the screen of its Chata
// (src/server/camp-visit.js; DECISIONS.md, „Czyjś Obóz z jego Chaty”): what stands
// there with its levels, the look worn and the decorations kept on, and nothing of
// what is its player's own business. The names are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { visitCamp } from '../src/server/camp-visit.js';
import { readFeatures } from '../src/server/features.js';
import { content } from './helpers/content.js';
import { FLAGS, HOUR, NOON, code, setting } from './helpers/house.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

describe('a look at somebody’s camp', () => {
  const server = useServer({ ...FLAGS, HOUSE: 'on', CAMP_BOARD: 'on', TEST_CLOCK: 'on' });
  const { call, db } = server;
  const { run, player, stand } = setting(server);
  let ala;
  let bolek;
  const visit = (who, name, now = NOON) => call('GET', `/api/house/camp/${encodeURIComponent(name)}`, { cookie: who.cookie, now });
  const seen = async (who, name, now = NOON) => (await visit(who, name, now)).data.camp;
  const build = (who, id, level, endsAt = 1) => run('INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, ?, ?, ?, ?)', who.id, id, level, endsAt - 1, endsAt);
  const levels = ({ buildings }) => Object.fromEntries(buildings.filter(({ level }) => level > 0).map(({ id, level }) => [id, level]));

  beforeEach(async () => {
    ala = await player('Ala');
    bolek = await player('Bolek');
  });

  test('it opens from a Chata that stands, to anybody signed in', async () => {
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_house']);
    await stand(ala, 2);
    assert.equal((await visit(bolek, 'ala')).data.camp.name, 'Ala');
    assert.equal((await visit(ala, 'Ala')).status, 200);
    assert.deepEqual(await code(visit(bolek, 'Nikt')), [404, 'no_character']);
    assert.deepEqual(await code(call('GET', '/api/house/camp/Ala', { now: NOON })), [401, 'unauthorized']);
    await run("UPDATE characters SET role = 'parked' WHERE id = ?", ala.id);
    assert.deepEqual(await code(visit(bolek, 'Ala')), [404, 'no_character']);
  });

  test('every building at the level it stands at now, the one being raised still at the one before, and the Chata among them', async () => {
    await stand(ala, 3, {}, { looks: { house: 'red' }, owned: { house: ['red'] } });
    await build(ala, 'camp', 6);
    await build(ala, 'sawmill', 9);
    await build(ala, 'mine', 5, NOON + HOUR);
    const camp = await seen(bolek, 'Ala');
    assert.deepEqual(levels(camp), { sawmill: 9, mine: 4, house: 3 });
    assert.deepEqual([camp.level, camp.fortress, camp.settlement, camp.underway, camp.style], [6, false, true, 'mine', null]);
    assert.deepEqual(camp.buildings.find(({ id }) => id === 'house'), { id: 'house', name: content.house.building.name, level: 3, outside: 'red' });
    // An empty place is one of the board's too, and those of the Warownia only once there is one.
    assert.equal(camp.buildings.find(({ id }) => id === 'quarry').level, 0);
    assert.ok(!camp.buildings.some(({ id }) => id === 'watchtower'));
    assert.deepEqual([levels(await seen(bolek, 'Ala', NOON + HOUR)).mine, (await seen(bolek, 'Ala', NOON + HOUR)).underway], [5, null]);
    // Not a word of its stores, its costs or its time.
    assert.ok(!/cost|store|amount|perHour|production|endsAt|minutes|queue|resources|points/i.test(JSON.stringify(camp)), JSON.stringify(camp));
  });

  test('a Warownia is told apart, on the screen of the Chata already, and brings its own buildings', async () => {
    await stand(ala, 5);
    const house = async () => (await call('GET', '/api/house/visit/Ala', { cookie: bolek.cookie, now: NOON })).data.visit.fortress;
    assert.equal(await house(), false);
    await build(ala, 'fortress', 1, NOON + HOUR);
    assert.deepEqual([await house(), (await seen(bolek, 'Ala')).fortress], [false, false]);
    await build(ala, 'fortress', 1);
    await build(ala, 'watchtower', 4);
    const camp = await seen(bolek, 'Ala');
    assert.deepEqual([await house(), camp.fortress, levels(camp).watchtower], [true, true, 4]);
  });

  test('the look worn and the decorations kept on, as its player has them', async () => {
    await stand(ala, 1);
    const [on, off] = Object.keys(content.winter.decorations);
    await run('UPDATE characters SET cosmetics = ?, winter = ? WHERE id = ?', JSON.stringify({ owned: ['camp-style-future'], campStyle: 'camp-style-future' }), JSON.stringify({ decorations: [on, off], off: [off], apart: true }), ala.id);
    const camp = await seen(bolek, 'Ala');
    assert.equal(camp.style, 'future');
    assert.deepEqual(camp.decorations, [{ spot: content.winter.decorations[on].spot, art: content.winter.decorations[on].art }]);
    assert.deepEqual([(await seen(ala, 'Bolek')) ?? null], [null]);
  });

  test('the whole of it comes with the one question of its request', async () => {
    await stand(ala, 4);
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const { DB, count } = rounds(await db());
    await visitCamp({ env: { DB }, request: new Request('https://insightrpg.com/api/house/camp/Ala', { headers: { Cookie: bolek.cookie } }), now: NOON, params: { name: 'Ala' } });
    assert.equal(count(), 1);
  });
});
