// The Portale Systemu (src/engine/portals.js, src/server/portals.js; the
// author's answers 731–735 and the portals that came after them): the
// stages of a portal, the ordinary creatures of the land whose levels hold
// the stage, at its level, never an elite or a champion, the loot by the
// stage alone, double at its first win, in gold, a camp resource,
// creatures' materials or crafting parts; an entry's fight, which brings
// nothing else; the sweep of a stage won; and the portals through the API,
// from character level 3 (1630 A): fights for the next stage as often as the
// player likes, up to the character's level, sweeps a few times a day in
// each portal, also during an exploration, and their reports kept in the
// Dziennik apart from the others; and a few stages at one tap (×5, ×10, "Do
// oporu", 19.11.2026), each fight a single entry's, until the first loss,
// with one report for them all. At the high levels (1450–1452, 3.12.2026):
// the whole loot from class level 250 on (since 0.8.7, #456, as everywhere),
// and, each switched by data/portals.json alone, so each tried both ways,
// rarer parts on higher stages (parts) and more materials every 100 stages
// (piecesEvery). Since 25.12.2026 (the author: „Portale x10 każda sztuka
// czyszczenia i większe nagrody z nich oraz rzadsze częściej”) ten sweeps a
// day in each portal, twice the loot of a win and of a sweep (lootMultiplier)
// and the rarer materials and parts half as often again (rarer). Since
// 2.01.2027 (the author: „Portale dają ich za dużo”) the Portal Złota,
// Drewna, Kamienia and Rudy a fifth less of both (share).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { createRng, encounterCombatants, encountersFor, explorationPace, portalAmount, portalArea, portalById, portalExpected, portalFight, portalLoot, portalLootText, portalMinutes, portalNext, portalPart, portalPieceOdds, portalPlaces, portalSeries, portalStage, strengthAt, portalSweep } from '../src/engine/index.js';
import { say } from '../src/engine/text.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.portals;
const portal = (id) => portalById(id, content);
// The part of a portal's loot that stays since 2.01.2027.
const shareOf = (one) => one.share ?? 1;
const rarityIndex = (id) => content.rarities.findIndex((rarity) => rarity.id === id);

describe('the Portale Systemu', () => {
  test('the answers 731–735 and the six portals: from level 3 (1630 A), 10 sweeps a day (5 up to 25.12.2026), a win and a sweep worth twice 45 minutes of an exploration', () => {
    assert.equal(content.unlocksById.portals.level, 3);
    assert.equal(rules.sweeps.perDay, 10);
    assert.equal(rules.lootMinutes, 45);
    assert.equal(rules.lootMultiplier, 2);
    assert.equal(rules.rarer, 0.5);
    assert.equal(rules.firstWinMultiplier, 1);
    // A fifth less since 2.01.2027 in the four of gold and the camp's resources.
    assert.deepEqual(rules.portals.map((one) => one.share ?? null), [0.8, 0.8, 0.8, 0.8, null, null]);
    assert.deepEqual(
      rules.portals.map((one) => one.name),
      ['Portal Złota', 'Portal Drewna', 'Portal Kamienia', 'Portal Rudy', 'Portal Materiałów', 'Portal Części'],
    );
  });

  test('a won stage opens the next, up to the character\'s level and the last stage, the highest level of a character (the author: "Portale trzeba zwiększyć tak daleko jak to możliwe")', () => {
    assert.equal(rules.maxStage, content.balance.progression.maxLevel);
    assert.equal(rules.maxStage, 500);
    assert.equal(portalNext(0, 5, content), 1);
    assert.equal(portalNext(3, 5, content), 4);
    assert.equal(portalNext(4, 5, content), 5);
    assert.equal(portalNext(5, 5, content), null);
    assert.equal(portalNext(9, 5, content), null);
    // Past the old last stage, 100.
    assert.equal(portalNext(99, 140, content), 100);
    assert.equal(portalNext(100, 140, content), 101);
    assert.equal(portalNext(140, 140, content), null);
    assert.equal(portalNext(499, 500, content), 500);
    assert.equal(portalNext(500, 500, content), null);
  });

  test('a stage past the last land holds the creatures of its last place, at the stage\'s level, and pays more than the stage below', () => {
    const last = content.areas.reduce((top, area) => (area.maxLevel > top.maxLevel ? area : top));
    // Since Prawia the lands reach the last stage, 500, the last place's
    // own; a stage past them (were the stages to grow) holds its creatures.
    assert.equal(last.maxLevel, rules.maxStage);
    for (const stage of [rules.maxStage, last.maxLevel + 1, last.maxLevel + 50]) {
      assert.equal(portalArea(stage, content).id, last.id);
      const plan = portalStage(stage, 'far', content);
      assert.equal(plan.level, stage);
      plan.encounter.members.forEach((member) => assert.equal(member.level, stage));
      assert.ok(portalAmount(portalById('gold', content), stage, false, content) > portalAmount(portalById('gold', content), stage - 1, false, content));
    }
  });

  // Stronger than a creature's own numbers outside the trips (the author:
  // „z trudniejszymi stworami niż w Eksploracji”). Since 27.12.2026 a trip's
  // creatures hold their place's strength in numbers of their own, and the
  // Portale stayed as hard as they were.
  test('a stage\'s creatures are as strong as the Portale have them at its level (strengthByLevel)', () => {
    const plan = portalStage(40, 'strong', content);
    const strength = strengthAt(40, rules.strengthByLevel);
    const expected = encounterCombatants(plan.encounter, content, { strength, outside: true });
    const portal = portalFight({ character: newCharacter('warrior', { level: 40, classLevel: 40 }), equipped: [], name: 'Wędrowiec', portalId: 'gold', stage: 40, seed: 'strong' }, content).fights[0].enemiesView;
    assert.ok(strength.every((factor) => factor > 1));
    assert.deepEqual(portal.map((enemy) => enemy.maxHp), expected.map((enemy) => enemy.maxHp));
  });

  test('a stage holds the creatures of the land whose levels hold it, at its level', () => {
    const { areas } = content;
    for (const stage of [1, 5, 6, 37, 100, areas.at(-1).maxLevel]) {
      const area = portalArea(stage, content);
      assert.ok(area.minLevel <= stage && stage <= area.maxLevel, `${stage}: ${area.id}`);
    }
    // Past the last land, its last place.
    assert.equal(portalArea(areas.at(-1).maxLevel + 40, content).id, areas.at(-1).id);
    const plan = portalStage(3, 'up', content);
    assert.equal(plan.level, 3);
    assert.equal(plan.areaId, areas[0].id);
    const living = new Set(areas[0].encounters.flatMap((encounter) => encounter.monsters));
    assert.ok(plan.encounter.members.every((member) => member.level === 3 && living.has(member.monsterId)));
    assert.deepEqual(portalStage(3, 'up', content), plan);
  });

  test('no stage has an elite or a champion (the author: they would fill the Bestiariusz)', () => {
    const rare = new Set(content.areas.flatMap((area) => [area.elite, area.champion]).filter(Boolean));
    for (let stage = 1; stage <= content.areas.at(-1).maxLevel; stage++) {
      const plan = portalStage(stage, `s${stage}`, content);
      assert.equal(plan.encounter.elite, false, `stage ${stage}`);
      assert.ok(plan.encounter.members.every((member) => !rare.has(member.monsterId) && !content.monstersById[member.monsterId].champion), `stage ${stage}`);
    }
  });

  test('a sweep pays a stage\'s plain loot, with its line', () => {
    const sweep = portalSweep('gold', 30, 'seed', content);
    assert.equal(sweep.gold, portalAmount(portal('gold'), 30, false, content));
    assert.match(sweep.text, /^Stopień 30 wyczyszczony\. Łup: \d+ złota\.$/);
    const wood = portalSweep('wood', 30, 'seed', content);
    assert.deepEqual(wood.resources, { wood: portalAmount(portal('wood'), 30, false, content) });
  });

  test('a win and a sweep pay twice as much as 45 minutes of an exploration at the stage\'s level (the author), gold and the camp\'s resources a fifth less, more the higher the stage', () => {
    const rng = createRng('loot');
    // 45 minutes of an exploration: its fights' gold and the gold of its
    // finds, all its resources, the materials of its fights, the parts of
    // its chests taken apart.
    const pace = explorationPace(45, content);
    const stage = 20;
    const expected = portalExpected(stage, content);
    const { rewards } = content.balance;
    assert.ok(expected.gold > rewards.goldPerLevel * stage * pace.fights * pace.timeFactor * 0.3, `${expected.gold}`);
    assert.ok(expected.resources >= (rewards.gatherPerLevelHour * stage * 45) / 60);
    assert.equal(portalLoot(portal('gold'), stage, false, rng, content).gold, Math.round(0.8 * 2 * Math.round(expected.gold)));
    for (const id of ['wood', 'stone', 'ore']) {
      const one = portal(id);
      const loot = portalLoot(one, stage, false, rng, content);
      assert.equal(loot.gold, 0);
      assert.deepEqual(loot.resources, { [one.resource]: Math.round(0.8 * 2 * Math.round(expected.resources)) });
    }
    for (const id of rules.portals.map((one) => one.id)) {
      assert.ok(portalAmount(portal(id), 60, false, content) >= portalAmount(portal(id), 10, false, content), id);
      // A win pays as a sweep (the author: "Czyszczenie i pierwsza walka […] podobnej wielkości").
      assert.equal(portalAmount(portal(id), 30, true, content), portalAmount(portal(id), 30, false, content), id);
      // At least one piece, however low the stage.
      assert.ok(portalAmount(portal(id), 1, false, content) >= 1, id);
    }
    assert.ok(portalAmount(portal('gold'), 60, false, content) > portalAmount(portal('gold'), 20, false, content));
  });

  // The author, 2.01.2027: „Budynki zasobotwórcze, wszystkie, generują chyba
  // za mało zasobów, z kolei Portale dają ich za dużo. Podniósłbym sporo
  // generowanie z budynków typu tartak a za to troche obniżył z Portali”
  // (the buildings: camp-yield.test.js).
  test('the Portal Złota, Drewna, Kamienia and Rudy pay a fifth less than up to 2.01.2027 on every stage, a first win as a sweep, the Portal Materiałów and Części as they did', () => {
    for (const one of rules.portals) {
      const whole = { ...one, share: undefined };
      const less = one.loot === 'gold' || one.loot === 'resource';
      for (let stage = 1; stage <= rules.maxStage; stage++) {
        const [now, before] = [portalAmount(one, stage, false, content), portalAmount(whole, stage, false, content)];
        assert.equal(now, less ? Math.round(before * 0.8) : before, `${one.id} ${stage}`);
        assert.equal(portalAmount(one, stage, true, content), now, `${one.id} ${stage}, the first win`);
        assert.ok(now >= 1, `${one.id} ${stage}`);
      }
      // What is paid is what is shown.
      const { gold, resources, materials, parts } = portalSweep(one.id, 120, 'share', content);
      const paid = [resources, materials, parts].flatMap(Object.values).reduce((sum, count) => sum + count, gold);
      assert.equal(paid, portalAmount(one, 120, false, content), one.id);
    }
  });

  test('the rules say in minutes of an exploration what a win of each kind is worth, in both languages', () => {
    assert.deepEqual(rules.portals.map((one) => portalMinutes(one, content)), [72, 72, 72, 72, 90, 90]);
    // So much a stage pays, up to the whole pieces...
    const kinds = { gold: 'gold', resource: 'resources', material: 'materials', part: 'parts' };
    const worth = (id, stage) => (rules.lootMinutes * portalAmount(portal(id), stage, false, content)) / portalExpected(stage, content)[kinds[portal(id).loot]];
    for (const stage of [50, 120, 264, 500]) {
      for (const id of ['wood', 'stone', 'ore']) assert.ok(Math.abs(worth(id, stage) - 72) < 1, `${id} ${stage}: ${worth(id, stage)}`);
      assert.ok(Math.abs(worth('parts', stage) - 90) < 10, `parts ${stage}: ${worth('parts', stage)}`);
    }
    assert.ok(Math.abs(worth('gold', 50) - 72) < 1);
    // ...but the two of which the words say that they give several times more
    // on the higher stages (lootCurve, piecesEvery).
    assert.ok(worth('gold', 264) > 3 * 72 && worth('materials', 264) > 3 * 90, `${worth('gold', 264)}, ${worth('materials', 264)}`);
    const english = JSON.parse(readFileSync(new URL('../data/en/portals.json', import.meta.url), 'utf8')).how;
    const at = rules.how.findIndex((rule) => rule.name === 'Ile zgarniesz');
    assert.match(rules.how[at].text, /złota albo zasobów.*\{minutes\} minut.*Portalu Materiałów i Portalu Części.*\{pieces\} minut.*Portal Złota i Portal Materiałów/);
    assert.match(english[at].text, /gold or camp resources.*\{minutes\} minutes.*Material Portal and the Parts Portal.*\{pieces\} minutes.*Gold Portal and the Material Portal/);
  });

  // The author, 25.12.2026: „większe nagrody z nich oraz rzadsze częściej”.
  test('every portal pays twice what it did up to 25.12.2026 on every stage, but for the share of 2.01.2027, its rarer materials and parts half as often again', () => {
    const before = { ...content, portals: { ...rules, lootMultiplier: undefined, rarer: undefined } };
    for (const { share: _, ...one } of rules.portals) {
      for (let stage = 1; stage <= rules.maxStage; stage++) {
        assert.equal(portalAmount(one, stage, false, content), 2 * portalAmount(one, stage, false, before), `${one.id} ${stage}`);
      }
      if (one.loot !== 'material' && one.loot !== 'part') continue;
      for (const stage of [1, 25, 60, 150, 300, rules.maxStage]) {
        const [now, was] = [portalPieceOdds(one, stage, content), portalPieceOdds(one, stage, before)];
        // The mean step above the common piece grows as the chances do.
        const rank = (odds) => Object.entries(odds).reduce((sum, [id, share]) => sum + share * rarityIndex(id), 0);
        const base = one.loot === 'part' ? rarityIndex(portalPart(one, stage, content).rarity) : null;
        if (base !== null) assert.ok(Math.abs((rank(now) - base) / (rank(was) - base) - 1.5) < 0.01, `${one.id} ${stage}`);
        else assert.ok(rank(now) > rank(was), `${one.id} ${stage}`);
        for (const id of ['legendary', 'mythic']) if ((was[id] ?? 0) > 0) assert.ok(now[id] > was[id] * 1.4 && now[id] < was[id] * 1.51, `${one.id} ${stage} ${id}: ${was[id]} → ${now[id]}`);
      }
    }
  });

  // The author, 10.12.2026: „Trzeba też zwiększyć mocno wzrosty z Portali,
  // bo jak gwiazdka u Zaklinaczki kosztuje na próbę kilka milionów złota to
  // musi być szansa zdobycia tego złota gdziekolwiek”.
  test('the Portal Złota pays more on the higher stages: as before up to stage 50, 4.5 times as much on 300 and 5.5 times on 500, straight between; the other portals as they were', () => {
    const gold = portal('gold');
    assert.deepEqual(gold.lootCurve, [[50, 1], [300, 4.5], [500, 5.5]]);
    const plain = { ...gold, lootCurve: undefined };
    for (const [stage, times] of [[1, 1], [30, 1], [50, 1], [175, 2.75], [300, 4.5], [400, 5], [500, 5.5]]) {
      // The win and the sweep alike, and what a sweep pays is what the page shows.
      for (const first of [false, true]) {
        assert.equal(portalAmount(gold, stage, first, content), Math.round(shareOf(gold) * rules.lootMultiplier * Math.round(portalExpected(stage, content).gold * times * (first ? rules.firstWinMultiplier : 1))), `stage ${stage}`);
      }
      assert.equal(portalSweep('gold', stage, 'curve', content).gold, portalAmount(gold, stage, false, content), `stage ${stage}`);
    }
    // Up to stage 50 just as before, from there on more, never less.
    for (let stage = 1; stage <= rules.maxStage; stage++) {
      const [now, before] = [portalAmount(gold, stage, false, content), portalAmount(plain, stage, false, content)];
      if (stage <= 50) assert.equal(now, before, `stage ${stage}`);
      else assert.ok(now > before, `stage ${stage}`);
    }
    assert.ok(rules.portals.filter((one) => one.id !== 'gold').every((one) => one.lootCurve === undefined));
  });

  test('the Portal Materiałów pays materials of the ordinary creatures of the places of the stage\'s land, the Portal Części its parts, now and then rarer', () => {
    const stage = 60;
    const places = portalPlaces(portal('materials'), stage, content);
    // The stage's place (56–60) and the other places of its land (51–75).
    assert.deepEqual(places, content.regionsById[portalArea(stage, content).regionId].areas);
    assert.ok(places.includes(portalArea(stage, content)));
    // Since #295 the pieces are of the one universal material, each in the
    // rarity of the creature that left it (now and then rarer); up to it
    // each creature's own material.
    const ordinary = places.flatMap((place) => encountersFor(place, stage).flatMap((encounter) => encounter.monsters)).filter((id) => content.materialsByMonster[id]);
    const ranks = ordinary.map((id) => rarityIndex(content.materialsByMonster[id].rarity));
    const pieces = portalAmount(portal('materials'), stage, false, content);
    let raised = 0;
    for (let n = 0; n < 200; n++) {
      const loot = portalLoot(portal('materials'), stage, false, createRng(`m${n}`), content);
      assert.deepEqual([loot.gold, loot.resources, loot.parts], [0, {}, {}]);
      assert.equal(Object.values(loot.materials).reduce((sum, count) => sum + count, 0), pieces);
      for (const key of Object.keys(loot.materials)) {
        const [materialId, rarityId] = key.split(':');
        assert.equal(materialId, content.materials[0].id, key);
        assert.ok(rarityIndex(rarityId) >= Math.min(...ranks), key);
        // Rarer than every creature of the land: raised.
        if (rarityIndex(rarityId) > Math.max(...ranks)) raised += 1;
      }
    }
    assert.ok(raised > 0, 'some pieces are rarer');
    // Not only the stage's own place's creatures: the land's rarities come
    // out otherwise than the place's own.
    assert.notDeepEqual(portalPieceOdds(portal('materials'), stage, content), portalPieceOdds({ ...portal('materials'), from: 'place' }, stage, content));
    const base = portalPart(portal('parts'), stage, content);
    let rarer = 0;
    for (let n = 0; n < 40; n++) {
      const loot = portalLoot(portal('parts'), stage, true, createRng(`p${n}`), content);
      assert.equal(Object.values(loot.parts).reduce((sum, count) => sum + count, 0), portalAmount(portal('parts'), stage, true, content));
      for (const id of Object.keys(loot.parts)) if (id !== base.id) rarer += 1;
    }
    assert.ok(rarer > 0, 'some parts are rarer');
  });

  test('the Portal Materiałów\'s pieces from the whole land of the stage (2.12.2026: „czy nie dropią za dużo legendarnych, mitycznych i boskich”): no stage pays legendary or rarer in more than one piece in eight (one in ten up to 25.12.2026), and a land\'s stages as many altogether as from their own places', () => {
    const materials = portal('materials');
    const own = { ...materials, from: 'place' };
    assert.equal(materials.from, 'land');
    const top = (odds) => ['legendary', 'mythic', 'divine'].reduce((sum, id) => sum + (odds[id] ?? 0), 0);
    for (let stage = 1; stage <= rules.maxStage; stage++) {
      const odds = portalPieceOdds(materials, stage, content);
      assert.ok(Math.abs(Object.values(odds).reduce((sum, share) => sum + share, 0) - 1) < 1e-9, `${stage}`);
      assert.ok(top(odds) <= 0.125, `${stage}: ${JSON.stringify(odds)}`);
    }
    // From their own places alone a land's last place paid one piece in
    // seven legendary or rarer, the Serce Polany one in four, and so did
    // every stage past the last land (its last place).
    assert.ok(top(portalPieceOdds(own, 50, content)) > 0.2);
    for (const stage of [150, 250, 400, 450, rules.maxStage]) assert.ok(top(portalPieceOdds(own, stage, content)) > 0.12, `${stage}`);
    // From the third land on, its stages' chances of a rarer piece are all
    // alike (rarityUpChances), so the land pays as much as before altogether.
    for (const region of content.regions.filter((one) => one.minLevel > 50 && one.areas.length > 0)) {
      let land = 0;
      let alone = 0;
      for (let stage = region.minLevel; stage <= region.maxLevel; stage++) {
        land += top(portalPieceOdds(materials, stage, content));
        alone += top(portalPieceOdds(own, stage, content));
      }
      assert.ok(Math.abs(land - alone) < 1e-6, `${region.id}: ${land} vs ${alone}`);
    }
  });
});

// A moderator at level 263, 3.12.2026: „Można by portale bardziej dostosować
// do poziomu, bo na wysokim totalnie nic nie dają”. Each answer A of
// 1450–1452 is switched by data/portals.json alone; each test tries it on
// and off, whatever the data holds now.
describe('the Portale at the high levels (1450–1452)', () => {
  const pieces = (counts) => Object.values(counts).reduce((sum, count) => sum + count, 0);
  const top = (odds) => ['legendary', 'mythic', 'divine'].reduce((sum, id) => sum + (odds[id] ?? 0), 0);

  test('1450 A: the portals pay their whole loot from class level 250 on too, a sweep as much as the page shows (since 0.8.7, #456, nothing in the game pays half from class level 250)', () => {
    for (const id of ['gold', 'wood', 'parts']) {
      for (const stage of [100, 263, rules.maxStage]) {
        const full = portalAmount(portal(id), stage, false, content, 0);
        for (const classLevel of [249, 250, 279, 500]) assert.equal(portalAmount(portal(id), stage, false, content, classLevel), full, `${id} ${stage} class ${classLevel}`);
      }
    }
    // The moderator's portals: stage 263 at class level 279 swept for less
    // gold than stage 200 at 231 (typical characters of levels 263 and 200)
    // while the late class levels got half of it; whole, it pays more.
    const gold = portal('gold');
    assert.ok(portalAmount(gold, 263, false, content, 279) > portalAmount(gold, 200, false, content, 231));
    // What the page shows is what a sweep, all sweeps at once and a fight's
    // loot pay.
    assert.equal(portalSweep('gold', 263, 'late', content, 279).gold, portalAmount(gold, 263, false, content, 279));
    assert.equal(portalLoot(gold, 263, true, createRng('late'), content, null, 279).gold, portalAmount(gold, 263, true, content, 279));
    assert.equal(pieces(portalSweep('parts', 263, 'late', content, 279).parts), portalAmount(portal('parts'), 263, false, content, 279));
  });

  test('1451 A: the Portal Części pays ścinki up to stage 149, rzemienie from 150 and okucia from 300, each piece now and then rarer; with ścinki alone from stage 1 the same rarities on every stage from 101 on, as before', () => {
    const byStage = { ...portal('parts'), parts: [{ from: 1, part: 'scraps' }, { from: 150, part: 'straps' }, { from: 300, part: 'fittings' }] };
    const scraps = { ...portal('parts'), parts: [{ from: 1, part: 'scraps' }] };
    for (const [stage, id] of [[1, 'scraps'], [60, 'scraps'], [149, 'scraps'], [150, 'straps'], [263, 'straps'], [299, 'straps'], [300, 'fittings'], [rules.maxStage, 'fittings']]) {
      assert.equal(portalPart(byStage, stage, content).id, id, `${stage}`);
      assert.equal(portalPart(scraps, stage, content).id, 'scraps', `${stage}`);
      // A piece of the stage's part, or now and then rarer, never below it.
      const base = content.partsById[id].rarity;
      const odds = portalPieceOdds(byStage, stage, content);
      assert.ok(Math.abs(pieces(odds) - 1) < 1e-9, `${stage}`);
      assert.ok(Object.keys(odds).every((rarity) => rarityIndex(rarity) >= rarityIndex(base)), `${stage}: ${JSON.stringify(odds)}`);
      assert.ok(Object.values(odds).every((share) => share <= odds[base]), `${stage}: ${JSON.stringify(odds)}`);
    }
    // Legendary or rarer (bursztyn, krwawnik, gwiezdny odprysk): one piece
    // in forty from stage 300, one in four hundred from 150; with ścinki
    // alone one in four thousand on every stage from 101 on; half as often
    // again since 25.12.2026 (rarer).
    const oftener = 1 + rules.rarer;
    assert.ok(Math.abs(top(portalPieceOdds(byStage, 300, content)) - 0.025 * oftener) < 1e-9);
    assert.ok(Math.abs(top(portalPieceOdds(byStage, 150, content)) - 0.0025 * oftener) < 1e-9);
    const before = portalPieceOdds(scraps, 101, content);
    assert.ok(Math.abs(top(before) - 0.00025 * oftener) < 1e-9);
    for (const stage of [150, 300, rules.maxStage]) {
      const odds = portalPieceOdds(scraps, stage, content);
      assert.deepEqual(Object.keys(odds), Object.keys(before), `${stage}`);
      for (const [rarity, share] of Object.entries(before)) assert.ok(Math.abs(odds[rarity] - share) < 1e-12, `${stage} ${rarity}`);
    }
    // The loot draws them: as many pieces as portalAmount says, of the
    // stage's part or rarer, the part itself the commonest.
    for (const stage of [149, 150, 300]) {
      const base = portalPart(byStage, stage, content);
      let own = 0;
      let all = 0;
      for (let n = 0; n < 40; n++) {
        const loot = portalLoot(byStage, stage, false, createRng(`czesci${stage}:${n}`), content);
        assert.equal(pieces(loot.parts), portalAmount(byStage, stage, false, content), `${stage}`);
        for (const [id, count] of Object.entries(loot.parts)) {
          assert.ok(rarityIndex(content.partsById[id].rarity) >= rarityIndex(base.rarity), `${stage}: ${id}`);
          if (id === base.id) own += count;
          all += count;
        }
      }
      assert.ok(own > all / 2, `${stage}: ${own} of ${all}`);
    }
  });

  test('1452 A: the Portal Materiałów pays at least one more piece every piecesEvery (100) stages: stages 1–99 as before, two on 100–199, three on 200–299, up to six on stage 500; without piecesEvery one piece on every stage, as before', () => {
    const { piecesEvery, ...plain } = portal('materials');
    const every = { ...plain, piecesEvery: 100 };
    // Twice as many since 25.12.2026 (lootMultiplier).
    const twice = rules.lootMultiplier;
    // 45 minutes of an exploration leave fewer than one and a half pieces of
    // materials on every stage, so without it a sweep paid one piece from
    // stage 1 to 500.
    for (let stage = 1; stage <= rules.maxStage; stage++) {
      assert.equal(portalAmount(plain, stage, false, content), twice, `${stage}`);
      assert.equal(portalAmount(every, stage, false, content), twice * (1 + Math.floor(stage / 100)), `${stage}`);
    }
    for (const [stage, least] of [[1, 1], [99, 1], [100, 2], [199, 2], [200, 3], [263, 3], [300, 4], [400, 5], [499, 5], [500, 6]]) {
      assert.equal(portalAmount(every, stage, false, content), twice * Math.max(least, Math.round(portalExpected(stage, content).materials)), `${stage}`);
      // A first win pays as a sweep, whatever the class level, and the loot
      // as many pieces.
      assert.equal(portalAmount(every, stage, true, content, 279), portalAmount(every, stage, false, content), `${stage}`);
      assert.equal(pieces(portalLoot(every, stage, false, createRng(`sztuki${stage}`), content).materials), twice * least, `${stage}`);
    }
    // The other portals have no piecesEvery: theirs as before.
    for (const one of rules.portals.filter((candidate) => candidate.id !== 'materials')) assert.equal(one.piecesEvery, undefined, one.id);
  });
});

describe('an entry\'s fight', () => {
  const character = newCharacter('warrior', { level: 30, classLevel: 30 });
  const fight = (stage, seed, portalId = 'gold', first = false, who = character) => portalFight({ character: who, equipped: [], name: 'Wędrowiec', portalId, stage, first, seed }, content);

  test('a win brings only its loot: no XP, no items, and the same seed the same fight', () => {
    let won = null;
    for (let i = 0; i < 10 && !won?.portal.won; i++) won = fight(2, `w${i}`);
    assert.equal(won.portal.won, true);
    assert.equal(won.xp, 0);
    assert.deepEqual(won.items, []);
    assert.deepEqual([won.materials, won.parts, won.resources], [{}, {}, {}]);
    assert.equal(won.gold, portalAmount(portal('gold'), 2, false, content));
    assert.equal(won.fights.length, 1);
    assert.deepEqual(fight(2, 'same'), fight(2, 'same'));
    let wood = null;
    for (let i = 0; i < 10 && !wood?.portal.won; i++) wood = fight(2, `d${i}`, 'wood', true);
    assert.equal(wood.portal.won, true);
    assert.equal(wood.gold, 0);
    assert.deepEqual(wood.resources, { wood: portalAmount(portal('wood'), 2, true, content) });
    assert.equal(wood.portal.first, true);
    assert.match(wood.portal.loot, /^drewno \+\d+$/);
  });

  test('a stage starts in the portals\' own words and a lost one leads the character out with nothing', () => {
    const starts = rules.texts.fightStart.map((line) => line.split('{enemies}')[0]);
    const first = fight(3, 'a');
    assert.ok(starts.some((start) => first.entries[0].text.startsWith(start)), first.entries[0].text);
    const weak = newCharacter('mage', { level: 60, classLevel: 50 });
    const lost = fight(60, 'd', 'gold', true, weak);
    if (!lost.portal.won) {
      assert.match(lost.entries[0].text, /z portalu: Wędrowiec\./);
      assert.equal(lost.gold, 0);
      assert.deepEqual(lost.resources, {});
      assert.equal(lost.portal.first, false);
    }
  });

  test('companions fight beside the character and gain nothing', () => {
    const companion = { id: 'c1', name: 'Bratomir', classId: 'warrior', level: 30, gear: [], traits: [], skills: [], relation: 0 };
    let fought = null;
    try {
      fought = portalFight({ character, equipped: [], name: 'Wędrowiec', portalId: 'gold', stage: 5, seed: 'c', companions: [companion] }, content);
    } catch (error) {
      assert.fail(`a companion breaks the fight: ${error.message}`);
    }
    assert.equal(fought.fights[0].allies.length, 2);
    assert.deepEqual(fought.portal.companions, ['Bratomir']);
    assert.equal(fought.xp, 0);
  });

  test('a few stages at one tap: the last fight, the loot of every stage won, and the series in words', () => {
    const texts = rules.series.texts;
    assert.deepEqual(
      rules.series.options.map((one) => [one.id, one.count ?? null, one.label]),
      [
        ['five', 5, '×5'],
        ['ten', 10, '×10'],
        ['max', null, 'Do oporu'],
      ],
    );
    // A hunt as portalFight returns it, of a fight won or lost on a stage.
    const hunt = (stage, won) => ({
      portal: { stage, won, loot: won ? `${stage} złota` : '' },
      gold: won ? stage : 0,
      resources: {},
      materials: {},
      parts: {},
      fights: [{ stage }],
      entries: [{ t: 0, type: 'fight', fight: 0, text: `Walka ${stage}.` }],
    });
    // Five won of five, the next open: all their gold, the last fight played.
    const five = portalSeries([11, 12, 13, 14, 15].map((stage) => hunt(stage, true)), { best: 10, level: 30 }, content);
    assert.deepEqual([five.from, five.to, five.won, five.highest, five.next], [11, 15, 5, 15, 16]);
    assert.equal(five.result, 'Stopnie 11–15 pokonane.');
    assert.equal(five.stop, '5 walk za Tobą. Dalej czeka stopień 16.');
    assert.equal(five.range, 'stopnie 11–15');
    assert.equal(five.chip, '5 pokonanych');
    assert.equal(five.loot, `${11 + 12 + 13 + 14 + 15} złota`);
    assert.equal(five.hunt.gold, 11 + 12 + 13 + 14 + 15);
    assert.deepEqual(five.hunt.fights, [{ stage: 15 }]);
    assert.deepEqual(
      five.hunt.entries.map((entry) => entry.text),
      [11, 12, 13, 14, 15].map((stage) => `Stopień ${stage}. Walka ${stage}.`),
    );
    // Only the last fight's lines name the fight the report plays.
    assert.deepEqual(
      five.hunt.entries.map((entry) => entry.fight),
      [undefined, undefined, undefined, undefined, 0],
    );
    assert.equal(say(texts, 'stopCount', 0, { fights: 2, stage: 3 }), '2 walki za Tobą. Dalej czeka stopień 3.');
    // Lost on the third: the two before won, the third still open.
    const lost = portalSeries([hunt(21, true), hunt(22, true), hunt(23, false)], { best: 20, level: 40 }, content);
    assert.deepEqual([lost.won, lost.highest, lost.next, lost.hunt.gold], [2, 22, 23, 21 + 22]);
    assert.equal(lost.result, 'Stopnie 21–22 pokonane.');
    assert.equal(lost.stop, 'Stopień 23: porażka.');
    assert.equal(lost.range, 'stopnie 21–23');
    // Lost on the first: nothing won.
    const none = portalSeries([hunt(7, false)], { best: 6, level: 40 }, content);
    assert.deepEqual([none.won, none.highest, none.loot, none.hunt.gold], [0, 6, '', 0]);
    assert.equal(none.result, 'Żaden stopień nie został pokonany.');
    assert.equal(none.range, 'stopień 7');
    assert.equal(none.chip, '0 pokonanych');
    // Up to the character's level, and up to the portals' last stage.
    const top = portalSeries([hunt(33, true)], { best: 32, level: 33 }, content);
    assert.deepEqual([top.result, top.stop, top.next], ['Stopień 33 pokonany.', 'Dalej otworzy się na poziomie postaci 34.', null]);
    const last = portalSeries([hunt(rules.maxStage - 1, true), hunt(rules.maxStage, true)], { best: rules.maxStage - 2, level: rules.maxStage }, content);
    assert.equal(last.stop, 'To ostatni stopień tego portalu. Kolejne stopnie przyjdą później.');
    // The sums a series brings, written as the page writes its numbers.
    assert.equal(portalLootText({ gold: 16834, resources: { wood: 12345 }, materials: {}, parts: { scraps: 1500 } }, content), '16\u00a0834 złota, drewno +12\u00a0345, ścinki ×1500');
  });

  test('the higher the stage, the stronger the creatures', () => {
    const hp = (stage) => {
      const enemies = fight(stage, 'h').fights[0].enemiesView;
      return enemies.reduce((sum, enemy) => sum + enemy.maxHp, 0) / enemies.length;
    };
    assert.ok(hp(20) > hp(10), `${hp(20)} vs ${hp(10)}`);
    assert.ok(hp(40) > hp(20), `${hp(40)} vs ${hp(20)}`);
  });
});

describe('the Portale through the API', () => {
  const { call, db, signUp } = useServer();
  let cookie = null;
  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const as = (method, path, body) => call(method, path, { cookie, body });
  const enter = (id) => as('POST', '/api/portals/enter', { portal: id });
  const sweep = (id) => as('POST', '/api/portals/sweep', { portal: id });
  const row = async () => (await db()).prepare('SELECT gold, resources, materials, parts, xp, level, met, quests, hp, hp_at, portals FROM characters').first();
  const view = async () => (await as('GET', '/api/portals')).data.portals;
  // A fight won, tried a few times: a level 5 warrior wins the first stages.
  async function win(id) {
    let entered = null;
    for (let i = 0; i < 8 && !entered?.data.report?.portal.won; i++) entered = await enter(id);
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    assert.equal(entered.data.report.portal.won, true, 'the stage is won');
    return entered;
  }

  beforeEach(async () => {
    ({ cookie } = await signUp('wedrowiec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Wędrowiec', classId: 'warrior', appearance: 'female' } });
    await set('level = 5');
  });

  test('the portals open at character level 3', async () => {
    await set('level = 2');
    const locked = await as('GET', '/api/portals');
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'locked');
    assert.equal((await enter('gold')).data.error.code, 'locked');
    assert.equal((await sweep('gold')).data.error.code, 'locked');
  });

  test('a fight is for the next stage, as often as the player likes, with its report at once; its first win pays double and opens the next', async () => {
    const portals = await view();
    assert.equal(portals.sweepsPerDay, rules.sweeps.perDay);
    // The minutes of an exploration a win is worth, for the page's rules.
    assert.deepEqual([portals.lootMinutes, portals.pieceMinutes], [70, 90]);
    assert.deepEqual(
      portals.portals.map((one) => [one.id, one.best, one.next, one.sweepsLeft]),
      rules.portals.map((one) => [one.id, 0, 1, 0]),
    );
    assert.equal((await enter('none')).data.error.code, 'invalid_portal');
    const before = await row();
    const items = async () => (await (await db()).prepare('SELECT COUNT(*) AS count FROM items').first()).count;
    const itemsBefore = await items();
    const entered = await win('gold');
    const { report } = entered.data;
    assert.equal(report.kind, 'portal');
    assert.equal(report.portal.stage, 1);
    assert.equal(report.portal.first, true);
    assert.equal(report.fights.length, 1);
    assert.equal(report.summary.xp, 0);
    const gold = entered.data.portals.portals.find((one) => one.id === 'gold');
    assert.deepEqual([gold.best, gold.next, gold.sweepsLeft], [1, 2, rules.sweeps.perDay]);
    assert.equal(await items(), itemsBefore);
    // The first win doubled; the creatures fought are in the Bestiariusz;
    // nothing else changed.
    const after = await row();
    assert.equal(after.gold - before.gold, portalAmount(portal('gold'), 1, true, content));
    const met = JSON.parse(after.met);
    assert.ok(report.fights[0].enemies.every((enemy) => met.includes(enemy.monsterId)));
    for (const key of ['xp', 'level', 'quests', 'hp', 'hp_at', 'resources', 'materials', 'parts']) assert.deepEqual(after[key], before[key], key);
    // Far more fights than any daily number, every one for the next stage
    // (won or lost: a character of level 60 at stages it may not beat).
    await set('level = 60');
    for (let i = 0; i < 25; i++) assert.equal((await enter('stone')).status, 200, `fight ${i}`);
    const journal = (await as('GET', '/api/reports')).data.reports;
    assert.equal(journal[0].kind, 'portal');
  });

  test('the report of a stage won names the next stage open, and none at the character\'s level (the next fight at the top of the report)', async () => {
    const entered = await win('gold');
    assert.equal(entered.data.report.portal.stage, 1);
    assert.equal(entered.data.report.portal.next, 2);
    const stored = (await as('GET', `/api/reports/${entered.data.report.id}`)).data.report;
    assert.equal(stored.portal.next, 2);
    // A fight at the character's level (5): won, stage 6 waits for level 6;
    // lost, stage 5 stays the next. Either way, whatever the fight's luck.
    await set('portals = ?', JSON.stringify({ best: { wood: 4 } }));
    const last = await enter('wood');
    assert.equal(last.status, 200, JSON.stringify(last.data).slice(0, 300));
    assert.equal(last.data.report.portal.stage, 5);
    assert.equal(last.data.report.portal.next, last.data.report.portal.won ? null : 5);
  });

  test('never above the character\'s level', async () => {
    await set('portals = ?', JSON.stringify({ best: { stone: 5 } }));
    const stone = (await view()).portals.find((one) => one.id === 'stone');
    assert.equal(stone.next, null);
    assert.equal((await enter('stone')).data.error.code, 'level');
  });

  test('a sweep pays the highest stage won at once, ten times a day in each portal, and comes back from midnight', async () => {
    assert.equal((await sweep('gold')).data.error.code, 'no_stage');
    await set('portals = ?', JSON.stringify({ best: { gold: 4, wood: 3, materials: 5, parts: 2 } }));
    const before = await row();
    const first = await sweep('gold');
    assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 300));
    assert.equal(first.data.sweep.stage, 4);
    assert.match(first.data.sweep.text, /^Stopień 4 wyczyszczony/);
    assert.equal((await row()).gold - before.gold, portalAmount(portal('gold'), 4, false, content));
    for (let i = 1; i < rules.sweeps.perDay; i++) assert.equal((await sweep('gold')).status, 200);
    assert.equal((await sweep('gold')).data.error.code, 'no_sweeps');
    assert.equal((await view()).portals.find((one) => one.id === 'gold').sweepsLeft, 0);
    // Each portal has its own.
    for (const id of ['wood', 'materials', 'parts']) assert.equal((await sweep(id)).status, 200, id);
    const after = await row();
    const grew = (column) => {
      const old = JSON.parse(before[column]);
      const now = JSON.parse(after[column]);
      return Object.keys(now).reduce((sum, key) => sum + now[key] - (old[key] ?? 0), 0);
    };
    assert.equal(grew('resources'), portalAmount(portal('wood'), 3, false, content));
    assert.equal(grew('materials'), portalAmount(portal('materials'), 5, false, content));
    assert.equal(grew('parts'), portalAmount(portal('parts'), 2, false, content));
    // A new day, new sweeps.
    const stored = JSON.parse(after.portals);
    await set('portals = ?', JSON.stringify({ ...stored, day: '2020-01-01' }));
    assert.equal((await sweep('gold')).status, 200);
  });

  test('at a high class level the page shows what a sweep pays, the Portal Części with the part of each stage, and a sweep pays just that (1450–1452)', async () => {
    // Of level 300 and class level 279: the next fights on stages 264 and
    // 300, the sweeps on 263 and 299.
    await set('level = 300, class_level = 279, portals = ?', JSON.stringify({ best: { gold: 263, materials: 263, parts: 299 } }));
    const portals = (await view()).portals;
    const of = (id) => portals.find((one) => one.id === id);
    assert.deepEqual(
      [of('gold').sweepLoot, of('gold').nextLoot, of('materials').sweepLoot, of('parts').sweepLoot, of('parts').nextLoot],
      [portalAmount(portal('gold'), 263, false, content, 279), portalAmount(portal('gold'), 264, true, content, 279), portalAmount(portal('materials'), 263, false, content, 279), portalAmount(portal('parts'), 299, false, content, 279), portalAmount(portal('parts'), 300, true, content, 279)],
    );
    // The part names the stages pay (1451 A: rzemienie on 299, okucia from
    // 300), none for the other portals.
    assert.deepEqual([of('parts').sweepPart, of('parts').nextPart], [portalPart(portal('parts'), 299, content).name, portalPart(portal('parts'), 300, content).name]);
    assert.deepEqual([of('gold').sweepPart, of('gold').nextPart, of('materials').sweepPart, of('wood').nextPart], [null, null, null, null]);
    // A page still open from before 1451 A names one part for the whole
    // portal: it gets the next fight's.
    assert.deepEqual([of('parts').part, of('gold').part], [of('parts').nextPart, null]);
    // As the data holds it: the whole gold (1450 A), three pieces of
    // materials on stage 263 (1452 A), twice (25.12.2026).
    assert.equal(of('gold').sweepLoot, portalAmount(portal('gold'), 263, false, content));
    if (portal('materials').piecesEvery === 100) assert.equal(of('materials').sweepLoot, 3 * rules.lootMultiplier);
    const before = await row();
    for (const id of ['gold', 'materials', 'parts']) assert.equal((await sweep(id)).status, 200, id);
    const after = await row();
    const grew = (column) => {
      const old = JSON.parse(before[column]);
      const now = JSON.parse(after[column]);
      return Object.keys(now).reduce((sum, key) => sum + now[key] - (old[key] ?? 0), 0);
    };
    assert.deepEqual([after.gold - before.gold, grew('materials'), grew('parts')], [of('gold').sweepLoot, of('materials').sweepLoot, of('parts').sweepLoot]);
    // The parts of the sweep's part or rarer.
    const base = portalPart(portal('parts'), 299, content);
    const old = JSON.parse(before.parts);
    for (const [id, count] of Object.entries(JSON.parse(after.parts))) if (count > (old[id] ?? 0)) assert.ok(rarityIndex(content.partsById[id].rarity) >= rarityIndex(base.rarity), id);
  });

  test('"Wyczyść wszystkie" uses every sweep left today in every portal with a stage won, at once, and then says there is nothing left', async () => {
    const sweepAll = () => as('POST', '/api/portals/sweep-all');
    assert.equal((await sweepAll()).data.error.code, 'no_sweeps');
    await set('portals = ?', JSON.stringify({ best: { gold: 4, wood: 3, materials: 5 } }));
    // Two of the gold portal's sweeps used before.
    for (let i = 0; i < 2; i++) assert.equal((await sweep('gold')).status, 200);
    const before = await row();
    const all = await sweepAll();
    assert.equal(all.status, 200, JSON.stringify(all.data).slice(0, 300));
    assert.deepEqual(
      all.data.sweep.swept.map((one) => [one.portal, one.stage, one.count]),
      [
        ['gold', 4, rules.sweeps.perDay - 2],
        ['wood', 3, rules.sweeps.perDay],
        ['materials', 5, rules.sweeps.perDay],
      ],
    );
    assert.match(all.data.sweep.text, /^Wyczyszczone portale: Portal Złota ×8: \d+ złota; Portal Drewna ×10: drewno \+\d+; Portal Materiałów ×10: .+\.$/);
    const after = await row();
    assert.equal(after.gold - before.gold, (rules.sweeps.perDay - 2) * portalAmount(portal('gold'), 4, false, content));
    const grew = (column) => {
      const old = JSON.parse(before[column]);
      const now = JSON.parse(after[column]);
      return Object.keys(now).reduce((sum, key) => sum + now[key] - (old[key] ?? 0), 0);
    };
    assert.equal(grew('resources'), rules.sweeps.perDay * portalAmount(portal('wood'), 3, false, content));
    assert.equal(grew('materials'), rules.sweeps.perDay * portalAmount(portal('materials'), 5, false, content));
    assert.ok(all.data.portals.portals.every((one) => one.sweepsLeft === 0));
    assert.equal((await sweepAll()).data.error.code, 'no_sweeps');
    assert.equal((await sweep('wood')).data.error.code, 'no_sweeps');
  });

  // Since there are ten a day in each portal (the author, 25.12.2026).
  test('×N clears a portal of every sweep left there today at once, for the loot of as many single ones, and leaves the other portals theirs', async () => {
    await set('portals = ?', JSON.stringify({ best: { gold: 4, wood: 3 } }));
    assert.equal((await sweep('gold')).status, 200);
    const before = await row();
    const many = await as('POST', '/api/portals/sweep', { portal: 'gold', all: true });
    assert.equal(many.status, 200, JSON.stringify(many.data).slice(0, 300));
    const left = rules.sweeps.perDay - 1;
    const paid = left * portalAmount(portal('gold'), 4, false, content);
    assert.deepEqual([many.data.sweep.portal, many.data.sweep.stage, many.data.sweep.count], ['gold', 4, left]);
    assert.equal(many.data.sweep.text, `Stopień 4 wyczyszczony ${left} razy. Łup: ${new Intl.NumberFormat('pl-PL').format(paid)} złota.`);
    assert.equal((await row()).gold - before.gold, paid);
    const of = (id) => many.data.portals.portals.find((one) => one.id === id);
    assert.deepEqual([of('gold').sweepsLeft, of('wood').sweepsLeft], [0, rules.sweeps.perDay]);
    assert.equal((await as('POST', '/api/portals/sweep', { portal: 'gold', all: true })).data.error.code, 'no_sweeps');
    // The one left of a portal goes as a single sweep.
    for (let i = 0; i < rules.sweeps.perDay - 1; i++) assert.equal((await sweep('wood')).status, 200);
    const last = await as('POST', '/api/portals/sweep', { portal: 'wood', all: true });
    assert.deepEqual([last.status, last.data.sweep.count], [200, 1]);
    assert.match(last.data.sweep.text, /^Stopień 3 wyczyszczony\. Łup: drewno \+\d+\.$/);
  });

  test('in also during an exploration and before its report is claimed (732 A), and the report claimed after', async () => {
    assert.equal((await as('POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    assert.equal((await enter('gold')).status, 200);
    await (await db()).prepare('UPDATE activities SET started_at = started_at - 300000, ends_at = ends_at - 300000').run();
    assert.equal((await enter('materials')).status, 200);
    await set('portals = ?', JSON.stringify({ best: { parts: 1 } }));
    assert.equal((await sweep('parts')).status, 200);
    let claimed = await as('POST', '/api/hunts/claim');
    if (claimed.data.event) claimed = await as('POST', '/api/hunts/claim', { choice: claimed.data.event.options[0].id });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
  });

  test('the Dziennik keeps the portals\' reports apart: a new one pushes out only the oldest of its own kind', async () => {
    const { reports: kept, portalReports } = content.balance.journal;
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const insert = database.prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)');
    await database.batch([
      ...Array.from({ length: kept }, (_, index) => insert.bind(id, `old-hunt-${index}`, 'hunt', index, '{}', '{}')),
      ...Array.from({ length: portalReports }, (_, index) => insert.bind(id, `old-portal-${index}`, 'portal', index, '{}', '{}')),
    ]);
    const kinds = async () => Object.fromEntries((await database.prepare('SELECT kind, COUNT(*) AS count FROM reports GROUP BY kind').all()).results.map((one) => [one.kind, one.count]));
    const stays = async (key) => Boolean(await database.prepare('SELECT 1 AS found FROM reports WHERE activity_key = ?').bind(key).first());
    assert.equal((await enter('gold')).status, 200);
    assert.deepEqual(await kinds(), { hunt: kept, portal: portalReports });
    assert.equal(await stays('old-portal-0'), false);
    assert.equal(await stays('old-portal-1'), true);
    assert.equal(await stays('old-hunt-0'), true);
    assert.equal((await as('GET', '/api/reports')).data.reports.length, kept + portalReports);
  });

  // A few stages at one tap (a player's idea, the author: „mądre pomysły”,
  // 19.11.2026): ×5, ×10 and "Do oporu", each fight as a single entry.
  const series = (id, kind, from, extra = {}) => as('POST', '/api/portals/enter', { portal: id, series: kind, from, ...extra });
  // A warrior far stronger than the stages it fights: it wins every one of
  // them, whatever the seeds (in 2000 fights on each of stages 1–20, with at
  // least 91% of its HP left).
  const strong = () => set('level = 20, class_level = 20, points = ?', JSON.stringify({ strength: 400, vitality: 400, endurance: 200, dexterity: 100 }));
  const reportCount = async () => (await (await db()).prepare("SELECT COUNT(*) AS count FROM reports WHERE kind = 'portal'").first()).count;
  const goldOf = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => portalAmount(portal('gold'), from + index, true, content)).reduce((sum, one) => sum + one, 0);

  test('×5 fights five stages one after another at one tap, with one report for all: the last fight, the loot of each first win, the stages won and the next one open', async () => {
    await strong();
    const before = await row();
    const fought = await series('gold', 'five', 1);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { report } = fought.data;
    assert.equal(report.kind, 'portal');
    assert.equal(report.result, 'success');
    assert.equal(report.resultText, 'Stopnie 1–5 pokonane.');
    assert.deepEqual(report.portal.series, { id: 'five', from: 1, to: 5, won: 5, range: 'stopnie 1–5', loot: `${goldOf(1, 5)} złota`, stop: '5 walk za Tobą. Dalej czeka stopień 6.' });
    // The last fight as a single entry's report shows it, the next stage open.
    assert.deepEqual([report.portal.stage, report.portal.won, report.portal.next, report.fights.length], [5, true, 6, 1]);
    assert.ok(report.fights[0].events.length > 0);
    assert.equal(report.portal.loot, `${portalAmount(portal('gold'), 5, true, content)} złota`);
    assert.deepEqual(
      report.entries.map((entry) => entry.text.split('. ')[0]),
      [1, 2, 3, 4, 5].map((stage) => `Stopień ${stage}`),
    );
    // One report, the loot of the five first wins, the creatures met, the
    // stage won; nothing else.
    assert.equal(await reportCount(), 1);
    const after = await row();
    assert.equal(after.gold - before.gold, goldOf(1, 5));
    assert.equal(report.summary.gold, goldOf(1, 5));
    assert.equal(JSON.parse(after.portals).best.gold, 5);
    const met = JSON.parse(after.met);
    assert.ok(report.fights[0].enemies.every((enemy) => met.includes(enemy.monsterId)));
    for (const key of ['xp', 'level', 'quests', 'hp', 'hp_at', 'resources', 'materials', 'parts']) assert.deepEqual(after[key], before[key], key);
    // The Dziennik: the stages fought and how many were won.
    const [listed] = (await as('GET', '/api/reports')).data.reports;
    assert.deepEqual([listed.result, listed.portal.loot, listed.portal.series], ['success', `${goldOf(1, 5)} złota`, { range: 'stopnie 1–5', chip: '5 pokonanych' }]);
    const gold = fought.data.portals.portals.find((one) => one.id === 'gold');
    assert.deepEqual([gold.best, gold.next], [5, 6]);
    // A resource's portal pays its resource, each stage's first win.
    const wood = await series('wood', 'five', 1);
    assert.equal(wood.status, 200);
    const pieces = [1, 2, 3, 4, 5].reduce((sum, stage) => sum + portalAmount(portal('wood'), stage, true, content), 0);
    assert.equal(JSON.parse((await row()).resources).wood - (JSON.parse(before.resources).wood ?? 0), pieces);
    assert.equal(await reportCount(), 2);
  });

  test('a series stops at its first loss: the stages won before it pay, the stage lost stays the next', async () => {
    // Of level 100 with nothing spent: the first ten stages it wins, and it
    // loses long before the hundredth, so "Do oporu" stops on a loss. (Of
    // level 300 until 22.12.2026: since the level itself gives HP, such a one
    // loses only later.)
    await set('level = 100');
    const before = await row();
    const fought = await series('gold', 'max', 1);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { report } = fought.data;
    const lost = report.portal.series.to;
    assert.ok(lost > 10 && lost < 100, `lost on stage ${lost}`);
    assert.equal(report.portal.won, false);
    assert.equal(report.portal.stage, lost);
    assert.equal(report.portal.next, lost);
    assert.deepEqual([report.portal.series.from, report.portal.series.won], [1, lost - 1]);
    assert.equal(report.resultText, `Stopnie 1–${lost - 1} pokonane.`);
    assert.equal(report.portal.series.stop, `Stopień ${lost}: porażka.`);
    assert.equal(report.entries.length, lost);
    assert.equal(report.fights[0].won, false);
    const after = await row();
    assert.equal(after.gold - before.gold, goldOf(1, lost - 1));
    assert.equal(JSON.parse(after.portals).best.gold, lost - 1);
    assert.equal(await reportCount(), 1);
    // The next tap starts from the stage lost.
    assert.equal((await series('gold', 'five', lost - 1)).data.error.code, 'stale_stage');
  });

  test('a series at a high class level pays each stage\'s first win as the page shows it (1450 A: whole; since 0.8.7, #456, at every class level)', async () => {
    // Of class level 279, far stronger than stages 1–5 even with their
    // creatures three times as strong from class level 250 (the myth game).
    await set('level = 300, class_level = 279, points = ?', JSON.stringify({ strength: 4000, vitality: 4000, endurance: 2000, dexterity: 1000 }));
    assert.equal((await view()).portals.find((one) => one.id === 'gold').nextLoot, portalAmount(portal('gold'), 1, true, content, 279));
    const before = await row();
    const fought = await series('gold', 'five', 1);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    assert.equal(fought.data.report.portal.series.won, 5);
    const paid = [1, 2, 3, 4, 5].reduce((sum, stage) => sum + portalAmount(portal('gold'), stage, true, content, 279), 0);
    assert.equal((await row()).gold - before.gold, paid);
    assert.equal(fought.data.report.portal.series.loot, `${paid} złota`);
    assert.equal(paid, goldOf(1, 5));
  });

  test('"Do oporu" goes up to the character\'s level, ×10 too when fewer are open; then nothing is left to fight', async () => {
    await strong();
    await set('portals = ?', JSON.stringify({ best: { gold: 10, stone: 15 } }));
    const fought = await series('gold', 'max', 11);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { report } = fought.data;
    assert.deepEqual([report.portal.series.from, report.portal.series.to, report.portal.series.won], [11, 20, 10]);
    assert.equal(report.portal.series.stop, 'Dalej otworzy się na poziomie postaci 21.');
    assert.equal(report.portal.next, null);
    assert.equal(JSON.parse((await row()).portals).best.gold, 20);
    // ×10 with five stages open fights those five.
    const ten = await series('stone', 'ten', 16);
    assert.equal(ten.status, 200);
    assert.deepEqual([ten.data.report.portal.series.from, ten.data.report.portal.series.to, ten.data.report.portal.series.stop], [16, 20, 'Dalej otworzy się na poziomie postaci 21.']);
    assert.equal((await series('gold', 'max', 21)).data.error.code, 'level');
    assert.equal((await enter('gold')).data.error.code, 'level');
    assert.equal(await reportCount(), 2);
  });

  test('"Do oporu" in the Portal Materiałów from stage 1 at a high level: every kind of material of the series goes into the stores in one statement', async () => {
    // A player of level 129 on stage 1 (1.12.2026): about 90 kinds of
    // materials, three bound values a kind, went past D1's 100 in a
    // statement, a server error at every tap. Since #295 a series brings at
    // most the seven rarities of the one universal material. A stack the
    // character had stays, the series' counts added to it.
    await set('level = 129, class_level = 129, points = ?, materials = ?', JSON.stringify({ strength: 4000, vitality: 4000, endurance: 2000, dexterity: 1000 }), JSON.stringify({ 'material:divine': 5 }));
    const fought = await series('materials', 'max', 1);
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const { series: run } = fought.data.report.portal;
    const materials = JSON.parse((await row()).materials);
    const kinds = Object.keys(materials).filter((key) => key !== 'material:divine');
    assert.ok(kinds.length >= 3, `${kinds.length} kinds of materials from stages ${run.from}–${run.to}`);
    assert.ok(kinds.every((key) => key.startsWith(`${content.materials[0].id}:`)), kinds.join(', '));
    assert.ok(materials['material:divine'] >= 5);
    assert.ok(kinds.every((key) => materials[key] > 0));
    assert.equal(JSON.parse((await row()).portals).best.materials, run.won);
  });

  test('a stale or a double tap fights nothing: the stage the page saw must still be the next', async () => {
    await strong();
    await set('portals = ?', JSON.stringify({ best: { gold: 3 } }));
    const before = await row();
    // A page left open while the portal moved on.
    const stale = await series('gold', 'ten', 2);
    assert.equal(stale.status, 409);
    assert.equal(stale.data.error.code, 'stale_stage');
    assert.equal(stale.data.error.message, 'Portal zmienił się w międzyczasie. Spróbuj jeszcze raz.');
    assert.deepEqual(await row(), before);
    assert.equal(await reportCount(), 0);
    // Two taps at once: one series, the other refused.
    const both = await Promise.all([series('gold', 'five', 4), series('gold', 'five', 4)]);
    assert.deepEqual(both.map((one) => one.status).sort(), [200, 409], JSON.stringify(both.map((one) => one.data.error)));
    assert.ok(['character_changed', 'stale_stage'].includes(both.find((one) => one.status === 409).data.error.code));
    const after = await row();
    assert.equal(after.gold - before.gold, goldOf(4, 8));
    assert.equal(JSON.parse(after.portals).best.gold, 8);
    assert.equal(await reportCount(), 1);
    // The same tap once more, after the first came back.
    assert.equal((await series('gold', 'five', 4)).data.error.code, 'stale_stage');
    assert.equal((await row()).gold, after.gold);
    // A series the game has not got.
    const unknown = await series('gold', 'twenty', 9);
    assert.equal(unknown.status, 400);
    assert.equal(unknown.data.error.code, 'invalid_series');
  });
});
