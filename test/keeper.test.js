import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { KEEPER_MOVES } from '../src/client/keeper-moves.js';
import { keeperPowers, POWER_DRAWINGS } from '../src/client/keeper-powers.js';
import {
  careLeft,
  careWorth,
  duelsPower,
  feedKeeper,
  keeperAt,
  keeperBeast,
  keeperBonus,
  keeperDueAt,
  keeperEvent,
  keeperFight,
  keeperGifts,
  keeperNeeds,
  keeperPairs,
  keeperPlay,
  keeperRelieved,
  keeperTaste,
  newKeeper,
  tendKeeper,
} from '../src/engine/keeper.js';

const keeper = JSON.parse(readFileSync(new URL('../data/keeper.json', import.meta.url), 'utf8'));
const content = { keeper };
const HOUR = 3600000;
const T0 = Date.UTC(2027, 0, 11, 9);
const stage = (id) => keeper.stages.find((one) => one.id === id);
// A beast of a stage, all its needs full at T0.
const beast = (id, over = {}) => ({ ...newKeeper('g1', T0, content), stage: id, needs: Object.fromEntries(keeperNeeds(id, content).map((need) => [need.id, 100])), ...over });
// Tended to the full every `every` hours for `hours` hours.
function kept(start, hours, every) {
  let now = start.at;
  let one = start;
  for (let passed = every; passed <= hours; passed += every) {
    now = start.at + passed * HOUR;
    one = keeperAt(one, now, content);
    for (const need of keeperNeeds(one.stage, content)) one = tendKeeper(one, need.id, 100, content);
  }
  return one;
}

test('every guild draws an egg of a kind other guilds do not have while any is left', () => {
  const taken = [];
  for (let guild = 0; guild < keeper.kinds.length; guild++) taken.push(newKeeper(`guild${guild}`, T0, content, taken).kind);
  assert.equal(new Set(taken).size, keeper.kinds.length);
  const again = newKeeper('one more', T0, content, taken);
  assert.ok(taken.includes(again.kind), 'with none left, one of all');
  assert.deepEqual([again.stage, again.needs, again.growth], ['egg', { warm: 100, company: 100 }, 0]);
  assert.deepEqual(newKeeper('one more', T0, content, taken), again, 'the same seed, the same egg');
});

test('the needs fall hour by hour, however often they are looked at', () => {
  const start = beast('adult');
  const at = (hours) => keeperAt(start, T0 + hours * HOUR, content);
  assert.equal(at(12).needs.food, 50);
  assert.equal(at(12).needs.health, 100, 'health holds while nothing else is out');
  assert.equal(at(30).needs.food, 0);
  assert.equal(at(30).needs.health, 87.5, 'six hours after the first need ran out');
  let steps = start;
  for (let hour = 1; hour <= 30; hour++) steps = keeperAt(steps, T0 + hour * HOUR, content);
  for (const [need, value] of Object.entries(at(30).needs)) assert.ok(Math.abs(steps.needs[need] - value) < 1e-9, need);
  assert.ok(Math.abs(steps.growth - at(30).growth) < 1e-3);
  assert.deepEqual([steps.hungryAt, steps.rageAt], [at(30).hungryAt, at(30).rageAt]);
});

test('it grows only through the time all its needs stand well', () => {
  const start = beast('adult');
  // From full to `good` food lasts 0.7 of a day.
  const good = 24 * (1 - keeper.good / 100);
  assert.equal(Math.round(keeperAt(start, T0 + 40 * HOUR, content).growth / HOUR), Math.round(good));
  assert.equal(keeperAt(beast('adult', { needs: { food: 100, play: 100, clean: keeper.good - 1, health: 100 } }), T0 + 10 * HOUR, content).growth, 0);
});

test('an egg well kept hatches after its hours, a cold one a week after it was laid at the latest', () => {
  const egg = newKeeper('g1', T0, content);
  const hatched = kept(egg, stage('egg').hours + 4, 4);
  assert.equal(hatched.stage, 'baby');
  assert.deepEqual(Object.keys(hatched.needs), ['food', 'play', 'clean', 'health']);
  const cold = (hours) => keeperAt(egg, T0 + hours * HOUR, content);
  assert.equal(cold(stage('egg').latest - 1).stage, 'egg');
  const late = cold(stage('egg').latest);
  assert.deepEqual([late.stage, late.needs.food, late.hungryAt], ['baby', 100, null], 'with all its needs full');
  // Nobody comes for it either: hungry and in a rage, without a look in between.
  const alone = cold(stage('egg').latest + 60);
  assert.equal(alone.stage, 'baby');
  assert.ok(alone.rageAt > alone.hungryAt);
});

test('well kept it reaches its last form in the sum of its stages, and no further', () => {
  const hours = keeper.stages.reduce((sum, one) => sum + (one.hours ?? 0), 0);
  let one = kept(newKeeper('g1', T0, content), hours - 8, 4);
  assert.equal(one.stage, 'adult');
  one = kept(one, 24, 4);
  assert.equal(one.stage, 'elder');
  assert.equal(kept(one, 24 * 60, 4).stage, 'elder');
});

test('hungry for a day it falls into a rage, which only a full meal ends, and after a week it leaves', () => {
  const start = beast('adult');
  const hungry = T0 + 24 * (1 - keeper.good / 100) * HOUR;
  assert.equal(keeperDueAt(start, content), hungry, 'its members hear of its hunger first');
  const lately = keeperAt(start, hungry, content);
  assert.equal(lately.hungryAt, hungry);
  assert.equal(keeperDueAt(lately, content), hungry + keeper.rage.hours * HOUR);
  const low = keeperAt({ ...start, needs: { ...start.needs, food: 5 } }, T0, content);
  assert.deepEqual([low.hungryAt, keeperDueAt(low, content)], [T0, T0 + keeper.rage.hours * HOUR], 'one written down hungry is hungry from then');
  const before = keeperAt(start, hungry + (keeper.rage.hours - 1) * HOUR, content);
  assert.equal(before.rageAt, null);
  let raging = keeperAt(start, hungry + keeper.rage.hours * HOUR, content);
  assert.equal(raging.rageAt, hungry + keeper.rage.hours * HOUR);
  assert.equal(keeperDueAt(raging, content), hungry + keeper.leaves.hours * HOUR);
  assert.deepEqual(keeperBonus(raging, content), { gold: 0, xp: 0, work: 0 });
  raging = tendKeeper(raging, 'food', keeper.good + 1, content);
  assert.deepEqual([raging.hungryAt, raging.rageAt === null], [null, false], 'no longer hungry, still angry');
  const calm = tendKeeper(raging, 'food', keeper.rage.calm - keeper.good, content);
  assert.equal(calm.rageAt, null);
  const week = hungry + keeper.leaves.hours * HOUR;
  assert.equal(keeperAt(start, week - HOUR, content).gone, undefined);
  assert.equal(keeperAt(start, week + 5 * HOUR, content).gone, week);
});

test('the server hears of its next form too, when its needs hold till then', () => {
  const egg = newKeeper('g1', T0, content);
  assert.equal(keeperDueAt(egg, content), T0 + stage('egg').latest * HOUR, 'an egg not tended yet');
  const near = { ...beast('baby'), growth: (stage('baby').hours - 5) * HOUR };
  assert.equal(keeperDueAt(near, content), T0 + 5 * HOUR);
  assert.equal(keeperAt(near, T0 + 5 * HOUR, content).stage, 'young');
  const far = { ...near, needs: { ...near.needs, play: keeper.good + 1 } };
  assert.ok(keeperDueAt(far, content) > T0 + 5 * HOUR, 'not before it is tended');
});

test('the bonus grows with it, is halved while a need runs low', () => {
  const bonuses = keeper.stages.map((one) => keeperBonus(beast(one.id), content).gold);
  for (let index = 1; index < bonuses.length; index++) assert.ok(bonuses[index] > bonuses[index - 1]);
  const low = keeperBonus(beast('elder', { needs: { food: 100, play: 100, clean: keeper.good - 1, health: 100 } }), content);
  assert.equal(low.gold, stage('elder').bonus.gold * keeper.neglected);
});

test('a help is worth the same part of the work in a guild of any size', () => {
  for (const active of [4, 10, 20, 40]) assert.ok(Math.abs(careWorth(active, content) * active - keeper.care.total) <= active / 2, String(active));
  assert.equal(careWorth(1, content), keeper.care.most);
  assert.equal(careWorth(0, content), keeper.care.most);
});

test('a member keeps five helps, a new one every four hours', () => {
  const { kept: most, hours } = keeper.care;
  assert.deepEqual(careLeft(null, T0, content), { left: most, at: T0, next: null });
  const spent = { left: 0, at: T0 };
  assert.deepEqual(careLeft(spent, T0 + hours * HOUR - 1, content), { left: 0, at: T0, next: T0 + hours * HOUR });
  assert.deepEqual(careLeft(spent, T0 + 2.5 * hours * HOUR, content), { left: 2, at: T0 + 2 * hours * HOUR, next: T0 + 3 * hours * HOUR });
  assert.equal(careLeft(spent, T0 + 100 * hours * HOUR, content).left, most);
});

test('what it eats decides how it grows, and each has its own taste', () => {
  const start = beast('young', { needs: { food: 10, play: 100, clean: 100, health: 100 } });
  const foods = Array.from({ length: 400 }, (_, index) => `food${index}`);
  const tastes = foods.map((food) => keeperTaste(start, food, content));
  const part = (taste) => tastes.filter((one) => one === taste).length / tastes.length;
  assert.ok(Math.abs(part('loves') - keeper.tastes.loves.share) < 0.04, String(part('loves')));
  assert.ok(Math.abs(part('hates') - keeper.tastes.hates.share) < 0.07, String(part('hates')));
  const fed = (taste) => feedKeeper(start, { id: foods[tastes.indexOf(taste)], path: 'wisdom' }, 20, content);
  assert.deepEqual(['loves', 'likes', 'hates'].map((taste) => [fed(taste).taste, fed(taste).needs.food, fed(taste).path.wisdom]), [
    ['loves', 50, 40],
    ['likes', 30, 20],
    ['hates', 20, 10],
  ]);
  assert.notDeepEqual(foods.map((food) => keeperTaste({ ...start, seed: 'g2' }, food, content)), tastes);
});

test('its adventures fit its form, come once a window and not in all of them', () => {
  const midnight = Date.UTC(2027, 0, 10, 23);
  const windows = Array.from({ length: 300 }, (_, index) => midnight + (index + 1) * keeper.events.slotHours * HOUR - 1);
  const events = windows.map((now) => keeperEvent(beast('baby'), now, midnight, content));
  const share = events.filter(Boolean).length / events.length;
  assert.ok(Math.abs(share - keeper.events.chance) < 0.09, String(share));
  for (const event of events.filter(Boolean)) assert.ok(keeper.events.list.find((one) => one.id === event.id).at.includes('baby'), event.id);
  const [first] = events.filter(Boolean);
  assert.equal(keeperEvent(beast('baby'), first.startsAt - 1, midnight, content), null, 'not before its hour');
  assert.deepEqual(keeperEvent(beast('baby'), first.startsAt, midnight, content), first);
  for (const state of [{ hungryAt: T0 }, { rageAt: T0 }]) assert.equal(keeperEvent({ ...beast('baby'), ...state }, first.startsAt, midnight, content), null, 'none while it is hungry or rages');
});

test("the Sunday's fight: equal kinds are equal, and the guild that fights more wins", () => {
  const ready = (kind, id, power, path = { strength: 1, stamina: 1, wisdom: 1 }) => keeperBeast({ kind, name: kind, stage: id, path }, power, content);
  const wins = (one, other, count = 400) => Array.from({ length: count }, (_, index) => keeperFight([one, other], `s${index}`, content).winner === 0).filter(Boolean).length / count;
  for (const kind of keeper.kinds) {
    const rate = wins(ready(kind.id, 'adult', 0), ready('gwiazdozwierz', 'adult', 0));
    assert.ok(rate > 0.35 && rate < 0.65, `${kind.id} ${rate}`);
  }
  const most = keeper.week.duels.most;
  assert.ok(wins(ready('olm', 'adult', most), ready('olm', 'adult', most / 2)) > 0.7);
  assert.ok(wins(ready('olm', 'young', most), ready('olm', 'adult', 0)) > 0.45, 'the duels make up for a form');
  const fight = keeperFight([ready('jantar', 'elder', 0), ready('olm', 'baby', 0)], 'x', content);
  assert.equal(fight.winner, 0);
  assert.deepEqual(fight, keeperFight([ready('jantar', 'elder', 0), ready('olm', 'baby', 0)], 'x', content));
  assert.ok(fight.turns.length > 0 && fight.turns.length <= keeper.week.turns);
  assert.ok(fight.turns.every((turn) => turn.left.every((hp) => hp >= 0)));
});

test('the pairs of a week: the nearest in strength, not the same as the week before, and a wild one in turn', () => {
  const guilds = Array.from({ length: 7 }, (_, index) => ({ id: index + 1, power: 1000 - index * 100 }));
  const first = keeperPairs(guilds, [], 'a');
  const plain = (pairs) => pairs.map((pair) => [...pair].sort((one, other) => (one ?? 99) - (other ?? 99))).sort((one, other) => one[0] - other[0]);
  assert.deepEqual(plain(first), [[1, 2], [3, 4], [5, 6], [7, null]]);
  const second = keeperPairs(guilds, first, 'b');
  assert.deepEqual(plain(second), [[1, 3], [2, 4], [5, 7], [6, null]]);
  assert.deepEqual(keeperPairs([], first, 'b'), []);
  assert.deepEqual(keeperPairs([guilds[0]], [[1, null]], 'b'), [[1, null]], 'alone, a wild one again');
  assert.deepEqual(plain(keeperPairs(guilds.slice(0, 2), first, 'c')), [[1, 2]], 'only two guilds meet every week');
});

// The width and the height of one of the drawings.
const drawn = (name) => {
  const png = readFileSync(new URL(`../src/client/art/keeper/${name}.png`, import.meta.url));
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

test('every drawing of an Opiekun is a strip of nine frames, or a loop of 24 in rows of eight, each frame as large as the data says', () => {
  for (const kind of keeper.kinds) {
    const { id, egg, sizes, round, loop } = kind;
    for (const [stage, [width, height]] of Object.entries(sizes)) {
      const [columns, rows] = keeperPlay(kind, stage) === 'loop' ? [8, 3] : [9, 1];
      assert.deepEqual(drawn(stage === 'egg' ? egg : `${id}-${stage}`), [width * columns, height * rows], `${id}: ${stage}`);
    }
    assert.deepEqual([...round, ...loop].filter((stage) => !sizes[stage]), [], id);
    assert.deepEqual(round.filter((stage) => loop.includes(stage)), [], id);
  }
  // The campfire by the nest (src/client/guild-keeper.js, FIRE).
  for (const fire of ['high', 'low', 'embers']) assert.deepEqual(drawn(`fire-${fire}`), [50 * 9, 66], fire);
  // The Sunday's fight (src/client/keeper-stage.js): its board and the moves of each form.
  assert.deepEqual(drawn('ring'), [688, 384]);
  const forms = keeper.kinds.flatMap(({ id, sizes }) => Object.keys(sizes).filter((stage) => stage !== 'egg').map((stage) => `${id}-${stage}`));
  assert.deepEqual(forms.filter((form) => !['attack', 'special', 'hurt', 'fall'].every((move) => KEEPER_MOVES[form]?.[move])), [], 'every form strikes, has its own move, flinches and falls');
  for (const [form, places] of Object.entries(KEEPER_MOVES)) {
    for (const [move, [width, height, across, foot, frames = 9, lands = 4]] of Object.entries(places)) {
      if (move === 'idle' || move === 'mouth') continue;
      assert.deepEqual(drawn(`${form}-${move}`), [width * frames, height], `${form}: ${move}`);
      assert.ok(lands > 0 && lands < frames, `${form}: ${move}`);
      assert.ok(across > 0 && across < width && foot > 0 && foot <= height, `${form}: ${move}`);
    }
  }
});

// The recordings are the Opiekunowie's own (the author, 31.12.2026: „nie pasują te
// dźwięki kompletnie, trzeba chyba dedykowane wygenerować”).
test('every kind has its own cry, blow, move, landing, pain and fall, and nobody else’s', () => {
  const { voices } = JSON.parse(readFileSync(new URL('../data/sounds.json', import.meta.url), 'utf8'));
  const files = keeper.kinds.flatMap(({ id }) => {
    const voice = voices[`keeper-${id}`];
    assert.deepEqual(Object.keys(voice).sort(), ['blow', 'cry', 'death', 'hurt', 'land', 'move'], id);
    return Object.values(voice).flatMap((sound) => sound.files);
  });
  assert.equal(new Set(files).size, keeper.kinds.length * 6);
  const others = Object.entries(voices).filter(([id]) => !id.startsWith('keeper-')).flatMap(([, voice]) => Object.values(voice).flatMap((sound) => sound.files));
  assert.deepEqual(files.filter((file) => others.includes(file)), []);
  for (const file of files) assert.ok(statSync(new URL(`../src/client/${file}`, import.meta.url)).size < 24000, file);
});

test("each kind's own move has its effect, and the effect its drawings", () => {
  const powers = keeperPowers({});
  const used = new Set(keeper.kinds.map(({ move }) => move.fx));
  for (const fx of used) assert.equal(typeof powers[fx], 'function', fx);
  assert.deepEqual(Object.keys(powers).filter((fx) => !used.has(fx)), []);
  assert.deepEqual(Object.keys(POWER_DRAWINGS).filter((fx) => fx !== 'blow' && !used.has(fx)), []);
  for (const [name, frames] of Object.values(POWER_DRAWINGS).flatMap(Object.entries)) {
    const [width, height] = drawn(`fx-${name}`);
    assert.ok(width % frames === 0 && height > 0, name);
  }
});

test('an Opiekun lacking something or in a rage fights weaker', () => {
  const whole = { kind: 'olm', name: 'Olm', stage: 'adult', path: { strength: 1 }, needs: { food: 90, play: 90 }, rageAt: null };
  const power = (over) => {
    const { hp, blow } = keeperBeast({ ...whole, ...over }, 0, content);
    return hp * blow;
  };
  const part = (over) => Math.round((power(over) / power({})) * 100) / 100;
  assert.equal(part({ needs: { food: 90, play: keeper.good - 1 } }), keeper.week.fit.low);
  assert.equal(part({ needs: { food: 0, play: 90 }, rageAt: 1 }), keeper.week.fit.rage);
});

test('a guild of any size fills the duels with the same part of its members', () => {
  const { full, most, perDay } = keeper.week.duels;
  for (const active of [2, 10, 40]) assert.equal(duelsPower(Math.ceil(active * 4 * perDay * full), active, 4, content), most);
  assert.equal(duelsPower(0, 10, 4, content), 0);
  assert.ok(duelsPower(4, 10, 4, content) < duelsPower(8, 10, 4, content));
});

test('each kind leaves a small gift of its own, and all fourteen together touch every bonus a guild can have', () => {
  const { kinds, generations, texts } = keeper;
  assert.deepEqual(keeperGifts([], content), {});
  assert.deepEqual(keeperGifts(['jantar'], content), { gold: generations.gift });
  const all = keeperGifts(kinds.map((kind) => kind.id), content);
  assert.deepEqual(Object.keys(all).sort(), Object.keys(texts.gifts).sort());
  assert.ok(Object.values(all).every((value) => value >= generations.gift && value <= 0.05), JSON.stringify(all));
  assert.equal(new Set(kinds.map((kind) => kind.gift.name)).size, kinds.length);
});

test('the old one goes once the young one is grown, and its bonus goes by the care for the young one', () => {
  assert.deepEqual(['egg', 'baby', 'young', 'adult', 'elder'].map((id) => keeperRelieved(id, content)), [false, false, false, true, true]);
  const egg = beast('egg');
  const last = stage('elder').bonus;
  assert.deepEqual(keeperBonus(egg, content, 'elder'), last);
  assert.equal(keeperBonus({ ...egg, needs: { warm: 0, company: 100 } }, content, 'elder').gold, last.gold * keeper.neglected);
});
