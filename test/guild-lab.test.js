// The Laboratorium Gildii (src/engine/guild-laboratory.js, src/server/guild-lab.js;
// the author's 1349 A, 1354, 1387.2 and 1390), where the Gildia is a board
// (GUILD_BOARD): eight technologies, four of them the Siedziba's buildings
// under new names by the same ids, so a guild's buildings show as its
// technologies at their levels the moment the board is on (the same rows,
// the same costs to the 10th level: nothing to migrate, nothing lost);
// levels to the 30th, each from the 11th 35% dearer and half the bonus; the
// Tropienie's second bonus, rarer materials; donations as the Siedziba's,
// the Kronika's line of a new level, the leaders' marks; and each
// technology's effect where the game applies it: XP, gold, rarer items and
// materials and class XP on explorations, the Kowadło's price (never past
// the half), the professions' work sooner (and a work stopped at its own
// pace), and the camp's resources at their collection. Off, the Siedziba
// gives what it gave.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  applyHunt,
  createRng,
  guildAnvilDiscount,
  huntReport,
  itemUpgradeCost,
  keeperLine,
  laboratoryBonusAt,
  laboratoryBonuses,
  laboratoryCostTo,
  laboratoryEffect,
  laboratoryHuntBonus,
  laboratoryLevelCost,
  laboratoryLevels,
  laboratoryLine,
  laboratoryMaterialsAt,
  laboratoryMemberCap,
  laboratoryProgress,
  laboratoryTechnologies,
  laboratoryTechnology,
  materialDrops,
  seatCostTo,
  seatLevelCost,
  seatProgress,
  simulateHunt,
  technologyCostTo,
  technologyLevelCost,
  technologyMaxLevel,
  workElapsed,
  workSpan,
} from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content, easyCreatures } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.laboratory;
const HOUR = 3600000;
const technology = (id) => laboratoryTechnology(id, content);
// The creatures as weak as outside the trips, as in guild-seat.test.js.
const calm = easyCreatures(content);

describe('the Laboratorium Gildii in the engine', () => {
  test("eight technologies: the Siedziba's four by their ids, with their rules, and four new ones", () => {
    assert.deepEqual(
      laboratoryTechnologies(content).map((one) => [one.id, one.name, one.resource, one.bonus, one.perLevel, one.art]),
      [
        ['guild-banner', 'Taktyka', 'wood', 'xp', 0.01, 'tactics'],
        ['guild-treasury', 'Kupiectwo', 'stone', 'gold', 0.01, 'commerce'],
        ['guild-forge', 'Kowalstwo', 'iron-ore', 'anvil', 0.02, 'smithing'],
        ['scouts-house', 'Tropienie', 'wood', 'rarity', 0.02, 'tracking'],
        ['mechanics', 'Mechanika', 'iron-ore', 'work', 0.01, 'mechanics'],
        ['economy', 'Gospodarka', 'wood', 'camp', 0.01, 'economy'],
        ['training', 'Szkolenie', 'stone', 'class-xp', 0.01, 'training'],
        ['recruitment', 'Werbunek', 'stone', 'members', 1, 'recruitment'],
      ],
    );
    for (const building of content.guilds.seat.buildings) assert.equal(technology(building.id).effect, building.effect, building.id);
    assert.equal(technology('nowhere'), null);
    assert.equal(rules.maxLevel, 30);
  });

  test("a level costs the Siedziba's to the 10th, then 35% more for each level past it, to the hundred and the ten", () => {
    for (let level = 1; level <= 10; level += 1) assert.deepEqual(laboratoryLevelCost(level, content), seatLevelCost(level, content), `level ${level}`);
    assert.deepEqual(laboratoryCostTo(10, content), seatCostTo(10, content));
    assert.deepEqual(laboratoryLevelCost(11, content), { gold: 67500, resource: 5400 });
    assert.deepEqual(laboratoryLevelCost(12, content), { gold: 91100, resource: 7290 });
    assert.deepEqual(laboratoryLevelCost(15, content), { gold: Math.round((50000 * 1.35 ** 5) / 100) * 100, resource: Math.round((4000 * 1.35 ** 5) / 10) * 10 });
    // About a million at the 20th, about twenty millions at the 30th (1350 A).
    assert.equal(laboratoryLevelCost(20, content).gold, 1005300);
    assert.equal(laboratoryLevelCost(30, content).gold, 20213700);
  });

  test("the Siedziba's donations make the same levels: a building at its top is a technology at the 10th with the 11th to collect", () => {
    const top = seatCostTo(10, content);
    for (const donated of [undefined, { gold: 8000, resource: 599 }, { gold: 20000, resource: 700 }, { gold: 20500, resource: 1500 }, seatCostTo(7, content)]) {
      const seat = seatProgress(donated, content);
      const lab = laboratoryProgress(donated, content);
      assert.equal(lab.level, seat.level, JSON.stringify(donated));
      assert.deepEqual(lab.next, seat.next, JSON.stringify(donated));
    }
    const full = laboratoryProgress(top, content);
    assert.equal(full.level, 10);
    assert.equal(full.maxLevel, 30);
    assert.deepEqual(full.next, { level: 11, cost: { gold: 67500, resource: 5400 }, collected: { gold: 0, resource: 0 }, surplus: { gold: 0, resource: 0 } });
    assert.deepEqual(full.room, { gold: laboratoryCostTo(30, content).gold - top.gold, resource: laboratoryCostTo(30, content).resource - top.resource });
    // At the 30th nothing more is taken.
    assert.deepEqual(laboratoryProgress(laboratoryCostTo(30, content), content), { level: 30, maxLevel: 30, next: null, room: { gold: 0, resource: 0 } });
    assert.deepEqual(laboratoryLevels({ 'guild-banner': top, mechanics: seatCostTo(2, content) }, content), {
      'guild-banner': 10,
      'guild-treasury': 0,
      'guild-forge': 0,
      'scouts-house': 0,
      mechanics: 2,
      economy: 0,
      training: 0,
      recruitment: 0,
    });
  });

  test('a level gives its bonus to the 10th, then half of it a level; the Tropienie a second bonus from the 11th', () => {
    assert.equal(laboratoryBonusAt(technology('guild-banner'), 10, content), 0.1);
    assert.equal(laboratoryBonusAt(technology('guild-banner'), 14, content), 0.12);
    assert.equal(laboratoryBonusAt(technology('guild-forge'), 30, content), 0.4);
    assert.equal(laboratoryMaterialsAt(10, content), 0);
    assert.equal(laboratoryMaterialsAt(11, content), 0.01);
    assert.equal(laboratoryMaterialsAt(30, content), 0.2);
    const levels = { 'guild-banner': 14, 'guild-treasury': 12, 'guild-forge': 5, 'scouts-house': 12, mechanics: 10, economy: 20, training: 3, recruitment: 4 };
    assert.deepEqual(laboratoryBonuses(levels, content), { xp: 0.12, gold: 0.11, anvil: 0.1, rarity: 0.22, materials: 0.02, work: 0.1, camp: 0.15, classXp: 0.03, members: 4 });
    assert.deepEqual(laboratoryBonuses(undefined, content), { xp: 0, gold: 0, anvil: 0, rarity: 0, materials: 0, work: 0, camp: 0, classXp: 0, members: 0 });
    // An exploration takes the XP, the gold, the rarer items and materials
    // and the class XP, only those it has, marked as the Laboratorium's.
    assert.deepEqual(laboratoryHuntBonus(levels, content), { xp: 0.12, gold: 0.11, rarity: 0.22, materials: 0.02, classXp: 0.03, lab: true });
    assert.equal(laboratoryHuntBonus({ 'guild-forge': 5, mechanics: 3 }, content), null);
  });

  test('what a technology gives, in its words, in Polish and in English', () => {
    const english = contentIn('en');
    assert.equal(laboratoryEffect(technology('guild-banner'), 14, content), '+12% XP z wypraw');
    assert.equal(laboratoryEffect(technology('guild-forge'), 11, content), 'Kowadło 21% taniej');
    assert.equal(laboratoryEffect(technology('scouts-house'), 10, content), '+20% szans na rzadsze przedmioty z wypraw');
    assert.equal(laboratoryEffect(technology('scouts-house'), 12, content), '+22% szans na rzadsze przedmioty z wypraw, +2% szans na rzadsze materiały ze stworów');
    assert.equal(laboratoryEffect(technology('mechanics'), 11, content), 'praca w profesjach 10,5% szybciej');
    assert.equal(laboratoryEffect(technology('economy'), 1, content), '+1% zasobów z budynków Obozu');
    assert.equal(laboratoryEffect(technology('training'), 30, content), '+20% XP klasy z wypraw');
    assert.equal(laboratoryEffect(technology('training'), 0, content), null);
    assert.equal(laboratoryEffect(laboratoryTechnology('mechanics', english), 11, english), 'profession work 10.5% faster');
    assert.equal(laboratoryEffect(laboratoryTechnology('scouts-house', english), 12, english), '+22% chance of rarer items from explorations, +2% chance of rarer materials from creatures');
  });

  // The author, 7.12.2026: „budynek w gildii to raczej technologię bym
  // zrobił taką do max 40 czlonkow”.
  test('the Werbunek rises to its own top level only, each level room for one more member, 30 to 40', () => {
    const recruitment = technology('recruitment');
    assert.equal(technologyMaxLevel(recruitment, content), 10);
    assert.equal(technologyMaxLevel(technology('training'), content), 30);
    // Its levels cost as the Laboratorium's from its costFrom on.
    const from = recruitment.costFrom ?? 1;
    for (let level = 1; level <= 10; level += 1) assert.deepEqual(technologyLevelCost(recruitment, level, content), laboratoryLevelCost(from - 1 + level, content), `level ${level}`);
    const top = technologyCostTo(recruitment, 10, content);
    assert.deepEqual(laboratoryProgress(top, content, recruitment), { level: 10, maxLevel: 10, next: null, room: { gold: 0, resource: 0 } });
    // More than its top: still the 10th; one level short: the 10th to collect.
    assert.equal(laboratoryProgress(laboratoryCostTo(30, content), content, recruitment).level, 10);
    const short = laboratoryProgress(technologyCostTo(recruitment, 9, content), content, recruitment);
    assert.deepEqual([short.level, short.next.level, short.next.cost], [9, 10, technologyLevelCost(recruitment, 10, content)]);
    assert.deepEqual(short.room, { gold: top.gold - technologyCostTo(recruitment, 9, content).gold, resource: top.resource - technologyCostTo(recruitment, 9, content).resource });
    assert.equal(laboratoryLevels({ recruitment: laboratoryCostTo(30, content) }, content).recruitment, 10);
    // The guild's room: 30, and one more a level.
    assert.equal(content.guilds.size, 30);
    assert.equal(laboratoryMemberCap(undefined, content), 30);
    assert.equal(laboratoryMemberCap({ recruitment: 3, training: 20 }, content), 33);
    assert.equal(laboratoryMemberCap({ recruitment: 10 }, content), 40);
    // Its words: the guild's whole room, no percent.
    const english = contentIn('en');
    assert.equal(laboratoryEffect(recruitment, 0, content), null);
    assert.equal(laboratoryEffect(recruitment, 3, content), 'do 33 członków w gildii');
    assert.equal(laboratoryEffect(laboratoryTechnology('recruitment', english), 10, english), 'up to 40 members in the guild');
    // An exploration takes nothing of it.
    assert.equal(laboratoryHuntBonus({ recruitment: 10 }, content), null);
  });

  test("the Kowalstwo takes its share off what the Bractwo Kowali leaves, never past the half of the price", () => {
    assert.equal(guildAnvilDiscount(0.2, 0.2, content), 0.36);
    assert.equal(guildAnvilDiscount(0, 0.4, content), 0.4);
    // The Kowalstwo at its 30th and the Bractwo at its best would take 52%.
    assert.equal(guildAnvilDiscount(0.2, 0.4, content), 0.5);
    assert.equal(1 - guildAnvilDiscount(0.2, 0.4, content), content.balance.upgrades.sellRefund);
  });

  test("the Mechanika's work ends sooner, and what is done counts at the work's own pace", () => {
    assert.equal(workSpan(100), 100 * 60000);
    assert.equal(workSpan(100, 0.2), 80 * 60000);
    const work = { minutes: 100, started_at: 0, ends_at: workSpan(100, 0.2) };
    assert.equal(workElapsed(work, 40 * 60000), 50 * 60000);
    assert.equal(workElapsed(work, 80 * 60000), 100 * 60000);
    // A work as before: its wait its minutes.
    assert.equal(workElapsed({ minutes: 30, started_at: 1000, ends_at: 1000 + 30 * 60000 }, 1000 + 12 * 60000), 12 * 60000);
  });

  test('the Tropienie makes a piece of a rarer rarity likelier; without it the draws are as ever', () => {
    const monster = Object.values(content.monstersById).find((one) => !one.elite && !one.champion && content.materialsByMonster[one.id]);
    const draw = (rarer) => {
      const rng = createRng('tropienie');
      let raised = 0;
      let pieces = 0;
      for (let fight = 0; fight < 3000; fight += 1) {
        for (const [key, count] of Object.entries(materialDrops(monster.id, 120, 3, rng, content, null, rarer))) {
          pieces += count;
          if (!key.endsWith(`:${content.materialsByMonster[monster.id].rarity}`)) raised += count;
        }
      }
      return { raised, pieces };
    };
    const plain = draw(0);
    const tracked = draw(0.5);
    assert.ok(plain.pieces > 100);
    assert.ok(tracked.raised / tracked.pieces > (plain.raised / plain.pieces) * 1.3, `${tracked.raised}/${tracked.pieces} for ${plain.raised}/${plain.pieces}`);
    // No share: the same draws as without the argument.
    const rng = (seed) => createRng(seed);
    assert.deepEqual(materialDrops(monster.id, 120, 5, rng('x'), content), materialDrops(monster.id, 120, 5, rng('x'), content, null, 0));
  });

  describe('in an exploration', () => {
    const settled = typicalCharacter('warrior', 43, content);
    const explore = (seat, seed = 'laboratorium') => simulateHunt({ ...settled, hp: 9999, name: 'Mira', areaId: 'wolf-circles', minutes: 240, seed, seat }, calm);
    const report = (hunt, words = calm) =>
      huntReport({ hunt, applied: applyHunt(settled.character, hunt, words), character: settled.character, areaId: 'wolf-circles', startedAt: 0, endsAt: 1 }, words);

    test("the Szkolenie gives the class more XP than the character's own, from the same fights", () => {
      const plain = explore(null);
      const trained = explore({ classXp: 0.2, lab: true });
      assert.equal(trained.xp, plain.xp);
      assert.deepEqual(
        trained.fights.map((fight) => fight.xp),
        plain.fights.map((fight) => fight.xp),
      );
      const applied = applyHunt(settled.character, trained, calm);
      assert.equal(applied.characterXp, trained.xp);
      assert.equal(applied.classXpGain, Math.round(trained.xp * 1.2));
      assert.equal(applyHunt(settled.character, plain, calm).classXpGain, plain.xp);
      const { summary, system } = report(trained);
      assert.equal(summary.xp, trained.xp);
      assert.equal(summary.classXp, Math.round(trained.xp * 1.2));
      assert.ok(system.includes('Technologie Twojej gildii: +20% XP klasy z wyprawy.'), system.join(' | '));
    });

    test('the Tropienie brings rarer materials from the creatures, the fights the same', () => {
      // The pieces' rarity steps summed: since #295 a piece is the universal
      // material, its rarity its own (before, raised above its species').
      const rank = (key) => content.rarities.findIndex((rarity) => rarity.id === key.split(':')[1]);
      const stepsOf = (seat) =>
        Array.from({ length: 30 }, (_, i) => explore(seat, `tropienie:${i}`))
          .flatMap((hunt) => Object.entries(hunt.materials))
          .reduce((sum, [key, count]) => sum + rank(key) * count, 0);
      assert.ok(stepsOf({ materials: 1, lab: true }) > stepsOf(null));
      assert.deepEqual(
        explore({ materials: 1, lab: true }).fights.map((fight) => [fight.won, fight.xp]),
        explore(null).fights.map((fight) => [fight.won, fight.xp]),
      );
    });

    test("the report names the technologies' bonuses that changed its result, in Polish and in English", () => {
      const english = contentIn('en');
      const found = { seat: { xp: 0.12, gold: 0.11, rarity: 0.22, materials: 0.02, classXp: 0.05, lab: true }, xp: 100, gold: 50, items: [{}], materials: { 'material:common': 1 } };
      assert.equal(
        laboratoryLine(found, content),
        'Technologie Twojej gildii: +12% XP, +11% złota, +22% szans na rzadsze przedmioty, +2% szans na rzadsze materiały i +5% XP klasy z wyprawy.',
      );
      assert.equal(
        laboratoryLine(found, english),
        "Your guild's technologies: +12% XP, +11% gold, +22% chance of rarer items, +2% chance of rarer materials and +5% class XP from the exploration.",
      );
      // Nothing found, no materials: only the XP and the gold.
      assert.equal(laboratoryLine({ ...found, items: [], materials: {}, seat: { xp: 0.12, gold: 0.11, lab: true } }, content), 'Technologie Twojej gildii: +12% XP i +11% złota z wyprawy.');
      // An exploration set out with the Siedziba's: its words.
      assert.equal(laboratoryLine({ ...found, seat: { xp: 0.03 } }, content), 'Budynki Twojej gildii: +3% XP z wyprawy.');
      // The Opiekun's part of them has a line of its own, with technologies and without.
      const withOne = { ...found, items: [], materials: {}, seat: { xp: 0.16, gold: 0.15, lab: true, keeper: { xp: 0.04, gold: 0.04 } } };
      assert.deepEqual([laboratoryLine(withOne, content), keeperLine(withOne, content)], ['Technologie Twojej gildii: +12% XP i +11% złota z wyprawy.', 'Opiekun Grodu: +4% XP i +4% złota z wyprawy.']);
      const alone = { ...withOne, seat: { xp: 0.04, gold: 0.04, keeper: { xp: 0.04, gold: 0.04 } } };
      assert.deepEqual([laboratoryLine(alone, content), keeperLine(alone, english)], [null, 'Guild Keeper: +4% XP and +4% gold from the exploration.']);
      assert.equal(keeperLine(found, content), null);
      assert.equal(laboratoryLine({ xp: 100, gold: 50, items: [{}] }, content), null);
    });
  });
});

// A guild of two (the leader Mistrz and Druh, of level 30, 100 000 gold and
// 5000 of each resource) and its rows of guild_seat.
function guildServer(vars) {
  const server = useServer(vars);
  const { call, db, signUp } = server;
  const cookies = {};
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const setWallet = (name, gold, resources) => run('UPDATE characters SET gold = ?, resources = ? WHERE name = ?', gold, JSON.stringify(resources), name);
  const guildId = async () => (await first("SELECT id FROM guilds WHERE tag = 'LB'")).id;
  // A row of the guild with these donations, as if made already.
  const raise = async (id, donated) =>
    run(
      'INSERT INTO guild_seat (guild_id, building_id, gold, resource) VALUES (?, ?, ?, ?) ON CONFLICT (guild_id, building_id) DO UPDATE SET gold = excluded.gold, resource = excluded.resource',
      await guildId(),
      id,
      donated.gold,
      donated.resource,
    );
  async function player(login, name, { level = 30 } = {}) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await run('UPDATE characters SET level = ?, class_level = ? WHERE name = ?', level, Math.min(level, 25), name);
    await setWallet(name, 100000, { wood: 5000, stone: 5000, 'iron-ore': 5000 });
  }
  async function setUp() {
    await player('mistrz', 'Mistrz');
    await player('druh', 'Druh');
    assert.equal((await as('mistrz', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' })).status, 200);
    await setWallet('Mistrz', 100000, { wood: 5000, stone: 5000, 'iron-ore': 5000 });
    const id = await guildId();
    await as('mistrz', 'POST', '/api/guild/invite', { name: 'Druh' });
    assert.equal((await as('druh', 'POST', '/api/guild/accept', { guildId: id })).status, 200);
  }
  return { ...server, as, run, first, raise, player, setUp, setWallet };
}

describe('the Laboratorium Gildii through the API, the board off', () => {
  const { as, run, first, raise, setUp } = guildServer({});
  beforeEach(setUp);

  test('no Laboratorium: the Siedziba as before, the new technologies give nothing', async () => {
    assert.equal((await as('druh', 'GET', '/api/guild/laboratory')).status, 404);
    assert.equal((await as('druh', 'POST', '/api/guild/laboratory/donate', { buildingId: 'mechanics', gold: 100 })).status, 404);
    await raise('guild-banner', seatCostTo(10, content));
    await raise('mechanics', laboratoryCostTo(30, content));
    const seat = (await as('druh', 'GET', '/api/guild/seat')).data;
    assert.deepEqual(
      seat.buildings.map((one) => [one.id, one.level]),
      [
        ['guild-banner', 10],
        ['guild-treasury', 0],
        ['guild-forge', 0],
        ['scouts-house', 0],
      ],
    );
    // An exploration sets out with the Siedziba's bonus alone.
    assert.equal((await as('druh', 'POST', '/api/hunts', { areaId: 'boar-thicket', minutes: 60 })).status, 201);
    const options = JSON.parse((await first("SELECT a.options FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = 'Druh'")).options);
    assert.deepEqual(options.seat, { xp: 0.1 });
    await run('DELETE FROM activities');
    // Nor does the Werbunek make room in the guild.
    await raise('recruitment', laboratoryCostTo(10, content));
    assert.equal((await as('druh', 'GET', '/api/guild')).data.guild.size, 30);
  });
});

describe('the Laboratorium Gildii through the API, the board on', () => {
  const server = guildServer({ GUILD_BOARD: 'on', PROFESSIONS: 'on' });
  const { as, run, first, raise, player, setUp, setWallet } = server;
  const view = async (login) => (await as(login, 'GET', '/api/guild/laboratory')).data;
  const donate = (login, buildingId, gold, resource) => as(login, 'POST', '/api/guild/laboratory/donate', { buildingId, gold, resource });
  const card = (seen, id) => seen.buildings.find((one) => one.id === id);
  beforeEach(setUp);

  test("the guild's buildings are its technologies at their levels, what was collected kept (nothing to migrate)", async () => {
    // Rows as the Siedziba wrote them, before the board.
    const rows = {
      'guild-banner': seatCostTo(10, content),
      'guild-treasury': { gold: seatCostTo(7, content).gold + 12000, resource: seatCostTo(7, content).resource + 300 },
      'guild-forge': seatCostTo(3, content),
      'scouts-house': { gold: 5000, resource: 200 },
    };
    for (const [id, donated] of Object.entries(rows)) await raise(id, donated);
    await run("UPDATE guild_seat SET preferred = 1 WHERE building_id = 'guild-forge'");
    const lab = await view('druh');
    assert.deepEqual(
      lab.buildings.map((one) => [one.id, one.name, one.level, one.maxLevel, one.preferred]),
      [
        ['guild-banner', 'Taktyka', 10, 30, false],
        ['guild-treasury', 'Kupiectwo', 7, 30, false],
        ['guild-forge', 'Kowalstwo', 3, 30, true],
        ['scouts-house', 'Tropienie', 0, 30, false],
        ['mechanics', 'Mechanika', 0, 30, false],
        ['economy', 'Gospodarka', 0, 30, false],
        ['training', 'Szkolenie', 0, 30, false],
        ['recruitment', 'Werbunek', 0, 10, false],
      ],
    );
    for (const [id, donated] of Object.entries(rows)) {
      const seat = seatProgress(donated, content);
      if (seat.level < 10) assert.deepEqual(card(lab, id).next, seat.next, id);
    }
    assert.deepEqual(card(lab, 'guild-banner').next.cost, { gold: 67500, resource: 5400 });
    assert.equal(card(lab, 'guild-banner').art, 'tactics');
    assert.deepEqual(lab.buildings.map((one) => one.effect).filter(Boolean), ['+10% XP z wypraw', '+7% złota z wypraw', 'Kowadło 6% taniej']);
    assert.equal(lab.texts.title, rules.texts.title);
    assert.equal(lab.texts.how[3], 'Pierwszy poziom kosztuje 8000 złota i 600 sztuk zasobu. Od 11. poziomu każdy kolejny jest o 35% droższy od poprzedniego, aż do 20\u00a0213\u00a0700 złota i 1\u00a0617\u00a0090 sztuk na 30. poziomie.');
    // The Siedziba's old route reads the same rows.
    assert.deepEqual(
      (await as('druh', 'GET', '/api/guild/seat')).data.buildings.map((one) => one.level),
      [10, 7, 3, 0],
    );
  });

  test('a member donates to the technology it picks, past the 10th too; a level reached is told in the guild chat', async () => {
    const given = await donate('druh', 'mechanics', 8000, 600);
    assert.equal(given.status, 200, JSON.stringify(given.data));
    assert.equal(given.data.text, 'Wpłata na Mechanikę: 8000 złota i 600 rudy żelaza. Mechanika wchodzi na 1. poziom!');
    assert.equal(card(given.data, 'mechanics').effect, 'praca w profesjach 1% szybciej');
    assert.deepEqual(given.data.character.resources['iron-ore'], 4400);
    const line = await first("SELECT text, chronicle_key FROM chat_messages WHERE chronicle_key LIKE 'laboratory:%'");
    assert.deepEqual(line, { text: 'Laboratorium: Mechanika wchodzi na 1. poziom.', chronicle_key: 'laboratory:mechanics:1' });
    // Kept with its giver and its week, and in the members' ranking with
    // the technology's resource.
    const ranking = (await as('mistrz', 'GET', '/api/guild/ranking')).data;
    const druh = ranking.donations.week.find((one) => one.name === 'Druh');
    assert.equal(druh.gold, 8000);
    assert.equal(druh.resources.find((one) => one.id === 'iron-ore').count, 600);

    // The Taktyka at the Sztandar's top goes on to the 11th.
    await raise('guild-banner', seatCostTo(10, content));
    await setWallet('Mistrz', 100000, { wood: 6000 });
    const eleventh = await donate('mistrz', 'guild-banner', 67500, 5400);
    assert.equal(eleventh.data.text, 'Wpłata na Taktykę: 67\u00a0500 złota i 5400 drewna. Taktyka wchodzi na 11. poziom!');
    assert.equal(card(eleventh.data, 'guild-banner').effect, '+10,5% XP z wypraw');
    assert.equal(eleventh.data.bonuses.xp, 0.105);
  });

  // A player, 28.12.2026, through the author: „czy wpłaty na ulepszenia na laboratorium w
  // gildii również mógłby czerpać ze skrzyni konta?”.
  test('the pieces of the resource the member lacks come from the Skrzynia Konta, the gold from its own alone', async () => {
    await setWallet('Druh', 100000, { wood: 300 });
    const { id, user_id: user } = await first("SELECT id, user_id FROM characters WHERE name = 'Druh'");
    await run('INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, ?, ?, ?, 0)', user, id, 'resource', 'wood', 500);
    await run('UPDATE users SET chest_gold = 50000 WHERE id = ?', user);
    const wooden = (await view('druh')).buildings.find((one) => one.resource.id === 'wood');
    assert.deepEqual(wooden.have, { gold: 100000, resource: 300, inChest: 500 });
    // More than both hold, and more gold than its own.
    for (const [gold, resource, said] of [[0, 801, 'Masz tylko 800 drewna.'], [100001, 0, 'Masz tylko 100\u00a0000 złota.']]) {
      const refused = await donate('druh', wooden.id, gold, resource);
      assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [409, 'not_enough', said]);
    }
    const answer = await donate('druh', wooden.id, 0, 700);
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    assert.deepEqual(answer.data.fromChest, { resource: { wood: 400 } });
    assert.deepEqual(answer.data.buildings.find((one) => one.id === wooden.id).have, { gold: 100000, resource: 0, inChest: 100 });
    assert.equal((await first("SELECT SUM(count) AS count FROM chest_goods WHERE good = 'wood'")).count, 100);
    // What its own covers takes nothing out of the chest.
    await setWallet('Druh', 100000, { wood: 50 });
    assert.equal((await donate('druh', wooden.id, 0, 50)).data.fromChest, undefined);
    assert.equal((await first("SELECT SUM(count) AS count FROM chest_goods WHERE good = 'wood'")).count, 100);
  });

  test('nobody donates past the 30th, more than it holds, or to no technology; only the leaders mark', async () => {
    const refused = async (login, body, status, code) => {
      const answer = await as(login, 'POST', '/api/guild/laboratory/donate', body);
      assert.equal(answer.status, status, JSON.stringify(answer.data));
      assert.equal(answer.data.error.code, code);
      return answer.data.error.message;
    };
    assert.equal(await refused('druh', { buildingId: 'workshop', gold: 10 }, 400, 'invalid_building'), 'Nie ma takiej technologii.');
    assert.equal(await refused('druh', { buildingId: 'mechanics', gold: 100001 }, 409, 'not_enough'), 'Masz tylko 100\u00a0000 złota.');
    const top = laboratoryCostTo(30, content);
    await raise('training', { gold: top.gold - 100, resource: top.resource - 10 });
    assert.equal(await refused('druh', { buildingId: 'training', gold: 101 }, 409, 'too_much'), 'Ta technologia przyjmie jeszcze najwyżej 100 złota.');
    const last = await donate('druh', 'training', 100, 10);
    assert.equal(last.data.text, 'Wpłata na Szkolenie: 100 złota i 10 kamienia. Szkolenie wchodzi na 30. poziom!');
    assert.equal(card(last.data, 'training').next, null);
    assert.equal(await refused('druh', { buildingId: 'training', gold: 1 }, 409, 'top'), 'Ta technologia ma już najwyższy poziom.');
    // Marks: the leader and the deputies only.
    const tried = await as('druh', 'POST', '/api/guild/laboratory/prefer', { buildingId: 'economy', preferred: true });
    assert.equal(tried.status, 403);
    assert.equal(tried.data.error.message, 'Technologie oznacza lider albo zastępca.');
    const marked = await as('mistrz', 'POST', '/api/guild/laboratory/prefer', { buildingId: 'economy', preferred: true });
    assert.equal(marked.data.text, 'Oznaczenie dodane: Gospodarka.');
    assert.equal(card(await view('druh'), 'economy').preferred, true);
    // Below the Wymiana's level, no donation.
    await run('UPDATE characters SET level = ? WHERE name = ?', content.community.trade.minLevel - 1, 'Druh');
    assert.equal((await view('druh')).locked, true);
    assert.equal(await refused('druh', { buildingId: 'economy', gold: 10 }, 403, 'seat_level'), `Wpłaty na Laboratorium otworzą się dla Ciebie na ${content.community.trade.minLevel}. poziomie postaci.`);
  });

  test('an exploration sets out with the technologies of its start: more XP, gold and class XP, and the report says so', async () => {
    await player('samotnik', 'Samotnik');
    const typical = typicalCharacter('warrior', 30, content);
    for (const name of ['Mistrz', 'Samotnik']) {
      const { id } = await first('SELECT id FROM characters WHERE name = ?', name);
      await run('UPDATE characters SET level = 30, class_level = ?, xp = 0, class_xp = 0, points = ? WHERE id = ?', typical.character.classLevel, JSON.stringify(typical.character.points), id);
      for (const item of typical.equipped) await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)', id, item.slot, JSON.stringify(item));
    }
    await raise('guild-banner', laboratoryCostTo(14, content));
    await raise('guild-treasury', laboratoryCostTo(12, content));
    await raise('scouts-house', laboratoryCostTo(12, content));
    await raise('training', laboratoryCostTo(5, content));
    for (const login of ['mistrz', 'samotnik']) assert.equal((await as(login, 'POST', '/api/hunts', { areaId: 'boar-thicket', minutes: 60 })).status, 201);
    const options = async (name) => JSON.parse((await first('SELECT a.options FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = ?', name)).options);
    assert.deepEqual((await options('Mistrz')).seat, { xp: 0.12, gold: 0.11, rarity: 0.22, materials: 0.02, classXp: 0.05, lab: true });
    assert.equal((await options('Samotnik')).seat, undefined);
    await run("UPDATE activities SET seed = 'laboratorium', hp_at_start = 99999, started_at = started_at - 3660000, ends_at = ends_at - 3660000");
    const report = async (login) => {
      const claimed = await as(login, 'POST', '/api/hunts/claim');
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
      return claimed.data.report;
    };
    const member = await report('mistrz');
    const alone = await report('samotnik');
    assert.equal(member.fights.length, alone.fights.length);
    member.fights.forEach((fight, index) => {
      if (alone.fights[index].won === true) assert.ok(Math.abs(fight.xp - alone.fights[index].xp * 1.12) <= 1, `fight ${index}`);
    });
    assert.ok(member.summary.gold > alone.summary.gold);
    assert.equal(member.summary.classXp, Math.round(member.summary.xp * 1.05));
    assert.equal(alone.summary.classXp, alone.summary.xp);
    const line = member.system.find((one) => one.startsWith('Technologie Twojej gildii: '));
    assert.ok(line?.startsWith('Technologie Twojej gildii: +12% XP, +11% złota'), member.system.join(' | '));
    assert.ok(line.endsWith('+5% XP klasy z wyprawy.'), line);
  });

  test("the Kowalstwo takes gold off the Kowadło's price, never past the half with the Bractwo Kowali", async () => {
    const { id } = await first("SELECT id FROM characters WHERE name = 'Druh'");
    const item = { base: 'chainmail', slot: 'chest', level: 120, rarity: 'common', affixes: [], armor: 15 };
    await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)', id, JSON.stringify(item));
    await run("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'anvil', 2, 0, 1)", id);
    const full = itemUpgradeCost(item, 1, content).gold;
    const price = async () => (await as('druh', 'GET', '/api/character')).data.character.bag[0].anvil.next.cost.gold;
    assert.equal(await price(), full);
    await raise('guild-forge', laboratoryCostTo(12, content));
    assert.equal(await price(), Math.round(full * 0.78));
    // At the 30th (40%) with the Bractwo's 20%: half of the price, not 52% off.
    await raise('guild-forge', laboratoryCostTo(30, content));
    await run('UPDATE characters SET settlement = ? WHERE id = ?', JSON.stringify({ reputation: { smiths: 1400 } }), id);
    assert.equal(await price(), Math.round(full * 0.5));
  });

  test("the Mechanika's work ends sooner, with the same minutes, and stopped it keeps what its own pace made", async () => {
    await run(`UPDATE characters SET level = 10, herbs = '{"comfrey":60}' WHERE name = 'Druh'`);
    await raise('mechanics', laboratoryCostTo(10, content));
    const started = await as('druh', 'POST', '/api/professions/brew', { recipe: 'lesser-healing', count: 10 });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    const work = await first("SELECT a.minutes, a.started_at, a.ends_at FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = 'Druh'");
    assert.equal(work.minutes, 100);
    assert.equal(work.ends_at - work.started_at, 90 * 60000);
    // The page told how much sooner, for the Profesje's screens (0.6.27).
    assert.equal(started.data.character.professions.haste, 0.1);
    assert.deepEqual([started.data.character.activity.minutes, started.data.character.activity.endsAt - started.data.character.activity.startedAt], [100, 90 * 60000]);
    // Half of its wait gone: half of its potions made, half of its minutes.
    await run('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?', 45 * 60000, 45 * 60000);
    const stopped = await as('druh', 'POST', '/api/hunts/cancel');
    assert.equal(stopped.status, 200, JSON.stringify(stopped.data));
    assert.equal(stopped.data.report.potion.count - stopped.data.report.potion.bonus, 5);
    assert.equal(stopped.data.report.minutes, 50);
    // A gathering too, and the Awatar's work goes as the character's.
    const gathered = await as('druh', 'POST', '/api/professions/gather', { herbs: ['comfrey'], minutes: 60 });
    assert.equal(gathered.status, 201, JSON.stringify(gathered.data));
    const gathering = await first("SELECT a.minutes, a.started_at, a.ends_at FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = 'Druh'");
    assert.equal(gathering.ends_at - gathering.started_at, 54 * 60000);
    // A Kultywacja is no profession: it lasts as long as it was chosen, also in the queue (29.12.2026).
    await run("UPDATE characters SET level = 20, class_level = 30 WHERE name = 'Druh'");
    const queued = await as('druh', 'POST', '/api/cultivation', { minutes: 60, queue: 'behind-the-herbs' });
    assert.equal(queued.status, 201, JSON.stringify(queued.data));
    assert.equal(queued.data.character.professions.queue.workers[0].waiting[0].span, 60 * 60000);
  });

  test("the Gospodarka gives more of the camp's resources as they are collected, not the Staw Midasa's gold", async () => {
    const stand = (id, level) =>
      run('INSERT INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at) SELECT id, ?, ?, 0, 1, ? FROM characters WHERE name = ?', id, level, Date.now() - 30 * HOUR, 'Druh');
    await stand('sawmill', 10);
    await stand('midas-lake', 10);
    await raise('economy', laboratoryCostTo(10, content));
    const wood = await as('druh', 'POST', '/api/camp/collect', { buildingId: 'sawmill' });
    assert.equal(wood.status, 200, JSON.stringify(wood.data));
    // A full store of the Tartak at its 10th: 60 an hour for 20 hours.
    assert.deepEqual(wood.data.collected, { resource: 'wood', amount: 1320 });
    const gold = await as('druh', 'POST', '/api/camp/collect', { buildingId: 'midas-lake' });
    // And of the Staw Midasa at its 10th, without the Gospodarka: 130 an
    // hour for 20 hours (since 10.12.2026).
    assert.deepEqual(gold.data.collected, { resource: 'gold', amount: 2600 });
  });

  test('a member who leaves sets out and works without the technologies', async () => {
    await raise('guild-banner', laboratoryCostTo(12, content));
    await raise('mechanics', laboratoryCostTo(10, content));
    assert.equal((await as('druh', 'POST', '/api/guild/leave')).status, 200);
    assert.equal((await as('druh', 'POST', '/api/hunts', { areaId: 'boar-thicket', minutes: 60 })).status, 201);
    const options = JSON.parse((await first("SELECT a.options FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = 'Druh'")).options);
    assert.equal(options.seat, undefined);
    await run('DELETE FROM activities');
    await run(`UPDATE characters SET level = 10, herbs = '{"comfrey":60}' WHERE name = 'Druh'`);
    assert.equal((await as('druh', 'POST', '/api/professions/gather', { herbs: ['comfrey'], minutes: 60 })).status, 201);
    const work = await first("SELECT a.started_at, a.ends_at FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = 'Druh'");
    assert.equal(work.ends_at - work.started_at, 60 * 60000);
  });

  // The author, 7.12.2026: „technologię bym zrobił taką do max 40 czlonkow”.
  test('the Werbunek lets a full guild take one more member a level, up to 40, and the pages say how many', async () => {
    const guild = (await first("SELECT id FROM guilds WHERE tag = 'LB'")).id;
    const database = await server.db();
    // The others, made straight in the database: the guild is full at 30.
    await database.batch(
      Array.from({ length: content.guilds.size - 2 }, (_, index) =>
        database.prepare("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 0)").bind(200000 + index, guild),
      ),
    );
    await player('trzeci', 'Trzeci');
    const full = await as('mistrz', 'POST', '/api/guild/invite', { name: 'Trzeci' });
    assert.deepEqual([full.data.error.code, full.data.error.message], ['full', 'Gildia jest pełna: 30 postaci.']);
    assert.equal((await as('druh', 'GET', '/api/guild')).data.guild.size, 30);
    // Its 1st level: room for the 31st, told in the invitation too.
    const recruitment = technology('recruitment');
    await raise('recruitment', technologyCostTo(recruitment, 1, content));
    const sent = await as('mistrz', 'POST', '/api/guild/invite', { name: 'Trzeci' });
    assert.equal(sent.status, 200, JSON.stringify(sent.data));
    assert.deepEqual(
      (await as('trzeci', 'GET', '/api/guild')).data.invites.map((one) => [one.members, one.size]),
      [[30, 31]],
    );
    const joined = await as('trzeci', 'POST', '/api/guild/accept', { guildId: guild });
    assert.equal(joined.status, 200, JSON.stringify(joined.data));
    assert.equal(joined.data.guild.size, 31);
    await player('czwarty', 'Czwarty');
    assert.equal((await as('mistrz', 'POST', '/api/guild/invite', { name: 'Czwarty' })).data.error.message, 'Gildia jest pełna: 31 postaci.');
    // Its card: the room it gives now and at its next level, to its 10th.
    const lab = await view('druh');
    const werbunek = card(lab, 'recruitment');
    assert.deepEqual([werbunek.level, werbunek.maxLevel, werbunek.effect, werbunek.nextEffect], [1, 10, 'do 31 członków w gildii', 'do 32 członków w gildii']);
    assert.ok(lab.texts.how.includes('Werbunek na każdym poziomie daje gildii miejsce dla jeszcze jednego członka, aż do 40 członków. Jego poziomy kosztują tyle, co poziomy od 11. do 20. pozostałych technologii.'), lab.texts.how.join('\n'));
    assert.ok(lab.texts.how.includes('Każda technologia rośnie od zera do 30. poziomu, a Werbunek do 10. Technologia wchodzi na kolejny poziom, gdy wpłaty pokryją cały koszt tego poziomu: złoto i zasób. To, co wpłacisz ponad koszt, przechodzi na następny poziom.'));
    // At its top: 40, and no donation more.
    await raise('recruitment', technologyCostTo(recruitment, 10, content));
    assert.equal((await as('druh', 'GET', '/api/guild')).data.guild.size, 40);
    assert.equal((await donate('druh', 'recruitment', 100, 0)).data.error.code, 'top');
  });
});
