// The place of the brotherhoods through the API (src/server/brotherhood-place.js): made at the first look, gathered once, fed from the
// Spiżarnia, and nothing of it without the Bractwa module. The names are synthetic.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { explorationGold, itemName, waitsFrom } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
// Every request at noon: at ten in the evening the tired go to bed by
// themselves (rest.nightHour), and what the tests ask of them is refused.
const NOON = Math.floor(Date.now() / (24 * HOUR)) * 24 * HOUR + 12 * HOUR;

for (const on of [true, false]) {
  describe(`the brotherhoods' place, ${on ? 'with' : 'without'} the Bractwa module`, () => {
    const { call: ask, db, signUp } = useServer({ SETTLEMENT: 'on', TEST_CLOCK: 'on', ...(on && { BROTHERHOODS: 'on' }) });
    const call = (method, path, options) => ask(method, path, { now: NOON, ...options });
    let cookie;
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();
    const state = async () => JSON.parse((await (await db()).prepare('SELECT state FROM brotherhood_places').first()).state);
    // As if the last look had been so many hours ago.
    const back = async (hours) => {
      const place = await state();
      place.at -= hours * HOUR;
      for (const room of Object.values(place.rooms)) room.gathered -= hours * HOUR;
      for (const site of place.sites) site.until -= hours * HOUR;
      for (const one of Object.values(place.people)) for (const till of ['asleep', 'sick', 'busy', 'away']) if (one[till]) one[till] -= hours * HOUR;
      if (place.trouble) place.trouble.since -= hours * HOUR;
      for (const road of place.roads) road.until -= hours * HOUR;
      place.looked -= hours * HOUR;
      if (place.waits) place.waits -= hours * HOUR;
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
        for (const [method, path] of [['GET', ''], ['GET', '/oak'], ['POST', '/leaf'], ['POST', '/feast'], ['POST', '/gather'], ['POST', '/feed'], ['POST', '/send'], ['POST', '/build'], ['POST', '/aim'], ['POST', '/wagon'], ['POST', '/supper'], ['POST', '/brew'], ['POST', '/trouble'], ['POST', '/ask'], ['POST', '/talk'], ['POST', '/gift'], ['POST', '/medicine'], ['POST', '/scene'], ['POST', '/welcome'], ['POST', '/road'], ['POST', '/way'], ['POST', '/teach'], ['POST', '/care'], ['POST', '/tale'], ['POST', '/skip'], ['POST', '/arrive']]) assert.equal((await call(method, `/api/brotherhoods/place${path}`, { cookie, ...(method === 'POST' && { body: {} }) })).status, 404);
        assert.equal((await call('POST', '/api/test/skip-glade', { cookie, body: { minutes: 60 } })).status, 404);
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

    test('a look keeps nothing for the hours alone, and they come to the same by the next change', async () => {
      // Everybody works for the house, whose stores are low: nothing waits for the player.
      await changed((one) => {
        for (const room of Object.values(one.rooms)) Object.assign(room, { aim: 'house', make: null });
        one.stores.food = 3;
      });
      const kept = async () => (await (await db()).prepare("SELECT version, json_extract(state, '$.at') AS at FROM brotherhood_places").first());
      await back(5);
      const before = await kept();
      const [first, second] = [await look(), await look()];
      assert.deepEqual(await kept(), before);
      assert.deepEqual([first.house, first.people], [second.house, second.people]);
      assert.ok(first.house.food.have > (await state()).stores.food, 'five hours in the Kuchnia');
      const { place } = (await post('aim', { room: 'kitchen', aim: 'wagon' })).data;
      assert.equal(place.house.food.have, first.house.food.have);
      assert.deepEqual([(await kept()).version, (await kept()).at - before.at], [before.version + 1, 5 * HOUR]);
      // The dot at the Świat, though, is kept as soon as it is to show otherwise.
      await changed((one) => { one.asks = [{ person: 'gniewko', id: Object.keys(content.brotherhoodWords.people.gniewko.asks)[0], hours: 0, done: 'x' }]; });
      assert.equal((await call('GET', '/api/character', { cookie })).data.character.brotherhoodsWaiting, true);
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

    test('a master who gives a thing in the tale gives it, once', async () => {
      await look();
      const chapters = Object.fromEntries(content.settlement.brotherhoodsModule.masters.map((master) => [master.id, master.chapters.map((chapter) => chapter.id)]));
      const told = async (person, chapter) => {
        const place = await state();
        place.people[person] = { ...place.people[person], points: 5.5 * 100 + 1, tale: chapters[person].indexOf(chapter) };
        delete place.people[person].busy;
        place.day = { ...place.day, tales: 0 };
        await keep(place);
        return post('tale', { person });
      };
      await (await db()).prepare('UPDATE characters SET professions = ?').bind(JSON.stringify({ herbalism: { level: 12, xp: 0 } })).run();
      const { gifts } = content.brotherhoodPlace.tales;
      assert.equal(Object.values(gifts).flatMap((one) => Object.keys(one)).length, 7);
      const bag = async () => (await (await db()).prepare('SELECT data FROM items WHERE slot IS NULL ORDER BY id').all()).results.map((one) => JSON.parse(one.data));
      const before = (await bag()).length;
      for (const [person, one] of Object.entries(gifts)) {
        for (const [chapter, gift] of Object.entries(one)) {
          const answer = await told(person, chapter);
          assert.equal(answer.status, 200, `${person} ${chapter}: ${JSON.stringify(answer.data).slice(0, 200)}`);
          assert.equal(answer.data.told.id, chapter);
          assert.equal(answer.data.told.gift.goods.length > 0 || Boolean(answer.data.told.gift.item), true);
          if (gift.item) assert.equal(answer.data.told.gift.item.base, gift.item.base);
          // Told once more, it gives nothing.
          const again = await post('tale', { person, chapter: chapters[person].indexOf(chapter) });
          assert.equal('gift' in again.data.told, false);
        }
      }
      const now = await row();
      assert.equal(JSON.parse(now.potions)['evil-eye-brew'], 5);
      assert.equal(JSON.parse(now.parts)['star-shard'], 5);
      const herbs = JSON.parse(now.herbs);
      assert.deepEqual([herbs['fern-blossom'], herbs.comfrey, Object.keys(herbs).length], [1, 3, 1 + content.herbs.filter((herb) => herb.level <= 12).length]);
      const items = (await bag()).slice(before);
      assert.deepEqual(items.map((item) => [item.base, item.rarity, item.level, item.bound]), [
        ['fang-charm', 'epic', 60, true],
        ['aurochs-horn', 'legendary', 60, true],
        ['signet-ring', 'epic', 60, true],
        ['amber-charm', 'legendary', 60, true],
      ]);
      assert.deepEqual(items.map((item) => itemName(item, content)), ['Rysi pazur', 'Róg tura Jarogniewa', 'Pieczęć Kompanii', 'Bursztyn z muchą']);
      // A full bag: the chapter waits with its item.
      for (let i = 0; i < 80; i += 1) await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 1)').bind(now.id, JSON.stringify(items[0])).run();
      assert.equal((await told('jarogniew', 'horn')).data.error.code, 'bag_full');
      assert.equal((await state()).people.jarogniew.tale, chapters.jarogniew.indexOf('horn'));
    });

    test('a master tells a chapter of their tale a day, and one told once more whenever asked', async () => {
      const wiesna = (view) => view.people.find((one) => one.id === 'wiesna');
      const first = await look();
      assert.deepEqual(wiesna(first).tale, { done: 0, of: 7, hearts: 1, opened: false, ready: false });
      assert.ok(first.people.every((one) => Boolean(one.tale) === one.master));
      assert.equal((await post('tale', { person: 'wiesna' })).status, 409);
      const place = await state();
      place.people.wiesna.points = 60;
      place.people.gniewko.points = 60;
      await keep(place);
      const taps = await Promise.all([1, 2].map(() => post('tale', { person: 'wiesna' })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const { told, place: after } = taps.find((one) => one.status === 200).data;
      const [chapter] = content.settlement.brotherhoodsModule.masters.find((master) => master.id === 'wiesna').chapters;
      assert.deepEqual(told, { person: 'wiesna', id: chapter.id, index: 0, title: chapter.title, scene: chapter.story });
      assert.deepEqual(wiesna(after).tale, { done: 1, of: 7, hearts: 2, opened: true, ready: false });
      const again = await post('tale', { person: 'wiesna', chapter: 0 });
      assert.deepEqual([again.status, again.data.told.scene, wiesna(again.data.place).tale.done], [200, chapter.story, 1]);
      for (const body of [{ person: 'wiesna', chapter: 1 }, { person: 'wiesna', chapter: 'x' }, { person: 'gniewko' }, { person: 'nikt' }, {}]) assert.equal((await post('tale', body)).status, 409, JSON.stringify(body));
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
      assert.deepEqual(Object.fromEntries(Object.entries(gniewko.prospects).map(([id, one]) => [id, [one.mark, one.leaves]])), { kitchen: [0, 'stronislawa'], 'counting-room': [0, null], 'herb-room': [0, null], forge: [1, null] });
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
      kept.looked = 0;
      kept.day.id = '2020-01-01';
      kept.people.stronislawa.tired = 6;
      await keep(kept);
      const done = await look();
      assert.deepEqual(done.huts[3].floors.map((room) => room.id), ['forge', 'smiths-beds']);
      assert.equal(done.sites.length, 0);
      assert.deepEqual(done.guests.map((one) => one.id), ['mszczuj', 'nawojka']);
      assert.deepEqual([done.guests[1].rooms.map((one) => one.stands), done.guests[1].friends], [[true, false], []]);
      const came = (await post('welcome', { person: 'nawojka' })).data.place;
      assert.deepEqual([came.guests, came.people.filter((one) => !one.room).map((one) => one.id)], [[], ['nawojka']]);
      assert.equal((await post('welcome', { person: 'mszczuj' })).status, 409);
      const asleep = await post('send', { person: 'stronislawa', room: 'smiths-beds' });
      assert.equal(asleep.status, 200, JSON.stringify(asleep.data).slice(0, 300));
      assert.deepEqual(roomIn(asleep.data.place, 'smiths-beds').asleep, ['stronislawa']);
      assert.deepEqual(roomIn(asleep.data.place, 'kitchen').people, ['jarogniew']);
    });

    test('the wagon brings what was asked once, and what is chosen for it is there to choose', async () => {
      await look();
      const kept = await state();
      kept.wagon = { ...kept.wagon, load: 3, back: 'material', until: null, comes: { back: 'material', hours: 2, week: 1, nth: 2 } };
      await keep(kept);
      const { wagon } = await look();
      const [material, gold] = wagon.ready;
      assert.deepEqual([material.key, material.count, material.said.split('|').length], ['material:unique', 2, 3]);
      const held = async () => JSON.parse((await row()).materials ?? '{}')['material:unique'] ?? 0;
      const [before, purse] = [await held(), (await row()).gold];
      const taps = await Promise.all([1, 2].map(() => post('gather', { room: 'wagon' })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      assert.deepEqual([await held(), (await row()).gold], [before + 2, purse + gold.count]);
      // Above the 50th level there is no wood and stone to choose.
      assert.deepEqual(wagon.cargo.map((one) => one.back), ['gold', 'part', 'material', 'gem', 'item']);
      const statuses = [];
      for (const back of ['part', 'timber', 'horse', 'gem']) statuses.push((await post('wagon', { back })).status);
      assert.deepEqual(statuses, [200, 400, 400, 200]);
      assert.equal((await look()).wagon.back, 'gem');
    });

    test('an item from the wagon: for the class, into a bag with a place for it, and the next one four weeks later', async () => {
      await look();
      const items = async () => (await (await db()).prepare('SELECT data FROM items ORDER BY id').all()).results.map((one) => JSON.parse(one.data));
      const chosen = await post('wagon', { back: 'part' });
      assert.equal(chosen.data.place.wagon.cargo.find((one) => one.back === 'item').rests, 0);
      assert.equal((await post('wagon', { back: 'item' })).status, 200);
      assert.deepEqual([(await state()).wagon.back, (await state()).wagon.was], ['item', 'part']);
      // It has left with enough on it, and is back.
      const kept = await state();
      kept.wagon = { ...kept.wagon, back: 'part', rests: 4, comes: { back: 'item', hours: 4, week: 1, nth: 1 } };
      await keep(kept);
      const { wagon } = await look();
      assert.deepEqual([wagon.ready[0].kind, wagon.ready[0].name, content.basesById[wagon.ready[0].base].slot, wagon.ready[1].kind], ['item', 'Epicki przedmiot', 'weapon', 'gold']);
      assert.equal(wagon.cargo.find((one) => one.back === 'item').rests, 3);
      const refused = await post('wagon', { back: 'item' });
      assert.deepEqual([refused.status, refused.data.error.code], [409, 'item_rests']);
      // No place for it: everything stays on the wagon.
      const base = await db();
      const { id } = await row();
      const full = Array.from({ length: 400 }, () => base.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(id, JSON.stringify({ base: content.bases[0].id, level: 1, rarity: 'common', affixes: [] }), NOON));
      await base.batch(full);
      const none = await post('gather', { room: 'wagon' });
      assert.deepEqual([none.status, none.data.error.code, (await state()).wagon.comes.back], [409, 'bag_full', 'item']);
      await base.prepare('DELETE FROM items WHERE character_id = ?').bind(id).run();
      const taps = await Promise.all([1, 2].map(() => post('gather', { room: 'wagon' })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const { gathered, place } = taps.find((one) => one.status === 200).data;
      const [item, ...rest] = await items();
      assert.deepEqual([rest.length, item.level, item.rarity, item.bound], [0, 60, 'epic', true]);
      assert.deepEqual([gathered[0].kind, gathered[0].base, gathered[0].rarity, gathered[1].kind], ['item', item.base, 'epic', 'gold']);
      assert.deepEqual([place.wagon.back, place.wagon.ready, (await state()).wagon.only], ['part', null, 1]);
    });

    test('a gem, an item and anything legendary: for one character of an account a week', async () => {
      // Earned on the glade: the standings of before (`before`) are another matter (fresh-start.test.js).
      const standing = (points) => JSON.stringify({ reputation: { hunters: points, smiths: points, merchants: points }, before: { reputation: {} } });
      const base = await db();
      await look();
      assert.equal((await post('wagon', { back: 'gem' })).status, 200);
      await base.prepare("UPDATE characters SET role = 'aside'").run();
      await call('POST', '/api/character', { cookie, body: { name: 'Mirka', classId: 'mage', appearance: 'female' } });
      await base.prepare("UPDATE characters SET level = 120, tutorial = NULL, settlement = ? WHERE role = 'player'").bind(standing(1400)).run();
      const { wagon } = await look();
      assert.deepEqual(wagon.cargo.filter((one) => one.taken).map((one) => [one.back, one.taken]), [['part', 'Radosta'], ['material', 'Radosta'], ['gem', 'Radosta'], ['item', 'Radosta']]);
      for (const back of ['gem', 'item', 'part', 'material']) {
        const { status, data } = await post('wagon', { back });
        assert.deepEqual([status, data.error.code], [409, 'once_elsewhere'], back);
      }
      assert.equal((await post('wagon', { back: 'gold' })).status, 200);
      // The other one's wagon has brought its gem from that Monday already, so legendary parts come an epic lot instead.
      const mirka = async (change) => {
        const { state: text } = await base.prepare("SELECT state FROM brotherhood_places WHERE character_id = (SELECT id FROM characters WHERE name = 'Mirka')").first();
        const place = JSON.parse(text);
        change(place);
        await base.prepare("UPDATE brotherhood_places SET state = ? WHERE character_id = (SELECT id FROM characters WHERE name = 'Mirka')").bind(JSON.stringify(place)).run();
      };
      const radosta = (only) => base.prepare("UPDATE brotherhood_places SET state = json_set(state, '$.wagon.only', ?, '$.wagon.back', 'gold') WHERE character_id = (SELECT id FROM characters WHERE name = 'Radosta')").bind(only).run();
      const brings = async (only) => {
        await radosta(only);
        await mirka((place) => (place.wagon.comes = { back: 'part', hours: 6, week: 30, nth: 2 }));
        return (await look()).wagon.ready[0].key;
      };
      assert.deepEqual([await brings(30), await brings(29)], ['shards', 'amber']);
      assert.equal((await look()).wagon.cargo.some((one) => one.taken), false);
      assert.equal((await post('gather', { room: 'wagon' })).status, 200);
      assert.equal(JSON.parse((await row()).parts).amber > 0 || (await base.prepare("SELECT parts FROM characters WHERE name = 'Mirka'").first()).parts.includes('amber'), true);
    });

    test('„Przewiń czas”: a Punkt Czasu a minute for the whole glade, once for two taps, and for nothing in test mode', async () => {
      await (await db()).prepare('UPDATE characters SET time_points = 600, time_points_at = ?, resources = ?').bind(NOON, JSON.stringify({ wood: 900, stone: 900 })).run();
      assert.deepEqual((await look()).skip, content.brotherhoodPlace.skip);
      const { place: begun } = (await post('build', { room: 'smiths-beds', by: 'gniewko' })).data;
      const minutes = (begun.sites[0].until - NOON) / 60000;
      const day = (await state()).day;
      // The first floor to its end but for a minute, by two taps at once: the points are enough for one.
      const taps = await Promise.all([1, 2].map(() => post('skip', { minutes: minutes - 1 })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const short = taps.find((one) => one.status === 200).data;
      assert.deepEqual([short.place.sites.map(({ until }) => until), short.skipped, short.character.timePoints], [[NOON + 60000], { minutes: minutes - 1, points: minutes - 1 }, 601 - minutes]);
      // And that minute.
      const { place, skipped, character } = (await post('skip', { minutes: 1 })).data;
      assert.deepEqual(skipped, { minutes: 1, points: 1 });
      assert.deepEqual([character.timePoints, (await row()).time_points], [600 - minutes, 600 - minutes]);
      assert.deepEqual([place.sites, place.huts[3].floors.map((room) => room.id)], [[], ['forge', 'smiths-beds']]);
      assert.ok(roomIn(place, 'herb-room').ready, 'eight hours in the Zielnik');
      assert.deepEqual([(await state()).day, (await state()).at], [day, NOON]);
      // Too few points take nothing, and so does what is no time.
      for (const [body, status] of [[{ minutes: 1440 }, 409], [{ minutes: 0 }, 400], [{ minutes: 1.5 }, 400], [{ minutes: 48 * 60 + 1 }, 400], [{}, 400], [{ minutes: '60' }, 400], [{ hours: 1 }, 400]]) assert.equal((await post('skip', body)).status, status, JSON.stringify(body));
      assert.equal((await row()).time_points, 600 - minutes);
      // The test mode's: a day more, with the talk of a new one.
      await changed((kept) => { kept.day.talks = ['gniewko']; kept.day.gifts = 1; });
      const tried = await call('POST', '/api/test/skip-glade', { cookie, body: { minutes: 1440 } });
      assert.equal(tried.status, 200, JSON.stringify(tried.data).slice(0, 300));
      assert.deepEqual([tried.data.skipped, (await row()).time_points, (await state()).day], [{ minutes: 1440, points: 0 }, 600 - minutes, { ...day, talks: [], gifts: 0, scenes: 0 }]);
      assert.equal((await call('POST', '/api/test/skip-glade', { cookie, body: { minutes: 7 * 1440 + 1 } })).status, 400);
    });

    test('the standings with the four brotherhoods come with the glade, and their reward lights its dot, not the Osada’s', async () => {
      await (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ reputation: { hunters: 750 }, rewarded: { hunters: 2 }, before: { reputation: {} } })).run();
      const { guilds, panel, people, oak } = await look();
      const hunters = guilds.find((one) => one.id === 'hunters');
      assert.deepEqual([hunters.points, hunters.standing.id, hunters.standing.next.id, hunters.reward.standings], [750, 'trusted', 'friend', ['Zaufany']]);
      assert.equal(panel.claim, 'Odbierz');
      // What the standing gave on the glade: four hearts of the master and an acorn on the bough.
      assert.equal(Math.floor(people.find((one) => one.id === 'jarogniew').hearts), 4);
      assert.deepEqual([oak.left, oak.of.hunters], [1, 1]);
      await changed((kept) => { kept.leaves = [content.brotherhoodPlace.oak.leaves[0].id]; });
      const dots = async () => { const { character } = (await call('GET', '/api/character', { cookie })).data; return [character.brotherhoodsWaiting, character.osadaWaiting]; };
      assert.deepEqual(await dots(), [true, false]);
      const claimed = await call('POST', '/api/settlement/brotherhoods/reward', { cookie, body: { brotherhood: 'hunters' } });
      assert.equal(claimed.status, 200);
      assert.equal(claimed.data.settlement.brotherhoods.find((one) => one.id === 'hunters').reward, null);
      assert.equal((await look()).guilds.find((one) => one.id === 'hunters').reward, null);
      assert.equal((await call('POST', '/api/settlement/brotherhoods/reward', { cookie, body: { brotherhood: 'hunters' } })).status, 409);
      assert.equal((await dots())[1], false);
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

    // The place as kept, with something changed in it.
    const changed = async (change) => {
      await look();
      const kept = await state();
      change(kept);
      await keep(kept);
      return look();
    };
    const personIn = (view, id) => view.people.find((one) => one.id === id);

    test('a trouble is ended by either way, for what it costs, once', async () => {
      const view = await changed((kept) => {
        kept.trouble = { id: 'fire', room: 'forge', person: null, since: kept.at };
      });
      assert.deepEqual([view.trouble.id, view.trouble.ways.map((way) => [way.hands, way.shut, way.enough])], ['fire', [[2, null, true], [0, 'Kuźnia', true]]]);
      assert.equal(view.trouble.says, content.brotherhoodWords.troubles.fire.says);
      assert.equal((await post('trouble', { way: 0, sent: ['gniewko'] })).status, 409, 'two are needed');
      assert.equal((await post('trouble', { way: 0, sent: ['gniewko', 'twardosz'] })).status, 409, 'a master stays');
      const done = await post('trouble', { way: 0, sent: ['gniewko', 'stronislawa'] });
      assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
      assert.deepEqual(done.data.settled, { id: 'fire', room: 'forge', after: content.brotherhoodWords.troubles.fire.ways[0].after });
      assert.equal(done.data.place.trouble, null);
      assert.ok(personIn(done.data.place, 'gniewko').busy > done.data.place.now);
      assert.equal((await post('trouble', { way: 0, sent: [] })).status, 409);
      // What the character gives is taken from the commonest up, and no more than there is.
      const goat = (kept) => { kept.trouble = { id: 'goat', room: 'herb-room', person: null, since: kept.at }; };
      await (await db()).prepare(`UPDATE characters SET herbs = '{"comfrey": 6, "arnica": 3}'`).run();
      assert.equal((await changed(goat)).trouble.ways[1].enough, false);
      assert.equal((await post('trouble', { way: 1 })).status, 409);
      await (await db()).prepare(`UPDATE characters SET herbs = '{"comfrey": 6, "arnica": 7}'`).run();
      const taps = await Promise.all([1, 2].map(() => post('trouble', { way: 1 })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      assert.deepEqual(JSON.parse((await row()).herbs), { arnica: 3 });
    });

    test('what somebody asks for is given once and thanked for, and what is asked of the glade is shown with its hours', async () => {
      const points = 25;
      const ask = (person, id, more = {}) => (kept) => {
        kept.asks = [{ person, id, hours: 0, done: false, ...more }];
        kept.people[person].points = points;
      };
      let view = await changed(ask('stronislawa', 'cabbage'));
      let asked = personIn(view, 'stronislawa').ask;
      assert.deepEqual([asked.says, asked.costs.map((cost) => [cost.key, cost.count, cost.held]), asked.enough], [content.brotherhoodWords.people.stronislawa.asks.cabbage.says, [['cabbage', 10, 0]], false]);
      assert.equal((await post('ask', { person: 'stronislawa' })).status, 409);
      await (await db()).prepare(`UPDATE characters SET pantry = '{"cabbage": 13}'`).run();
      const taps = await Promise.all([1, 2].map(() => post('ask', { person: 'stronislawa' })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const { met, place } = taps.find((one) => one.status === 200).data;
      assert.deepEqual(met, { person: 'stronislawa', thanks: content.brotherhoodWords.people.stronislawa.asks.cabbage.thanks });
      assert.equal(JSON.parse((await row()).pantry).cabbage, 3);
      assert.ok(personIn(place, 'stronislawa').hearts > 1 && personIn(place, 'stronislawa').ask === null);
      // Gniewko in the Kuchnia for a day.
      view = await changed(ask('gniewko', 'pierogi'));
      asked = personIn(view, 'gniewko').ask;
      assert.deepEqual([asked.tap, asked.hours, asked.of, asked.done], [false, 0, 24, false]);
      assert.equal((await post('ask', { person: 'gniewko' })).status, 409);
      view = await changed(ask('gniewko', 'pierogi', { hours: 24, done: true }));
      assert.equal(personIn(view, 'gniewko').ask.done, true);
      assert.equal((await post('ask', { person: 'gniewko' })).data.met.thanks, content.brotherhoodWords.people.gniewko.asks.pierogi.thanks);
      // He asks to be stood by, and is not afraid from then on.
      await changed(ask('gniewko', 'fire'));
      assert.equal(personIn((await post('ask', { person: 'gniewko' })).data.place, 'gniewko').prospects.forge.mark, 2);
      // Wojsław's bargain gives gold back.
      await (await db()).prepare(`UPDATE characters SET minerals = '{"amethyst": 2}'`).run();
      await changed((kept) => {
        kept.people.wojslaw = { room: null, points, tired: 0 };
        kept.asks = [{ person: 'wojslaw', id: 'bargain', hours: 0, done: false }];
      });
      const { gold } = await row();
      const bargain = (await post('ask', { person: 'wojslaw' })).data.met;
      assert.ok(bargain.gold > 0);
      const after = await row();
      assert.deepEqual([after.gold, JSON.parse(after.minerals)], [gold + bargain.gold, {}]);
    });

    test('a line, a gift, a medicine and a scene', async () => {
      const words = content.brotherhoodWords.people;
      const view = await changed((kept) => {
        kept.unwell = 'gniewko';
        kept.wish = { person: 'stronislawa', kind: 'crop', key: 'turnip' };
        kept.people.stronislawa.points = 160;
      });
      assert.deepEqual(view.people.filter((one) => one.dots).map((one) => one.id), ['gniewko']);
      assert.equal((await post('talk', { person: 'stronislawa' })).status, 409);
      const said = await post('talk', { person: 'gniewko' });
      assert.deepEqual(said.data.said, { person: 'gniewko', text: words.gniewko.sick });
      assert.equal((await post('talk', { person: 'gniewko' })).status, 409);
      assert.equal((await post('medicine', { person: 'stronislawa' })).status, 409);
      const cured = await post('medicine', { person: 'gniewko' });
      assert.equal(cured.status, 200, JSON.stringify(cured.data).slice(0, 300));
      assert.equal(personIn(cured.data.place, 'gniewko').unwell, false);
      // The gift she dreams of.
      assert.deepEqual(view.bag.map((good) => good.key), ['turnip', 'carp']);
      assert.equal(personIn(view, 'stronislawa').wish.key, 'turnip');
      assert.equal((await post('gift', { person: 'stronislawa', kind: 'crop', key: 'beet' })).status, 409);
      const gifts = await Promise.all([1, 2].map(() => post('gift', { person: 'stronislawa', kind: 'crop', key: 'turnip' })));
      assert.deepEqual(gifts.map((one) => one.status).sort(), [200, 409]);
      const given = gifts.find((one) => one.status === 200).data;
      assert.deepEqual([given.given.taste, given.place.bag, JSON.parse((await row()).pantry).turnip], ['wished', null, 39]);
      // Her scene, its choice for good.
      const scene = personIn(given.place, 'stronislawa').scene;
      assert.deepEqual(scene.choices, words.stronislawa.scene.choices.map((choice) => choice.you));
      assert.equal((await post('scene', { person: 'stronislawa', choice: 3 })).status, 409);
      const chose = await post('scene', { person: 'stronislawa', choice: 1 });
      const { then, after } = words.stronislawa.scene.choices[1];
      assert.deepEqual(chose.data.chose, { person: 'stronislawa', then, speaker: 'stronislawa', after });
      assert.equal(personIn(chose.data.place, 'stronislawa').scene, null);
      assert.equal((await post('scene', { person: 'stronislawa', choice: 0 })).status, 409);
    });

    test('somebody goes on the road for a day, and what they bring is given once, with one sentence', async () => {
      const first = await look();
      assert.deepEqual(first.roads, { most: 0, opens: 'Skład łowców' });
      assert.equal((await post('road', { way: 'forest', who: ['gniewko'] })).status, 409);
      const view = await changed((kept) => {
        kept.rooms['hunters-store'] = { ...kept.rooms.kitchen, level: 1, make: null, piles: {} };
        kept.people.zegota = { room: 'hunters-store', points: 0, tired: 0 };
        kept.stores = { food: 50, tools: 30, medicine: 2 };
      });
      assert.deepEqual([view.roads.free, view.roads.party, view.roads.ways.map((way) => way.id)], [1, 1, ['forest', 'lake', 'mine']]);
      assert.deepEqual(view.roads.ways[0].own, ['zegota']);
      // What the glade goes without is shown before anybody goes.
      assert.ok(view.missed.zegota.room === 'Skład łowców' && view.missed.zegota.house.food > 0, JSON.stringify(view.missed));
      const taps = await Promise.all([1, 2].map(() => post('road', { way: 'forest', who: ['zegota'] })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const { place } = taps.find((one) => one.status === 200).data;
      assert.deepEqual([place.roads.free, place.roads.going[0].who, personIn(place, 'zegota').out], [0, ['zegota'], 'road']);
      assert.equal((await post('gather', { room: 'roads' })).status, 409);
      await back(25);
      assert.equal((await look()).roads.ready.key, 'wood');
      const { wood = 0 } = JSON.parse((await row()).resources);
      const home = await Promise.all([1, 2].map(() => post('gather', { room: 'roads' })));
      assert.deepEqual(home.map((one) => one.status).sort(), [200, 409]);
      const { roads, gathered } = home.find((one) => one.status === 200).data;
      assert.ok(content.brotherhoodWords.roads.forest.said.includes(roads[0].says));
      assert.equal(JSON.parse((await row()).resources).wood, wood + gathered.find((good) => good.key === 'wood').count);
      // From the lake comes only what the house eats.
      const lake = await post('road', { way: 'lake', who: ['gniewko'] });
      assert.equal(lake.status, 200, JSON.stringify(lake.data).slice(0, 300));
      await back(25);
      const fish = (await post('gather', { all: true })).data;
      assert.ok(fish.roads, JSON.stringify(fish).slice(0, 300));
      assert.ok(fish.roads[0].stores.food > 0 && fish.roads[0].goods.length === 0);
    });

    test('a rare find comes to one character of an account in a week', async () => {
      await look();
      const bringsFind = async () => {
        for (let nth = 0; nth < 30; nth += 1) {
          await changed((kept) => {
            kept.people.dobrochna = { room: null, points: 0, tired: 0 };
            kept.roads = [{ way: 'mine', who: ['dobrochna'], own: ['dobrochna'], until: kept.at, back: true, nth, haul: 1, more: 1 }];
          });
          const { roads } = (await post('gather', { room: 'roads' })).data;
          if (roads[0].goods.some((good) => good.kind === 'mineral')) return true;
        }
        return false;
      };
      assert.equal(await bringsFind(), true);
      assert.equal(await bringsFind(), false, 'the week has had its find');
      const base = await db();
      await base.prepare("UPDATE characters SET role = 'aside'").run();
      await call('POST', '/api/character', { cookie, body: { name: 'Mirka', classId: 'mage', appearance: 'female' } });
      await base.prepare("UPDATE characters SET level = 60, tutorial = NULL WHERE role = 'player'").run();
      const id = (await base.prepare("SELECT id FROM characters WHERE role = 'player'").first()).id;
      await look();
      const kept = JSON.parse((await base.prepare('SELECT state FROM brotherhood_places WHERE character_id = ?').bind(id).first()).state);
      for (let nth = 0; nth < 30; nth += 1) {
        const now = { ...kept, people: { ...kept.people, dobrochna: { room: null, points: 0, tired: 0 } }, roads: [{ way: 'mine', who: ['dobrochna'], own: ['dobrochna'], until: kept.at, back: true, nth, haul: 1, more: 1 }] };
        await base.prepare('UPDATE brotherhood_places SET state = ? WHERE character_id = ?').bind(JSON.stringify(now), id).run();
        const { roads } = (await post('gather', { room: 'roads' })).data;
        assert.ok(roads[0].goods.every((good) => good.kind === 'resource'), `${nth}`);
      }
    });

    test('the wagon shows who would drive it and what is dear, and takes whom the player says', async () => {
      const { wagon } = await changed((kept) => {
        kept.people.dzierzka = { room: 'counting-room', points: 0, tired: 0 };
      });
      assert.deepEqual([wagon.driver, wagon.next, wagon.quick], ['dzierzka', null, ['dzierzka']]);
      assert.ok(wagon.dear.length === 1 && ['dish', 'herb', 'part'].includes(wagon.dear[0]));
      const driven = await post('wagon', { driver: 'gniewko' });
      assert.equal(driven.data.place.wagon.driver, 'gniewko', JSON.stringify(driven.data).slice(0, 200));
      assert.equal((await post('wagon', { driver: 'twardosz' })).status, 400);
      assert.ok((await changed((kept) => (kept.rooms['counting-room'].level = 2))).wagon.next);
    });

    test('the wagon says what is on it in gold, now and by Monday, and what each room would add', async () => {
      const gold = explorationGold(60, content);
      const empty = await changed((kept) => {
        for (const room of Object.values(kept.rooms)) if (room.aim === 'wagon') room.aim = 'house';
        kept.wagon = { ...kept.wagon, load: 0, until: null, comes: null };
      });
      const cargo = (wagon, back) => wagon.cargo.find((one) => one.back === back);
      assert.deepEqual([empty.wagon.gold, empty.wagon.goldMonday, cargo(empty.wagon, 'gold').goods], [0, 0, []]);
      assert.equal(cargo(empty.wagon, 'gem').lacks, Math.round(content.brotherhoodPlace.wagon.cargo.gem.hours * gold));
      const { place } = (await post('aim', { room: 'kitchen', aim: 'wagon' })).data;
      const kitchen = roomIn(place, 'kitchen');
      const days = (place.wagon.leaves - (await state()).at) / (24 * HOUR);
      assert.ok(kitchen.aDay.wagon > 0);
      // Whole days till Monday are worth what the room says a day is.
      assert.ok(Math.abs(place.wagon.goldMonday - kitchen.aDay.wagon * days) <= days + 1, `${place.wagon.goldMonday} ${kitchen.aDay.wagon} ${days}`);
      const { wagon } = await changed((kept) => (kept.wagon.load = 4));
      assert.equal(wagon.gold, Math.round(4 * gold));
      assert.deepEqual([cargo(wagon, 'gem').lacks, cargo(wagon, 'gem').goods[0].kind], [0, 'mineral']);
      assert.ok(wagon.goldMonday <= Math.round(content.brotherhoodPlace.wagon.holds[0] * gold));
      // Each cargo says what a better standing and luck would bring.
      assert.deepEqual([cargo(wagon, 'part').better, cargo(wagon, 'part').luck, cargo(wagon, 'item').luck.rarity], [{ of: 'smiths', standing: 'Zaufany' }, { share: 0.1, rarity: 'epic' }, 'mythic']);
    });

    test('the first visit’s window is there till it has been closed', async () => {
      assert.equal((await look()).arrives, true);
      const closed = await post('arrive');
      assert.deepEqual([closed.status, closed.data.place.arrives, (await look()).arrives], [200, false, false]);
    });

    test('a hut chooses its way for good, somebody learns beside a master, and a room is given into care', async () => {
      const words = content.brotherhoodWords;
      let view = await changed((kept) => {
        for (const { id, hut } of content.brotherhoodPlace.rooms) if (hut === 'smiths') kept.rooms[id] ??= { ...kept.rooms.forge, level: 1, make: null, piles: {} };
        kept.people.gniewko.points = 600;
      });
      const smiths = view.huts.find((hut) => hut.id === 'smiths');
      const [first, second] = content.brotherhoodPlace.huts.find((hut) => hut.id === 'smiths').ways.map((way) => way.id);
      assert.deepEqual(smiths.ways.map((way) => way.name), [first, second].map((id) => words.ways[id].name));
      assert.deepEqual(view.huts.filter((hut) => hut.ways.length > 0).map((hut) => hut.id), ['smiths']);
      const taps = await Promise.all([1, 2].map(() => post('way', { hut: 'smiths', way: second })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      assert.equal((await post('way', { hut: 'smiths', way: first })).status, 409);
      assert.equal((await look()).huts.find((hut) => hut.id === 'smiths').way.id, second);
      // The room in care says who has it, and is taken back.
      assert.deepEqual(roomIn(await look(), 'forge').carers, ['gniewko']);
      assert.equal((await post('care', { room: 'forge', person: 'stronislawa' })).status, 409);
      const care = await post('care', { room: 'forge', person: 'gniewko' });
      assert.equal(care.data.care.text, words.people.gniewko.care);
      assert.equal(roomIn(care.data.place, 'forge').care, 'gniewko');
      assert.equal(roomIn((await post('care', { room: 'forge', person: null })).data.place, 'forge').care, null);
      // Beside a master.
      const learns = await post('teach', { master: 'wiesna', person: 'stronislawa' });
      assert.equal(learns.data.learns.text, words.people.wiesna.starts);
      assert.deepEqual([personIn(learns.data.place, 'stronislawa').learns, personIn(learns.data.place, 'wiesna').teaches], [{ master: 'wiesna', left: 30 }, 'stronislawa']);
      assert.equal((await post('teach', { master: 'wiesna' })).status, 409, 'nobody has learnt yet');
      view = await changed((kept) => {
        kept.taught = [{ master: 'wiesna', person: 'stronislawa' }];
        kept.people.stronislawa.trade = 'herbs';
        delete kept.people.stronislawa.learns;
      });
      assert.equal(personIn(view, 'wiesna').taught, true);
      assert.equal((await post('teach', { master: 'wiesna' })).data.taught.text, words.people.wiesna.ends);
      assert.deepEqual(personIn(await look(), 'stronislawa').trades, ['cooking', 'herbs']);
    });

    test('an acorn of the oak is taken for a privilege once, and the oak tells of each', async () => {
      const { oak } = content.brotherhoodPlace;
      const sheet = (await call('GET', '/api/brotherhoods/place/oak', { cookie })).data;
      assert.deepEqual(sheet.boughs.map((bough) => bough.leaves.length), [6, 6, 6, 6, 6]);
      assert.equal(sheet.boughs[0].leaves[0].text, content.brotherhoodWords.leaves[sheet.boughs[0].leaves[0].id].text);
      assert.deepEqual(sheet.boughs.at(-1).leaves[0].of, oak.joints[0]);
      const view = await changed((kept) => { kept.boughs = { ...kept.boughs, hunters: oak.acorns.hunters[0], smiths: 0, herbalists: 0, merchants: 0 }; });
      assert.deepEqual(view.oak.leaves, []);
      const [first] = view.oak.ready;
      const taps = await Promise.all([1, 2].map(() => post('leaf', { leaf: first })));
      assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
      const { oak: spent } = await look();
      assert.deepEqual([spent.leaves, spent.ready, spent.left], [[first], [], 0]);
      assert.equal(view.oak.left, 1);
      assert.equal((await post('leaf', { leaf: 'nothing' })).status, 409);
    });

    test('the dot at the Świat: before the first visit, and whenever something on the glade waits', async () => {
      const dot = async () => (await call('GET', '/api/character', { cookie })).data.character.brotherhoodsWaiting;
      assert.equal(await dot(), true, 'nobody has been there yet');
      // On the days of a feast not kept yet the dot is there once the house
      // has the food for its table.
      const { feast } = await look();
      const calm = Boolean(feast?.ready);
      assert.equal(await dot(), calm);
      const waits = async (change) => {
        const place = await state();
        change(place);
        place.waits = waitsFrom(place, content);
        place.feastFood = calm;
        await keep(place);
        return dot();
      };
      assert.equal(await waits((place) => { place.boughs.smiths = content.brotherhoodPlace.oak.acorns.smiths[0]; }), true, 'an acorn');
      assert.equal(await waits((place) => { place.boughs = {}; place.leaves = ['gold-back']; place.roads = [{ way: 'forest', who: ['gniewko'], until: NOON + HOUR, back: false }]; }), calm, 'still on the road');
      assert.equal(await waits((place) => { place.roads[0].until = NOON - HOUR; }), true, 'back');
    });

    test('a feast is kept only on its days, and then everybody is under the oak', async () => {
      const view = await changed((kept) => { kept.stores.food = 200; });
      const kept = await post('feast', { beside: 'gniewko', pair: view.feast?.mates && [Object.keys(view.feast.mates)[0], Object.values(view.feast.mates)[0][0]] });
      // Which day it is depends on when the tests run.
      if (view.feast?.in !== 0) return assert.equal(kept.status, 409);
      assert.equal(kept.data.feast.says, content.brotherhoodWords.people.gniewko.sits);
      assert.equal(kept.data.place.evening.beside, 'gniewko');
      assert.equal(kept.data.place.house.food.have, 200 - view.feast.food);
      assert.equal(kept.data.place.feast, null);
      return assert.equal((await post('feast', { beside: 'gniewko' })).status, 409);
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
