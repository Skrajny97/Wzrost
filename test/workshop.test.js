// Rzemiosło: the Warsztat in the engine (patterns, rarities, cost, time,
// chance, items, report, quests and notifications) and through the API,
// where the professions show only with PROFESSIONS on.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  addQuestProgress,
  campBonus,
  craftChance,
  craftCost,
  craftItems,
  craftLevels,
  craftLuck,
  craftParts,
  craftRarities,
  craftUpgrades,
  craftableBases,
  drawQuests,
  weekShare,
  itemMinutes,
  itemUpgradeCost,
  knownPatterns,
  notificationsDue,
  orderMinutes,
  partExchangeBlock,
  partPrice,
  partSource,
  patternFrom,
  patternLevel,
  patternMade,
  questPeriod,
  questText,
  rollUpgrade,
  salvageYield,
  scrollCost,
  scrollMinutes,
  scrollOrderMinutes,
  sellPrice,
  shopBlock,
  shopBought,
  shopDay,
  shopLeft,
  shopOffer,
  workProfession,
  workshopReport,
} from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';
import { patternCost } from '../src/client/craft-cost.js';

const base = (id) => content.basesById[id];
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);

describe('the Warsztat in the engine', () => {
  test('the first base of each family is known at once, the later ones from level 10 and their class levels, and no jewellery', () => {
    const first = knownPatterns(1, [], content).map((pattern) => pattern.id);
    assert.equal(first.length, 19);
    assert.ok(first.includes('sword') && first.includes('surplice') && first.includes('boots') && first.includes('misericorde'));
    assert.ok(!first.some((id) => ['broadsword', 'amulet', 'ring', 'talisman'].includes(id)));
    assert.deepEqual(knownPatterns(9, [], content).length, 19);
    const all = knownPatterns(10, [], content).map((pattern) => pattern.id);
    assert.equal(all.length, 38);
    assert.ok(all.includes('broadsword') && all.includes('pointed-shoes') && all.includes('dirk') && !all.includes('signet-ring'));
    // The bases of class levels 25 and 50 open at the same profession levels.
    assert.equal(knownPatterns(24, [], content).length, 38);
    const at25 = knownPatterns(25, [], content).map((pattern) => pattern.id);
    assert.equal(at25.length, 57);
    assert.ok(at25.includes('saber') && at25.includes('laced-shoes') && !at25.includes('estoc') && !at25.includes('band-ring'));
    const at50 = knownPatterns(50, [], content).map((pattern) => pattern.id);
    assert.equal(at50.length, 76);
    assert.ok(at50.includes('estoc') && at50.includes('greaves') && !at50.includes('family-ring'));
    // Tier V at 75 and Tier VI (665) at the 100th level, the profession's last.
    assert.equal(knownPatterns(74, [], content).length, 76);
    const at75 = knownPatterns(75, [], content).map((pattern) => pattern.id);
    assert.ok(at75.length === 95 && at75.includes('karabela') && !at75.includes('flamberge'));
    assert.equal(knownPatterns(99, [], content).length, 95);
    const at100 = knownPatterns(100, [], content).map((pattern) => pattern.id);
    assert.ok(at100.length === 114 && at100.includes('flamberge') && at100.includes('sabatons') && !at100.includes('cameo'));
    // Tier VII (814) at the 125th, which Rzemiosło reaches since it goes
    // on to the 200th (825).
    assert.equal(knownPatterns(124, [], content).length, 114);
    const at125 = knownPatterns(125, [], content).map((pattern) => pattern.id);
    assert.ok(at125.length === 133 && at125.includes('coronation-sword') && at125.includes('safian-boots') && !at125.includes('pectoral'));
    assert.equal(content.professionsById[content.workshop.profession].maxLevel, 200);
    // Tier VIII (949) at the 150th.
    assert.equal(knownPatterns(149, [], content).length, 133);
    const at150 = knownPatterns(150, [], content).map((pattern) => pattern.id);
    assert.ok(at150.length === 152 && at150.includes('self-swinging-sword') && at150.includes('seven-league-boots') && !at150.includes('ryngraf'));
    // Tier IX (1018) at the 175th.
    assert.equal(knownPatterns(174, [], content).length, 152);
    const at175 = knownPatterns(175, [], content).map((pattern) => pattern.id);
    assert.ok(at175.length === 171 && at175.includes('szczerbiec') && at175.includes('waligora-boots') && !at175.includes('jurata-necklace'));
    // Tier X (1086) at the 200th since Nawia's lands came (1086.0 A: until
    // the lands from level 276 it only dropped): its 19 items of the
    // Warsztat, none of its jewels; taken apart, earlier. Tiers XI and XII
    // open there too (below), 19 each; Tier XIII never (#418).
    assert.equal(knownPatterns(199, [], content).length, 171);
    const at200 = knownPatterns(200, [], content).map((pattern) => pattern.id);
    assert.ok(at200.length === 190 + 2 * 19 && at200.includes('grunwald-sword') && at200.includes('walgierz-boots') && !at200.includes('rzepicha-necklace'));
    assert.ok(knownPatterns(199, ['grunwald-sword'], content).some((pattern) => pattern.id === 'grunwald-sword'));
    assert.equal(patternFrom({ base: 'grunwald-sword' }, [], content), 'grunwald-sword');
    // Tiers XI and XII (DECISIONS.md, „Tiery XI i XII przedmiotów”, 1246 A)
    // since the World Tree's lands came: of class levels 225 and 250, past
    // the profession's last level, so they open at that last level, the
    // 200th, with Tier X (19 items of the Warsztat each); taken apart,
    // earlier.
    const last = content.professionsById[content.workshop.profession].maxLevel;
    assert.deepEqual(
      ['rugievit-sword', 'arkona-sword'].map((id) => patternLevel(content.basesById[id], content)),
      [last, last],
    );
    assert.ok(knownPatterns(199, [], content).every((pattern) => pattern.classLevel === undefined || pattern.classLevel < 200));
    const atLast = knownPatterns(last, [], content).map((pattern) => pattern.id);
    assert.ok(atLast.length === 228 && atLast.includes('rugievit-sword') && atLast.includes('kmicic-gloves') && !atLast.includes('barbara-ring'));
    for (const id of ['rugievit-sword', 'pozvizd-boots', 'bathory-armor']) {
      assert.equal(patternFrom({ base: id }, [], content), id);
      assert.equal(patternFrom({ base: id }, [id], content), null);
      assert.ok(knownPatterns(60, [id], content).some((pattern) => pattern.id === id), id);
    }
    // Tier XIII (class level 500) only drops (#418, the author 17.12.2026:
    // „Tier XIII nie może być wytworzony w Rzemiośle ani Profesji innej”):
    // no level of the profession opens its patterns, and taking such an item
    // apart teaches none, nor does one learned before 0.8.3 count.
    for (const id of ['wolodyjowski-sabre', 'chodkiewicz-armor', 'ondraszek-boots']) {
      assert.equal(patternMade(content.basesById[id], content), false, id);
      assert.equal(patternFrom({ base: id }, [], content), null, id);
      assert.ok(!knownPatterns(last, [id], content).some((pattern) => pattern.id === id), id);
    }
    // Taking one apart teaches it earlier.
    assert.ok(knownPatterns(10, ['estoc'], content).some((pattern) => pattern.id === 'estoc'));
    assert.ok(knownPatterns(50, ['gothic-armor'], content).some((pattern) => pattern.id === 'gothic-armor'));
    assert.ok(knownPatterns(100, ['maximilian-armor'], content).some((pattern) => pattern.id === 'maximilian-armor'));
  });

  test('an item of Tier XI and XII comes out as any other, for the parts and resources of its slot and family, the same as Tier X\'s (1246 A)', () => {
    for (const [baseId, level] of [['rugievit-sword', 360], ['arkona-sword', 360]]) {
      assert.deepEqual(craftCost(content.basesById[baseId], 'epic', 2, level, content), craftCost(content.basesById['grunwald-sword'], 'epic', 2, level, content));
      const [result] = craftItems({ baseId, rarityId: 'common', count: 1, level, professionLevel: 200, seed: `tier:${baseId}` }, content);
      assert.ok(result.made, baseId);
      assert.deepEqual([result.item.base, result.item.level, result.item.crafted.rarity], [baseId, level, 'common']);
    }
  });

  test('the items\' levels an order may have: from the Tier\'s class level up to the character\'s own, or that alone below the Tier (3.12.2026)', () => {
    assert.deepEqual(craftLevels(base('sword'), 40), { least: 1, most: 40 });
    assert.deepEqual(craftLevels(base('saber'), 40), { least: 25, most: 40 });
    assert.deepEqual(craftLevels(base('saber'), 25), { least: 25, most: 25 });
    assert.deepEqual(craftLevels(base('estoc'), 40), { least: 40, most: 40 });
  });

  // Since 0.8.3 (#446) the rarer the item, the longer the way to it:
  // epic at 30, legendary at 50, mythic at 80 and divine at 120.
  test('the rarities open with the level: rare at 5, unique at 15, epic at 30, legendary at 50, mythic at 80 and divine at 120', () => {
    assert.deepEqual(craftRarities(1, content).map((rarity) => rarity.id), ['common']);
    assert.deepEqual(craftRarities(5, content).map((rarity) => rarity.id), ['common', 'rare']);
    assert.deepEqual(craftRarities(15, content).map((rarity) => rarity.id), ['common', 'rare', 'unique']);
    assert.equal(craftRarities(29, content).length, 3);
    assert.equal(craftRarities(30, content).length, 4);
    assert.equal(craftRarities(49, content).length, 4);
    assert.equal(craftRarities(50, content).length, 5);
    assert.equal(craftRarities(79, content).length, 5);
    assert.equal(craftRarities(80, content).length, 6);
    assert.equal(craftRarities(119, content).length, 6);
    assert.equal(craftRarities(120, content).length, 7);
  });

  // At the 250th item level, past fullCostLevel: all the parts of the slot,
  // 25 more for the level, and the slot's full resources.
  test('an item takes parts of its rarity and stone, and iron ore or wood for its family, more with each rarity up', () => {
    assert.deepEqual(craftCost(base('sword'), 'common', 1, 250, content), { parts: { scraps: 31 }, resources: { stone: 18, 'iron-ore': 6 } });
    assert.deepEqual(craftCost(base('bow'), 'rare', 2, 250, content), { parts: { straps: 62 }, resources: { stone: 72, wood: 24 } });
    assert.deepEqual(craftCost(base('broadsword'), 'epic', 1, 250, content), { parts: { shards: 31 }, resources: { stone: 72, 'iron-ore': 24 } });
    assert.deepEqual(craftCost(base('pavise'), 'common', 1, 250, content), { parts: { scraps: 29 }, resources: { stone: 12, wood: 4 } });
    assert.deepEqual(craftCost(base('hood'), 'common', 1, 250, content), { parts: { scraps: 29 }, resources: { stone: 12 } });
    assert.deepEqual(craftCost(base('gloves'), 'common', 3, 250, content), { parts: { scraps: 84 }, resources: { stone: 27 } });
  });

  test('a common item takes half an hour at level 1, each rarity up twice as long, each level 1% less, down to half', () => {
    assert.equal(itemMinutes('common', 1, content), 30);
    assert.equal(itemMinutes('rare', 1, content), 60);
    // Never over a day at the first level, so half a day at the quickest (2.01.2027).
    assert.deepEqual([itemMinutes('mythic', 1, content), itemMinutes('divine', 1, content), itemMinutes('divine', 120, content)], [960, 1440, 720]);
    near(itemMinutes('common', 11, content), 27);
    assert.equal(itemMinutes('common', 51, content), 15);
    assert.equal(itemMinutes('common', 100, content), 15);
    // Past the 100th (825) still half.
    assert.equal(itemMinutes('common', 200, content), 15);
    assert.equal(orderMinutes(5, 'common', 1, content), 150);
    assert.equal(orderMinutes(3, 'common', 11, content), 81);
    assert.equal(orderMinutes(1, 'rare', 5, content), 58);
  });

  test('every rarity always comes out (0.5.98); a chance below 1 would grow with each level, at most 95%', () => {
    for (const level of [1, 80, 200]) assert.equal(craftChance('divine', level, content), 1);
    // The rule stays for chances below 1, with the chances before 0.5.98.
    const before = { common: 1, rare: 0.9, unique: 0.75, epic: 0.55, legendary: 0.35, mythic: 0.2, divine: 0.1 };
    const old = { ...content, workshop: { ...content.workshop, rarities: content.workshop.rarities.map((rarity) => ({ ...rarity, chance: before[rarity.id] })) } };
    assert.equal(craftChance('common', 1, old), 1);
    assert.equal(craftChance('common', 100, old), 1);
    near(craftChance('rare', 5, old), 0.92);
    near(craftChance('epic', 25, old), 0.67);
    near(craftChance('divine', 80, old), 0.495);
    assert.equal(craftChance('rare', 100, old), 0.95);
    // Past the 100th (825) never above 95%.
    assert.equal(craftChance('divine', 200, old), 0.95);
    assert.equal(craftChance('common', 200, old), 1);
  });

  test('the items come from the seed one after another, as loot of the base, rarity and level, named by the creatures met', () => {
    const order = (count, seed, more = {}) =>
      craftItems({ baseId: 'sword', rarityId: 'common', count, level: 12, professionLevel: 1, seed, ...more }, content);
    const five = order(5, 'w');
    assert.equal(five.length, 5);
    assert.ok(five.every((result) => result.made && result.item.base === 'sword' && result.item.rarity === 'common' && result.item.level === 12));
    assert.deepEqual(order(5, 'w'), five);
    // An order stopped after two keeps the draws of those two.
    assert.deepEqual(order(2, 'w'), five.slice(0, 2));

    const named = Object.values(content.affixNamesByMonster).filter((name) => name.prefix);
    const met = [named[0].monster, named[1].monster];
    for (let index = 0; index < 20; index++) {
      const results = craftItems({ baseId: 'helmet', rarityId: 'epic', count: 5, level: 30, professionLevel: 25, met, seed: `m${index}` }, content);
      for (const { item } of results.filter((result) => result.made)) {
        assert.ok(item.affixes.length > 0);
        assert.ok(item.affixes.every((affix) => met.includes(affix.monster)), JSON.stringify(item.affixes));
      }
    }
    const unnamed = craftItems({ baseId: 'helmet', rarityId: 'epic', count: 5, level: 30, professionLevel: 25, met: [], seed: 'n' }, content);
    assert.ok(unnamed.filter((result) => result.made).every(({ item }) => item.affixes.every((affix) => affix.monster === undefined)));
  });

  test('luck makes an item one rarity above the ordered one 5% of the time and two above 1%, both a point more every 20 levels', () => {
    near(craftLuck(1, content).oneUp, 0.05);
    near(craftLuck(19, content).twoUp, 0.01);
    near(craftLuck(20, content).oneUp, 0.06);
    near(craftLuck(20, content).twoUp, 0.02);
    near(craftLuck(100, content).oneUp, 0.1);
    near(craftLuck(100, content).twoUp, 0.06);
    // The author's rule goes on past the 100th (825): a point every 20 levels.
    near(craftLuck(200, content).oneUp, 0.15);
    near(craftLuck(200, content).twoUp, 0.11);
    const counts = { common: 0, rare: 0, unique: 0 };
    for (let index = 0; index < 400; index++) {
      for (const { item } of craftItems({ baseId: 'sword', rarityId: 'common', count: 5, level: 12, professionLevel: 1, seed: `l${index}` }, content)) counts[item.rarity] += 1;
    }
    // Of 2000 items about 100 rare and 20 unique.
    assert.ok(counts.rare > 65 && counts.rare < 140, JSON.stringify(counts));
    assert.ok(counts.unique > 6 && counts.unique < 40, JSON.stringify(counts));
    // Never above the last rarity.
    for (let index = 0; index < 100; index++) {
      for (const { made, item } of craftItems({ baseId: 'sword', rarityId: 'divine', count: 5, level: 90, professionLevel: 100, seed: `d${index}` }, content)) {
        if (made) assert.equal(item.rarity, 'divine');
      }
    }
    // The report says which item came out rarer than ordered.
    let index = 0;
    let rare = craftItems({ baseId: 'axe', rarityId: 'rare', count: 1, level: 12, professionLevel: 5, seed: 'luck0' }, content)[0];
    while (!rare.made) rare = craftItems({ baseId: 'axe', rarityId: 'rare', count: 1, level: 12, professionLevel: 5, seed: `luck${++index}` }, content)[0];
    const report = workshopReport(
      {
        base: base('axe'),
        rarityId: 'common',
        results: [rare],
        minutes: 30,
        startedAt: 0,
        endsAt: 1800000,
        seed: 'luck',
        stopped: false,
        before: { level: 5, xp: 0 },
        after: { level: 5, xp: 0 },
        character: newCharacter('warrior', { level: 12 }),
        xp: 1,
        work: { level: 12, xp: 0, timePoints: 0, messages: [] },
      },
      content,
    );
    assert.ok(report.system[0].startsWith('Łut szczęścia! Przedmiot wyższej rzadkości: '), report.system.join(' | '));
  });

  // Since 0.5.98 every item of every rarity comes out (the author,
  // 2.12.2026: „Niech rzemiosło ma 100% szansy wytworzenia przedmiotu, bo to
  // zbyt risky jest teraz”); before, a rare one at level 5 failed about 8%
  // of the time.
  test('every item of every rarity comes out', () => {
    for (const { id, level } of content.workshop.rarities) {
      assert.equal(craftChance(id, level, content), 1, id);
      const results = craftItems({ baseId: 'axe', rarityId: id, count: 20, level: 10, professionLevel: level, seed: `f-${id}` }, content);
      assert.ok(results.every((result) => result.made && Boolean(result.item)), id);
    }
  });

  test('the report names the items made and failed, and the patterns and rarities the System opens', () => {
    const character = newCharacter('warrior', { level: 12 });
    const work = { level: 12, xp: 0, timePoints: 0, messages: [] };
    const results = craftItems({ baseId: 'axe', rarityId: 'common', count: 2, level: 12, professionLevel: 9, seed: 'r' }, content);
    const report = workshopReport(
      {
        base: base('axe'),
        rarityId: 'common',
        results: [...results, { made: false }],
        minutes: 180,
        startedAt: 0,
        endsAt: 10800000,
        seed: 'r',
        stopped: false,
        before: { level: 4, xp: 0 },
        after: { level: 10, xp: 0 },
        character,
        xp: 30,
        work,
      },
      content,
    );
    assert.equal(report.kind, 'items');
    assert.equal(report.placeName, 'Systemowy Warsztat');
    assert.ok(content.workshop.texts.report.includes(report.line));
    assert.deepEqual(report.base, { id: 'axe', name: 'Topór' });
    assert.deepEqual(report.rarity, { id: 'common', name: 'pospolity' });
    assert.equal(report.items.length, 2);
    assert.equal(report.items[0].rarityName, 'pospolity');
    assert.equal(report.failed, 1);
    assert.equal(report.made, 'Wykonano: 2 × Topór.');
    assert.equal(report.failedText, 'Nie udało się: 1 × Topór. Części przepadły, a zasoby obozu wróciły.');
    assert.equal(report.stopped, null);
    assert.equal(report.revealed.length, 19);
    assert.ok(report.revealed.includes('war-axe'));
    assert.ok(report.system.includes('Osiągnięto poziom Rzemiosła: 10'), report.system.join(' | '));
    assert.ok(report.system.includes(`Zdobyto Siłę: +${6 * content.professionsById[content.workshop.profession].statPerLevel}`), report.system.join(' | '));
    assert.ok(report.system.some((line) => line.startsWith('System odsłania nowe wzory: Pałasz, Czekan, Kordelas')));
    assert.ok(report.system.includes('System pozwala już wykonywać przedmioty rzadkości: rzadki'));
    // At the 100th level the System reveals Tier VI (665), the Warsztat's 19.
    const last = workshopReport(
      { base: base('axe'), rarityId: 'common', results: [], minutes: 30, startedAt: 0, endsAt: 1, seed: 'r', stopped: false, before: { level: 99, xp: 0 }, after: { level: 100, xp: 0 }, character, xp: 0, work },
      content,
    );
    assert.equal(last.revealed.length, 19);
    assert.ok(last.revealed.includes('flamberge') && last.revealed.includes('cassock') && !last.revealed.includes('cameo') && !last.revealed.includes('coronation-sword'));
    assert.ok(last.system.some((line) => line.startsWith('System odsłania nowe wzory: Flamberg, Topór dwusieczny, Cinquedea')), last.system.join(' | '));
    // And at the 125th Tier VII (814), now that Rzemiosło goes on to the 200th (825).
    const seventh = workshopReport(
      { base: base('axe'), rarityId: 'common', results: [], minutes: 30, startedAt: 0, endsAt: 1, seed: 'r', stopped: false, before: { level: 124, xp: 0 }, after: { level: 125, xp: 0 }, character, xp: 0, work },
      content,
    );
    assert.equal(seventh.revealed.length, 19);
    assert.ok(seventh.revealed.includes('coronation-sword') && seventh.revealed.includes('safian-boots') && !seventh.revealed.includes('pectoral'));
    assert.ok(seventh.system.includes('Osiągnięto poziom Rzemiosła: 125'), seventh.system.join(' | '));
    assert.ok(seventh.system.some((line) => line.startsWith('System odsłania nowe wzory: Miecz koronacyjny, Nadziak, Baselard')), seventh.system.join(' | '));
    assert.ok(seventh.profession.xpToNext > 0);
  });

  test('narrator quests ask for items only where Rzemiosło works, count the ones made and pay twice as much', () => {
    const character = newCharacter('warrior', { level: 12 });
    const drawn = (hasCrafting, periodId) =>
      Array.from({ length: 60 }, (_, index) => drawQuests(periodId, { character, hasTable: true, hasProfessions: true, hasCrafting, seed: `q${index}` }, content)).flat();
    assert.ok(!drawn(false, 'daily').some((quest) => quest.kind.startsWith('make')));
    assert.ok(!drawn(false, 'weekly').some((quest) => quest.kind.startsWith('make')));
    const daily = drawn(true, 'daily');
    const made = daily.filter((quest) => quest.kind === 'make');
    assert.ok(made.length > 0 && made.every((quest) => quest.count === 1));
    assert.equal(questText(made[0], content), 'Wykonaj 1 przedmiot.');
    // Gold for a level-12 character: (10 + 4 × 12) ± 20%, and twice that here.
    const gold = (quests) => quests.filter((quest) => quest.reward.kind === 'gold').map((quest) => quest.reward.amount);
    assert.ok(gold(made).every((amount) => amount >= 92), gold(made).join());
    assert.ok(gold(daily.filter((quest) => quest.kind === 'explore')).every((amount) => amount <= 70));
    // The week's 10 at level 12's share (weekly.curve).
    // …times the week's targetFactor, to the kind's step (761 C).
    const tuning = content.quests.kinds.find((kind) => kind.id === 'makeAny').weekly;
    const step = tuning.step ?? 1;
    const factor = content.quests.periods.weekly.targetFactor ?? 1;
    const week = Math.max(step, Math.round((Math.round(10 * weekShare(12, 7, content)) * factor) / step) * step);
    const weekly = drawn(true, 'weekly').filter((quest) => quest.kind.startsWith('make'));
    assert.ok(weekly.length > 0 && weekly.every((quest) => quest.kind === 'makeAny' && quest.count === week));
    assert.match(questText(weekly[0], content), new RegExp(`^Wykonaj łącznie ${week} przedmiot(y|ów)\\.$`));
    const quests = {
      daily: { period: 'd', chest: false, quests: [{ kind: 'make', count: 1, progress: 0, claimed: false }] },
      weekly: { period: 'w', chest: false, quests: [{ kind: 'makeAny', count: 5, progress: 1, claimed: false }] },
    };
    const moved = addQuestProgress(quests, { made: 3 });
    assert.equal(moved.daily.quests[0].progress, 1);
    assert.equal(moved.weekly.quests[0].progress, 4);
  });

  test('the end of an order comes as a phone notification', () => {
    const activity = { kind: 'items', areaId: 'system-workbench', endsAt: 2000 };
    const [due] = notificationsDue({ level: 12, activity, buildings: {}, queue: [] }, 1000, 3000, content);
    assert.equal(due.title, 'Koniec wyrobu');
    assert.equal(due.body, 'Przedmioty gotowe: Systemowy Warsztat. Raport czeka na odbiór.');
    assert.equal(due.url, '#/profesje/rzemieslnictwo');
  });
});

describe('the Warsztat through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;
  // What one item takes at the character's level 15 (craftCost): below
  // fullCostLevel a share of its slot's parts and resources (28.11.2026).
  const one = (baseId, rarityId = 'common') => {
    const { parts, resources } = craftCost(base(baseId), rarityId, 1, 15, content);
    return { parts: Object.values(parts)[0], stone: resources.stone, ore: resources['iron-ore'] ?? 0 };
  };
  const swordCost = one('sword');

  beforeEach(async () => {
    ({ cookie } = await signUp('kowalka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kowalka', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare(`UPDATE characters SET level = 15, xp = 0, parts = '{"scraps":30}', resources = '{"wood":50,"stone":200,"iron-ore":40}'`).run();
  });

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  // Moves the current activity `minutes` into the past.
  const age = async (minutes) =>
    (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run();
  const craft = (body) => call('POST', '/api/professions/craft', { cookie, body });
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const parts = (view) => Object.fromEntries(view.crafting.parts.filter((part) => part.count > 0).map((part) => [part.id, part.count]));
  const addItems = async (count) => {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    for (let index = 0; index < count; index++) {
      await database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)')
        .bind(id, JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] }))
        .run();
    }
  };

  test('Rzemiosło opens at character level 15, later than the other professions', async () => {
    await set('level = 14, quests = ?', '{}');
    const before = await character();
    const square = before.professions.list.find((profession) => profession.id === 'crafting');
    assert.deepEqual([square.locked, square.unlockLevel, square.soon], [true, 15, false]);
    // Zielarstwo and Alchemia open with the tab; Górnictwo, Jubilerstwo,
    // Rybołówstwo, Rolnictwo and Gotowanie at 25.
    const open = before.professions.list.filter((profession) => !['crafting', 'mining', 'jewelcrafting', 'fishing', 'farming', 'cooking'].includes(profession.id));
    assert.deepEqual(open.map((profession) => profession.id), ['herbalism', 'alchemy']);
    assert.ok(open.every((profession) => !profession.locked && profession.unlockLevel === 10));
    assert.equal(before.professions.workshop, null);
    const order = await craft({ baseId: 'sword', rarity: 'common', count: 1 });
    assert.equal(order.status, 403);
    assert.equal(order.data.error.message, 'Rzemiosło odblokujesz na poziomie postaci 15.');
    assert.ok(![...before.quests.daily.quests, ...before.quests.weekly.quests].some((quest) => quest.kind.startsWith('make')));
    await set('level = 15');
    const after = await character();
    assert.equal(after.professions.list.find((profession) => profession.id === 'crafting').locked, false);
    assert.ok(after.professions.workshop);
  });

  test('the Warsztat shows the slots with their patterns, what one item takes, and the rarities', async () => {
    const { workshop } = (await character()).professions;
    assert.equal(workshop.place.name, 'Systemowy Warsztat');
    // No cap of its own on an order (the author, 12.11.2026).
    assert.equal('maxCount' in workshop, false);
    assert.deepEqual(workshop.slots.map((slot) => slot.name), ['Broń', 'Pancerz', 'Druga ręka', 'Hełm', 'Rękawice', 'Buty']);
    const [sword, broadsword] = workshop.slots[0].patterns;
    assert.deepEqual(sword, {
      id: 'sword',
      name: 'Miecz',
      level: 1,
      // A weapon's 6 parts cut to the character's level 15, and 1 more for
      // the level, with the resources of those parts.
      parts: swordCost.parts,
      resources: [
        { id: 'stone', name: 'Kamień', amount: swordCost.stone, perPart: 3 },
        { id: 'iron-ore', name: 'Ruda żelaza', amount: swordCost.ore, perPart: 1 },
      ],
      // The items' levels an order may have (3.12.2026) and the parts of
      // the slot, for what one takes at another level.
      levels: { least: 1, most: 15 },
      slotParts: 6,
      // Its kind and classes, with the forms that wear it too (988).
      family: 'sword',
      classIds: ['warrior'],
      classNames: ['Wojownik'],
      formNames: ['Wielki Inkwizytor', 'Pogromca Demonów'],
      classLevel: null,
    });
    assert.deepEqual(broadsword, { id: 'broadsword', level: 10, hidden: true, hint: 'Ukryte przez System do 10. poziomu Rzemiosła.', family: 'sword', classIds: ['warrior'] });
    assert.deepEqual(workshop.levelCost, { fullCostLevel: content.workshop.fullCostLevel, partsLevelStep: content.workshop.partsLevelStep });
    assert.equal(workshop.slots[5].patterns[0].classNames, null);
    const [common, rare] = workshop.rarities;
    assert.deepEqual(common, { id: 'common', name: 'pospolity', color: '#9b9b9b', level: 1, step: 1, part: { id: 'scraps', name: 'Ścinki' }, chance: 1, itemMinutes: 30 });
    assert.equal(rare.hidden, true);
    assert.equal(rare.hint, 'Ukryte przez System do 5. poziomu Rzemiosła.');
  });

  test('an order has as many items as the parts and the resources allow, however long it takes', async () => {
    // The author, 12.11.2026: "Zrób warsztat i szlifiernie zalezna od czesci
    // i materialow po prostu", "bez ograniczeń czasowych". Before, 5 items
    // at most, 2.5 h at the profession's first level.
    await set(`parts = '{"scraps":${20 * swordCost.parts}}', resources = '{"stone":${20 * swordCost.stone},"iron-ore":${20 * swordCost.ore}}'`);
    const started = await craft({ baseId: 'sword', rarity: 'common', count: 20 });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    assert.deepEqual([started.data.character.activity.count, started.data.character.activity.minutes], [20, 600]);
    assert.deepEqual(parts(started.data.character), {});
    await call('POST', '/api/hunts/cancel', { cookie });
    // One more than the parts allow is refused by the parts alone.
    assert.equal((await craft({ baseId: 'sword', rarity: 'common', count: 21 })).data.error.code, 'no_parts');
  });

  test('an order checks the pattern, the rarity, the count, the parts and the resources, not the bag, and takes it all at the start', async () => {
    const error = async (body) => (await craft(body)).data.error?.code;
    assert.equal(await error({ baseId: 'broadsword', rarity: 'common', count: 1 }), 'unknown_pattern');
    assert.equal(await error({ baseId: 'ring', rarity: 'common', count: 1 }), 'unknown_pattern');
    assert.equal(await error({ baseId: 'sword', rarity: 'rare', count: 1 }), 'unknown_rarity');
    assert.equal(await error({ baseId: 'sword', rarity: 'common', count: 0 }), 'invalid_count');
    assert.equal(await error({ baseId: 'sword', rarity: 'common', count: 1.5 }), 'invalid_count');
    assert.equal((await craft({ baseId: 'sword', rarity: 'common', count: 1 })).data.error === undefined, true);
    await call('POST', '/api/hunts/cancel', { cookie });
    await set(`parts = '{"scraps":${swordCost.parts - 1}}'`);
    assert.equal(await error({ baseId: 'sword', rarity: 'common', count: 1 }), 'no_parts');
    await set(`parts = '{"scraps":30}', resources = '{"stone":${swordCost.stone - 1},"iron-ore":40}'`);
    const short = await craft({ baseId: 'sword', rarity: 'common', count: 1 });
    assert.equal(short.data.error.code, 'no_resources');
    assert.equal(short.data.error.message, `Brakuje zasobów: Kamień (potrzeba ${swordCost.stone}).`);
    await set(`resources = '{"wood":50,"stone":200,"iron-ore":40}'`);
    // A full bag stops nothing: the items wait in the Przechowalnia (842).
    await addItems(30);
    assert.equal((await craft({ baseId: 'sword', rarity: 'common', count: 3 })).status, 201);
    await call('POST', '/api/hunts/cancel', { cookie });

    await set('hp = 1');
    const started = await craft({ baseId: 'sword', rarity: 'common', count: 2 });
    assert.equal(started.status, 201);
    const after = started.data.character;
    assert.deepEqual(after.activity.base, { id: 'sword', name: 'Miecz' });
    assert.equal(after.activity.kind, 'items');
    assert.equal(after.activity.placeName, 'Systemowy Warsztat');
    assert.equal(after.activity.rarityName, 'pospolity');
    assert.equal(after.activity.count, 2);
    assert.equal(after.activity.minutes, 60);
    // The parts and resources of two swords at the character's level 15.
    assert.deepEqual(parts(after), { scraps: 30 - 2 * swordCost.parts });
    assert.deepEqual(after.resources, { wood: 50, stone: 200 - 2 * swordCost.stone, 'iron-ore': 40 - 2 * swordCost.ore });
    assert.ok(after.regen, 'HP keeps coming back while crafting');
    const hunt = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 1 } });
    assert.equal(hunt.data.error.message, 'Postać wykonuje przedmioty. Poczekaj na koniec wyrobu.');
    assert.equal((await craft({ baseId: 'sword', rarity: 'common', count: 1 })).status, 409);
  });

  // The author, 3.12.2026: „żeby poza tierem była opcja wybrania poziomu
  // przedmiotu (co pozwalałoby na sprzedaż później niższym poziomowo
  // postaciom)” and „by poziom przedmiotu nie był niższy niż poziom
  // wynikający z tieru przedmiotu”.
  test('an order\'s items of a level chosen from the pattern\'s Tier up to the character\'s own, taking what that level takes', async () => {
    await set(`level = 60, professions = '{"crafting":{"level":30,"xp":0}}', parts = '{"scraps":200}', resources = '{"wood":500,"stone":2000,"iron-ore":500}'`);
    const { workshop } = (await character()).professions;
    const pattern = (id) => workshop.slots.flatMap((slot) => slot.patterns).find((each) => each.id === id);
    assert.deepEqual([pattern('sword').levels, pattern('saber').levels], [{ least: 1, most: 60 }, { least: 25, most: 60 }]);
    // What the page counts for each level is what the order takes.
    for (const each of workshop.slots.flatMap((slot) => slot.patterns).filter((one) => !one.hidden)) {
      for (let level = each.levels.least; level <= each.levels.most; level++) {
        const { parts, resources } = craftCost(base(each.id), 'common', 1, level, content);
        const page = patternCost(each, level, workshop.levelCost);
        assert.deepEqual([page.parts, Object.fromEntries(page.resources.map((one) => [one.id, one.amount]))], [Object.values(parts)[0], resources], `${each.id} at ${level}`);
      }
    }
    const error = async (body) => (await craft({ rarity: 'common', count: 1, ...body })).data.error;
    for (const level of [0, 61, 1.5, '10']) assert.equal((await error({ baseId: 'sword', level })).code, 'invalid_level', String(level));
    assert.equal((await error({ baseId: 'saber', level: 24 })).message, 'Wybierz poziom przedmiotów od 25 do 60.');
    // Two swords of the 10th level: the parts and resources of that level.
    const started = await craft({ baseId: 'sword', rarity: 'common', count: 2, level: 10 });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    const ten = craftCost(base('sword'), 'common', 2, 10, content);
    assert.deepEqual(parts(started.data.character), { scraps: 200 - ten.parts.scraps });
    assert.deepEqual(started.data.character.resources, { wood: 500, stone: 2000 - ten.resources.stone, 'iron-ore': 500 - ten.resources['iron-ore'] });
    const options = async () => JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    assert.equal((await options()).level, 10);
    // Made, they are of the 10th level.
    await age(60);
    const report = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(report.status, 200, JSON.stringify(report.data));
    assert.deepEqual(report.data.report.items.map((item) => [item.base, item.level]), [['sword', 10], ['sword', 10]]);
    // Without a level, the character's own; a saber at the Tier's 25th.
    await set(`parts = '{"scraps":200}'`);
    assert.equal((await craft({ baseId: 'saber', rarity: 'common', count: 1 })).status, 201);
    assert.equal((await options()).level, 60);
    await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal((await craft({ baseId: 'saber', rarity: 'common', count: 1, level: 25 })).status, 201);
    assert.equal((await options()).level, 25);
  });

  test('the parts of the table\'s orders done by now count, and the queue keeps the rest', async () => {
    const now = Date.now();
    const queue = [
      { id: 'a', kind: 'material', key: 'wolf-pelt:common', count: 1, partId: 'scraps', parts: 1, bonus: 0, startsAt: now - 7200000, endsAt: now - 3600000 },
      { id: 'b', kind: 'material', key: 'wolf-pelt:common', count: 3, partId: 'scraps', parts: 3, bonus: 0, startsAt: now - 3600000, endsAt: now + 3600000 },
    ];
    // A part short of a sword without the order done.
    await set(`parts = '{"scraps":${swordCost.parts - 1}}', crafting = ?`, JSON.stringify(queue));
    const started = await craft({ baseId: 'sword', rarity: 'common', count: 1 });
    assert.equal(started.status, 201);
    assert.deepEqual(parts(started.data.character), {});
    assert.deepEqual(started.data.character.crafting.queue.map((order) => order.id), ['b']);
  });

  test('the report brings the items into the Przechowalnia, the profession\'s levels, the quests and the character\'s XP', async () => {
    const now = Date.now();
    const quest = (kind, count) => ({ kind, count, progress: 0, reward: { kind: 'gold', amount: 10 }, claimed: false });
    // A week as drawn now (`scaled`), kept as it is.
    const period = (periodId, quests) => ({ period: questPeriod(periodId, now, content).key, chest: false, quests, ...(periodId === 'weekly' && { scaled: true }) });
    await set('quests = ?', JSON.stringify({ daily: period('daily', [quest('make', 1)]), weekly: period('weekly', [quest('makeAny', 5)]) }));
    await craft({ baseId: 'axe', rarity: 'common', count: 2 });
    await age(120);
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200);
    const { report, character: after } = claimed.data;
    assert.equal(report.kind, 'items');
    assert.equal(report.minutes, 60);
    assert.equal(report.items.length, 2);
    // The rarity ordered, or by luck one or two above it (the server's seed).
    assert.ok(report.items.every((item) => item.base === 'axe' && item.level === 15 && ['common', 'rare', 'unique'].includes(item.rarity)));
    assert.equal(report.failed, 0);
    assert.equal(report.made, 'Wykonano: 2 × Topór.');
    // An hour of work: L × levelMinutes a level (10 + 20 + 30 to the 4th since 0.3.87).
    const crafted = workProfession(content.professionsById.crafting, { level: 1, xp: 0 }, 60);
    assert.equal(report.profession.levelAfter, crafted.level);
    assert.ok(report.summary.xp > 0);
    assert.equal(after.activity, null);
    assert.equal(report.stored, 'Gotowe przedmioty czekają w Przechowalni, poza plecakiem.');
    assert.equal(after.bag.filter((item) => item.base === 'axe').length, 0);
    assert.equal(after.professions.storage.items.filter((item) => item.base === 'axe').length, 2);
    assert.equal(after.professions.list[2].level, crafted.level);
    assert.equal(after.stats.find((stat) => stat.id === 'strength').sources.professions, (crafted.level - 1) * content.professionsById[content.workshop.profession].statPerLevel);
    // Nothing comes back from an order made in full.
    const axe = one('axe');
    assert.deepEqual(parts(after), { scraps: 30 - 2 * axe.parts });
    assert.deepEqual(after.resources, { wood: 50, stone: 200 - 2 * axe.stone, 'iron-ore': 40 - 2 * axe.ore });
    const { data } = await call('GET', '/api/reports', { cookie });
    assert.equal(data.reports[0].kind, 'items');
    assert.deepEqual(data.reports[0].items, [{ name: 'Topór', count: 2 }]);
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 409);
    // The narrator's quests for items count the two.
    const stored = JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
    assert.deepEqual([stored.daily.quests[0].progress, stored.weekly.quests[0].progress], [1, 2]);
  });

  test('a failed item loses its parts and gives back its resources', async () => {
    await set(`professions = '{"crafting":{"level":120,"xp":0}}', parts = '{"star-shard":30}', resources = '{"wood":100,"stone":2000,"iron-ore":500}'`);
    // One takes 12 hours, so a queue of 15 holds no more of them (2.01.2027).
    assert.equal((await craft({ baseId: 'helmet', rarity: 'divine', count: 2 })).data.error.code, 'queue_too_long');
    assert.equal((await craft({ baseId: 'helmet', rarity: 'divine', count: 1 })).data.character.activity.minutes, 720);
    await age(10000);
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(report.items.length + report.failed, 1);
    assert.ok(report.items.every((item) => item.rarity === 'divine'));
    // The parts of the helmet at level 15, and stone 3 × the slot's parts
    // at that level × step 7 and iron ore 1 × those parts × 7.
    const helmet = one('helmet', 'divine');
    assert.deepEqual(parts(after), { 'star-shard': 30 - helmet.parts });
    assert.equal(after.resources.stone, 2000 - helmet.stone + helmet.stone * report.failed);
    assert.equal(after.resources['iron-ore'], 500 - helmet.ore + helmet.ore * report.failed);
    assert.equal(report.failedText === null, report.failed === 0);
  });

  test('called back early, the character keeps the items done and gets back the parts and resources for the rest', async () => {
    await craft({ baseId: 'sword', rarity: 'common', count: 3 });
    const none = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(none.status, 200);
    assert.equal(none.data.report, null);
    assert.deepEqual(parts(none.data.character), { scraps: 30 });
    assert.deepEqual(none.data.character.resources, { wood: 50, stone: 200, 'iron-ore': 40 });
    assert.equal(none.data.character.professions.list[2].xp, 0);

    await craft({ baseId: 'sword', rarity: 'common', count: 3 });
    await age(40);
    const { report, character: after } = (await call('POST', '/api/hunts/cancel', { cookie })).data;
    assert.equal(report.kind, 'items');
    assert.equal(report.minutes, 40);
    assert.equal(report.items.length, 1);
    assert.equal(report.stopped, 'Wyrób przerwany. Części i zasoby na resztę wróciły.');
    assert.equal(report.profession.xp, 40);
    assert.equal(after.activity, null);
    // The parts of three swords taken, those of the two not done back.
    assert.deepEqual(parts(after), { scraps: 30 - swordCost.parts });
    assert.deepEqual(after.resources, { wood: 50, stone: 200 - swordCost.stone, 'iron-ore': 40 - swordCost.ore });
    assert.equal(after.professions.storage.items.filter((item) => item.base === 'sword').length, 1);
  });

  test('Time Points skip an order', async () => {
    await craft({ baseId: 'gloves', rarity: 'common', count: 1 });
    const skipped = await call('POST', '/api/time/skip', { cookie, body: { target: 'activity' } });
    assert.equal(skipped.status, 200);
    assert.equal(skipped.data.spent, 30);
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.report.kind, 'items');
  });
});

describe('the Warsztat switched off', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'off' });

  test('Rzemiosło waits as "Wkrótce": no Warsztat, no orders and no quests for items', async () => {
    const { cookie } = await signUp('zamknieta');
    await call('POST', '/api/character', { cookie, body: { name: 'Zamknieta', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare(`UPDATE characters SET level = 12, xp = 0, parts = '{"scraps":30}', resources = '{"stone":200,"iron-ore":40}'`).run();
    const { professions, quests } = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual(professions.list.map((profession) => [profession.id, profession.soon]), [
      ['herbalism', false],
      ['alchemy', false],
      ['crafting', true],
      ['mining', false],
      ['jewelcrafting', false],
      ['fishing', false],
      ['farming', false],
      ['cooking', false],
    ]);
    assert.equal(professions.workshop, null);
    const order = await call('POST', '/api/professions/craft', { cookie, body: { baseId: 'sword', rarity: 'common', count: 1 } });
    assert.equal(order.status, 404);
    assert.ok(![...quests.daily.quests, ...quests.weekly.quests].some((quest) => quest.kind.startsWith('make')));
  });
});

describe('the Warsztat, step 2, in the engine', () => {
  // The data with another fullCostLevel: 100 and 50 are the variants A and
  // B of 1279 (DECISIONS.md, „Rzemiosło: koszty rosną z poziomem
  // przedmiotu”).
  const fullAt = (fullCostLevel) => ({ ...content, workshop: { ...content.workshop, fullCostLevel } });
  const slotBases = Object.keys(content.workshop.parts).map((slot) => craftableBases(content).find((candidate) => candidate.slot === slot));

  test('an item takes one more part every 10 item levels, and below fullCostLevel only a share of its slot\'s parts and resources', () => {
    const levels = [1, 9, 10, 15, 25, 50, 75, 99, 100, 500];
    assert.deepEqual(levels.map((level) => craftParts(base('sword'), level, fullAt(100))), [1, 1, 2, 2, 4, 8, 12, 15, 16, 56]);
    assert.deepEqual(levels.map((level) => craftParts(base('helmet'), level, fullAt(100))), [1, 1, 2, 2, 3, 7, 10, 13, 14, 54]);
    assert.deepEqual(levels.map((level) => craftParts(base('sword'), level, fullAt(50))), [1, 2, 3, 3, 5, 11, 13, 15, 16, 56]);
    assert.deepEqual(levels.map((level) => craftParts(base('helmet'), level, fullAt(50))), [1, 1, 2, 3, 4, 9, 11, 13, 14, 54]);
    assert.equal(craftParts(base('gloves'), 510, content), 54);
    // The player's legendary helmet at the 25th level: 3 Bursztyny, 15 stone
    // and 5 iron ore in A, 4, 30 and 10 in B (before: 6, 60 and 20).
    assert.deepEqual(craftCost(base('helmet'), 'legendary', 1, 25, fullAt(100)), { parts: { amber: 3 }, resources: { stone: 15, 'iron-ore': 5 } });
    assert.deepEqual(craftCost(base('helmet'), 'legendary', 1, 25, fullAt(50)), { parts: { amber: 4 }, resources: { stone: 30, 'iron-ore': 10 } });
    // From fullCostLevel on, as before it.
    assert.deepEqual(craftCost(base('sword'), 'common', 2, 100, fullAt(100)), { parts: { scraps: 32 }, resources: { stone: 36, 'iron-ore': 12 } });
    assert.deepEqual(craftCost(base('sword'), 'common', 2, 15, fullAt(1)), { parts: { scraps: 14 }, resources: { stone: 36, 'iron-ore': 12 } });
    // A higher item never takes less, and every item takes a part of its
    // slot and some stone, and its family's resource.
    for (const fullCostLevel of [content.workshop.fullCostLevel, 100, 50]) {
      for (const each of [...slotBases, base('bow')]) {
        let before = { parts: 1, stone: 1, extra: 0 };
        for (let level = 1; level <= 510; level++) {
          const { parts, resources } = craftCost(each, 'epic', 1, level, fullAt(fullCostLevel));
          const now = { parts: Object.values(parts)[0], stone: resources.stone, extra: resources.wood ?? resources['iron-ore'] ?? 0 };
          assert.ok(now.parts >= before.parts && now.stone >= before.stone && now.extra >= before.extra, `${each.id} at ${level}, full at ${fullCostLevel}`);
          before = now;
        }
      }
    }
  });

  // The author's rule (R16): the parts of an item cost more at the Skup
  // złomu than the dealer pays for that item, for every rarity, slot, level
  // of the Skup złomu (which raises what he pays too) and item level, and
  // the upgrades an item comes with add nothing to his price. It holds for
  // any fullCostLevel, as an item takes at least one part of its slot: the
  // data's, those of the variants A and B (1279) and the extremes.
  test('the parts of a made item cost more than the scrapper pays for it', () => {
    const bench = content.buildingsById['scrap-bench'];
    for (const fullCostLevel of new Set([content.workshop.fullCostLevel, 100, 50, 1, 510])) {
      const data = fullAt(fullCostLevel);
      for (let level = 1; level <= bench.maxLevel; level++) {
        const bonus = campBonus({ 'scrap-bench': level }, 'sellPrice', content);
        for (const { partId, price } of shopOffer(level, content)) {
          const rarityId = content.partsById[partId].rarity;
          for (const each of slotBases) {
            for (let itemLevel = 1; itemLevel <= 510; itemLevel++) {
              const parts = craftParts(each, itemLevel, data);
              const item = { base: each.id, slot: each.slot, level: itemLevel, rarity: rarityId, affixes: [], upgrade: 5, crafted: { parts, upgrade: 5 } };
              assert.ok(price * parts > sellPrice(item, content, bonus), `${each.id} ${partId} at level ${level}, item level ${itemLevel}, full at ${fullCostLevel}`);
            }
          }
        }
      }
    }
  });

  test('from level 10 of the profession a made item may come out upgraded, up to +5 from level 80', () => {
    assert.deepEqual(craftUpgrades(9, content), []);
    const first = craftUpgrades(10, content);
    assert.deepEqual(first.map((tier) => tier.upgrade), [1]);
    near(first[0].chance, 0.1);
    near(craftUpgrades(30, content)[0].chance, 0.2 * (1 - 0.0625));
    const top = craftUpgrades(100, content);
    assert.deepEqual(top.map((tier) => tier.upgrade), [1, 2, 3, 4, 5]);
    near(top[4].chance, 0.02);
    near(top[3].chance, 0.98 * 0.05);
    assert.ok(top.reduce((sum, tier) => sum + tier.chance, 0) < 0.65);
    // Every tier has reached its max by the 100th, so the 200th (825) adds nothing.
    assert.deepEqual(craftUpgrades(200, content), top);

    // Below level 10 nothing comes out upgraded; each item keeps its parts
    // and the upgrade it came with.
    const order = (professionLevel, seed) => craftItems({ baseId: 'sword', rarityId: 'common', count: 5, level: 20, professionLevel, seed }, content);
    const plain = order(9, 'u').map((result) => result.item);
    assert.ok(plain.every((item) => item.upgrade === undefined && item.crafted.parts === craftParts(base('sword'), 20, content) && item.crafted.upgrade === 0));
    let upgraded = 0;
    for (let index = 0; index < 200; index++) {
      for (const { item } of order(100, `u${index}`)) {
        assert.equal(item.upgrade ?? 0, item.crafted.upgrade);
        if (item.upgrade) upgraded += 1;
      }
    }
    const share = upgraded / 1000;
    assert.ok(share > 0.52 && share < 0.67, String(share));
  });

  test('a made item taken apart gives back half its parts, and the Kowadło\'s upgrades above those it came with, up to three fifths', () => {
    const made = { base: 'sword', rarity: 'rare', level: 25, upgrade: 2, crafted: { parts: 8, upgrade: 2 } };
    assert.deepEqual(salvageYield(made, content), { partId: 'straps', count: 4 });
    assert.equal(salvageYield({ ...made, crafted: { parts: 20, upgrade: 2 }, upgrade: 3 }, content).count, 11);
    // Never more than three fifths of the parts it took.
    assert.equal(salvageYield({ ...made, crafted: { parts: 20, upgrade: 2 }, upgrade: 7 }, content).count, 12);
    assert.equal(salvageYield({ ...made, upgrade: 5 }, content).count, 4);
    for (let parts = 1; parts <= 60; parts += 1) {
      for (let upgrade = 0; upgrade <= 10; upgrade += 1) assert.ok(salvageYield({ ...made, upgrade, crafted: { parts, upgrade: 0 } }, content).count <= (parts * 3) / 5, `${parts} +${upgrade}`);
    }
    assert.equal(salvageYield({ ...made, upgrade: 1 }, content).count, 4);
    assert.equal(salvageYield({ ...made, crafted: { parts: 9, upgrade: 2 } }, content).count, 4);
    // Loot is taken apart as before: 2 + 25 / 10 + 2.
    assert.equal(salvageYield({ base: 'sword', rarity: 'rare', level: 25, upgrade: 2 }, content).count, 6);
  });

  test('the scrapper pays for the upgrades of a made item only above those it came with', () => {
    const loot = { base: 'sword', slot: 'weapon', rarity: 'rare', level: 25, affixes: [], upgrade: 3 };
    const made = { ...loot, crafted: { parts: 8, upgrade: 3 } };
    assert.equal(sellPrice(made, content), sellPrice({ ...loot, upgrade: 0 }, content));
    assert.ok(sellPrice(loot, content) > sellPrice(made, content));
    assert.equal(sellPrice({ ...made, upgrade: 4 }, content) - sellPrice(made, content), Math.round(itemUpgradeCost(made, 4, content).gold * content.balance.upgrades.sellRefund));
  });

  test('a Zwój ochronny turns a break on the Kowadło into a failure, with the lost level', () => {
    // Draws that fail the try and then break the item.
    const draws = () => {
      const values = [false, true];
      return { chance: () => values.shift() };
    };
    const item = { base: 'sword', rarity: 'rare', level: 25, affixes: [], upgrade: 7 };
    assert.deepEqual(rollUpgrade(item, draws(), content), { result: 'broken', upgrade: 7 });
    assert.deepEqual(rollUpgrade(item, draws(), content, { warded: true }), { result: 'failure', upgrade: 6, saved: true });
    const success = { chance: () => true };
    assert.deepEqual(rollUpgrade(item, success, content, { warded: true }), { result: 'success', upgrade: 8 });
  });

  test('Zwoje ochronne take two shards each and an hour at level 1, less with each level', () => {
    assert.deepEqual(scrollCost(3, content), { parts: { shards: 6 } });
    near(scrollMinutes(25, content), 45.6);
    assert.equal(scrollOrderMinutes(3, 25, content), 137);
    assert.equal(scrollOrderMinutes(5, 100, content), 150);
  });

  test('taking apart an item of a later pattern teaches it once, and only for gear the Warsztat makes', () => {
    assert.equal(patternFrom({ base: 'broadsword' }, [], content), 'broadsword');
    assert.equal(patternFrom({ base: 'coronation-sword' }, [], content), 'coronation-sword');
    assert.equal(patternFrom({ base: 'broadsword' }, ['broadsword'], content), null);
    assert.equal(patternFrom({ base: 'sword' }, [], content), null);
    assert.equal(patternFrom({ base: 'ring' }, [], content), null);
    const known = (learned) => knownPatterns(1, learned, content).map((pattern) => pattern.id);
    assert.ok(!known([]).includes('broadsword'));
    assert.ok(known(['broadsword']).includes('broadsword'));
  });

  // The author: "10 Ścinek = 1 Rzemień jeśli to adekwatne". Ten for one
  // keeps the rarer parts earned (a Gwiezdny odprysk would take a million
  // Ścinki), and buying a part at the Skup złomu always costs less than
  // buying the parts it is had for.
  test('ten parts of a rarity go for one of the next, never cheaper than at the dealer', () => {
    assert.equal(partSource('scraps', content), null);
    assert.deepEqual(partSource('straps', content), { partId: 'scraps', rate: 10 });
    assert.deepEqual(partSource('star-shard', content), { partId: 'bloodstone', rate: 10 });
    const block = (changes) => partExchangeBlock({ parts: { scraps: 100 }, partId: 'straps', count: 10, ...changes }, content)?.code ?? null;
    assert.equal(block({}), null);
    assert.equal(block({ count: 1 }), null);
    assert.equal(block({ parts: { scraps: 99 } }), 'not_enough');
    assert.equal(block({ partId: 'fittings' }), 'not_enough');
    // Any whole number at once, as many as the parts allow (a player through
    // the author, 13.12.2026): the data's counts are the quick buttons only.
    assert.equal(block({ count: 5 }), null);
    assert.equal(block({ count: 11 }), 'not_enough');
    assert.deepEqual([0, -1, 2.5, '1', undefined, Number.MAX_SAFE_INTEGER + 1].map((count) => block({ count })), Array(6).fill('invalid_count'));
    assert.deepEqual(['scraps', 'nothing', 'toString', undefined].map((partId) => block({ partId })), Array(4).fill('invalid_part'));
    assert.equal(partExchangeBlock({ parts: { scraps: 99 }, partId: 'straps', count: 10 }, content).message, 'Brakuje części: Ścinki (potrzeba 100).');
    for (let level = 1; level <= content.buildingsById['scrap-bench'].maxLevel; level++) {
      for (const part of content.parts.slice(1)) {
        const source = partSource(part.id, content);
        assert.ok(source.rate * partPrice(source.partId, level, content) > partPrice(part.id, level, content), `${part.id} at level ${level}`);
      }
    }
  });

  test('the dealer sells a character 30 scraps a day, fewer of the rarer parts, and more again from midnight', () => {
    const ids = ['scraps', 'straps', 'fittings', 'shards', 'amber', 'bloodstone', 'star-shard'];
    assert.deepEqual(ids.map((id) => shopLeft(id, {}, content)), [30, 20, 10, 5, 3, 2, 1]);
    const block = (changes) => shopBlock({ level: 10, gold: 100000, partId: 'scraps', count: 10, ...changes }, content);
    assert.equal(block({ bought: { scraps: 20 } }), null);
    assert.equal(block({ bought: { scraps: 21 } }).message, 'Złomiarz sprzeda Ci dziś jeszcze 9 szt.: Ścinki.');
    assert.equal(block({ bought: { scraps: 30 }, count: 1 }).message, 'Złomiarz nie sprzeda Ci już dziś więcej: Ścinki. Wróć jutro.');
    assert.equal(block({ partId: 'star-shard', count: 1, bought: { 'star-shard': 1 } }).code, 'daily_limit');
    assert.equal(block({ partId: 'star-shard', count: 1, bought: { scraps: 30 } }), null);
    const now = Date.UTC(2026, 9, 27, 12);
    assert.deepEqual(shopBought({ day: shopDay(now, content), parts: { scraps: 5 } }, now, content), { scraps: 5 });
    assert.deepEqual(shopBought({ day: shopDay(now - 86400000, content), parts: { scraps: 5 } }, now, content), {});
  });
});

describe('the Warsztat, step 2, through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('platnerz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Platnerz', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare(`UPDATE characters SET level = 15, xp = 0, gold = 100000, parts = '{"scraps":30,"shards":20}', resources = '{"wood":50,"stone":200,"iron-ore":400}'`).run();
  });

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const age = async (minutes) =>
    (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run();
  const craft = (body) => call('POST', '/api/professions/craft', { cookie, body });
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const addItem = async (item) => {
    const database = await db();
    return (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run()).meta.last_row_id;
  };
  const build = async (buildingId, level) =>
    (await db())
      .prepare(
        'INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, ?, ?, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level',
      )
      .bind(buildingId, level)
      .run();

  test('Zwoje ochronne from level 40 of the profession (0.8.3): shards only, always made, kept for the Kowadło', async () => {
    const locked = await craft({ scroll: true, count: 2 });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.message, 'Ukryte przez System do 40. poziomu Rzemiosła.');
    const hidden = (await character()).professions.workshop.scroll;
    assert.deepEqual([hidden.hidden, hidden.owned, hidden.name], [true, 0, 'Zwój ochronny']);

    await set(`professions = '{"crafting":{"level":40,"xp":0}}'`);
    const { scroll } = (await character()).professions.workshop;
    assert.deepEqual([scroll.part.name, scroll.parts, scroll.minutes], ['Okruchy kryształu', 2, 36.6]);
    const started = await craft({ scroll: true, count: 3 });
    assert.equal(started.status, 201);
    const { activity } = started.data.character;
    assert.deepEqual([activity.base.name, activity.scroll, activity.count, activity.minutes], ['Zwój ochronny', true, 3, 110]);
    await age(110);
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(report.made, 'Wykonano: 3 × Zwój ochronny.');
    assert.deepEqual([report.scrolls, report.items.length, report.failed, report.rarity], [3, 0, 0, null]);
    assert.equal(after.scrolls, 3);
    assert.equal(after.professions.workshop.scroll.owned, 3);
    assert.equal(after.crafting.parts.find((part) => part.id === 'shards').count, 14);
    const { data } = await call('GET', '/api/reports', { cookie });
    assert.deepEqual(data.reports[0].items, [{ name: 'Zwój ochronny', count: 3 }]);
  });

  test('a scroll order called back early keeps the scrolls done and gives back the shards for the rest', async () => {
    await set(`professions = '{"crafting":{"level":40,"xp":0}}'`);
    await craft({ scroll: true, count: 3 });
    await age(50);
    const { report, character: after } = (await call('POST', '/api/hunts/cancel', { cookie })).data;
    assert.equal(report.scrolls, 1);
    assert.equal(after.scrolls, 1);
    assert.equal(after.crafting.parts.find((part) => part.id === 'shards').count, 18);
  });

  test('a Zwój ochronny on the Kowadło is used only where the item may break, and saves it', async () => {
    await build('anvil', 10);
    const itemId = await addItem({ base: 'sword', slot: 'weapon', level: 15, rarity: 'common', affixes: [], damage: { min: 5, max: 9 }, upgrade: 3 });
    const upgrade = (body) => call('POST', `/api/items/${itemId}/upgrade`, { cookie, body });
    const none = await upgrade({ ward: true });
    assert.equal(none.status, 200);
    assert.equal(none.data.upgrade.warded, undefined);

    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 7)").run();
    const missing = await upgrade({ ward: true });
    assert.equal(missing.data.error.code, 'no_scroll');
    // A break would come about once in 15 tries at +7 without the scroll;
    // from +5 on, each upgrade takes a material of the item's rarity too.
    await set(`scrolls = 40, resources = '{"iron-ore":100000}', materials = '{"wolf-pelt:common":1000}'`);
    for (let index = 0; index < 40; index++) {
      await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 7)").run();
      const { data } = await upgrade({ ward: true });
      assert.equal(data.upgrade.warded, true);
      assert.notEqual(data.upgrade.result, 'broken');
      if (data.upgrade.saved) assert.equal(data.upgrade.to, 6);
      assert.equal(data.character.scrolls, 39 - index);
    }
    assert.ok((await character()).bag.some((item) => item.id === itemId), 'the sword is still there');
  });

  test('taking apart an item of a later pattern teaches it in the Warsztat, and the card says so', async () => {
    await build('craft-table', 1);
    const itemId = await addItem({ base: 'broadsword', slot: 'weapon', level: 15, rarity: 'common', affixes: [], damage: { min: 6, max: 10 } });
    const card = (await character()).bag.find((item) => item.id === itemId);
    assert.deepEqual([card.salvage.pattern, card.salvage.patternAt], ['Pałasz', 'w Warsztacie']);
    const { status, data } = await call('POST', `/api/items/${itemId}/salvage`, { cookie, body: {} });
    assert.equal(status, 200);
    assert.deepEqual([data.salvage.pattern, data.salvage.patternAt], ['Pałasz', 'w Warsztacie']);
    const broadsword = data.character.professions.workshop.slots[0].patterns.find((pattern) => pattern.id === 'broadsword');
    assert.equal(broadsword.learned, true);
    assert.equal(broadsword.parts, craftParts(base('broadsword'), 15, content));
    assert.equal((await craft({ baseId: 'broadsword', rarity: 'common', count: 1 })).status, 201);
  });

  test('a made item taken apart gives back half its parts', async () => {
    await build('craft-table', 1);
    const itemId = await addItem({ base: 'sword', slot: 'weapon', level: 15, rarity: 'common', affixes: [], damage: { min: 5, max: 9 }, crafted: { parts: 7, upgrade: 0 } });
    assert.equal((await character()).bag.find((item) => item.id === itemId).salvage.parts, 3);
  });

  // A player's report (6.12.2026): a legendary item from the Warsztat gave
  // crystal shards, not amber, with nothing on its card to say why. Since
  // the author's word of 22.12.2026 it gives its own rarity, fewer of them.
  test('a made item luck made rarer gives parts of its own rarity, one for every 8 it took, and its card says so', async () => {
    await build('craft-table', 1);
    const sword = { base: 'sword', slot: 'weapon', level: 15, affixes: [], damage: { min: 5, max: 9 } };
    const rarer = await addItem({ ...sword, rarity: 'rare', crafted: { parts: 7, rarity: 'common', upgrade: 0 } });
    const ordered = await addItem({ ...sword, rarity: 'common', crafted: { parts: 7, rarity: 'common', upgrade: 0 } });
    const found = await addItem({ ...sword, rarity: 'rare' });
    const card = async (id) => (await character()).bag.find((item) => item.id === id).salvage;
    const lucky = await card(rarer);
    assert.deepEqual([lucky.part, lucky.parts, lucky.rate, lucky.chance], ['Rzemienie', 0, 8, { percent: 87.5, otherwise: { part: 'Ścinki', parts: 3 } }]);
    assert.deepEqual([(await card(ordered)).parts, (await card(ordered)).rate], [3, undefined]);
    assert.deepEqual([(await card(found)).part, (await card(found)).rate], ['Rzemienie', undefined]);
  });

  test('parts go for one of the next rarity at once, also while the character works, with the table\'s parts done by now', async () => {
    const exchange = (partId, count) => call('POST', '/api/professions/exchange', { cookie, body: { partId, count } });
    // Ścinki, Rzemienie and Okruchy kryształu.
    const owned = (view) => ['scraps', 'straps', 'shards'].map((id) => view.crafting.parts.find((part) => part.id === id).count);
    const card = (await character()).professions.workshop.exchange;
    assert.deepEqual([card.title, card.rate, card.counts], ['Wymiana części', 10, [1, 10]]);
    assert.deepEqual(card.parts.slice(0, 2), [{ id: 'straps', from: 'scraps' }, { id: 'fittings', from: 'straps' }]);
    assert.equal(card.parts.length, content.parts.length - 1);
    assert.equal((await exchange('scraps', 1)).status, 400);
    assert.equal((await exchange('straps', 0)).data.error.code, 'invalid_count');
    const short = await exchange('fittings', 1);
    assert.deepEqual([short.status, short.data.error.message], [409, 'Brakuje części: Rzemienie (potrzeba 10).']);
    const first = await exchange('straps', 1);
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.exchanged, { from: 'scraps', partId: 'straps', given: 10, count: 1 });
    assert.deepEqual(owned(first.data.character), [20, 1, 20]);
    // Two taps at once: each exchange made takes its parts once.
    const taps = await Promise.all([exchange('straps', 1), exchange('straps', 1)]);
    const made = taps.filter((tap) => tap.status === 200).length;
    assert.ok(made >= 1);
    assert.deepEqual(owned(await character()), [20 - 10 * made, 1 + made, 20]);
    // While the character is away, with 5 Ścinki and a table's order of 15
    // done by now: they count, and the queue keeps the rest.
    const now = Date.now();
    const done = { id: 'a', kind: 'material', key: 'wolf-pelt:common', count: 15, partId: 'scraps', parts: 15, bonus: 0, startsAt: now - 7200000, endsAt: now - 3600000 };
    const later = { ...done, id: 'b', startsAt: now - 3600000, endsAt: now + 3600000 };
    await set("parts = '{\"scraps\":5,\"shards\":20}', crafting = ?", JSON.stringify([done, later]));
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } })).status, 201);
    const away = await exchange('straps', 1);
    assert.equal(away.status, 200);
    assert.deepEqual(owned(away.data.character), [10, 1, 20]);
    assert.deepEqual(away.data.character.crafting.queue.map((order) => order.id), ['b']);
    // Any number at once, as many as the parts allow (13.12.2026).
    await set("parts = '{\"scraps\":35}'");
    const three = await exchange('straps', 3);
    assert.deepEqual([three.status, three.data.exchanged], [200, { from: 'scraps', partId: 'straps', given: 30, count: 3 }]);
    assert.deepEqual(owned(three.data.character), [5, 3, 0]);
    assert.equal((await exchange('straps', 1)).status, 409);
  });

  test('the dealer keeps count of the parts sold today', async () => {
    await build('scrap-bench', 10);
    const buy = (partId, count) => call('POST', '/api/camp/buy', { cookie, body: { partId, count } });
    const shop = async () => (await character()).camp.buildings.find((building) => building.id === 'scrap-bench').shop;
    assert.deepEqual((await shop()).parts.find((part) => part.id === 'shards'), { id: 'shards', price: 183, daily: 5, left: 5 });
    for (const count of [10, 10, 10]) assert.equal((await buy('scraps', count)).status, 200);
    const over = await buy('scraps', 1);
    assert.equal(over.status, 409);
    assert.equal(over.data.error.message, 'Złomiarz nie sprzeda Ci już dziś więcej: Ścinki. Wróć jutro.');
    assert.equal((await shop()).parts.find((part) => part.id === 'scraps').left, 0);
    assert.equal((await buy('shards', 1)).status, 200);
    // From an earlier day the count no longer holds.
    await set("shop_day = '2000-01-01'");
    assert.equal((await shop()).parts.find((part) => part.id === 'scraps').left, 30);
  });
});
