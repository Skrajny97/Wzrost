// The day's inflow of materials, parts, items and gems by rarity
// (tools/loot-flow.mjs; DECISIONS.md, "Wersja 0.5.89: mniej legendarnych,
// mitycznych i boskich łupów"; the author, 1.12.2026: „Za dużo też zewsząd
// leci mitycznych, boskich a nawet legendarnych materiałów i przedmiotów”
// and „problem jest raczej z roznymi zrodlami tych legendarnych, mitycznych
// i boskich przedmiotow oraz materiałów na nizszych (do 150 poziomu)
// lvlach”): the shape of the pyramid at the four levels it was measured
// at, and the engine's draws the calculation counts with.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  beastChest,
  createRng,
  guildBeast,
  landMaterialOdds,
  parseStack,
  placeMaterial,
  placeMaterialWeights,
  portalById,
  portalLoot,
  portalPieceOdds,
  questLevel,
  questPart,
  questPartOdds,
  rarityWeights,
  rollRarity,
  trialChest,
} from '../src/engine/index.js';
import { LEVELS, lootFlow } from '../tools/loot-flow.mjs';
import { content } from './helpers/content.js';

const RARITIES = content.rarities.map((rarity) => rarity.id);
const flows = Object.fromEntries(LEVELS.map((level) => [level, lootFlow(level, content)]));
const sum = (counts, ids = RARITIES) => ids.reduce((total, id) => total + (counts[id] ?? 0), 0);
// How many times rarer each rarity is than the one below it, from `from` up.
const steps = (counts, from = 'common') => RARITIES.slice(RARITIES.indexOf(from) + 1).map((id, index) => (counts[RARITIES[RARITIES.indexOf(from) + index]] ?? 0) / (counts[id] ?? 0));

describe('the day\'s inflow by rarity (tools/loot-flow.mjs)', () => {
  test('items and parts: every rarity fewer than the one below it, the legendary and rarer ones at least 3 times fewer a step, at levels 60, 150, 250 and 400', () => {
    for (const level of LEVELS) {
      for (const kind of ['items', 'parts']) {
        const ratios = steps(flows[level].total[kind]);
        assert.ok(ratios.every((ratio) => ratio >= 1), `${level} ${kind}: ${ratios.map((ratio) => ratio.toFixed(2))}`);
        assert.ok(ratios.slice(3).every((ratio) => ratio >= 3), `${level} ${kind}: ${ratios.map((ratio) => ratio.toFixed(2))}`);
      }
    }
  });

  test('materials: from epic up each rarity clearly rarer than the one below it, and the four lower ones nearly all of them', () => {
    for (const level of LEVELS) {
      const total = flows[level].total.materials;
      const [legendary, mythic, divine] = steps(total, 'epic');
      assert.ok(legendary >= 3, `${level}: epic / legendary ${legendary}`);
      assert.ok(mythic >= 2, `${level}: legendary / mythic ${mythic}`);
      assert.ok(divine >= 1.25, `${level}: mythic / divine ${divine}`);
      // Below epic each place has a creature of each rarity, and each grows
      // a grade by the author's chances (29.10.2026), so these come about
      // alike; together they are nearly all of the day's materials.
      assert.ok(sum(total, RARITIES.slice(0, 4)) >= 0.9 * sum(total), `${level}: ${JSON.stringify(total)}`);
    }
  });

  test('up to level 150 the legendary, mythic and divine materials and items are scarce (the author: „One raczej nie są aż tak wcześnie potrzebne”)', () => {
    const top = RARITIES.slice(4);
    const bounds = {
      60: { materials: 3, share: 0.04, mythic: 0.5, items: 0.15, mythicItems: 0.015 },
      150: { materials: 4.5, share: 0.05, mythic: 2, items: 0.3, mythicItems: 0.06 },
    };
    for (const [level, bound] of Object.entries(bounds)) {
      const { materials, items } = flows[level].total;
      assert.ok(sum(materials, top) <= bound.materials, `${level}: ${sum(materials, top)} legendary or rarer materials a day`);
      assert.ok(sum(materials, top) <= bound.share * sum(materials), `${level}: ${sum(materials, top)} of ${sum(materials)}`);
      assert.ok(sum(materials, top.slice(1)) <= bound.mythic, `${level}: ${sum(materials, top.slice(1))} mythic or divine materials a day`);
      assert.ok(sum(items, top) <= bound.items, `${level}: ${sum(items, top)} legendary or rarer items a day`);
      assert.ok(sum(items, top.slice(1)) <= bound.mythicItems, `${level}: ${sum(items, top.slice(1))} mythic or divine items a day`);
    }
    // Below rewards.trophiesFrom (150) neither the guild's chests nor the
    // World Boss's hold an elite's or a champion's trophy, so their
    // materials are mostly the lower ones.
    for (const id of ['guild-beast', 'guild-expedition', 'world-boss']) {
      const materials = flows[60].sources[id].materials;
      assert.ok(sum(materials, top.slice(1)) < 0.02 * sum(materials), `${id}: ${JSON.stringify(materials)}`);
    }
  });

  test('the Wieże, the guild and the World Boss no longer pour out the rarest: at 400 each gives fewer mythic and divine materials than epic and legendary, and mostly epic or lower items', () => {
    for (const id of ['towers', 'guild-beast', 'guild-expedition', 'world-boss']) {
      const { materials } = flows[400].sources[id];
      assert.ok((materials.legendary ?? 0) + (materials.epic ?? 0) > (materials.mythic ?? 0) + (materials.divine ?? 0), `${id}: ${JSON.stringify(materials)}`);
    }
    // Their items mostly epic or below.
    for (const id of ['towers', 'guild-beast', 'guild-expedition', 'world-boss', 'guild-stall']) {
      const { items } = flows[400].sources[id];
      assert.ok(sum(items, RARITIES.slice(0, 4)) > sum(items, RARITIES.slice(4)), `${id}: ${JSON.stringify(items)}`);
    }
  });
});

describe('the draws the calculation counts with', () => {
  test('rarityWeights are the weights rollRarity draws by', () => {
    for (const [bonus, unique, points] of [[1, 1, 0], [3, 1.1, 0], [1.2, 1, 0.05]]) {
      const weights = rarityWeights(content, bonus, unique, points);
      const one = createRng(`waga${bonus}`);
      const two = createRng(`waga${bonus}`);
      for (let n = 0; n < 500; n++) assert.equal(rollRarity(one, content, bonus, unique, points), two.weighted(content.rarities, (rarity) => weights[rarity.id]).id);
    }
  });

  test('a place\'s pieces come as its fights leave them: a common creature\'s material oftener than a rarer one\'s', () => {
    const area = content.areasById['heather-dunes'];
    const weights = placeMaterialWeights(area, area.maxLevel, content);
    const byMaterial = Object.fromEntries(weights.map(({ monsterId, weight }) => [content.materialsByMonster[monsterId].id, weight]));
    const total = Object.values(byMaterial).reduce((all, weight) => all + weight, 0);
    const rng = createRng('bobry');
    const counts = {};
    const draws = 4000;
    for (let n = 0; n < draws; n++) {
      const { materialId } = parseStack(/** @type {string} */ (placeMaterial(area, area.maxLevel, rng, content)));
      counts[materialId] = (counts[materialId] ?? 0) + 1;
    }
    for (const [id, weight] of Object.entries(byMaterial)) assert.ok(Math.abs((counts[id] ?? 0) / draws - weight / total) < 0.03, `${id}: ${counts[id]} vs ${weight / total}`);
    const species = (rarity) => weights.filter(({ monsterId }) => content.materialsByMonster[monsterId].rarity === rarity).reduce((all, one) => all + one.weight, 0);
    assert.ok(species('common') > species('rare') && species('rare') > species('unique'));
  });

  test('the Portal Materiałów\'s pieces come by portalPieceOdds', () => {
    const portal = /** @type {any} */ (portalById('materials', content));
    for (const stage of [60, 230]) {
      const odds = portalPieceOdds(portal, stage, content);
      const counts = {};
      let pieces = 0;
      for (let n = 0; n < 600; n++) {
        for (const [key, count] of Object.entries(portalLoot(portal, stage, false, createRng(`portal${stage}:${n}`), content).materials)) {
          counts[parseStack(key).rarityId] = (counts[parseStack(key).rarityId] ?? 0) + count;
          pieces += count;
        }
      }
      for (const [rarity, share] of Object.entries(odds)) assert.ok(Math.abs((counts[rarity] ?? 0) / pieces - share) < 0.03, `${stage} ${rarity}: ${(counts[rarity] ?? 0) / pieces} vs ${share}`);
    }
  });

  test('the Skrzynia Bestii\'s ordinary pieces come by landMaterialOdds', () => {
    const tier = content.guilds.beast.chests[0];
    const counts = {};
    let pieces = 0;
    let odds = {};
    for (let n = 0; n < 400; n++) {
      const beast = guildBeast({ seed: 'ziemia', levels: [230] }, content);
      odds = landMaterialOdds(content.areasById[beast.areaId].regionId, beast.level, content);
      for (const [key, count] of Object.entries(beastChest({ level: 230, classId: 'mage', classLevel: 240, beast, tier, seed: `skrzynia${n}` }, content).materials)) {
        counts[parseStack(key).rarityId] = (counts[parseStack(key).rarityId] ?? 0) + count;
        pieces += count;
      }
    }
    assert.equal(pieces, 400 * (tier.materials + tier.ordinary));
    for (const [rarity, share] of Object.entries(odds)) assert.ok(Math.abs((counts[rarity] ?? 0) / pieces - share) < 0.03, `${rarity}: ${(counts[rarity] ?? 0) / pieces} vs ${share}`);
  });

  test('a quest\'s parts: the band\'s part, from level 200 one of its parts by their weights', () => {
    assert.equal(questPart(150, createRng('a'), content), questLevel(150, content).part);
    assert.deepEqual(questPartOdds(150, content), { [content.partsById[questLevel(150, content).part].rarity]: 1 });
    for (const level of [200, 300, 400]) {
      const { parts } = questLevel(level, content);
      assert.ok(parts, `${level}`);
      const total = Object.values(parts).reduce((all, weight) => all + weight, 0);
      const rng = createRng(`czesci${level}`);
      const counts = {};
      for (let n = 0; n < 3000; n++) {
        const id = questPart(level, rng, content);
        counts[id] = (counts[id] ?? 0) + 1;
      }
      for (const [id, weight] of Object.entries(parts)) assert.ok(Math.abs(counts[id] / 3000 - weight / total) < 0.03, `${level} ${id}`);
      // The rarest part the rarest of them.
      const odds = questPartOdds(level, content);
      const rarities = Object.keys(odds).sort((a, b) => RARITIES.indexOf(a) - RARITIES.indexOf(b));
      assert.ok(odds[rarities.at(-1)] < odds[rarities[0]], `${level}: ${JSON.stringify(odds)}`);
    }
  });

  test('the Próby Gildii\'s chest: a material of the newest place\'s creatures, each as often as its rarity\'s materialChance lets it', () => {
    const character = { level: 130, classLevel: 130 };
    const counts = {};
    const draws = 3000;
    for (let n = 0; n < draws; n++) {
      const [key] = Object.keys(trialChest(0, character, `proba${n}`, content).materials);
      const { materialId } = parseStack(key);
      counts[materialId] = (counts[materialId] ?? 0) + 1;
    }
    const chance = (id) => content.raritiesById[content.materialsById[id].rarity].materialChance;
    const total = Object.keys(counts).reduce((all, id) => all + chance(id), 0);
    assert.ok(Object.keys(counts).length >= 2, JSON.stringify(counts));
    for (const [id, count] of Object.entries(counts)) assert.ok(Math.abs(count / draws - chance(id) / total) < 0.03, `${id}: ${count / draws} vs ${chance(id) / total}`);
  });
});
