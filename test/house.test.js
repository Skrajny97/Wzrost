// The rules of the Chata (src/engine/house.js, house-guests.js and
// house-attic.js; DECISIONS.md, „Chata: poziom domu i siedem izb”): the house
// raised in the Obóz and the rooms that come with it, their own levels, the
// looks, the Wystrój, the guests, the attic, the wall, and what a cellar keeps
// from a Najeźdźca. The numbers come from data/house.json.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildMinutes, buildingLevel, goodHours, overlayTexts, parseStack, upgradeCost, upgradeMinutes } from '../src/engine/index.js';
import { buildContent } from '../src/engine/content.js';
import { atticFind, atticItem, atticItemChance, houseItem, workHour } from '../src/engine/house-attic.js';
import { exchangeDrops, exchangeGrowth, gatheredInDay, goodGold, guestOf, guestsADay, knownGoods, withGuests } from '../src/engine/house-guests.js';
import {
  beginBuild,
  buildSkipped,
  buildBlock,
  buildCancelled,
  cellarKeeps,
  dayPoints,
  giftsOf,
  givenAt,
  hasLook,
  houseDecor,
  houseFrom,
  houseState,
  levelOf,
  lookBlock,
  lookDecor,
  lookShown,
  roomCost,
  roomMinutes,
  roomsOf,
  slotsOf,
  topLevel,
  trophyDecor,
  visitsCounted,
  wallBlock,
  withGift,
  withLook,
  withLookBought,
} from '../src/engine/house.js';
import { invasionToll, invaderLoot, invasionRules, tollShare } from '../src/engine/invasions.js';
import enHouse from '../data/en/house.json' with { type: 'json' };
import { loadData, validateData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';
import { hadAll } from './helpers/house.js';

const rules = content.house;
const MINUTE = 60_000;
const TOP = topLevel(content);
// A house of this level, its rooms at these.
const standing = (level, rooms = {}, more = {}) => houseFrom({ rooms, ...more }, level, 0);
const slotOf = (id) => rules.slots.find((slot) => slot.id === id);
const stove = slotOf('main-stove');
const code = (block) => block?.code ?? null;

describe('the whole house', () => {
  test('is a building of the camp of its own five levels: as much wood as stone, more each time, iron ore from the second on', () => {
    const { building } = rules;
    assert.equal(content.buildingsById.house, building);
    // Not one of those the Kamień węgielny counts.
    assert.ok(!content.buildings.some((one) => one.id === 'house'));
    assert.deepEqual(upgradeCost(building, 1), { wood: 1500, stone: 1500 });
    for (let level = 1; level <= TOP; level += 1) {
      const cost = upgradeCost(building, level);
      assert.equal(cost.wood, cost.stone);
      if (level === 1) continue;
      const before = upgradeCost(building, level - 1);
      assert.ok(cost.wood > before.wood && cost['iron-ore'] > (before['iron-ore'] ?? 0) && upgradeMinutes(building, level) >= upgradeMinutes(building, level - 1), `${level}`);
      // Faster in a better camp, as its other buildings.
      assert.ok(buildMinutes(building, level, content.camp.maxLevel, content) < buildMinutes(building, level, 1, content));
    }
    assert.equal(buildingLevel({ level: 2, endsAt: 5 }, 4), 1);
  });

  // The author, 27.12.2026 (3712): „te izby powinny się dosłownie pojawiać wraz
  // z poziomem, a nie być zablokowane na przykład albo od razu wszystkie dostępne”.
  test('its rooms come with its levels, each at its first one at once', () => {
    const ids = (level) => roomsOf(standing(level), content).map((room) => room.id);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(ids), [
      [],
      ['main', 'garden'],
      ['main', 'garden', 'cellar'],
      ['main', 'garden', 'cellar', 'hunter'],
      ['main', 'garden', 'cellar', 'hunter', 'guest'],
      ['main', 'garden', 'cellar', 'hunter', 'guest', 'common', 'attic'],
    ]);
    for (const { id, from } of rules.rooms) assert.deepEqual([levelOf(standing(from - 1), id, content), levelOf(standing(from), id, content)], [0, 1], id);
    // What a room had is no more than nothing while the house has not grown to it.
    assert.equal(levelOf(standing(1, { cellar: 3 }), 'cellar', content), 0);
    assert.equal(levelOf(standing(TOP), 'kitchen', content), 0);
  });

  test('gives 2 to 10 Punkty Czasu a day by its level, and one more for every whole hundred of its Wystrój', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((level) => dayPoints(level, 40, content).count), [0, 2, 4, 6, 8, 10]);
    assert.deepEqual([99, 100, 199, 200, 1_250].map((decor) => dayPoints(3, decor, content)), [
      { house: 6, decor: 0, count: 6 },
      { house: 6, decor: 1, count: 7 },
      { house: 6, decor: 1, count: 7 },
      { house: 6, decor: 2, count: 8 },
      { house: 6, decor: 12, count: 18 },
    ]);
    assert.equal(dayPoints(0, 900, content).count, 0);
    // What the author read (3760-1): every room at its highest level 17 in place of 10, with every look and trophy 30.
    const top = standing(TOP, Object.fromEntries(rules.rooms.filter((room) => room.cost).map((room) => [room.id, TOP])));
    assert.equal(dayPoints(TOP, houseDecor(top, 0, content), content).count, 17);
    const looked = rules.slots.flatMap((slot) => slot.looks.filter((look) => look.cost).map((look) => [slot.id, look.id])).reduce((house, [slot, look]) => withLookBought(house, slot, look), top);
    assert.equal(dayPoints(TOP, houseDecor(looked, content.trophies.length, content), content).count, 30);
  });

  test('keeps nothing of its level itself, as the camp has it', () => {
    const house = standing(3, { cellar: 2 });
    assert.ok(!('level' in houseState(house)));
    assert.deepEqual(houseFrom(houseState(house), 3, 0), house);
    // A house that kept nothing yet, or an older shape of it, is whole.
    assert.deepEqual(houseFrom(null, 1, 0), houseFrom({}, 1, 0));
    assert.deepEqual(houseFrom({ rooms: { main: 2 } }, 1, 0).guests, []);
  });
});

describe('the rooms', () => {
  // The author, 30.12.2026, of the queue: „Potrzebna kolejka równa dostępnej budowy”.
  const PLACES = 3;
  const block = (house, room, places = PLACES) => buildBlock(house, room, places, content);
  test('are raised one after another, never past the house; a level counts once its time has passed', () => {
    assert.deepEqual(block(standing(1), 'cellar'), { code: 'no_room', level: 2 });
    for (const id of ['kitchen', 'garden', { id: 'main' }, undefined]) assert.equal(code(block(standing(TOP), id)), 'invalid_room');
    assert.deepEqual(block(standing(1), 'main'), { code: 'house_level', level: 2 });
    const house = standing(2);
    assert.equal(block(house, 'main'), null);
    const { house: building, build } = beginBuild(house, 'main', 1000, content);
    assert.deepEqual(build, { room: 'main', level: 2, startedAt: 1000, endsAt: 1000 + rules.minutes[0] * MINUTE, cost: roomCost('main', 2, content) });
    assert.deepEqual([building.build, building.queue], [build, []]);
    // The same room no higher than the house, those waiting counted; the other after it.
    assert.deepEqual(block(building, 'main'), { code: 'house_level', level: 3 });
    assert.equal(block(building, 'cellar'), null);
    const { endsAt } = build;
    const at = (now) => houseFrom(houseState(building), 2, now);
    assert.deepEqual([levelOf(at(endsAt - 1), 'main', content), levelOf(at(endsAt), 'main', content), at(endsAt).build], [1, 2, null]);
    assert.deepEqual(block(at(endsAt), 'main'), { code: 'house_level', level: 3 });
    assert.equal(code(block(standing(TOP, { attic: TOP }), 'attic')), 'max_level');
  });

  test('wait in a queue as long as the camp\u2019s: each begins where the one before it ends, and what time has finished is raised together', () => {
    const add = (house, room) => beginBuild(house, room, 0, content).house;
    const two = add(add(standing(3), 'main'), 'main');
    const three = add(two, 'cellar');
    const [first, second] = rules.minutes.map((minutes) => minutes * MINUTE);
    const times = ({ build, queue }) => [build, ...queue].map(({ room, level, startedAt, endsAt }) => [room, level, startedAt, endsAt]);
    assert.deepEqual(times(three), [['main', 2, 0, first], ['main', 3, first, first + second], ['cellar', 2, first + second, 2 * first + second]]);
    assert.deepEqual([block(three, 'cellar'), block(three, 'cellar', 5), block(two, 'cellar')], [{ code: 'queue_full' }, null, null]);
    assert.equal(code(block(add(add(standing(TOP, { main: TOP - 2 }), 'main'), 'main'), 'main')), 'max_queued');
    const at = (now) => houseFrom(houseState(three), 3, now);
    assert.deepEqual([levelOf(at(first), 'main', content), times(at(first))], [2, times(three).slice(1)]);
    const done = at(2 * first + second);
    assert.deepEqual([levelOf(done, 'main', content), levelOf(done, 'cellar', content), done.build, done.queue], [3, 2, null, []]);
    // A house kept before the queue has none.
    assert.deepEqual(houseFrom({ rooms: {}, build: three.build }, 3, 1).queue, []);
  });

  test('a build called off gives back all it cost, with the higher levels of its room after it; the rest come sooner', () => {
    const add = (house, room) => beginBuild(house, room, 0, content).house;
    const house = ['main', 'main', 'cellar'].reduce(add, standing(3));
    const sum = (...costs) => costs.reduce((all, cost) => Object.fromEntries(Object.entries(cost).map(([id, count]) => [id, count + (all[id] ?? 0)])), {});
    const [first, second] = rules.minutes.map((minutes) => minutes * MINUTE);
    const spans = ({ build, queue }) => [build, ...queue].filter(Boolean).map(({ room, level, startedAt, endsAt }) => [room, level, startedAt, endsAt]);
    // The one under way, a minute into it: its higher level goes too, the other room begins now.
    const all = buildCancelled(house, 'main', 2, MINUTE);
    assert.deepEqual([all.refund, spans(all.house)], [sum(roomCost('main', 2, content), roomCost('main', 3, content)), [['cellar', 2, MINUTE, MINUTE + first]]]);
    // One that waits: the one under way goes on as it was.
    const middle = buildCancelled(house, 'main', 3, MINUTE);
    assert.deepEqual([middle.refund, spans(middle.house)], [roomCost('main', 3, content), [['main', 2, 0, first], ['cellar', 2, first, 2 * first]]]);
    const last = buildCancelled(house, 'cellar', 2, MINUTE);
    assert.deepEqual(spans(last.house), [['main', 2, 0, first], ['main', 3, first, first + second]]);
    for (const [room, level] of [['main', 4], ['cellar', 3], ['hunter', 2], [undefined, undefined]]) assert.equal(buildCancelled(house, room, level, MINUTE), null);
  });

  test('Punkty Czasu bring a room\u2019s end nearer, one a minute, and raise it at once when they pay for all that is left', () => {
    const { house: building } = beginBuild(standing(2), 'main', 0, content);
    const { endsAt, cost } = building.build;
    const some = buildSkipped(building, 30_000, 10);
    assert.deepEqual([some.spent, some.house.build], [10, { room: 'main', level: 2, startedAt: -10 * MINUTE, endsAt: endsAt - 10 * MINUTE, cost }]);
    // Half a minute of the first has passed: the minute begun is paid whole.
    const all = buildSkipped(building, 30_000, 1e6);
    assert.deepEqual([all.spent, all.house.build, levelOf(all.house, 'main', content)], [rules.minutes[0], null, 2]);
    assert.deepEqual(building.build.endsAt, endsAt);
    // Those that wait come so much sooner too, the next under way where the first is done.
    const { house: queued } = beginBuild(building, 'cellar', 0, content);
    const [waits] = queued.queue;
    assert.deepEqual(buildSkipped(queued, 30_000, 10).house.queue, [{ ...waits, startedAt: waits.startedAt - 10 * MINUTE, endsAt: waits.endsAt - 10 * MINUTE }]);
    const next = buildSkipped(queued, 30_000, 1e6).house;
    assert.deepEqual([next.build.room, next.build.startedAt, next.queue], ['cellar', 30_000, []]);
  });

  // The author, 27.12.2026 (3735): „zdecydowanie za dużo tych zasobów to wymaga
  // szczególnie że Chata jest dostępna z tego co rozmawialiśmy od 50 poziomu”,
  // then (3741): „koszty zmniejsz 15 razy około”.
  test('the house and all in it take months of gathering where the Chata opens, not years, and nothing is built longer than its wood is gathered', () => {
    const opening = content.unlocksById.house.level;
    assert.equal(opening, 50);
    const levels = Array.from({ length: TOP }, (_, index) => index + 1);
    const builds = [
      ...levels.map((level) => ({ wood: upgradeCost(rules.building, level).wood, minutes: buildMinutes(rules.building, level, 1, content) })),
      ...rules.rooms.filter((room) => room.cost).flatMap(({ id }) => levels.slice(1).map((level) => ({ wood: roomCost(id, level, content).wood, minutes: roomMinutes(level, content) }))),
    ];
    const days = (level, of) => of.reduce((sum, { wood }) => sum + wood, 0) / gatheredInDay(level, content);
    assert.deepEqual([[opening, builds], [opening, builds.slice(0, TOP)], [200, builds]].map(([level, of]) => Math.round(days(level, of))), [106, 18, 28]);
    for (const build of builds) assert.ok(build.minutes <= days(content.balance.maxLevel ?? 500, [build]) * 1440, JSON.stringify(build));
    // Every look is two days' gathering at the most.
    for (const { looks } of rules.slots) for (const { cost = {} } of looks) assert.ok(Object.values(cost).reduce((sum, amount) => sum + amount, 0) <= 2 * gatheredInDay(opening, content));
  });

  test('each level takes as much wood as stone, more than the one before, and iron ore too', () => {
    for (const { id, cost: levels } of rules.rooms.filter((room) => room.cost)) {
      assert.deepEqual(Object.keys(levels), ['wood', 'stone', 'iron-ore']);
      for (let level = 2; level <= TOP; level += 1) {
        const cost = roomCost(id, level, content);
        assert.ok(cost.wood === cost.stone && cost['iron-ore'] > 0, `${id} ${level}`);
        if (level > 2) assert.ok(cost.wood > roomCost(id, level - 1, content).wood && roomMinutes(level, content) >= roomMinutes(level - 1, content), `${id} ${level}`);
      }
    }
    // The first comes with the house.
    assert.deepEqual(roomCost('main', 1, content), {});
  });

  test('the Świetlica counts a visit a day for each of its levels', () => {
    assert.deepEqual([standing(4), ...[1, 2, 3, 4, 5].map((common) => standing(TOP, { common }))].map((house) => visitsCounted(house, content)), [0, 1, 2, 3, 4, 5]);
  });
});

describe('the looks', () => {
  const [plain, ...others] = stove.looks;

  test('the plain one is there for nothing, another once bought, and only of what stands', () => {
    const house = standing(1);
    assert.equal(lookShown(house, stove), plain.id);
    assert.equal(hasLook(house, stove, plain), true);
    assert.equal(code(lookBlock(house, stove.id, others[0].id, false, content)), 'not_owned');
    assert.equal(lookBlock(house, stove.id, others[0].id, true, content), null);
    assert.equal(code(lookBlock(house, stove.id, plain.id, true, content)), 'owned');
    assert.deepEqual(lookBlock(standing(0), stove.id, plain.id, false, content), { code: 'no_room', level: 1 });
    for (const [slot, look] of [['main-stove', 'gold'], ['kitchen', plain.id], [null, plain.id], ['main-walls', 'gold']]) assert.equal(code(lookBlock(house, slot, look, false, content)), 'invalid_look');
    const bought = withLookBought(house, stove.id, others[0].id);
    assert.equal(lookShown(bought, stove), others[0].id);
    assert.equal(code(lookBlock(bought, stove.id, others[0].id, true, content)), 'owned');
    // Changed back and forth for nothing, and still the player's.
    const back = withLook(bought, stove.id, plain.id);
    assert.equal(lookShown(back, stove), plain.id);
    assert.equal(lookBlock(back, stove.id, others[0].id, false, content), null);
    // A look the game no longer has shows as the plain one.
    assert.equal(lookShown(standing(1, {}, { looks: { [stove.id]: 'gone' } }), stove), plain.id);
  });

  test('of the whole house and of the garden from its first level; the garden has the most of them', () => {
    const own = slotsOf(standing(1), content);
    assert.deepEqual([...new Set(own.map((slot) => slot.room ?? null))], [null, 'main', 'garden']);
    assert.deepEqual(slotsOf(standing(0), content), []);
    const count = (room) => rules.slots.filter((slot) => slot.room === room).reduce((sum, slot) => sum + slot.looks.length, 0);
    for (const { id } of rules.rooms) if (id !== 'garden') assert.ok(count('garden') > count(id), `${id}: ${count(id)} of ${count('garden')}`);
    assert.deepEqual(slotOf('house').looks.map((look) => look.id), ['shingle', 'thatch', 'red', 'white', 'carved']);
  });

  test('a bought one adds 5 to 20 of Wystrój by its price, the plain one none', () => {
    const { least, most, from, to } = rules.decor.look;
    assert.equal(lookDecor(plain, content), 0);
    assert.equal(lookDecor({ id: 'x', name: 'x', cost: { wood: from } }, content), least);
    assert.equal(lookDecor({ id: 'x', name: 'x', cost: { wood: to / 2, stone: to / 2 } }, content), most);
    for (const { looks } of rules.slots) {
      const worth = looks.filter((look) => look.cost).map((look) => lookDecor(look, content));
      for (const one of worth) assert.ok(one >= least && one <= most);
      assert.deepEqual([...worth].sort((a, b) => a - b), worth);
    }
  });
});

describe('the Wystrój', () => {
  test('the levels of the house and of its rooms, the looks bought and the trophies, by the hunter’s room', () => {
    const { level, trophy } = rules.decor;
    // Nothing before the house stands, whatever is held.
    assert.equal(houseDecor(standing(0), 40, content), 0);
    // The house's own level and the main room's; the garden has none.
    assert.equal(houseDecor(standing(1), 0, content), 2 * level);
    assert.equal(houseDecor(standing(3, { main: 2, cellar: 3 }), 0, content), (3 + 2 + 3 + 1) * level);
    const looked = withLookBought(standing(1), stove.id, stove.looks[1].id);
    assert.equal(houseDecor(looked, 0, content), 2 * level + lookDecor(stove.looks[1], content));
    // A look put away counts as before.
    assert.equal(houseDecor(withLook(looked, stove.id, stove.looks[0].id), 0, content), houseDecor(looked, 0, content));
    assert.equal(houseDecor(standing(2), 37, content), 4 * level + Math.round(37 * trophy[0]));
    for (let hunter = 1; hunter < trophy.length; hunter += 1) {
      assert.equal(trophyDecor(hunter, content), trophy[hunter]);
      assert.equal(houseDecor(standing(3, { hunter }), 37, content), level * (3 + 1 + 1 + hunter) + Math.round(37 * trophy[hunter]));
    }
  });
});

// The author, 28.12.2026 (3760-2): the gifts of the Wystrój, each once.
describe('the gifts of the Wystrój', () => {
  const { gifts } = rules.decor;
  const none = () => false;
  const states = (house, decor, has = none) => giftsOf(house, decor, has, content).map((gift) => [gift.at, gift.taken ? 'taken' : gift.waits ? 'waits' : 'to come']);

  test('come at the steps the author accepted, each one thing', () => {
    assert.deepEqual(gifts.map(({ at, id: _, name: __, ...gift }) => [at, gift]), [
      [200, { timePoints: 120 }],
      [350, { slot: 'main-stove', look: 'painted' }],
      [700, { slot: 'house', look: 'carved' }],
      [850, { rarity: 'legendary' }],
      [1500, { cosmetic: 'frame-carved-beam' }],
      [2000, { achievement: 'householder' }],
    ]);
  });

  test('one reached waits until it is taken, once and for good, also in a house that had its Wystrój before', () => {
    const house = standing(2);
    assert.deepEqual(states(house, 199).map(([, state]) => state), Array(6).fill('to come'));
    assert.deepEqual(states(house, 700), [[200, 'waits'], [350, 'waits'], [700, 'waits'], [850, 'to come'], [1500, 'to come'], [2000, 'to come']]);
    const taken = withGift(withGift(house, gifts[0]), gifts[1]);
    assert.deepEqual(states(taken, 700).slice(0, 3), [[200, 'taken'], [350, 'taken'], [700, 'waits']]);
    // What the character has from elsewhere already is taken too.
    assert.deepEqual(states(house, 2_000, (gift) => gift.achievement === 'householder').at(-1), [2000, 'taken']);
    // Nothing waits before the house stands, and a house that kept nothing of it took none.
    assert.ok(states(standing(0), 2_000).every(([, state]) => state === 'to come'));
    assert.deepEqual(houseFrom({ rooms: { main: 2 } }, 1, 0).gifts, []);
    assert.deepEqual(houseFrom(houseState(taken), 2, 0), taken);
  });

  test('a look given is the player’s, not put on by itself, never sold, and adds nothing to the Wystrój', () => {
    const painted = stove.looks.find((look) => look.gift);
    const house = standing(2);
    assert.equal(hasLook(house, stove, painted), false);
    assert.deepEqual(lookBlock(house, stove.id, painted.id, true, content), { code: 'gift_look', decor: 350 });
    assert.equal(code(lookBlock(house, stove.id, painted.id, false, content)), 'not_owned');
    const given = withGift(house, gifts[1]);
    assert.deepEqual([hasLook(given, stove, painted), lookShown(given, stove), lookBlock(given, stove.id, painted.id, false, content)], [true, 'stone', null]);
    assert.equal(code(lookBlock(given, stove.id, painted.id, true, content)), 'owned');
    assert.deepEqual([lookDecor(painted, content), houseDecor(given, 0, content)], [0, houseDecor(house, 0, content)]);
    assert.deepEqual([givenAt('main-stove', 'painted', content), givenAt('house', 'carved', content), givenAt('house', 'red', content)], [350, 700, null]);
  });

  test('the item is legendary, for the character’s class and level, the same for the same seed', () => {
    const whose = { level: 120, classId: 'mage', classLevel: 110, wornSlots: ['weapon'] };
    for (let id = 1; id <= 40; id += 1) {
      const item = houseItem({ ...whose, seed: `${id}:house-gift:item`, rarity: 'legendary' }, content);
      assert.equal(item.rarity, 'legendary');
      assert.ok(item.slot !== 'weapon' && item.level <= 120, JSON.stringify(item));
      assert.deepEqual(houseItem({ ...whose, seed: `${id}:house-gift:item`, rarity: 'legendary' }, content), item);
    }
    // The attic's own item is drawn the same way.
    assert.equal(atticItem({ ...whose, id: 7, week: '2026-52' }, content).rarity, rules.attic.legendary.rarity);
  });
});

describe('the wall', () => {
  test('as many trophies as it takes, each once, of those held, once the house has the hunter’s room', () => {
    const { wall } = rules.rooms.find((room) => room.id === 'hunter');
    const held = content.trophies.slice(0, wall + 2).map((trophy) => trophy.monster);
    const house = standing(3);
    assert.equal(wallBlock(house, held.slice(0, wall), held, content), null);
    assert.equal(wallBlock(house, [], held, content), null);
    assert.equal(wallBlock(house, [null, held[0], null], held, content), null);
    assert.deepEqual(wallBlock(standing(2), [], held, content), { code: 'no_room', level: 3 });
    for (const wrong of [held.slice(0, wall + 1), [held[0], held[0]], ['wolf-of-nobody'], held[0], undefined, [7], [undefined]]) assert.equal(code(wallBlock(house, wrong, held, content)), 'invalid_wall', JSON.stringify(wrong));
  });
});

describe('the cellar', () => {
  test('a Najeźdźca takes 2% less for each of its levels, in every share of the toll', () => {
    const { toll } = invasionRules(content);
    assert.deepEqual([0, 1, 3, 5].map((level) => cellarKeeps(level, content)), [0, 0.02, 0.06, 0.1]);
    for (const ratio of [0.8, 1.5, 4]) {
      assert.equal(tollShare(ratio, content), tollShare(ratio, content, 0));
      for (let level = 1; level <= TOP; level += 1) assert.ok(Math.abs(tollShare(ratio, content, level) - toll * invaderLoot(ratio, content) * (1 - 0.02 * level)) < 0.0001);
    }
    const hunt = { result: 'success', gold: 10_000, materials: { 'material:common': 100 } };
    assert.deepEqual([invasionToll(hunt, 0.8, content), invasionToll(hunt, 0.8, content, 5)], [{ gold: 1000, materials: { 'material:common': 10 } }, { gold: 900, materials: { 'material:common': 9 } }]);
    // Where the game has no houses, nothing of it.
    assert.equal(cellarKeeps(5, { ...content, house: null }), 0);
  });
});

// A character that knows something of every profession and has met creatures.
const knowing = (level) => ({
  id: 7,
  level,
  classLevel: level,
  professions: Object.fromEntries(['herbalism', 'alchemy', 'fishing', 'farming', 'cooking'].map((id) => [id, { level: Math.min(200, level), xp: 0 }])),
  met: Object.keys(content.monstersById).slice(0, 200),
  patterns: [],
});
// The Encyklopedia of one who has had every good there is.
const HAD = hadAll();
const hosts = new Map([50, 100, 120, 175, 250, 400].map((level) => [level, { id: 7, level, classLevel: level, decor: 0, knows: knownGoods(knowing(level), HAD, content) }]));

describe('the guests', () => {
  const whose = hosts.get(120);
  // The guests of many houses on many days.
  const many = ({ level = 120, room = 2, decor = 0, knows } = {}) =>
    Array.from({ length: 400 }, (_, index) => {
      const host = { ...hosts.get(level), id: index % 40, decor, ...(knows && { knows }) };
      const guest = guestOf(host, { day: `2027-01-${String(1 + Math.floor(index / 40)).padStart(2, '0')}`, n: 1, taken: [], room }, content);
      return { ...guest, who: rules.guests.find((one) => one.id === guest.id), pay: goodGold(guest.ask, content), worth: goodGold(guest.leave, content) };
    });
  const first = (host, day = '2026-12-27', all = content) => guestOf(host, { day, n: 1, taken: [], room: 2 }, all);

  // Of a character that has never fished, however high its other professions.
  test('ask only for what the character has had already, and one who has had nothing for wood, stone and ore', () => {
    const kinds = (knows) => [...new Set(many({ knows, decor: 1000 }).map((guest) => guest.ask.kind))].sort();
    assert.deepEqual(kinds(), ['crop', 'dish', 'fish', 'herb', 'material', 'potion', 'resource']);
    const herbs = Object.fromEntries(content.herbs.map((herb) => [`herb:${herb.id}`, 3]));
    assert.deepEqual(kinds(knownGoods(knowing(120), herbs, content)), ['herb', 'resource']);
    assert.deepEqual(kinds(knownGoods(knowing(120), {}, content)), ['resource']);
  });

  test('the same for a character and a day, another for another', () => {
    assert.deepEqual(first(whose), first({ ...whose }));
    const days = Array.from({ length: 30 }, (_, index) => JSON.stringify({ ...first(whose, `2027-01-${index + 1}`), day: '' }));
    assert.ok(new Set(days).size > 15, `${new Set(days).size} different in 30 days`);
    const houses = Array.from({ length: 30 }, (_, index) => JSON.stringify(first({ ...whose, id: index })));
    assert.ok(new Set(houses).size > 15);
    // The same whatever language it is told in.
    const english = buildContent({ ...loadData(), house: overlayTexts(rules, enHouse) });
    assert.notEqual(english.house.guests[0].name, rules.guests[0].name);
    assert.deepEqual(first(whose, '2026-12-27', english), first(whose));
  });

  test('one a day, and with a guest room, where they stay the night, two from its third level and three at its fifth', () => {
    const [before, today, later] = ['2026-12-26', '2026-12-27', '2026-12-28'];
    const day = (house, days = { today, before }) => withGuests(house, whose, days, content);
    assert.deepEqual([standing(0), standing(1), standing(3), ...[1, 2, 3, 4, 5].map((guest) => standing(TOP, { guest }))].map((house) => guestsADay(house, content)), [0, 1, 1, 1, 1, 2, 2, 3]);
    assert.deepEqual(day(standing(0)).guests, []);
    // Without the room, only today's.
    const one = day(standing(3));
    assert.deepEqual(one.guests.map(({ day: at, n }) => [at, n]), [[today, 1]]);
    // Nothing changes them till the next day: neither another look, nor another Wystrój.
    assert.equal(day(one), one);
    assert.equal(withGuests(one, { ...whose, decor: 5000, level: 250 }, { today, before }, content), one);
    // The next day another comes, and yesterday's has gone.
    assert.deepEqual(day(one, { today: later, before: today }).guests.map(({ day: at }) => at), [later]);
    // With it, yesterday's waits too, also one nobody saw; the one answered stays answered.
    const five = day(standing(TOP, { guest: 5 }));
    assert.deepEqual(five.guests.map(({ day: at, n }) => [at, n]), [[before, 1], [before, 2], [before, 3], [today, 1], [today, 2], [today, 3]]);
    for (const at of [before, today]) assert.equal(new Set(five.guests.filter((guest) => guest.day === at).map((guest) => guest.id)).size, 3, 'three people of a day');
    const answered = { ...five, guests: five.guests.map((guest) => (guest.day === today && guest.n === 1 ? { ...guest, answer: 'given' } : guest)) };
    assert.equal(day(answered), answered);
    assert.deepEqual(day(answered, { today: later, before: today }).guests.map((guest) => [guest.day, guest.answer]), [[today, 'given'], [today, undefined], [today, undefined], [later, undefined], [later, undefined], [later, undefined]]);
    // A room raised today brings today's second one at once.
    const raised = day({ ...day(standing(TOP, { guest: 2 })), rooms: { guest: 3 } });
    assert.deepEqual(raised.guests.filter((guest) => guest.day === today).map(({ n }) => n), [1, 2]);
    // A look from before midnight, come after one from after it, changes nothing.
    assert.equal(day(day(standing(3), { today: later, before: today })).guests[0].day, later);
  });

  test('the Wystrój opens more of them, each no worse than those before', () => {
    const seen = (decor) => new Set(many({ decor }).map((guest) => guest.id));
    const from = [...new Set(rules.guests.map((guest) => guest.from))];
    assert.equal(rules.guests.length, 8);
    assert.deepEqual(from, [0, 100, 250, 500, 1000]);
    for (const at of from) {
      assert.deepEqual([...seen(at)].sort(), rules.guests.filter((guest) => guest.from <= at).map((guest) => guest.id).sort());
      if (at > 0) assert.ok(seen(at - 1).size < seen(at).size);
    }
  });

  // The author, 27.12.2026 (3685): „żeby on nie chciał zawsze drewna czy
  // kamienia, a też inne rzeczy”.
  test('they ask for the camp’s resources, herbs, crops, fish, dishes, potions and materials, only what the character can get', () => {
    const of = (guests) => [...new Set(guests.map(({ ask }) => (ask.kind === 'resource' ? ask.key : ask.kind)))].sort();
    for (const level of [50, 120, 250]) {
      const guests = many({ level, decor: 1000 });
      assert.deepEqual(of(guests), ['crop', 'dish', 'fish', 'herb', 'iron-ore', 'material', 'potion', 'stone', 'wood'], `${level}`);
      const { knows } = hosts.get(level);
      for (const { ask } of guests) if (ask.kind !== 'resource') assert.ok(knows.some((good) => good.kind === ask.kind && good.key === ask.key) && ask.count <= rules.guest.most, JSON.stringify(ask));
      // Not wood and stone all the time, nor hardly ever.
      const resources = guests.filter(({ ask }) => ['wood', 'stone'].includes(ask.key)).length / guests.length;
      assert.ok(resources > 0.15 && resources < 0.45, `${level}: ${resources}`);
    }
    // One who knows nothing yet is asked for the camp's resources alone.
    assert.deepEqual(of(many({ decor: 1000, knows: [] })), ['iron-ore', 'stone', 'wood']);
  });

  test('wood and stone by 3 to 8% of a day’s gathering, more in a higher main room, and the rest for about as much gold', () => {
    assert.deepEqual([50, 100, 200, 250].map((level) => gatheredInDay(level, content)), [8000, 13000, 30000, 40000]);
    assert.deepEqual([1, 75, 150, 500].map((level) => gatheredInDay(level, content)), [8000, 10500, 21500, 40000]);
    let before = 0;
    for (let room = 1; room <= TOP; room += 1) {
      const day = gatheredInDay(whose.level, content);
      const guests = many({ room, decor: 1000 });
      const wood = guests.filter(({ ask }) => ['wood', 'stone'].includes(ask.key)).map(({ ask }) => ask.count);
      for (const count of wood) assert.ok(count % rules.guest.step === 0 && count >= day * 0.029 && count <= day * 0.081, `${room}: ${count}`);
      const average = wood.reduce((sum, count) => sum + count, 0) / wood.length;
      assert.ok(average > before, `${room}: ${average}`);
      before = average;
      const most = goodGold({ kind: 'resource', key: 'wood', count: Math.ceil(day * 0.081) }, content) * 1.5;
      for (const { ask, pay } of guests) if (ask.kind !== 'resource') assert.ok(pay > 0 && pay <= most, `${JSON.stringify(ask)}: ${pay} of ${most}`);
    }
  });

  test('they leave one good of another kind, of the character’s level, worth about twice what they took, never more than three times', () => {
    for (const level of [50, 100, 175, 250, 400]) {
      const guests = many({ level, decor: 1000 });
      for (const { ask, leave: { kind, key, count }, pay, worth, who } of guests) {
        assert.ok(count >= 1 && worth <= 3 * pay && worth >= 1.5 * pay, `${level}: ${count} × ${key} worth ${worth} for ${pay}`);
        assert.ok(who.kinds.includes(kind) && kind !== ask.kind);
        if (kind === 'material') assert.ok(content.raritiesById[parseStack(key).rarityId]);
        else assert.ok({ herb: content.herbsById, potion: content.potionsById, dish: content.dishesById }[kind][key].level <= level, key);
      }
      const times = guests.map((guest) => guest.worth / guest.pay);
      const average = times.reduce((sum, one) => sum + one, 0) / times.length;
      assert.ok(average > 1.8 && average < 2.4, `${level}: ${average}`);
      assert.deepEqual([...new Set(guests.map((guest) => guest.leave.kind))].sort(), ['dish', 'herb', 'material', 'potion']);
    }
  });

  test('an exchange brings the oak 1 to 2% of an acorn, more in a higher main room', () => {
    const drops = [0, 1, 2, 3, 4, 5].map((main) => exchangeDrops(standing(main ? TOP : 0, { main }), content));
    assert.deepEqual([drops[0], drops[1], drops[5]], [0, 10, 20]);
    for (let main = 2; main <= 5; main += 1) assert.ok(drops[main] > drops[main - 1]);
  });

  test('a higher main room makes the exchanges as much larger as its words say', () => {
    assert.deepEqual([1, 2, 3, 4, 5].map((main) => Math.round(100 * exchangeGrowth(main, content))), [0, 29, 57, 86, 114]);
    const asked = (main) => {
      const all = Array.from({ length: 400 }, (_, index) => guestOf({ ...hosts.get(250), decor: 0 }, { day: `day ${index}`, n: 1, taken: [], room: main }, content)).filter((guest) => guest.ask.key === 'wood');
      return all.reduce((sum, guest) => sum + guest.ask.count, 0) / all.length;
    };
    assert.ok(Math.abs(asked(5) / asked(1) - 1 - exchangeGrowth(5, content)) < 0.06);
  });
});

describe('the attic', () => {
  const weeks = Array.from({ length: 600 }, (_, index) => `week ${index}`);
  const finds = (level, room, more = {}) => weeks.map((week) => atticFind({ id: 7, week, level, room, ...more }, content));

  test('the same for a character and a week: herbs, minerals, a potion, a dish or a card, never above the character’s level', () => {
    assert.deepEqual(finds(120, 3), finds(120, 3));
    for (const level of [50, 120, 400]) {
      const found = finds(level, 3);
      assert.deepEqual([...new Set(found.map((find) => find.kind))].sort(), ['card', 'dish', 'herb', 'mineral', 'potion']);
      for (const { kind, key, count } of found) {
        if (kind !== 'card') assert.ok(count >= 1 && { herb: content.herbsById, mineral: content.mineralsById, potion: content.potionsById, dish: content.dishesById }[kind][key].level <= level, key);
      }
    }
    assert.ok(finds(120, 3, { cards: false }).every((find) => find.kind !== 'card'));
  });

  test('worth an hour of work for each of its levels, and a legendary item now and then only at the last', () => {
    const { hours } = rules.rooms.find((room) => room.id === 'attic');
    for (const level of [50, 250]) {
      let before = 0;
      for (let room = 1; room <= TOP; room += 1) {
        const worth = finds(level, room).filter((find) => find.key).map((find) => (find.count * goodHours(find, content)) / workHour(level, content));
        const average = worth.reduce((sum, one) => sum + one, 0) / worth.length;
        assert.ok(average > before && average > hours[room - 1] * 0.7 && average < hours[room - 1] * 1.3, `${level}, ${room}: ${average} of ${hours[room - 1]}`);
        before = average;
      }
    }
    assert.deepEqual([1, 2, 3, 4, 5].map((room) => atticItemChance(room, content)), [0, 0, 0, 0, rules.attic.legendary.chance]);
    for (let room = 1; room < TOP; room += 1) assert.ok(finds(250, room).every((find) => find.kind !== 'item'));
    const items = finds(250, TOP).filter((find) => find.kind === 'item').length / weeks.length;
    assert.ok(items > 0.02 && items < 0.07, `${items}`);
  });
});

test('the data’s own rules are checked before every deployment', () => {
  const data = structuredClone(loadData());
  const { building, points, rooms, slots, decor, guest, guests } = data.house;
  building.costs[0].levels.pop();
  points[2] = 7;
  rooms[0].cost.wood.pop();
  rooms[2].cost = { 'iron-ore': [0, 1, 1, 1] };
  rooms[3].toll = 0.02;
  rooms[4].from = 2;
  rooms[5].visits[4] = 1;
  slots[1].looks[0].cost = { stone: 6_000 };
  slots[1].looks[1].cost.stone = 100;
  decor.trophy = [1, 2];
  slots[1].looks.at(-1).cost = { stone: 5_000 };
  decor.gifts[1].at = 250;
  decor.gifts[2].look = 'red';
  decor.gifts[3].timePoints = 5;
  decor.gifts[4].cosmetic = 'frame-gate';
  decor.gifts[5].at = 1_900;
  guest.share.pop();
  guests[1].kinds = ['herb'];
  guests[4].worth = 1.6;
  assert.deepEqual(validateData(data), [
    'house.json: building: koszt wood ma rosnąć przez 5 poziomów',
    'house.json: adds: 3. zdanie nie mówi o 7 Punktach Czasu',
    'house.json: hunter: toll ma tylko cellar',
    'house.json: main: koszt wood na 3 poziomy zamiast 4',
    'house.json: cellar: 2. poziom nic nie kosztuje',
    'house.json: guest: izby mają iść po poziomach domu',
    'house.json: common: visits ma mieć 5 liczb, żadna mniejsza od poprzedniej',
    'house.json: house: red: prezentem (decor.gifts) jest 1 razy, a ma być 0',
    'house.json: house: carved: prezentem (decor.gifts) jest 0 razy, a ma być 1',
    'house.json: main-stove: stone: za darmo jest tylko pierwszy wygląd, a każdy inny ma cenę albo jest prezentem',
    'house.json: main-stove: white: cena 100 jest poza 2000–20000',
    'house.json: main-stove: painted: za darmo jest tylko pierwszy wygląd, a każdy inny ma cenę albo jest prezentem',
    'house.json: decor.trophy: ma być 6 liczb, od domu jeszcze bez izby łowcy, żadna mniejsza od poprzedniej',
    'house.json: decor.gifts: progi mają rosnąć, a żaden nie może być progiem gości',
    'house.json: decor.gifts: house: nie ma wyglądu house red oznaczonego jako prezent',
    'house.json: decor.gifts: item: ma być jedną rzeczą',
    'house.json: decor.gifts: item: nazwę ma każdy prezent oprócz Punktów Czasu',
    'house.json: decor.gifts: frame: nie ma takiej rzeczy: cosmetic frame-gate',
    'house.json: decor.gifts: title: nie ma takiej rzeczy: achievement householder',
    'house.json: guest.share: ma być 5 par od i do',
    'house.json: gatherer: na prośbę o herb nie ma czego innego zostawić',
    'house.json: innkeeper: goście mają iść po Wystroju, a wymiana nie może być coraz gorsza',
  ]);
});
