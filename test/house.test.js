// The rules of the Chata (src/engine/house.js; DECISIONS.md, „Chata: zasady,
// dane i serwer”): the rooms built one at a time, the looks, the Wystrój, the
// guest of a day, the wall, and what a cellar keeps from a Najeźdźca. The
// numbers come from data/house.json, as the author may still change them.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { goodPrice, overlayTexts, parseStack, spiritGold } from '../src/engine/index.js';
import { buildContent } from '../src/engine/content.js';
import {
  beginBuild,
  buildBlock,
  cellarKeeps,
  gatheredInDay,
  guestOf,
  hasLook,
  houseAt,
  houseDecor,
  levelOf,
  lookBlock,
  lookDecor,
  lookShown,
  newHouse,
  roomCost,
  roomMinutes,
  topLevel,
  trophyDecor,
  wallBlock,
  withLook,
  withLookBought,
} from '../src/engine/house.js';
import { invasionToll, invaderLoot, invasionRules, tollShare } from '../src/engine/invasions.js';
import enHouse from '../data/en/house.json' with { type: 'json' };
import { loadData, validateData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';

const rules = content.house;
const MINUTE = 60_000;
// A house whose rooms stand at these levels.
const standing = (rooms, more = {}) => ({ ...newHouse(), rooms, ...more });
const stove = rules.slots.find((slot) => slot.id === 'main-stove');

describe('the rooms', () => {
  test('the main one first, one at a time, up to the top; a level counts once its time has passed', () => {
    const none = newHouse();
    assert.equal(buildBlock(none, 'cellar', content), 'main_first');
    assert.equal(buildBlock(none, 'kitchen', content), 'invalid_room');
    assert.equal(buildBlock(none, { id: 'main' }, content), 'invalid_room');
    assert.equal(buildBlock(none, 'main', content), null);
    const building = beginBuild(none, 'main', 1000, content);
    assert.deepEqual(building.build, { room: 'main', level: 1, startedAt: 1000, endsAt: 1000 + rules.minutes[0] * MINUTE, cost: roomCost('main', 1, content) });
    // Nothing else meanwhile, and the level not yet.
    for (const room of ['main', 'hunter']) assert.equal(buildBlock(building, room, content), 'building');
    const { endsAt } = building.build;
    assert.equal(houseAt(building, endsAt - 1), building);
    const built = houseAt(building, endsAt);
    assert.deepEqual([levelOf(built, 'main'), built.build], [1, null]);
    // The other two in any order, whatever the main one's level.
    for (const room of ['main', 'cellar', 'hunter']) assert.equal(buildBlock(built, room, content), null);
    assert.equal(buildBlock(standing({ main: topLevel(content) }), 'main', content), 'max_level');
    assert.equal(buildBlock(standing({ main: 1, cellar: topLevel(content) }), 'cellar', content), 'max_level');
  });

  test('each level takes as much wood as stone, more than the one before, and iron ore only where it costs some', () => {
    assert.deepEqual(rules.rooms.map((room) => room.id), ['main', 'cellar', 'hunter']);
    for (const { id } of rules.rooms) {
      for (let level = 1; level <= topLevel(content); level += 1) {
        const cost = roomCost(id, level, content);
        assert.equal(cost.wood, cost.stone, `${id} ${level}`);
        if (level > 1) assert.ok(cost.wood > roomCost(id, level - 1, content).wood && roomMinutes(level, content) >= roomMinutes(level - 1, content), `${id} ${level}`);
      }
    }
    // The first room stands on wood and stone alone.
    assert.deepEqual(Object.keys(roomCost('main', 1, content)), ['wood', 'stone']);
    assert.ok(roomCost('main', 2, content)['iron-ore'] > 0);
  });
});

describe('the looks', () => {
  const [plain, ...others] = stove.looks;

  test('the plain one is there for nothing, another once bought, and only in a room that stands', () => {
    const house = standing({ main: 1 });
    assert.equal(lookShown(house, stove), plain.id);
    assert.equal(hasLook(house, stove, plain), true);
    assert.equal(lookBlock(house, stove.id, others[0].id, false, content), 'not_owned');
    assert.equal(lookBlock(house, stove.id, others[0].id, true, content), null);
    assert.equal(lookBlock(house, stove.id, plain.id, true, content), 'owned');
    assert.equal(lookBlock(newHouse(), stove.id, plain.id, false, content), 'no_room');
    for (const [slot, look] of [['main-stove', 'gold'], ['kitchen', plain.id], [null, plain.id], ['main-walls', 'gold']]) assert.equal(lookBlock(house, slot, look, false, content), 'invalid_look');
    const bought = withLookBought(house, stove.id, others[0].id);
    assert.equal(lookShown(bought, stove), others[0].id);
    assert.equal(lookBlock(bought, stove.id, others[0].id, true, content), 'owned');
    // Changed back and forth for nothing, and still the player's.
    const back = withLook(bought, stove.id, plain.id);
    assert.equal(lookShown(back, stove), plain.id);
    assert.equal(lookBlock(back, stove.id, others[0].id, false, content), null);
    // A look the game no longer has shows as the plain one.
    assert.equal(lookShown(standing({ main: 1 }, { looks: { [stove.id]: 'gone' } }), stove), plain.id);
    // A slot still without drawings has none.
    assert.equal(lookShown(house, { ...stove, id: 'main-floor', looks: [] }), null);
  });

  test('a bought one adds 5 to 20 of Wystrój by its price, the plain one none', () => {
    const { least, most, from, to } = rules.decor.look;
    assert.equal(lookDecor(plain, content), 0);
    assert.equal(lookDecor({ id: 'x', name: 'x', cost: { wood: from } }, content), least);
    assert.equal(lookDecor({ id: 'x', name: 'x', cost: { wood: to / 2, stone: to / 2 } }, content), most);
    const worth = others.map((look) => lookDecor(look, content));
    for (const one of worth) assert.ok(one >= least && one <= most);
    assert.deepEqual([...worth].sort((a, b) => a - b), worth);
  });
});

describe('the Wystrój', () => {
  test('the rooms’ levels, the looks bought and the trophies, by the hunter’s room', () => {
    const { level, trophy } = rules.decor;
    // Nothing before the house stands, whatever is held.
    assert.equal(houseDecor(newHouse(), 40, content), 0);
    assert.equal(houseDecor(standing({ main: 1 }), 0, content), level);
    assert.equal(houseDecor(standing({ main: 2, cellar: 3, hunter: 1 }), 0, content), 6 * level);
    const looked = withLookBought(standing({ main: 1 }), stove.id, stove.looks[1].id);
    assert.equal(houseDecor(looked, 0, content), level + lookDecor(stove.looks[1], content));
    // A look put away counts as before.
    assert.equal(houseDecor(withLook(looked, stove.id, stove.looks[0].id), 0, content), houseDecor(looked, 0, content));
    for (let hunter = 0; hunter < trophy.length; hunter += 1) {
      assert.equal(trophyDecor(hunter, content), trophy[hunter]);
      assert.equal(houseDecor(standing({ main: 1, hunter }), 37, content), level * (1 + hunter) + Math.round(37 * trophy[hunter]));
    }
  });
});

describe('the wall', () => {
  test('as many trophies as it takes, each once, of those held, once the hunter’s room stands', () => {
    const { wall } = rules.rooms.find((room) => room.id === 'hunter');
    const held = content.trophies.slice(0, wall + 2).map((trophy) => trophy.monster);
    const house = standing({ main: 1, hunter: 1 });
    assert.equal(wallBlock(house, held.slice(0, wall), held, content), null);
    assert.equal(wallBlock(house, [], held, content), null);
    assert.equal(wallBlock(house, [null, held[0], null], held, content), null);
    assert.equal(wallBlock(standing({ main: 1 }), [], held, content), 'no_room');
    for (const wrong of [held.slice(0, wall + 1), [held[0], held[0]], ['wolf-of-nobody'], held[0], undefined, [7], [undefined]]) assert.equal(wallBlock(house, wrong, held, content), 'invalid_wall', JSON.stringify(wrong));
  });
});

describe('the cellar', () => {
  test('a Najeźdźca takes 2% less for each of its levels, in every share of the toll', () => {
    const { toll } = invasionRules(content);
    assert.deepEqual([0, 1, 3, 5].map((level) => cellarKeeps(level, content)), [0, 0.02, 0.06, 0.1]);
    for (const ratio of [0.8, 1.5, 4]) {
      assert.equal(tollShare(ratio, content), tollShare(ratio, content, 0));
      for (let level = 1; level <= topLevel(content); level += 1) assert.ok(Math.abs(tollShare(ratio, content, level) - toll * invaderLoot(ratio, content) * (1 - 0.02 * level)) < 0.0001);
    }
    const hunt = { result: 'success', gold: 10_000, materials: { 'material:common': 100 } };
    assert.deepEqual([invasionToll(hunt, 0.8, content), invasionToll(hunt, 0.8, content, 5)], [{ gold: 1000, materials: { 'material:common': 10 } }, { gold: 900, materials: { 'material:common': 9 } }]);
    // Where the game has no houses, nothing of it.
    assert.equal(cellarKeeps(5, { ...content, house: null }), 0);
  });
});

describe('the guest', () => {
  const whose = { id: 7, day: '2026-12-27', level: 120, classLevel: 120, room: 2, decor: 0 };
  // The guests of many houses on many days, each with what the builder's
  // spirit pays for what it asks.
  const many = (over = {}) =>
    Array.from({ length: 400 }, (_, index) => {
      const guest = guestOf({ ...whose, id: index % 40, day: `2027-01-${String(1 + Math.floor(index / 40)).padStart(2, '0')}`, ...over }, content);
      const who = rules.guests.find((one) => one.id === guest.id);
      return { ...guest, who, pay: spiritGold(who.resource, guest.amount, content), worth: goodPrice(guest, content) * guest.count };
    });

  test('the same for a character and a day, another for another, none before the main room stands', () => {
    assert.deepEqual(guestOf(whose, content), guestOf({ ...whose }, content));
    const days = Array.from({ length: 30 }, (_, index) => JSON.stringify({ ...guestOf({ ...whose, day: `2027-01-${index + 1}` }, content), day: '' }));
    assert.ok(new Set(days).size > 15, `${new Set(days).size} different in 30 days`);
    const houses = Array.from({ length: 30 }, (_, index) => JSON.stringify(guestOf({ ...whose, id: index }, content)));
    assert.ok(new Set(houses).size > 15);
    assert.equal(guestOf({ ...whose, room: 0 }, content), null);
    // The same whatever language it is told in.
    const english = buildContent({ ...loadData(), house: overlayTexts(rules, enHouse) });
    assert.notEqual(english.house.guests[0].name, rules.guests[0].name);
    assert.deepEqual(guestOf(whose, english), guestOf(whose, content));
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

  test('it asks for wood or stone, 3 to 8% of a day’s gathering, more in a higher main room', () => {
    assert.deepEqual([50, 100, 200, 250].map((level) => gatheredInDay(level, content)), [8000, 13000, 30000, 40000]);
    assert.deepEqual([1, 75, 150, 500].map((level) => gatheredInDay(level, content)), [8000, 10500, 21500, 40000]);
    let before = 0;
    for (let room = 1; room <= topLevel(content); room += 1) {
      const day = gatheredInDay(whose.level, content);
      const guests = many({ room, decor: 1000 });
      assert.deepEqual([...new Set(guests.map((guest) => guest.who.resource))].sort(), ['stone', 'wood']);
      const shares = guests.map((guest) => guest.amount / day);
      assert.ok(Math.min(...shares) >= 0.029 && Math.max(...shares) <= 0.081, `${room}: ${Math.min(...shares)}–${Math.max(...shares)}`);
      const average = shares.reduce((sum, one) => sum + one, 0) / shares.length;
      assert.ok(average > before);
      before = average;
      for (const { amount } of guests) assert.equal(amount % rules.guest.step, 0);
    }
  });

  test('it leaves one good of the character’s level, worth about twice what the builder’s spirit pays, never more than three times', () => {
    for (const level of [50, 100, 175, 250, 400]) {
      const guests = many({ level, classLevel: level, decor: 1000 });
      for (const { kind, key, count, pay, worth, who } of guests) {
        assert.ok(count >= 1 && worth <= 3 * pay && worth >= 1.5 * pay, `${level}: ${count} × ${key} worth ${worth} for ${pay}`);
        assert.ok(who.kinds.includes(kind));
        if (kind === 'material') assert.ok(content.raritiesById[parseStack(key).rarityId]);
        else assert.ok({ herb: content.herbsById, potion: content.potionsById, dish: content.dishesById }[kind][key].level <= level, key);
      }
      const times = guests.map((guest) => guest.worth / guest.pay);
      const average = times.reduce((sum, one) => sum + one, 0) / times.length;
      assert.ok(average > 1.8 && average < 2.4, `${level}: ${average}`);
      assert.deepEqual([...new Set(guests.map((guest) => guest.kind))].sort(), ['dish', 'herb', 'material', 'potion']);
    }
  });
});

test('the data’s own rules are checked before every deployment', () => {
  const data = structuredClone(loadData());
  const { rooms, slots, decor, guest, guests } = data.house;
  rooms[0].cost.wood.pop();
  rooms[1].cost = { 'iron-ore': [0, 1, 1, 1, 1] };
  rooms[2].toll = 0.02;
  slots[0].looks[0].cost = { stone: 60_000 };
  slots[0].looks[1].cost.stone = 1000;
  decor.trophy = [1, 2];
  guest.share.pop();
  guests[4].worth = 1.6;
  assert.deepEqual(validateData(data), [
    'house.json: main: koszt wood na 4 poziomy zamiast 5',
    'house.json: cellar: 1. poziom nic nie kosztuje',
    'house.json: hunter: toll ma tylko piwnica',
    'house.json: main-stove: stone: za darmo jest tylko pierwszy wygląd',
    'house.json: main-stove: white: cena 1000 jest poza 30000–300000',
    'house.json: decor.trophy: ma być 6 liczb, od izby jeszcze niezbudowanej, żadna mniejsza od poprzedniej',
    'house.json: guest.share: ma być 5 par od i do',
    'house.json: innkeeper: goście mają iść po Wystroju, a wymiana nie może być coraz gorsza',
  ]);
});
