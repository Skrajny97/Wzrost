// The growth of the Opiekun Grodu (src/engine/keeper.js, `skills` and `gear` of
// data/keeper.json; the author, 31.12.2026: „Trzeba też mieć możliwość rozwijania
// umiejętności i ulepszania tych stworów”, and „nie powinno być zadnych darmowych pomocy ani
// nic takiego, każda inwestycja powinna cos zabierac czlonkom na rzecz pozniejszych stalych
// bonusow”): what a help and a training take, what the levels and the ranks give, and that no
// kind outgrows the others by it.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

import { careWorth, gearCost, keeperBeast, keeperFight, keeperForce, keeperPieces, keeperSkill, keeperStrength, piecesInTurn, skillsPassed, trainKeeper } from '../src/engine/keeper.js';
import { keeperNight, nightBeast, nightLoot } from '../src/engine/keeper-night.js';
import { content } from './helpers/content.js';

const { skills, gear, needs, kinds, night } = content.keeper;
const pointsTo = (level) => Array.from({ length: level }, (_, index) => skills.cost.base + index * skills.cost.step).reduce((sum, one) => sum + one, 0);
const trained = (level) => Object.fromEntries(skills.list.map(({ id }) => [id, pointsTo(level)]));
const wearing = (rank) => Object.fromEntries(gear.list.map(({ id }) => [id, rank]));
const path = { strength: 1, stamina: 1, wisdom: 1 };

test('no help and no training is for free', () => {
  const kindsOfGoods = ['resource', 'material', 'herb', 'mineral', 'fish'];
  // Its food is what the member picks out of the Spiżarnia.
  for (const need of [...needs.egg, ...needs.beast].filter((one) => one.id !== 'food')) {
    assert.ok(kindsOfGoods.includes(need.takes?.kind), need.id);
    for (const level of [15, 60, 160, 300]) assert.ok(keeperPieces(need.takes, level) > 0, `${need.id} ${level}`);
    assert.ok(keeperPieces(need.takes, 300) > keeperPieces(need.takes, 15), `${need.id}: more with the level`);
  }
  assert.ok(skills.goldPerLevel > 0);
  for (const skill of skills.list) assert.ok(kindsOfGoods.includes(skill.takes?.kind), skill.id);
  // Each skill of something else, so that every craft has its own.
  assert.equal(new Set(skills.list.map(({ takes }) => `${takes.kind} ${takes.id ?? ''}`)).size, skills.list.length);
  for (const { takes } of [...needs.egg, ...needs.beast, ...skills.list]) {
    if (takes?.kind === 'resource') assert.ok(content.resourcesById[takes.id], takes.id);
    if (takes?.kind === 'material') assert.ok(content.rarities.some((rarity) => rarity.id === takes.rarity), takes.rarity);
  }
});

test('a price takes the simplest goods first, from more than one stack, and nothing while there are too few', () => {
  assert.deepEqual(piecesInTurn({ b: 5, a: 3 }, ['a', 'b'], 6), { a: 3, b: 3 });
  assert.deepEqual(piecesInTurn({ b: 5, a: 9 }, ['a', 'b'], 6), { a: 6 });
  assert.equal(piecesInTurn({ b: 5, a: 0 }, ['a', 'b'], 6), null);
});

test('a skill rises with its points, each level dearer, up to the last', () => {
  assert.deepEqual(keeperSkill(0, content), { level: 0, part: 0, left: skills.cost.base });
  assert.equal(keeperSkill(pointsTo(7), content).level, 7);
  assert.equal(keeperSkill(pointsTo(7) - 1, content).level, 6);
  assert.deepEqual(keeperSkill(pointsTo(skills.levels) + 999, content), { level: skills.levels, part: 1, left: 0 });
  const keeper = { skills: { claws: pointsTo(skills.levels) - 3 } };
  const done = trainKeeper(keeper, 'claws', 40, content);
  assert.equal(keeperSkill(done.skills.claws, content).level, skills.levels);
  assert.equal(trainKeeper(done, 'claws', 40, content), null, 'nothing more to learn');
  assert.deepEqual(trainKeeper({}, 'hide', 40, content).skills, { hide: 40 });
});

test('half of the levels pass on to the next Opiekun, an odd one as the half of a level (3993-A)', () => {
  const passed = (points) => keeperSkill(skillsPassed({ claws: points }, content).claws, content);
  assert.deepEqual([passed(pointsTo(8)).level, passed(pointsTo(8)).part], [4, 0]);
  assert.deepEqual([passed(pointsTo(7)).level, passed(pointsTo(7)).part], [3, 0.5]);
  // One level is not lost, nor is a part of one.
  assert.equal(passed(pointsTo(1)).level, 0);
  assert.equal(passed(pointsTo(1)).part, 0.5);
  assert.ok(passed(skills.cost.base / 2).part > 0.2);
  // Everything learnt leaves half of it; a skill nobody has trained stays untrained.
  assert.equal(passed(pointsTo(skills.levels)).level, Math.floor(skills.levels / 2));
  assert.deepEqual(skillsPassed({ hide: 0 }, content), { hide: 0 });
  assert.deepEqual(skillsPassed(undefined, content), {});
});

test('a guild learns it all in about half a year, large or small, when half of its active members train', () => {
  const all = skills.list.length * pointsTo(skills.levels);
  for (const active of [5, 12, 20, 40]) {
    const days = all / (active * 0.5 * skills.perDay * careWorth(active, content));
    assert.ok(days > 140 && days < 200, `${active}: ${days}`);
  }
});

test('the gear: every rank dearer than the one before, and none after the last', () => {
  let before = { gold: 0, resource: 0 };
  for (let rank = 0; rank < gear.ranks; rank += 1) {
    const cost = gearCost(rank, content);
    assert.ok(cost.gold > before.gold && cost.resource > before.resource, String(rank));
    before = cost;
  }
  assert.equal(gearCost(gear.ranks, content), null);
});

test('every level and every rank makes it stronger, and the page says by how much', () => {
  const plain = keeperForce({}, content);
  assert.deepEqual(plain, { blow: 1, move: 1, hp: 1, chance: 0 });
  assert.equal(keeperStrength(plain), 0);
  let before = 0;
  for (let step = 1; step <= 5; step += 1) {
    const now = keeperStrength(keeperForce({ skills: trained(step * 5), gear: wearing(step * 2) }, content));
    assert.ok(now > before + 0.05, `${step}: ${now}`);
    before = now;
  }
  const [weak, strong] = [{}, { skills: trained(10), gear: wearing(4) }].map((own) => keeperBeast({ kind: 'olm', name: 'Olm', stage: 'adult', path, ...own }, 0, content));
  assert.ok(strong.hp > weak.hp && strong.blow > weak.blow && strong.might > weak.might && strong.chance > weak.chance);
  const wins = Array.from({ length: 300 }, (_, index) => keeperFight([strong, weak], `s${index}`, content).winner === 0).filter(Boolean).length / 300;
  assert.ok(wins > 0.75, String(wins));
});

test('of the same growth no kind is much better than another', () => {
  const ready = (kind) => keeperBeast({ kind, name: kind, stage: 'elder', path, skills: trained(skills.levels), gear: wearing(gear.ranks) }, 0, content);
  for (const { id } of kinds) {
    const rate = Array.from({ length: 400 }, (_, index) => keeperFight([ready(id), ready('gwiazdozwierz')], `s${index}`, content).winner === 0).filter(Boolean).length / 400;
    assert.ok(rate > 0.33 && rate < 0.67, `${id} ${rate}`);
  }
});

test('a grown Opiekun drives back far more waves of the night, and each ten of them brings more', () => {
  const waves = (own) => Array.from({ length: 80 }, (_, index) => keeperNight(nightBeast({ kind: 'jantar', name: 'Jantar', stage: 'elder', growth: 0, path, needs: { food: 100, play: 100, clean: 100, health: 100 }, ...own }, content), `n${index}`, content).waves).reduce((sum, one) => sum + one, 0) / 80;
  const [plain, half, whole] = [[0, 0], [12, 5], [25, 10]].map(([level, rank]) => waves({ skills: trained(level), gear: wearing(rank) }));
  assert.ok(half > plain * 1.4 && whole > half * 1.25, `${plain}, ${half}, ${whole}`);
  assert.ok(whole < night.waves.most, 'never all the night has');
  const loot = (count) => nightLoot({ level: 100, waves: count, seed: 'x' }, content);
  const each = night.loot.goldPerLevel * 100;
  assert.deepEqual([10, 20, 30].map((count) => loot(count).gold), [10 * each, 10 * each * (1 + night.loot.tens[1]), 10 * each * (1 + night.loot.tens[1] + night.loot.tens[2])]);
  assert.ok(night.loot.tens.every((times, index) => index === 0 || times > night.loot.tens[index - 1]));
});

test('every skill and piece of gear has its picture', () => {
  for (const { id } of [...skills.list, ...gear.list]) assert.ok(existsSync(new URL(`../src/client/art/keeper/grow-${id}.png`, import.meta.url)), id);
});
