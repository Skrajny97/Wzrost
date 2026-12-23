// The Bractwa's events on explorations (#366, 1810 A): 24, six for each
// brotherhood, each met by a character once („żeby się nie mogły
// powtórzyć”), kept with the choice made for its master to hear of. Only
// where BROTHERHOODS is on.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { bookOf, bookPages, eventFor, eventsIn, withBrotherhoodsModule } from '../src/engine/index.js';
import { content as built } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const content = { ...built, settlement: withBrotherhoodsModule(built.settlement) };
const ours = content.events.list.filter((event) => event.brotherhood);
const BROTHERHOODS = ['herbalists', 'smiths', 'hunters', 'merchants'];
// The region of the highest level: every event's minLevel is met there.
const top = Object.values(content.areasById).sort((a, b) => (b.minLevel ?? 0) - (a.minLevel ?? 0))[0];

describe('the Bractwa events in the engine', () => {
  test('six for each brotherhood, from level 20 to 150, each giving its own reputation and never taking any', () => {
    assert.equal(ours.length, 24);
    for (const brotherhood of BROTHERHOODS) {
      const its = ours.filter((event) => event.brotherhood === brotherhood);
      assert.deepEqual(
        its.map((event) => event.minLevel),
        [20, 35, 55, 80, 110, 150],
        brotherhood,
      );
      for (const event of its) {
        assert.ok(event.settlement, event.id);
        const given = event.options.map((option) => option.outcome.reputation ?? {});
        assert.ok(given.some((one) => one[brotherhood] > 0), event.id);
        assert.ok(given.every((one) => Object.keys(one).every((id) => id === brotherhood) && Object.values(one).every((points) => points > 0)), event.id);
      }
    }
  });

  test('an event met does not come again; without the Osada none comes', () => {
    const open = eventsIn(top.id, false, content, true).filter((event) => event.brotherhood);
    assert.equal(open.length, 24);
    const met = ['herbalists-bees', 'merchants-salt'];
    const left = eventsIn(top.id, false, content, true, met).filter((event) => event.brotherhood);
    assert.equal(left.length, 22);
    assert.ok(!left.some((event) => met.includes(event.id)));
    assert.equal(eventsIn(top.id, false, content, false).filter((event) => event.brotherhood).length, 0);
    // Other events do not care what was met.
    assert.equal(eventsIn(top.id, false, content, true, ['bog-herbalist']).length, eventsIn(top.id, false, content, true).length);
  });

  test('the draw never brings an event met, and all met leave only the others', () => {
    const met = ours.map((event) => event.id);
    const hunt = { areaId: top.id, result: 'success', minutes: 240 };
    let drawn = 0;
    for (let i = 0; i < 400; i++) {
      const event = eventFor({ hunt, seed: `s${i}`, settlement: true, met }, content);
      if (event) drawn++;
      assert.ok(!event?.brotherhood, event?.id);
    }
    assert.ok(drawn > 0);
  });

  test('the Księga keeps each meeting on its master’s page: the choice and what it gave, the gold for herbs not known', () => {
    const herb = content.herbs[0];
    const meetings = [
      { id: 'herbalists-bees', option: 'smoke', herbs: { [herb.id]: 3 }, land: content.regions[1].id },
      { id: 'smiths-ore', option: 'carry', gold: 1234 },
      { id: 'herbalists-dew', option: 'escort', gold: 50 },
      { id: 'herbalists-oak', option: 'gone' },
      { id: 'no-such-event', option: 'leave' },
    ];
    const herbalists = bookOf(meetings, 'herbalists', content);
    assert.deepEqual(
      herbalists.map((one) => [one.id, one.title, one.choice]),
      [
        ['herbalists-bees', 'Pszczoły z Ogrodu', 'Uspokój rój dymem z ziół'],
        ['herbalists-dew', 'Rosa z siedmiu łąk', 'Idź z nią na ostatnią łąkę'],
      ],
    );
    assert.match(herbalists[0].outcome, new RegExp(`\\(3 × ${herb.name}, \\+15 `));
    assert.match(herbalists[1].outcome, /\(\+50 złota\)/);
    assert.ok(herbalists.every((one) => !/[{}]/.test(one.outcome) && one.figure && one.art));
    // The bees hang in the land where they were met, the dew lies on a meadow
    // of its own; a meeting kept without its land stands in the first one.
    assert.deepEqual(herbalists.map((one) => [one.scene, one.land]), [[null, content.regions[1].id], ['flower-hills', null]]);
    assert.equal(bookOf([{ id: 'herbalists-bees', option: 'smoke' }], 'herbalists', content)[0].land, content.regions[0].id);
    assert.deepEqual(bookOf(meetings, 'smiths', content).map((one) => one.id), ['smiths-ore']);
    for (const brotherhood of BROTHERHOODS) assert.equal(bookPages(brotherhood, content), 6);
  });
});

describe('the Bractwa events through the API', () => {
  for (const on of [true, false]) {
    describe(on ? 'with BROTHERHOODS on' : 'with BROTHERHOODS off', () => {
      const { call, db, signUp } = useServer({ EVENTS: 'test', SETTLEMENT: 'on', ...(on && { BROTHERHOODS: 'on' }) });
      let cookie;

      beforeEach(async () => {
        ({ cookie } = await signUp('zdarzenia-bractw'));
        await call('POST', '/api/character', { cookie, body: { name: 'Pszczelarka', classId: 'warrior', appearance: 'female' } });
      });

      const explore = async () => {
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } })).status, 201);
        await call('POST', '/api/test/skip-time', { cookie });
      };
      const claim = (choice) => call('POST', '/api/hunts/claim', { cookie, ...(choice !== undefined && { body: { choice } }) });
      const choose = (eventId) => call('POST', '/api/test/events', { cookie, body: { eventId } });
      const settlement = async () => JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement ?? '{}');

      test(on ? 'met once, its reputation given and its master’s heart' : 'there is no such event', async () => {
        await explore();
        await claim();
        await (await db()).prepare(`UPDATE characters SET level = 30, class_level = 30, tutorial = NULL, points = '{"strength":150,"vitality":140}', hp_at = 0`).run();
        const chosen = await choose('herbalists-bees');
        if (!on) {
          assert.notEqual(chosen.status, 200);
          const listed = await call('GET', '/api/test/events', { cookie });
          if (listed.status === 200) assert.ok(!JSON.stringify(listed.data).includes('herbalists-bees'));
          return;
        }
        assert.equal(chosen.status, 200, JSON.stringify(chosen.data));
        await explore();
        assert.equal((await claim()).data.event.id, 'herbalists-bees');
        const done = await claim('branch');
        assert.equal(done.status, 200, JSON.stringify(done.data));
        // The report says that the master of the brotherhood liked it, and their heart on the glade grows by half of the reputation.
        assert.match(JSON.stringify(done.data), /\(\+15 reputacji u Bractwa Zielarzy\)\. Wiesna lubi Cię za to bardziej\./);
        for (let i = 0; i < 2; i++) {
          assert.equal((await call('GET', '/api/brotherhoods/place', { cookie })).status, 200);
          assert.equal(JSON.parse((await (await db()).prepare('SELECT state FROM brotherhood_places').first()).state).people.wiesna.points, 7.5);
        }
        let stored = await settlement();
        assert.equal(stored.reputation.herbalists, 15);
        assert.deepEqual(stored.events, ['herbalists-bees']);
        const { regionId } = built.areasById['windfalls-edge'];
        assert.deepEqual(stored.meetings, [{ id: 'herbalists-bees', option: 'branch', land: regionId }]);
        // The Księga Bractw in Wiesna's window, and in nobody else's, has it on the land it was met in.
        const { place } = (await call('GET', '/api/brotherhoods/place', { cookie })).data;
        const books = Object.fromEntries(place.people.filter((one) => one.book).map((one) => [one.id, one.book]));
        assert.deepEqual(Object.entries(books).map(([id, { of, pages }]) => [id, of, pages.length]).sort(), [['jarogniew', 6, 0], ['sobieslawa', 6, 0], ['twardosz', 6, 0], ['wiesna', 6, 1]]);
        const [page] = books.wiesna.pages;
        assert.deepEqual([page.title, page.choice, page.scene, page.land], ['Pszczoły z Ogrodu', 'Odetnij gałąź z rojem i zanieś ją do Ogrodu', null, regionId]);
        assert.match(page.outcome, /\(\+15 reputacji u Bractwa Zielarzy\)\.$/);
        // "Testuj zdarzenia" may bring it again; the first one is kept.
        await choose('herbalists-bees');
        await explore();
        await claim();
        await claim('leave');
        stored = await settlement();
        assert.deepEqual(stored.events, ['herbalists-bees']);
        assert.equal(stored.meetings.length, 1);
      });
    });
  }
});
