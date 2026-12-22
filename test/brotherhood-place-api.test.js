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
      place.at -= hours * HOUR;
      for (const room of Object.values(place.rooms)) room.gathered -= hours * HOUR;
      for (const site of place.sites) site.until -= hours * HOUR;
      for (const one of Object.values(place.people)) if (one.asleep) one.asleep -= hours * HOUR;
      await keep(place);
    };
    const keep = async (place) => (await db()).prepare('UPDATE brotherhood_places SET state = ?').bind(JSON.stringify(place)).run();
    const look = async () => (await call('GET', '/api/brotherhoods/place', { cookie })).data.place;
    const post = (what, body = {}) => call('POST', `/api/brotherhoods/place/${what}`, { cookie, body });
    const roomIn = (view, id) => view.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]).find((room) => room.id === id);

    beforeEach(async () => {
      ({ cookie } = await signUp('sasiadka'));
      await call('POST', '/api/character', { cookie, body: { name: 'Radosta', classId: 'warrior', appearance: 'female' } });
      await (await db()).prepare(`UPDATE characters SET level = 60, class_level = 30, tutorial = NULL, gold = 1000, pantry = '{"turnip": 40, "carp": 2}'`).run();
    });

    if (!on) {
      test('its addresses are not there', async () => {
        for (const [method, path] of [['GET', ''], ['POST', '/gather'], ['POST', '/feed'], ['POST', '/send'], ['POST', '/build'], ['POST', '/aim'], ['POST', '/wagon'], ['POST', '/supper'], ['POST', '/brew']]) assert.equal((await call(method, `/api/brotherhoods/place${path}`, { cookie, ...(method === 'POST' && { body: {} }) })).status, 404);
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
      await look();
      const place = await state();
      const rooms = content.brotherhoodPlace.rooms.filter((room) => room.kind).map((room) => room.id);
      for (const { id } of content.brotherhoodPlace.rooms) place.rooms[id] = { ...place.rooms.kitchen, level: 3, aim: 'you', make: place.rooms[id]?.make ?? null };
      // Somebody at work in each room, whatever their trade.
      content.brotherhoodPlace.people.forEach(({ id }, index) => (place.people[id] = { room: rooms[index % rooms.length], points: 0, tired: 0 }));
      await keep(place);
      // Each told to make the last of what it offers.
      for (const id of rooms) {
        const { offers } = roomIn(await look(), id);
        assert.ok(offers.length >= 1 && offers.every((good) => good.name || good.kind === 'gold'), id);
        assert.equal((await post('aim', { room: id, aim: 'you', make: offers.at(-1).key })).status, 200, id);
      }
      await back(23);
      const answer = await post('gather', { all: true });
      assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
      assert.ok(answer.data.gathered.length >= rooms.length - 3, JSON.stringify(answer.data.gathered.map((good) => good.room)));
      assert.ok(answer.data.gathered.every((good) => good.count > 0 && (good.name || good.kind === 'gold')));
      const after = await row();
      const stores = { herb: 'herbs', potion: 'potions', mineral: 'minerals', material: 'materials', part: 'parts', fish: 'pantry', crop: 'pantry', dish: 'pantry' };
      for (const { kind, key, count } of answer.data.gathered) if (kind !== 'gold') assert.ok(JSON.parse(after[stores[kind]])[key] >= count, `${kind} ${key}`);
    });

    test('a room is told whom it works for and what it makes, and only what it can', async () => {
      const kitchen = roomIn(await look(), 'kitchen');
      assert.deepEqual([kitchen.aim, kitchen.house], ['house', 'food']);
      assert.ok(kitchen.aDay.house.food > 0);
      const told = await post('aim', { room: 'kitchen', aim: 'you', make: kitchen.offers[0].key });
      assert.equal(told.status, 200, JSON.stringify(told.data).slice(0, 300));
      assert.deepEqual([roomIn(told.data.place, 'kitchen').aim, roomIn(told.data.place, 'kitchen').makes.key], ['you', kitchen.offers[0].key]);
      // The Professions of a new character know the simplest dishes only.
      assert.ok(kitchen.offers.every(({ key }) => content.dishesById[key].level <= 1));
      assert.equal((await post('aim', { room: 'kitchen', aim: 'you', make: 'mokosh-feast' })).status, 400);
      assert.equal((await post('aim', { room: 'kitchen', aim: 'market' })).status, 400);
      assert.equal((await post('aim', { room: 'smiths-beds', aim: 'house' })).status, 404);
    });

    test('a person goes to another room, in a full one two change places, and a master stays', async () => {
      const place = await look();
      const gniewko = place.people.find((one) => one.id === 'gniewko');
      assert.deepEqual(Object.fromEntries(Object.entries(gniewko.prospects).map(([id, one]) => [id, [one.mark, one.leaves]])), { kitchen: [0, 'stronislawa'], 'counting-room': [0, null], 'herb-room': [0, null], forge: [2, null] });
      assert.deepEqual(place.people.find((one) => one.id === 'twardosz').prospects, {});
      const sent = await post('send', { person: 'gniewko', room: 'herb-room' });
      assert.equal(sent.status, 200, JSON.stringify(sent.data).slice(0, 300));
      assert.equal(sent.data.place.people.find((one) => one.id === 'gniewko').room, 'herb-room');
      // A full kitchen: they change places.
      const { people } = (await post('send', { person: 'gniewko', room: 'kitchen' })).data.place;
      assert.deepEqual(['gniewko', 'stronislawa'].map((id) => people.find((one) => one.id === id).room), ['kitchen', 'herb-room']);
      assert.equal((await post('send', { person: 'twardosz', room: 'herb-room' })).status, 409);
      assert.equal((await post('send', { person: 'nawojka', room: 'herb-room' })).status, 404);
    });

    test('a room is built for what it costs, by somebody, one at a time, and the tired sleep in it after', async () => {
      const looked = await look();
      const beds = looked.builds.find((one) => one.room === 'smiths-beds');
      assert.equal(beds.enough, false, 'no wood yet');
      assert.equal((await post('build', { room: 'smiths-beds' })).status, 409);
      assert.equal((await post('build', { room: 'gallery' })).status, 404, 'no cellar at first');
      await (await db()).prepare('UPDATE characters SET resources = ?').bind(JSON.stringify({ wood: 900, stone: 900 })).run();
      assert.equal((await post('build', { room: 'smiths-beds', by: 'twardosz' })).status, 409, 'a master does not build');
      const taps = await Promise.all([1, 2].map(() => post('build', { room: 'smiths-beds', by: 'gniewko' })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409], JSON.stringify(taps.map((one) => one.data.error)));
      const cost = Object.fromEntries(beds.costs.map(({ key, count }) => [key, count]));
      const paid = JSON.parse((await row()).resources);
      assert.deepEqual([paid.wood, paid.stone], [900 - cost.wood, 900 - cost.stone]);
      const { place } = taps.find((one) => one.status === 200).data;
      assert.deepEqual([place.sites[0].room, place.sites[0].by, place.builds.length], ['smiths-beds', 'gniewko', 0]);
      assert.ok(place.house.food.have <= looked.house.food.have - cost.food + 1);
      assert.equal(place.people.find((one) => one.id === 'gniewko').builds, 'smiths-beds');
      // Its time over, the room stands and the works count.
      await back(beds.hours + 1);
      await look();
      const kept = await state();
      kept.works = 3;
      kept.day.id = '2020-01-01';
      kept.people.stronislawa.tired = 6;
      await keep(kept);
      const done = await look();
      assert.deepEqual(done.huts[3].floors.map((room) => room.id), ['forge', 'smiths-beds']);
      assert.equal(done.sites.length, 0);
      assert.deepEqual(done.people.filter((one) => !one.room).map((one) => one.id), ['mszczuj']);
      const asleep = await post('send', { person: 'stronislawa', room: 'smiths-beds' });
      assert.equal(asleep.status, 200, JSON.stringify(asleep.data).slice(0, 300));
      assert.deepEqual(roomIn(asleep.data.place, 'smiths-beds').asleep, ['stronislawa']);
      assert.deepEqual(roomIn(asleep.data.place, 'kitchen').people, ['jarogniew']);
    });

    test('the wagon brings what was asked once, and a gem for one character of an account at a time', async () => {
      await look();
      const kept = await state();
      kept.wagon = { load: 3, back: 'timber', until: null, comes: { back: 'timber', hours: 2 } };
      await keep(kept);
      const { wagon } = await look();
      const { wood = 0 } = JSON.parse((await row()).resources);
      assert.deepEqual(wagon.ready.map((good) => good.key), ['wood', 'stone']);
      const taps = await Promise.all([1, 2].map(() => post('gather', { room: 'wagon' })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      assert.equal(JSON.parse((await row()).resources).wood, wood + wagon.ready[0].count);
      assert.equal((await post('wagon', { back: 'gem' })).status, 200);
      assert.equal((await post('wagon', { back: 'horse' })).status, 400);
      // Another character of the same account has the gem already.
      const base = await db();
      await base.prepare("UPDATE characters SET role = 'aside'").run();
      await call('POST', '/api/character', { cookie, body: { name: 'Mirka', classId: 'mage', appearance: 'female' } });
      await base.prepare("UPDATE characters SET level = 60, tutorial = NULL WHERE role = 'player'").run();
      await look();
      const second = await post('wagon', { back: 'gem' });
      assert.deepEqual([second.status, second.data.error.code], [409, 'gem_elsewhere'], JSON.stringify(second.data).slice(0, 300));
      assert.equal((await post('wagon', { back: 'gold' })).status, 200);
    });

    test('the house takes food from the Spiżarnia, no more than it holds, and refuses the rest', async () => {
      const first = await look();
      assert.deepEqual(first.pantry.map((good) => [good.id, good.count]), [['turnip', 40], ['carp', 2]]);
      const fed = await post('feed', { id: 'turnip', count: 12 });
      assert.equal(fed.status, 200, JSON.stringify(fed.data).slice(0, 300));
      assert.equal(JSON.parse((await row()).pantry).turnip, 28);
      assert.equal(fed.data.place.house.food.have, first.house.food.have + 12);
      // What stood ready over the rooms is there after the meal too.
      await back(20);
      const readyOver = (view) => Object.fromEntries(view.huts.flatMap((hut) => hut.floors).map((room) => [room.id, room.ready && [room.ready.key, room.ready.count]]));
      const before = readyOver(await look());
      assert.ok(Object.values(before).some(Boolean));
      const again = await post('feed', { id: 'turnip', count: 6 });
      assert.deepEqual(readyOver(again.data.place), before);
      assert.equal((await post('feed', { id: 'mugwort', count: 1 })).status, 400);
      assert.equal((await post('feed', { id: 'carp', count: 3 })).status, 400);
      assert.equal((await post('feed', { id: 'carp', count: 2 })).status, 200);
      assert.equal(JSON.parse((await row()).pantry).carp, undefined);
      const kept = await state();
      kept.stores.food = 999;
      await keep(kept);
      assert.equal((await post('feed', { id: 'turnip', count: 1 })).status, 409);
    });

    test('a supper and a brew only from the rooms grown so far', async () => {
      await look();
      assert.equal((await post('supper')).status, 409);
      assert.equal((await post('brew', { person: 'gniewko' })).status, 409);
      const kept = await state();
      kept.rooms.kitchen.level = 3;
      kept.people.gniewko.tired = 9;
      await keep(kept);
      const view = await look();
      assert.equal(view.supper.ready, true);
      const eaten = await post('supper');
      assert.equal(eaten.status, 200, JSON.stringify(eaten.data).slice(0, 300));
      assert.equal(eaten.data.place.people.find((one) => one.id === 'gniewko').tired, false);
      assert.equal((await post('supper')).status, 409);
    });
  });
}
