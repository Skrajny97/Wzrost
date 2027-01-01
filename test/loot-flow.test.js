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
  conquestChest,
  createRng,
  guildBeast,
  landMaterialOdds,
  parseStack,
  placeMaterial,
  placeMaterialWeights,
  portalById,
  portalLoot,
  portalPieceOdds,
  questArea,
  questLevel,
  questPart,
  questPartOdds,
  rarityWeights,
  rollRarity,
  trialChest,
} from '../src/engine/index.js';
import { ASSUMPTIONS, LEVELS, MAP_WEEK, TEAMS_WEEK, lootFlow, lootFlowAt, portalHeld, portalSeriesLoot, portalTopStage } from '../tools/loot-flow.mjs';
import { content } from './helpers/content.js';

const RARITIES = content.rarities.map((rarity) => rarity.id);
const flows = Object.fromEntries(LEVELS.map((level) => [level, lootFlow(level, content)]));
const sum = (counts, ids = RARITIES) => ids.reduce((total, id) => total + (counts[id] ?? 0), 0);
// How many times rarer each rarity is than the one below it, from `from` up.
const steps = (counts, from = 'common') => RARITIES.slice(RARITIES.indexOf(from) + 1).map((id, index) => (counts[RARITIES[RARITIES.indexOf(from) + index]] ?? 0) / (counts[id] ?? 0));

describe('the day\'s inflow by rarity (tools/loot-flow.mjs)', () => {
  test('items and parts: every rarity fewer than the one below it (parts from unique up), the legendary and rarer ones at least 3 times fewer a step, at levels 60, 150, 250 and 400', () => {
    for (const level of LEVELS) {
      for (const kind of ['items', 'parts']) {
        const ratios = steps(flows[level].total[kind]);
        const shown = `${level} ${kind}: ${ratios.map((ratio) => ratio.toFixed(2))}`;
        // Since 1451 A (3.12.2026) the Portal Części pays rzemienie from
        // stage 150 and okucia from 300, so at 250 and 400 the common, rare
        // and unique parts come about alike (rare 195 to common 186 at 250),
        // as the materials below epic do; none of them far rarer than the
        // next. Since 0.6.93 (10.12.2026) the sure items of the Wieże's
        // elites' and champions' floors, at least unique and at least epic,
        // go to the Stół rozbiórki with the rest of the day's items, so at
        // 400 the unique parts come a little more often than the rare ones
        // (251 to 197; 202 to 179 before). Since 25.12.2026 the Portal
        // Części is swept ten times a day for twice as much, so at 400 there
        // are twice as many okucia as rzemienie.
        const lower = kind === 'parts' ? 2 : 0;
        assert.ok(ratios.slice(0, lower).every((ratio) => ratio >= 0.5), shown);
        assert.ok(ratios.slice(lower).every((ratio) => ratio >= 1), shown);
        assert.ok(ratios.slice(3).every((ratio) => ratio >= 3), shown);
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
    // At 150 (levels 140–160) 4.75 materials since 1452 A (3.12.2026): the
    // Portal Materiałów pays two pieces from stage 100, so 4.39 → 4.65 a day;
    // 4.5 before it. Items at 150 0.33 and 0.066 since 0.7.80 (#383, the
    // author, 16.12.2026: „można trochę zwiększyć jednak częstotliwość
    // wypadania, dosłownie troszkę - rzadszych przedmiotów z wież”): the
    // Wieże's items 0.29 → 0.32 legendary or rarer a day, 0.054 → 0.060
    // mythic or divine; 0.3 and 0.06 before it. Since 0.8.3 (#446, the
    // author, 17.12.2026: „zwiększysz trochę drop przedmiotów
    // ekwipowalnych rzadszych z wypraw i Wież”) legendary and rarer items
    // weigh 1.5 times more on trips and in the Wieże: at 60 0.139 → 0.193
    // legendary or rarer a day and 0.014 → 0.020 mythic or divine, at 150
    // 0.318 → 0.432 and 0.060 → 0.081; 0.15, 0.015, 0.33 and 0.066 before it.
    // The week of bosses (GUILD_GATE, on in the game since 0.8.45) is counted
    // since 23.12.2026 in place of the Wyprawa's route: six chests of the
    // days and the Nemezis's sure item bring 0.15 legendary or rarer items a
    // day, so 0.193 → 0.338 at 60 and 0.432 → 0.575 at 150, and materials
    // 3.01 and 5.03 a day; 3, 0.2 and 0.021, 4.75, 0.45 and 0.085 before it.
    // Since 25.12.2026 (the author: „Portale x10 każda sztuka czyszczenia i
    // większe nagrody z nich oraz rzadsze częściej”) the Portal Materiałów
    // brings 1.6 such materials a day at 60 and 2.9 at 150 instead of 0.3
    // and 0.5, so 4.3 and 7.4 of every source; 3.1, 0.5, 5.1 and 2 before it.
    // Since 0.8.124 (4032-A; the author, 1.01.2027, of the loot of Podbój:
    // „plus zwiększone ilości wszystkich łupów i ich rzadkość (…) około
    // 2-krotnie”) its rare pieces are the rarer of two drawn: 4.31 → 4.55 a day
    // at 60, 7.43 → 7.67 at 150, the mythic and divine ones of them 2.08 → 2.16;
    // 4.5, 7.6 and 2.15 before it.
    const bounds = {
      60: { materials: 4.75, share: 0.04, mythic: 0.55, items: 0.35, mythicItems: 0.028 },
      150: { materials: 7.85, share: 0.05, mythic: 2.25, items: 0.59, mythicItems: 0.095 },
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
    for (const id of ['guild-beast', 'guild-gate', 'world-boss']) {
      const materials = flows[60].sources[id].materials;
      assert.ok(sum(materials, top.slice(1)) < 0.02 * sum(materials), `${id}: ${JSON.stringify(materials)}`);
    }
  });

  test('the Wieże, the guild and the World Boss no longer pour out the rarest: at 400 each gives fewer mythic and divine materials than epic and legendary, and mostly epic or lower items', () => {
    for (const id of ['towers', 'guild-beast', 'guild-gate', 'world-boss', 'conquest']) {
      const { materials } = flows[400].sources[id];
      assert.ok((materials.legendary ?? 0) + (materials.epic ?? 0) > (materials.mythic ?? 0) + (materials.divine ?? 0), `${id}: ${JSON.stringify(materials)}`);
    }
    // Their items mostly epic or below; not the week's bosses', of whose
    // chests one is the Nemezis's, legendary or rarer for sure.
    for (const id of ['towers', 'guild-beast', 'world-boss', 'guild-stall']) {
      const { items } = flows[400].sources[id];
      assert.ok(sum(items, RARITIES.slice(0, 4)) > sum(items, RARITIES.slice(4)), `${id}: ${JSON.stringify(items)}`);
    }
  });
});

// The coordinator, 23.12.2026: about 15% more legendary items a week for a
// very active player and about 25% more mythic ones, at every level.
describe('the Mapa za Bramą (guild-map.js, GUILD_MAP)', () => {
  test('brings an active member 10–20% more legendary items than the rest of its week and 18–30% more mythic ones, at every level', () => {
    for (const level of [60, 100, ...LEVELS.slice(1)]) {
      const { sources, total } = lootFlow(level, content, { ...ASSUMPTIONS, map: MAP_WEEK });
      const more = (rarity) => sources['guild-map'].items[rarity] / (total.items[rarity] - sources['guild-map'].items[rarity] - sources['guild-map-gifts'].items[rarity]);
      assert.ok(more('legendary') > 0.1 && more('legendary') < 0.2, `${level}: ${more('legendary')}`);
      assert.ok(more('mythic') > 0.18 && more('mythic') < 0.3, `${level}: ${more('mythic')}`);
    }
    assert.equal(flows[60].sources['guild-map'], undefined);
  });

  // The author, 27.12.2026 (3705): an item in every fourth chest of a place, and
  // for the boss beaten a reward of one's own, from epic to divine.
  test('its teams (GUILD_TEAMS) bring a member of a usual one 15–25% more legendary items than the rest of its week and 28–42% more mythic ones', () => {
    for (const level of [60, 100, ...LEVELS.slice(1)]) {
      const { sources, total } = lootFlow(level, content, { ...ASSUMPTIONS, map: TEAMS_WEEK });
      const more = (rarity) => sources['guild-map'].items[rarity] / (total.items[rarity] - sources['guild-map'].items[rarity] - sources['guild-map-gifts'].items[rarity]);
      assert.ok(more('legendary') > 0.15 && more('legendary') < 0.25, `${level}: ${more('legendary')}`);
      assert.ok(more('mythic') > 0.28 && more('mythic') < 0.42, `${level}: ${more('mythic')}`);
    }
  });

  // The author, 24.12.2026: a legendary item with the third great chest, then
  // a legendary and a mythic one by turns, and a divine one with the fiftieth.
  test("its great chests' round numbers bring six legendary items, four mythic ones and a divine one in fifty weeks", () => {
    const { items } = lootFlow(150, content, { ...ASSUMPTIONS, map: MAP_WEEK }).sources['guild-map-gifts'];
    assert.deepEqual(Object.fromEntries(Object.entries(items).map(([rarity, count]) => [rarity, Math.round(count * 7 * 50)])), { legendary: 6, mythic: 4, divine: 1 });
  });
});

describe('Podbój (conquest.js; 1424 A, 4032-A): the Ołtarz, the Kuźnia and the Kopalnia held every hour of the day, the bonus each day, three attacks', () => {
  const top = RARITIES.slice(4);

  test('the day stays within its bounds with it (the tests above count it), its legendary and rarer pieces the bonus\'s one a day, mythic or divine only from level 150', () => {
    for (const level of LEVELS) {
      const { conquest } = flows[level].sources;
      assert.ok(sum(conquest.materials) > 0 && sum(conquest.parts) > 0 && sum(conquest.gems) > 0, `${level}`);
      // The hourly pieces up to epic (the Ołtarz's of the land's ordinary
      // creatures at their own rarity), the rare piece at most once a day.
      for (const kind of ['materials', 'parts', 'gems']) assert.ok(sum(conquest[kind], top) <= 1 + 1e-9, `${level} ${kind}: ${JSON.stringify(conquest[kind])}`);
    }
    assert.equal(sum(flows[60].sources.conquest.materials, top.slice(1)), 0);
    // Without Podbój (CONQUEST off, as in the game until the author turns it
    // on), the source is empty.
    const without = lootFlow(150, content, { ...ASSUMPTIONS, conquestHours: 0 });
    assert.equal(sum(without.sources.conquest.materials), 0);
    assert.ok(sum(without.total.materials, top) < sum(flows[150].total.materials, top));
  });

  test("the Ołtarz's pieces come as the land's ordinary creatures leave them, at their species' rarity, the rarer of two", () => {
    const level = 230;
    const odds = lootFlowAt(level, content, { ...ASSUMPTIONS, conquestHours: 1 }).sources.conquest.materials;
    const total = sum(odds);
    const counts = {};
    let pieces = 0;
    for (let n = 0; n < 300; n++) {
      for (const [key, count] of Object.entries(conquestChest({ kind: 'altar', level, classLevel: 250, hours: 24, seed: `oltarz${n}` }, content).materials)) {
        counts[parseStack(key).rarityId] = (counts[parseStack(key).rarityId] ?? 0) + count;
        pieces += count;
      }
    }
    // #535: the Ołtarz's yield times the package's pieces.
    assert.equal(pieces, 300 * 24 * content.guilds.conquest.package.materials * (content.guilds.conquest.kinds.find((kind) => kind.id === 'altar').yield ?? 1));
    for (const [rarity, count] of Object.entries(odds)) assert.ok(Math.abs((counts[rarity] ?? 0) / pieces - count / total) < 0.03, `${rarity}: ${(counts[rarity] ?? 0) / pieces} vs ${count / total}`);
  });
});

// Since 1450–1452 (3.12.2026; a moderator at level 263: „Można by portale
// bardziej dostosować do poziomu, bo na wysokim totalnie nic nie dają”) the
// portals pay more at the high levels: their whole loot from class level 250
// on, rarer parts from stage 150 and 300, and one more piece of materials
// every 100 stages. Their share of the day's legendary or rarer pieces is
// then about what it was at level 60 already. Each bound holds with any of
// the three switched off as well (data/portals.json), as each of them only
// adds. Since 25.12.2026 the author wants more of them (a player: no gold and
// no resources to farm once stuck in the Wieże; the author: „Portale x10
// każda sztuka czyszczenia i większe nagrody z nich oraz rzadsze częściej”):
// ten sweeps a day, twice the loot, the rarer pieces half as often again. So
// the Portale are now a large part of the day, but never most of it.
describe('the Portale (the author, 2.12.2026: „trzeba zrewidować Portale - czy nie dropią za dużo legendarnych, mitycznych i boskich materiałów i części”)', () => {
  const top = RARITIES.slice(4);

  test('under half of the day\'s legendary or rarer materials, under a third of such parts', () => {
    // Before 1450–1452 under 0.12 of the materials (0.11 at 60, 0.03 at
    // 400) and under 0.01 of the parts; with them 0.11–0.12 of the
    // materials and up to 0.11 of the parts (at 400, okucia from stage 300):
    // at most a seventh, and up to 150 fewer materials than the explorations
    // bring. Since 25.12.2026 0.37–0.43 of the materials and up to 0.26 of
    // the parts.
    for (const level of LEVELS) {
      const { sources, total } = flows[level];
      assert.ok(sum(sources.portals.materials, top) <= sum(total.materials, top) * 0.45, `${level}: ${sum(sources.portals.materials, top)} of ${sum(total.materials, top)}`);
      assert.ok(sum(sources.portals.parts, top) <= sum(total.parts, top) * 0.3, `${level}: ${JSON.stringify(sources.portals.parts)}`);
    }
  });

  test('a Portal Materiałów held on its best stage, swept every day with no new stage won, brings under three legendary or rarer pieces a day up to level 150, and up to level 150 the day stays within its bounds', () => {
    // Before 2.12.2026, held on stage 50 (the Serce Polany's epic creatures
    // alone): 1.25 a day at every level, so 3.34 at level 60 and 4.85 at 150.
    // Since 1452 A a sweep pays one more piece every 100 stages, so the
    // stage best held is a high one, no longer a land's last: 0.38 a day at
    // 60, 0.45 at 150, 0.67 at 250 and 1.11 at 400 (0.38 at each before).
    // Since 25.12.2026 six times as many: 2.26, 2.69, 4.03 and 6.67.
    for (const [level, bound] of [[60, 2.5], [150, 2.9], [250, 4.3], [400, 7]]) assert.ok(sum(portalHeld(level, content).materials, top) < bound, `${level}: ${JSON.stringify(portalHeld(level, content))}`);
    // At 150 4.75 since 1452 A, as in the bounds above (4.5 before it).
    // And 5.1 with the week of bosses; 5 at 60 and 7.2 since 25.12.2026; 5.2
    // at 60 with the rarer loot of Podbój since 0.8.124 (5.1 before it).
    for (const [level, bound] of [[60, 5.4], [150, 7.6]]) {
      const { sources, total } = flows[level];
      const day = sum(total.materials, top) - sum(sources.portals.materials, top) + sum(portalHeld(level, content).materials, top);
      assert.ok(day <= bound, `${level}: ${day}`);
    }
    // No stage pays legendary or rarer in more than one piece in eight (one
    // in ten up to 25.12.2026), nor a part of the Portal Części in more than
    // one in twenty-six (okucia from stage 300, 1451 A: one in forty; one in
    // four thousand with ścinki on every stage).
    assert.ok(portalTopStage(portalById('materials', content), 500, content).share <= 0.125);
    assert.ok(portalTopStage(portalById('parts', content), 500, content).share <= 0.0375 + 1e-9);
  });

  test('a series from stage 1 ("Do oporu" of a character new to the portals), once, brings fewer legendary or rarer materials than ten days of every source, and fewer such parts than three', () => {
    // Before 1450–1452 fewer than three days of materials and one of parts;
    // since them each stage's first win pays more pieces of materials from
    // stage 100 and rarer parts from 150, so at 400 about five days of
    // materials and two of parts. Since 25.12.2026 a first win pays twice as
    // much too: at 400 nine days of materials, two and a half of parts.
    for (const level of LEVELS) {
      const series = portalSeriesLoot(level, content);
      assert.ok(sum(series.materials, top) < 10 * sum(flows[level].total.materials, top), `${level}: ${JSON.stringify(series.materials)}`);
      assert.ok(sum(series.parts, top) < 3 * sum(flows[level].total.parts, top), `${level}: ${JSON.stringify(series.parts)}`);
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
      // One piece an entry on stage 60, three on 230 (1452 A): enough of
      // them for a share within 0.03 (since 2.12.2026 each piece's place is
      // drawn too, from the stage's land).
      for (let n = 0; n < 4000; n++) {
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
    // Since #295 the universal material in the drawn creature's rarity: a
    // rarity comes as often as its creatures' chances add up.
    const character = { level: 130, classLevel: 130 };
    const counts = {};
    const draws = 3000;
    for (let n = 0; n < draws; n++) {
      const [key] = Object.keys(trialChest(0, character, `proba${n}`, content).materials);
      const { materialId, rarityId } = parseStack(key);
      assert.equal(materialId, content.materials[0].id);
      counts[rarityId] = (counts[rarityId] ?? 0) + 1;
    }
    const ids = [...new Set(questArea(character, content).encounters.flatMap((encounter) => encounter.monsters))].filter((id) => content.materialsByMonster[id] && !content.monstersById[id].elite && !content.monstersById[id].champion);
    const chance = (id) => content.raritiesById[content.materialsByMonster[id].rarity].materialChance;
    const total = ids.reduce((all, id) => all + chance(id), 0);
    const expected = {};
    for (const id of ids) expected[content.materialsByMonster[id].rarity] = (expected[content.materialsByMonster[id].rarity] ?? 0) + chance(id) / total;
    assert.deepEqual(Object.keys(counts).sort(), Object.keys(expected).sort());
    assert.ok(Object.keys(counts).length >= 2, JSON.stringify(counts));
    for (const [rarityId, count] of Object.entries(counts)) assert.ok(Math.abs(count / draws - expected[rarityId]) < 0.03, `${rarityId}: ${count / draws} vs ${expected[rarityId]}`);
  });
});
