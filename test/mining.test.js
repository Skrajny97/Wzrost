// Górnictwo and Jubilerstwo (534–539): digging gems, ores and the gold of
// veins in the Systemowa Kopalnia, and in the Systemowa Szlifiernia making
// jewellery of them and setting gems in items; in the engine and through the
// API, both from character level 25.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  bagOverflow,
  craftJewels,
  encyclopediaView,
  explorationGold,
  gemOf,
  gemProperties,
  gemsMovedFor,
  generateItem,
  createRng,
  drawQuests,
  heldDiscoveries,
  itemProperties,
  itemView,
  jewelBases,
  jewelChance,
  jewelCost,
  jewelMaxCount,
  jewelMinutes,
  jewelOrderMinutes,
  jewelOres,
  jewelPatternFrom,
  jewelPatternLevel,
  jewelPatternMade,
  jewelReport,
  knownGems,
  knownJewelPatterns,
  knownMinerals,
  mineMinerals,
  mineralsPerHour,
  movedGemLevels,
  nextGem,
  miningMinutes,
  miningReport,
  notificationsDue,
  oreOf,
  professionStats,
  questPeriod,
  questText,
  addQuestProgress,
  salvageYield,
  setMinutes,
  transmuteBlock,
  transmuteGems,
  upgradedItem,
  veinGoldPerHour,
  weakerGem,
  workProfession,
  workXp,
} from '../src/engine/index.js';
import { jewelOresAt } from '../src/client/craft-cost.js';
import { contentIn } from '../src/server/content.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const near = (actual, expected, share) => assert.ok(Math.abs(actual - expected) <= expected * share, `${actual} is not within ${share * 100}% of ${expected}`);

describe('Górnictwo in the engine', () => {
  test('both professions open at character level 25; Górnictwo raises Witalność and Wytrzymałość, Jubilerstwo Wola and Percepcja', () => {
    assert.deepEqual(
      ['mining', 'jewelcrafting'].map((id) => [content.professionsById[id].name, content.professionsById[id].unlockLevel, content.professionsById[id].stats]),
      [
        ['Górnictwo', 25, ['vitality', 'endurance']],
        ['Jubilerstwo', 25, ['will', 'perception']],
      ],
    );
    const mining = content.professionsById.mining;
    const jewels = content.professionsById.jewelcrafting;
    const mastered = 99 * jewels.statPerLevel + jewels.maxLevelBonus;
    assert.deepEqual(professionStats({ mining: { level: 11, xp: 0 }, jewelcrafting: { level: 100, xp: 0 } }, content), {
      wisdom: 0,
      perception: mastered,
      intellect: 0,
      strength: 0,
      dexterity: 0,
      vitality: 10 * mining.statPerLevel,
      endurance: 10 * mining.statPerLevel,
      will: mastered,
    });
    // Both go on to the 200th (825), the mastery's reward kept from the 100th.
    const past = professionStats({ mining: { level: 150, xp: 0 }, jewelcrafting: { level: 200, xp: 0 } }, content);
    const atLevel = (profession, level) => (level - 1) * profession.statPerLevel + profession.maxLevelBonus;
    assert.deepEqual([past.vitality, past.endurance, past.will, past.perception], [atLevel(mining, 150), atLevel(mining, 150), atLevel(jewels, 200), atLevel(jewels, 200)]);
    assert.deepEqual([mining.maxLevel, jewels.maxLevel, mining.masteryLevel, jewels.masteryLevel], [200, 200, 100, 100]);
  });

  test('the System shows Kwarc and the silver ore first, a gem for each rarity from the levels of 535 A, the gold ore at 25 and the star ore at 60', () => {
    assert.deepEqual(knownMinerals(1, content).map((mineral) => mineral.id), ['quartz', 'silver-ore']);
    assert.deepEqual(
      content.minerals.filter((mineral) => mineral.kind === 'gem').map((gem) => [gem.name, gem.rarity, gem.level]),
      [
        ['Kwarc', 'common', 1],
        ['Agat', 'rare', 5],
        ['Ametyst', 'unique', 15],
        // From the epic one on as Rzemiosło's rarities (3053 A; 25, 40, 60
        // and 80 before 0.8.49).
        ['Szmaragd', 'epic', 30],
        ['Szafir', 'legendary', 50],
        ['Rubin', 'mythic', 80],
        ['Diament', 'divine', 120],
        // Only to set (3046).
        ['Kamień Peruna', 'divine', 140],
        ['Kamień Wyraju', 'divine', 170],
      ],
    );
    for (const gem of content.minerals.filter((mineral) => mineral.kind === 'gem' && !mineral.setOnly)) assert.equal(gem.level, content.workshop.rarities.find((rarity) => rarity.id === gem.rarity).level, gem.id);
    assert.deepEqual(knownMinerals(25, content).map((mineral) => mineral.id), ['quartz', 'agate', 'amethyst', 'silver-ore', 'gold-ore']);
    assert.equal(knownMinerals(80, content).length, 9);
    // Two gems only to set, rarer than the Diament (3046).
    assert.equal(knownMinerals(120, content).length, 10);
    assert.equal(knownMinerals(140, content).length, 11);
    assert.equal(knownMinerals(170, content).length, 12);
    assert.deepEqual(miningMinutes(content).slice(0, 2), [10, 20]);
    assert.equal(miningMinutes(content).at(-1), 720);
  });

  test('each level digs 2% more, and a digging brings about the expected pieces, always at least one', () => {
    const quartz = content.mineralsById.quartz;
    assert.equal(mineralsPerHour(quartz, 1, content), 2);
    assert.ok(Math.abs(mineralsPerHour(quartz, 51, content) - 4) < 1e-9);
    // Past the 100th (825) it keeps growing: almost five times level 1's at the 200th.
    assert.ok(Math.abs(mineralsPerHour(quartz, 200, content) - 9.96) < 1e-9);
    let found = 0;
    for (let index = 0; index < 400; index += 1) found += mineMinerals({ minutes: 60, level: 1, characterLevel: 25, seed: `q${index}` }, content).found.quartz ?? 0;
    near(found / 400, 2, 0.1);
    // Ten minutes at level 1 still bring something.
    for (let index = 0; index < 50; index += 1) {
      assert.ok(Object.keys(mineMinerals({ minutes: 10, level: 1, characterLevel: 25, seed: `s${index}` }, content).found).length > 0);
    }
    // The seed decides it all.
    assert.deepEqual(mineMinerals({ minutes: 240, level: 30, characterLevel: 40, seed: 'x' }, content), mineMinerals({ minutes: 240, level: 30, characterLevel: 40, seed: 'x' }, content));
  });

  test('from level 100 on the veins grow with an exploration\'s gold (rewards.huntGold, #232): ×1.25 at 200, ×1.5 at 300', () => {
    const share = (level) => veinGoldPerHour(level, content) / (content.mining.veins.share * explorationGold(level, content));
    assert.equal(share(100), 1);
    near(share(200), 1.25, 1e-9);
    near(share(300), 1.5, 1e-9);
    near(share(450), 1.5, 1e-9);
  });

  test('the veins give half the gold an hour of exploring gives at the character level (532 A): about 170 at 25', () => {
    assert.equal(veinGoldPerHour(25, content), 170);
    assert.equal(explorationGold(30, content), 390);
    // Straight between two measured levels, and in proportion past the last.
    assert.equal(explorationGold(27, content), 360);
    assert.equal(explorationGold(300, content), 4280);
    let gold = 0;
    let veins = 0;
    for (let index = 0; index < 300; index += 1) {
      const mined = mineMinerals({ minutes: 120, level: 10, characterLevel: 50, seed: `g${index}` }, content);
      gold += mined.gold;
      veins += mined.veins;
    }
    near(gold / 300, veinGoldPerHour(50, content) * 2, 0.06);
    near(veins / 300, 4, 0.1);
  });

  test('the report: the mine, the minerals, the veins, the levels and the minerals revealed', () => {
    const mined = { found: { quartz: 3, 'silver-ore': 7 }, veins: 2, gold: 345 };
    const before = { level: 4, xp: 100 };
    const after = { level: 5, xp: 20 };
    const report = miningReport(
      { minutes: 120, startedAt: 0, endsAt: 7200000, seed: 's', mined, before, after, character: { level: 30 }, xp: 50, work: { level: 30, timePoints: 0, messages: [] } },
      content,
    );
    assert.equal(report.kind, 'minerals');
    assert.equal(report.placeName, 'Systemowa Kopalnia');
    assert.equal(report.found, 'Wydobyto: 3 × Kwarc, 7 × Srebrny kruszec.');
    assert.equal(report.veinsText, 'Żyły złota: 2, razem +345 złota.');
    assert.deepEqual(report.revealed, ['agate']);
    assert.deepEqual(report.system, [
      'Osiągnięto poziom Górnictwa: 5',
      `Zdobyto Witalność: +${content.professionsById.mining.statPerLevel}`,
      `Zdobyto Wytrzymałość: +${content.professionsById.mining.statPerLevel}`,
      'System odsłania nowy kamień: Agat',
    ]);
  });

  test('the Encyklopedia counts the gems and ores held, in a tab of their own with its chests', () => {
    const found = heldDiscoveries({ minerals: { quartz: 2, 'silver-ore': 1, nothing: 3 } }, content);
    assert.deepEqual(found, { 'mineral:quartz': 1, 'mineral:silver-ore': 1 });
    const { minerals } = encyclopediaView({ discovered: found, claimed: [], met: [] }, content);
    assert.deepEqual([minerals.found, minerals.all], [2, 12]);
    const entries = minerals.tiers.flatMap((tier) => tier.entries);
    assert.deepEqual(
      entries.slice(0, 2).map((entry) => [entry.name, entry.sources]),
      [
        [
          'Kwarc',
          ['Górnictwo: od 1. poziomu, w Kopalni.', 'Jubilerstwo: od 1. poziomu, w Szlifierni.', 'Daje biżuterii rzadkość: pospolity. Oprawiony podnosi wszystkie wartości przedmiotu o 5%.'],
        ],
        ['Srebrny kruszec', ['Górnictwo: od 1. poziomu, w Kopalni.', 'Jubilerstwo: od 1. poziomu, w Szlifierni.', 'Idzie na oprawy biżuterii rzadkości: pospolity, rzadki, unikalny.']],
      ],
    );
    assert.deepEqual(entries.at(-1).name, '???');
    assert.deepEqual(entries.at(-1).sources, ['Górnictwo: od 170. poziomu, w Kopalni.', 'Jubilerstwo: od 170. poziomu, w Szlifierni.']);
    assert.deepEqual(minerals.chests.map((chest) => chest.need), [3, 6, 10, 12]);
    // A gem only to set says so once found (3046).
    const perun = encyclopediaView({ discovered: { 'mineral:perun-ore': 1 }, claimed: [], met: [] }, content).minerals.tiers.flatMap((tier) => tier.entries).find((entry) => entry.id === 'perun-ore');
    assert.deepEqual([perun.name, perun.sources.at(-1)], ['Kamień Peruna', 'Oprawiony podnosi wszystkie wartości przedmiotu o 40%. Biżuterii z niego nie zrobisz.']);
  });

  // 3053 A: the gems moved to Rzemiosło's levels; nothing a player has goes.
  test('between a gem’s old level and its new one the page says so, and a digging begun before finds it still', () => {
    assert.deepEqual([24, 25, 29, 30, 39, 40, 49, 50, 60, 79, 80, 119, 120, 200].map((level) => gemsMovedFor(level, content)), [false, true, true, false, false, true, true, false, true, true, true, true, false, false]);
    assert.deepEqual(movedGemLevels(content), [30, 50, 80, 120]);
    const dug = (former) => Array.from({ length: 60 }, (_, index) => mineMinerals({ minutes: 720, level: 90, characterLevel: 90, seed: `d${index}`, former }, content).found.diamond ?? 0).reduce((sum, count) => sum + count, 0);
    assert.ok(dug(true) > 20, String(dug(true)));
    assert.equal(dug(false), 0);
  });

  // The author: "elementy z Górnictwa i Jubilerstwa musza korespondować z
  // Encyklopedią i miec swoje zakladki lub na przyklad Amulety i Pierścienie
  // być w Tierach odpowiednich" (3.11.2026).
  test('the Encyklopedia: gems and ores in tiers by the level of Górnictwo, as the herbs by Zielarstwo', () => {
    const { minerals } = encyclopediaView({ discovered: {}, claimed: [], met: [], levels: { level: 60, classLevel: 60, professions: { mining: { level: 40, xp: 0 } } } }, content);
    assert.deepEqual(
      minerals.tiers.map((tier) => [tier.name, tier.range, tier.current, tier.entries.map((entry) => content.mineralsById[entry.id].name)]),
      [
        ['Ranga I', 'poziomy 1–25', false, ['Kwarc', 'Srebrny kruszec', 'Agat', 'Ametyst', 'Złoty kruszec']],
        ['Ranga II', 'poziomy 26–50', true, ['Szmaragd', 'Szafir']],
        ['Ranga III', 'poziomy 51–75', false, ['Gwiezdny kruszec']],
        ['Ranga IV', 'poziomy 76–100', false, ['Rubin']],
        ['Ranga V', 'poziomy 101–125', false, ['Diament']],
        ['Ranga VI', 'poziomy 126–150', false, ['Kamień Peruna']],
        ['Ranga VII', 'poziomy 151–175', false, ['Kamień Wyraju']],
      ],
    );
  });

  test('the Encyklopedia: every jewel stands in the Tier its Szlifiernia pattern opens at, and says so; those of Tiers XI and XII in their own, open at the profession\'s last level (1246 A), and those of Tier XIII only drop (#418)', () => {
    const { items } = encyclopediaView({ discovered: {}, claimed: [], met: [] }, content);
    const tierOf = new Map(items.tiers.flatMap((tier) => tier.entries.map((entry) => [entry.id, tier])));
    const rows = jewelBases(content).map((base) => {
      const tier = tierOf.get(base.id);
      const set = tier.sets.find((each) => each.bases.includes(base.id));
      return [base.name, tier.name, set.name, tier.entries.find((entry) => entry.id === base.id).sources.find((line) => line.startsWith('Szlifiernia'))];
    });
    assert.deepEqual(rows, [
      ['Amulet', 'Ranga I', 'Dodatki', 'Szlifiernia: wzór od 1. poziomu Jubilerstwa.'],
      ['Kaptorga', 'Ranga II', 'Dodatki', 'Szlifiernia: wzór od 10. poziomu Jubilerstwa.'],
      ['Wisior', 'Ranga III', 'Dodatki', 'Szlifiernia: wzór od 25. poziomu Jubilerstwa.'],
      ['Medalion', 'Ranga IV', 'Dodatki', 'Szlifiernia: wzór od 50. poziomu Jubilerstwa.'],
      ['Kolia', 'Ranga V', 'Dodatki', 'Szlifiernia: wzór od 75. poziomu Jubilerstwa.'],
      ['Kamea', 'Ranga VI', 'Dodatki', 'Szlifiernia: wzór od 100. poziomu Jubilerstwa.'],
      ['Pektorał', 'Ranga VII', 'Dodatki', 'Szlifiernia: wzór od 125. poziomu Jubilerstwa.'],
      ['Ryngraf', 'Ranga VIII', 'Dodatki', 'Szlifiernia: wzór od 150. poziomu Jubilerstwa.'],
      ['Naszyjnik Juraty', 'Ranga IX', 'Dodatki', 'Szlifiernia: wzór od 175. poziomu Jubilerstwa.'],
      ['Naszyjnik Rzepichy', 'Ranga X', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Naszyjnik Syrenki', 'Ranga XI', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Naszyjnik Dzidzileli', 'Ranga XII', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Pierścień', 'Ranga I', 'Dodatki', 'Szlifiernia: wzór od 1. poziomu Jubilerstwa.'],
      ['Sygnet', 'Ranga II', 'Dodatki', 'Szlifiernia: wzór od 10. poziomu Jubilerstwa.'],
      ['Obrączka', 'Ranga III', 'Dodatki', 'Szlifiernia: wzór od 25. poziomu Jubilerstwa.'],
      ['Pierścień rodowy', 'Ranga IV', 'Dodatki', 'Szlifiernia: wzór od 50. poziomu Jubilerstwa.'],
      ['Pierścień koronny', 'Ranga V', 'Dodatki', 'Szlifiernia: wzór od 75. poziomu Jubilerstwa.'],
      ['Pierścień wieczności', 'Ranga VI', 'Dodatki', 'Szlifiernia: wzór od 100. poziomu Jubilerstwa.'],
      ['Pierścień przodków', 'Ranga VII', 'Dodatki', 'Szlifiernia: wzór od 125. poziomu Jubilerstwa.'],
      ['Pierścień Salomona', 'Ranga VIII', 'Dodatki', 'Szlifiernia: wzór od 150. poziomu Jubilerstwa.'],
      ['Pierścień Kingi', 'Ranga IX', 'Dodatki', 'Szlifiernia: wzór od 175. poziomu Jubilerstwa.'],
      ['Pierścień Bony', 'Ranga X', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Pierścień Barbary', 'Ranga XI', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Pierścień Króla Węży', 'Ranga XII', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Talizman', 'Ranga I', 'Dodatki', 'Szlifiernia: wzór od 1. poziomu Jubilerstwa.'],
      ['Otoczak', 'Ranga II', 'Dodatki', 'Szlifiernia: wzór od 10. poziomu Jubilerstwa.'],
      ['Kieł', 'Ranga III', 'Dodatki', 'Szlifiernia: wzór od 25. poziomu Jubilerstwa.'],
      ['Bursztyn', 'Ranga IV', 'Dodatki', 'Szlifiernia: wzór od 50. poziomu Jubilerstwa.'],
      ['Róg tura', 'Ranga V', 'Dodatki', 'Szlifiernia: wzór od 75. poziomu Jubilerstwa.'],
      ['Lunula', 'Ranga VI', 'Dodatki', 'Szlifiernia: wzór od 100. poziomu Jubilerstwa.'],
      ['Grzywna', 'Ranga VII', 'Dodatki', 'Szlifiernia: wzór od 125. poziomu Jubilerstwa.'],
      ['Kamień Alatyr', 'Ranga VIII', 'Dodatki', 'Szlifiernia: wzór od 150. poziomu Jubilerstwa.'],
      ['Złoty róg', 'Ranga IX', 'Dodatki', 'Szlifiernia: wzór od 175. poziomu Jubilerstwa.'],
      ['Złota kaczka', 'Ranga X', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Złote jabłko', 'Ranga XI', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
      ['Piorunowa strzałka', 'Ranga XII', 'Dodatki', 'Szlifiernia: wzór od 200. poziomu Jubilerstwa.'],
    ]);
    // The jewels of Tiers XI and XII stand in their Tiers, with a pattern of
    // the Szlifiernia at the profession's last level since the World Tree's
    // lands came (1246 A); those of Tier XIII stand in theirs with no
    // pattern: they only drop (#418).
    for (const [id, tier] of [['syrenka-necklace', 'Ranga XI'], ['barbara-ring', 'Ranga XI'], ['golden-apple', 'Ranga XI'], ['dzidzilela-necklace', 'Ranga XII'], ['snake-king-ring', 'Ranga XII'], ['thunderstone', 'Ranga XII']]) {
      assert.equal(tierOf.get(id).name, tier, id);
      assert.ok(tierOf.get(id).entries.find((entry) => entry.id === id).sources.includes('Szlifiernia: wzór od 200. poziomu Jubilerstwa.'), id);
    }
    for (const id of ['switezianka-necklace', 'halszka-ring', 'water-of-life']) {
      assert.equal(tierOf.get(id).name, 'Ranga XIII', id);
      assert.ok(!tierOf.get(id).entries.find((entry) => entry.id === id).sources.some((line) => line.startsWith('Szlifiernia')), id);
    }
    // A jewel's card names the same Tier, and no Warsztat base says Szlifiernia.
    for (const base of jewelBases(content)) {
      const item = generateItem({ baseId: base.id, rarityId: 'common', level: 60 }, createRng(base.id), content);
      assert.equal(itemView(item, content).tier, tierOf.get(base.id).name, base.id);
    }
    const others = items.tiers.flatMap((tier) => tier.entries).filter((entry) => !jewelBases(content).some((base) => base.id === entry.id));
    assert.ok(others.every((entry) => !entry.sources.some((line) => line.startsWith('Szlifiernia'))));
  });

  // The author's 572 ("koniecznie"): the narrator's quests know Górnictwo
  // and Jubilerstwo.
  test('narrator quests ask for minerals and jewels only once their profession is open, and count them', () => {
    const character = newCharacter('warrior', { level: 30 });
    const drawn = (openProfessions, periodId) =>
      Array.from({ length: 60 }, (_, index) => drawQuests(periodId, { character, hasTable: true, hasProfessions: true, hasCrafting: true, openProfessions, seed: `m${index}` }, content)).flat();
    for (const periodId of ['daily', 'weekly']) assert.ok(!drawn(['herbalism', 'alchemy', 'crafting'], periodId).some((quest) => ['mineAny', 'jewelAny'].includes(quest.kind)));
    const daily = drawn(['herbalism', 'alchemy', 'crafting', 'mining', 'jewelcrafting'], 'daily');
    const mine = daily.find((quest) => quest.kind === 'mineAny');
    const jewel = daily.find((quest) => quest.kind === 'jewelAny');
    assert.deepEqual([questText(mine, content), questText(jewel, content)], ['Wydobądź łącznie 12 minerałów.', 'Wykonaj łącznie 2 sztuki biżuterii.']);
    assert.ok(drawn(['mining', 'jewelcrafting'], 'weekly').some((quest) => quest.kind === 'mineAny'));
    const quests = {
      daily: { period: 'd', chest: false, quests: [{ kind: 'mineAny', count: 12, progress: 0, claimed: false }, { kind: 'jewelAny', count: 2, progress: 1, claimed: false }] },
      weekly: { period: 'w', chest: false, quests: [] },
    };
    const moved = addQuestProgress(quests, { minerals: 5, jewels: 3 });
    assert.deepEqual(moved.daily.quests.map((quest) => quest.progress), [5, 2]);
  });

  test('the end of a digging and of a work in the Szlifiernia come as phone notifications', () => {
    const due = notificationsDue(
      { level: 30, activity: { kind: 'minerals', endsAt: 1000 }, avatarActivity: { kind: 'jewels', endsAt: 2000 }, buildings: {}, queue: [] },
      0,
      3000,
      content,
    );
    assert.deepEqual(
      due.map(({ tag, url, title, body }) => [tag, url, title, body]),
      [
        ['minerals', '#/profesje/gornictwo', 'Koniec kopania', 'Kopanie zakończone: Systemowa Kopalnia. Raport czeka na odbiór.'],
        ['avatar-jewels', '#/profesje/jubilerstwo', 'Praca Awatara Systemu zakończona', 'Praca zakończona: Systemowa Szlifiernia. Raport czeka na odbiór.'],
      ],
    );
  });
});

describe('Jubilerstwo in the engine', () => {
  // The author, 1.12.2026: „ogranicz Jubilerstwo wyższymi cenami kruszców +
  // maksymalnym czasem pracy 48h” (players had set orders of four weeks).
  test('a jewel takes its ore once more every 10 levels, never less than its taking apart gives back, and one order lasts 48 h at most', () => {
    assert.deepEqual([1, 9, 10, 25, 60, 249].map((level) => jewelOres('ring', level, content)), [2, 2, 4, 6, 14, 50]);
    assert.deepEqual([1, 25, 100].map((level) => jewelOres('amulet', level, content)), [3, 9, 33]);
    assert.deepEqual(jewelCost(content.basesById.ring, 'common', 2, content, 25), { quartz: 2, 'silver-ore': 12 });
    for (const level of [1, 9, 10, 25, 60, 100, 249]) {
      for (const baseId of ['ring', 'amulet', 'talisman']) {
        const base = content.basesById[baseId];
        const ore = oreOf('common', content).id;
        const back = salvageYield({ base: baseId, slot: base.slot, level, rarity: 'common', affixes: [] }, content).minerals[ore];
        assert.ok(back <= jewelCost(base, 'common', 1, content, level)[ore], `${baseId} at level ${level}: ${back} ore back`);
      }
    }
    assert.equal(content.jewelcrafting.maxMinutes, 48 * 60);
    assert.deepEqual(['common', 'epic', 'divine'].map((rarity) => jewelMaxCount(rarity, 1, content)), [96, 12, 1]);
    for (const level of [1, 10, 50, 100]) {
      for (const { id } of content.rarities) {
        const most = jewelMaxCount(id, level, content);
        assert.ok(most === 1 || jewelOrderMinutes(most, id, level, content) <= 48 * 60, `${id} at level ${level}`);
        assert.ok(jewelOrderMinutes(most + 1, id, level, content) > 48 * 60, `${id} at level ${level}: one more fits`);
      }
    }
  });

  test('rings, amulets and talismans, the first of each family at once and the later ones from 10, 25, 50, 75, 100, 125, 150, 175 and 200 (Tiers X to XII, while Tier XIII only drops); the Warsztat makes none of them', () => {
    assert.deepEqual(knownJewelPatterns(1, [], content).map((base) => base.id), ['amulet', 'ring', 'talisman']);
    assert.equal(knownJewelPatterns(10, [], content).length, 6);
    assert.ok(knownJewelPatterns(25, [], content).some((base) => base.id === 'band-ring'));
    assert.equal(knownJewelPatterns(50, [], content).length, 12);
    assert.equal(knownJewelPatterns(75, [], content).length, 15);
    // Tier VI (665): the Kamea, the Pierścień wieczności and the Lunula at
    // the 100th level, or earlier when taken apart.
    assert.equal(knownJewelPatterns(99, [], content).length, 15);
    const at100 = knownJewelPatterns(100, [], content).map((base) => base.id);
    assert.deepEqual([at100.length, ['cameo', 'eternity-ring', 'lunula'].every((id) => at100.includes(id))], [18, true]);
    assert.ok(knownJewelPatterns(99, ['lunula'], content).some((base) => base.id === 'lunula'));
    const reportOf = {
      base: content.basesById.ring,
      rarityId: 'common',
      results: [],
      learned: [],
      minutes: 30,
      startedAt: 0,
      endsAt: 1,
      seed: 'r',
      stopped: false,
      before: { level: 99, xp: 0 },
      after: { level: 100, xp: 0 },
      character: { level: 130 },
      xp: 0,
      work: { level: 130, timePoints: 0, messages: [] },
    };
    const report = jewelReport(reportOf, content);
    assert.deepEqual(report.revealed, ['cameo', 'eternity-ring', 'lunula']);
    // Tier VII (814): the Pektorał, the Pierścień przodków and the Grzywna at
    // the 125th level, which Jubilerstwo reaches since it goes on to the
    // 200th (825), or earlier when taken apart.
    assert.equal(knownJewelPatterns(124, [], content).length, 18);
    const at125 = knownJewelPatterns(125, [], content).map((base) => base.id);
    assert.deepEqual([at125.length, ['pectoral', 'ancestors-ring', 'grzywna'].every((id) => at125.includes(id))], [21, true]);
    assert.equal(content.professionsById[content.jewelcrafting.profession].maxLevel, 200);
    // Tier VIII (949) at the 150th.
    assert.equal(knownJewelPatterns(149, [], content).length, 21);
    const at150 = knownJewelPatterns(150, [], content).map((base) => base.id);
    assert.deepEqual([at150.length, ['ryngraf', 'solomon-ring', 'alatyr'].every((id) => at150.includes(id))], [24, true]);
    // Tier IX (1018) at the 175th.
    assert.equal(knownJewelPatterns(174, [], content).length, 24);
    const at175 = knownJewelPatterns(175, [], content).map((base) => base.id);
    assert.deepEqual([at175.length, ['jurata-necklace', 'kinga-ring', 'golden-horn'].every((id) => at175.includes(id))], [27, true]);
    // Tier X (1086) at the 200th since Nawia's lands came (1086.0 A: until
    // the lands from level 276 its jewels only dropped), or earlier when
    // taken apart; Tiers XI and XII open there too (below), 3 each, and
    // Tier XIII never (#418).
    assert.equal(knownJewelPatterns(199, [], content).length, 27);
    const at200 = knownJewelPatterns(200, [], content).map((base) => base.id);
    assert.deepEqual([at200.length, ['rzepicha-necklace', 'bona-ring', 'golden-duck'].every((id) => at200.includes(id))], [30 + 2 * 3, true]);
    assert.ok(knownJewelPatterns(199, ['rzepicha-necklace'], content).some((base) => base.id === 'rzepicha-necklace'));
    assert.equal(jewelPatternFrom({ base: 'rzepicha-necklace' }, [], content), 'rzepicha-necklace');
    // Tiers XI and XII (DECISIONS.md, „Tiery XI i XII przedmiotów”, 1246 A)
    // since the World Tree's lands came: of class levels 225 and 250, past
    // the profession's last level, so they open at that last level, the
    // 200th, with Tier X, or earlier when taken apart.
    const last = content.professionsById[content.jewelcrafting.profession].maxLevel;
    assert.deepEqual(
      ['barbara-ring', 'thunderstone'].map((id) => jewelPatternLevel(content.basesById[id], content)),
      [last, last],
    );
    const atLast = knownJewelPatterns(last, [], content).map((base) => base.id);
    const tiers = ['syrenka-necklace', 'barbara-ring', 'golden-apple', 'dzidzilela-necklace', 'snake-king-ring', 'thunderstone'];
    assert.deepEqual([atLast.length, tiers.every((id) => atLast.includes(id))], [36, true]);
    // Tier XIII (class level 500) only drops (#418, the author 17.12.2026:
    // „Tier XIII nie może być wytworzony w Rzemiośle ani Profesji innej”):
    // no level opens its patterns, and taking one apart teaches none, nor
    // does one learned before 0.8.3 count.
    for (const id of ['switezianka-necklace', 'halszka-ring', 'water-of-life']) {
      assert.equal(jewelPatternMade(content.basesById[id], content), false, id);
      assert.equal(jewelPatternFrom({ base: id }, [], content), null, id);
      assert.ok(!knownJewelPatterns(last, [id], content).some((base) => base.id === id), id);
    }
    for (const id of ['barbara-ring', 'snake-king-ring']) {
      assert.equal(jewelPatternFrom({ base: id }, [], content), id);
      assert.equal(jewelPatternFrom({ base: id }, [id], content), null);
      assert.ok(knownJewelPatterns(60, [id], content).some((base) => base.id === id), id);
      // A jewel of each, for the ore of its rarity as any other.
      assert.deepEqual(jewelCost(content.basesById[id], 'rare', 2, content), jewelCost(content.basesById['bona-ring'], 'rare', 2, content));
      const [result] = craftJewels({ baseId: id, rarityId: 'common', count: 1, level: 360, professionLevel: 200, seed: `tier:${id}` }, content);
      assert.ok(result.made, id);
      assert.deepEqual([result.item.base, result.item.level], [id, 360]);
    }
    const seventh = jewelReport({ ...reportOf, before: { level: 124, xp: 0 }, after: { level: 125, xp: 0 } }, content);
    assert.deepEqual(seventh.revealed, ['pectoral', 'ancestors-ring', 'grzywna']);
    assert.ok(seventh.system.includes('Osiągnięto poziom Jubilerstwa: 125'), seventh.system.join(' | '));
    assert.ok(knownJewelPatterns(100, ['grzywna'], content).some((base) => base.id === 'grzywna'));
    assert.ok(jewelBases(content).every((base) => !content.workshop.parts[base.slot]));
  });

  // The author: "Rozbieranie przedmiotów jak pierścienie czy talizmany też
  // powinny dawać dostępy do wyższych tierów jeśli chodzi o jubilerstwo tak
  // jak w Rzemiośle jest" (3.11.2026).
  test('a jewel of a later pattern taken apart teaches it, as an item of the Warsztat does; a level does not reveal it again', () => {
    const jewelOf = (base) => ({ base, slot: content.basesById[base].slot, level: 30, rarity: 'common', affixes: [] });
    assert.equal(jewelPatternFrom(jewelOf('signet-ring'), [], content), 'signet-ring');
    assert.equal(jewelPatternFrom(jewelOf('amber-charm'), [], content), 'amber-charm');
    // Tier VII's too (814), the one way to them while Jubilerstwo ends at the 100th level.
    assert.equal(jewelPatternFrom(jewelOf('grzywna'), [], content), 'grzywna');
    // The first of a family is known from the start, a pattern once learned stays, and the Warsztat's items are the Warsztat's.
    assert.equal(jewelPatternFrom(jewelOf('ring'), [], content), null);
    assert.equal(jewelPatternFrom(jewelOf('signet-ring'), ['signet-ring'], content), null);
    assert.equal(jewelPatternFrom({ base: 'broadsword', slot: 'weapon', level: 30, rarity: 'common', affixes: [] }, [], content), null);
    assert.deepEqual(knownJewelPatterns(1, ['signet-ring'], content).map((base) => base.id), ['amulet', 'ring', 'signet-ring', 'talisman']);
    // At the 10th level the System reveals Kaptorga and Otoczak, not the Sygnet learned before.
    const report = jewelReport(
      {
        base: content.basesById.ring,
        rarityId: 'common',
        results: [],
        learned: ['signet-ring'],
        minutes: 30,
        startedAt: 0,
        endsAt: 1,
        seed: 'r',
        stopped: false,
        before: { level: 9, xp: 0 },
        after: { level: 10, xp: 0 },
        character: { level: 30 },
        xp: 0,
        work: { level: 30, timePoints: 0, messages: [] },
      },
      content,
    );
    assert.deepEqual(report.revealed, ['reliquary', 'holed-stone']);
  });

  test('a gem gives the rarity and an ore of its tier sets it: silver up to unique, gold for epic and legendary, star above', () => {
    assert.deepEqual(
      content.rarities.map((rarity) => [rarity.id, gemOf(rarity.id, content).id, oreOf(rarity.id, content).id]),
      [
        ['common', 'quartz', 'silver-ore'],
        ['rare', 'agate', 'silver-ore'],
        ['unique', 'amethyst', 'silver-ore'],
        ['epic', 'emerald', 'gold-ore'],
        ['legendary', 'sapphire', 'gold-ore'],
        ['mythic', 'ruby', 'star-ore'],
        ['divine', 'diamond', 'star-ore'],
      ],
    );
    assert.deepEqual(jewelCost(content.basesById.ring, 'epic', 2, content), { emerald: 2, 'gold-ore': 4 });
    assert.deepEqual(jewelCost(content.basesById.medallion, 'common', 1, content), { quartz: 1, 'silver-ore': 3 });
    assert.deepEqual(knownGems(24, content).map((gem) => gem.id), ['quartz', 'agate', 'amethyst']);
  });

  // Since 0.5.99 every jewel comes out, as every item of the Warsztat since 0.5.98 (1401 A).
  test('time and chance as in the Warsztat: 30 minutes for a common jewel, twice as long a rarity up, quicker with the level, and every rarity comes out', () => {
    assert.equal(jewelMinutes('common', 1, content), 30);
    assert.equal(jewelMinutes('epic', 1, content), 240);
    assert.equal(jewelMinutes('common', 51, content), 15);
    assert.equal(jewelOrderMinutes(3, 'rare', 11, content), 162);
    for (const rarity of Object.keys(content.jewelcrafting.chances)) assert.equal(jewelChance(rarity, 1, content), 1, rarity);
    // The rule stays for chances below 1, with the chances before 0.5.99.
    const old = { ...content, jewelcrafting: { ...content.jewelcrafting, chances: { common: 1, rare: 0.9, unique: 0.75, epic: 0.55, legendary: 0.35, mythic: 0.2, divine: 0.1 } } };
    assert.equal(jewelChance('common', 1, old), 1);
    assert.equal(jewelChance('rare', 5, old), 0.92);
    assert.equal(jewelChance('divine', 100, old), 0.595);
  });

  test('jewels have the character level and affixes named by the creatures met, and all of them come out', () => {
    const results = craftJewels({ baseId: 'amulet', rarityId: 'legendary', count: 20, level: 40, professionLevel: 40, met: ['wolf'], seed: 'j' }, content);
    const made = results.filter((result) => result.made);
    assert.equal(made.length, 20);
    for (const { item } of made) {
      assert.deepEqual([item.base, item.rarity, item.level, item.affixes.length], ['amulet', 'legendary', 40, 4]);
      assert.ok(item.affixes.every((affix) => affix.monster === 'wolf'));
    }
  });

  // 3046: the author chose them as gems to set, stronger than the Diament
  // („Ale to miało być chyba opcją do oprawiania w przedmioty”, 22.12.2026).
  test('Kamień Peruna and Kamień Wyraju: the strongest gems, only to set, each about twice as rare as the one before', () => {
    const [diamond, perun, vyraj] = ['diamond', 'perun-ore', 'vyraj-ore'].map((id) => content.mineralsById[id]);
    assert.deepEqual([diamond, perun, vyraj].map((gem) => [gem.kind, gem.rarity, gem.level, gem.setBonus]), [['gem', 'divine', 120, 0.35], ['gem', 'divine', 140, 0.4], ['gem', 'divine', 170, 0.45]]);
    assert.ok(perun.perHour * 2 <= diamond.perHour && vyraj.perHour * 2 <= perun.perHour);
    // Told apart from the Diament of the same rarity by their own colours.
    assert.equal(new Set([perun.color, vyraj.color, ...content.rarities.map((rarity) => rarity.color)]).size, content.rarities.length + 2);
    // The divine jewellery is still made of the Diament, and salvage gives none of them.
    assert.equal(gemOf('divine', content).id, 'diamond');
    assert.deepEqual(jewelCost(content.basesById.ring, 'divine', 1, content), { diamond: 1, 'star-ore': 2 });
    // Only a stronger gem in place of a weaker one (13.11.2026).
    assert.deepEqual([['perun-ore', 'diamond'], ['vyraj-ore', 'perun-ore'], ['diamond', 'perun-ore'], ['perun-ore', 'vyraj-ore']].map(([gem, now]) => weakerGem(gem, now, content)), [false, false, true, true]);
    // The przemiana goes on up to them, at the level of Jubilerstwo that sets them.
    assert.equal(transmuteBlock({ gemId: 'diamond', count: 1, have: 10, level: 139 }, content).code, 'locked');
    assert.equal(transmuteBlock({ gemId: 'diamond', count: 1, have: 10, level: 140 }, content), null);
    // Set, it raises the item's numbers as any gem.
    const item = { ...generateItem({ baseId: 'ring', rarityId: 'divine', level: 300 }, createRng('set'), content) };
    const view = itemView({ ...item, gem: 'vyraj-ore' }, content);
    assert.equal(view.gem.bonus, 0.45);
    assert.equal(view.gem.name, 'Kamień Wyraju');
  });

  // Joint trips give a gem by the character's level: never one of these.
  test('nothing but Górnictwo and the przemiana gives a gem only to set', () => {
    const setOnly = new Set(content.minerals.filter((mineral) => mineral.setOnly).map((mineral) => mineral.id));
    assert.deepEqual([...setOnly], ['perun-ore', 'vyraj-ore']);
    for (const rarity of content.rarities) assert.ok(!setOnly.has(gemOf(rarity.id, content).id), rarity.id);
    for (const level of [150, 300, 500]) {
      for (let seed = 0; seed < 40; seed += 1) {
        const salvaged = salvageYield({ ...generateItem({ baseId: 'ring', rarityId: 'divine', level }, createRng(`s${seed}`), content), jewel: true }, content);
        assert.ok(!Object.keys(salvaged.minerals ?? {}).some((id) => setOnly.has(id)));
      }
    }
  });

  // 3047 A.
  test('past the 100th level of Jubilerstwo a jewel may keep its gem, up to one in ten, and comes out the same', () => {
    const order = { baseId: 'ring', rarityId: 'common', count: 4000, level: 10, met: [], seed: 'keep' };
    const kept = (professionLevel) => craftJewels({ ...order, professionLevel }, content).filter((result) => result.kept).length;
    assert.equal(kept(100), 0);
    assert.ok(Math.abs(kept(150) / 4000 - 0.05) < 0.015, String(kept(150)));
    assert.ok(Math.abs(kept(200) / 4000 - 0.1) < 0.02, String(kept(200)));
    const items = (professionLevel) => craftJewels({ ...order, count: 20, professionLevel }, content).map((result) => result.item);
    assert.deepEqual(items(200), items(100));
    // Stopped early, the jewels done keep the same gems.
    const all = craftJewels({ ...order, count: 200, professionLevel: 200 }, content).map((result) => Boolean(result.kept));
    assert.deepEqual(craftJewels({ ...order, count: 80, professionLevel: 200 }, content).map((result) => Boolean(result.kept)), all.slice(0, 80));
  });

  test('a set gem raises every number of the item by its percent, each by at least 1, and shows on its card', () => {
    assert.deepEqual(
      content.minerals.filter((mineral) => mineral.kind === 'gem').map((gem) => gem.setBonus),
      [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45],
    );
    const item = generateItem({ baseId: 'sword', level: 30, rarityId: 'epic' }, createRng('i'), content);
    const plain = upgradedItem(item, content);
    const diamond = upgradedItem({ ...item, gem: 'diamond' }, content);
    assert.equal(diamond.damage.min, plain.damage.min + Math.round(plain.damage.min * 0.35));
    assert.equal(diamond.damage.max, plain.damage.max + Math.round(plain.damage.max * 0.35));
    diamond.affixes.forEach((affix, index) => assert.equal(affix.value, plain.affixes[index].value + Math.max(1, Math.round(plain.affixes[index].value * 0.35))));
    // A small number grows by 1 at least, and on top of an upgrade.
    const ring = { base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [], implicit: { stat: 'perception', value: 2 } };
    assert.equal(upgradedItem({ ...ring, gem: 'quartz' }, content).implicit.value, 3);
    assert.equal(upgradedItem({ ...ring, upgrade: 5, gem: 'quartz' }, content).implicit.value, upgradedItem({ ...ring, upgrade: 5 }, content).implicit.value + 1);
    assert.notDeepEqual(itemProperties({ ...item, gem: 'emerald' }, content), itemProperties(item, content));
    assert.deepEqual(itemView({ ...item, gem: 'emerald' }, content).gem, {
      id: 'emerald',
      name: 'Szmaragd',
      bonus: 0.2,
      color: content.raritiesById.epic.color,
      line: 'Szmaragd: +20% do wszystkich wartości',
      help: 'Kamień oprawiony w Szlifierni podnosi o 20% każdą wartość tego przedmiotu: obrażenia, pancerz i każdą cechę z listy, każdą co najmniej o 1. Liczby w nawiasie, w kolorze kamienia, pokazują, ile dodaje kamień.',
    });
    assert.equal(itemView(item, content).gem, undefined);
    // A gem the game no longer has adds nothing.
    assert.deepEqual(upgradedItem({ ...item, gem: 'nothing' }, content).damage, plain.damage);
  });

  // 906 B (the author: „Niech pokazują itemki bazowe statystyki i obok w
  // kolorze oprawionego kamienia zmienione statystyki”): the card writes each
  // number without the gem and beside it, in brackets, what the gem adds
  // (#518, 19.12.2026: „ile dodaje oprawianie a nie sumę”).
  test("an item's card has each number without its gem and what the gem adds, cut where the number ends", () => {
    const sword = {
      base: 'sword',
      slot: 'weapon',
      level: 30,
      rarity: 'rare',
      damage: { min: 20, max: 31 },
      affixes: [
        { stat: 'strength', value: 4 },
        { stat: 'resist.fire', value: 30 },
      ],
      gem: 'agate',
    };
    // The damage's range with its kind after it, a stat whose 10% rounds to
    // nothing and so grows by 1, and a resistance (one kept from before #193
    // with its element, read as the Odporność na magię).
    assert.deepEqual(gemProperties(sword, content), [
      { text: 'Obrażenia: 20–31', gem: '+2–3', rest: ' (fizyczne)' },
      { text: 'Siła: +4', gem: '+1', rest: '' },
      { text: 'Odporność na magię: +30', gem: '+3', rest: '' },
    ]);
    // Read without the gem, the lines are the card's without it; the numbers
    // with it are those itemProperties gives, which short lists keep.
    const pairs = gemProperties(sword, content);
    assert.deepEqual(
      pairs.map(({ text, rest }) => text + rest),
      itemProperties({ ...sword, gem: undefined }, content),
    );
    assert.deepEqual(itemProperties(sword, content), ['Obrażenia: 22–34 (fizyczne)', 'Siła: +5', 'Odporność na magię: +33']);
    // On top of an upgrade from the Kowadło: the gem raises the upgraded
    // numbers, as the fights count them (upgradedItem).
    assert.deepEqual(gemProperties({ ...sword, upgrade: 5 }, content), [
      { text: 'Obrażenia: 26–40', gem: '+3–4', rest: ' (fizyczne)' },
      { text: 'Siła: +5', gem: '+1', rest: '' },
      { text: 'Odporność na magię: +39', gem: '+4', rest: '' },
    ]);
    // A magical weapon's damage, with its element after the range.
    const staff = { base: 'staff', slot: 'weapon', level: 3, rarity: 'common', element: 'frost', damage: { min: 9, max: 14 }, affixes: [], gem: 'quartz' };
    assert.deepEqual(gemProperties(staff, content), [{ text: 'Obrażenia: 9–14', gem: '+1', rest: ' (magiczne, mróz)' }]);
    // The armor an upgrade gives a talisman, after its stats; the
    // Zaklinaczka's zaklęcie żywiołu of a weapon, which no gem raises, stays
    // as it is under the damage, at the game's share (#342); an armour
    // piece's resistance to its element is resistShare times its Odporność
    // na magię (1874-A note: „Niech cały pancerz zaklęty zwiększa mocniej
    // odporność”), so it grows with it.
    const talisman = { base: 'talisman', slot: 'talisman', level: 1, rarity: 'common', affixes: [], implicit: { stat: 'vitality', value: 2 }, upgrade: 2, gem: 'quartz' };
    assert.deepEqual(gemProperties(talisman, content), [
      { text: 'Witalność: +2', gem: '+1', rest: '' },
      { text: 'Pancerz: +2', gem: '+1', rest: '' },
    ]);
    assert.deepEqual(gemProperties({ ...sword, imbue: { element: 'fire', share: 0.2 } }, content)[1], {
      text: `Obrażenia od ognia: +${Math.round(content.settlement.imbue.weaponShare * 100)}%`,
      gem: null,
      rest: '',
    });
    const helmet = { base: 'helmet', slot: 'head', level: 30, rarity: 'common', armor: 40, affixes: [], gem: 'quartz', imbue: { element: 'frost' } };
    const [, resist, frost] = gemProperties(helmet, content);
    assert.match(resist.text, /^Odporność na magię: \+\d+$/);
    const times = (value) => `+${Math.round(Number(value.replace(/^\+/, '')) * content.settlement.imbue.resistShare)}`;
    assert.equal(frost.text, `Odporność na mróz: ${times(resist.text.split(': ')[1])}`);
    // What the gem adds to it: the resistance with the gem, less without.
    const plainResist = Number(resist.text.split(': +')[1]);
    const share = (value) => Math.round(value * content.settlement.imbue.resistShare);
    assert.equal(frost.gem, `+${share(plainResist + Number(resist.gem.slice(1))) - share(plainResist)}`);
    // The card gets the lines with the gem only, beside the gem itself; a
    // gem the game no longer has adds nothing and shows nothing.
    assert.deepEqual(itemView(sword, content).gemProperties, pairs);
    assert.equal('gemProperties' in itemView({ ...sword, gem: undefined }, content), false);
    assert.equal('gemProperties' in itemView({ ...sword, gem: 'nothing' }, content), false);
    // In English, as the English card writes its lines.
    const english = contentIn('en');
    assert.deepEqual(gemProperties(sword, english)[0], { text: 'Damage: 20–31', gem: '+2–3', rest: ' (physical)' });
    assert.match(itemView(sword, english).gem.help, /show what the stone adds\.$/);
  });

  test('an item with a gem is kept as an upgraded one when the bag overflows', () => {
    const plain = { base: 'ring', slot: 'ring', level: 30, rarity: 'common', affixes: [] };
    assert.deepEqual(bagOverflow([{ ...plain, id: 1, gem: 'quartz' }, { ...plain, id: 2 }], 1, 'warrior', content), [1]);
  });

  test('setting takes 15 minutes for Kwarc, twice as long a rarity up, quicker with the level', () => {
    assert.deepEqual(['quartz', 'agate', 'emerald'].map((gem) => setMinutes(gem, 1, content)), [15, 30, 120]);
    assert.equal(setMinutes('diamond', 80, content), 480);
    assert.equal(setMinutes('quartz', 11, content), 14);
  });

  test('a weaker gem never takes the place of a stronger one, a stronger one does (the author, 13.11.2026)', () => {
    assert.equal(weakerGem('quartz', 'agate', content), true);
    assert.equal(weakerGem('ruby', 'diamond', content), true);
    assert.equal(weakerGem('agate', 'quartz', content), false);
    assert.equal(weakerGem('diamond', 'ruby', content), false);
    // An empty item, or one with a gem the data no longer knows, takes any.
    assert.equal(weakerGem('quartz', null, content), false);
    assert.equal(weakerGem('quartz', 'nothing', content), false);
  });

  test('przemiana: ten gems give one a rarity up, at once, only into a gem the System shows (913, the author 13.11.2026)', () => {
    assert.equal(content.jewelcrafting.transmute.cost, 10);
    assert.deepEqual(
      ['quartz', 'agate', 'amethyst', 'emerald', 'sapphire', 'ruby', 'diamond', 'perun-ore', 'vyraj-ore'].map((id) => nextGem(id, content)?.id ?? null),
      ['agate', 'amethyst', 'emerald', 'sapphire', 'ruby', 'diamond', 'perun-ore', 'vyraj-ore', null],
    );
    assert.equal(nextGem('silver-ore', content), null);
    // Agat shows from the 5th level of Jubilerstwo, Kamień Wyraju has none above.
    assert.equal(transmuteBlock({ gemId: 'quartz', count: 1, have: 10, level: 4 }, content).code, 'locked');
    assert.equal(transmuteBlock({ gemId: 'quartz', count: 1, have: 10, level: 5 }, content), null);
    assert.equal(transmuteBlock({ gemId: 'quartz', count: 2, have: 19, level: 5 }, content).message, 'Brakuje: Kwarc (potrzeba 20).');
    assert.equal(transmuteBlock({ gemId: 'quartz', count: 0, have: 19, level: 5 }, content).code, 'invalid_count');
    assert.equal(transmuteBlock({ gemId: 'quartz', count: 1.5, have: 19, level: 5 }, content).code, 'invalid_count');
    assert.equal(transmuteBlock({ gemId: 'vyraj-ore', count: 1, have: 10, level: 200 }, content).code, 'top_gem');
    assert.equal(transmuteBlock({ gemId: 'silver-ore', count: 1, have: 10, level: 200 }, content).code, 'unknown_gem');
    assert.deepEqual(transmuteGems({ quartz: 23, agate: 1 }, 'quartz', 2, content), { quartz: 3, agate: 3 });
    assert.deepEqual(transmuteGems({ quartz: 20 }, 'quartz', 2, content), { agate: 2 });
  });

  test('the report of a setting names the gem, the item and the gem it destroyed, or the gem that came back', () => {
    const work = { level: 30, timePoints: 0, messages: [] };
    const base = { minutes: 15, startedAt: 0, endsAt: 900000, seed: 's', before: { level: 1, xp: 0 }, after: { level: 1, xp: 15 }, character: { level: 30 }, xp: 5, work };
    const item = { base: 'ring', slot: 'ring', level: 30, rarity: 'common', affixes: [], implicit: { stat: 'perception', value: 9 }, gem: 'agate' };
    const set = jewelReport({ ...base, set: { gem: 'agate', item, replaced: 'quartz' } }, content);
    assert.equal(set.kind, 'jewels');
    assert.equal(set.set.text, 'Agat tkwi teraz w przedmiocie: Pierścień.');
    assert.equal(set.set.replaced, 'Poprzedni kamień, Kwarc, rozpadł się przy oprawianiu.');
    assert.equal(set.set.item.gem.name, 'Agat');
    const missing = jewelReport({ ...base, set: { gem: 'agate', item: null, replaced: null } }, content);
    assert.equal(missing.set.text, 'Tego przedmiotu już nie ma. Kamień wrócił do plecaka: Agat.');
    assert.equal(missing.set.item, null);
    // The Rdzeń has a line of its own (the code review, 13.11.2026: "…
    // tkwi teraz w przedmiocie: Rdzeń.").
    const core = jewelReport({ ...base, set: { gem: 'agate', core: true, replaced: 'quartz' } }, content);
    assert.equal(core.set.text, 'Agat tkwi teraz w Rdzeniu.');
    assert.equal(core.set.replaced, 'Poprzedni kamień, Kwarc, rozpadł się przy oprawianiu.');
    assert.equal(core.set.core, true);
  });
});

describe('Górnictwo and Jubilerstwo through the API', () => {
  const { server, call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('gornik'));
    await call('POST', '/api/character', { cookie, body: { name: 'Gornik', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 25, xp = 0').run();
  });

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  // Moves the current work `minutes` into the past.
  const age = async (minutes, table = 'activities') =>
    (await db()).prepare(`UPDATE ${table} SET started_at = started_at - ?, ends_at = ends_at - ?`).bind(minutes * 60000, minutes * 60000).run();
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const mine = (body) => call('POST', '/api/professions/mine', { cookie, body });
  const jewel = (body) => call('POST', '/api/professions/jewel', { cookie, body });
  const claim = () => call('POST', '/api/hunts/claim', { cookie });
  const minerals = (view) => Object.fromEntries(view.minerals.map((mineral) => [mineral.id, mineral.count]));

  test('both open at level 25, their squares locked before it, with the System message', async () => {
    await set('level = 24');
    const before = await character();
    assert.deepEqual(
      before.professions.list.filter((profession) => ['mining', 'jewelcrafting'].includes(profession.id)).map((profession) => [profession.name, profession.locked, profession.unlockLevel]),
      [
        ['Górnictwo', true, 25],
        ['Jubilerstwo', true, 25],
      ],
    );
    assert.deepEqual(before.professions.rows, [['herbalism', 'mining'], ['alchemy', 'jewelcrafting'], ['crafting', 'farming'], ['cooking', 'fishing']]);
    assert.equal(before.professions.mining, null);
    const locked = await mine({ minutes: 60 });
    assert.deepEqual([locked.status, locked.data.error.message], [403, 'Górnictwo odblokujesz na poziomie postaci 25.']);
    assert.equal((await jewel({ baseId: 'ring', rarity: 'common', count: 1 })).status, 403);
    await set('level = 25');
    const { mining, jewelcrafting } = (await character()).professions;
    assert.equal(mining.place.name, 'Systemowa Kopalnia');
    assert.equal(mining.goldPerHour, 170);
    assert.deepEqual(mining.minerals.filter((mineral) => !mineral.hidden).map((mineral) => mineral.name), ['Kwarc', 'Srebrny kruszec']);
    assert.equal(mining.minerals.find((mineral) => mineral.id === 'agate').hint, 'Ukryte przez System do 5. poziomu Górnictwa.');
    // Its rules come with the content, their numbers filled in.
    const rules = (await call('GET', '/api/content')).data.how.mining;
    assert.ok(rules.some(({ text }) => text.includes('daje 2% więcej kamieni i kruszców')) && rules.some(({ text }) => text.includes('średnio 50% tego, co godzina wyprawy')), JSON.stringify(rules));
    assert.equal(jewelcrafting.place.name, 'Systemowa Szlifiernia');
    assert.deepEqual(jewelcrafting.slots.map((slot) => [slot.name, slot.ores]), [
      // At level 25 the settings take their ore three times (1.12.2026).
      ['Pierścień', 6],
      ['Amulet', 9],
      ['Talizman', 9],
    ]);
    assert.deepEqual(jewelcrafting.gems.filter((gem) => !gem.hidden).map((gem) => [gem.name, gem.bonus, gem.minutes]), [['Kwarc', 0.05, 15]]);
  });

  test('a digging: the character rests, and the report brings minerals, the veins\' gold, XP and levels', async () => {
    await set('hp = 1, gold = 0');
    assert.equal((await mine({ minutes: 45 })).data.error.code, 'invalid_duration');
    const started = await mine({ minutes: 480 });
    assert.equal(started.status, 201);
    const { activity } = started.data.character;
    assert.deepEqual([activity.kind, activity.placeName, activity.profession], ['minerals', 'Systemowa Kopalnia', 'mining']);
    assert.ok(started.data.character.regen, 'HP keeps coming back while digging');
    const hunt = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 1 } });
    assert.deepEqual([hunt.status, hunt.data.error.message], [409, 'Postać kopie w Kopalni. Poczekaj na koniec kopania.']);
    await age(480);
    // The hours of digging pass for resting too.
    await set('hp_at = hp_at - 9000000');
    const claimed = await claim();
    assert.equal(claimed.status, 200);
    const { report, character: after } = claimed.data;
    assert.equal(report.kind, 'minerals');
    assert.ok(report.minerals.some((mineral) => mineral.id === 'quartz'));
    assert.ok(report.gold > 0 && report.veins > 0);
    assert.equal(after.gold, report.gold);
    assert.deepEqual(minerals(after), Object.fromEntries(report.minerals.map((mineral) => [mineral.id, mineral.count])));
    // Minerals take no room in the bag.
    assert.equal(after.bagUsed, 0);
    // 480 minutes of work: L × levelMinutes a level (10 since 0.3.87:
    // 10 + 20 + … + 90 to level 10).
    const { level } = workProfession(content.professionsById.mining, { level: 1, xp: 0 }, 480);
    assert.equal(report.profession.levelAfter, level);
    assert.equal(after.stats.find((stat) => stat.id === 'vitality').sources.professions, (level - 1) * content.professionsById.mining.statPerLevel);
    assert.equal(after.stats.find((stat) => stat.id === 'endurance').sources.professions, (level - 1) * content.professionsById.mining.statPerLevel);
    assert.ok(after.hp > 1);
    const { data } = await call('GET', '/api/reports', { cookie });
    assert.equal(data.reports[0].kind, 'minerals');
    assert.equal(data.reports[0].gold, report.gold);
    assert.equal((await claim()).status, 409);
  });

  // The code review, 13.11.2026: the start saved the HP rested so far with
  // no check that the character was still as read, so a healing potion
  // drunk at the same moment (or an Awatar's level that heals) was undone.
  // Here the potion lands right after the request read the character, at
  // its first write (the Encyklopedia's record, settleDiscoveries).
  test('a healing potion drunk while a digging starts is not undone', async () => {
    const database = await db();
    // A herb in the bag the Encyklopedia has not written down yet: the
    // request writes it down first, before the start.
    await database.prepare(`UPDATE characters SET hp = 1, hp_at = ?, herbs = '{"comfrey":1}', discovered = '{}'`).bind(Date.now()).run();
    await database
      .prepare(
        `CREATE TRIGGER drunk_meanwhile AFTER UPDATE OF discovered ON characters
         BEGIN
           UPDATE characters SET hp = 40, version = version + 1 WHERE id = NEW.id;
         END`,
      )
      .run();
    try {
      const raced = await mine({ minutes: 60 });
      assert.equal(raced.status, 409, JSON.stringify(raced.data));
      assert.equal(raced.data.error.code, 'character_changed');
    } finally {
      await database.prepare('DROP TRIGGER IF EXISTS drunk_meanwhile').run();
    }
    assert.equal((await database.prepare('SELECT hp FROM characters').first()).hp, 40);
    assert.equal(await database.prepare('SELECT 1 FROM activities').first(), null);
    // Tried again, it starts, with the HP the potion gave.
    assert.equal((await mine({ minutes: 60 })).status, 201);
    assert.ok((await database.prepare('SELECT hp FROM characters').first()).hp >= 40);
  });

  test('calling back early gives nothing; Time Points skip a digging; minerals sell to the scrapper or go away', async () => {
    await mine({ minutes: 60 });
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).status, 200);
    const back = await character();
    assert.deepEqual([back.activity, back.minerals, back.professions.list.find((profession) => profession.id === 'mining').xp], [null, [], 0]);
    await mine({ minutes: 10 });
    const skipped = await call('POST', '/api/time/skip', { cookie, body: { target: 'activity' } });
    assert.equal(skipped.data.spent, 10);
    assert.equal((await claim()).data.report.kind, 'minerals');

    await set(`gold = 0, minerals = '{"quartz":5,"silver-ore":3}'`);
    const sold = await call('POST', '/api/minerals/sell', { cookie, body: { mineralId: 'quartz', count: 3 } });
    assert.deepEqual(sold.data.sold, { count: 3, gold: 6 });
    assert.deepEqual(minerals(sold.data.character), { quartz: 2, 'silver-ore': 3 });
    assert.equal((await call('POST', '/api/minerals/sell', { cookie, body: { mineralId: 'quartz', count: 3 } })).data.error.code, 'invalid_count');
    const thrown = await call('POST', '/api/minerals/discard', { cookie, body: { mineralId: 'silver-ore', count: 3 } });
    assert.deepEqual(minerals(thrown.data.character), { quartz: 2 });
    assert.equal((await call('POST', '/api/minerals/sell', { cookie, body: { mineralId: 'gold-ore', count: 1 } })).data.error.code, 'no_mineral');
  });

  test('the report of a digging moves the quest of minerals, and the jewels made move the quest of jewellery', async () => {
    const now = Date.now();
    const quest = (kind, count) => ({ kind, count, progress: 0, reward: { kind: 'gold', amount: 10 }, claimed: false });
    const period = (periodId, quests) => ({ period: questPeriod(periodId, now, content).key, chest: false, quests, ...(periodId === 'weekly' && { scaled: true }) });
    await set('quests = ?', JSON.stringify({ daily: period('daily', [quest('mineAny', 12), quest('jewelAny', 2)]), weekly: period('weekly', []) }));
    assert.equal((await mine({ minutes: 60 })).status, 201);
    await age(60);
    const dug = (await claim()).data;
    const found = dug.report.minerals.reduce((sum, mineral) => sum + mineral.count, 0);
    const progress = (view, kind) => view.quests.daily.quests.find((one) => one.kind === kind).progress;
    assert.equal(progress(dug.character, 'mineAny'), Math.min(12, found));
    await set(`minerals = '{"quartz":2,"silver-ore":12}'`);
    assert.equal((await jewel({ baseId: 'ring', rarity: 'common', count: 2 })).status, 201);
    await age(60);
    const made = (await claim()).data;
    assert.equal(made.report.items.length, 2);
    assert.equal(progress(made.character, 'jewelAny'), 2);
  });

  test('one order of jewels lasts 48 h at most: more is refused with the most it takes, and the Szlifiernia shows it', async () => {
    const { jewelcrafting } = (await character()).professions;
    assert.equal(jewelcrafting.maxMinutes, 2880);
    assert.equal(jewelcrafting.rarities.find((rarity) => rarity.id === 'common').maxCount, 96);
    await set(`minerals = '{"quartz":100,"silver-ore":600}'`);
    const refused = await jewel({ baseId: 'ring', rarity: 'common', count: 97 });
    assert.equal(refused.status, 400);
    assert.equal(refused.data.error.code, 'order_too_long');
    assert.equal(refused.data.error.message, 'Jedno zlecenie trwa najwyżej 48 h. Tej biżuterii zrobisz w nim najwyżej 96 szt.');
    const started = await jewel({ baseId: 'ring', rarity: 'common', count: 96 });
    assert.equal(started.status, 201);
    assert.ok(started.data.character.activity.minutes <= 2880);
    assert.deepEqual(minerals(started.data.character), { quartz: 4, 'silver-ore': 24 });
  });

  test('an order of jewels takes the gems and the ore at once and brings the jewels at the character level; stopped early, the rest comes back', async () => {
    // A ring takes 6 ore at level 25: 2 for each 10 levels begun (1.12.2026).
    await set(`minerals = '{"quartz":3,"silver-ore":13}'`);
    assert.equal((await jewel({ baseId: 'signet-ring', rarity: 'common', count: 1 })).data.error.code, 'unknown_pattern');
    assert.equal((await jewel({ baseId: 'ring', rarity: 'rare', count: 1 })).data.error.code, 'unknown_rarity');
    assert.equal((await jewel({ baseId: 'ring', rarity: 'common', count: 3 })).data.error.code, 'no_minerals');
    const started = await jewel({ baseId: 'ring', rarity: 'common', count: 2 });
    assert.equal(started.status, 201);
    assert.deepEqual(minerals(started.data.character), { quartz: 1, 'silver-ore': 1 });
    assert.deepEqual([started.data.character.activity.kind, started.data.character.activity.minutes, started.data.character.activity.count], ['jewels', 60, 2]);
    await age(60);
    const { report, character: after } = (await claim()).data;
    assert.equal(report.kind, 'jewels');
    assert.deepEqual(report.items.map((item) => [item.base, item.rarity, item.level]), [
      ['ring', 'common', 25],
      ['ring', 'common', 25],
    ]);
    assert.equal(report.made, 'Wykonano: 2 × Pierścień.');
    // The jewels wait in the Przechowalnia, out of the bag (842).
    assert.equal(report.stored, 'Gotowa biżuteria czeka w Przechowalni, poza plecakiem.');
    assert.equal(after.bag.length, 0);
    assert.deepEqual(after.professions.storage.items.map((item) => item.base), ['ring', 'ring']);

    // Stopped after the first of two: one ring, and the gem and the ore of the other back.
    await set(`minerals = '{"quartz":2,"silver-ore":12}'`);
    await jewel({ baseId: 'ring', rarity: 'common', count: 2 });
    await age(35);
    const stopped = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(stopped.data.report.items.length, 1);
    assert.deepEqual(minerals(stopped.data.character), { quartz: 1, 'silver-ore': 6 });
  });

  // 3046 and 3045 A.
  test('Kamień Peruna set in place of a Diament, which breaks; no jewellery of it; the Bractwo Kowali works and digs a fifth better', async () => {
    await set(`level = 200, class_level = 200, professions = '{"jewelcrafting":{"level":145,"xp":0},"mining":{"level":145,"xp":0}}', minerals = '{"diamond":11,"perun-ore":2,"vyraj-ore":1,"emerald":2,"gold-ore":60}'`);
    const page = (await character()).professions;
    const gems = page.jewelcrafting.gems;
    assert.deepEqual(gems.slice(-3).map((gem) => [gem.id, gem.bonus ?? null, gem.have ?? null]), [['diamond', 0.35, 11], ['perun-ore', 0.4, 2], ['vyraj-ore', null, null]]);
    assert.ok(!page.jewelcrafting.rarities.some((rarity) => ['perun-ore', 'vyraj-ore'].includes(rarity.gem?.id)));
    const bag = (await character()).minerals;
    assert.deepEqual(bag.filter((mineral) => mineral.setOnly).map((mineral) => [mineral.id, mineral.color]), [['perun-ore', '#b9c8ff'], ['vyraj-ore', '#b8f5b0']]);
    const sword = { ...generateItem({ baseId: 'sword', rarityId: 'divine', level: 200 }, createRng('kamień'), content), gem: 'diamond' };
    const { meta } = await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(sword)).run();
    const row = { id: meta.last_row_id };
    assert.equal((await jewel({ set: true, itemId: row.id, gem: 'vyraj-ore' })).data.error.code, 'locked');
    const started = await jewel({ set: true, itemId: row.id, gem: 'perun-ore' });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    await age(960);
    const { report, character: after } = (await claim()).data;
    assert.equal(report.kind, 'jewels');
    assert.equal(JSON.parse((await (await db()).prepare('SELECT data FROM items WHERE id = ?').bind(row.id).first()).data).gem, 'perun-ore');
    assert.deepEqual([minerals(after).diamond, minerals(after)['perun-ore']], [11, 1]);
    // The Diament does not go back in, and ten of them make one stone more.
    assert.equal((await jewel({ set: true, itemId: row.id, gem: 'diamond' })).data.error.code, 'weaker_gem');
    const changed = await call('POST', '/api/professions/transmute', { cookie, body: { gem: 'diamond', count: 1 } });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    assert.deepEqual([minerals(changed.data.character).diamond, minerals(changed.data.character)['perun-ore']], [1, 2]);
    // A friend of the Bractwo Kowali works a fifth sooner and digs a fifth more.
    const order = { baseId: 'ring', rarity: 'epic', count: 2, level: 20 };
    await set(`settlement = '{"relations":{},"reputation":{"smiths":1400}}', minerals = '{"emerald":2,"gold-ore":60}'`);
    assert.equal((await jewel(order)).data.character.activity.minutes, 192);
    const friend = (await character()).professions.mining.minerals.find((mineral) => mineral.id === 'quartz').perHour;
    assert.ok(Math.abs(friend / page.mining.minerals.find((mineral) => mineral.id === 'quartz').perHour - 1.2) < 1e-9);
  });

  // 3053 A.
  test('a level between a gem’s old one and its new one: the gem stays, waits for the new level, and the page says so', async () => {
    await set(`level = 100, professions = '{"jewelcrafting":{"level":90,"xp":0},"mining":{"level":90,"xp":0}}', minerals = '{"diamond":2,"star-ore":200}'`);
    const { professions, minerals: bag } = await character();
    assert.deepEqual(bag.map((mineral) => [mineral.id, mineral.count]), [['diamond', 2], ['star-ore', 200]]);
    assert.match(professions.mining.moved, /30\., 50\., 80\. i 120\. Kamienie, które masz, zostają Twoje\.$/);
    assert.match(professions.jewelcrafting.moved, /30\., 50\., 80\. i 120\./);
    assert.equal(professions.mining.minerals.find((mineral) => mineral.id === 'diamond').hint, 'Ukryte przez System do 120. poziomu Górnictwa.');
    assert.equal((await jewel({ baseId: 'ring', rarity: 'divine', count: 1 })).data.error.code, 'unknown_rarity');
    // An order begun before the change ends as it began.
    const { id } = await (await db()).prepare('SELECT id FROM characters').first();
    await (await db())
      .prepare("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'jewels', 'system-lapidary', 960, 0, 1, 's', 10, ?)")
      .bind(id, JSON.stringify({ base: 'ring', rarity: 'divine', count: 1, level: 100, minerals: { diamond: 1, 'star-ore': 22 } }))
      .run();
    const { report } = (await claim()).data;
    assert.deepEqual(report.items.map((item) => [item.base, item.rarity, item.level]), [['ring', 'divine', 100]]);
  });

  // The author, 13.12.2026: „Jubilerstwo powinno mieć te sama opcje co
  // Rzemiosło czyli robienie przedmiotów poniżej swojego poziomu postaci”.
  test('an order of jewels of a level chosen from the pattern\'s Tier up to the character\'s own, taking the ore of that level', async () => {
    await set(`level = 60, professions = '{"jewelcrafting":{"level":30,"xp":0}}', minerals = '{"quartz":10,"silver-ore":100}'`);
    const { jewelcrafting } = (await character()).professions;
    const pattern = (id) => jewelcrafting.slots.flatMap((slot) => slot.patterns).find((each) => each.id === id);
    assert.deepEqual([pattern('ring').levels, pattern('signet-ring').levels, pattern('band-ring').levels], [{ least: 1, most: 60 }, { least: 10, most: 60 }, { least: 25, most: 60 }]);
    // What the page counts for each level is what an order takes.
    for (const slot of jewelcrafting.slots) {
      assert.equal(slot.ores, jewelOres(slot.id, 60, content), slot.id);
      for (let level = 1; level <= 60; level++) assert.equal(jewelOresAt(slot, level, jewelcrafting.oreLevelStep), jewelOres(slot.id, level, content), `${slot.id} at ${level}`);
    }
    const error = async (body) => (await jewel({ rarity: 'common', count: 1, ...body })).data.error;
    for (const level of [0, 61, 1.5, '10']) assert.equal((await error({ baseId: 'ring', level })).code, 'invalid_level', String(level));
    assert.equal((await error({ baseId: 'signet-ring', level: 9 })).message, 'Wybierz poziom biżuterii od 10 do 60.');
    // Two rings of the 5th level: 2 ore each, not the 14 of the 60th.
    const started = await jewel({ baseId: 'ring', rarity: 'common', count: 2, level: 5 });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    assert.deepEqual(minerals(started.data.character), { quartz: 8, 'silver-ore': 96 });
    const options = async () => JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    assert.equal((await options()).level, 5);
    // Made, they are of the 5th level.
    await age(60);
    const { report } = (await claim()).data;
    assert.deepEqual(report.items.map((item) => [item.base, item.level]), [
      ['ring', 5],
      ['ring', 5],
    ]);
    // Without a level, the character's own; a Sygnet at its Tier's 10th.
    assert.equal((await jewel({ baseId: 'signet-ring', rarity: 'common', count: 1 })).status, 201);
    assert.equal((await options()).level, 60);
    await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal((await jewel({ baseId: 'signet-ring', rarity: 'common', count: 1, level: 10 })).status, 201);
    assert.equal((await options()).level, 10);
  });

  // The player's choice of the bag for what is made (30.11.2026): the
  // jewels go into the bag while it has room, and the rest waits in the
  // Przechowalnia.
  test('with the bag chosen, the jewels go into the bag while it has room, the rest into the Przechowalnia', async () => {
    assert.equal((await call('POST', '/api/professions/storage/destination', { cookie, body: { to: 'bag' } })).status, 200);
    await set(`minerals = '{"quartz":4,"silver-ore":24}'`);
    const rings = (view) => view.bag.filter((item) => item.base === 'ring').length;
    assert.equal((await jewel({ baseId: 'ring', rarity: 'common', count: 2 })).status, 201);
    await age(60);
    const all = (await claim()).data;
    assert.equal(all.report.stored, 'Gotowa biżuteria trafiła do plecaka.');
    assert.equal(rings(all.character), 2);
    assert.deepEqual(all.character.professions.storage.items, []);

    // Room for one more: the bag filled up to a place left.
    const database = await db();
    for (let left = all.character.bagCapacity - all.character.bagUsed; left > 1; left--) {
      await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify({ base: 'helmet', slot: 'head', level: 1, rarity: 'common', affixes: [] })).run();
    }
    assert.equal((await jewel({ baseId: 'ring', rarity: 'common', count: 2 })).status, 201);
    await age(60);
    const split = (await claim()).data;
    assert.equal(split.report.stored, '1 sztuka biżuterii zmieściła się w plecaku, a 1 czeka w Przechowalni.');
    assert.equal(rings(split.character), 3);
    assert.equal(split.character.bagUsed, split.character.bagCapacity);
    assert.deepEqual(split.character.professions.storage.items.map((item) => item.base), ['ring']);
  });

  test('taking a Sygnet apart teaches its pattern in the Szlifiernia before the 10th level, and the card and the Warsztat say where', async () => {
    const database = await db();
    await database
      .prepare(
        "INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level",
      )
      .run();
    const addItem = async (item) =>
      (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run()).meta.last_row_id;
    const signet = await addItem({ base: 'signet-ring', slot: 'ring', level: 25, rarity: 'common', affixes: [] });
    const broadsword = await addItem({ base: 'broadsword', slot: 'weapon', level: 25, rarity: 'common', affixes: [], damage: { min: 6, max: 10 } });
    const card = (id, view) => view.bag.find((item) => item.id === id).salvage;
    const before = await character();
    assert.deepEqual([card(signet, before).pattern, card(signet, before).patternAt], ['Sygnet', 'w Szlifierni']);
    assert.deepEqual([card(broadsword, before).pattern, card(broadsword, before).patternAt], ['Pałasz', 'w Warsztacie']);
    await set(`minerals = '{"quartz":1,"silver-ore":2}'`);
    assert.equal((await jewel({ baseId: 'signet-ring', rarity: 'common', count: 1 })).data.error.code, 'unknown_pattern');

    // Both at once: each pattern where it is used.
    const { status, data } = await call('POST', '/api/items/salvage', { cookie, body: { ids: [signet, broadsword] } });
    assert.equal(status, 200);
    assert.deepEqual(data.salvaged.patterns, [
      { name: 'Sygnet', at: 'w Szlifierni' },
      { name: 'Pałasz', at: 'w Warsztacie' },
    ]);
    const slots = data.character.professions.jewelcrafting.slots;
    const sygnet = slots.find((slot) => slot.id === 'ring').patterns.find((pattern) => pattern.id === 'signet-ring');
    assert.deepEqual([sygnet.name, sygnet.learned, sygnet.hidden], ['Sygnet', true, undefined]);
    assert.equal(slots.find((slot) => slot.id === 'amulet').patterns.find((pattern) => pattern.id === 'reliquary').hidden, true);
    assert.equal((await jewel({ baseId: 'signet-ring', rarity: 'common', count: 1 })).status, 201);

    // Another Sygnet teaches nothing new.
    const again = await addItem({ base: 'signet-ring', slot: 'ring', level: 25, rarity: 'common', affixes: [] });
    assert.equal(card(again, await character()).pattern, undefined);
  });

  test('a gem is set in a worn item at the end of the work, raising its numbers; a new gem destroys the old, and an item gone gives the gem back', async () => {
    await set(`minerals = '{"quartz":3}'`);
    // A sword worn and a ring in the bag.
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const sword = generateItem({ baseId: 'sword', level: 25, rarityId: 'rare' }, createRng('sword'), content);
    await database.prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0)").bind(id, JSON.stringify(sword)).run();
    await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify({ base: 'ring', slot: 'ring', level: 25, rarity: 'common', affixes: [], implicit: { stat: 'perception', value: 5 } })).run();
    const { equipment } = await character();
    const weapon = equipment.weapon;
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'agate' })).data.error.code, 'locked');
    const started = await jewel({ set: true, itemId: weapon.id, gem: 'quartz' });
    assert.equal(started.status, 201);
    // With the gem and the item's id, for their pictures in the queue of orders.
    assert.deepEqual(started.data.character.activity.set, { gem: 'Kwarc', item: weapon.name, gemId: 'quartz', itemId: weapon.id });
    assert.equal(started.data.character.activity.minutes, 15);
    await age(15);
    const { report, character: after } = (await claim()).data;
    assert.equal(report.set.text, `Kwarc tkwi teraz w przedmiocie: ${weapon.name}.`);
    assert.equal(report.set.replaced, null);
    const worn = after.equipment.weapon;
    assert.deepEqual(worn.gem, {
      id: 'quartz',
      name: 'Kwarc',
      bonus: 0.05,
      color: '#9b9b9b',
      line: 'Kwarc: +5% do wszystkich wartości',
      help: 'Kamień oprawiony w Szlifierni podnosi o 5% każdą wartość tego przedmiotu: obrażenia, pancerz i każdą cechę z listy, każdą co najmniej o 1. Liczby w nawiasie, w kolorze kamienia, pokazują, ile dodaje kamień.',
    });
    assert.notDeepEqual(worn.properties, weapon.properties);
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'quartz' })).data.error.code, 'same_gem');

    // A new gem destroys the old one.
    await set(`minerals = '{"quartz":1,"agate":1}', professions = '{"jewelcrafting":{"level":5,"xp":0}}'`);
    await jewel({ set: true, itemId: weapon.id, gem: 'agate' });
    await age(30);
    const again = (await claim()).data;
    assert.equal(again.report.set.replaced, 'Poprzedni kamień, Kwarc, rozpadł się przy oprawianiu.');
    assert.equal(again.character.equipment.weapon.gem.id, 'agate');

    // A weaker gem never takes the place of a stronger one (the author, 13.11.2026).
    const weaker = await jewel({ set: true, itemId: weapon.id, gem: 'quartz' });
    assert.equal(weaker.status, 409);
    assert.equal(weaker.data.error.code, 'weaker_gem');
    assert.equal(weaker.data.error.message, 'W tym przedmiocie tkwi Agat. Oprawisz w nim tylko mocniejszy kamień.');
    assert.deepEqual(minerals(await character()), { quartz: 1 });

    // An item gone by the end gives its gem back, and called back early the gem comes back too.
    const ring = (await character()).bag[0];
    await jewel({ set: true, itemId: ring.id, gem: 'quartz' });
    await (await db()).prepare('DELETE FROM items WHERE id = ?').bind(ring.id).run();
    await age(15);
    const gone = (await claim()).data;
    assert.equal(gone.report.set.text, 'Tego przedmiotu już nie ma. Kamień wrócił do plecaka: Kwarc.');
    assert.deepEqual(minerals(gone.character), { quartz: 1 });
    await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify({ base: 'ring', slot: 'ring', level: 25, rarity: 'common', affixes: [], implicit: { stat: 'perception', value: 5 } })).run();
    const fresh = (await character()).bag[0];
    assert.equal((await jewel({ set: true, itemId: fresh.id, gem: 'quartz' })).status, 201);
    assert.deepEqual(minerals(await character()), {});
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).data.report, null);
    assert.deepEqual(minerals(await character()), { quartz: 1 });
  });

  test('przemiana through the API: 10 gems into 1 a rarity up at once, also while the character explores; refused when locked, short or the rarest (913)', async () => {
    await set(`minerals = '{"quartz":25,"silver-ore":4}'`);
    const transmute = (body) => call('POST', '/api/professions/transmute', { cookie, body });
    // Agat is hidden until the 5th level of Jubilerstwo.
    const locked = await transmute({ gem: 'quartz', count: 1 });
    assert.deepEqual([locked.status, locked.data.error.code, locked.data.error.message], [409, 'locked', 'Ukryte przez System do 5. poziomu Jubilerstwa.']);
    await set(`professions = '{"jewelcrafting":{"level":5,"xp":0}}'`);
    assert.equal((await character()).professions.jewelcrafting.transmute.cost, 10);
    const short = await transmute({ gem: 'quartz', count: 3 });
    assert.deepEqual([short.status, short.data.error.code, short.data.error.message], [409, 'no_minerals', 'Brakuje: Kwarc (potrzeba 30).']);
    assert.equal((await transmute({ gem: 'quartz', count: 0 })).status, 400);
    assert.equal((await transmute({ gem: 'silver-ore', count: 1 })).data.error.code, 'unknown_gem');
    // While the character explores, the bag's gems change all the same.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    const done = await transmute({ gem: 'quartz', count: 2 });
    assert.equal(done.status, 200);
    assert.deepEqual(done.data.transmuted, { from: 'quartz', to: 'agate', count: 2 });
    assert.deepEqual(minerals(done.data.character), { quartz: 5, agate: 2, 'silver-ore': 4 });
    // The rarest gem has nothing above it.
    await set(`minerals = '{"vyraj-ore":10}', professions = '{"jewelcrafting":{"level":200,"xp":0}}'`);
    assert.equal((await transmute({ gem: 'vyraj-ore', count: 1 })).data.error.code, 'top_gem');
  });

  test('two przemiany at once never use the same gems twice', async () => {
    await set(`minerals = '{"quartz":10}', professions = '{"jewelcrafting":{"level":5,"xp":0}}'`);
    const body = { gem: 'quartz', count: 1 };
    const answers = await Promise.all([call('POST', '/api/professions/transmute', { cookie, body }), call('POST', '/api/professions/transmute', { cookie, body })]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
    assert.deepEqual(minerals(await character()), { agate: 1 });
  });

  // A setting's report keeps its item's card as it was made, and the card
  // opens from the Dziennik when the item is no longer there as it was. One
  // from before 0.1.77 has the gem without its line and what it means, which
  // the card reads (the code review of 0.1.77: the line said "undefined").
  test("an older setting's report shows the gem's line and what it means, as the item's card reads them", async () => {
    await set(`minerals = '{"quartz":1}'`);
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const sword = generateItem({ baseId: 'sword', level: 25, rarityId: 'rare' }, createRng('sword'), content);
    await database.prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0)").bind(id, JSON.stringify(sword)).run();
    const weapon = (await character()).equipment.weapon;
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'quartz' })).status, 201);
    await age(15);
    const { report } = (await claim()).data;
    const shown = report.set.item.gem;
    assert.equal(shown.line, 'Kwarc: +5% do wszystkich wartości');
    // As a report from before 0.1.77 keeps it.
    await database.prepare("UPDATE reports SET data = json_remove(data, '$.set.item.gem.line', '$.set.item.gem.help') WHERE id = ?").bind(report.id).run();
    const again = (await call('GET', `/api/reports/${report.id}`, { cookie })).data.report;
    assert.deepEqual(again.set.item.gem, shown);
  });

  // gracz (poz. 43), 20.11.2026: „Nie da się odebrać raportu z pracy awatara
  // w osadzaniu kamyka w itemów gdy postać główna jest na wyprawie”. The
  // claim on the way ends the work, with its XP, and frees the Awatar; the
  // gem waits beside the worn item, the exploration's report is made
  // without it (the code review of 3.11.2026), and it goes in once after.
  test('one setting of an item at a time; the Awatar\'s setting of a worn item claimed on an exploration frees it, and the gem waits for the exploration\'s report (20.11.2026)', async () => {
    await set(`minerals = '{"quartz":3}', gold = 10000, class_level = 25`);
    await call('POST', '/api/avatar/buy', { cookie });
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    // Its Witalność, raised by the gem, shows in the HP which gear fought.
    const sword = { ...generateItem({ baseId: 'sword', level: 25, rarityId: 'rare' }, createRng('sword'), content), affixes: [{ id: 'leshy', kind: 'suffix', stat: 'vitality', value: 19 }] };
    await database.prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0)").bind(id, JSON.stringify(sword)).run();
    const weapon = (await character()).equipment.weapon;
    // While the character sets a gem in the sword, the Awatar sets none in
    // it, and the other way round.
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'quartz' })).status, 201);
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'quartz', avatar: true })).data.error.code, 'setting_under_way');
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).status, 200);
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'quartz', avatar: true })).status, 201);
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'quartz' })).data.error.code, 'setting_under_way');
    // The character sets out and the Awatar's work ends on the way: its
    // report comes, with its XP, and the gem waits beside the sword.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 1 } })).status, 201);
    await age(15, 'avatar_activities');
    const early = await call('POST', '/api/avatar/claim', { cookie });
    assert.equal(early.status, 200);
    assert.equal(early.data.report.set.text, `Kamień (Kwarc) czeka: trafi do przedmiotu ${weapon.name}, gdy postać wróci z wyprawy.`);
    assert.equal(early.data.report.set.replaced, null);
    assert.ok(JSON.parse((await database.prepare('SELECT professions FROM characters').first()).professions).jewelcrafting.xp > 0);
    const away = early.data.character;
    assert.equal(away.professions.avatar.activity, null);
    assert.ok(!away.equipment.weapon.gem);
    assert.equal(away.equipment.weapon.pendingGem.id, 'quartz');
    assert.deepEqual(minerals(away), { quartz: 2 });
    // The Awatar works again at once.
    assert.equal((await mine({ minutes: 60, avatar: true })).status, 201);
    // The exploration's end: its report is made with the sword as it was,
    // and the gem goes in as it is claimed, once.
    await age(1);
    assert.equal((await character()).equipment.weapon.pendingGem.id, 'quartz');
    const trip = (await claim()).data;
    assert.equal(trip.report.summary.maxHp, away.maxHp);
    const back = trip.character;
    assert.equal(back.equipment.weapon.gem.id, 'quartz');
    assert.equal(back.equipment.weapon.pendingGem, undefined);
    assert.ok(back.maxHp > away.maxHp);
    const stored = JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(weapon.id).first()).data);
    assert.deepEqual([stored.gem, 'pendingGem' in stored], ['quartz', false]);
    const again = await character();
    assert.equal(again.equipment.weapon.gem.id, 'quartz');
    assert.deepEqual(minerals(again), { quartz: 2 });
  });

  // The author, 20.11.2026: „Spraw by w czasie wyprawy mozna bylo oprawiać
  // kamień w rzeczy spoza ekwipunku (z plecaka)”.
  test('on an exploration a setting starts only in a bag item, which takes its gem at the claim; a worn item is refused at the start (20.11.2026)', async () => {
    await set(`minerals = '{"quartz":4}', gold = 10000`);
    await call('POST', '/api/avatar/buy', { cookie });
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const sword = generateItem({ baseId: 'sword', level: 25, rarityId: 'rare' }, createRng('sword'), content);
    await database.prepare("INSERT INTO items (character_id, slot, data, created_at) VALUES (?, 'weapon', ?, 0)").bind(id, JSON.stringify(sword)).run();
    await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify({ base: 'ring', slot: 'ring', level: 25, rarity: 'common', affixes: [], implicit: { stat: 'perception', value: 5 } })).run();
    const { equipment, bag } = await character();
    const weapon = equipment.weapon;
    const ring = bag.find((item) => item.slot === 'ring');

    // On an exploration: the worn sword is refused in the words of the
    // page's note, and nothing is taken; the ring in the bag gets its gem.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    const worn = await jewel({ set: true, itemId: weapon.id, gem: 'quartz', avatar: true });
    assert.deepEqual([worn.status, worn.data.error.code, worn.data.error.message], [409, 'bag_only', 'Na wyprawie oprawisz tylko przedmioty z plecaka.']);
    assert.deepEqual(minerals(await character()), { quartz: 4 });
    const started = await jewel({ set: true, itemId: ring.id, gem: 'quartz', avatar: true });
    assert.equal(started.status, 201);
    assert.deepEqual(minerals(started.data.character), { quartz: 3 });
    await age(15, 'avatar_activities');
    const claimed = (await call('POST', '/api/avatar/claim', { cookie })).data;
    assert.equal(claimed.report.set.text, `Kwarc tkwi teraz w przedmiocie: ${ring.name}.`);
    assert.equal(claimed.character.bag.find((item) => item.id === ring.id).gem.id, 'quartz');
    assert.ok(!claimed.character.equipment.weapon.gem);
    assert.equal(claimed.character.activity.kind, 'hunt');

    // Outside an exploration nothing changes: at another work of the
    // character the Awatar sets a gem in what it wears, and at home the
    // character does too.
    await database.prepare('DELETE FROM activities').run();
    assert.equal((await mine({ minutes: 60 })).status, 201);
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'quartz', avatar: true })).status, 201);
    await age(15, 'avatar_activities');
    assert.equal((await call('POST', '/api/avatar/claim', { cookie })).data.character.equipment.weapon.gem.id, 'quartz');
    await database.prepare('DELETE FROM activities').run();
    await database.prepare("UPDATE characters SET professions = '{\"jewelcrafting\":{\"level\":5,\"xp\":0}}', minerals = '{\"agate\":1}'").run();
    assert.equal((await jewel({ set: true, itemId: weapon.id, gem: 'agate' })).status, 201);
  });

  test('"Sprzedaj zbędne" keeps an item with a gem, as an upgraded one', async () => {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const ring = { base: 'ring', slot: 'ring', level: 25, rarity: 'common', affixes: [], implicit: { stat: 'perception', value: 5 } };
    for (const data of [ring, { ...ring, gem: 'quartz' }]) {
      await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify(data)).run();
    }
    const sold = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'divine' } });
    assert.equal(sold.data.sold.count, 1);
    assert.deepEqual(sold.data.character.bag.map((item) => item.gem?.id ?? null), ['quartz']);
  });

  test('the Awatar Systemu digs while the character explores and brings the minerals, the gold, half of the XP and all of the profession\'s progress', async () => {
    await set('gold = 10000');
    await call('POST', '/api/avatar/buy', { cookie });
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 1 } })).status, 201);
    const started = await mine({ minutes: 120, avatar: true });
    assert.equal(started.status, 201);
    assert.equal(started.data.character.professions.avatar.activity.kind, 'minerals');
    await age(120, 'avatar_activities');
    const claimed = await call('POST', '/api/avatar/claim', { cookie });
    const { report, character: after } = claimed.data;
    assert.equal(report.avatar, true);
    assert.equal(report.summary.xp, Math.round(workXp(25, 120, content) * content.avatar.share));
    assert.equal(after.gold, report.gold);
    // All of the profession's progress since 0.3.87 (1020.1), half of the XP.
    assert.equal(after.professions.list.find((profession) => profession.id === 'mining').level, workProfession(content.professionsById.mining, { level: 1, xp: 0 }, Math.round(120 * content.avatar.professionShare)).level);
    assert.ok(after.minerals.length > 0);
  });
});

// Jubilerstwo's „Oprawianie” on the page (src/client/jewel-setting.js,
// 21.11.2026): with no one free the figure and „Z plecaka” stay, dim, and
// the line over them says why and when; players had found no „Z plecaka”
// while the character explored, as the tab showed nothing then.
describe('Oprawianie: the line over the figure', () => {
  const character = (kind, owned) => ({ activity: kind ? { kind } : null, professions: { avatar: { owned } } });
  const BAG = 'Oprawisz kamień w przedmiocie z plecaka, także gdy postać jest na wyprawie (pracę wykona Awatar Systemu).';

  test('with someone free: a tap at home, only the bag away, and what „Z plecaka” is for while at home', async () => {
    const { settingLines } = await import('../src/client/jewel-setting.js');
    assert.deepEqual(settingLines(character(null, false), false, ''), { hint: 'Stuknij przedmiot albo Rdzeń, żeby oprawić w nim kamień.', bag: BAG });
    // The character mining, the Awatar free.
    assert.deepEqual(settingLines(character('minerals', true), false, 'kopie w Kopalni'), { hint: 'Stuknij przedmiot albo Rdzeń, żeby oprawić w nim kamień.', bag: BAG });
    assert.deepEqual(settingLines(character('hunt', true), false, 'jest na wyprawie'), { hint: 'Na wyprawie oprawisz tylko przedmioty z plecaka.', bag: null });
  });

  test('with no one free: one line of why and when, by the Awatar bought or not', async () => {
    const { settingLines } = await import('../src/client/jewel-setting.js');
    const hint = (kind, owned, doing) => settingLines(character(kind, owned), true, doing).hint;
    assert.equal(hint('hunt', true, 'jest na wyprawie'), 'Postać jest na wyprawie. Kamień w przedmiocie z plecaka oprawi Awatar Systemu, gdy będzie wolny.');
    assert.equal(hint('hunt', false, 'jest na wyprawie'), 'Postać jest na wyprawie. W trakcie wyprawy oprawia tylko Awatar Systemu.');
    // The author's case: the character mining, the Awatar at work.
    assert.equal(hint('minerals', true, 'kopie w Kopalni'), 'Postać kopie w Kopalni, a Awatar Systemu jest zajęty. Oprawisz kamień, gdy któreś z nich będzie wolne.');
    assert.equal(hint('minerals', false, 'kopie w Kopalni'), 'Postać kopie w Kopalni. Oprawisz kamień, gdy będzie wolna.');
    // „Z plecaka” says what it is for only where the hint does not.
    assert.equal(settingLines(character('hunt', true), true, 'jest na wyprawie').bag, null);
    assert.equal(settingLines(character('minerals', true), true, 'kopie w Kopalni').bag, BAG);
  });
});
