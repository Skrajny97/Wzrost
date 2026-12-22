// The place of the brotherhoods through the API (src/server/brotherhood-place.js): made at the first look, gathered once, fed from the
// Spiżarnia, and nothing of it without the Bractwa module. The names are synthetic.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;

for (const on of [true, false]) {
  describe(`the brotherhoods' place, ${on ? 'with' : 'without'} the Bractwa module`, () => {
    const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ...(on && { BROTHERHOODS: 'on' }) });
    let cookie;
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();
    const state = async () => JSON.parse((await (await db()).prepare('SELECT state FROM brotherhood_places').first()).state);
    // As if the last look had been so many hours ago.
    const back = async (hours) => {
      const place = await state();
      for (const room of Object.values(place.rooms)) Object.assign(room, { since: room.since - hours * HOUR, gathered: room.gathered - hours * HOUR });
      place.pot.at -= hours * HOUR;
      await (await db()).prepare('UPDATE brotherhood_places SET state = ?').bind(JSON.stringify(place)).run();
    };

    beforeEach(async () => {
      ({ cookie } = await signUp('sasiadka'));
      await call('POST', '/api/character', { cookie, body: { name: 'Radosta', classId: 'warrior', appearance: 'female' } });
      await (await db()).prepare(`UPDATE characters SET level = 60, class_level = 30, tutorial = NULL, gold = 1000, pantry = '{"turnip": 40, "carp": 2}'`).run();
    });

    if (!on) {
      test('its addresses are not there', async () => {
        for (const [method, path] of [['GET', ''], ['POST', '/gather'], ['POST', '/feed'], ['POST', '/send'], ['POST', '/build']]) assert.equal((await call(method, `/api/brotherhoods/place${path}`, { cookie, ...(method === 'POST' && { body: {} }) })).status, 404);
        assert.equal((await (await db()).prepare('SELECT COUNT(*) AS n FROM brotherhood_places').first()).n, 0);
      });
      return;
    }

    test('the first look makes four huts of a room each, and the next one shows the same place', async () => {
      const first = await call('GET', '/api/brotherhoods/place', { cookie });
      assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 300));
      const { place } = first.data;
      assert.deepEqual(place.huts.map((hut) => [hut.id, hut.floors.map((room) => room.id), hut.cellar]), [
        ['hunters', ['kitchen'], null],
        ['merchants', ['counting-room'], null],
        ['herbalists', ['herb-room'], null],
        ['smiths', ['forge'], null],
      ]);
      assert.equal(place.people.length, 6);
      assert.deepEqual([...place.huts[3].floors[0].people].sort(), ['gniewko', 'twardosz']);
      assert.ok(place.huts.every((hut) => hut.floors.every((room) => room.ready === null)), 'nothing is ready at once');
      const again = await call('GET', '/api/brotherhoods/place', { cookie });
      assert.deepEqual(again.data.place.people, place.people);
    });

    test('what is ready goes to the character once, and the good shown is the one given', async () => {
      await call('GET', '/api/brotherhoods/place', { cookie });
      assert.equal((await call('POST', '/api/brotherhoods/place/gather', { cookie, body: { room: 'counting-room' } })).status, 409);
      await back(20);
      const { place } = (await call('GET', '/api/brotherhoods/place', { cookie })).data;
      const { ready } = place.huts[1].floors[0];
      assert.equal(ready.kind, 'gold');
      const before = (await row()).gold;
      const taps = await Promise.all([1, 2].map(() => call('POST', '/api/brotherhoods/place/gather', { cookie, body: { room: 'counting-room' } })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const { gathered } = taps.find((one) => one.status === 200).data;
      assert.deepEqual([gathered[0].kind, gathered.length], ['gold', 1]);
      assert.equal((await row()).gold, before + gathered[0].count);
      // The rest at once.
      const all = await call('POST', '/api/brotherhoods/place/gather', { cookie, body: { all: true } });
      assert.equal(all.status, 200);
      const shown = Object.fromEntries(place.huts.flatMap((hut) => hut.floors).filter((room) => room.ready && room.id !== 'counting-room').map((room) => [room.id, room.ready.key]));
      assert.deepEqual(Object.fromEntries(all.data.gathered.map((good) => [good.room, good.key])), shown);
    });

    test('every room of a finished place gives something the character can hold', async () => {
      await call('GET', '/api/brotherhoods/place', { cookie });
      const place = await state();
      for (const { id } of content.brotherhoodPlace.rooms) place.rooms[id] = { level: 3, since: Date.now(), kept: 0, gathered: Date.now(), round: 0 };
      // Somebody at work in each room, whatever their trade.
      const rooms = content.brotherhoodPlace.rooms.filter((room) => room.gives.kind).map((room) => room.id);
      content.brotherhoodPlace.people.forEach(({ id }, index) => (place.people[id] = { room: rooms[index % rooms.length], points: 0 }));
      await (await db()).prepare('UPDATE brotherhood_places SET state = ?').bind(JSON.stringify(place)).run();
      await back(23);
      const answer = await call('POST', '/api/brotherhoods/place/gather', { cookie, body: { all: true } });
      assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
      assert.ok(answer.data.gathered.length >= rooms.length - 2, JSON.stringify(answer.data.gathered.map((good) => good.room)));
      assert.ok(answer.data.gathered.every((good) => good.count > 0 && (good.name || good.kind === 'gold')));
      const after = await row();
      const stores = { herb: 'herbs', potion: 'potions', mineral: 'minerals', material: 'materials', part: 'parts', fish: 'pantry', crop: 'pantry', dish: 'pantry' };
      for (const { kind, key, count } of answer.data.gathered) if (kind !== 'gold') assert.ok(JSON.parse(after[stores[kind]])[key] >= count, `${kind} ${key}`);
    });

    test('a person goes to another room, in a full one two change places, and a master stays', async () => {
      const { place } = (await call('GET', '/api/brotherhoods/place', { cookie })).data;
      const gniewko = place.people.find((one) => one.id === 'gniewko');
      assert.deepEqual(Object.fromEntries(Object.entries(gniewko.prospects).map(([id, one]) => [id, [one.mark, one.leaves]])), { kitchen: [0, 'stronislawa'], 'counting-room': [0, null], 'herb-room': [0, null], forge: [2, null] });
      assert.deepEqual(place.people.find((one) => one.id === 'twardosz').prospects, {});
      const sent = await call('POST', '/api/brotherhoods/place/send', { cookie, body: { person: 'gniewko', room: 'herb-room' } });
      assert.equal(sent.status, 200, JSON.stringify(sent.data).slice(0, 300));
      assert.equal(sent.data.place.people.find((one) => one.id === 'gniewko').room, 'herb-room');
      // A full kitchen: they change places.
      const people = (await call('POST', '/api/brotherhoods/place/send', { cookie, body: { person: 'gniewko', room: 'kitchen' } })).data.place.people;
      assert.deepEqual(['gniewko', 'stronislawa'].map((id) => people.find((one) => one.id === id).room), ['kitchen', 'herb-room']);
      assert.equal((await call('POST', '/api/brotherhoods/place/send', { cookie, body: { person: 'twardosz', room: 'herb-room' } })).status, 409);
      assert.equal((await call('POST', '/api/brotherhoods/place/send', { cookie, body: { person: 'nawojka', room: 'herb-room' } })).status, 404);
    });

    test('a room is built for what it costs, one at a time, and somebody moves in after', async () => {
      const looked = (await call('GET', '/api/brotherhoods/place', { cookie })).data.place;
      const beds = looked.builds.find((one) => one.room === 'smiths-beds');
      assert.equal(beds.enough, false);
      assert.equal((await call('POST', '/api/brotherhoods/place/build', { cookie, body: { room: 'smiths-beds' } })).status, 409);
      assert.equal((await call('POST', '/api/brotherhoods/place/build', { cookie, body: { room: 'gallery' } })).status, 404, 'no cellar at first');
      const good = beds.costs.find((cost) => cost.kind !== 'resource');
      await (await db()).prepare('UPDATE characters SET resources = ?, minerals = ?').bind(JSON.stringify({ wood: 9000, stone: 9000, 'iron-ore': 9000 }), JSON.stringify({ [good.key]: good.count + 1 })).run();
      const taps = await Promise.all([1, 2].map(() => call('POST', '/api/brotherhoods/place/build', { cookie, body: { room: 'smiths-beds' } })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409], JSON.stringify(taps.map((one) => one.data.error)));
      const after = await row();
      for (const { kind, key, count } of beds.costs) if (kind === 'resource') assert.equal(JSON.parse(after.resources)[key], 9000 - count);
      assert.equal(JSON.parse(after.minerals)[good.key], 1);
      const { place } = taps.find((one) => one.status === 200).data;
      assert.deepEqual([place.site.room, place.site.level, place.builds.length], ['smiths-beds', 1, 0]);
      // Its time over, the room stands and the works count.
      const kept = await state();
      kept.site.until = Date.now() - 1000;
      kept.works = 3;
      kept.day.id = '2020-01-01';
      await (await db()).prepare('UPDATE brotherhood_places SET state = ?').bind(JSON.stringify(kept)).run();
      const done = (await call('GET', '/api/brotherhoods/place', { cookie })).data.place;
      assert.deepEqual(done.huts[3].floors.map((room) => room.id), ['forge', 'smiths-beds']);
      assert.equal(done.site, null);
      assert.equal(done.people.length, 7);
      assert.deepEqual(done.people.filter((one) => !one.room).map((one) => one.id), ['mszczuj']);
    });

    test('the pot takes food from the Spiżarnia, no more than it holds, and refuses the rest', async () => {
      const { pot } = (await call('GET', '/api/brotherhoods/place', { cookie })).data.place;
      assert.deepEqual(pot.food.map((good) => [good.id, good.count]), [['turnip', 40], ['carp', 2]]);
      const fed = await call('POST', '/api/brotherhoods/place/feed', { cookie, body: { id: 'turnip', count: 12 } });
      assert.equal(fed.status, 200, JSON.stringify(fed.data).slice(0, 300));
      assert.equal(JSON.parse((await row()).pantry).turnip, 28);
      assert.ok(fed.data.place.pot.portions >= 11);
      assert.ok(fed.data.place.pot.until > fed.data.place.now + 47 * HOUR);
      // What stood ready over the rooms is there after the meal too.
      await back(20);
      const readyIn = (view) => Object.fromEntries(view.huts.flatMap((hut) => hut.floors).map((room) => [room.id, room.ready && [room.ready.key, room.ready.count]]));
      const before = readyIn((await call('GET', '/api/brotherhoods/place', { cookie })).data.place);
      assert.ok(Object.values(before).some(Boolean));
      const again = await call('POST', '/api/brotherhoods/place/feed', { cookie, body: { id: 'turnip', count: 6 } });
      assert.deepEqual(readyIn(again.data.place), before);
      assert.equal((await call('POST', '/api/brotherhoods/place/feed', { cookie, body: { id: 'mugwort', count: 1 } })).status, 400);
      assert.equal((await call('POST', '/api/brotherhoods/place/feed', { cookie, body: { id: 'carp', count: 3 } })).status, 400);
      const both = await call('POST', '/api/brotherhoods/place/feed', { cookie, body: { id: 'carp', count: 2 } });
      assert.equal(both.status, 200);
      assert.equal(JSON.parse((await row()).pantry).carp, undefined);
    });
  });
}
