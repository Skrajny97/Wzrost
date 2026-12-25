// What the wagon of the brotherhoods' glade comes back with (src/engine/brotherhood-wagon.js): by the character's level and its standing with
// the Bractwo whose trade the goods are, each choice worth as much on average, now and then something better, never divine; an item every fourth
// Monday, and what comes to one character of an account a week.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';

const content = e.buildContent(loadData());
const { cargo, luck, holds } = content.brotherhoodPlace.wagon;
const HOUR = 3600000;
const WEEK = 7 * 24 * HOUR;
const ORDER = content.rarities.map(({ id }) => id);
const levelsAt = (level) => ({ character: level, ...Object.fromEntries(content.professions.map(({ id }) => [id, Math.min(100, level)])) });
const everybody = (standing) => ({ hunters: standing, merchants: standing, herbalists: standing, smiths: standing });
const whose = (level, standing) => ({ levels: levelsAt(level), standings: everybody(standing) });
const gold = (level) => e.explorationGold(level, content);

test('the goods go by the level and the standing, and a dearer thing comes in fewer pieces', () => {
  const brings = (level, standing) => Object.fromEntries(e.CARGOES.map((back) => [back, e.wagonBrings({ back, hours: holds[standing] }, whose(level, standing), content).map(({ key, count }) => (key === 'gold' ? ['gold', Math.round(count / 10) * 10] : [key, count]))]));
  const parts = (level, standing) => brings(level, standing).part[0];
  // A full wagon of a stranger and of a friend.
  assert.deepEqual([25, 60, 120, 250].map((level) => [parts(level, 0), parts(level, 4)]), [
    [['straps', 11], ['fittings', 8]],
    [['fittings', 12], ['shards', 8]],
    [['shards', 12], ['amber', 5]],
    [['shards', 25], ['amber', 11]],
  ]);
  const materials = (level, standing) => brings(level, standing).material[0];
  assert.deepEqual([25, 60, 120, 250].map((level) => [materials(level, 0), materials(level, 4)]), [
    [['material:rare', 10], ['material:unique', 8]],
    [['material:unique', 5], ['material:epic', 4]],
    [['material:epic', 2], ['material:legendary', 2]],
    [['material:epic', 2], ['material:legendary', 2]],
  ]);
  const items = (level, standing) => brings(level, standing).item;
  assert.deepEqual([25, 60, 120, 250].map((level) => [items(level, 0)[0][0], items(level, 4)[0][0]]), [['unique', 'epic'], ['epic', 'legendary'], ['epic', 'legendary'], ['epic', 'legendary']]);
  assert.deepEqual(brings(120, 0).item, [['epic', 1], ['gold', 2870]]);
  // The gem goes by the Górnictwo alone, and its price is the same.
  assert.deepEqual([brings(120, 0).gem, brings(120, 4).gem].map(([[key, count], rest]) => [content.mineralsById[key].kind, count, rest]), [['gem', 1, ['gold', 1710]], ['gem', 1, ['gold', 5120]]]);
  // Rarer from the third standing on, by whose trade it is, and not before.
  assert.equal(e.cargoOf('part', { levels: levelsAt(120), standings: { ...everybody(4), smiths: 2 } }, content).rarity, 'epic');
  assert.equal(e.cargoOf('part', { levels: levelsAt(120), standings: { ...everybody(0), smiths: 3 } }, content).rarity, 'legendary');
  // Wood and stone while they are still built with.
  assert.deepEqual([e.cargoesFor(levelsAt(49), content).includes('timber'), e.cargoesFor(levelsAt(50), content).includes('timber')], [true, false]);
  assert.deepEqual(e.wagonBrings({ back: 'timber', hours: 2 }, whose(49, 0), content).map(({ key }) => key), ['wood', 'stone']);
  assert.deepEqual(e.wagonBrings({ back: 'timber', hours: 2 }, whose(50, 0), content), [{ kind: 'gold', key: 'gold', count: Math.round(2 * gold(50)) }]);
});

test('whatever is chosen, a load is worth on average the gold it could have been, and never brings anything divine', () => {
  const worth = (back, level, { kind, key, count }) => {
    if (kind === 'gold') return count / gold(level);
    if (kind === 'mineral') return cargo.gem.hours * count;
    const rarity = kind === 'part' ? content.partsById[key].rarity : key.replace('material:', '');
    assert.ok(ORDER.indexOf(rarity) < ORDER.indexOf('divine'), key);
    return count * (cargo[back].gold ? cargo[back].gold[rarity] / gold(level) : cargo[back].hours[rarity]);
  };
  for (const back of ['gold', 'part', 'material', 'gem', 'item']) {
    for (let level = 20; level <= 420; level += 7) {
      for (let standing = 0; standing <= 4; standing += 1) {
        for (const share of [0.05, 0.3, 0.62, 1]) {
          const hours = holds[standing] * share;
          const value = (lucky) => e.wagonBrings({ back, hours }, { ...whose(level, standing), lucky }, content).reduce((sum, good) => sum + worth(back, level, good), 0);
          const mean = (1 - luck) * value(false) + luck * value(true);
          assert.ok(Math.abs(mean - hours) < 0.02, `${back}, poziom ${level}, stopień ${standing}, ${hours} h: ${mean}`);
        }
      }
    }
  }
});

const START = Date.UTC(2027, 2, 3, 9);
const levels = levelsAt(120);
const begin = () => ({ ...e.startPlace({ now: START, day: '2027-03-03', levels, seed: 's' }, content), standings: everybody(4) });
const at = (place, now) => e.placeAt({ ...place, stores: { food: 60, tools: 40, medicine: 5 } }, { now, day: place.day.id, levels, seed: 's' }, content);
// The wagon loaded and gone on `monday`, back again and emptied.
function trip(place, monday, { load = 5, ...options } = {}) {
  const gone = at({ ...at(place, monday - HOUR), wagon: { ...at(place, monday - HOUR).wagon, load } }, monday);
  assert.ok(gone.wagon.until > monday, 'nie odjechał');
  const back = at(gone, gone.wagon.until);
  return { gone, back, ...e.wagonGathered(back, { levels, standings: back.standings, seed: '7', ...options }, content) };
}

test('an item comes every fourth Monday, and in between the wagon brings what it did before', () => {
  let place = begin();
  place = { ...place, wagon: { ...place.wagon, back: 'item', was: 'material' } };
  let monday = e.wagonLeaves(START, content);
  assert.equal(e.itemRests(place), 0);
  const brought = [];
  const rests = [];
  for (let week = 0; week < 5; week += 1) {
    // Chosen again as soon as it may be.
    if (e.itemRests(place) === 0) place = { ...place, wagon: { ...place.wagon, back: 'item', was: place.wagon.back === 'item' ? place.wagon.was : place.wagon.back } };
    const { gone, place: next, goods } = trip(place, monday);
    if (week === 0) assert.deepEqual([gone.wagon.back, gone.wagon.comes.back, e.itemRests(gone)], ['material', 'item', 3]);
    brought.push(goods[0].kind);
    rests.push(e.itemRests(next));
    place = next;
    monday += WEEK;
  }
  assert.deepEqual([brought, rests], [['item', 'material', 'material', 'material', 'item'], [3, 2, 1, 0, 3]]);
  // A load too small for one comes back as gold, and the next Monday will do.
  const small = trip({ ...begin(), wagon: { ...begin().wagon, back: 'item' } }, e.wagonLeaves(START, content), { load: 1 });
  assert.deepEqual([small.goods.map(({ kind }) => kind), e.itemRests(small.place)], [['gold'], 0]);
});

test('one trip in ten is lucky, the same however often it is looked at, and an item is mythic then', () => {
  const place = trip({ ...begin(), wagon: { ...begin().wagon, back: 'item' } }, e.wagonLeaves(START, content)).back;
  let lucky = 0;
  for (let nth = 1; nth <= 4000; nth += 1) {
    const one = { ...place, wagon: { ...place.wagon, comes: { ...place.wagon.comes, nth } } };
    const { goods, lucky: was } = e.wagonGathered(one, { levels, standings: one.standings, seed: '7' }, content);
    assert.equal(goods[0].key, was ? 'mythic' : 'legendary');
    if (was) lucky += 1;
  }
  assert.ok(Math.abs(lucky / 4000 - luck) < 0.015, String(lucky));
});

test('what comes to one character of an account a week: a gem, an item and anything legendary', () => {
  const once = (level, standing) => e.CARGOES.filter((back) => e.isOnceAWeek(back, whose(level, standing), content));
  assert.deepEqual([once(120, 0), once(120, 4), once(60, 4)], [['gem', 'item'], ['part', 'material', 'gem', 'item'], ['gem', 'item']]);
  const monday = e.wagonLeaves(START, content);
  const week = e.wagonWeek(monday, content);
  const told = (back, standing) => ({ ...begin(), standings: everybody(standing), wagon: { ...begin().wagon, back } });
  // Nobody else has had any: it comes, and the week is remembered.
  for (const back of ['gem', 'item', 'part', 'material']) {
    const first = trip(told(back, 4), monday);
    assert.equal(first.place.wagon.only, week, back);
    // Another character of the account has: gold instead, or the parts and materials a rarity lower.
    const { goods, place } = trip(told(back, 4), monday, { once: false, alone: false });
    assert.equal(place.wagon.only, undefined, back);
    assert.equal(goods[0].key, { gem: 'gold', item: 'gold', part: 'shards', material: 'material:epic' }[back]);
  }
  // Epic goods are lucky only while nobody of the account waits for something of once a week.
  const { back } = trip(told('part', 0), monday, { load: 4 });
  const nth = Array.from({ length: 200 }, (_, one) => one).find((one) => e.wagonGathered({ ...back, wagon: { ...back.wagon, comes: { ...back.wagon.comes, nth: one } } }, { levels, standings: back.standings, seed: '7' }, content).lucky);
  const lucky = { ...back, wagon: { ...back.wagon, comes: { ...back.wagon.comes, nth } } };
  const gathered = (options) => e.wagonGathered(lucky, { levels, standings: back.standings, seed: '7', ...options }, content);
  assert.deepEqual([gathered().goods[0].key, gathered().place.wagon.only], ['amber', week]);
  assert.deepEqual([gathered({ alone: false }).goods[0].key, gathered({ alone: false }).place.wagon.only, gathered({ alone: false }).lucky], ['shards', undefined, false]);
  // Rare ones are not such a thing, so their luck asks nobody.
  const low = e.wagonGathered({ ...lucky }, { levels: levelsAt(25), standings: everybody(0), seed: '7', alone: false }, content);
  assert.deepEqual([low.goods[0].key, low.place.wagon.only, low.lucky], ['fittings', undefined, true]);
});

test('the wagon holds more with every standing with the Kupcy', () => {
  const place = begin();
  assert.deepEqual([0, 1, 2, 3, 4].map((merchants) => e.wagonHolds({ ...place, standings: { merchants } }, content)), [4, 4.5, 5, 5.5, 6]);
  assert.equal(e.wagonHolds({ ...place, standings: undefined }, content), 4);
});

test('the item is of the class’s own gear, for its level, bound to the account and the same however often it is made', () => {
  for (const key of ['warrior', 'mage', 'rogue']) {
    if (!content.classes.some(({ id }) => id === key)) continue;
    const seen = new Set();
    for (let seed = 0; seed < 40; seed += 1) {
      const wish = { level: 87, key, classLevel: 60, wornSlots: ['weapon', 'armor'], rarity: 'legendary', seed: `7:${seed}` };
      const item = e.wagonItem(wish, content);
      assert.deepEqual(e.wagonItem(wish, content), item);
      assert.deepEqual([item.level, item.rarity, item.bound, e.canUse(item.base, key, content, 60)], [87, 'legendary', true, true]);
      seen.add(content.basesById[item.base].slot);
    }
    assert.ok(seen.size > 3, `${key}: ${[...seen]}`);
  }
});
