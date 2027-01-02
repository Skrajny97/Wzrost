import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  applyHunt,
  exchangeBlock,
  confirmationEmail,
  championEncounter,
  championItemRarity,
  monsterXp,
  fireDay,
  fireTrade,
  fireTradeBlock,
  fireUnitsMade,
  resourceExchange,
  shopBlock,
  shopLevelFor,
  shopOffer,
  hpAfterHunt,
  areaDangers,
  bestiaryChest,
  bestiaryFull,
  landBestiaryChest,
  landBestiaryFull,
  openedChestEntry,
  openedChests,
  meetingChances,
  regionDangers,
  areaFor,
  autoDistribute,
  autoEquip,
  bagCapacity,
  bagOverflow,
  breakChance,
  buildingLevel,
  campBonus,
  campLevels,
  construction,
  effectText,
  missingFor,
  collect,
  collectWithFills,
  collectorTakes,
  production,
  wholeFills,
  regenPerMinute,
  restBonus,
  upgradeChance,
  upgradeCost,
  upgradeMinutes,
  buildMinutes,
  buildSpeed,
  buildsUnderWay,
  cancelFromQueue,
  plannedLevel,
  queueEnd,
  replanQueue,
  shiftQueue,
  campEffectText,
  campLevel,
  upgradeView,
  upgradeMaterials,
  upgradedItem,
  rollUpgrade,
  heldOfRarity,
  piecesOfRarity,
  rarityNeedView,
  stacksOfRarity,
  canUse,
  computeStats,
  baseResist,
  craftLevelFor,
  craftMinutes,
  craftPace,
  craftTable,
  createRng,
  coreEffects,
  makeArtifact,
  rollRarity,
  damageScale,
  earnedPoints,
  estimateThreat,
  explorationPace,
  faintChances,
  faintPenalty,
  freePoints,
  gainedTimePoints,
  gearLevel,
  generateItem,
  classXpToNext,
  hoursToNext,
  huntDurations,
  unlockMessages,
  nextHuntUnlock,
  huntingHours,
  xpPerHour,
  huntReport,
  lateRewards,
  applyWork,
  workXp,
  expectedExploration as expectedExplorationOf,
  wantedGold as wantedGoldOf,
  faintForfeit,
  itemName,
  itemView,
  itemUpgradeCost,
  itemProperties,
  lowLevelMultiplier,
  withRareOdds,
  easyPlace,
  rareCatchUp,
  materialDrops,
  materialView,
  materialsText,
  monsterCombatant,
  orderMaterials,
  orderSalvage,
  orderSalvageMany,
  playerCombatant,
  pointSpreadOf,
  randomItem,
  rarityUpChances,
  reduction,
  restedHp,
  rollEncounter,
  sellPrice,
  simulateFight,
  resourceBundle,
  salvageYield,
  settleCrafting,
  simulateHunt,
  youngChestFactor,
  statShares,
  extraValues,
  combatValues,
  compareWithoutUpgrades,
  equipChange,
  equipVerdict,
  gearVerdict,
  gearPower,
  itemLines,
  THREAT_LEVELS,
  unlockedFeatures,
  areasOpened,
  areaUnlocked,
  areaUnlockLevel,
  xpToNext,
  addQuestProgress,
  chestItem,
  chestReady,
  countedForm,
  currentQuests,
  drawQuests,
  huntKills,
  questArea,
  questCreatures,
  questLevel,
  monthDaysLeft,
  periodShare,
  questPeriod,
  questText,
  questsStale,
  questsView,
  parseStack,
  timePointsOffer,
  rerolledQuest,
  rerolledQuests,
  unknownCreatures,
  weekShare,
  withChest,
  withClaimed,
  beastChest,
  beastChestTier,
  expeditionChest,
  expeditionGuardian,
  guildBeast,
  guildExpedition,
  wandererGoods,
  warChest,
  wheelPrizes,
} from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { calm, content, newCharacter } from './helpers/content.js';
import { progressionBefore } from './helpers/curve-before.js';

// The game's rules without a young character's extra chests
// (rewards.youngChests): the finds as they come from character level 25 on.
const plainChests = { ...content, balance: { ...content.balance, rewards: { ...content.balance.rewards, youngChests: undefined } } };


// A few level 1 common items of a class, like the first gear a character finds.
const KITS = {
  warrior: ['sword', 'shield', 'chainmail', 'helmet'],
  archer: ['bow', 'quiver', 'tunic', 'hood'],
  mage: ['staff', 'focus', 'robe', 'hood'],
  cleric: ['aspergillum', 'shield', 'surplice', 'cowl'],
  shadow: ['dagger', 'tunic', 'hood'],
};
const kit = (classId, seed = 'kit') => {
  const rng = createRng(seed);
  return KITS[classId].map((baseId) => generateItem({ baseId, level: 1, element: baseId === 'staff' ? 'fire' : undefined }, rng, content));
};

describe('random numbers', () => {
  test('the same seed gives the same sequence', () => {
    const a = createRng('ziarno');
    const b = createRng('ziarno');
    const c = createRng('inne ziarno');
    const first = Array.from({ length: 5 }, () => a.next());
    assert.deepEqual(first, Array.from({ length: 5 }, () => b.next()));
    assert.notDeepEqual(first, Array.from({ length: 5 }, () => c.next()));
  });

  test('helpers stay in range and follow the weights', () => {
    const rng = createRng('zakres');
    const counts = { rare: 0, common: 0 };
    for (let i = 0; i < 4000; i++) {
      const value = rng.int(3, 5);
      assert.ok(value >= 3 && value <= 5 && Number.isInteger(value));
      counts[rng.weighted([{ id: 'common', weight: 3 }, { id: 'rare', weight: 1 }]).id] += 1;
    }
    assert.ok(Math.abs(counts.common / 4000 - 0.75) < 0.03);
  });
});

describe('statistics', () => {
  test('show where every point comes from', () => {
    const character = newCharacter('warrior', { level: 3, classLevel: 2, points: { strength: 5 } });
    const sword = generateItem({ baseId: 'sword', level: 2, rarityId: 'rare', affixIds: ['bear'] }, createRng('x'), content);
    const { totals, sources } = computeStats(character, [sword], content);
    const base = content.classesById.warrior.baseStats.strength + content.classesById.warrior.growth.strength;
    assert.deepEqual(sources.strength, { class: base, character: 5, professions: 0, equipment: sword.affixes[0].value, core: 0 });
    assert.equal(totals.strength, base + 5 + sword.affixes[0].value);
  });

  test('a character level gives 14 points, a class level none (3335 A)', () => {
    const character = newCharacter('mage', { level: 4, classLevel: 3, points: { intellect: 10 } });
    assert.equal(earnedPoints(character, content), 14 * 3);
    assert.equal(freePoints(character, content), 32);
  });

  test('"Rozdaj według klasy" spends every free point by the class weights', () => {
    const character = newCharacter('archer', { level: 3, classLevel: 2, points: { vitality: 1 } });
    const points = autoDistribute(character, content);
    assert.equal(freePoints({ ...character, points }, content), 0);
    // In the parts the class suggests: four of ten into its main stat and
    // into Witalność, two into its second one.
    const parts = pointSpreadOf(character, content);
    assert.deepEqual(parts, { dexterity: 4, vitality: 4, perception: 2 });
    for (const stat of content.statIds) assert.equal((points[stat] ?? 0) - (character.points[stat] ?? 0) > 0, (parts[stat] ?? 0) > 0, stat);
    assert.ok(points.dexterity > points.perception);
  });
});

describe('items', () => {
  test('rarity sets the number of affixes and the budget grows with it', () => {
    const rng = createRng('rzadkość');
    for (const rarity of content.rarities) {
      const item = generateItem({ baseId: 'sword', level: 10, rarityId: rarity.id }, rng, content);
      assert.equal(item.affixes.length, rarity.affixes);
      assert.equal(new Set(item.affixes.map((affix) => affix.id)).size, rarity.affixes);
    }
    const common = generateItem({ baseId: 'ring', level: 10 }, rng, content);
    const divine = generateItem({ baseId: 'ring', level: 10, rarityId: 'divine' }, rng, content);
    const total = (item) => item.implicit.value + item.affixes.reduce((sum, affix) => sum + affix.value, 0);
    assert.ok(total(divine) > 2 * total(common));
  });

  test('names agree with the grammatical gender of the base', () => {
    const rng = createRng('nazwy');
    const named = (baseId, affixIds) => itemName(generateItem({ baseId, level: 1, rarityId: 'unique', affixIds }, rng, content), content);
    assert.equal(named('sword', ['wolf', 'mist']), 'Wilczy Miecz Rysia');
    assert.equal(named('shield', ['wolf', 'mist']), 'Wilcza Tarcza Rysia');
    assert.equal(named('aspergillum', ['wolf', 'mist']), 'Wilcze Kropidło Rysia');
    assert.equal(named('boots', ['oak', 'leshy']), 'Dzicze Buty Puszczyka');
    assert.equal(itemName(generateItem({ baseId: 'bow', level: 1 }, rng, content), content), 'Łuk');
  });

  test('the creatures living where an item was found name its affixes', () => {
    const rng = createRng('afiksy miejsca');
    for (const area of content.areas) {
      const living = new Set(areaDangers(area, content).map((danger) => danger.monsterId));
      for (let i = 0; i < 200; i++) {
        const item = randomItem(area.maxLevel, rng, content, { rarityId: 'legendary', area });
        for (const affix of item.affixes) assert.ok(living.has(affix.monster), `${area.name}: ${affix.monster}`);
      }
    }
    // The author's find: no Fokus Puszczyka from Skraj Wiatrołomów, where no
    // tawny owl lives.
    const edge = content.areasById['windfalls-edge'];
    const names = Array.from({ length: 400 }, () => itemName(generateItem({ baseId: 'focus', level: 5, rarityId: 'unique', area: edge }, rng, content), content));
    assert.ok(!names.some((name) => name.includes('Puszczyk')));
    assert.ok(names.some((name) => name.includes('Wilka')));
  });

  test('the place only names the affixes: what they give rolls as anywhere', () => {
    for (const area of content.areas) {
      const anywhere = generateItem({ baseId: 'ring', level: 20, rarityId: 'divine' }, createRng(`ten sam ${area.id}`), content);
      const here = generateItem({ baseId: 'ring', level: 20, rarityId: 'divine', area }, createRng(`ten sam ${area.id}`), content);
      assert.deepEqual(
        here.affixes.map(({ monster, ...affix }) => affix),
        anywhere.affixes,
      );
    }
  });

  test('a creature names one affix of an item while the place has others', () => {
    const rng = createRng('jeden stwór');
    for (const area of [content.areasById['windfalls-edge'], content.areasById['boar-thicket']]) {
      for (let i = 0; i < 400; i++) {
        const item = generateItem({ baseId: 'helmet', level: 5, rarityId: 'epic', area }, rng, content);
        const named = new Set();
        for (const affix of item.affixes) {
          if (area.affixNames[affix.kind].some((name) => !named.has(name.monster))) assert.ok(!named.has(affix.monster), `${area.id}: ${affix.monster} twice`);
          named.add(affix.monster);
        }
        // So the name never has one creature twice: no "Wilczy Hełm Wilka".
        const [prefix, suffix] = ['prefix', 'suffix'].map((kind) => item.affixes.find((affix) => affix.kind === kind));
        assert.notEqual(prefix.monster, suffix.monster);
      }
    }
  });

  test('an item found before keeps the names of its affixes', () => {
    const old = (affixes) => itemName({ base: 'focus', affixes: affixes.map(([id, kind]) => ({ id, kind, stat: 'wisdom', value: 3 })) }, content);
    assert.equal(old([['owl', 'prefix'], ['leshy', 'suffix']]), 'Puszczykowy Fokus Puszczyka');
    assert.equal(old([['mire', 'suffix']]), 'Fokus Topieli');
  });

  test('a later talisman of the family drops up to its class level, fits from it, and is stronger', () => {
    const rng = createRng('talizmany');
    const talismans = (maxClassLevel, count = 400) => {
      const found = [];
      for (let index = 0; index < count; index++) {
        const item = randomItem(20, rng, content, { classId: 'mage', maxClassLevel });
        if (item.slot === 'talisman') found.push(item.base);
      }
      return found;
    };
    const below = talismans(9);
    assert.ok(below.length > 0 && below.every((base) => base === 'talisman'), 'no Otoczak below class level 10');
    const from = talismans(10);
    assert.ok(from.includes('talisman') && from.includes('holed-stone'), 'both talismans from class level 10');
    // A family with two bases drops no more often than one with a single base.
    assert.ok(Math.abs(from.length - below.length) < 30, `${below.length} and ${from.length} talismans`);
    assert.equal(canUse('holed-stone', 'mage', content, 9), false);
    assert.equal(canUse('holed-stone', 'warrior', content, 10), true);
    assert.equal(canUse('holed-stone', 'mage', content), true);
    assert.equal(itemView(generateItem({ baseId: 'holed-stone', level: 10 }, rng, content), content).classLevel, 10);
    assert.equal(itemView(generateItem({ baseId: 'talisman', level: 10 }, rng, content), content).classLevel, null);
    // Every item is worn by its Tier, the Encyklopedia's, wherever it came
    // from (the author: "Niech przedmioty z Wymian i Targowiska działają w
    // oparciu o Tiery a nie poziomy samej broni"), and the card names it.
    const axe = generateItem({ baseId: 'bearded-axe', level: 36 }, rng, content);
    for (const from of [{}, { traded: 1 }, { chest: 1 }]) assert.equal(itemView({ ...axe, ...from }, content).classLevel, 25);
    assert.equal(itemView(axe, content).tier, 'Ranga III');
    assert.equal(itemView(generateItem({ baseId: 'talisman', level: 60 }, rng, content), content).tier, 'Ranga I');
    assert.equal(itemView(generateItem({ baseId: 'holed-stone', level: 10 }, rng, content), content).tier, 'Ranga II');
    // Stronger by a slightly higher factor (0.32 against 0.3) and a flat
    // +2–4 Witalność on top: the lead grows only a little with the level.
    let lowLead = 0;
    for (const level of [6, 10, 100, 400]) {
      const charm = generateItem({ baseId: 'talisman', level }, rng, content).implicit.value;
      const leads = [...new Set(Array.from({ length: 40 }, () => generateItem({ baseId: 'holed-stone', level }, rng, content).implicit.value - charm))].sort((a, b) => a - b);
      assert.equal(leads.length, 3, `level ${level}: ${leads}`);
      assert.equal(leads[2] - leads[0], 2, `level ${level}: ${leads}`);
      const fromFactor = leads[0] - 2;
      assert.ok(fromFactor >= 0 && fromFactor <= Math.ceil(charm * 0.1) + 1, `level ${level}: ${fromFactor} more on ${charm}`);
      if (level === 10) lowLead = fromFactor;
      if (level === 400) assert.ok(fromFactor > lowLead, `the factor shows at level 400: ${fromFactor}`);
    }
    const stone = generateItem({ baseId: 'holed-stone', level: 10 }, rng, content);
    assert.deepEqual(autoEquip([], [stone], content, 'mage', 9), []);
    assert.deepEqual(autoEquip([], [stone], content, 'mage', 10), [0]);
  });

  test('each later base of a category is a better version from its class level', () => {
    const later = content.bases.filter((base) => base.family);
    assert.ok(later.length >= 63, `${later.length} later bases`);
    const key = { weapon: 'damageFactor', armor: 'armorFactor', implicit: 'statFactor' };
    const number = (item) => (item.damage ? (item.damage.min + item.damage.max) / 2 : item.armor ?? item.implicit.value);
    const rng = createRng('lepsze-wersje');
    const rolls = (baseId, level) => Array.from({ length: 12 }, () => number(generateItem({ baseId, level }, rng, content)));
    for (const base of later) {
      const first = content.basesById[base.family];
      // The base before it in its family: the one of the next lower class level.
      const before = content.bases
        .filter((other) => (other.family ?? other.id) === base.family && (other.classLevel ?? 1) < base.classLevel)
        .reduce((best, other) => ((other.classLevel ?? 1) > (best.classLevel ?? 1) ? other : best));
      assert.ok([10, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 500].includes(base.classLevel), base.id);
      // At most 60% above the first base's (Tier XIII: x1.60, rounded up to
      // hundredths; Tier XII: x1.55; Tier XI: x1.50; Tier X: x1.45).
      assert.ok(base[key[base.kind]] > before[key[base.kind]] && base[key[base.kind]] <= Math.ceil(first[key[base.kind]] * 160 - 1e-9) / 100, base.id);
      for (const cls of content.classes) {
        assert.equal(canUse(base.id, cls.id, content), canUse(first.id, cls.id, content), `${base.id} for ${cls.id}`);
      }
      // Even its weakest roll beats the best roll of the base before it at
      // the same item level.
      for (const level of [10, 100]) {
        const weakest = Math.min(...rolls(base.id, level));
        const best = Math.max(...rolls(before.id, level));
        assert.ok(weakest > best, `${base.id} at level ${level}: ${weakest} against ${before.id} ${best}`);
      }
    }
  });

  test('every category has bases from class levels 10, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250 and 500, dropping from those levels', () => {
    const firsts = content.bases.filter((base) => !base.family);
    for (const first of firsts) {
      const levels = content.bases.filter((base) => base.family === first.id).map((base) => base.classLevel);
      assert.deepEqual(levels, [10, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 500], first.id);
    }
    assert.equal(canUse('saber', 'warrior', content, 24), false);
    assert.equal(canUse('saber', 'warrior', content, 25), true);
    assert.equal(canUse('estoc', 'warrior', content, 49), false);
    assert.equal(canUse('estoc', 'warrior', content, 50), true);
    assert.equal(canUse('estoc', 'mage', content, 50), false);
    // Tier V (the author's 582): the Karabela from class level 75.
    assert.equal(canUse('karabela', 'warrior', content, 74), false);
    assert.equal(canUse('karabela', 'warrior', content, 75), true);
    // Tier VI (665): the Flamberg from class level 100.
    assert.equal(canUse('flamberge', 'warrior', content, 99), false);
    assert.equal(canUse('flamberge', 'warrior', content, 100), true);
    assert.equal(canUse('flamberge', 'mage', content, 100), false);
    // Tier VII (814): the Miecz koronacyjny from class level 125.
    assert.equal(canUse('coronation-sword', 'warrior', content, 124), false);
    assert.equal(canUse('coronation-sword', 'warrior', content, 125), true);
    assert.equal(canUse('coronation-sword', 'mage', content, 125), false);
    // Tier VIII (949): the Miecz samosiek from class level 150.
    assert.equal(canUse('self-swinging-sword', 'warrior', content, 149), false);
    assert.equal(canUse('self-swinging-sword', 'warrior', content, 150), true);
    // Tier IX (1018): Szczerbiec from class level 175.
    assert.equal(canUse('szczerbiec', 'warrior', content, 174), false);
    assert.equal(canUse('szczerbiec', 'warrior', content, 175), true);
    assert.equal(canUse('szczerbiec', 'mage', content, 175), false);
    // Tier X (1086): the Miecz Grunwaldzki from class level 200.
    assert.equal(canUse('grunwald-sword', 'warrior', content, 199), false);
    assert.equal(canUse('grunwald-sword', 'warrior', content, 200), true);
    // Tiers XI and XII (DECISIONS.md, „Tiery XI i XII przedmiotów”): the
    // Miecz Rugiewita from class level 225, the Miecz Arkony from 250.
    assert.equal(canUse('rugievit-sword', 'warrior', content, 224), false);
    assert.equal(canUse('rugievit-sword', 'warrior', content, 225), true);
    assert.equal(canUse('arkona-sword', 'warrior', content, 249), false);
    assert.equal(canUse('arkona-sword', 'warrior', content, 250), true);
    assert.equal(canUse('arkona-sword', 'mage', content, 250), false);
    // Tier XIII (DECISIONS.md, „Tier XIII przedmiotów”): the Szabla
    // Wołodyjowskiego from class level 500.
    assert.equal(canUse('wolodyjowski-sabre', 'warrior', content, 499), false);
    assert.equal(canUse('wolodyjowski-sabre', 'warrior', content, 500), true);
    assert.equal(canUse('wolodyjowski-sabre', 'mage', content, 500), false);
    assert.equal(canUse('self-swinging-sword', 'mage', content, 150), false);
    const rng = createRng('trzecie-bazy');
    const swords = (maxClassLevel) => {
      const found = new Set();
      for (let index = 0; index < 600; index++) {
        const item = randomItem(60, rng, content, { classId: 'warrior', maxClassLevel });
        if (item.slot === 'weapon' && content.basesById[item.base].family === 'sword') found.add(item.base);
      }
      return [...found].sort();
    };
    assert.deepEqual(swords(24), ['broadsword']);
    assert.deepEqual(swords(25), ['broadsword', 'saber']);
    assert.deepEqual(swords(50), ['broadsword', 'estoc', 'saber']);
    // On an exploration the top level of the place, in the weekly chest, at
    // the Targowisko and in the Salon Gier the class level: the Flamberg
    // from 100 (Stare Wyrobisko, 96–100, reaches it).
    assert.deepEqual(swords(99), ['broadsword', 'estoc', 'karabela', 'saber']);
    assert.deepEqual(swords(100), ['broadsword', 'estoc', 'flamberge', 'karabela', 'saber']);
    // The Miecz koronacyjny from 125 (Rokitowe Bezdno, 121–125, the last
    // place of Czarne Bagno, reaches it).
    assert.deepEqual(swords(124), ['broadsword', 'estoc', 'flamberge', 'karabela', 'saber']);
    assert.deepEqual(swords(125), ['broadsword', 'coronation-sword', 'estoc', 'flamberge', 'karabela', 'saber']);
    // The Miecz samosiek from 150 (Pogorzelisko, 146–150, the last place
    // of Sosnowe Wydmy, reaches it).
    assert.deepEqual(swords(149), ['broadsword', 'coronation-sword', 'estoc', 'flamberge', 'karabela', 'saber']);
    assert.deepEqual(swords(150), ['broadsword', 'coronation-sword', 'estoc', 'flamberge', 'karabela', 'saber', 'self-swinging-sword']);
    // The Miecz Rugiewita from 225 (Kamienny Tron, 221–225, the last place of
    // Gołoborza, reaches it) and the Miecz Arkony from 250 (Zaklęty Dwór,
    // 246–250, the last place of Jodłowa Puszcza).
    assert.ok(!swords(224).includes('rugievit-sword') && swords(225).includes('rugievit-sword'));
    assert.ok(!swords(249).includes('arkona-sword') && swords(250).includes('arkona-sword'));
    // The Szabla Wołodyjowskiego from 500 (Perunowy Szczyt, 496–500, the
    // last place of Wierzchołek Świata, reaches it).
    assert.ok(!swords(499).includes('wolodyjowski-sabre') && swords(500).includes('wolodyjowski-sabre'));
  });

  // The author's 570 A and 665: Tier VI from class level 100, one base in
  // each family, by the rule of Tier V (DECISIONS.md, "Tier V w grze").
  test('Tier V and VI follow the Tier rule: the first base\'s factor x1.20 and x1.25 rounded up to hundredths, the bonus up to half again the Tier below\'s and from one above its best', () => {
    const key = { weapon: 'damageFactor', armor: 'armorFactor', implicit: 'statFactor' };
    // Half again a whole number is whole or a half: a half goes to the even
    // number, as Tier V did (Halabarda 58.5 to 58, Łuk tatarski 43.5 to 44).
    const halfAgain = (max) => {
      const down = Math.floor(max * 1.5);
      return down === max * 1.5 || down % 2 === 0 ? down : down + 1;
    };
    const sixth = content.bases.filter((base) => base.classLevel === 100);
    assert.deepEqual(
      sixth.map((base) => base.name),
      [
        'Flamberg', 'Topór dwusieczny', 'Cinquedea', 'Łuk scytyjski', 'Kaduceusz', 'Krzyż procesyjny', 'Tarcza turniejowa', 'Kołczan paradny',
        'Łamacz mieczy', 'Astrolabium', 'Diadem', 'Hełm garnczkowy', 'Kontusz', 'Zbroja gotycka', 'Ferezja', 'Aureola', 'Sutanna',
        'Rękawice sokolnicze', 'Sabatony', 'Kamea', 'Pierścień wieczności', 'Lunula',
      ],
    );
    for (const [classLevel, step] of [[75, 120], [100, 125]]) {
      for (const base of content.bases.filter((one) => one.classLevel === classLevel)) {
        const first = content.basesById[base.family];
        const below = content.bases.find((one) => one.family === base.family && one.classLevel === classLevel - 25);
        assert.equal(base[key[base.kind]], Math.ceil(first[key[base.kind]] * step - 1e-9) / 100, base.id);
        assert.deepEqual(base.bonus, { min: below.bonus.max + 1, max: halfAgain(below.bonus.max) }, base.id);
        assert.equal(base.slot, first.slot, base.id);
      }
    }
    // Two of the author's: the Flamberg 1.2 x 1.25 = 1.5 and 55–81 (the
    // Karabela's 54), the Cinquedea 0.85 x 1.25 = 1.0625, so 1.07, and
    // 40–58 (the Kris's 39, half again 58.5).
    assert.deepEqual([content.basesById.flamberge.damageFactor, content.basesById.flamberge.bonus], [1.5, { min: 55, max: 81 }]);
    assert.deepEqual([content.basesById.cinquedea.damageFactor, content.basesById.cinquedea.bonus], [1.07, { min: 40, max: 58 }]);
    // The weakest Tier VI piece beats the best of Tier V at the levels it
    // drops at, and well past them.
    const number = (item) => (item.damage ? (item.damage.min + item.damage.max) / 2 : item.armor ?? item.implicit.value);
    const rng = createRng('szosty-tier');
    const rolls = (baseId, level) => Array.from({ length: 24 }, () => number(generateItem({ baseId, level }, rng, content)));
    for (const base of sixth) {
      const fifth = content.bases.find((one) => one.family === base.family && one.classLevel === 75);
      for (const level of [100, 150, 300]) {
        const weakest = Math.min(...rolls(base.id, level));
        const best = Math.max(...rolls(fifth.id, level));
        assert.ok(weakest > best, `${base.id} at level ${level}: ${weakest} against ${fifth.id} ${best}`);
      }
    }
  });

  // The author's 814: Tier VII from class level 125, one base in each
  // family, by the rule of Tiers V and VI with x1.30. Its bonus stops at half
  // again Tier VI's best, a half rounded down, as the author's example has
  // it: the Miecz koronacyjny 82–121, the Flamberg's 81 half again 121.5
  // (DECISIONS.md, "Tier VII przedmiotów").
  test('Tier VII follows the Tier rule: the first base\'s factor x1.30 rounded up to hundredths, the bonus from one above Tier VI\'s best up to half again it, rounded down', () => {
    const key = { weapon: 'damageFactor', armor: 'armorFactor', implicit: 'statFactor' };
    const seventh = content.bases.filter((base) => base.classLevel === 125);
    assert.deepEqual(
      seventh.map((base) => base.name),
      [
        'Miecz koronacyjny', 'Nadziak', 'Baselard', 'Łuk perski', 'Laska arcymaga', 'Pacyfikał', 'Tarcza królewska', 'Kołczan koronny', 'Rondel',
        'Klepsydra', 'Czapka magnacka', 'Armet', 'Czamara', 'Zbroja maksymiliańska', 'Szuba', 'Korona proroka', 'Paliusz',
        'Rękawice hetmańskie', 'Buty safianowe', 'Pektorał', 'Pierścień przodków', 'Grzywna',
      ],
    );
    const sixthOf = (base) => content.bases.find((one) => one.family === base.family && one.classLevel === 100);
    for (const base of seventh) {
      const first = content.basesById[base.family];
      const sixth = sixthOf(base);
      assert.equal(base[key[base.kind]], Math.ceil(first[key[base.kind]] * 130 - 1e-9) / 100, base.id);
      assert.deepEqual(base.bonus, { min: sixth.bonus.max + 1, max: Math.floor(sixth.bonus.max * 1.5) }, base.id);
      // All else as the family's Tier VI base has it: the slot and the kind,
      // a weapon's attack, damage, elements and sound, a jewel's statistic.
      const own = new Set(['id', 'name', 'gender', 'classLevel', 'bonus', key[base.kind]]);
      const rest = (one) => Object.fromEntries(Object.entries(one).filter(([field]) => !own.has(field)));
      assert.deepEqual(rest(base), rest(sixth), base.id);
    }
    // The author's: the Miecz koronacyjny 1.2 x 1.3 = 1.56 and 82–121; the
    // Baselard 0.85 x 1.3 = 1.105, so 1.11, and 59–87 (the Cinquedea's 58).
    assert.deepEqual([content.basesById['coronation-sword'].damageFactor, content.basesById['coronation-sword'].bonus], [1.56, { min: 82, max: 121 }]);
    assert.deepEqual([content.basesById.baselard.damageFactor, content.basesById.baselard.bonus], [1.11, { min: 59, max: 87 }]);
    // The weakest Tier VII piece beats the best of Tier VI at the levels it
    // drops at, and well past them.
    const number = (item) => (item.damage ? (item.damage.min + item.damage.max) / 2 : item.armor ?? item.implicit.value);
    const rng = createRng('siodmy-tier');
    const rolls = (baseId, level) => Array.from({ length: 24 }, () => number(generateItem({ baseId, level }, rng, content)));
    for (const base of seventh) {
      const sixth = sixthOf(base);
      for (const level of [125, 150, 300]) {
        const weakest = Math.min(...rolls(base.id, level));
        const best = Math.max(...rolls(sixth.id, level));
        assert.ok(weakest > best, `${base.id} at level ${level}: ${weakest} against ${sixth.id} ${best}`);
      }
    }
  });

  // The author's 949: Tier VIII from class level 150, one base in each
  // family, by the rule of Tier VII with x1.35: the bonus from one above
  // Tier VII's best up to half again it, a half rounded down (DECISIONS.md,
  // "Tier VIII przedmiotów").
  test('Tier VIII follows the Tier rule: the first base\'s factor x1.35 rounded up to hundredths, the bonus from one above Tier VII\'s best up to half again it, rounded down', () => {
    const key = { weapon: 'damageFactor', armor: 'armorFactor', implicit: 'statFactor' };
    const eighth = content.bases.filter((base) => base.classLevel === 150);
    assert.deepEqual(
      eighth.map((base) => base.name),
      ['Miecz samosiek', 'Topór katowski', 'Handżar', 'Łuk Dziewanny', 'Laska Merlina', 'Święty Graal', 'Egida', 'Kołczan bez dna', 'Ostrze Nocnicy', 'Lustro Twardowskiego', 'Czapka niewidka', 'Hełm Światowida', 'Bekiesza', 'Zbroja Zawiszy', 'Szata Mokoszy', 'Tiara', 'Racjonał', 'Rękawice Swaroga', 'Buty siedmiomilowe', 'Ryngraf', 'Pierścień Salomona', 'Kamień Alatyr'],
    );
    const seventhOf = (base) => content.bases.find((one) => one.family === base.family && one.classLevel === 125);
    for (const base of eighth) {
      const first = content.basesById[base.family];
      const seventh = seventhOf(base);
      assert.equal(base[key[base.kind]], Math.ceil(first[key[base.kind]] * 135 - 1e-9) / 100, base.id);
      assert.deepEqual(base.bonus, { min: seventh.bonus.max + 1, max: Math.floor(seventh.bonus.max * 1.5) }, base.id);
      // All else as the family's Tier VII base has it.
      const own = new Set(['id', 'name', 'gender', 'classLevel', 'bonus', key[base.kind]]);
      const rest = (one) => Object.fromEntries(Object.entries(one).filter(([field]) => !own.has(field)));
      assert.deepEqual(rest(base), rest(seventh), base.id);
    }
    // The Miecz samosiek 1.2 x 1.35 = 1.62 and 122–181 (the Miecz koronacyjny's
    // 121); the Handżar 0.85 x 1.35 = 1.1475, so 1.15, and 88–130 (the
    // Baselard's 87, half again 130.5).
    assert.deepEqual([content.basesById['self-swinging-sword'].damageFactor, content.basesById['self-swinging-sword'].bonus], [1.62, { min: 122, max: 181 }]);
    assert.deepEqual([content.basesById['khanjar'].damageFactor, content.basesById['khanjar'].bonus], [1.15, { min: 88, max: 130 }]);
    // The weakest Tier VIII piece beats the best of Tier VII at the levels it
    // drops at, and well past them.
    const number = (item) => (item.damage ? (item.damage.min + item.damage.max) / 2 : item.armor ?? item.implicit.value);
    const rng = createRng('osmy-tier');
    const rolls = (baseId, level) => Array.from({ length: 24 }, () => number(generateItem({ baseId, level }, rng, content)));
    for (const base of eighth) {
      const seventh = seventhOf(base);
      for (const level of [150, 200, 300]) {
        const weakest = Math.min(...rolls(base.id, level));
        const best = Math.max(...rolls(seventh.id, level));
        assert.ok(weakest > best, `${base.id} at level ${level}: ${weakest} against ${seventh.id} ${best}`);
      }
    }
  });

  // Tiers XI and XII (DECISIONS.md, „Tiery XI i XII przedmiotów”): the
  // Tiers up to level 500, one for each of the lands to come (351–425 and
  // 426–500), from class levels 225 and 250, by the rule of the Tiers before
  // them: the first base's factor x1.50 and x1.55, rounded up to hundredths,
  // and the bonus from one above the Tier below's best up to half again it,
  // rounded down; all else as the family's Tier X base has it.
  test('Tiers XI and XII follow the Tier rule: the first base\'s factor x1.50 and x1.55 rounded up to hundredths, the bonus from one above the Tier below\'s best up to half again it, rounded down', () => {
    const key = { weapon: 'damageFactor', armor: 'armorFactor', implicit: 'statFactor' };
    const eleventh = content.bases.filter((base) => base.classLevel === 225);
    const twelfth = content.bases.filter((base) => base.classLevel === 250);
    assert.deepEqual(
      eleventh.map((base) => base.name),
      [
        'Miecz Rugiewita', 'Ciupaga Janosika', 'Sztylet Zmory', 'Łuk Lela', 'Kostur Radogosta', 'Krzyż Świętokrzyski', 'Tarcza Jarowita', 'Kołczan Żar-ptaka',
        'Szpon Gryfa', 'Globus Jagielloński', 'Kaptur Wilkołaka', 'Hełm Śpiącego Rycerza', 'Sukmana Kościuszki', 'Zbroja Czarnieckiego', 'Szata Rusałki',
        'Korona Przemysła', 'Płaszcz Jacka', 'Rękawice Wyrwidęba', 'Buty Lajkonika', 'Naszyjnik Syrenki', 'Pierścień Barbary', 'Złote jabłko',
      ],
    );
    assert.deepEqual(
      twelfth.map((base) => base.name),
      [
        'Miecz Arkony', 'Topór Siemowita', 'Sztylet Czarnoboga', 'Łuk Chorsa', 'Kostur Roda', 'Dzwon Zygmunta', 'Tarcza Białoboga', 'Kołczan Wyraju',
        'Pazur Boruty', 'Wrzeciono Rodzanic', 'Kaptur Wołchwa', 'Hełm Krzywoustego', 'Kaftan Wernyhory', 'Zbroja Batorego', 'Szata Wiły',
        'Korona Piastów', 'Ornat Floriana', 'Rękawice Kmicica', 'Buty Pochwista', 'Naszyjnik Dzidzileli', 'Pierścień Króla Węży', 'Piorunowa strzałka',
      ],
    );
    const below = (base) => content.bases.find((one) => one.family === base.family && one.classLevel === base.classLevel - 25);
    for (const [bases, step] of [[eleventh, 150], [twelfth, 155]]) {
      for (const base of bases) {
        const first = content.basesById[base.family];
        const before = below(base);
        assert.equal(base[key[base.kind]], Math.ceil(first[key[base.kind]] * step - 1e-9) / 100, base.id);
        assert.deepEqual(base.bonus, { min: before.bonus.max + 1, max: Math.floor(before.bonus.max * 1.5) }, base.id);
        // All else as the family's Tier X base has it.
        const own = new Set(['id', 'name', 'gender', 'classLevel', 'bonus', key[base.kind]]);
        const rest = (one) => Object.fromEntries(Object.entries(one).filter(([field]) => !own.has(field)));
        const tenth = content.bases.find((one) => one.family === base.family && one.classLevel === 200);
        assert.deepEqual(rest(base), rest(tenth), base.id);
      }
    }
    // The Miecz Rugiewita 1.2 x 1.5 = 1.8 and 407–609 (the Miecz Grunwaldzki's
    // 406), the Miecz Arkony 1.2 x 1.55 = 1.86 and 610–913 (half again 913.5);
    // the Sztylet Zmory 0.85 x 1.5 = 1.275, so 1.28, and 293–438.
    assert.deepEqual([content.basesById['rugievit-sword'].damageFactor, content.basesById['rugievit-sword'].bonus], [1.8, { min: 407, max: 609 }]);
    assert.deepEqual([content.basesById['arkona-sword'].damageFactor, content.basesById['arkona-sword'].bonus], [1.86, { min: 610, max: 913 }]);
    assert.deepEqual([content.basesById['zmora-dagger'].damageFactor, content.basesById['zmora-dagger'].bonus], [1.28, { min: 293, max: 438 }]);
    // The weakest piece of each beats the best of the Tier below at the levels
    // it drops at, and well past them.
    const number = (item) => (item.damage ? (item.damage.min + item.damage.max) / 2 : item.armor ?? item.implicit.value);
    const rng = createRng('jedenasty-tier');
    const rolls = (baseId, level) => Array.from({ length: 24 }, () => number(generateItem({ baseId, level }, rng, content)));
    for (const base of [...eleventh, ...twelfth]) {
      for (const level of [base.classLevel, 350, 500]) {
        const weakest = Math.min(...rolls(base.id, level));
        const best = Math.max(...rolls(below(base).id, level));
        assert.ok(weakest > best, `${base.id} at level ${level}: ${weakest} against ${below(base).id} ${best}`);
      }
    }
  });

  // Tier XIII (DECISIONS.md, „Tier XIII przedmiotów”): from class level 500
  // (the author, 3.12.2026: first from 300, then at 500, so that it upsets no
  // balance below it), by the rule of the Tiers before it: the first base's
  // factor x1.60, rounded up to hundredths, and the bonus from one above Tier
  // XII's best up to half again it, rounded down; all else as the family's
  // Tier XII base has it.
  test('Tier XIII follows the Tier rule from class level 500: the first base\'s factor x1.60 rounded up to hundredths, the bonus from one above Tier XII\'s best up to half again it, rounded down', () => {
    const key = { weapon: 'damageFactor', armor: 'armorFactor', implicit: 'statFactor' };
    const thirteenth = content.bases.filter((base) => base.classLevel === 500);
    assert.deepEqual(
      thirteenth.map((base) => base.name),
      [
        'Szabla Wołodyjowskiego', 'Topór Wołotów', 'Sztylet Madeja', 'Łuk Polela', 'Kostur Jaryły', 'Kielich kaliski', 'Tarcza Winety', 'Kołczan Lisowczyka',
        'Mizerykordia Jungingena', 'Kronika Kadłubka', 'Kaptur Liczyrzepy', 'Hełm Warneńczyka', 'Serdak Sabały', 'Zbroja Chodkiewicza', 'Szata Białej Damy',
        'Diadem Ottona', 'Habit Kordeckiego', 'Rękawice Podbipięty', 'Buty Ondraszka', 'Naszyjnik Świtezianki', 'Pierścień Halszki', 'Żywa woda',
      ],
    );
    const twelfth = (base) => content.bases.find((one) => one.family === base.family && one.classLevel === 250);
    const own = new Set(['id', 'name', 'gender', 'classLevel', 'bonus', 'damageFactor', 'armorFactor', 'statFactor']);
    const rest = (one) => Object.fromEntries(Object.entries(one).filter(([field]) => !own.has(field)));
    for (const base of thirteenth) {
      const first = content.basesById[base.family];
      const before = twelfth(base);
      assert.equal(base[key[base.kind]], Math.ceil(first[key[base.kind]] * 160 - 1e-9) / 100, base.id);
      assert.deepEqual(base.bonus, { min: before.bonus.max + 1, max: Math.floor(before.bonus.max * 1.5) }, base.id);
      assert.deepEqual(rest(base), rest(before), base.id);
    }
    // The Szabla Wołodyjowskiego 1.2 x 1.6 = 1.92 and 914–1369 (the Miecz
    // Arkony's 913, half again 1369.5); the Sztylet Madeja 0.85 x 1.6 = 1.36
    // and 658–985.
    assert.deepEqual([content.basesById['wolodyjowski-sabre'].damageFactor, content.basesById['wolodyjowski-sabre'].bonus], [1.92, { min: 914, max: 1369 }]);
    assert.deepEqual([content.basesById['madej-dagger'].damageFactor, content.basesById['madej-dagger'].bonus], [1.36, { min: 658, max: 985 }]);
    // The weakest piece of each beats the best of Tier XII at the level it
    // is worn from, the 500th.
    const number = (item) => (item.damage ? (item.damage.min + item.damage.max) / 2 : item.armor ?? item.implicit.value);
    const rng = createRng('trzynasty-tier');
    const rolls = (baseId, level) => Array.from({ length: 24 }, () => number(generateItem({ baseId, level }, rng, content)));
    for (const base of thirteenth) {
      for (const level of [500]) {
        const weakest = Math.min(...rolls(base.id, level));
        const best = Math.max(...rolls(twelfth(base).id, level));
        assert.ok(weakest > best, `${base.id} at level ${level}: ${weakest} against ${twelfth(base).id} ${best}`);
      }
    }
  });

  // The author's 814: wherever an item goes by the character's class level,
  // Tier VII comes from 125 and not before, as Tier VI from 100. The Wieże:
  // test/towers.test.js.
  test('Tier VII from class level 125 in the weekly chest, from the wandering trader, in the Salon Gier and in the chests of the Bestia, the Wyprawa and the war of the guilds', () => {
    const seventh = new Set(content.bases.filter((base) => base.classLevel === 125).map((base) => base.id));
    const beast = guildBeast({ seed: 'siodmy', levels: [130] }, content);
    const route = guildExpedition({ levels: [130] }, content);
    const stage = content.guilds.expedition.guardians.findIndex((tuning) => tuning.item) + 1;
    const guardian = expeditionGuardian({ stage, level: route.level, members: 2, guardians: route.guardians }, content);
    const day = { key: 'siodmy', startsAt: 0, endsAt: 1 };
    const warrior = (classLevel, seed) => ({ level: 130, classId: 'warrior', classLevel, seed });
    const sources = {
      weekly: (classLevel, seed) => [chestItem(warrior(classLevel), [], createRng(seed), content)],
      trader: (classLevel, seed) => wandererGoods(warrior(classLevel, seed), 0, content, day).goods.map((good) => good.item),
      salon: (classLevel, seed) =>
        wheelPrizes({ ...warrior(classLevel), sellBonus: 0, tanneryPremium: 0 }, seed, day.key, content)
          .filter((prize) => prize.kind === 'item')
          .map((prize) => prize.item),
      beast: (classLevel, seed) => [beastChest({ ...warrior(classLevel, seed), wornSlots: ['weapon'], beast, tier: beastChestTier({ hp: 0, maxHp: 1 }, content) }, content).item],
      expedition: (classLevel, seed) => [expeditionChest({ ...warrior(classLevel, seed), stage, wornSlots: ['weapon'], guardian }, content).item],
      war: (classLevel, seed) => warChest({ fighters: [warrior(classLevel)], teams: 2, seed }, content),
    };
    for (const [name, draw] of Object.entries(sources)) {
      const found = (classLevel) =>
        Array.from({ length: 60 }, (_, index) => draw(classLevel, `${name}${index}`))
          .flat()
          .filter((item) => seventh.has(item.base)).length;
      assert.equal(found(124), 0, `${name} at class level 124`);
      assert.ok(found(125) > 0, `${name} at class level 125`);
    }
  });

  // The author's 949: Tier VIII the same way from 150.
  test('Tier VIII from class level 150 in the weekly chest, from the wandering trader, in the Salon Gier and in the chests of the Bestia, the Wyprawa and the war of the guilds', () => {
    const eighth = new Set(content.bases.filter((base) => base.classLevel === 150).map((base) => base.id));
    const beast = guildBeast({ seed: 'osmy', levels: [160] }, content);
    const route = guildExpedition({ levels: [160] }, content);
    const stage = content.guilds.expedition.guardians.findIndex((tuning) => tuning.item) + 1;
    const guardian = expeditionGuardian({ stage, level: route.level, members: 2, guardians: route.guardians }, content);
    const day = { key: 'osmy', startsAt: 0, endsAt: 1 };
    const warrior = (classLevel, seed) => ({ level: 160, classId: 'warrior', classLevel, seed });
    const sources = {
      weekly: (classLevel, seed) => [chestItem(warrior(classLevel), [], createRng(seed), content)],
      trader: (classLevel, seed) => wandererGoods(warrior(classLevel, seed), 0, content, day).goods.map((good) => good.item),
      salon: (classLevel, seed) =>
        wheelPrizes({ ...warrior(classLevel), sellBonus: 0, tanneryPremium: 0 }, seed, day.key, content)
          .filter((prize) => prize.kind === 'item')
          .map((prize) => prize.item),
      beast: (classLevel, seed) => [beastChest({ ...warrior(classLevel, seed), wornSlots: ['weapon'], beast, tier: beastChestTier({ hp: 0, maxHp: 1 }, content) }, content).item],
      expedition: (classLevel, seed) => [expeditionChest({ ...warrior(classLevel, seed), stage, wornSlots: ['weapon'], guardian }, content).item],
      war: (classLevel, seed) => warChest({ fighters: [warrior(classLevel)], teams: 2, seed }, content),
    };
    for (const [name, draw] of Object.entries(sources)) {
      const found = (classLevel) =>
        Array.from({ length: 60 }, (_, index) => draw(classLevel, `${name}${index}`))
          .flat()
          .filter((item) => eighth.has(item.base)).length;
      assert.equal(found(149), 0, `${name} at class level 149`);
      assert.ok(found(150) > 0, `${name} at class level 150`);
    }
  });

  // Tiers XI and XII the same way, from 225 and from 250, and Tier XIII
  // from 500 (a character of level 500).
  test('Tiers XI, XII and XIII from class levels 225, 250 and 500 in the weekly chest, from the wandering trader, in the Salon Gier and in the chests of the Bestia, the Wyprawa and the war of the guilds', () => {
    const sourcesAt = (level, seed) => {
      const beast = guildBeast({ seed, levels: [level] }, content);
      const route = guildExpedition({ levels: [level] }, content);
      const stage = content.guilds.expedition.guardians.findIndex((tuning) => tuning.item) + 1;
      const guardian = expeditionGuardian({ stage, level: route.level, members: 2, guardians: route.guardians }, content);
      const day = { key: seed, startsAt: 0, endsAt: 1 };
      const warrior = (classLevel, one) => ({ level, classId: 'warrior', classLevel, seed: one });
      return {
        weekly: (classLevel, one) => [chestItem(warrior(classLevel), [], createRng(one), content)],
        trader: (classLevel, one) => wandererGoods(warrior(classLevel, one), 0, content, day).goods.map((good) => good.item),
        salon: (classLevel, one) =>
          wheelPrizes({ ...warrior(classLevel), sellBonus: 0, tanneryPremium: 0 }, one, day.key, content)
            .filter((prize) => prize.kind === 'item')
            .map((prize) => prize.item),
        beast: (classLevel, one) => [beastChest({ ...warrior(classLevel, one), wornSlots: ['weapon'], beast, tier: beastChestTier({ hp: 0, maxHp: 1 }, content) }, content).item],
        expedition: (classLevel, one) => [expeditionChest({ ...warrior(classLevel, one), stage, wornSlots: ['weapon'], guardian }, content).item],
        war: (classLevel, one) => warChest({ fighters: [warrior(classLevel)], teams: 2, seed: one }, content),
      };
    };
    const at260 = sourcesAt(260, 'jedenasty');
    const at500 = sourcesAt(500, 'trzynasty');
    for (const [tierLevel, sources] of [[225, at260], [250, at260], [500, at500]]) {
      const tier = new Set(content.bases.filter((base) => base.classLevel === tierLevel).map((base) => base.id));
      for (const [name, draw] of Object.entries(sources)) {
        const found = (classLevel) =>
          Array.from({ length: 60 }, (_, index) => draw(classLevel, `${name}${tierLevel}-${index}`))
            .flat()
            .filter((item) => tier.has(item.base)).length;
        assert.equal(found(tierLevel - 1), 0, `${name} at class level ${tierLevel - 1}`);
        assert.ok(found(tierLevel) > 0, `${name} at class level ${tierLevel}`);
      }
    }
  });

  test('properties are described in Polish', () => {
    const rng = createRng('opis');
    const staff = generateItem({ baseId: 'staff', level: 3, rarityId: 'rare', element: 'frost', affixIds: ['embers'] }, rng, content);
    const lines = itemProperties(staff, content);
    assert.match(lines[0], /^Obrażenia: \d+–\d+ \(magiczne, mróz\)$/);
    assert.match(lines[1], /^Odporność na magię: \+\d+$/);
  });

  test('weapons, off-hands and the armour of the head and chest belong to classes, the rest fits anyone', () => {
    assert.equal(canUse('staff', 'mage', content), true);
    assert.equal(canUse('staff', 'shadow', content), false);
    assert.equal(canUse('shield', 'cleric', content), true);
    assert.equal(canUse('quiver', 'mage', content), false);
    // Chainmail and the helmet are the warrior's alone, the robe the mage's,
    // the Kapuza and the Komża the cleric's, the jacket is for the archer and
    // the shadow, and the hood for them and the mage.
    const wearers = (baseId) => ['warrior', 'archer', 'mage', 'cleric', 'shadow'].filter((classId) => canUse(baseId, classId, content));
    assert.deepEqual(wearers('robe'), ['mage']);
    assert.deepEqual(wearers('chainmail'), ['warrior']);
    assert.deepEqual(wearers('helmet'), ['warrior']);
    assert.deepEqual(wearers('cowl'), ['cleric']);
    assert.deepEqual(wearers('surplice'), ['cleric']);
    assert.deepEqual(wearers('tunic'), ['archer', 'shadow']);
    assert.deepEqual(wearers('hood'), ['archer', 'mage', 'shadow']);
    // The Kołczan and the Sajdak are the archer's alone; the Cień, who does
    // not shoot, has the Mizerykordia and the Kordzik with the same numbers.
    assert.deepEqual(wearers('quiver'), ['archer']);
    assert.deepEqual(wearers('bow-case'), ['archer']);
    assert.deepEqual(wearers('misericorde'), ['shadow']);
    assert.deepEqual(wearers('dirk'), ['shadow']);
    assert.equal(canUse('dirk', 'shadow', content, 9), false);
    for (const baseId of ['gloves', 'boots', 'amulet', 'ring', 'talisman']) assert.equal(wearers(baseId).length, 5, baseId);
    // Loot only ever holds what the character's class can use.
    const rng = createRng('łup');
    const found = new Set();
    for (let i = 0; i < 300; i++) {
      const item = randomItem(10, rng, content, { classId: 'shadow', filled: new Set(['weapon']) });
      assert.ok(canUse(item.base, 'shadow', content), item.base);
      found.add(item.base);
    }
    assert.ok(found.has('tunic') && found.has('hood') && found.has('gloves'));
    // With a share for other classes, that share is theirs alone: to trade or take apart.
    const others = Array.from({ length: 2000 }, () =>
      randomItem(20, rng, content, { classId: 'shadow', filled: new Set(['weapon']), otherClassShare: 0.25 }),
    ).filter((item) => !canUse(item.base, 'shadow', content));
    assert.ok(Math.abs(others.length / 2000 - 0.25) < 0.04, `${others.length}`);
    assert.ok(new Set(others.map((item) => item.base)).has('staff'));
    // The first weapon is still of the character's class.
    assert.ok(canUse(randomItem(20, rng, content, { classId: 'shadow', filled: new Set(), otherClassShare: 1 }).base, 'shadow', content));
  });

  test('the scrapper pays by level and rarity', () => {
    const rng = createRng('złom');
    const price = (rarityId, level) => sellPrice(generateItem({ baseId: 'ring', level, rarityId }, rng, content), content);
    const perLevel = content.balance.items.sellGoldPerLevel;
    assert.equal(price('common', 10), 10 * perLevel);
    assert.equal(price('rare', 10), 2 * price('common', 10));
    assert.equal(price('divine', 10), 64 * price('common', 10));
    assert.ok(price('common', 1) >= 1);
  });
});

describe('combat', () => {
  const fight = (seed, allies, enemies) =>
    simulateFight({ allies, enemies, rng: createRng(seed), content, record: true });

  test('is fully determined by the seed', () => {
    const player = playerCombatant({ character: newCharacter('warrior'), equipped: kit('warrior'), name: 'Mira' }, content);
    const wolves = () => [0, 1].map((i) => monsterCombatant({ monsterId: 'wolf', level: 1, id: `e${i}`, name: `Wilk ${i + 1}` }, content));
    assert.deepEqual(fight('walka', [player], wolves()), fight('walka', [player], wolves()));
  });

  test('works three against three and ends with one side down', () => {
    const allies = ['warrior', 'cleric', 'archer'].map((classId, i) => ({
      ...playerCombatant({ character: newCharacter(classId, { level: 5 }), equipped: kit(classId), name: classId }, content),
      id: `a${i}`,
    }));
    const enemies = ['wolf', 'viper', 'crow'].map((monsterId, i) => monsterCombatant({ monsterId, level: 5, id: `e${i}` }, content));
    const result = fight('3v3', allies, enemies);
    const alive = (side) => result.units.filter((unit) => unit.id.startsWith(side) && unit.hp > 0).length;
    assert.ok(result.won === true ? alive('e') === 0 : alive('a') === 0);
    assert.ok(result.events.some((event) => event.kind === 'kill'));
  });

  test('a unit never acts more than three times in a row', () => {
    const fast = { ...playerCombatant({ character: newCharacter('archer'), equipped: kit('archer'), name: 'Szybki' }, content), speed: 50 };
    const boar = monsterCombatant({ monsterId: 'boar', level: 3, id: 'e0' }, content);
    const result = fight('tempo', [fast], [{ ...boar, maxHp: 5000, hp: 5000 }]);
    let streak = 0;
    let last = null;
    for (const event of result.events.filter((e) => e.actor)) {
      streak = event.actor === last ? streak + 1 : 1;
      last = event.actor;
      assert.ok(streak <= content.balance.combat.maxConsecutiveMoves);
    }
  });

  test('a viper bite can poison, and poison ticks every turn', () => {
    const target = { ...playerCombatant({ character: newCharacter('mage'), equipped: [], name: 'Cel' }, content), maxHp: 5000, hp: 5000, willRating: 0 };
    // Sturdy enough to live till its bite poisons.
    const viper = { ...monsterCombatant({ monsterId: 'viper', level: 3, id: 'e0' }, content), hp: 5000, maxHp: 5000 };
    const events = fight('jad', [target], [viper]).events;
    assert.ok(events.some((event) => event.kind === 'effect' && event.effect === 'Zatrucie'));
    assert.ok(events.some((event) => event.kind === 'tick' && event.target === target.id && event.damage > 0));
  });

  test('magic ignores armor and dodge, physical attacks do not', () => {
    const wall = { ...monsterCombatant({ monsterId: 'boar', level: 5, id: 'e0' }, content), armor: 100000, dodgeRating: 0, hp: 100000, maxHp: 100000 };
    const mage = playerCombatant({ character: newCharacter('mage'), equipped: kit('mage'), name: 'Mag' }, content);
    const warrior = playerCombatant({ character: newCharacter('warrior'), equipped: kit('warrior'), name: 'Woj' }, content);
    const hits = (attacker) => fight('mur', [attacker], [wall]).events.filter((e) => e.actor === attacker.id && e.kind !== 'dodge');
    assert.ok(Math.min(...hits(warrior).map((e) => e.damage)) <= 1);
    assert.ok(Math.min(...hits(mage).map((e) => e.damage)) > 3);
  });

  test('the party finishes off the enemy it can defeat fastest', () => {
    const player = { ...playerCombatant({ character: newCharacter('warrior', { level: 5 }), equipped: kit('warrior'), name: 'Mira' }, content), maxHp: 9000, hp: 9000 };
    const boar = (id, hp) => ({ ...monsterCombatant({ monsterId: 'boar', level: 5, id }, content), hp, maxHp: 400 });
    const result = fight('cel', [player], [boar('e0', 400), boar('e1', 40)]);
    const blows = result.events.filter((event) => event.actor === player.id && event.target);
    const down = result.events.findIndex((event) => event.kind === 'kill' && event.target === 'e1');
    assert.ok(down > 0);
    // Every blow goes to the wounded boar until it is down.
    assert.ok(blows.length > 0);
    for (const blow of blows.filter((event) => result.events.indexOf(event) < down)) assert.equal(blow.target, 'e1');
  });

  test('the front draws the party\'s blows: the back only when it falls much sooner', () => {
    const player = { ...playerCombatant({ character: newCharacter('warrior', { level: 5 }), equipped: kit('warrior'), name: 'Mira' }, content), maxHp: 9000, hp: 9000 };
    const boar = (id, hp, position) => ({ ...monsterCombatant({ monsterId: 'boar', level: 5, id }, content), hp, maxHp: 400, position });
    const first = (back) => fight('przod', [player], [boar('e0', 400, 'front'), boar('e1', back, 'back')]).events.find((event) => event.actor === player.id && event.target).target;
    // The back needs fewer blows, but not 40% of the front's: the front.
    assert.equal(first(240), 'e0');
    // A third of the front's: the back.
    assert.equal(first(130), 'e1');
  });

  test('the damage bonus of a stat flattens out, so fights last alike at every level', () => {
    const { balance } = content;
    assert.equal(damageScale(0, 10, balance), 1);
    assert.ok(damageScale(1e9, 10, balance) < 1 + balance.combat.scalingMax);
    // The same stat counts for less at a higher level, and a stat that grows
    // with the level keeps the bonus.
    assert.ok(damageScale(100, 50, balance) < damageScale(100, 5, balance));
    const k = (level) => balance.combat.kBase + balance.combat.kPerLevel * level;
    assert.ok(Math.abs(damageScale(k(5), 5, balance) - damageScale(k(500), 500, balance)) < 1e-9);
  });

  test('armor follows P / (P + K) and never reaches 100%', () => {
    assert.equal(reduction(0, 5, content.balance), 0);
    assert.ok(Math.abs(reduction(140, 5, content.balance) - 0.5) < 1e-9);
    assert.ok(reduction(1e9, 1, content.balance) < 1);
  });

  // The swamps' effects: Ugrzęźnięcie, Wysysanie, a weakness, and the traits
  // of Szuwary and Opary torfu.
  const swampFight = (seed, classId, level, monsterId, { trait = null, sure = false } = {}) => {
    const { character, equipped } = typicalCharacter(classId, level, content);
    const player = { ...playerCombatant({ character, equipped, name: 'Mira' }, content), willRating: 0 };
    const enemy = monsterCombatant({ monsterId, level, id: 'e0' }, content);
    const weapon = sure && enemy.weapon.slow ? { ...enemy.weapon, slow: { ...enemy.weapon.slow, chance: 1 } } : enemy.weapon;
    return simulateFight({ allies: [player], enemies: [{ ...enemy, weapon, maxHp: 50000, hp: 50000 }], rng: createRng(seed), content, record: true, trait });
  };

  test('a miring blow (Ugrzęźnięcie) puts off the next move of the one it hits', () => {
    const result = swampFight('grzęzawisko', 'warrior', 88, 'sundew', { sure: true });
    const mired = result.events.filter((event) => event.kind === 'slow' && event.effect === 'Ugrzęźnięcie');
    assert.ok(mired.length > 0);
    assert.deepEqual(mired[0].targets, ['a0']);
    // The sundew moves more often than the mired warrior would let it otherwise.
    const free = swampFight('grzęzawisko', 'warrior', 88, 'peatling');
    const moves = (fight, id) => fight.events.filter((event) => event.actor === id && (event.kind === 'hit' || event.kind === 'crit' || event.kind === 'dodge')).length;
    assert.ok(moves(result, 'e0') / Math.max(1, moves(result, 'a0')) > moves(free, 'e0') / Math.max(1, moves(free, 'a0')));
  });

  test('a draining blow (Wysysanie) heals the monster by a share of the damage', () => {
    const result = swampFight('pijawki', 'warrior', 82, 'leech');
    const drains = result.events.filter((event) => event.kind === 'drain');
    assert.ok(drains.length > 0);
    // Each drain follows the leech's own blow and gives back at most 60% of it.
    for (const drain of drains) {
      const blow = result.events[result.events.indexOf(drain) - 1];
      assert.equal(blow.actor, 'e0');
      assert.ok(drain.amount <= Math.round(blow.damage * 0.6));
      assert.match(drain.text, /Pijawka/);
    }
  });

  test('the Torfiak takes half as much again from fire, from blows and burns', () => {
    const result = swampFight('torf', 'mage', 88, 'peatling');
    const fireHits = result.events.filter((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === 'a0' && /Słaby punkt \(ogień\): \+50%/.test(event.text));
    assert.ok(fireHits.length > 0);
    // Without the weakness the same fight's first fire blow is two thirds as strong.
    const plain = simulateFight({
      allies: [{ ...playerCombatant({ ...typicalCharacter('mage', 88, content), name: 'Mira' }, content), willRating: 0 }],
      enemies: [{ ...monsterCombatant({ monsterId: 'peatling', level: 88, id: 'e0' }, content), weak: undefined, maxHp: 50000, hp: 50000 }],
      rng: createRng('torf'),
      content,
      record: true,
    });
    const first = (fight) => fight.events.find((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === 'a0').damage;
    assert.ok(Math.abs(first(result) / first(plain) - 1.5) < 0.02, `${first(result)} / ${first(plain)}`);
  });

  test('Opary torfu make a poison last one move longer, and Szuwary hide the back of the line', () => {
    const peat = content.regionsById['peat-bogs'].trait;
    const ticksLeft = (fight) => fight.events.find((event) => event.kind === 'tick' && event.effect === 'Zatrucie')?.left;
    const plain = swampFight('opary', 'warrior', 92, 'salamander');
    const fumes = swampFight('opary', 'warrior', 92, 'salamander', { trait: peat });
    assert.equal(ticksLeft(fumes), ticksLeft(plain) + 1);
    const { character, equipped } = typicalCharacter('archer', 53, content);
    const reeds = content.areasById['reed-beds'];
    const back = (area) => playerCombatant({ character: { ...character, position: 'back' }, equipped, name: 'Mira', area }, content).dodgeRating;
    assert.ok(Math.abs(back(reeds) / back(content.areasById['glade-heart']) - 1.05) < 1e-9);
    const front = playerCombatant({ character: { ...character, position: 'front' }, equipped, name: 'Mira', area: reeds }, content).dodgeRating;
    assert.ok(Math.abs(front / back(content.areasById['glade-heart']) - 1) < 1e-9);
  });

  // Gołoborza and Jodłowa Puszcza (966): Rumowisko and Jodłowy cień.
  test('Rumowisko puts a mired move off by half as long again, and Jodłowy cień hides the middle of the line', () => {
    const actions = new Set(['hit', 'crit', 'dodge', 'skill']);
    // The warrior's move that the first mire puts off, the delay longer by
    // `share`; a slow Rosiczka, so that the warrior moves before it mires again.
    const after = (share) => {
      const { character, equipped } = typicalCharacter('warrior', 88, content);
      const player = { ...playerCombatant({ character, equipped, name: 'Mira' }, content), willRating: 0 };
      const enemy = monsterCombatant({ monsterId: 'sundew', level: 88, id: 'e0' }, content);
      const weapon = { ...enemy.weapon, slow: { ...enemy.weapon.slow, chance: 1 } };
      const trait = share ? { name: 'Rumowisko', description: '', slowLonger: { mired: share } } : null;
      const fight = simulateFight({ allies: [player], enemies: [{ ...enemy, weapon, speed: enemy.speed / 10, maxHp: 50000, hp: 50000 }], rng: createRng('rumowisko'), content, record: true, trait });
      const mired = fight.events.findIndex((event) => event.kind === 'slow' && event.effect === 'Ugrzęźnięcie');
      return fight.events.slice(mired).find((event) => event.actor === 'a0' && actions.has(event.kind)).t;
    };
    const plain = after(0);
    assert.ok(after(0.5) > plain);
    assert.ok(Math.abs(after(0.5) - plain - (after(1) - plain) / 2) <= 1);
    const { character, equipped } = typicalCharacter('mage', 53, content);
    const dodge = (position, trait) => playerCombatant({ character: { ...character, position }, equipped, name: 'Mira', area: { trait } }, content).dodgeRating;
    const firs = { name: 'Jodłowy cień', description: '', middleDodgeBonus: 0.05 };
    assert.ok(Math.abs(dodge('middle', firs) / dodge('middle', {}) - 1.05) < 1e-9);
    assert.ok(Math.abs(dodge('back', firs) / dodge('back', {}) - 1) < 1e-9);
    assert.ok(Math.abs(dodge('front', firs) / dodge('front', {}) - 1) < 1e-9);
  });
});

describe('hunts', () => {
  const warrior = typicalCharacter('warrior', 3, content);
  const hunt = (overrides = {}, rules = content) =>
    simulateHunt(
      { ...warrior, hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes: 60, seed: 'polowanie', ...overrides },
      rules,
    );

  test('from character level 15 some of the items found are for other classes', () => {
    const foreign = (level, areaId) => {
      const character = typicalCharacter('warrior', level, content);
      return Array.from({ length: 60 }, (_, i) => simulateHunt({ ...character, hp: 9999, name: 'Mira', areaId, minutes: 120, seed: `obce:${i}` }, content))
        .flatMap((result) => result.items)
        .filter((item) => !canUse(item.base, 'warrior', content)).length;
    };
    assert.equal(foreign(content.balance.items.otherClass.fromLevel - 1, 'raven-hollows'), 0);
    assert.ok(foreign(content.balance.items.otherClass.fromLevel, 'raven-hollows') > 0);
  });

  test('the same seed always gives the same hunt', () => {
    assert.deepEqual(hunt(), hunt());
    assert.notDeepEqual(hunt(), hunt({ seed: 'inne' }));
  });

  test('fights grow with the length, never fewer on a longer one, rewards with the time', () => {
    // 1 minute: 1 fight, 5 minutes: 2, 15: 3, half an hour: 4, an hour: 6,
    // 2 hours: 8, 4 hours: 10, 8 hours: 12 (#335; the author, 166: "nie może
    // być więcej walk w krótkiej wyprawie niż w długiej").
    assert.deepEqual([1, 5, 15, 30, 60, 120, 240, 480].map((minutes) => explorationPace(minutes, content).fights), [1, 2, 3, 4, 6, 8, 10, 12]);
    assert.deepEqual([1, 5, 15].map((minutes) => hunt({ minutes }).fights.length), [1, 2, 3]);
    // A character that does not outgrow the place earns with the time.
    const settled = typicalCharacter('warrior', 43, content);
    const xp = (minutes) => simulateHunt({ ...settled, hp: 9999, name: 'Mira', areaId: 'wolf-circles', minutes, seed: 'czas' }, calm).xp;
    assert.ok(xp(240) > xp(15) * 5);
    const pace = (minutes) => explorationPace(minutes, content);
    assert.equal(pace(240).timeFactor, 240 / 10 / content.balance.hunt.minutesPerFightReference);
    // A light bonus for the length and a longer rest after each fight.
    assert.equal(pace(30).lengthBonus, 0);
    assert.ok(pace(60).lengthBonus > 0 && pace(60).lengthBonus < pace(240).lengthBonus && pace(240).lengthBonus <= 0.06);
    assert.equal(pace(30).restBonus, 0);
    assert.ok(pace(60).restBonus > 0 && pace(60).restBonus < pace(240).restBonus);
    // Longer explorations meet demanding encounters and the elite more often.
    assert.equal(pace(1).toughChance, 0);
    assert.ok(pace(30).toughChance < pace(120).toughChance && pace(120).toughChance < pace(240).toughChance);
    assert.ok(pace(15).eliteChance < pace(240).eliteChance);
  });

  test('a longer exploration finds unique and rarer items a little more often, at most a tenth more at four hours (482 B)', () => {
    const tuning = content.balance.hunt;
    const raised = (from) => content.rarities.slice(content.rarities.findIndex((rarity) => rarity.id === from)).map((rarity) => rarity.id);
    assert.deepEqual(raised(tuning.uniqueLengthFrom), ['unique', 'epic', 'legendary', 'mythic', 'divine']);
    // The draw: the same weights up to half an hour, the rarer ones x1.1 at
    // four hours; common and rare items never gain.
    const share = (unique) => {
      const rng = createRng('rzadkie');
      let count = 0;
      for (let i = 0; i < 40000; i++) if (raised('unique').includes(rollRarity(rng, content, 1, unique))) count += 1;
      return count / 40000;
    };
    const base = share(1);
    const long = share(1.1);
    assert.ok(long > base * 1.04 && long < base * 1.14, `${base} → ${long}`);
    // The factor by length: 1 to half an hour, then the same step at each
    // doubling, 1.1 at four hours and never more.
    const factor = (minutes) => {
      const pairs = tuning.uniqueLengthFactorByMinutes;
      if (minutes <= pairs[0][0]) return pairs[0][1];
      for (let i = 1; i < pairs.length; i++) {
        const [m0, v0] = pairs[i - 1];
        const [m1, v1] = pairs[i];
        if (minutes <= m1) return v0 + ((v1 - v0) * Math.log(minutes / m0)) / Math.log(m1 / m0);
      }
      return pairs.at(-1)[1];
    };
    assert.deepEqual([factor(5), factor(30), factor(240), factor(480)], [1, 1, 1.1, 1.1]);
    assert.ok(Math.abs(factor(60) - (1 + 0.1 / 3)) < 1e-9 && Math.abs(factor(120) - (1 + 0.2 / 3)) < 1e-9);
  });

  test('a longer exploration pays off more: from half an hour on, the elite, the champion and finds come more often in an hour', () => {
    const pace = (minutes) => explorationPace(minutes, content);
    // Meetings and finds a minute.
    const elites = (minutes) => (pace(minutes).eliteChance * pace(minutes).fights) / minutes;
    const champions = (minutes) => (pace(minutes).championChance * pace(minutes).fights) / minutes;
    const finds = (minutes) => pace(minutes).finds / minutes;
    const near = (a, b) => Math.abs(a - b) < 1e-12;
    // Up to half an hour the same in an hour, as before.
    for (const minutes of [1, 5, 15]) {
      assert.ok(near(elites(minutes), elites(30)), `${minutes}`);
      assert.ok(near(champions(minutes), champions(30)), `${minutes}`);
      assert.ok(near(finds(minutes), finds(30)), `${minutes}`);
    }
    // Then more and more: twice the elites and champions and a fifth more
    // finds in an hour of a four-hour exploration.
    assert.ok(elites(30) < elites(60) && elites(60) < elites(120) && elites(120) < elites(240));
    assert.ok(near(elites(240), 2 * elites(30)));
    assert.ok(near(champions(240), 2 * champions(30)));
    assert.ok(finds(30) < finds(60) && finds(60) < finds(240));
    assert.ok(near(finds(240), 1.2 * finds(30)));
  });

  test('demanding encounters are stronger and leave more materials', () => {
    const level = 20;
    const withTough = (chance) => ({ ...calm, balance: { ...calm.balance, hunt: { ...calm.balance.hunt, toughChanceByMinutes: [[1, chance]] } } });
    const character = typicalCharacter('warrior', level, content);
    const result = simulateHunt({ ...character, hp: 9999, name: 'Mira', areaId: 'viper-heaps', minutes: 60, seed: 'trudne' }, withTough(1));
    assert.ok(result.fights.every((fight) => fight.tough));
    // Monsters of the place (16–20), some levels higher.
    const bonus = content.balance.hunt.toughLevelBonus;
    assert.ok(result.fights.every((fight) => fight.enemies.every((enemy) => enemy.level >= 16 + bonus && enemy.level <= 20 + bonus)));
    const materials = (chance) => {
      let total = 0;
      for (let i = 0; i < 60; i++) {
        const hunt = simulateHunt({ ...character, hp: 9999, name: 'Mira', areaId: 'viper-heaps', minutes: 60, seed: `trudne:${i}` }, withTough(chance));
        total += Object.values(hunt.materials).reduce((sum, count) => sum + count, 0);
      }
      return total;
    };
    assert.ok(materials(1) > materials(0) * 1.2, `${materials(1)} vs ${materials(0)}`);
  });

  test('HP carries over between fights and is only partly restored', () => {
    const result = hunt({ minutes: 240 });
    for (let i = 1; i < result.fights.length; i++) {
      const previous = result.fights[i - 1];
      assert.equal(result.fights[i].hpBefore, previous.hpAfter + previous.recovered);
      assert.ok(previous.recovered <= result.maxHp - previous.hpAfter);
    }
  });

  test('a lost fight ends the hunt with fainting', () => {
    const weak = { ...newCharacter('mage'), level: 1 };
    const result = simulateHunt({ character: weak, equipped: [], hp: 5, name: 'Pech', areaId: 'mossy-boulders', minutes: 60, seed: 'pech' }, content);
    assert.equal(result.result, 'fainted');
    assert.equal(result.fights.at(-1).won, false);
    assert.equal(result.hpEnd, Math.round(result.maxHp * content.balance.hunt.hpAfterFaint));
  });

  test('a faint loses everything the exploration brought, and the penalty comes on top (651 C)', () => {
    const who = { ...newCharacter('warrior'), level: 6, classLevel: 6, xp: 100 };
    // A place higher than its own (fox-ravines, 6–10): there, without gear,
    // it no longer faints since the weaker creatures (24.11.2026).
    let found = null;
    for (let i = 0; i < 300 && !found; i++) {
      const one = simulateHunt({ character: who, equipped: [], hp: 9999, name: 'Pech', areaId: 'raven-hollows', minutes: 240, seed: `strata:${i}` }, content);
      if (one.result === 'fainted' && one.xp > 0 && one.gold > 0 && one.items.length > 0 && Object.keys(one.materials).length > 0) found = one;
    }
    assert.ok(found, 'an exploration that wins on the way and then faints');
    const lost = faintForfeit({ ...found, wanted: { id: 'poster', met: true, beaten: true } });
    assert.equal(lost.forfeit, true);
    assert.deepEqual([lost.xp, lost.gold, lost.timePoints, lost.items, lost.resources, lost.materials, lost.herbs], [0, 0, 0, [], {}, {}, {}]);
    assert.deepEqual(lost.wanted, { id: 'poster', met: true, beaten: false });
    // The fights stay as they went, without their chests.
    assert.equal(lost.fights.length, found.fights.length);
    assert.ok(lost.fights.every((fight, index) => fight.chests.length === 0 && fight.won === found.fights[index].won));
    // No level, no class XP, no Time Points; the penalty takes character XP.
    const applied = applyHunt(who, lost, content);
    assert.deepEqual([applied.level, applied.classLevel, applied.classXp, applied.timePoints, applied.levelled], [6, 6, who.classXp, 0, false]);
    assert.ok(applied.penalty > 0);
    assert.equal(applied.xp, 100 - applied.penalty);
    const report = huntReport({ hunt: lost, applied, character: who, areaId: 'raven-hollows', startedAt: 0, endsAt: 1 }, content);
    assert.equal(report.summary.forfeit, content.texts.faintForfeit[0]);
    assert.deepEqual([report.summary.xp, report.summary.gold, report.summary.itemsFound, report.summary.bestFind, report.items], [0, 0, 0, null, []]);
    assert.ok(report.fights.every((fight) => fight.chests === 0));
    // An exploration that did not end in a faint keeps all it brought.
    const kept = hunt({ minutes: 60 });
    assert.notEqual(kept.result, 'fainted');
    assert.equal(faintForfeit(kept), kept);
  });

  test('losing to the elite in a safe region wounds but does not faint', () => {
    // Every fight is the elite.
    const elite = { ...content.balance.hunt, eliteChancePerFight: 100 };
    const always = { ...content, balance: { ...content.balance, hunt: elite } };
    const result = simulateHunt({ character: newCharacter('shadow'), equipped: [], hp: 10, name: 'Cień', areaId: 'windfalls-edge', minutes: 15, seed: 'elita' }, always);
    assert.equal(result.result, 'escaped');
    assert.ok(result.fights[0].elite);
  });

  test('every fight keeps its sides and events for the playback', () => {
    const result = hunt({ minutes: 120 });
    assert.ok(result.fights.length > 1);
    for (const fight of result.fights) {
      assert.ok(fight.events.length > 0);
      assert.equal(fight.allies[0].name, 'Mira');
      assert.ok(fight.enemiesView.length >= 1);
    }
    assert.ok(result.keyFight.index < result.fights.length);
    assert.ok(result.entries.every((entry, i, all) => i === 0 || all[i - 1].t <= entry.t));
  });

  test('a character without a weapon finds one of its class first', () => {
    const naked = typicalCharacter('mage', 1, content);
    assert.equal(naked.equipped.length, 0);
    for (const rules of [content, plainChests]) {
      const result = simulateHunt({ ...naked, hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes: 30, seed: 'pierwsza' }, rules);
      assert.equal(result.result, 'success');
      assert.equal(result.items[0].slot, 'weapon');
      assert.ok(content.classesById.mage.weapons.includes(result.items[0].base), result.items[0].base);
    }
    // Further loot favours the other empty slots, so one hunt with the
    // chests of character level 25 and up brings no second weapon.
    const result = simulateHunt({ ...naked, hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes: 30, seed: 'pierwsza' }, plainChests);
    assert.equal(result.items[0].base, 'staff');
    assert.ok(result.items.slice(1).every((item) => item.slot !== 'weapon'));
  });

  test('the Otoczak is found where the place reaches class level 10, whatever the class level', () => {
    // Every find is a treasure chest, one a minute.
    const hunt = { ...content.balance.hunt, findIntervalMinutes: 1 };
    const rewards = { ...content.balance.rewards, findOutcomes: { chest: 1 } };
    const chests = { ...content, balance: { ...content.balance, hunt, rewards } };
    const talismans = (character, equipped, areaId) =>
      Array.from({ length: 4 }, (_, i) => simulateHunt({ character, equipped, hp: 9999, name: 'Mira', areaId, minutes: 60, seed: `otoczak:${areaId}:${i}` }, chests))
        .flatMap((result) => result.items)
        .filter((item) => item.slot === 'talisman')
        .map((item) => item.base);
    // Class level 20 in Skraj Wiatrołomów (levels 1–5): the wooden Talizman only.
    const strong = typicalCharacter('warrior', 30, content);
    const edge = talismans({ ...strong.character, classLevel: 20 }, strong.equipped, 'windfalls-edge');
    assert.ok(edge.length > 0 && edge.every((base) => base === 'talisman'), edge.join());
    // Class level 5 in Lisie Jary (6–10): the Otoczak too, worn from 10.
    const young = typicalCharacter('warrior', 8, content);
    const ravines = talismans({ ...young.character, classLevel: 5 }, young.equipped, 'fox-ravines');
    assert.ok(ravines.includes('holed-stone') && ravines.includes('talisman'), ravines.join());
  });

  test('a short hunt pays for its share of time, not for a whole fight', () => {
    // A level 43 warrior in an inner region of its level does not outgrow it in an hour.
    const settled = typicalCharacter('warrior', 43, content);
    const per = (minutes) => {
      let xp = 0;
      for (let i = 0; i < 200; i++) {
        xp += simulateHunt({ ...settled, hp: 9999, name: 'Mira', areaId: 'wolf-circles', minutes, seed: `udział:${minutes}:${i}` }, calm).xp;
      }
      return (xp / 200 / minutes) * 60;
    };
    assert.ok(per(5) < per(60) * 1.25, `5 min: ${per(5)} XP/h, 60 min: ${per(60)} XP/h`);
  });

  test('a long exploration in one place gives fewer levels than moving on', () => {
    // XP from monsters far below the character's level drops as the level rises.
    const beginner = typicalCharacter('warrior', 2, content);
    const levelsAfter = (minutes) => {
      let total = 0;
      for (let i = 0; i < 40; i++) {
        const result = simulateHunt({ ...beginner, hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes, seed: `daleko:${i}` }, content);
        total += applyHunt(beginner.character, result, content).level;
      }
      return total / 40;
    };
    const short = levelsAfter(30);
    const long = levelsAfter(240);
    // Four hours give clearly less than eight half-hours would at the same
    // pace (about 73% of it since the creatures stand halfway, 25.11.2026;
    // 80% with the weaker creatures of 24.11.2026, about 63% before them;
    // about 86% with the smooth curve of #461, whose levels 6–12 cost less:
    // 500 XP at level 6 instead of 1555; about 90% since a stat acts by one
    // rule from the first level on, 23.12.2026).
    assert.ok(long - 2 < (short - 2) * 8 * 0.92, `30 min: ${short}, 4 h: ${long}`);
    assert.ok(long < 11, `4 h: level ${long}`);
  });

  test('finds are rarer and sometimes empty', () => {
    // The finds as they come from character level 25 (youngChests aside).
    const result = hunt({ minutes: 240, seed: 'puste' }, plainChests);
    const finds = result.entries.filter((entry) => entry.type === 'find');
    assert.ok(finds.length >= 6 && finds.length <= 18, `${finds.length} finds`);
    let empty = 0;
    let items = 0;
    for (let i = 0; i < 50; i++) {
      const long = hunt({ minutes: 240, seed: `puste:${i}` }, plainChests);
      empty += long.entries.filter((entry) => entry.type === 'find' && entry.item === undefined && !/złota/.test(entry.text)).length;
      items += long.items.length;
    }
    assert.ok(empty > 0);
    assert.ok(items / 50 < 8, `${items / 50} items in 4 hours`);
  });

  test('monsters have the levels of the place, not of the character', () => {
    const beginner = typicalCharacter('warrior', 3, content);
    const result = simulateHunt({ ...beginner, hp: 99999, name: 'Mira', areaId: 'fox-ravines', minutes: 240, seed: 'jary' }, content);
    for (const fight of result.fights) {
      for (const enemy of fight.enemies) assert.ok(enemy.level >= 6 && enemy.level <= 11, `${enemy.name}: ${enemy.level}`);
    }
  });

  test('short explorations still earn gold: fractions add up before rounding', () => {
    const beginner = typicalCharacter('shadow', 1, content);
    let gold = 0;
    for (let i = 0; i < 40; i++) {
      const result = simulateHunt({ ...beginner, name: 'Cień', areaId: 'windfalls-edge', minutes: 5, seed: `grosz:${i}` }, content);
      gold += result.fights.reduce((sum, fight) => sum + fight.gold, 0);
    }
    assert.ok(gold / 40 > 0.5, `${gold / 40} gold from fights per 5 minutes`);
  });

  test('a 4-hour hunt stays well within the CPU budget', () => {
    const strong = typicalCharacter('cleric', 10, content);
    const started = performance.now();
    for (let i = 0; i < 20; i++) {
      simulateHunt({ ...strong, hp: 9999, name: 'Test', areaId: 'mossy-boulders', minutes: 240, seed: `cpu${i}` }, content);
    }
    assert.ok((performance.now() - started) / 20 < 8, 'average hunt took too long');
  });
});

describe('inner regions', () => {
  test('every region has five inner regions of five levels that take its trait, elite and safety', () => {
    for (const region of content.regions) {
      assert.equal(region.areas.length, 5);
      assert.equal(region.areas[0].minLevel, region.minLevel);
      assert.equal(region.areas.at(-1).maxLevel, region.maxLevel);
      for (const area of region.areas) {
        assert.equal(area.maxLevel - area.minLevel, 4);
        assert.equal(area.regionId, region.id);
        assert.ok(content.monstersById[area.elite].elite, area.id);
        assert.equal(area.safe, region.safe);
        assert.deepEqual(area.trait, region.trait);
      }
      // The champion lives in the last inner region only.
      assert.deepEqual(region.areas.slice(0, -1).map((area) => area.champion), [null, null, null, null]);
      assert.ok(content.monstersById[region.areas.at(-1).champion].champion, region.id);
    }
    // Wiatrołomy: Błędnica in the first three inner regions, Płanetnik deeper.
    assert.deepEqual(content.regionsById.windfalls.areas.map((area) => area.elite), ['wisp', 'wisp', 'wisp', 'planetnik', 'planetnik']);
    assert.deepEqual(content.regions.map((region) => region.areas.at(-1).champion), ['tusker', 'basilisk', 'water-spirit', 'mud-lord', 'rokita', 'rarog', 'night-huntsman', 'moon-eater', 'stolem', 'twardowski', 'baba-yaga', 'nyja', 'veles', 'koschei', 'octopus', 'heartwood', 'pride', 'goldmane', 'svetovit', 'triglav']);
  });

  test('Uroczysko Kamieni has its own creatures, none from Wiatrołomy', () => {
    const roster = (region) => new Set(region.areas.flatMap((area) => [...area.encounters, ...area.tough].flatMap((encounter) => encounter.monsters)));
    const windfalls = roster(content.regionsById.windfalls);
    const glade = roster(content.regionsById['stone-glade']);
    assert.deepEqual([...glade].filter((id) => windfalls.has(id)), []);
    for (const id of ['stag', 'marten', 'hornets']) assert.ok(windfalls.has(id), id);
    for (const id of ['stoneling', 'bat', 'eagle-owl', 'she-wolf']) assert.ok(glade.has(id), id);
  });

  test('monsters keep to the levels of the inner region', () => {
    const strong = typicalCharacter('warrior', 12, content);
    const result = simulateHunt({ ...strong, hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes: 60, seed: 'skraj' }, content);
    for (const fight of result.fights) {
      for (const enemy of fight.enemies) assert.ok(enemy.level <= (fight.elite ? 6 : 5), `${enemy.name}: ${enemy.level}`);
    }
  });

  test('an id from before inner regions means the inner region for the level', () => {
    assert.equal(areaFor('windfalls', 1, content).id, 'windfalls-edge');
    assert.equal(areaFor('windfalls', 12, content).id, 'raven-hollows');
    assert.equal(areaFor('windfalls', 40, content).id, 'boar-thicket');
    assert.equal(areaFor('stone-glade', 3, content).id, 'mossy-boulders');
    assert.equal(areaFor('lynx-ridge', 3, content).id, 'lynx-ridge');
    assert.equal(areaFor('moon', 3, content), undefined);
  });
});

describe('progression', () => {
  test('the first levels take about 20 minutes, level 250 about 78 hours, level 500 about three weeks', () => {
    assert.ok(xpToNext(2, content) > xpToNext(1, content));
    // A slow burn: a 30-minute exploration gives one or two levels at first.
    for (const level of [1, 2, 5, 10]) assert.ok(Math.abs(huntingHours(level, content) * 60 - 20) < 0.5, `level ${level}`);
    assert.ok(huntingHours(25, content) * 60 > 30);
    assert.ok(huntingHours(100, content) > 12 && huntingHours(100, content) < 14);
    assert.ok(huntingHours(250, content) > 75 && huntingHours(250, content) < 80);
    assert.ok(huntingHours(300, content) > 265 && huntingHours(300, content) < 280);
    assert.ok(huntingHours(500, content) > 520 && huntingHours(500, content) < 545);
    assert.equal(content.balance.progression.maxLevel, 500);
    // Class levels need less XP, so they come faster.
    assert.ok(classXpToNext(1, content) < xpToNext(1, content));
  });

  // The author, 18.12.2026: „z tego co wiem są jakieś hardcapy pozakładane
  // że krzywa wzrostu poziomu nie wygląda jak krzywa tylko ma uskoki około
  // 250 lvla i pewnie wcześniej. Musimy to wygładzić mniej więcej tak jak Ci
  // narysowalem a nie z uskokami” (#461): no step at 250 (from 29.11.2026
  // twice the XP from there), no bend at 50 and 100. Then (#471): „250 miał
  // być tak jak jest trudny we wbijaniu i w ogole tylko krzywa gładka zeby do
  // 250 sie dochodzilo wolniej a nie ze później nagle spadek jest”: from the
  // 250th level every level needs what it did before 0.8.10, its pace past
  // the 300th too (slower there than between the 250th and the 300th).
  test('the XP a level needs grows smoothly, ever faster up to the 296th level, with no step anywhere; from the 250th as before 0.8.10, so the 250th comes later', () => {
    const xp = (level) => xpToNext(level, content);
    const { maxLevel } = content.balance.progression;
    for (let level = 6; level < maxLevel - 1; level++) {
      // Every level needs more than the one before it, and up to the 296th
      // more more: the curve bends only up, as drawn.
      assert.ok(xp(level + 1) > xp(level), `level ${level + 1}`);
      if (level <= 296) assert.ok(xp(level + 1) - xp(level) >= xp(level) - xp(level - 1), `level ${level}`);
      // No step: from one level to the next at most half as much again, and
      // past the first levels the growth changes by little from level to level.
      assert.ok(xp(level + 1) / xp(level) <= 1.5, `level ${level + 1}`);
      if (level >= 13) assert.ok(Math.abs(xp(level + 1) / xp(level) - xp(level) / xp(level - 1)) < 0.02, `level ${level}`);
    }
    // From the 250th level as before 0.8.10 (test/helpers/curve-before.js):
    // never less, at most 0.7% more where the curve rounds off the 300th.
    const before = { ...content, balance: { ...content.balance, progression: progressionBefore(content.balance.progression, { late: true, checkpoint: true }) } };
    for (let level = 250; level < maxLevel; level++) {
      const then = xpToNext(level, before);
      assert.ok(xp(level) >= then && xp(level) <= then * 1.007, `level ${level}: ${xp(level)} / ${then}`);
    }
    // The class's levels follow, as their XP is the character's curve's.
    for (const level of [160, 249, 250, 260]) assert.equal(classXpToNext(level, content), Math.round(xp(level) * content.balance.progression.classXpFactor), `class level ${level}`);
    // The hours to reach the first evolutions' levels as before 0.8.10 (77
    // and 566), the 250th about 8% later (4092 then), and from it to the
    // 500th as long as then (88 246).
    const hoursTo = (level) => Array.from({ length: level - 1 }, (_, index) => huntingHours(index + 1, content)).reduce((sum, hours) => sum + hours, 0);
    for (const [level, then] of [[44, 77.2], [100, 565.8]]) assert.ok(Math.abs(hoursTo(level) / then - 1) < 0.06, `level ${level}: ${hoursTo(level)} h`);
    assert.ok(hoursTo(250) > 4092 * 1.05 && hoursTo(250) < 4092 * 1.12, `level 250: ${hoursTo(250)} h`);
    assert.ok(Math.abs((hoursTo(500) - hoursTo(250)) / 88246 - 1) < 0.002, `250 → 500: ${hoursTo(500) - hoursTo(250)} h`);
  });

  test('from class level 250 a character earns the whole gold, materials, resources, parts and chests, as below it (#456, 18.12.2026; from 19.11.2026 until 0.8.7 half of it)', () => {
    assert.equal(content.balance.rewards.lateRewards, undefined);
    for (const classLevel of [1, 249, 250, 500, 1000]) assert.equal(lateRewards(classLevel, content), 1);
    const area = content.areas.find((one) => one.minLevel <= 250 && one.maxLevel >= 250) ?? content.areas[content.areas.length - 1];
    // The estimates (Wieże, Labirynt, the card games' gold, the Portale):
    // the class level of the character they pay changes nothing.
    for (const [level, classLevel] of [[249, 250], [300, 300], [120, 260]]) assert.deepEqual(expectedExplorationOf(area, level, 60, content, classLevel), expectedExplorationOf(area, level, 60, content, 0), `${level}, class ${classLevel}`);
    // A wanted's bounty neither.
    const late = content.areas.find((one) => one.minLevel >= 250);
    assert.equal(wantedGoldOf(late, content, 250), wantedGoldOf(late, content, 249));
    // An exploration's fights and finds: the same gold and chests at class
    // levels 249 and 250.
    const hunts = (classLevel) => {
      let gold = 0;
      let chests = 0;
      for (let seed = 0; seed < 40; seed++) {
        const { character, equipped } = typicalCharacter('warrior', 250, calm);
        const hunt = simulateHunt({ character: { ...character, classLevel }, equipped, hp: 1e9, name: 'Próba', areaId: area.id, minutes: 240, seed: `late:${seed}` }, calm);
        gold += hunt.gold;
        chests += hunt.items.length;
      }
      return { gold, chests };
    };
    assert.deepEqual(hunts(250), hunts(249));
  });

  test('from level 100 on an exploration pays more gold, half as much again from level 300 (the author, 10.12.2026: „z wypraw dać trochę więcej złota”)', () => {
    assert.deepEqual(content.balance.rewards.huntGold, [[100, 1], [300, 1.5]]);
    // Harmless creatures, so every exploration goes as planned; the same
    // one with and without the curve: the same fights, finds, XP and
    // loot, its gold (of the fights and of the finds) so many times as much.
    const harmless = { ...content, balance: { ...content.balance, monsters: { ...content.balance.monsters, damageMultiplier: 1e-9, weaker: { curve: [[1, 1e12]] } } } };
    const plain = { ...harmless, balance: { ...harmless.balance, rewards: { ...harmless.balance.rewards, huntGold: undefined } } };
    const trip = (level, from) => {
      const area = content.areas.find((one) => one.minLevel <= level && level <= one.maxLevel);
      const { character, equipped } = typicalCharacter('warrior', level, from);
      return simulateHunt({ character, equipped, hp: 1e9, name: 'Próba', areaId: area.id, minutes: 240, seed: `hunt-gold:${level}` }, from);
    };
    for (const [level, factor] of [[30, 1], [100, 1], [200, 1.25], [300, 1.5], [500, 1.5]]) {
      const [more, before] = [trip(level, harmless), trip(level, plain)];
      assert.equal(more.result, 'success', `level ${level}`);
      assert.deepEqual([more.xp, more.items.length, more.resources, more.materials], [before.xp, before.items.length, before.resources, before.materials], `level ${level}`);
      assert.ok(before.gold > 0 && Math.abs(more.gold / before.gold - factor) < 0.01, `level ${level}: ${more.gold} of ${before.gold}`);
    }
  });

  test('the mid-game levels take longer and none takes less than the one before', () => {
    // From the 10th level each level takes longer, the 50th about 19 times
    // as long as the first ones (DECISIONS.md, „Środek gry” and „Jeszcze
    // wolniejsze poziomy”, smoothed in #461).
    assert.ok(huntingHours(35, content) > 6 * huntingHours(10, content));
    assert.ok(huntingHours(50, content) > 15 * huntingHours(10, content));
    for (let level = 2; level <= content.balance.progression.maxLevel; level++) {
      assert.ok(huntingHours(level, content) >= huntingHours(level - 1, content), `level ${level}`);
    }
  });

  test('mid-game monsters hit harder and last longer, the first ones do not', () => {
    const { midGame } = content.balance.monsters;
    const plainContent = { ...content, balance: { ...content.balance, monsters: { ...content.balance.monsters, midGame: { ...midGame, damage: 0, hp: 0 } } } };
    const bear = (level, from) => monsterCombatant({ monsterId: 'bear', level, id: 'e0' }, from);
    assert.equal(bear(midGame.fromLevel, content).maxHp, bear(midGame.fromLevel, plainContent).maxHp);
    assert.equal(bear(midGame.fromLevel, content).weapon.max, bear(midGame.fromLevel, plainContent).weapon.max);
    assert.ok(Math.abs(bear(midGame.toLevel, content).maxHp / bear(midGame.toLevel, plainContent).maxHp - (1 + midGame.hp)) < 0.01);
    assert.ok(Math.abs(bear(midGame.toLevel, content).weapon.max / bear(midGame.toLevel, plainContent).weapon.max - (1 + midGame.damage)) < 1e-9);
  });

  test('levels 2 to 5 need the same XP, and later ones more, smoothly up to the curve', () => {
    // In the first inner region monsters are mostly of levels 1–2, so levels
    // 2–5 need the same, smaller XP (earlyXpFactors): about 20 minutes each.
    // From the 6th the need climbs to the curve's by the 13th, each step
    // bigger than the one before (#461; before, 400 XP jumped to 1555).
    const needed = Array.from({ length: 16 }, (_, index) => xpToNext(index + 1, content));
    assert.deepEqual(needed.slice(1, 5), [needed[1], needed[1], needed[1], needed[1]]);
    for (let i = 1; i < needed.length; i++) assert.ok(needed[i] >= needed[i - 1], `level ${i + 1}`);
    assert.ok(needed[5] > needed[4] && needed[5] < 2 * needed[4]);
    for (let i = 5; i < needed.length - 1; i++) assert.ok(needed[i + 1] - needed[i] >= needed[i] - needed[i - 1], `level ${i + 1}`);
    const { earlyXpFactors } = content.balance.progression;
    assert.equal(earlyXpFactors.length, 12);
    assert.equal(needed[12], Math.round(xpPerHour(13, content) * huntingHours(13, content)));
  });

  test('worn gear lags behind the level by at most 45 minutes of exploring', () => {
    assert.equal(gearLevel(1, content), 1);
    const lag = content.balance.monsters.gearLagMinutes;
    for (const level of [5, 20, 100, 300, 500]) {
      const gear = gearLevel(level, content);
      assert.ok(gear <= level);
      let minutes = 0;
      for (let l = gear; l < level; l++) minutes += huntingHours(l, content) * 60;
      assert.ok(minutes <= lag + huntingHours(gear, content) * 60, `level ${level}: ${minutes} min`);
    }
    // High up a level takes longer than the lag, so the gear is at most one level behind.
    assert.ok(gearLevel(500, content) >= 499);
  });

  test('fainting costs half a level of XP but never the level', () => {
    const needed = xpToNext(4, content);
    assert.equal(faintPenalty(4, needed - 1, content), Math.floor(needed / 2));
    assert.equal(faintPenalty(4, 10, content), 10);
  });

  test('a faint takes no less from one level to the next: below the 250th never more than at the 250th (the code review, #370)', () => {
    const { lateFaint } = content.balance.hunt;
    const at250 = faintPenalty(lateFaint.fromLevel, 1e12, content);
    assert.equal(at250, Math.floor(lateFaint.penalty * xpToNext(lateFaint.fromLevel, content)));
    // The 249th took twice the 250th's before.
    assert.equal(faintPenalty(lateFaint.fromLevel - 1, 1e12, content), at250);
    let before = 0;
    for (let level = 1; level <= 300; level++) {
      const penalty = faintPenalty(level, 1e12, content);
      assert.ok(penalty >= before, `level ${level}: ${penalty} after ${before}`);
      before = penalty;
    }
  });

  test('applying a hunt levels up and keeps XP and class XP apart', () => {
    const character = newCharacter('cleric', { level: 1, xp: 0, classLevel: 1, classXp: 0 });
    const applied = applyHunt(character, { xp: xpToNext(1, content) + 5, result: 'success' }, content);
    assert.equal(applied.level, 2);
    assert.equal(applied.xp, 5);
    assert.equal(applied.classLevel, 2);
    assert.equal(applied.classXp, xpToNext(1, content) + 5 - classXpToNext(1, content));
    // One gain to a line: the levels, the class's own two stats, the points of
    // the character's level, the heal, and then what level 2 opens (long
    // hunts and the stats screen).
    const { growth } = content.classesById.cleric;
    const grew = (levels) => `Klasa dodała Ci: ${content.stats.filter((stat) => growth[stat.id]).map((stat) => `${stat.name} +${growth[stat.id] * levels}`).join(', ')}`;
    const unlocks = content.unlocks.filter((u) => u.level === 2).map((u) => u.message);
    assert.deepEqual(applied.messages, [
      'Osiągnięto poziom: 2',
      'Osiągnięto poziom Klasy Kleryk: 2',
      grew(1),
      `Zdobyto wolne punkty statystyk: +${content.balance.statRule.pointsPerLevel}`,
      'Zdobyto Punkty Czasu: +3',
      'Awansowałeś. Twoje HP i Mana odnowiły się.',
      ...unlocks,
    ]);
    assert.equal(applied.levelled, true);
    // A level and a class level: 2 and 1 Time Points (data/balance.json).
    assert.equal(applied.timePoints, 3);
    // A woman's character is told in her form.
    const her = applyHunt({ ...character, appearance: 'female' }, { xp: xpToNext(1, content) + 5, result: 'success' }, content);
    assert.equal(her.messages[5], 'Awansowałaś. Twoje HP i Mana odnowiły się.');
    // A class level alone gives its stats and no points to give out.
    const early = applyHunt(character, { xp: classXpToNext(1, content), result: 'success' }, content);
    assert.equal(early.level, 1);
    assert.deepEqual(early.messages, [
      'Osiągnięto poziom Klasy Kleryk: 2',
      grew(1),
      'Zdobyto Punkty Czasu: +1',
      'Awansowałeś. Twoje HP i Mana odnowiły się.',
    ]);
    assert.equal(early.timePoints, 1);

    // Several levels at once: one line for each kind, with all their points.
    const xp = [1, 2, 3].reduce((sum, level) => sum + xpToNext(level, content), 0);
    const many = applyHunt(character, { xp, result: 'success' }, content);
    assert.equal(many.level, 4);
    const classLevels = many.classLevel - 1;
    assert.deepEqual(many.messages.slice(0, 6), [
      'Osiągnięto poziom: 4',
      `Osiągnięto poziom Klasy Kleryk: ${many.classLevel}`,
      grew(classLevels),
      `Zdobyto wolne punkty statystyk: +${3 * content.balance.statRule.pointsPerLevel}`,
      `Zdobyto Punkty Czasu: +${6 + classLevels}`,
      'Awansowałeś. Twoje HP i Mana odnowiły się.',
    ]);
    assert.equal(many.messages.filter((message) => message.startsWith('Osiągnięto poziom')).length, 2);
    assert.equal(many.timePoints, 6 + (many.classLevel - 1));

    const fainted = applyHunt({ ...character, level: 3, xp: 10 }, { xp: 0, result: 'fainted' }, content);
    assert.equal(fainted.levelled, false);
    assert.equal(fainted.level, 3);
    assert.equal(fainted.xp, 0);
    assert.equal(fainted.penalty, 10);
    assert.equal(fainted.timePoints, 0);
    // Time shards found on the way count too.
    assert.equal(applyHunt(character, { xp: 0, result: 'success', timePoints: 5 }, content).timePoints, 5);
  });

  test('a new level heals fully at the new level; without one the HP after the exploration stays', () => {
    const character = newCharacter('warrior', { level: 1, xp: 0, classLevel: 1, classXp: 0 });
    const hunt = { xp: xpToNext(1, content) + 5, result: 'success', hpEnd: 3 };
    const applied = applyHunt(character, hunt, content);
    const before = playerCombatant({ character, equipped: [], name: 'A' }, content).maxHp;
    const healed = hpAfterHunt({ character, applied, hunt, equipped: [], name: 'A' }, content);
    assert.ok(healed > before, `${healed} > ${before}`);
    assert.equal(healed, playerCombatant({ character: { ...character, level: 2, classLevel: applied.classLevel }, equipped: [], name: 'A' }, content).maxHp);
    const calm = { xp: 1, result: 'success', hpEnd: 3 };
    assert.equal(hpAfterHunt({ character, applied: applyHunt(character, calm, content), hunt: calm, equipped: [], name: 'A' }, content), 3);
  });

  test('hunting far below your level gives less XP, at most half less', () => {
    // From 4 levels above a creature, 10% less for each level, down to half.
    assert.equal(lowLevelMultiplier(5, 3, content), 1);
    assert.equal(lowLevelMultiplier(8, 5, content), 1);
    assert.equal(lowLevelMultiplier(10, 5, content), 0.8);
    assert.equal(lowLevelMultiplier(20, 1, content), 0.5);
    assert.equal(content.balance.hunt.lowLevelMinMultiplier, 0.5);
  });

  test('the stats screen estimates the hours of hunting left to the next level', () => {
    assert.ok(Math.abs(hoursToNext(1, 0, content) - huntingHours(1, content)) < 0.05);
    assert.ok(Math.abs(hoursToNext(10, xpToNext(10, content) / 2, content) - huntingHours(10, content) / 2) < 0.05);
    assert.equal(hoursToNext(content.balance.progression.maxLevel, 0, content), 0);
  });

  test('HP regenerates over time between hunts', () => {
    const at = (minutes) => restedHp({ hp: 10, since: 0, now: minutes * 60000, maxHp: 100, vitality: 10 }, content);
    assert.equal(at(0), 10);
    assert.ok(at(10) > 10 && at(10) < 100);
    assert.equal(at(10000), 100);
  });

  test('a Punkt Czasu comes every half an hour, with no limit, and the rest of an interval carries on', () => {
    const minute = 60000;
    assert.equal(content.balance.timePoints.generateMinutes, 30);
    assert.deepEqual(gainedTimePoints(0, 29 * minute, content), { points: 0, since: 0 });
    assert.deepEqual(gainedTimePoints(0, 30 * minute, content), { points: 1, since: 30 * minute });
    // 95 minutes: three points, and the next one 25 minutes on.
    assert.deepEqual(gainedTimePoints(1000, 1000 + 95 * minute, content), { points: 3, since: 1000 + 90 * minute });
    // A month away: every point, none lost.
    assert.equal(gainedTimePoints(0, 30 * 24 * 60 * minute, content).points, 30 * 48);
    // A clock behind the start gives nothing.
    assert.deepEqual(gainedTimePoints(5000, 0, content), { points: 0, since: 5000 });
  });
});

test('finds go straight into empty slots, the best one for each', () => {
  const rng = createRng('auto');
  const item = (baseId, rarityId = 'common', level = 1) => generateItem({ baseId, level, rarityId }, rng, content);
  const finds = [item('sword'), item('helmet'), item('axe', 'rare'), item('boots'), item('hood', 'common', 2)];
  // Nothing worn: the rare axe beats the sword, the level 2 hood beats the helmet.
  assert.deepEqual(autoEquip([], finds, content), [2, 3, 4]);
  // A worn weapon keeps every weapon in the bag.
  assert.deepEqual(autoEquip([item('dagger')], finds, content), [3, 4]);
  // A mage puts on neither the sword nor the axe.
  assert.deepEqual(autoEquip([], finds, content, 'mage'), [3, 4]);
  assert.deepEqual(autoEquip([], [item('staff'), ...finds], content, 'mage'), [0, 4, 5]);
});

describe('tutorial unlocks', () => {
  test('hunts last up to 30 minutes, then grow to 1 h at level 25, 2 h at 35, 4 h at 50 and 8 h at 75 (#335)', () => {
    // The slider starts at 1 minute, then moves in steps of 5 minutes.
    assert.deepEqual(huntDurations(1, content), [1, 5, 10, 15, 20, 25, 30]);
    assert.deepEqual(huntDurations(24, content).at(-1), 30);
    assert.deepEqual([25, 34, 35, 49, 50, 74, 75, 500].map((level) => huntDurations(level, content).at(-1)), [60, 60, 120, 120, 240, 240, 480, 480]);
    assert.equal(huntDurations(50, content).length, 49);
    assert.equal(huntDurations(75, content).length, 97);
    assert.deepEqual(nextHuntUnlock(1, content), { level: 25, minutes: 60 });
    assert.deepEqual(nextHuntUnlock(35, content), { level: 50, minutes: 240 });
    assert.deepEqual(nextHuntUnlock(50, content), { level: 75, minutes: 480 });
    assert.equal(nextHuntUnlock(75, content), null);
    assert.deepEqual(unlockedFeatures(1, content), []);
    // Szybkie Polowanie opens at level 2 too, since 0.6.94 (1630 A).
    assert.deepEqual(unlockedFeatures(2, content), ['stats', 'quick-hunts']);
    // Each step has its System message, and the towers open with the longest hunts.
    assert.deepEqual(unlockMessages(25, content), [
      'Odblokowano Górnictwo. Systemowa Kopalnia czeka w zakładce Profesje.',
      'Odblokowano Jubilerstwo. Systemowa Szlifiernia czeka w zakładce Profesje.',
      'Odblokowano Rybołówstwo. Systemowy Staw czeka w zakładce Profesje.',
      'Odblokowano Rolnictwo. Systemowe Pole czeka w zakładce Profesje.',
      'Odblokowano Gotowanie. Systemowa Kuchnia czeka w zakładce Profesje.',
      'Odblokowano eksploracje do 1 godziny.',
    ]);
    // Every profession that opens after the tab has its message, at its level.
    for (const profession of content.professions.filter((one) => one.unlockLevel > content.unlocksById.professions.level)) {
      assert.equal(content.unlocksById[profession.id]?.level, profession.unlockLevel, profession.id);
      assert.ok(content.unlocksById[profession.id].message.startsWith(`Odblokowano ${profession.name}.`), profession.id);
    }
    // The Drużyna opens with the Profesje, at level 10 (642 B).
    assert.deepEqual(unlockMessages(10, content), ['Odblokowano Profesje. Zajrzyj do zakładki Profesje.', content.unlocksById.party.message]);
    // Rzemiosło's message only where the game has it on; the World
    // Boss's everywhere (1222–1226 A).
    const worldBoss = content.unlocksById['world-boss'].message;
    assert.deepEqual(unlockMessages(15, content), [worldBoss]);
    assert.deepEqual(unlockMessages(15, { ...content, features: ['crafting'] }), ['Odblokowano Rzemiosło. Systemowy Warsztat czeka w zakładce Profesje.', worldBoss]);
    assert.deepEqual(
      ['professions', 'settlement', 'party', 'towers'].map((id) => content.unlocksById[id].level),
      [10, 20, 10, 50],
    );
    // The skills open with the class level, not the character's.
    assert.equal(content.unlocksById.skills.classLevel, 10);
    assert.ok(!unlockedFeatures(30, content, 9).includes('skills'));
    assert.ok(unlockedFeatures(8, content, 10).includes('skills'));
    assert.ok(!unlockedFeatures(19, content).includes('settlement'));
    assert.ok(unlockedFeatures(20, content).includes('settlement'));
    assert.ok(!unlockedFeatures(100, content).includes('core'));
  });

  test('an inner region opens when the class reaches the level before its lowest one', () => {
    assert.deepEqual(content.areas.map((area) => areaUnlockLevel(area, content)), [1, ...Array.from({ length: content.areas.length - 1 }, (_, i) => 5 * (i + 1))]);
    // A class at level 5 may go to the places of levels 1–5 and 6–10, not further.
    const open = content.areas.filter((area) => areaUnlocked(area, 5, content)).map((area) => area.id);
    assert.deepEqual(open, ['windfalls-edge', 'fox-ravines']);
    assert.ok(areaUnlocked(content.areasById['windfalls-edge'], 500, content));
  });
});

describe('stat previews', () => {
  test('show in numbers what the whole of each stat gives now', () => {
    const character = newCharacter('warrior');
    const worn = kit('warrior');
    const warrior = statShares(character, worn, content);
    const { totals } = computeStats(character, worn, content);
    const values = combatValues(character, worn, content);
    // All of a stat, against none of it: Witalność's HP is all its points'.
    assert.ok(Math.abs(warrior.vitality.maxHp - content.classesById.warrior.statGives.vitality.hp * totals.vitality) <= 1);
    assert.ok(warrior.vitality.regen > 0);
    assert.ok(Math.abs(warrior.strength.damage - (damageScale(totals.strength, character.level, content.balance) - 1)) < 1e-9);
    // Without Zręczność there is no dodge and the speed is the base one.
    assert.ok(Math.abs(warrior.dexterity.dodge - values.dodge) < 1e-9);
    assert.ok(Math.abs(warrior.dexterity.speed - (values.speed - 1)) < 1e-9);
    assert.ok(warrior.endurance.reduction > 0);
    assert.ok(warrior.perception.crit > 0);
    assert.ok(warrior.will.effectResist > 0);
    // A side Intelekt strengthens the skills, not every blow, and says so
    // once the character has a skill to strengthen.
    assert.equal(warrior.intellect.damage, undefined);
    assert.equal(warrior.intellect.skillPower, undefined);
    const blow = content.skills.find((skill) => skill.classId === 'warrior' && !skill.evolution);
    const learned = statShares({ ...character, skills: { [blow.id]: 1 } }, worn, content);
    assert.ok(learned.intellect.skillPower > 0);

    const mage = statShares(newCharacter('mage'), kit('mage'), content);
    assert.ok(mage.intellect.damage > 0);
    assert.equal(mage.strength.damage, undefined);
    assert.ok(mage.strength.plain > 0);
    const cleric = statShares(newCharacter('cleric'), kit('cleric'), content);
    assert.ok(cleric.wisdom.recovery > 0 && cleric.wisdom.mana > 0);
  });

  test("a Kleryk's HP back after a fight never reaches the whole of the missing, and every point of Mądrość adds to it", () => {
    // 787 of Mądrość gave „+157,4%” on the Statystyki (a player, 23.12.2026:
    // „nie powinien on przekraczać 100%”), and an item with more of it was
    // judged better for nothing.
    const cleric = (wisdom) => ({ ...newCharacter('cleric', { level: 64, classLevel: 64 }), points: { strength: 0, dexterity: 0, vitality: 0, endurance: 0, intellect: 0, wisdom, perception: 0, will: 0 } });
    const back = [0, 100, 300, 900, 3000, 20000].map((wisdom) => playerCombatant({ character: cleric(wisdom), equipped: kit('cleric'), name: 'x' }, content).recovery);
    back.forEach((share, i) => assert.ok(share < 1 && (i === 0 || share > back[i - 1]), `${share}`));
    assert.equal(combatValues(cleric(900), kit('cleric'), content).recovery, back[3]);
    const { recovery } = statShares(cleric(900), kit('cleric'), content).wisdom;
    assert.ok(recovery > 0 && recovery < 1, String(recovery));
    // The other classes have less of it from theirs, and never the whole.
    const warrior = (wisdom) => ({ ...newCharacter('warrior', { level: 64, classLevel: 64 }), points: { ...cleric(wisdom).points } });
    const theirs = [0, 900, 20000].map((wisdom) => playerCombatant({ character: warrior(wisdom), equipped: kit('warrior'), name: 'x' }, content).recovery);
    assert.ok(theirs[0] < theirs[1] && theirs[1] < theirs[2] && theirs[2] < 1, theirs.join(' '));
    assert.ok(theirs[1] - theirs[0] < back[3] - back[0]);
  });
});

describe('Parametry dodatkowe', () => {
  test('show the total armour with its sources, the chances under their caps and the Odporność na magię', () => {
    const character = newCharacter('warrior');
    const worn = kit('warrior');
    const extra = extraValues(character, worn, content);
    const values = combatValues(character, worn, content);
    const tuning = content.balance.combat;
    assert.ok(extra.armor.equipment > 0);
    assert.deepEqual(extra.armor.stats.map((part) => part.id), ['endurance']);
    assert.ok(extra.armor.stats[0].value > 0);
    assert.equal(extra.armor.total, extra.armor.equipment + extra.armor.stats[0].value);
    assert.equal(extra.armor.trait, null);
    assert.equal(extra.armor.reduction, values.reduction);
    assert.equal(extra.dodge.chance, values.dodge);
    assert.equal(extra.crit.chance, values.crit);
    assert.equal(extra.effectResist.chance, values.effectResist);
    for (const [chance, cap] of [[extra.dodge, tuning.dodgeCap], [extra.crit, tuning.critCurve.cap], [extra.effectResist, tuning.willCap]]) {
      assert.equal(chance.cap, cap);
      assert.ok(chance.chance > 0 && chance.chance < cap);
    }
    // Percepcja makes a Łucznik's and a Cień's crits stronger too, not a
    // Wojownik's.
    assert.equal(extra.crit.multiplier, tuning.critMultiplier);
    const archer = newCharacter('archer');
    const quiver = kit('archer');
    const sharper = extraValues(archer, quiver, content).crit.multiplier;
    assert.equal(sharper, tuning.critMultiplier + playerCombatant({ character: archer, equipped: quiver, name: 'x' }, content).critPower);
    assert.ok(sharper > tuning.critMultiplier);
    assert.equal(extra.speed, values.speed);
    assert.equal(extra.regen, values.regen);
    assert.equal(extra.recovery, values.recovery);
    // The Odporność na magię (#193): the equipment's and since 1587 the
    // stats' that give it.
    assert.ok(extra.magicResist.total > 0);
    const fromStats = extra.magicResist.stats.reduce((sum, part) => sum + part.value, 0);
    assert.equal(extra.magicResist.total, extra.magicResist.equipment + fromStats);
    assert.equal(extra.magicResist.reduction, values.magicResist);
    assert.deepEqual([extra.magicResist.trait, extra.magicResist.core, extra.magicResist.shelter], [null, 0, []]);
    // The Ognisko's share speeds up the HP at rest.
    assert.ok(extraValues(character, worn, content, { rest: 0.5 }).regen > extra.regen);
  });

  test('name the trait that raises the armour, and the one that makes crits hit harder', () => {
    const guardian = { ...newCharacter('warrior'), evolution: 'guardian' };
    const worn = kit('warrior');
    const plain = extraValues(newCharacter('warrior'), worn, content);
    const extra = extraValues(guardian, worn, content);
    assert.deepEqual(extra.armor.trait, { name: 'Opoka', share: 0.1 });
    // (Within a point: the statistics' part is shown rounded.)
    assert.ok(Math.abs(extra.armor.total - (plain.armor.equipment + plain.armor.stats[0].value) * 1.1) <= 1);
    const sniper = extraValues({ ...newCharacter('archer'), evolution: 'sniper' }, kit('archer'), content);
    // Beside another first form: before the evolution a point of Percepcja
    // makes the Łucznik's crits a little less hard (24.12.2026), and a
    // Łowca has a part of it from its Siła (1.01.2027).
    const storm = extraValues({ ...newCharacter('archer'), evolution: 'storm-archer' }, kit('archer'), content);
    assert.ok(Math.abs(sniper.crit.multiplier / storm.crit.multiplier - 1.25) < 1e-9);
  });

  // The author, 16.11.2026: „statystyki z rdzenia nie sumują się w
  // parametrach dodatkowych postaci”: the Rdzeń's shares stand among the
  // sources, as the fights take them.
  test("name the Rdzeń's share in each number it raises", () => {
    const worn = kit('warrior');
    const plain = extraValues(newCharacter('warrior'), worn, content);
    // Artefakty of every element, till each of the Rdzeń's kinds shows.
    const absorbed = Array.from({ length: 40 }, (_, index) => makeArtifact({ large: 1 }, createRng(`extra-core:${index}`), content));
    const character = { ...newCharacter('warrior'), core: { absorbed, gem: null } };
    const core = coreEffects(character.core, character.classId, content);
    const extra = extraValues(character, worn, content);
    assert.deepEqual(
      [extra.armor.core, extra.dodge.core, extra.crit.core, extra.effectResist.core, extra.speedCore, extra.recoveryCore, extra.magicResist.core],
      [core.armor, core.dodge, core.crit, core.will, core.speed, core.recovery, core.resist],
    );
    assert.ok(core.armor > 0);
    assert.ok(Math.abs(extra.armor.total - (extra.armor.equipment + extra.armor.stats[0].value) * (1 + core.armor)) <= 1);
    assert.equal([plain.armor.core, plain.crit.core].join(), '0,0');
  });
});

describe('item comparisons', () => {
  test('a find is better, worse, a trade-off or the same as what its slot holds', () => {
    const character = newCharacter('warrior');
    const worn = kit('warrior');
    const sword = worn.find((item) => item.slot === 'weapon');
    const mail = worn.find((item) => item.slot === 'chest');
    const stronger = equipChange(character, worn, { ...sword, damage: { min: sword.damage.min + 5, max: sword.damage.max + 5 } }, content);
    assert.equal(stronger.verdict, 'better');
    assert.ok(stronger.changes.damage > 0);
    assert.equal(equipChange(character, worn, { ...sword, damage: { min: 1, max: 1 } }, content).verdict, 'worse');
    assert.deepEqual(equipChange(character, worn, sword, content), { changes: {}, verdict: 'same' });
    // Less armour for much more strength: more damage, less reduction.
    const traded = equipChange(character, worn, { ...mail, armor: 1, affixes: [{ kind: 'prefix', stat: 'strength', value: 20 }] }, content);
    assert.equal(traded.verdict, 'mixed');
    assert.ok(traded.changes.damage > 0 && traded.changes.reduction < 0);
    // Into an empty slot anything that adds something is better.
    assert.equal(equipChange(character, worn.filter((item) => item !== mail), mail, content).verdict, 'better');
  });

  test('the verdict counts every attribute by what it gives in a fight, as the Moc does (1713 A)', () => {
    const warrior = newCharacter('warrior');
    const worn = kit('warrior');
    const ring = { base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] };
    const bare = worn.filter((item) => item.slot !== 'ring');
    const verdictOf = (character, stat, gear) => equipVerdict(character, { ...ring, affixes: [{ kind: 'prefix', stat, value: 30 }] }, content, gear);
    // Each gives a Wojownik something of its own (statGives): Zręczność
    // speed and dodge, Intelekt stronger skills, Wola resistance to magic,
    // Percepcja crits: all better now.
    for (const stat of ['strength', 'dexterity', 'vitality', 'endurance', 'intellect', 'perception', 'will']) assert.equal(verdictOf(warrior, stat, bare), 'better', stat);
    // Mądrość mana, which the Moc does not count, stronger potions and more
    // HP back after a fight.
    const wise = equipChange(warrior, bare, { ...ring, affixes: [{ kind: 'prefix', stat: 'wisdom', value: 30 }] }, content);
    assert.ok(wise.changes.mana > 0 && wise.changes.potions > 0 && wise.changes.recovery > 0, JSON.stringify(wise.changes));
    assert.equal(wise.verdict, 'better');
    // For a Mag, Intelekt is the main attribute.
    const mage = newCharacter('mage');
    assert.equal(verdictOf(mage, 'intellect', kit('mage').filter((item) => item.slot !== 'ring')), 'better');
    // Siła against Witalność: more damage, less HP, a trade-off both ways.
    const strong = { ...ring, affixes: [{ kind: 'prefix', stat: 'strength', value: 10 }] };
    const hardy = { ...ring, affixes: [{ kind: 'prefix', stat: 'vitality', value: 12 }] };
    assert.equal(gearVerdict(warrior, [...bare, hardy], [...bare, strong], content), 'mixed');
    assert.equal(gearVerdict(warrior, [...bare, strong], [...bare, hardy], content), 'mixed');
    // Damage, armour and resistances count by the combat values they change.
    const sword = worn.find((item) => item.slot === 'weapon');
    assert.equal(equipChange(warrior, worn, { ...sword, damage: { min: sword.damage.min + 5, max: sword.damage.max + 5 } }, content).verdict, 'better');
  });

  test('the normal mode never calls better an item that lowers the Moc, nor worse one that raises it (1713 A)', () => {
    const bases = { warrior: ['sword', 'chainmail', 'helmet', 'ring', 'amulet'], mage: ['staff', 'robe', 'hood', 'ring'], shadow: ['dagger', 'tunic', 'ring', 'boots'] };
    const rarities = ['common', 'rare', 'unique', 'epic', 'legendary'];
    const seen = new Set();
    for (const [classId, ids] of Object.entries(bases)) {
      for (const level of [5, 60]) {
        const character = newCharacter(classId, { level, classLevel: level });
        const rng = createRng(`agree-${classId}-${level}`);
        const worn = ids.map((baseId, i) => generateItem({ baseId, level: level - 3, rarityId: rarities[i % 3] }, rng, content));
        for (let k = 0; k < 40; k++) {
          const item = generateItem({ baseId: ids[k % ids.length], level: level - 6 + (k % 7), rarityId: rarities[k % 5] }, rng, content);
          const { verdict } = equipChange(character, worn, item, content);
          const change = gearPower(character, [...worn.filter((one) => one.slot !== item.slot), item], content) - gearPower(character, worn, content);
          seen.add(verdict);
          if (verdict === 'better') assert.ok(change >= 0, `${classId} ${level}: better, Moc ${change}`);
          if (verdict === 'worse') assert.ok(change <= 0, `${classId} ${level}: worse, Moc ${change}`);
        }
      }
    }
    assert.deepEqual([...seen].sort(), ['better', 'mixed', 'same', 'worse']);
  });

  test('a resistance counts as a change in combat: the Odporność na magię (#193)', () => {
    const character = newCharacter('warrior');
    const worn = kit('warrior');
    const mail = worn.find((item) => item.slot === 'chest');
    const warded = equipChange(character, worn, { ...mail, affixes: [...mail.affixes, { kind: 'suffix', stat: 'resist.magic', value: 10 }] }, content);
    assert.equal(warded.verdict, 'better');
    assert.deepEqual(Object.keys(warded.changes), ['magicResist']);
    assert.ok(warded.changes.magicResist > 0);
    // One an item kept from before with its element counts the same.
    assert.deepEqual(equipChange(character, worn, { ...mail, affixes: [...mail.affixes, { kind: 'suffix', stat: 'resist.fire', value: 10 }] }, content), warded);
  });

  test("an item's lines add its armour and stats up by kind", () => {
    const sword = { base: 'sword', slot: 'weapon', level: 1, rarity: 'common', damage: { min: 5, max: 8 }, affixes: [{ kind: 'prefix', stat: 'strength', value: 3 }] };
    assert.deepEqual(itemLines(sword, content), [
      { id: 'damage', label: 'Obrażenia', value: 6.5, text: '5–8' },
      { id: 'strength', label: content.statsById.strength.name, value: 3, text: '+3' },
    ]);
    const mail = { base: 'chainmail', slot: 'chest', level: 1, rarity: 'common', armor: 10, affixes: [{ kind: 'suffix', stat: 'armor', value: 2 }] };
    // The mail's own armour gives magic resistance too, 80% of it for a
    // chainmail (#203; an eighth until 0.7.23, 1686 A), not counting the affix.
    assert.deepEqual(itemLines(mail, content), [
      { id: 'armor', label: 'Pancerz', value: 12, text: '+12' },
      { id: 'resist.magic', label: 'Odporność na magię', value: 8, text: '+8' },
    ]);
  });

  // 1572 (the author, 8.12.2026: „Niech nie liczy się 3 razy mocniej z
  // pozycji przedmiotu tylko zasady walk, żeby to nie było widoczne jako
  // skalowanie w samym przedmiocie”): the affix "Pancerz" counts more in the
  // character's armour, while the item and its card keep its number, as do
  // the item's own armour and the armour from Wytrzymałość. Three times
  // first, twice since 1587 (the author, 9.12.2026: „Za mocny buff pancerza
  // wleciał ogólnie”).
  test('the affix "Pancerz" counts twice in a fight, its item and card keep its number', () => {
    assert.equal(content.balance.combat.armorAffixWeight, 2);
    const character = newCharacter('warrior');
    const mail = { base: 'chainmail', slot: 'chest', level: 1, rarity: 'common', armor: 10, affixes: [{ kind: 'prefix', stat: 'armor', value: 7 }] };
    const plainMail = { ...mail, affixes: [] };
    assert.equal(computeStats(character, [mail], content).bonuses.armor, 10 + 2 * 7);
    assert.equal(computeStats(character, [plainMail], content).bonuses.armor, 10);
    // In a fight: 14 more than without the affix, whatever else gives armour.
    assert.equal(playerCombatant({ character, equipped: [mail] }, content).armor - playerCombatant({ character, equipped: [plainMail] }, content).armor, 14);
    // The card: the affix as it is kept, +7, beside the item's own 10.
    assert.equal(upgradedItem(mail, content).affixes[0].value, 7);
    assert.deepEqual(itemLines(mail, content), [
      { id: 'armor', label: 'Pancerz', value: 17, text: '+17' },
      { id: 'resist.magic', label: 'Odporność na magię', value: 8, text: '+8' },
    ]);
    // An upgraded affix counts twice as upgraded.
    const upgraded = { ...mail, upgrade: 5 };
    const kept = upgradedItem(upgraded, content);
    assert.equal(computeStats(character, [upgraded], content).bonuses.armor, kept.armor + 2 * kept.affixes[0].value);
  });

  // 1587 (the author, 9.12.2026: „Niech któraś statystyka (może Wola albo
  // Mądrość bardziej) daje też odporność na magię tak jak daje Wytrzymałość
  // Pancerz”): Wola gives every class so many points of it for each of its
  // own (statGives in classes.json), in the fight, in the Parametry
  // dodatkowe's sources and in what the stat gives on the stats screen.
  // Since 1640 D (the author, 10.12.2026) 2 for a point of Wola, not 1.
  test('Wola gives Odporność na magię as Wytrzymałość the armour (1587, 1640 D)', () => {
    for (const { id, statGives } of content.classes) assert.equal(statGives.will.magicResist, 2, id);
    const character = newCharacter('archer');
    const more = { ...character, points: { ...character.points, will: (character.points.will ?? 0) + 40 } };
    const unit = playerCombatant({ character, equipped: [] }, content);
    const stronger = playerCombatant({ character: more, equipped: [] }, content);
    assert.equal(stronger.magicResist - unit.magicResist, 80);
    const { totals } = computeStats(more, [], content);
    const extra = extraValues(more, [], content);
    assert.deepEqual(extra.magicResist.stats, [{ id: 'will', value: 2 * totals.will }]);
    assert.equal(extra.magicResist.total, extra.magicResist.equipment + 2 * totals.will);
    assert.equal(statShares(more, [], content).will.resist, 2 * totals.will);
    // A Wojownik's Wytrzymałość gives it too, beside the armour.
    const warrior = extraValues({ ...newCharacter('warrior') }, [], content).magicResist.stats.map((part) => part.id);
    assert.deepEqual(warrior.sort(), ['endurance', 'will']);
  });

  // "Bez ulepszeń i kamieni" on a bag item's card (a player, 24.11.2026:
  // „nie wiem czy statystyki będą lepsze niż to co mam założone”).
  test('without upgrades, the find and the worn item count at +0 and with no stars nor gem, the rest of the gear as it is', () => {
    const character = newCharacter('warrior');
    const sword = { base: 'sword', slot: 'weapon', level: 1, rarity: 'common', affixes: [] };
    const worn = { ...sword, damage: { min: 10, max: 14 }, upgrade: 10, stars: 2 };
    const found = { ...sword, damage: { min: 14, max: 18 }, upgrade: 2, gem: 'ruby' };
    const ring = { base: 'ring', slot: 'ring', level: 1, rarity: 'common', upgrade: 10, affixes: [{ kind: 'prefix', stat: 'strength', value: 20 }] };
    // With the upgrades the worn sword at +10 hits harder; without, the find's base does.
    assert.equal(equipChange(character, [worn, ring], found, content).verdict, 'worse');
    const bare = compareWithoutUpgrades(character, [worn, ring], found, content);
    assert.equal(bare.verdict, 'better');
    assert.ok(bare.changes.damage > 0);
    // The find without its Rubin (+30%), the worn sword without its two stars (+20%).
    assert.equal(bare.lines.item.find((line) => line.id === 'damage').text, '14–18');
    assert.equal(bare.lines.worn.find((line) => line.id === 'damage').text, '10–14');
    // The ring keeps its +10, which raises the damage the change counts.
    const plain = ({ gem: _gem, stars: _stars, ...item }) => ({ ...item, upgrade: 0 });
    assert.deepEqual(bare, { lines: bare.lines, ...equipChange(character, [plain(worn), ring], plain(found), content) });
    assert.notDeepEqual(bare.changes, equipChange(character, [plain(worn), plain(ring)], plain(found), content).changes);
    // Into an empty slot: no worn item's lines.
    assert.equal(compareWithoutUpgrades(character, [ring], found, content).lines.worn, null);
  });

  // The author, 1.01.2027: „jak to możliwe, że ten bez ulepszeń jest gorszy?
  // jakość wyższa, poziom wyzszy...” The worn staff had a Szmaragd (+20%),
  // which stayed in its numbers while its +9 went.
  test('without upgrades, a better find is better than the worn item with a gem in it, and a zaklęcie żywiołu is off too', () => {
    const character = { ...newCharacter('mage'), level: 244, classLevel: 254 };
    const affixes = (value) => [{ id: 'crystal', kind: 'prefix', stat: 'intellect', value }];
    const staff = { base: 'rod-staff', slot: 'weapon', rarity: 'mythic', element: 'water' };
    const worn = { ...staff, level: 241, damage: { min: 956, max: 1159 }, affixes: affixes(214), upgrade: 9, gem: 'emerald', imbue: { element: 'fire' } };
    const found = { ...staff, level: 243, damage: { min: 1085, max: 1290 }, affixes: affixes(216) };
    const line = (lines, id) => lines.find((one) => one.id === id)?.text;
    // As worn: +9 and the Szmaragd, which the card shows apart.
    assert.equal(line(itemLines(worn, content), 'damage'), '1766–2142');
    const bare = compareWithoutUpgrades(character, [worn], found, content);
    assert.deepEqual([line(bare.lines.worn, 'damage'), line(bare.lines.worn, 'intellect')], ['956–1159', '+214']);
    assert.deepEqual([line(bare.lines.item, 'damage'), line(bare.lines.item, 'intellect')], ['1085–1290', '+216']);
    assert.equal(bare.lines.worn.some((one) => one.id.startsWith('imbue.')), false);
    assert.equal(bare.verdict, 'better');
    // A gem, the stars or the zaklęcie alone are enough for the box to have something to take off.
    for (const only of [{ gem: 'quartz' }, { stars: 1 }, { imbue: { element: 'fire' } }, { upgrade: 1 }]) {
      const view = itemView({ ...found, ...only }, content);
      assert.deepEqual(view.bareLines, itemView(found, content).lines, JSON.stringify(only));
    }
  });

  // The same box over the comparisons the pages draw themselves: on the
  // Targowisko's cards and in the companions' menu (a player through the
  // author, 15.12.2026).
  test("an upgraded item's view carries its bare lines too, as the bag's comparison counts them; an item with nothing in it has none", () => {
    const sword = { base: 'sword', slot: 'weapon', level: 1, rarity: 'common', affixes: [], damage: { min: 10, max: 14 } };
    const upgraded = { ...sword, upgrade: 10, stars: 2 };
    const view = itemView(upgraded, content);
    assert.deepEqual(view.bareLines, itemLines(sword, content));
    assert.notDeepEqual(view.bareLines, view.lines);
    // Its stars are off with its +10, as on the bag's card.
    assert.equal(view.bareLines.find((line) => line.id === 'damage').text, '10–14');
    assert.equal('bareLines' in itemView(sword, content), false);
    assert.equal('bareLines' in itemView({ ...sword, upgrade: 0 }, content), false);
  });
});

test('the threat level rises with hunt length and falls with HP', () => {
  const { character, equipped } = typicalCharacter('mage', 26, content);
  const order = ['low', 'moderate', 'high', 'very-high'];
  const full = estimateThreat({ character, equipped, hp: 9999, areaId: 'mossy-boulders' }, calm);
  const wounded = estimateThreat({ character, equipped, hp: 20, areaId: 'mossy-boulders' }, calm);
  // Without `longest` every length up to the game's longest (8 hours since
  // #335); the server asks for the character's own.
  const durations = huntDurations(500, content);
  assert.deepEqual(Object.keys(estimateThreat({ character, equipped, hp: 9999, areaId: 'mossy-boulders', longest: 60 }, calm)).map(Number), huntDurations(26, content));
  assert.deepEqual(Object.keys(full).map(Number), durations);
  for (let i = 1; i < durations.length; i++) {
    assert.ok(order.indexOf(full[durations[i]]) >= order.indexOf(full[durations[i - 1]]));
  }
  assert.ok(order.indexOf(wounded[5]) > order.indexOf(full[5]));
});

test('the threat level follows the whole character, not its level alone', () => {
  // The same level 26 mage, with and without equipment, in the first unsafe inner region.
  const { character, equipped } = typicalCharacter('mage', 26, content);
  const hp = 9999;
  const geared = faintChances({ character, equipped, hp, areaId: 'mossy-boulders' }, calm);
  const bare = faintChances({ character, equipped: [], hp, areaId: 'mossy-boulders' }, calm);
  assert.ok(bare[240] > geared[240] + 0.1);
  // An inner region far above the character is judged by sample fights too.
  const novice = newCharacter('warrior');
  const above = faintChances({ character: novice, equipped: [], hp, areaId: 'mossy-boulders' }, calm);
  assert.ok(above[5] > 0.5);
});

test('the threat level follows the simulated chance of fainting', () => {
  // A mage new to the first unsafe inner region faints now and then on a
  // 4-hour exploration: the highest level at which it does more than once in
  // thirty (the 26th until 23.12.2026).
  const lost = (one) => faintChances({ ...one, hp: 9999, areaId: 'mossy-boulders', avoidRare: true }, content)[240];
  const level = [26, 25, 24, 23, 22, 21, 20, 19, 18].find((one) => lost(typicalCharacter('mage', one, content)) > 0.05);
  assert.ok(level, 'a mage of the place never faints there');
  const { character, equipped } = typicalCharacter('mage', level, content);
  // With the elites avoided on both sides; with one met for sure
  // (22.12.2026) no lower (threat-trips.test.js).
  const input = { character, equipped, hp: 9999, areaId: 'mossy-boulders' };
  const estimated = faintChances({ ...input, avoidRare: true }, content)[240];
  let fainted = 0;
  for (let i = 0; i < 300; i++) if (simulateHunt({ ...input, avoidRare: true, name: 'Próba', minutes: 240, seed: `zagrożenie:${i}` }, content).result === 'fainted') fainted += 1;
  const simulated = fainted / 300;
  assert.ok(simulated > 0.03, `simulated ${simulated}`);
  assert.ok(Math.abs(estimated - simulated) < 0.1, `estimated ${estimated}, simulated ${simulated}`);
  assert.ok(faintChances(input, content)[240] >= estimated);
  assert.ok(['moderate', 'high', 'very-high'].includes(estimateThreat({ character, equipped, hp: 9999, areaId: 'mossy-boulders' }, content)[240]));

  // An inner region far above the character is hopeless, by sample fights too.
  const beginner = typicalCharacter('cleric', 1, content);
  assert.deepEqual(new Set(Object.values(estimateThreat({ ...beginner, hp: 9999, areaId: 'mossy-boulders' }, content))), new Set(['very-high']));

  // The first inner region stays safe for a character of its level.
  const warrior = typicalCharacter('warrior', 3, content);
  const safe = estimateThreat({ ...warrior, hp: 9999, areaId: 'windfalls-edge' }, content);
  assert.deepEqual(new Set(Object.values(safe)), new Set(['low']));
});

test('the threat estimate for one inner region stays well within the CPU budget', () => {
  // Characters alone below the levels of the place.
  const cases = [['shadow', 20], ['warrior', 15], ['mage', 26]].map(([classId, level]) => typicalCharacter(classId, level, content));
  for (const { character, equipped } of cases) faintChances({ character, equipped, hp: 9999, areaId: 'mossy-boulders' }, content);
  // The best of five rounds measures the warmed code, not the compiling or a
  // busy machine: the first round alone came close to the limit on an idle
  // computer and went over it on a slow GitHub runner. GitHub's runners, with
  // the other tests of a shard running beside it, measure the same code about
  // three times longer (6.1 and 6.7 ms in November 2026 for about 2 ms here).
  // Since 1429 B (2.12.2026) a character alone goes on the estimate's 100
  // explorations of 1, 2 and 4 hours too, as with companions: about 1450
  // fights for each of these estimates instead of 65, 38 ms instead of 2.5
  // here, so the limits are 100 ms here and 200 ms there, from 6 and 10.
  // Since 22.12.2026 those that meet the elite for sure are fought beside
  // those without, from where the two part, and the sample fights are gone:
  // about 1.4 times the work, so 140 and 300. Counted in the processor's
  // time, not the clock's: beside other programs the clock told 227 ms where
  // the work took about 95.
  // Since 23.12.2026 the Mag stands more of those fights: 305 ms there.
  const limit = process.env.CI ? 340 : 150;
  let best = Infinity;
  for (let round = 0; round < 5; round++) {
    const started = process.cpuUsage();
    for (const { character, equipped } of cases) faintChances({ character, equipped, hp: 9999, areaId: 'mossy-boulders' }, content);
    const { user, system } = process.cpuUsage(started);
    best = Math.min(best, (user + system) / 1000 / cases.length);
  }
  assert.ok(best < limit, `the average estimate took too long: ${best.toFixed(2)} ms (limit ${limit} ms)`);
});

describe('camp', () => {
  const campfire = content.buildingsById.campfire;

  test('each level costs more gold and resources and takes longer, from the first one on', () => {
    // Wood, stone and ore in the shares 45/30/25 (DECISIONS.md, 583 A).
    assert.deepEqual(upgradeCost(campfire, 1), { gold: 5, wood: 3 });
    assert.deepEqual(upgradeCost(campfire, 2), { gold: 10, wood: 5, stone: 3 });
    assert.deepEqual(Object.keys(upgradeCost(campfire, 4)), ['gold', 'wood', 'stone', 'iron-ore']);
    const minutes = Array.from({ length: campfire.maxLevel }, (_, i) => upgradeMinutes(campfire, i + 1));
    assert.deepEqual(minutes.slice(0, 4), [1, 2, 5, 11]);
    for (let i = 1; i < minutes.length; i++) assert.ok(minutes[i] > minutes[i - 1]);
    // The last level of Ognisko builds for most of a day.
    assert.ok(minutes.at(-1) > 16 * 60 && minutes.at(-1) < 24 * 60);
    // The crafting table sets up in a minute, but its next levels take
    // longer than the other buildings': 10 minutes, half an hour, a day at last.
    const table = content.buildingsById['craft-table'];
    const tableMinutes = Array.from({ length: table.maxLevel }, (_, i) => upgradeMinutes(table, i + 1));
    assert.deepEqual(tableMinutes.slice(0, 3), [1, 10, 30]);
    assert.equal(tableMinutes.at(-1), 24 * 60);
    for (let i = 1; i < tableMinutes.length; i++) assert.ok(tableMinutes[i] > tableMinutes[i - 1] && tableMinutes[i] >= minutes[i]);
    // The camp's own level is on no plot, costs gold alone and grows slowly:
    // 4 hours to level 2, from level 1, which the camp has from the start.
    const { camp } = content;
    assert.equal(campLevel({}, 0, content), 1);
    assert.equal(campLevel({ camp: { level: 3, startedAt: 0, endsAt: 10 } }, 5, content), 2);
    assert.deepEqual([upgradeCost(camp, 2), upgradeCost(camp, 3), upgradeCost(camp, 10)], [{ gold: 500 }, { gold: 1000 }, { gold: 128000 }]);
    assert.equal(buildMinutes(camp, 2, 1, content), 240);
    assert.equal(buildMinutes(camp, 3, 2, content), 480);
    assert.ok(!content.buildings.some((building) => building.id === camp.id));
    // Each camp level above the first makes the buildings build 10% faster.
    assert.deepEqual([1, 2, 10].map((level) => buildSpeed(level, content)), [0, 0.1, 0.9]);
    assert.equal(buildMinutes(campfire, 10, 1, content), minutes.at(-1));
    assert.equal(buildMinutes(campfire, 10, 10, content), Math.round(minutes.at(-1) / 1.9));
    assert.deepEqual([campEffectText(1, content), campEffectText(4, content)], ['Budowy w zwykłym tempie', 'Budowy szybsze o 30%']);
    for (const building of content.buildings) {
      // Every level needs more than gold: the resources come from explorations.
      assert.ok(Object.keys(upgradeCost(building, 1)).length >= 2, building.id);
      for (let level = 2; level <= building.maxLevel; level++) {
        const [cost, before] = [upgradeCost(building, level), upgradeCost(building, level - 1)];
        for (const [resource, amount] of Object.entries(before)) assert.ok(cost[resource] > amount, `${building.id} ${level} ${resource}`);
      }
    }
  });

  test('the queue: builds wait one after another, and the levels come after them', () => {
    const { camp } = content;
    const sawmill = content.buildingsById.sawmill;
    const stored = { sawmill: { level: 2, startedAt: 0, endsAt: 100 } };
    const queue = [
      { buildingId: 'camp', level: 2, startsAt: 100, endsAt: 500 },
      { buildingId: 'sawmill', level: 3, startsAt: 500, endsAt: 800 },
    ];
    assert.equal(content.camp.queue, 3);
    assert.deepEqual([buildsUnderWay(stored, queue, 50), buildsUnderWay(stored, [], 50), buildsUnderWay(stored, [], 150)], [3, 1, 0]);
    assert.deepEqual([queueEnd(stored, queue, 50), queueEnd(stored, [], 50), queueEnd(stored, [], 150)], [800, 100, 150]);
    // The level after everything under way and waiting: the Tartak's 2 under
    // way, then 3 waiting; the camp's 2 waiting; nothing yet for the mine.
    assert.deepEqual(
      [plannedLevel(sawmill, stored, queue), plannedLevel(sawmill, stored, []), plannedLevel(camp, stored, queue), plannedLevel(camp, stored, [])],
      [3, 2, 2, 1],
    );
    assert.equal(plannedLevel(content.buildingsById.mine, stored, queue), 0);
    assert.deepEqual(shiftQueue(queue, 60).map((entry) => [entry.startsAt, entry.endsAt]), [[40, 440], [440, 740]]);
  });

  test('a waiting build called off goes with the higher levels that need it, and the rest is laid out again', () => {
    const minute = 60000;
    const stored = { sawmill: { level: 1, startedAt: 0, endsAt: minute }, 'craft-table': { level: 1, startedAt: 0, endsAt: -1 } };
    const queue = [
      { buildingId: 'camp', level: 2, startsAt: minute, endsAt: 241 * minute },
      { buildingId: 'craft-table', level: 2, startsAt: 241 * minute, endsAt: 250 * minute },
      { buildingId: 'camp', level: 3, startsAt: 250 * minute, endsAt: 730 * minute },
    ];
    const { cancelled, kept } = cancelFromQueue(queue, 'camp', 2);
    assert.deepEqual(cancelled.map((entry) => entry.level), [2, 3]);
    // Without the camp's level 2 the table starts as the Tartak ends and
    // takes its full 10 minutes.
    assert.deepEqual(replanQueue(stored, kept, 0, content).map((entry) => [entry.buildingId, entry.startsAt, entry.endsAt]), [['craft-table', minute, 11 * minute]]);
    // Laid out as it was, nothing moves.
    assert.deepEqual(replanQueue(stored, queue, 0, content).map((entry) => [entry.startsAt, entry.endsAt]), queue.map((entry) => [entry.startsAt, entry.endsAt]));
  });

  test('an upgrade counts once it ends, and one runs at a time', () => {
    const stored = { campfire: { level: 2, startedAt: 1000, endsAt: 5000 } };
    assert.equal(buildingLevel(stored.campfire, 4999), 1);
    assert.equal(buildingLevel(stored.campfire, 5000), 2);
    assert.equal(buildingLevel(undefined, 5000), 0);
    assert.deepEqual(campLevels(stored, 4000, content), {
      sawmill: 0,
      quarry: 0,
      mine: 0,
      'midas-lake': 0,
      campfire: 1,
      'loot-shed': 0,
      'scrap-bench': 0,
      anvil: 0,
      'craft-table': 0,
      // The Osada's Kwatery count too: built only where the Osada is open.
      quarters: 0,
      // And the Warownia's, built only after the transformation.
      'training-yard': 0,
      armory: 0,
      'trophy-hall': 0,
      watchtower: 0,
      'system-altar': 0,
      greenhouse: 0,
      shrine: 0,
    });
    assert.equal(construction(stored, 4000).buildingId, 'campfire');
    assert.equal(construction(stored, 5000), null);
    assert.deepEqual(missingFor({ gold: 19, wood: 6 }, { gold: 20, wood: 2 }), [{ resource: 'wood', amount: 4 }]);
  });

  test('buildings speed up resting, enlarge the bag and raise the prices', () => {
    const levels = { campfire: 3, 'loot-shed': 2, 'scrap-bench': 5 };
    assert.ok(Math.abs(campBonus(levels, 'restSpeed', content) - 0.3) < 1e-9);
    assert.equal(bagCapacity(levels, content), content.balance.items.bagSlots + 10);
    assert.equal(bagCapacity({}, content), 30);
    assert.ok(Math.abs(campBonus(levels, 'sellPrice', content) - 0.5) < 1e-9);
    assert.equal(effectText(campfire, 3), 'Odpoczynek między wyprawami szybszy o 30%');
    assert.equal(effectText(content.buildingsById['loot-shed'], 2), 'Plecak większy o 10 miejsc');
    // The Stół rozbiórki names its exchange's rate at the level, on the build card and in "Teraz".
    assert.equal(effectText(content.buildingsById['craft-table'], 2, content), 'Najwyższa rzadkość: unikalna, przeróbka szybsza o 20%, wymiana zasobów 9 za 1');
    assert.equal(effectText(content.buildingsById['craft-table'], 10, content).endsWith(', wymiana zasobów 1 za 1'), true);
    const item = generateItem({ baseId: 'sword', level: 10, rarityId: 'common' }, createRng('price'), content);
    assert.equal(sellPrice(item, content, 0.5), Math.round(sellPrice(item, content) * 1.5));
  });

  test('an Ognisko finished during the rest speeds it up from then on', () => {
    const stored = { campfire: { level: 1, startedAt: 0, endsAt: 30 * 60000 } };
    const rest = restBonus(stored, 10 * 60000, 50 * 60000, content);
    assert.deepEqual(rest, { bonus: 0, change: { at: 30 * 60000, bonus: 0.1 } });
    // Far from full HP, so the cap does not hide the difference.
    const base = { hp: 0, since: 10 * 60000, now: 50 * 60000, maxHp: 100000, vitality: 0 };
    const plain = restedHp(base, content);
    const faster = restedHp({ ...base, ...rest }, content);
    // Half the time at the old pace, half 10% faster: 5% more in total.
    assert.ok(Math.abs(faster / plain - 1.05) < 0.01);
    assert.ok(Math.abs(regenPerMinute(100, 5, content, 0.1) / regenPerMinute(100, 5, content) - 1.1) < 1e-9);
    // Built before the rest started: the whole rest is faster.
    assert.deepEqual(restBonus(stored, 40 * 60000, 60 * 60000, content), { bonus: 0.1 });
  });

  test('a full bag sells the lowest rarity first, within it what the class cannot use, new finds before old ones', () => {
    const rng = createRng('bag');
    const make = (baseId, rarityId, level, id) => ({ ...generateItem({ baseId, level, rarityId }, rng, content), ...(id && { id }) });
    const bag = [make('sword', 'rare', 5, 1), make('staff', 'rare', 9, 2), make('sword', 'common', 3, 3)];
    const finds = [make('sword', 'common', 3), make('helmet', 'unique', 4)];
    // The two common swords go first, the new one before the old; the rare
    // staff a warrior cannot use stays, as nothing lesser is left only then.
    assert.deepEqual(bagOverflow([...bag, ...finds], 3, 'warrior', content), [3, 2]);
    assert.deepEqual(bagOverflow([...bag, ...finds], 2, 'warrior', content), [3, 2, 1]);
    assert.deepEqual(bagOverflow(bag, 3, 'warrior', content), []);
  });

  // A player's report, 19.11.2026: an archer's full bag sold a divine
  // armour of the Kleryk before every lesser item.
  test("a full bag keeps a divine item of another class while lesser items are left", () => {
    const rng = createRng('divine-cope');
    const make = (baseId, rarityId, level, id) => ({ ...generateItem({ baseId, level, rarityId }, rng, content), ...(id && { id }) });
    const cope = make('casimir-cope', 'divine', 227, 1);
    const bag = [cope, make('bow', 'rare', 180, 2), make('bow', 'epic', 180, 3)];
    const finds = [make('bow', 'legendary', 181)];
    assert.deepEqual(bagOverflow([...bag, ...finds], 3, 'archer', content), [1]);
    // Of two items of one rarity, the one the class cannot use goes first.
    const otherCope = make('casimir-cope', 'rare', 180, 4);
    assert.deepEqual(bagOverflow([otherCope, make('bow', 'rare', 180, 5)], 1, 'archer', content), [0]);
  });

  test("the Ognisko's fire spirit: cheaper pieces and more of them a day with each level, counted anew each Polish day", () => {
    assert.equal(fireTrade(0, content), null);
    assert.deepEqual(fireTrade(1, content), { unitGold: 10, perDay: 200, resources: ['wood', 'stone', 'iron-ore'] });
    // A piece costs 1 gold less every 2 levels, and a day takes 50 more
    // pieces every 2 levels.
    assert.deepEqual([2, 3, 4, 5, 9, 10].map((level) => [fireTrade(level, content).unitGold, fireTrade(level, content).perDay]), [
      [9, 200],
      [9, 250],
      [8, 250],
      [8, 300],
      [6, 400],
      [5, 400],
    ]);
    // 23:30 and 0:30 in Warsaw (an hour ahead of UTC in winter) are two days.
    const late = Date.UTC(2026, 10, 3, 22, 30);
    assert.deepEqual([fireDay(late, content), fireDay(late + 3600000, content)], ['2026-11-03', '2026-11-04']);
    const kept = { day: fireDay(late, content), units: 150 };
    assert.equal(fireUnitsMade(kept, late, content), 150);
    assert.equal(fireUnitsMade(kept, late + 3600000, content), 0);
    // 150 of 200 pieces traded today: 50 are left, in one trade or many.
    const block = (changes) => fireTradeBlock({ level: 1, gold: 500, made: 150, resource: 'wood', amount: 50, ...changes }, content)?.code ?? null;
    assert.equal(block({}), null);
    assert.equal(block({ amount: 1 }), null);
    assert.equal(block({ amount: 51 }), 'invalid_amount');
    assert.equal(block({ made: 200 }), 'no_trades');
    assert.equal(block({ made: 200, amount: 1 }), 'no_trades');
    assert.equal(block({ gold: 499 }), 'not_enough');
    assert.equal(block({ amount: 3, gold: 30 }), null);
    assert.equal(block({ amount: 3, gold: 29 }), 'not_enough');
    assert.equal(block({ resource: 'gold' }), 'invalid_resource');
    assert.equal(block({ level: 0 }), 'not_built');
    assert.deepEqual([undefined, 0, 2.5, '3'].map((amount) => block({ amount })), ['invalid_amount', 'invalid_amount', 'invalid_amount', 'invalid_amount']);
    // At level 10 a piece costs 5 gold.
    assert.equal(fireTradeBlock({ level: 10, gold: 15, made: 0, resource: 'stone', amount: 3 }, content), null);
    assert.equal(fireTradeBlock({ level: 10, gold: 14, made: 0, resource: 'stone', amount: 3 }, content).code, 'not_enough');
  });

  test("the Stół rozbiórki's exchange: ten pieces of a resource for one of another at level 1, one fewer with each level, one for one at 10", () => {
    assert.equal(resourceExchange(0, content), null);
    assert.deepEqual(resourceExchange(1, content), { rate: 10, resources: ['wood', 'stone', 'iron-ore'] });
    assert.deepEqual([2, 5, 9, 10].map((level) => resourceExchange(level, content).rate), [9, 6, 2, 1]);
    const block = (changes) => exchangeBlock({ level: 1, resources: { wood: 50, stone: 0 }, from: 'wood', to: 'stone', amount: 5, ...changes }, content)?.code ?? null;
    assert.equal(block({}), null);
    assert.equal(block({ amount: 6 }), 'not_enough');
    assert.equal(block({ level: 2, amount: 5 }), null);
    assert.equal(block({ level: 10, amount: 50 }), null);
    assert.equal(block({ level: 10, amount: 51 }), 'not_enough');
    assert.equal(block({ from: 'stone', to: 'wood', amount: 1 }), 'not_enough');
    assert.equal(block({ to: 'wood' }), 'invalid_resource');
    assert.equal(block({ to: 'gold' }), 'invalid_resource');
    assert.equal(block({ from: undefined }), 'invalid_resource');
    assert.equal(block({ level: 0 }), 'not_built');
    assert.deepEqual([undefined, 0, -1, 2.5, '3'].map((amount) => block({ amount })), Array(5).fill('invalid_amount'));
    assert.equal(exchangeBlock({ level: 1, resources: { wood: 49 }, from: 'wood', to: 'iron-ore', amount: 5 }, content).message, 'Brakuje zasobów: Drewno (potrzeba 50).');
  });

  test("the Skup złomu's dealer: rarer parts and lower prices with each level", () => {
    const offer = (level) => shopOffer(level, content).map(({ partId, price }) => `${partId} ${price}`);
    assert.deepEqual(shopOffer(0, content), []);
    assert.deepEqual(offer(1), ['scraps 40']);
    assert.deepEqual(offer(2), ['scraps 38', 'straps 75']);
    assert.deepEqual(offer(5), ['scraps 31', 'straps 62', 'fittings 125', 'shards 250']);
    assert.deepEqual(offer(10), ['scraps 23', 'straps 46', 'fittings 92', 'shards 183', 'amber 367', 'bloodstone 733', 'star-shard 1467']);
    assert.deepEqual(['common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'].map((rarity) => shopLevelFor(rarity, content)), [1, 2, 3, 5, 7, 9, 10]);
    const block = (changes) => shopBlock({ level: 2, gold: 750, partId: 'straps', count: 10, ...changes }, content)?.code ?? null;
    assert.equal(block({}), null);
    assert.equal(block({ gold: 749 }), 'not_enough');
    assert.equal(block({ partId: 'fittings' }), 'not_sold');
    assert.equal(block({ partId: 'constructor' }), 'invalid_part');
    assert.equal(block({ partId: { id: 'straps' } }), 'invalid_part');
    // Any whole number at once, as he still sells today and the gold allows
    // (#330): the data's counts are the quick buttons only.
    assert.equal(block({ count: 5 }), null);
    assert.equal(block({ count: 11 }), 'not_enough');
    assert.equal(block({ count: 21, gold: 100000 }), 'daily_limit');
    assert.deepEqual([0, -1, 2.5, '1', undefined, Number.MAX_SAFE_INTEGER + 1].map((count) => block({ count })), Array(6).fill('invalid_count'));
    assert.equal(block({ level: 0 }), 'not_built');
  });

  // The design's rule that selling pays less than buying: an item sold
  // instead of taken apart never buys back the parts it would give, at any
  // level of the Skup złomu (it raises what the dealer pays too).
  test('parts bought cost more than the items they come from fetch when sold', () => {
    const bench = content.buildingsById['scrap-bench'];
    for (let level = 1; level <= bench.maxLevel; level++) {
      const bonus = campBonus({ 'scrap-bench': level }, 'sellPrice', content);
      for (const { partId, price } of shopOffer(level, content)) {
        const rarityId = content.partsById[partId].rarity;
        for (let itemLevel = 1; itemLevel <= 510; itemLevel++) {
          const item = { level: itemLevel, rarity: rarityId };
          const { count } = salvageYield(item, content);
          assert.ok(price * count > sellPrice(item, content, bonus), `${partId} at level ${level}, item level ${itemLevel}`);
        }
      }
    }
  });
});

describe('production', () => {
  const sawmill = content.buildingsById.sawmill;
  const hour = 3600000;
  // The camp of a character of level 10, where the Tartak makes 10 an hour for
  // each of its levels (how that grows with the character: camp-yield.test.js).
  const own = [10, content];

  test('a store holds two hours of production for each level and then stops', () => {
    const first = { level: 1, startedAt: 0, endsAt: 0, collectedAt: 0 };
    assert.deepEqual(production(sawmill, first, hour / 2, ...own), { resource: 'wood', perHour: 10, capacity: 20, amount: 5, since: 0, fullAt: 2 * hour });
    assert.equal(production(sawmill, first, 5 * hour, ...own).amount, 20);
    assert.equal(effectText(sawmill, 1, content, { level: 10 }), 'Wytwarza 10 drewna na godzinę, magazyn na 2\u00a0h produkcji');
    const top = { level: 10, startedAt: 0, endsAt: 0, collectedAt: 0 };
    const store = production(sawmill, top, 30 * hour, ...own);
    assert.deepEqual([store.perHour, store.capacity, store.amount, store.fullAt], [100, 2000, 2000, 20 * hour]);
    assert.equal(effectText(sawmill, 10, content, { level: 10 }), 'Wytwarza 100 drewna na godzinę, magazyn na 20\u00a0h produkcji');
    assert.equal(production(content.buildingsById.campfire, first, hour, ...own), null);
    assert.equal(production(sawmill, undefined, hour, ...own), null);
  });

  test('nothing is made during an upgrade, and collecting keeps what is half made', () => {
    // An upgrade to level 2 running until 2 h: the store starts filling then.
    const upgrading = { level: 2, startedAt: hour, endsAt: 2 * hour, collectedAt: 2 * hour };
    assert.equal(production(sawmill, upgrading, 1.5 * hour, ...own).amount, 0);
    // 20 an hour: after 25 minutes 8 are made and a ninth is on its way.
    const store = { level: 2, startedAt: 0, endsAt: 0, collectedAt: 0 };
    const now = (25 / 60) * hour;
    const gathered = collect(sawmill, store, now, ...own);
    assert.deepEqual([gathered.resource, gathered.amount], ['wood', 8]);
    assert.equal(gathered.collectedAt, Math.round((8 / 20) * hour));
    // A full store stood still, so production starts again now.
    assert.equal(collect(sawmill, store, 10 * hour, ...own).collectedAt, 10 * hour);
    assert.equal(collect(sawmill, store, 1000, ...own), null);
  });

  // The Zbieracz Systemu (DECISIONS.md, „Zbieracz Systemu”).
  test('the Zbieracz Systemu takes the whole fills of a store, and the next one goes on filling', () => {
    // Level 3: 30 an hour, a store of 180, full in 6 hours.
    const store = { level: 3, startedAt: 0, endsAt: hour, collectedAt: hour };
    assert.equal(wholeFills(sawmill, store, hour + 6 * hour - 1, ...own), null);
    assert.deepEqual(wholeFills(sawmill, store, hour + 6 * hour, ...own), { resource: 'wood', amount: 180, collectedAt: 7 * hour });
    // Two and a half fills: two stores, and the half of the third stays in it.
    const later = wholeFills(sawmill, store, hour + 15 * hour, ...own);
    assert.deepEqual(later, { resource: 'wood', amount: 360, collectedAt: 13 * hour });
    assert.deepEqual(production(sawmill, { ...store, collectedAt: later.collectedAt }, 16 * hour, ...own).amount, 90);
    // The rest goes as "Zbierz" takes it, the unit on its way kept.
    assert.deepEqual(collectWithFills(sawmill, store, 16 * hour + 21 * 60000, ...own, null), { resource: 'wood', amount: 360 + 100, collectedAt: 13 * hour + Math.round((100 / 30) * hour) });
    assert.deepEqual(collectWithFills(sawmill, store, 2 * hour, ...own, null), collect(sawmill, store, 2 * hour, ...own));
    assert.equal(collectWithFills(sawmill, store, hour, ...own, null), null);
    // Integers all along, also over weeks at level 20 of the Warownia.
    const top = { level: 20, startedAt: 0, endsAt: 0, collectedAt: 0 };
    const weeks = wholeFills(sawmill, top, 3 * 7 * 24 * hour + 12345, ...own);
    assert.deepEqual(weeks, { resource: 'wood', amount: 12 * 8000, collectedAt: 12 * 40 * hour });
    // Gold of the Staw Midasa the same way.
    assert.equal(wholeFills(content.buildingsById['midas-lake'], store, 7 * hour, ...own).resource, 'gold');
    // Nothing while an upgrade keeps the building from producing, nor of a
    // building that makes nothing or does not stand.
    const upgrading = { level: 4, startedAt: 10 * hour, endsAt: 20 * hour, collectedAt: 20 * hour };
    assert.equal(wholeFills(sawmill, upgrading, 19 * hour, ...own), null);
    assert.equal(wholeFills(content.buildingsById.campfire, store, 30 * hour, ...own), null);
    assert.equal(wholeFills(sawmill, undefined, 30 * hour, ...own), null);
  });

  test('a store that stood full before the Zbieracz Systemu came gives one fill as he comes, and fills again from then', () => {
    const store = { level: 3, startedAt: 0, endsAt: 0, collectedAt: 0 };
    // Full at 6 h, standing until the Zbieracz comes at 50 h: one store then,
    // and from then on a store every 6 hours.
    assert.deepEqual(wholeFills(sawmill, store, 50 * hour, ...own, 50 * hour), { resource: 'wood', amount: 180, collectedAt: 50 * hour });
    assert.deepEqual(wholeFills(sawmill, store, 63 * hour, ...own, 50 * hour), { resource: 'wood', amount: 3 * 180, collectedAt: 62 * hour });
    // A store not full yet as he comes fills on as it was.
    assert.deepEqual(wholeFills(sawmill, store, 13 * hour, ...own, 4 * hour), { resource: 'wood', amount: 360, collectedAt: 12 * hour });
    // Nothing before he comes.
    assert.equal(wholeFills(sawmill, store, 40 * hour, ...own, 50 * hour), null);
    // A build that begins takes the fills and the rest along.
    assert.deepEqual(collectWithFills(sawmill, store, 53 * hour, ...own, 50 * hour), { resource: 'wood', amount: 180 + 90, collectedAt: 53 * hour });
  });

  test('the Zbieracz Systemu collects as it goes (753 A): all made by now, at most once a minute, a whole fill at once', () => {
    const minute = 60000;
    // Level 3: 30 an hour, a unit every 120 seconds, full in 6 hours.
    const store = { level: 3, startedAt: 0, endsAt: hour, collectedAt: hour };
    // Two and a half hours: 75 units, the store empty after, the unit on its way kept.
    const taken = collectorTakes(sawmill, store, 3.5 * hour + 100000, ...own, null, minute);
    assert.deepEqual(taken, { resource: 'wood', amount: 75, collectedAt: 3.5 * hour });
    assert.equal(production(sawmill, { ...store, collectedAt: taken.collectedAt }, 3.5 * hour + 100000, ...own).amount, 0);
    // Whole fills and the rest at once, as collectWithFills.
    assert.deepEqual(collectorTakes(sawmill, store, 16 * hour + 20 * minute, ...own, null, minute), collectWithFills(sawmill, store, 16 * hour + 20 * minute, ...own, null));
    // Nothing before a whole unit, nor before the minute since the store started filling.
    assert.equal(collectorTakes(sawmill, store, hour + 119000, ...own, null, minute), null);
    const gold = content.buildingsById['midas-lake'];
    const lake = { level: 20, startedAt: 0, endsAt: 0, collectedAt: 0 };
    assert.ok(production(gold, lake, 59000, ...own).amount >= 1);
    assert.equal(collectorTakes(gold, lake, 59000, ...own, null, minute), null);
    assert.equal(collectorTakes(gold, lake, minute, ...own, null, minute).resource, 'gold');
    // A store that stood full before he came: one fill as he comes, then as it goes.
    const stood = { level: 3, startedAt: 0, endsAt: 0, collectedAt: 0 };
    assert.deepEqual(collectorTakes(sawmill, stood, 50 * hour, ...own, 50 * hour, minute), { resource: 'wood', amount: 180, collectedAt: 50 * hour });
    assert.deepEqual(collectorTakes(sawmill, { ...stood, collectedAt: 50 * hour }, 51 * hour, ...own, 50 * hour, minute), { resource: 'wood', amount: 30, collectedAt: 51 * hour });
    // Nothing while an upgrade keeps the building from producing.
    assert.equal(collectorTakes(sawmill, { level: 4, startedAt: 10 * hour, endsAt: 20 * hour, collectedAt: 20 * hour }, 19 * hour, ...own, null, minute), null);
  });
});

describe('resources', () => {
  test('explorations find resources of the region, instead of most empty finds', () => {
    const character = newCharacter('warrior', { level: 10, classLevel: 11 });
    const totals = {};
    let empty = 0;
    let finds = 0;
    for (let i = 0; i < 40; i++) {
      const hunt = simulateHunt(
        { character, equipped: kit('warrior'), hp: 9999, name: 'Mira', areaId: 'fox-ravines', minutes: 240, seed: `res:${i}` },
        content,
      );
      for (const [id, amount] of Object.entries(hunt.resources)) totals[id] = (totals[id] ?? 0) + amount;
      for (const entry of hunt.entries.filter((candidate) => candidate.type === 'find')) {
        finds += 1;
        if (content.texts.findNothing.includes(entry.text)) empty += 1;
      }
    }
    assert.deepEqual(Object.keys(totals).sort(), ['iron-ore', 'stone', 'wood']);
    // Wiatrołomy: more wood than stone, more stone than ore.
    assert.ok(totals.wood > totals.stone && totals.stone > totals['iron-ore']);
    assert.ok(empty / finds < 0.12, `${empty} of ${finds} empty`);
    const report = huntReport(
      {
        hunt: simulateHunt({ character, equipped: kit('warrior'), hp: 9999, name: 'Mira', areaId: 'fox-ravines', minutes: 240, seed: 'res:0' }, content),
        applied: { penalty: 0, level: 10, classLevel: 11, messages: [] },
        character,
        areaId: 'fox-ravines',
        startedAt: 0,
        endsAt: 1,
      },
      content,
    );
    assert.equal(typeof report.summary.resources, 'object');
  });

  test('a rare find is a shard of time, worth Time Points', () => {
    const character = newCharacter('warrior', { level: 10, classLevel: 11 });
    let shards = 0;
    let points = 0;
    let finds = 0;
    for (let i = 0; i < 40; i++) {
      const hunt = simulateHunt(
        { character, equipped: kit('warrior'), hp: 9999, name: 'Mira', areaId: 'fox-ravines', minutes: 240, seed: `time:${i}` },
        content,
      );
      const found = hunt.entries.filter((entry) => entry.type === 'find');
      finds += found.length;
      shards += found.filter((entry) => entry.text.includes('odłamek czasu')).length;
      points += hunt.timePoints;
    }
    assert.equal(points, shards * content.balance.timePoints.find);
    // About one find in twenty (data/balance.json: findOutcomes.time).
    assert.ok(shards > 0 && shards / finds < 0.1, `${shards} of ${finds}`);
  });

  test('a resource find is a bundle split by the region weights, at least one unit', () => {
    const windfalls = content.areasById['windfalls-edge'];
    assert.deepEqual(resourceBundle(windfalls, 10), [['wood', 5], ['stone', 3], ['iron-ore', 2]]);
    assert.deepEqual(resourceBundle(windfalls, 0.6), [['wood', 1]]);
    assert.deepEqual(resourceBundle(content.areasById['mossy-boulders'], 20), [['wood', 6], ['stone', 10], ['iron-ore', 4]]);
  });

  test('on the way the character gathers a steady bundle for the time explored', () => {
    const character = newCharacter('warrior', { level: 3, classLevel: 3 });
    // Skraj Wiatrołomów (levels 1–5, middle 3): 2 × 3 = 6 units an hour.
    const hunt = simulateHunt({ character, equipped: kit('warrior'), hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes: 60, seed: 'gather' }, content);
    const gathered = hunt.entries.filter((entry) => entry.type === 'gather');
    assert.equal(gathered.length, 1);
    assert.equal(gathered[0].t, 60 * 60000);
    assert.match(gathered[0].text, /drewno \+3, kamień \+2, ruda żelaza \+1/);
    assert.ok(hunt.resources.wood >= 3 && hunt.resources.stone >= 2 && hunt.resources['iron-ore'] >= 1);
    // A minute is too short to gather anything.
    const short = simulateHunt({ character, equipped: kit('warrior'), hp: 9999, name: 'Mira', areaId: 'windfalls-edge', minutes: 1, seed: 'gather' }, content);
    assert.equal(short.entries.filter((entry) => entry.type === 'gather').length, 0);
  });
});

describe("an armour item's own Odporność na magię (#203)", () => {
  // The author, 9.12.2026: „Może niech też przedmioty dają bazową odporność
  // na magię - trochę tak jak Pancerz na obrażenia fizyczne?”. A share of
  // the item's Pancerz by the family of its base; since 0.7.23 about as much
  // as the Pancerz (1686 A, 11.12.2026).
  const piece = (base, slot, armor) => ({ base, slot, level: 10, rarity: 'common', affixes: [], armor });

  test('a szata and a komża give 120% of their Pancerz, the lighter pieces as much as it, a kolczuga, a hełm and a tarcza 80%, rounded (1686 A)', () => {
    assert.deepEqual(content.balance.items.resistShare, { robe: 1.2, surplice: 1.2, tunic: 1, hood: 1, cowl: 1, gloves: 1, boots: 1, chainmail: 0.8, helmet: 0.8, shield: 0.8 });
    assert.equal(baseResist(piece('robe', 'chest', 100), content), 120);
    assert.equal(baseResist(piece('surplice', 'chest', 100), content), 120);
    assert.equal(baseResist(piece('tunic', 'chest', 100), content), 100);
    assert.equal(baseResist(piece('hood', 'head', 100), content), 100);
    assert.equal(baseResist(piece('gloves', 'hands', 100), content), 100);
    assert.equal(baseResist(piece('chainmail', 'chest', 100), content), 80);
    assert.equal(baseResist(piece('shield', 'offhand', 100), content), 80);
    assert.equal(baseResist(piece('helmet', 'head', 3), content), 2);
    // A weapon or a piece without Pancerz gives none.
    assert.equal(baseResist({ base: 'sword', slot: 'weapon', level: 10, rarity: 'common', affixes: [], damage: { min: 5, max: 8 } }, content), 0);
    assert.equal(baseResist(piece('robe', 'chest', 0), content), 0);
  });

  test('it counts in the character\'s Odporność na magię, beside the affixes, and grows with the Kowadło as the Pancerz does', () => {
    const character = newCharacter('mage');
    const robe = piece('robe', 'chest', 40);
    const warded = { ...robe, affixes: [{ kind: 'suffix', stat: 'resist.magic', value: 7 }] };
    const bare = computeStats(character, [], content).bonuses.magicResist;
    assert.equal(computeStats(character, [robe], content).bonuses.magicResist - bare, 48);
    assert.equal(computeStats(character, [warded], content).bonuses.magicResist - bare, 55);
    const upgraded = upgradedItem({ ...robe, upgrade: 5 }, content);
    assert.ok(upgraded.armor > robe.armor);
    assert.equal(computeStats(character, [{ ...robe, upgrade: 5 }], content).bonuses.magicResist - bare, Math.round(upgraded.armor * 1.2));
  });
});

describe('upgrades', () => {
  const sword = { base: 'sword', slot: 'weapon', level: 20, rarity: 'rare', element: undefined, affixes: [{ id: 'bear', kind: 'prefix', stat: 'strength', value: 10 }], damage: { min: 30, max: 45 } };
  const mail = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15 };
  // Scripted rolls: the next value in turn for each chance() call.
  const rolls = (...values) => ({ chance: (probability) => values.shift() < probability });

  test('each level of upgrade adds 6% of every base number, rounded, and at least 1 to the damage or the armor', () => {
    assert.equal(upgradedItem(sword, content), sword);
    const plus5 = upgradedItem({ ...sword, upgrade: 5 }, content);
    assert.deepEqual(plus5.damage, { min: 39, max: 59 });
    assert.equal(plus5.affixes[0].value, 13);
    // 6% of 15 is less than 1 a level, so +10 gives 10.
    assert.equal(upgradedItem({ ...mail, upgrade: 10 }, content).armor, 25);
    // The card shows the upgraded numbers; the stored item keeps its own.
    // Its magic resistance (#203) grows with the upgraded armour: 80% of it
    // for a chainmail since 0.7.23 (1686 A).
    assert.deepEqual(itemProperties({ ...mail, upgrade: 10 }, content), ['Pancerz: +25', 'Odporność na magię: +20']);
    assert.equal(mail.armor, 15);
    // Small numbers grow too: a first-level sword gains on each level.
    const knife = { ...sword, level: 1, affixes: [], damage: { min: 2, max: 4 } };
    assert.deepEqual(upgradedItem({ ...knife, upgrade: 1 }, content).damage, { min: 3, max: 5 });
    // The author: a talisman's upgrade gives at least +1 Pancerz a level; its
    // Witalność +2 stays until 6% of it rounds up.
    const talisman = { base: 'talisman', slot: 'talisman', level: 1, rarity: 'common', affixes: [], implicit: { stat: 'vitality', value: 2 } };
    assert.deepEqual(itemProperties({ ...talisman, upgrade: 2 }, content), ['Witalność: +2', 'Pancerz: +2']);
    assert.equal(upgradedItem(talisman, content).armor, undefined);
  });

  test('worn upgraded items count with their upgraded numbers', () => {
    const character = { classId: 'warrior', classLevel: 1, level: 1, points: {} };
    const plain = computeStats(character, [mail, sword], content);
    const upgraded = computeStats(character, [{ ...mail, upgrade: 10 }, { ...sword, upgrade: 10 }], content);
    assert.equal(upgraded.bonuses.armor - plain.bonuses.armor, 10);
    assert.equal(upgraded.sources.strength.equipment - plain.sources.strength.equipment, 6);
  });

  test('the price grows with the item level, its rarity and each level of upgrade', () => {
    assert.deepEqual(itemUpgradeCost(mail, 1, content), { gold: 8, 'iron-ore': 2 });
    assert.deepEqual(itemUpgradeCost(mail, 2, content), { gold: 12, 'iron-ore': 3 });
    assert.deepEqual(itemUpgradeCost(mail, 10, content), { gold: 515, 'iron-ore': 120 });
    const common = itemUpgradeCost({ ...sword, rarity: 'common' }, 3, content);
    const rare = itemUpgradeCost(sword, 3, content);
    assert.ok(rare.gold > common.gold && rare['iron-ore'] > common['iron-ore']);
  });

  test('the scrapper adds half the gold the upgrades cost, without the camp bonus on that half', () => {
    // A common level-1 Talizman sells for 1 gold, and +1 and +2 cost 2 gold each.
    const talisman = { base: 'talisman', slot: 'talisman', level: 1, rarity: 'common', affixes: [], implicit: { stat: 'vitality', value: 2 } };
    assert.equal(sellPrice(talisman, content), 1);
    assert.equal(sellPrice({ ...talisman, upgrade: 2 }, content), 3);
    // The Kolczuga's +1 and +2 cost 8 and 12 gold: 10 more, with a Skup złomu or without.
    assert.equal(sellPrice({ ...mail, upgrade: 2 }, content), sellPrice(mail, content) + 10);
    assert.equal(sellPrice({ ...mail, upgrade: 2 }, content, 1), sellPrice(mail, content, 1) + 10);
    // Never more than the upgrades cost, even with the best Skup złomu.
    for (let level = 1; level <= 10; level += 1) {
      let spent = 0;
      for (let target = 1; target <= level; target += 1) spent += itemUpgradeCost(sword, target, content).gold;
      assert.ok(sellPrice({ ...sword, upgrade: level }, content, 1) - sellPrice(sword, content, 1) < spent);
    }
  });

  test('the chance falls from 95% to 35% (340 A), and from +7 a failure may break the item', () => {
    assert.deepEqual([1, 2, 5, 7, 8, 9, 10].map((target) => upgradeChance(target, content)), [0.95, 0.9, 0.65, 0.5, 0.45, 0.4, 0.35]);
    assert.deepEqual([0, 6, 7, 9].map((level) => breakChance(level, content)), [0, 0, 0.1, 0.1]);
  });

  test('a roll succeeds, fails a level, or from +7 breaks the item', () => {
    assert.deepEqual(rollUpgrade({ ...mail, upgrade: 2 }, rolls(0.5), content), { result: 'success', upgrade: 3 });
    assert.deepEqual(rollUpgrade({ ...mail, upgrade: 2 }, rolls(0.99, 0), content), { result: 'failure', upgrade: 1 });
    // At +0 a failure costs only the payment.
    assert.deepEqual(rollUpgrade(mail, rolls(0.99, 0), content), { result: 'failure', upgrade: 0 });
    assert.deepEqual(rollUpgrade({ ...mail, upgrade: 7 }, rolls(0.99, 0.05), content), { result: 'broken', upgrade: 7 });
    assert.deepEqual(rollUpgrade({ ...mail, upgrade: 7 }, rolls(0.99, 0.5), content), { result: 'failure', upgrade: 6 });
    // On real random numbers: at +8, about 40% success and 6% broken.
    const rng = createRng('anvil');
    const counts = { success: 0, failure: 0, broken: 0 };
    for (let i = 0; i < 20000; i++) counts[rollUpgrade({ ...mail, upgrade: 8 }, rng, content).result]++;
    assert.ok(Math.abs(counts.success / 20000 - 0.4) < 0.02, JSON.stringify(counts));
    assert.ok(Math.abs(counts.broken / 20000 - 0.06) < 0.015, JSON.stringify(counts));
  });

  test('the Kowadło allows as many levels as its own level, up to +10', () => {
    assert.equal(upgradeView(mail, 0, content).next, null);
    const view = upgradeView({ ...mail, upgrade: 2 }, 3, content);
    assert.deepEqual([view.level, view.cap, view.max, view.next.level], [2, 3, 10, 3]);
    assert.deepEqual(view.next.properties, ['Pancerz: +18', 'Odporność na magię: +14']);
    assert.equal(upgradeView({ ...mail, upgrade: 3 }, 3, content).next, null);
    assert.equal(upgradeView({ ...mail, upgrade: 10 }, 10, content).next, null);
    assert.equal(campBonus({ anvil: 4 }, 'upgradeCap', content), 4);
  });

  test('the materials of one rarity: since #295 the one stack of the universal material in it (481 B added up the creatures\' own)', () => {
    const need = { rarity: 'unique', count: 2 };
    // Other rarities and keys the data does not know never count.
    const held = { 'material:unique': 7, 'material:common': 50, 'bogus:unique': 9, 'material:epic': 9 };
    assert.deepEqual(stacksOfRarity(held, 'unique', content), [['material:unique', 7]]);
    assert.equal(heldOfRarity(held, 'unique', content), 7);
    assert.deepEqual(piecesOfRarity(held, need, content), { 'material:unique': 2 });
    assert.deepEqual(piecesOfRarity(held, { rarity: 'unique', count: 7 }, content), { 'material:unique': 7 });
    // Too few: nothing is taken.
    assert.equal(piecesOfRarity(held, { rarity: 'unique', count: 8 }, content), null);
    assert.equal(piecesOfRarity({}, need, content), null);
    assert.equal(piecesOfRarity({ 'material:unique': 1, 'material:rare': 5 }, need, content), null);
    // The page's view: all held, and the pieces with their names, or null.
    assert.deepEqual(rarityNeedView({ 'material:unique': 2 }, need, content), {
      rarity: 'unique',
      count: 2,
      have: 2,
      takes: [{ key: 'material:unique', materialId: 'material', label: 'materiał unikalny', count: 2 }],
    });
    assert.deepEqual(rarityNeedView({ 'material:unique': 1 }, need, content), { rarity: 'unique', count: 2, have: 1, takes: null });
  });

  test('from +5 on the card shows the materials an upgrade takes, from all those of the item\'s rarity', () => {
    const stock = { 'material:common': 2, 'material:rare': 9 };
    assert.equal(upgradeView({ ...mail, upgrade: 3 }, 10, content, stock).next.materials, null);
    assert.deepEqual(upgradeView({ ...mail, upgrade: 4 }, 10, content).next.materials, { rarity: 'common', count: 1 });
    assert.deepEqual(upgradeView({ ...mail, upgrade: 5 }, 10, content, stock).next.materials, {
      rarity: 'common',
      count: 2,
      have: 2,
      takes: [{ key: 'material:common', materialId: 'material', label: 'materiał pospolity', count: 2 }],
    });
    assert.deepEqual(upgradeView({ ...mail, upgrade: 6 }, 10, content, stock).next.materials, { rarity: 'common', count: 3, have: 2, takes: null });
    assert.equal(upgradeMaterials({ ...mail, upgrade: 9 }, 10, content).count, 6);
  });

  test('a full bag sells upgraded items last', () => {
    const plain = { ...mail, id: 1, rarity: 'rare' };
    const upgraded = { ...mail, id: 2, upgrade: 3 };
    assert.deepEqual(bagOverflow([upgraded, plain], 1, 'warrior', content), [1]);
  });
});


describe('champions', () => {
  // The game without the harder explorations from the 10th level
  // (balance.challenge): these tests are about the champion and the elite.
  const content = calm;
  const geared = (classId, level) => typicalCharacter(classId, level, content);
  // The same game in which every fight of a champion's inner region meets the champion.
  const always = (rewards = {}) => ({
    ...content,
    balance: {
      ...content.balance,
      hunt: { ...content.balance.hunt, championChancePerFight: 100 },
      rewards: { ...content.balance.rewards, ...rewards },
    },
  });

  test('the champion lives in the last inner region, two levels above it, and is listed last', () => {
    const thicket = content.areasById['boar-thicket'];
    assert.deepEqual(championEncounter(thicket, content), { elite: false, champion: true, members: [{ monsterId: 'tusker', level: 27 }] });
    const dangers = areaDangers(thicket, content);
    assert.deepEqual(dangers.at(-1), { monsterId: 'tusker', minLevel: 27, maxLevel: 27, elite: false, champion: true });
    assert.deepEqual(dangers.find((danger) => danger.elite), { monsterId: 'planetnik', minLevel: 26, maxLevel: 26, elite: true, champion: false });
    assert.ok(!areaDangers(content.areasById['viper-heaps'], content).some((danger) => danger.champion));
    // The rarest meeting of all: less often than the elite.
    const pace = explorationPace(60, content);
    const longer = Object.fromEntries(content.balance.hunt.rareLengthFactorByMinutes)[60];
    assert.equal(pace.championChance, content.balance.hunt.championChancePerFight * pace.timeFactor * longer);
    assert.ok(pace.championChance < pace.eliteChance);
  });

  test('a beaten champion pays five times the XP and gold, leaves its material almost always and sometimes an epic item', () => {
    const tusker = content.monstersById.tusker;
    assert.equal(monsterXp(tusker, 27, content), monsterXp({ ...tusker, champion: false }, 27, content) * 5);
    // One piece at most, whatever share of the time the fight stands for.
    const rng = createRng('kły');
    let pieces = 0;
    for (let i = 0; i < 2000; i++) {
      const found = Object.values(materialDrops('tusker', 27, 4, rng, content)).reduce((sum, count) => sum + count, 0);
      assert.ok(found <= 1);
      pieces += found;
    }
    assert.ok(Math.abs(pieces / 2000 - 0.9) < 0.03, pieces);
    // Every fight in Dzicza Głusza is the champion here; a strong character beats it.
    const game = always({ championItemChance: 1 });
    const hero = geared('warrior', 45);
    const hunt = simulateHunt({ ...hero, hp: 99999, name: 'Mira', areaId: 'boar-thicket', minutes: 60, seed: 'odyniec' }, game);
    assert.ok(hunt.fights.length > 0 && hunt.fights.every((fight) => fight.champion && fight.won === true));
    for (const fight of hunt.fights) {
      assert.deepEqual(fight.enemies.map((enemy) => [enemy.monsterId, enemy.level]), [['tusker', 27]]);
      assert.equal(fight.chests.length, 1);
      assert.equal(hunt.items[fight.chests[0]].rarity, 'epic');
      // Since #295 its trophy is the universal material, in its species
      // rarity or a rarer one.
      const at = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
      for (const key of Object.keys(fight.materials)) assert.ok(key.startsWith('material:') && at(key.split(':')[1]) >= at(content.materialsByMonster.tusker.rarity), key);
    }
    assert.ok(hunt.entries.some((entry) => /czempion/i.test(entry.text)));
    // The report marks the champion's fights for their chip.
    const report = huntReport(
      { hunt, applied: { penalty: 0, level: 45, classLevel: 45, messages: [] }, character: hero.character, areaId: 'boar-thicket', startedAt: 0, endsAt: 1 },
      game,
    );
    assert.ok(report.fights.every((fight) => fight.champion === true && fight.elite === false));
  });

  test('higher champions bring rarer items, mostly epic at every level (0.5.89)', () => {
    const rng = createRng('skrzynie');
    const draws = (level) => Array.from({ length: 2000 }, () => championItemRarity(level, rng, content));
    const rarities = (level) => new Set(draws(level));
    assert.deepEqual([...rarities(27)], ['epic']);
    assert.deepEqual([...rarities(52)].sort(), ['epic', 'legendary']);
    assert.deepEqual([...rarities(450)].sort(), ['divine', 'epic', 'legendary', 'mythic']);
    // The share of the rarer ones grows with the level, but stays under
    // half (until 1.12.2026 none epic from level 200 on).
    const rarer = (level) => draws(level).filter((id) => id !== 'epic').length / 2000;
    const shares = [52, 120, 250, 450].map(rarer);
    assert.deepEqual(shares, [...shares].sort((a, b) => a - b));
    assert.ok(shares.at(-1) < 0.5, `${shares}`);
  });

  test('losing to the champion of a safe region is a lucky escape, elsewhere a faint', () => {
    const game = always();
    const weak = geared('mage', 12);
    const windfalls = simulateHunt({ ...weak, hp: 99999, name: 'Mira', areaId: 'boar-thicket', minutes: 30, seed: 'ucieczka' }, game);
    assert.equal(windfalls.result, 'escaped');
    const glade = simulateHunt({ ...weak, hp: 99999, name: 'Mira', areaId: 'glade-heart', minutes: 30, seed: 'omdlenie' }, game);
    assert.equal(glade.result, 'fainted');
    assert.deepEqual(glade.fights[0].enemies.map((enemy) => enemy.monsterId), ['basilisk']);
  });

  test('the threat estimate counts the elite and the champion met for sure, but where a lost fight with them is a retreat', () => {
    // In the safe Dzicza Głusza a lost fight with either ends the
    // exploration without a defeat: the chance is that of the other fights,
    // however often they come.
    const input = { ...geared('mage', 24), hp: 99999, areaId: 'boar-thicket' };
    assert.deepEqual(faintChances(input, always()), faintChances(input, content));
    assert.deepEqual(faintChances({ ...input, avoidRare: true }, content), faintChances(input, content));
    // A mage below the place's levels: since the weaker creatures
    // (24.11.2026) one of its own levels hardly ever faints there.
    const glade = { ...geared('mage', 32), hp: 99999, areaId: 'glade-heart' };
    assert.ok(faintChances(glade, content)[60] > faintChances({ ...glade, avoidRare: true }, content)[60]);
    // Met in every fight, more of them than the one for sure.
    assert.ok(faintChances(glade, always())[60] >= faintChances(glade, content)[60]);
  });

  test('an exploration that avoids them meets neither the elite nor the champion, and its threat counts neither', () => {
    // Every fight would meet the champion or the elite here.
    const game = always();
    game.balance.hunt = { ...game.balance.hunt, eliteChancePerFight: 100 };
    const hero = geared('warrior', 49);
    for (const areaId of ['boar-thicket', 'glade-heart', 'mossy-boulders']) {
      const meets = simulateHunt({ ...hero, hp: 99999, name: 'Mira', areaId, minutes: 60, seed: `unik:${areaId}` }, game);
      assert.ok(meets.fights.every((fight) => fight.elite || fight.champion), areaId);
      const avoids = simulateHunt({ ...hero, hp: 99999, name: 'Mira', areaId, minutes: 60, seed: `unik:${areaId}`, avoidRare: true }, game);
      assert.ok(avoids.fights.length > 0 && avoids.fights.every((fight) => !fight.elite && !fight.champion), areaId);
    }
    // Avoided, the threat is the same however often they come, as neither is
    // met; else it is higher (a mage below the place's levels, as above).
    const glade = { ...geared('mage', 32), hp: 99999, areaId: 'glade-heart' };
    const avoided = faintChances({ ...glade, avoidRare: true }, game);
    assert.deepEqual(avoided, faintChances({ ...glade, avoidRare: true }, content));
    assert.ok(avoided[60] < faintChances(glade, game)[60]);
  });

  test('avoiding them never shows a higher threat, nor seeking them a lower one', () => {
    for (const hero of [{ ...geared('archer', 14), areaId: 'boar-thicket' }, { ...geared('warrior', 49), areaId: 'glade-heart' }]) {
      const plain = faintChances({ ...hero, hp: 99999 }, content);
      const avoiding = faintChances({ ...hero, hp: 99999, avoidRare: true }, content);
      for (const minutes of Object.keys(plain)) assert.ok(avoiding[minutes] <= plain[minutes], `${hero.areaId}, ${minutes} min: ${avoiding[minutes]} / ${plain[minutes]}`);
    }
  });

  test('an exploration that seeks them meets the elite and the champion twice as often, and its threat counts them so', () => {
    const pace = explorationPace(240, content);
    const sought = withRareOdds(pace, { seekRare: true }, content);
    assert.equal(sought.eliteChance, pace.eliteChance * 2);
    assert.equal(sought.championChance, pace.championChance * 2);
    assert.deepEqual(withRareOdds(pace, { avoidRare: true }, content), { ...pace, eliteChance: 0, championChance: 0 });
    assert.equal(withRareOdds(pace, {}, content), pace);
    // Over many explorations of Serce Uroczyska, about twice as large a share
    // of fights with the elite or the champion (a lost one ends the
    // exploration, so the share, not the count).
    const hero = geared('warrior', 49);
    const rareShare = (seekRare) => {
      let rare = 0;
      let all = 0;
      for (let i = 0; i < 2000; i++) {
        const hunt = simulateHunt({ ...hero, hp: 99999, name: 'Mira', areaId: 'glade-heart', minutes: 240, seed: `trop:${i}`, seekRare }, content);
        rare += hunt.fights.filter((fight) => fight.elite || fight.champion).length;
        all += hunt.fights.length;
      }
      return rare / all;
    };
    const plain = rareShare(false);
    const seeking = rareShare(true);
    assert.ok(seeking > plain * 1.7 && seeking < plain * 2.3, `${seeking} vs ${plain}`);
    // Outside a safe region more of them make fainting no less likely (a mage
    // below the place's levels, as above, who meets one for sure anyway).
    const glade = { ...geared('mage', 40), hp: 99999, areaId: 'glade-heart' };
    assert.ok(faintChances({ ...glade, seekRare: true }, content)[240] >= faintChances(glade, content)[240]);
  });

  test('in a place too easy for the character, the elite and the champion it has not met come far more often, until met', () => {
    // Dzicza Głusza (21–25): the Płanetnik and the Odyniec.
    const area = content.areasById['boar-thicket'];
    assert.deepEqual([easyPlace(28, area, content), easyPlace(29, area, content)], [false, true]);
    assert.equal(rareCatchUp(28, area, [], content), null);
    assert.deepEqual(rareCatchUp(29, area, [], content), { elite: true, champion: true });
    assert.deepEqual(rareCatchUp(29, area, ['tusker'], content), { elite: true, champion: false });
    assert.equal(rareCatchUp(29, area, ['planetnik', 'tusker'], content), null);
    assert.equal(rareCatchUp(29, area, null, content), null);
    const pace = explorationPace(30, content);
    const caught = withRareOdds(pace, { catchUp: { elite: true, champion: false } }, content);
    assert.equal(caught.eliteChance, content.balance.hunt.rareCatchUpChance);
    assert.equal(caught.championChance, pace.championChance);
    assert.deepEqual(withRareOdds(pace, { avoidRare: true, catchUp: { elite: true, champion: true } }, content), { ...pace, eliteChance: 0, championChance: 0 });
    // A warrior of level 20 in Skraj Wiatrołomów (1–5) that has not met its
    // Błędnica meets it on almost every exploration, once; one that has
    // met it, avoids the elites or whose met creatures are not known,
    // seldom or never.
    const hero = geared('warrior', 20);
    const elites = (options) => {
      const counts = [];
      for (let i = 0; i < 200; i++) {
        const hunt = simulateHunt({ ...hero, hp: 99999, name: 'Mira', areaId: 'windfalls-edge', minutes: 30, seed: `blednica:${i}`, ...options }, content);
        counts.push(hunt.fights.filter((fight) => fight.elite).length);
      }
      return { some: counts.filter((count) => count > 0).length, more: counts.filter((count) => count > 1).length };
    };
    const unmet = elites({ met: [] });
    assert.ok(unmet.some > 160 && unmet.more < 10, JSON.stringify(unmet));
    for (const options of [{ met: ['wisp'] }, { met: [], avoidRare: true }, {}]) {
      assert.ok(elites(options).some < 20, JSON.stringify(options));
    }
    // In its own place the odds are as usual.
    assert.equal(rareCatchUp(20, content.areasById['viper-heaps'], [], content), null);
  });
});

describe('materials and chests', () => {
  const geared = (classId, level) => typicalCharacter(classId, level, content);

  test('beaten creatures leave the material of their rarity or a rarer one, and items come only in chests', () => {
    const character = geared('warrior', 13);
    const at = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
    for (let i = 0; i < 20; i++) {
      const hunt = simulateHunt({ ...character, hp: 99999, name: 'Mira', areaId: 'raven-hollows', minutes: 60, seed: `materiały:${i}` }, content);
      const fromChests = new Set([
        ...hunt.entries.filter((entry) => entry.type === 'find' && entry.item !== undefined).map((entry) => entry.item),
        ...hunt.fights.flatMap((fight) => fight.chests),
      ]);
      assert.equal(fromChests.size, hunt.items.length);
      for (const fight of hunt.fights) {
        // Since #295 the universal material, at the rarity of a beaten
        // creature's species or above.
        const monsters = new Set(fight.enemies.map((enemy) => enemy.monsterId));
        const lowest = Math.min(...[...monsters].map((id) => at(content.materialsByMonster[id]?.rarity ?? 'divine')));
        for (const key of Object.keys(fight.materials)) {
          const [id, rarity] = key.split(':');
          assert.ok(id === 'material' && at(rarity) >= lowest, `${key} from ${[...monsters]}`);
        }
      }
    }
  });

  test('the commonest material comes about 30% of the time, rarer ones less often', () => {
    const rng = createRng('łup');
    const average = (monsterId) => {
      let total = 0;
      for (let i = 0; i < 20000; i++) total += Object.values(materialDrops(monsterId, 1, 1, rng, content)).reduce((sum, count) => sum + count, 0);
      return total / 20000;
    };
    assert.ok(Math.abs(average('wolf') - 0.3) < 0.015);
    assert.ok(Math.abs(average('boar') - 0.2) < 0.015);
    assert.ok(Math.abs(average('likho') - 0.05) < 0.01);
    // A fight that stands for four of the reference length leaves more.
    const long = Object.values(materialDrops('wolf', 1, 4, createRng('długo'), content)).reduce((sum, count) => sum + count, 0);
    assert.ok(long === 1 || long === 2, `${long}`);
  });

  test('a material is sometimes a rarity higher, much more rarely two, and higher grades open with the levels', () => {
    const near = (actual, expected) => actual.length === expected.length && actual.every((chance, i) => Math.abs(chance - expected[i]) < 1e-12);
    // At low levels the second grade comes sometimes and the third ten
    // times more rarely; every 25 levels one more grade opens.
    assert.ok(near(rarityUpChances(1, content), [0.05, 0.005]), `${rarityUpChances(1, content)}`);
    assert.ok(near(rarityUpChances(25, content), [0.125, 0.0125]));
    assert.ok(near(rarityUpChances(30, content), [0.15, 0.015, 0.0015]));
    assert.ok(near(rarityUpChances(80, content), [0.25, 0.025, 0.0025, 0.00025, 0.000025]));
    const drops = (level, fights) => {
      const rng = createRng(`rzadkość:${level}`);
      const seen = {};
      for (let i = 0; i < fights; i++) {
        for (const [key, count] of Object.entries(materialDrops('wolf', level, 1, rng, content))) seen[key] = (seen[key] ?? 0) + count;
      }
      return seen;
    };
    const low = drops(3, 40000);
    // The wolf's species rarity is the common one (since #295 the universal
    // material in it).
    assert.deepEqual(Object.keys(low).sort(), ['material:common', 'material:rare', 'material:unique']);
    const total = Object.values(low).reduce((sum, count) => sum + count, 0);
    assert.ok(Math.abs(low['material:rare'] / total - 0.045) < 0.01, `${low['material:rare'] / total}`);
    assert.ok(Math.abs(low['material:unique'] / total - 0.005) < 0.003, `${low['material:unique'] / total}`);
    // However many grades open, a material stays within the last rarity.
    assert.ok(Object.keys(drops(500, 2000)).every((key) => content.raritiesById[key.split(':')[1]]));
  });

  test('a material is named by its rarity (#295: one universal material in each)', () => {
    assert.equal(materialView('material:common', 1, content).label, 'materiał pospolity');
    assert.equal(materialView('material:rare', 1, content).label, 'materiał rzadki');
    assert.equal(materialView('material:rare', 1, content).part, 'Rzemienie');
    // A stack from before #295 shows as the universal material of its rarity.
    assert.equal(materialView('wolf-pelt:rare', 1, content).label, 'materiał rzadki');
    assert.equal(materialsText({ 'material:common': 2, 'material:unique': 1, 'material:rare': 1 }, content), 'materiał pospolity ×2, materiał unikalny, materiał rzadki');
  });

  test('treasure chests are a rare find: about three in four hours, and two on a half-hour trip are luck', () => {
    // The chests as they come from character level 25 (youngChests aside).
    const character = geared('warrior', 8);
    let items = 0;
    for (let i = 0; i < 200; i++) {
      items += simulateHunt({ ...character, hp: 99999, name: 'Mira', areaId: 'fox-ravines', minutes: 60, seed: `skrzynie:${i}` }, plainChests).items.length;
    }
    assert.ok(items / 200 > 0.55 && items / 200 < 1, `${items / 200} an hour`);
    const five = geared('archer', 5);
    const trips = Array.from({ length: 600 }, (_, i) => simulateHunt({ ...five, hp: 99999, name: 'Mira', areaId: 'windfalls-edge', minutes: 30, seed: `pół:${i}` }, plainChests));
    const lucky = trips.filter((hunt) => hunt.items.length >= 2).length / trips.length;
    assert.ok(lucky > 0 && lucky < 0.06, `${lucky} of half-hour trips bring two chests`);
  });

  test('a young character finds four times the chests to level 15, fewer up to 25, beside the gold and resources (youngChests)', () => {
    const young = content.balance.rewards.youngChests;
    assert.deepEqual(
      [1, young.fullTo, 20, young.until - 1, young.until, 60].map((level) => Math.round(youngChestFactor(level, content) * 100) / 100),
      [young.factor, young.factor, 1 + ((young.factor - 1) * (young.until - 20)) / (young.until - young.fullTo), 1 + (young.factor - 1) / (young.until - young.fullTo), 1, 1].map((value) => Math.round(value * 100) / 100),
    );
    // Items an exploration brings, with the young chests and without, and
    // the rest of the exploration the same either way: its fights, gold,
    // XP, resources, shards of time and materials.
    const items = (classId, level, areaId) => {
      const character = geared(classId, level);
      let now = 0;
      let before = 0;
      for (let i = 0; i < 150; i++) {
        const options = { ...character, hp: 99999, name: 'Mira', areaId, minutes: 60, seed: `młode:${level}:${i}` };
        const withYoung = simulateHunt(options, content);
        const without = simulateHunt(options, plainChests);
        for (const key of ['result', 'xp', 'gold', 'resources', 'timePoints', 'materials']) assert.deepEqual(withYoung[key], without[key], `${level} ${i} ${key}`);
        assert.deepEqual(withYoung.fights.map((fight) => fight.won), without.fights.map((fight) => fight.won));
        now += withYoung.items.length;
        before += without.items.length;
      }
      return now / before;
    };
    const eight = items('warrior', 8, 'fox-ravines');
    assert.ok(eight > 3.2 && eight < 4.8, `${eight} times the items at level 8`);
    const twenty = items('archer', 20, 'raven-hollows');
    assert.ok(twenty > 1.9 && twenty < 3.1, `${twenty} times the items at level 20`);
    // From level 25 the exploration is the same as without them.
    const older = geared('cleric', young.until);
    const options = { ...older, hp: 99999, name: 'Mira', areaId: 'mossy-boulders', minutes: 120, seed: 'młode:25' };
    assert.deepEqual(simulateHunt(options, content), simulateHunt(options, plainChests));
  });

  test("a character's very first exploration goes one way: one plain weapon of its class and nothing else to wear", () => {
    for (const classId of ['warrior', 'archer', 'mage', 'cleric', 'shadow']) {
      for (let i = 0; i < 40; i++) {
        const hunt = simulateHunt({ character: newCharacter(classId), equipped: [], name: 'Mira', areaId: 'windfalls-edge', minutes: 30, seed: `pierwsza:${classId}:${i}`, first: true }, content);
        assert.equal(hunt.result, 'success');
        assert.equal(hunt.items.length, 1, `${classId} ${i}`);
        const [weapon] = hunt.items;
        assert.equal(weapon.slot, 'weapon');
        assert.equal(weapon.rarity, 'common');
        assert.ok(content.classesById[classId].weapons.includes(weapon.base));
        assert.ok(hunt.fights.every((fight) => !fight.tough && !fight.elite));
      }
    }
  });

  test('a beaten elite leaves a chest', () => {
    const elite = { ...content, balance: { ...content.balance, hunt: { ...content.balance.hunt, eliteChancePerFight: 100 } } };
    const hunt = simulateHunt({ ...geared('warrior', 23), hp: 99999, name: 'Mira', areaId: 'windfalls-edge', minutes: 15, seed: 'elita' }, elite);
    const won = hunt.fights.filter((fight) => fight.won === true);
    assert.ok(won.length > 0 && won.every((fight) => fight.elite && fight.chests.length === 1));
    assert.ok(hunt.entries.filter((entry) => entry.type === 'fight').every((entry) => /stoi skrzynia/.test(entry.text)));
  });

  test('the report lists the materials of each fight and of the whole exploration', () => {
    const character = geared('archer', 13);
    const hunt = simulateHunt({ ...character, hp: 99999, name: 'Mira', areaId: 'raven-hollows', minutes: 240, seed: 'raport' }, calm);
    const report = huntReport(
      { hunt, applied: applyHunt(character.character, hunt, content), character: character.character, areaId: 'raven-hollows', startedAt: 0, endsAt: 1 },
      content,
    );
    const total = (list) => list.reduce((sum, material) => sum + material.count, 0);
    assert.equal(total(report.summary.materials), Object.values(hunt.materials).reduce((sum, count) => sum + count, 0));
    assert.equal(total(report.fights.flatMap((fight) => fight.materials)), total(report.summary.materials));
    assert.ok(total(report.summary.materials) > 0);
  });
});

describe('Stół rozbiórki', () => {
  const MINUTE = 60000;
  const empty = { materials: {}, parts: {}, queue: [] };
  // A table that takes every rarity, at pace 1 and without extra parts.
  const plain = { level: 5, pace: 1, maxRarity: content.rarities.length - 1, bonusChance: 0 };
  const rng = () => createRng('stół');

  test('without the table nothing is made, and each level makes it faster', () => {
    assert.equal(craftPace({}, content), 0);
    assert.ok(Math.abs(craftPace({ 'craft-table': 1 }, content) - 1.1) < 1e-9);
    assert.ok(Math.abs(craftPace({ 'craft-table': 10 }, content) - 2) < 1e-9);
    // 60 parts of 5 minutes, a twentieth of that (minutesFactor): 15
    // minutes, at twice the pace 7.5, rounded; never less than a minute.
    assert.equal(craftMinutes('common', 60, 1, content), 15);
    assert.equal(craftMinutes('common', 60, 2, content), 8);
    assert.equal(craftMinutes('common', 1, 2, content), 1);
  });

  test('20 times faster since 24.11.2026 at every level, and 30 orders in the queue (the author: „zmienię czas trwania i zwiększę kolejkę”, „tak z 5 razy”)', () => {
    assert.deepEqual([content.balance.crafting.minutesFactor, content.balance.crafting.queueLimit], [0.05, 30]);
    // A player's 8 epic items at item level 220, 24 parts each, on a table
    // at level 10: 32 hours before, 1.6 hours (96 minutes) now.
    const table = craftTable({ 'craft-table': 10 }, content);
    const items = Array.from({ length: 8 }, (_, index) => ({ item: { rarity: 'epic', level: 220 }, name: `Epicki ${index}` }));
    assert.equal(salvageYield(items[0].item, content).count, 24);
    const [order] = orderSalvageMany(empty, items, table, 0, rng(), content).queue;
    assert.equal((order.endsAt - order.startsAt) / MINUTE, 96);
    const before = { ...content, balance: { ...content.balance, crafting: { ...content.balance.crafting, minutesFactor: 1 } } };
    assert.equal(craftMinutes('epic', 8 * 24, table.pace, before), 32 * 60);
    // Every level as much faster as before.
    for (const level of [1, 5, 10]) {
      const pace = craftPace({ 'craft-table': level }, content);
      assert.equal(craftMinutes('legendary', 400, pace, content), Math.round(craftMinutes('legendary', 400, pace, before) / 20));
    }
  });

  test('levels 1 to 5 open the rarities, the levels after add extra parts', () => {
    const rarity = (level) => content.rarities[craftTable({ 'craft-table': level }, content).maxRarity].id;
    assert.deepEqual([1, 2, 3, 4, 5, 6, 10].map(rarity), ['rare', 'unique', 'epic', 'legendary', 'divine', 'divine', 'divine']);
    assert.deepEqual(['common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'].map((id) => craftLevelFor(id, content)), [1, 1, 2, 3, 4, 5, 5]);
    const chance = (level) => Math.round(craftTable({ 'craft-table': level }, content).bonusChance * 100);
    assert.deepEqual([1, 5, 6, 8, 10].map(chance), [0, 0, 5, 15, 25]);
    assert.deepEqual(craftTable({}, content), { level: 0, pace: 0, maxRarity: -1, bonusChance: 0 });
  });

  test('a stack of a rarity the table does not take yet stays, the others go', () => {
    const table = craftTable({ 'craft-table': 1 }, content);
    const state = { ...empty, materials: { 'material:common': 2, 'material:unique': 1, 'material:rare': 1 } };
    const { state: next, ordered, tooRare } = orderMaterials(state, Object.keys(state.materials), table, 0, rng(), content);
    assert.deepEqual([ordered, tooRare], [2, 1]);
    assert.deepEqual(next.materials, { 'material:unique': 1 });
  });

  test('from level 6 an order may bring extra parts, decided when it starts', () => {
    const table = craftTable({ 'craft-table': 10 }, content);
    let extra = 0;
    let made = 0;
    for (let i = 0; i < 200; i++) {
      const { state } = orderMaterials({ ...empty, materials: { 'material:common': 4 } }, ['material:common'], table, 0, createRng(`premia-${i}`), content);
      const [order] = state.queue;
      assert.equal(order.parts, 4);
      extra += order.bonus;
      made += settleCrafting(state, order.endsAt).parts.scraps;
    }
    // A quarter of a part for each of the 4: about 1 extra part an order.
    assert.ok(extra > 160 && extra < 240, `extra parts: ${extra}`);
    assert.equal(made, 200 * 4 + extra);
    const { state } = orderMaterials({ ...empty, materials: { 'material:common': 4 } }, ['material:common'], craftTable({ 'craft-table': 5 }, content), 0, rng(), content);
    assert.equal(state.queue[0].bonus, 0);
  });

  test('materials become parts of their rarity, one order after another, for free', () => {
    const state = { ...empty, materials: { 'material:common': 60, 'material:rare': 20 } };
    const { state: next, ordered } = orderMaterials(state, ['material:common', 'material:rare', 'material:unique'], plain, 0, rng(), content);
    assert.equal(ordered, 2);
    assert.deepEqual(next.materials, {});
    // 60 parts of 5 minutes and 20 of 8, each a twentieth (minutesFactor).
    assert.deepEqual(next.queue.map((order) => [order.startsAt / MINUTE, order.endsAt / MINUTE, order.partId, order.parts]), [
      [0, 15, 'scraps', 60],
      [15, 23, 'straps', 20],
    ]);
    assert.deepEqual(settleCrafting(next, 14 * MINUTE).parts, {});
    assert.deepEqual(settleCrafting(next, 15 * MINUTE).parts, { scraps: 60 });
    const later = settleCrafting(next, 23 * MINUTE);
    assert.deepEqual([later.parts, later.queue.length, later.done.length], [{ scraps: 60, straps: 20 }, 0, 2]);
  });

  test('a new order waits for the last one, and the queue has a limit', () => {
    const limit = content.balance.crafting.queueLimit;
    // Since #295 one stack for each rarity, fewer than the limit: single
    // pieces of the common one fill the queue but for two places first.
    let state = { ...empty, materials: Object.fromEntries(content.rarities.map((rarity) => [`material:${rarity.id}`, limit])) };
    for (let i = 0; i < limit - 2; i++) state = orderMaterials(state, ['material:common'], plain, 0, rng(), content, { 'material:common': 1 }).state;
    const { state: next, ordered } = orderMaterials(state, Object.keys(state.materials), plain, 0, rng(), content);
    assert.equal(ordered, 2);
    assert.equal(next.queue.length, limit);
    assert.equal(Object.keys(next.materials).length, content.rarities.length - 2);
    for (let i = 1; i < next.queue.length; i++) assert.equal(next.queue[i].startsAt, next.queue[i - 1].endsAt);
  });

  test('several items taken apart at once: one order for each kind of part, its parts and minutes added up ("Rozbierz kilka")', () => {
    const items = [
      { rarity: 'rare', level: 25 },
      { rarity: 'common', level: 3 },
      { rarity: 'rare', level: 5, upgrade: 1 },
    ];
    const entries = items.map((item, index) => ({ item, name: `Przedmiot ${index}` }));
    const state = orderSalvageMany(empty, entries, plain, 10 * MINUTE, rng(), content);
    // 4 Rzemienie (1.6 minutes, rounded to 2) and 3 (1.2, to 1), each item
    // as alone; 2 Ścinki (half a minute, so the least, 1) after them.
    assert.deepEqual(
      state.queue.map((order) => [order.kind, order.name, order.count, order.rarity, order.partId, order.parts, order.startsAt / MINUTE, order.endsAt / MINUTE]),
      [
        ['item', undefined, 2, 'rare', 'straps', 7, 10, 13],
        ['item', 'Przedmiot 1', undefined, 'common', 'scraps', 2, 13, 14],
      ],
    );
    assert.deepEqual(settleCrafting(state, 14 * MINUTE).parts, { straps: 7, scraps: 2 });
  });

  test('taking an item apart gives more parts for a higher level and each upgrade', () => {
    assert.deepEqual(salvageYield({ rarity: 'common', level: 3 }, content), { partId: 'scraps', count: 2 });
    assert.deepEqual(salvageYield({ rarity: 'rare', level: 25, upgrade: 2 }, content), { partId: 'straps', count: 6 });
    const item = generateItem({ baseId: 'sword', level: 12, rarityId: 'epic' }, createRng('rozbiórka'), content);
    const state = orderSalvage(empty, item, itemName(item, content), { ...plain, pace: 2 }, 10 * MINUTE, rng(), content);
    // 3 parts of 20 minutes, a twentieth of that, at twice the pace: 1.5, rounded to 2.
    assert.deepEqual(state.queue.map((order) => [order.kind, order.partId, order.parts, order.startsAt / MINUTE, order.endsAt / MINUTE]), [
      ['item', 'shards', 3, 10, 12],
    ]);
    assert.deepEqual(settleCrafting(state, 12 * MINUTE).parts, { shards: 3 });
  });
});

describe('Bestiariusz', () => {
  test('an inner region lists its creatures with the levels they come at, the elite last', () => {
    const edge = areaDangers(content.areasById['windfalls-edge'], content);
    assert.deepEqual(
      edge.map(({ monsterId, minLevel, maxLevel, elite }) => [monsterId, minLevel, maxLevel, elite]),
      [
        ['wolf', 1, 5, false],
        ['badger', 1, 5, false],
        ['squirrel', 1, 5, false],
        ['grass-snake', 1, 5, false],
        ['wisp', 6, 6, true],
      ],
    );
    // A demanding encounter brings its creatures some levels above the place.
    const hollows = areaDangers(content.areasById['raven-hollows'], content);
    const crow = hollows.find((danger) => danger.monsterId === 'crow');
    assert.deepEqual([crow.minLevel, crow.maxLevel], [11, 15 + content.balance.hunt.toughLevelBonus]);
  });

  test('every inner region has at least two creatures of its own (the author: "niech się różnią")', () => {
    for (const region of content.regions) {
      const homes = new Map();
      for (const area of region.areas) {
        for (const danger of areaDangers(area, content)) homes.set(danger.monsterId, [...(homes.get(danger.monsterId) ?? []), area.id]);
      }
      for (const area of region.areas) {
        const own = areaDangers(area, content).filter((danger) => homes.get(danger.monsterId).length === 1);
        assert.ok(own.length >= 2, `${area.id}: ${own.map((danger) => danger.monsterId)}`);
      }
    }
  });

  test('it shows the chance of meeting each creature in a fight of a standard exploration', () => {
    const pace = explorationPace(content.balance.bestiary.chanceMinutes, content);
    // Skraj Wiatrołomów: wolves in 46 of the 104 weight, badgers in 29,
    // squirrels in 23 and grass snakes in 20, the elite before them, nothing
    // demanding.
    const edge = meetingChances(content.areasById['windfalls-edge'], content);
    const usual = 1 - pace.eliteChance;
    assert.deepEqual([...edge.keys()], ['wolf', 'badger', 'squirrel', 'grass-snake', 'wisp']);
    assert.ok(Math.abs(edge.get('wolf') - (usual * 46) / 104) < 1e-9);
    assert.ok(Math.abs(edge.get('badger') - (usual * 29) / 104) < 1e-9);
    assert.ok(Math.abs(edge.get('squirrel') - (usual * 23) / 104) < 1e-9);
    assert.ok(Math.abs(edge.get('grass-snake') - (usual * 20) / 104) < 1e-9);
    assert.ok(Math.abs(edge.get('wisp') - pace.eliteChance) < 1e-9);
    // As often as the draws of an exploration bring them, the champion and
    // the demanding encounters too.
    for (const id of ['boar-thicket', 'raven-hollows']) {
      const area = content.areasById[id];
      const chances = meetingChances(area, content);
      const rng = createRng(`szanse-${id}`);
      const seen = new Map();
      const rolls = 40000;
      for (let i = 0; i < rolls; i++) {
        for (const monsterId of new Set(rollEncounter(area, rng, content, area.maxLevel, pace).members.map((member) => member.monsterId))) seen.set(monsterId, (seen.get(monsterId) ?? 0) + 1);
      }
      assert.deepEqual([...seen.keys()].sort(), [...chances.keys()].sort());
      for (const [monsterId, chance] of chances) assert.ok(Math.abs(seen.get(monsterId) / rolls - chance) < 0.01, `${id}: ${monsterId}`);
    }
    // Every creature on a list has its chance.
    for (const area of content.areas) {
      const chances = meetingChances(area, content);
      for (const danger of areaDangers(area, content)) assert.ok(chances.get(danger.monsterId) > 0 && chances.get(danger.monsterId) <= 1, `${area.id}: ${danger.monsterId}`);
    }
  });

  test('a whole land lists all creatures of its inner regions, the elites and the champion last', () => {
    const windfalls = regionDangers(content.regionsById.windfalls, content);
    assert.deepEqual(windfalls.map((danger) => danger.monsterId), [
      'wolf', 'badger', 'squirrel', 'grass-snake', 'fox', 'marten', 'raccoon-dog', 'antlion', 'crow', 'owl', 'capercaillie', 'weasel',
      'viper', 'hornets', 'stag-beetle', 'snake-hawk', 'boar', 'stag', 'wildcat', 'black-stork', 'wisp', 'planetnik', 'tusker',
    ]);
    // The elite of three inner regions, at the levels of all three.
    const wisp = windfalls.find((danger) => danger.monsterId === 'wisp');
    assert.deepEqual([wisp.minLevel, wisp.maxLevel, wisp.elite], [6, 16, true]);
    const all = windfalls.map((danger) => danger.monsterId);
    assert.equal(landBestiaryFull(content.regionsById.windfalls, all.slice(1), content), false);
    assert.equal(landBestiaryFull(content.regionsById.windfalls, all, content), true);
  });

  test("a land's chest holds a quarter more than its last inner region's", () => {
    // Dzicza Głusza: 245 gold, 45 Punktów Czasu and 20 Punktów Systemu.
    assert.deepEqual(landBestiaryChest(content.regionsById.windfalls, content), { gold: 305, timePoints: 56, systemPoints: 25 });
    // Serce Uroczyska: 600, 95 and 20.
    assert.deepEqual(landBestiaryChest(content.regionsById['stone-glade'], content), { gold: 750, timePoints: 119, systemPoints: 25 });
  });

  test('its chest holds gold growing along a curve, Punkty Czasu growing by 10 a region and 20 Punkty Systemu', () => {
    const chest = (id) => bestiaryChest(content.areasById[id], content);
    // The author: +30 gold and +5 Punkty Czasu for the first inner region.
    assert.deepEqual(chest('windfalls-edge'), { gold: 30, timePoints: 5, systemPoints: 20 });
    assert.deepEqual(chest('fox-ravines'), { gold: 75, timePoints: 15, systemPoints: 20 });
    assert.deepEqual(chest('boar-thicket'), { gold: 245, timePoints: 45, systemPoints: 20 });
    assert.deepEqual(chest('glade-heart'), { gold: 600, timePoints: 95, systemPoints: 20 });
    // Each next inner region gives more of both.
    const areas = Object.values(content.areasById).sort((a, b) => a.maxLevel - b.maxLevel).map((area) => bestiaryChest(area, content));
    for (const [before, after] of areas.slice(1).map((next, index) => [areas[index], next])) {
      assert.ok(after.gold > before.gold && after.timePoints > before.timePoints);
    }
  });

  test('it is full once every creature on the list is met, the elite too', () => {
    const edge = content.areasById['windfalls-edge'];
    assert.equal(bestiaryFull(edge, ['wolf', 'badger', 'wisp'], content), false);
    assert.equal(bestiaryFull(edge, ['wolf', 'badger', 'squirrel', 'grass-snake', 'wisp', 'boar'], content), true);
  });

  test('a chest opened before new creatures joined its list opens again', () => {
    assert.equal(openedChestEntry('windfalls-edge', content), 'windfalls-edge:5');
    assert.equal(openedChestEntry('windfalls', content), `windfalls:${regionDangers(content.regionsById.windfalls, content).length}`);
    // Kept by id alone: opened before the creatures of 28.10.2026, which
    // Skraj Wiatrołomów and its land got and Trzcinowisko did not.
    assert.deepEqual(openedChests(['windfalls-edge', 'windfalls', 'reed-beds', 'nowhere'], content), ['reed-beds']);
    assert.deepEqual(openedChests(['windfalls-edge:5', openedChestEntry('windfalls', content)], content), ['windfalls-edge', 'windfalls']);
    // A list longer now than when its chest was opened.
    assert.deepEqual(openedChests(['windfalls-edge:3'], content), []);
  });

  test('tracking the creatures of the quests meets them more often', () => {
    const edge = content.areasById['windfalls-edge'];
    const share = (tracked) => {
      const rng = createRng('tropienie');
      let badgers = 0;
      for (let i = 0; i < 6000; i++) {
        const encounter = rollEncounter(edge, rng, content, edge.maxLevel, { eliteChance: 0, toughChance: 0 }, tracked);
        if (encounter.members.some((member) => member.monsterId === 'badger')) badgers += 1;
      }
      return badgers / 6000;
    };
    // At level 5 a badger comes in 29 of the 104 weight of Skraj's
    // encounters, and tracked in 43.5 of 118.5: from about 28% of fights to
    // about 37%.
    assert.ok(Math.abs(share([]) - 29 / 104) < 0.02, String(share([])));
    assert.ok(Math.abs(share(['badger']) - 43.5 / 118.5) < 0.02, String(share(['badger'])));
  });

  test('tracking the creatures not met yet meets them a tenth more often, with the quests\' tracking on top', () => {
    const edge = content.areasById['windfalls-edge'];
    const share = (tracked, unknown) => {
      const rng = createRng('nieznane');
      let badgers = 0;
      for (let i = 0; i < 20000; i++) {
        const encounter = rollEncounter(edge, rng, content, edge.maxLevel, { eliteChance: 0, toughChance: 0 }, tracked, unknown);
        if (encounter.members.some((member) => member.monsterId === 'badger')) badgers += 1;
      }
      return badgers / 20000;
    };
    // A badger in 29 of the 104 weight, a tenth more: 31.9 of 106.9, and
    // tracked for a quest too: 47.85 of 122.85.
    assert.ok(Math.abs(share([], ['badger']) - 31.9 / 106.9) < 0.01, String(share([], ['badger'])));
    assert.ok(Math.abs(share(['badger'], ['badger']) - 47.85 / 122.85) < 0.01, String(share(['badger'], ['badger'])));
    // The place's creatures the character has not met, elites and champions apart.
    const all = unknownCreatures(edge, []);
    assert.ok(all.includes('badger') && !all.includes(edge.elite));
    assert.deepEqual(unknownCreatures(edge, ['badger']), all.filter((id) => id !== 'badger'));
    assert.deepEqual(unknownCreatures(edge, all), []);
  });

  test('every creature an inner region can roll is on its list, within its levels', () => {
    for (const area of Object.values(content.areasById)) {
      const dangers = new Map(areaDangers(area, content).map((danger) => [danger.monsterId, danger]));
      const rng = createRng(`niebezpieczeństwa-${area.id}`);
      for (let i = 0; i < 300; i++) {
        const encounter = rollEncounter(area, rng, content, area.maxLevel, { eliteChance: 0.1, toughChance: 0.3 });
        for (const member of encounter.members) {
          const danger = dangers.get(member.monsterId);
          assert.ok(danger, `${area.id}: ${member.monsterId} is missing`);
          assert.ok(member.level >= danger.minLevel && member.level <= danger.maxLevel, `${area.id}: ${member.monsterId} at ${member.level}`);
        }
      }
    }
  });
});

describe('quests from the narrator', () => {
  const at = (iso) => Date.parse(iso);
  const iso = (ms) => new Date(ms).toISOString();
  // The data with the week's whole numbers at every level, for what the
  // drawing does before the level's share (weekShare).
  // The quests' own numbers, without the periods' targetFactor and
  // rewardFactor (761 C), for the tests of those numbers themselves.
  const unfactored = { ...content, quests: { ...content.quests, periods: Object.fromEntries(Object.entries(content.quests.periods).map(([id, period]) => [id, { ...period, targetFactor: 1, rewardFactor: 1 }])) } };
  const wholeWeek = { ...unfactored, quests: { ...unfactored.quests, periods: { ...unfactored.quests.periods, weekly: { ...unfactored.quests.periods.weekly, curve: [[1, 1]] } } } };

  test('a day starts at midnight Polish time and a week on Monday, also when the clocks change', () => {
    // 25 October 2026: the clocks go back an hour, so the day has 25 hours.
    const sunday = questPeriod('daily', at('2026-10-25T10:00:00Z'), content);
    assert.deepEqual([sunday.key, iso(sunday.startsAt), iso(sunday.endsAt)], ['2026-10-25', '2026-10-24T22:00:00.000Z', '2026-10-25T23:00:00.000Z']);
    const week = questPeriod('weekly', at('2026-10-25T10:00:00Z'), content);
    assert.deepEqual([week.key, iso(week.startsAt), iso(week.endsAt)], ['2026-10-19', '2026-10-18T22:00:00.000Z', '2026-10-25T23:00:00.000Z']);
    // Half past midnight on Monday is a new day and a new week.
    const monday = at('2026-10-25T23:30:00Z');
    assert.equal(questPeriod('daily', monday, content).key, '2026-10-26');
    assert.equal(questPeriod('weekly', monday, content).key, '2026-10-26');
    assert.equal(questPeriod('daily', at('2026-10-25T22:59:59Z'), content).key, '2026-10-25');
    // Summer time: midnight is at 22:00 UTC.
    assert.equal(questPeriod('daily', at('2026-07-15T21:59:59Z'), content).key, '2026-07-15');
    assert.equal(questPeriod('daily', at('2026-07-15T22:00:00Z'), content).key, '2026-07-16');
    // 29 March 2026: the clocks go forward, so the day has 23 hours.
    const spring = questPeriod('daily', at('2026-03-29T12:00:00Z'), content);
    assert.deepEqual([iso(spring.startsAt), iso(spring.endsAt)], ['2026-03-28T23:00:00.000Z', '2026-03-29T22:00:00.000Z']);
    // A week over the turn of a month.
    assert.equal(questPeriod('weekly', at('2026-11-01T12:00:00Z'), content).key, '2026-10-26');
    // A month from the midnight before its first day to the one after its
    // last, over the change of the clocks too (the author: „Zrobmy jeszcze
    // zadania miesięczne od narratora”).
    const october = questPeriod('monthly', at('2026-10-25T10:00:00Z'), content);
    assert.deepEqual([october.key, iso(october.startsAt), iso(october.endsAt)], ['2026-10-01', '2026-09-30T22:00:00.000Z', '2026-10-31T23:00:00.000Z']);
    assert.equal(questPeriod('monthly', at('2026-10-31T22:59:59Z'), content).key, '2026-10-01');
    assert.equal(questPeriod('monthly', at('2026-10-31T23:00:00Z'), content).key, '2026-11-01');
    const february = questPeriod('monthly', at('2026-02-15T12:00:00Z'), content);
    assert.deepEqual([iso(february.startsAt), iso(february.endsAt)], ['2026-01-31T23:00:00.000Z', '2026-02-28T23:00:00.000Z']);
    assert.deepEqual(monthDaysLeft(at('2026-10-25T10:00:00Z'), content), { days: 7, total: 31 });
    assert.deepEqual(monthDaysLeft(at('2026-11-01T08:00:00Z'), content), { days: 30, total: 30 });
  });

  test('a month asks for four weeks of the week\'s numbers at the level, for the days left of it, and its chest holds gold by the level', () => {
    const character = newCharacter('warrior', { level: 50, classLevel: 50 });
    const context = { character, hasTable: true, seed: 'miesiąc' };
    // Drawn on its first day: four weeks' worth at the level's share, of the
    // kinds the week has and the one of its own this character can do: elites
    // and champions (since January 2027).
    const first = at('2026-11-01T08:00:00Z');
    const drawn = currentQuests({}, context, first, unfactored);
    const whole = drawn.monthly;
    assert.equal(whole.days, undefined);
    assert.deepEqual(whole.quests.map((quest) => quest.kind).sort(), [...drawn.weekly.quests.map((quest) => quest.kind), 'rareAny'].sort());
    const explore = content.quests.kinds.find((kind) => kind.id === 'explore');
    for (const quest of whole.quests.filter((one) => one.kind === 'explore')) {
      const [min, max] = explore.monthly.count;
      assert.ok(quest.count >= min * weekShare(50, 7, content) - explore.monthly.step && quest.count <= max * weekShare(50, 7, content) + explore.monthly.step, String(quest.count));
    }
    assert.ok(Math.abs(periodShare('monthly', 50, first, content) - weekShare(50, 7, content)) < 1e-9);
    // Drawn with 7 of 31 days left: that share of it, and the page says so.
    const late = at('2026-10-25T10:00:00Z');
    assert.ok(Math.abs(periodShare('monthly', 50, late, content) - (weekShare(50, 7, content) * 7) / 31) < 1e-9);
    const october = currentQuests({}, context, late, content);
    assert.deepEqual([october.monthly.days, october.monthly.total], [7, 31]);
    const view = questsView(october, late, content, null, 50);
    assert.equal(view.monthly.late, 'Zadania są na 7 z 31 dni tego miesiąca.');
    assert.equal(view.monthly.name, 'Miesięczne');
    // The month's chest twice what it was (761 C).
    assert.equal(view.monthly.chest.gold, 2000 + 400 * 50);
    assert.equal(view.monthly.chest.timePoints, 480);
    assert.equal(view.monthly.chest.systemPoints, 100);
    assert.equal(view.weekly.chest.gold, 0);
    assert.deepEqual(view.monthly.texts, { rerolled: 'Zadania tego miesiąca są już przelosowane.', rerollWhen: 'raz na miesiąc' });
    // The month's rewards: four weeks'.
    const rewards = content.quests.rewards;
    assert.equal(rewards.monthly.gold.perLevel, rewards.weekly.gold.perLevel * 4);
    // Drawn anew, a month asks for as much as it was drawn with, on its last
    // day too (the code review: a thirtieth of the work for its whole
    // chest); October, drawn with 7 of 31 days left, keeps that share.
    assert.ok(Math.abs(whole.share - weekShare(50, 7, content)) < 1e-9);
    assert.ok(Math.abs(october.monthly.share - (weekShare(50, 7, content) * 7) / 31) < 1e-9);
    const lastDay = at('2026-11-30T08:00:00Z');
    const kept = currentQuests(drawn, context, lastDay, content);
    assert.deepEqual(kept.monthly, whole);
    const anew = rerolledQuests(kept, 'monthly', context, lastDay, content).monthly;
    assert.deepEqual(anew, rerolledQuests(drawn, 'monthly', context, first, content).monthly);
    for (const quest of anew.quests.filter((one) => one.kind === 'explore')) {
      const [min] = explore.monthly.count;
      assert.ok(quest.count >= min * weekShare(50, 7, content) - explore.monthly.step, String(quest.count));
    }
  });

  test('a new character gets quests of the creatures of its place, of creatures of any kind and of the time explored', () => {
    const character = newCharacter('warrior');
    const area = questArea(character, content);
    assert.equal(area.id, 'windfalls-edge');
    const prey = new Set(area.encounters.flatMap((encounter) => encounter.monsters));
    // Skraj Wiatrołomów, before the Stół rozbiórki stands: in the day five
    // of its creatures, creatures of any kind and the time; the week asks
    // for the general ones only (the author: "Tygodniowe zadania powinny być
    // bardziej ogólne"): creatures of any kind, the time and the inner
    // regions to open; no daily chests (the author: "nie rób otwierania
    // skrzynek zadań jako zadania").
    const kinds = { daily: ['kill', 'killAny', 'explore'], weekly: ['killAny', 'explore', 'unlock'] };
    for (const periodId of ['daily', 'weekly']) {
      for (let seed = 0; seed < 30; seed++) {
        const quests = drawQuests(periodId, { character, hasTable: false, seed }, content);
        assert.equal(quests.length, periodId === 'daily' ? 5 : 3);
        const kills = quests.filter((quest) => quest.kind === 'kill');
        assert.ok(kills.every((quest) => prey.has(quest.target) && quest.count >= 1));
        assert.equal(new Set(kills.map((quest) => quest.target)).size, kills.length, 'a creature twice');
        // Nothing for the Stół rozbiórki before it stands.
        assert.ok(quests.every((quest) => kinds[periodId].includes(quest.kind)));
        assert.ok(quests.every((quest) => quest.progress === 0 && !quest.claimed && quest.reward.amount >= 1));
      }
    }
    // The same character and period always get the same quests.
    assert.deepEqual(drawQuests('daily', { character, hasTable: true, seed: 'a:daily:2026-10-25' }, content), drawQuests('daily', { character, hasTable: true, seed: 'a:daily:2026-10-25' }, content));
    assert.notDeepEqual(drawQuests('daily', { character, hasTable: true, seed: 'a:daily:2026-10-25' }, content), drawQuests('daily', { character, hasTable: true, seed: 'a:daily:2026-10-26' }, content));
  });

  test('a new character is asked to open inner regions: only in the week, fewer as its class grows, only while new', () => {
    const unlock = content.quests.kinds.find((kind) => kind.id === 'unlock');
    const asked = (character, periodId, data = unfactored) =>
      Array.from({ length: 40 }, (_, seed) => drawQuests(periodId, { character, hasTable: true, seed }, data))
        .flat()
        .filter((quest) => quest.kind === 'unlock')
        .map((quest) => quest.count);
    // Lisie Jary opens at class level 5, then one more every 5 levels.
    assert.equal(areasOpened(1, 5, content), 1);
    assert.equal(areasOpened(4, 20, content), 4);
    // Never in the day (the author: "najlepiej, żeby wcale w dziennych tego nie było").
    assert.deepEqual(asked(newCharacter('warrior'), 'daily'), []);
    // A week's whole numbers are 2–3, from class level 10 for 2 and from 20
    // for 1; at a new character's level its share of them is one.
    assert.deepEqual(new Set(asked(newCharacter('warrior'), 'weekly', wholeWeek)), new Set([2, 3]));
    assert.deepEqual(new Set(asked(newCharacter('warrior', { level: 12, classLevel: 10 }), 'weekly', wholeWeek)), new Set([2]));
    assert.deepEqual(new Set(asked(newCharacter('warrior', { level: 22, classLevel: 20 }), 'weekly', wholeWeek)), new Set([1]));
    assert.deepEqual(new Set(asked(newCharacter('warrior'), 'weekly')), new Set([1]));
    // Near the last inner region of the game a week asks for no more than
    // are left: a class three levels before the last one opens.
    const last = areaUnlockLevel(content.areas.at(-1), content);
    const always = {
      ...wholeWeek,
      quests: { ...wholeWeek.quests, kinds: content.quests.kinds.map((kind) => (kind.id === 'unlock' ? { ...kind, untilClassLevel: last + 5, weekly: { ...kind.weekly, most: [] } } : kind)) },
    };
    assert.deepEqual(new Set(asked(newCharacter('warrior', { level: last - 3, classLevel: last - 3 }), 'weekly', always)), new Set([1]));
    // Only while new.
    assert.ok(asked(newCharacter('warrior', { level: 28, classLevel: unlock.untilClassLevel - 1 }), 'weekly').length > 0);
    assert.deepEqual(asked(newCharacter('warrior', { level: 30, classLevel: unlock.untilClassLevel }), 'weekly'), []);
    assert.deepEqual(asked(newCharacter('warrior', { level: 50, classLevel: 50 }), 'weekly'), []);
    // Progress: the inner regions a claim's new class levels open.
    const quests = { weekly: { period: 'w', quests: [{ kind: 'unlock', count: 1, progress: 0, claimed: false }], chest: false } };
    assert.equal(addQuestProgress(quests, { opened: 2 }).weekly.quests[0].progress, 1);
    assert.equal(addQuestProgress(quests, { minutes: 30 }).weekly.quests[0].progress, 0);
    assert.equal(questText({ kind: 'unlock', count: 2 }, content), 'Odblokuj dostęp do 2 nowych regionów.');
    assert.equal(questText({ kind: 'unlock', count: 1 }, content), 'Odblokuj dostęp do 1 nowego regionu.');
  });

  test('the week asks much less up to level 50 and more as the character grows', () => {
    // The author: "do 50 lvla o wiele lżejsze i z czassem trudniej troche".
    const share = (level, days = 7) => weekShare(level, days, content);
    assert.equal(share(1), 0.3);
    assert.equal(share(50), 0.5);
    assert.equal(share(200), 1);
    assert.equal(share(450), 1);
    assert.ok(share(10) < share(40) && share(40) < share(60) && share(60) < share(150) && share(150) < share(199));
    assert.equal(share(50, 1), 0.5 / 7);
    // The minutes of explorations a week asks for, at level 10 and at 200.
    const minutes = (level) =>
      Array.from({ length: 40 }, (_, seed) => drawQuests('weekly', { character: newCharacter('cleric', { level, classLevel: level }), hasTable: false, seed }, unfactored))
        .flat()
        .filter((quest) => quest.kind === 'explore')
        .map((quest) => quest.count);
    const low = minutes(10);
    const high = minutes(200);
    assert.ok(low.length > 0 && high.length > 0);
    assert.ok(low.every((count) => count % 60 === 0 && count >= 240 && count <= 600), String(low));
    assert.ok(high.every((count) => count >= 900 && count <= 1800), String(high));
  });

  test('761 C: the week asks for twice as much and gives half as much more, the month four times as much and twice the rewards', () => {
    // The author, 10.11.2026, after a player's note that a week's and a
    // month's quests take two days: „761 C tygodniowe cele x2 nagrody x1,5,
    // miesięczne cele x4 nagrody x2”.
    assert.deepEqual(
      ['daily', 'weekly', 'monthly'].map((id) => [content.quests.periods[id].targetFactor ?? 1, content.quests.periods[id].rewardFactor ?? 1]),
      [[1, 1], [2, 1.5], [4, 2]],
    );
    const character = newCharacter('cleric', { level: 60, classLevel: 60 });
    for (const [periodId, targets, rewards] of [['weekly', 2, 1.5], ['monthly', 4, 2]]) {
      for (let seed = 0; seed < 20; seed++) {
        const base = drawQuests(periodId, { character, hasTable: true, seed }, unfactored);
        const now = drawQuests(periodId, { character, hasTable: true, seed }, content);
        assert.deepEqual(now.map((quest) => quest.kind), base.map((quest) => quest.kind));
        now.forEach((quest, index) => {
          const was = base[index];
          const tuning = content.quests.kinds.find((kind) => kind.id === quest.kind)[periodId];
          const step = tuning.fights ? 1 : (tuning.step ?? 1);
          if (quest.kind !== 'unlock') assert.ok(Math.abs(quest.count - was.count * targets) <= step, `${periodId} ${quest.kind} ${was.count} → ${quest.count}`);
          assert.equal(quest.reward.kind, was.reward.kind);
          assert.ok(Math.abs(quest.reward.amount - was.reward.amount * rewards) <= rewards, `${periodId} ${was.reward.amount} → ${quest.reward.amount}`);
        });
      }
    }
    // The daily quests stay as they were.
    assert.deepEqual(drawQuests('daily', { character, hasTable: true, seed: 3 }, content), drawQuests('daily', { character, hasTable: true, seed: 3 }, unfactored));
    // The chests: the week's 180 Punktów Czasu and 30 Punktów Systemu, the month's 480 and 100.
    assert.deepEqual([content.quests.periods.weekly.chest.timePoints, content.quests.periods.weekly.chest.systemPoints], [180, 30]);
    assert.deepEqual([content.quests.periods.monthly.chest.timePoints, content.quests.periods.monthly.chest.systemPoints], [480, 100]);
  });

  // 1023 B: one quest drawn anew by its die, once a quest; a new character
  // with no other kind left gets the same quest with numbers drawn anew.
  test('one quest is drawn anew by its index, once; with no other kind, the same one anew', () => {
    const character = newCharacter('cleric', { level: 12, classLevel: 12 });
    const context = { character, hasTable: true, seed: 9 };
    const monday = at('2026-10-26T08:00:00Z');
    const drawn = currentQuests({}, context, monday, content);
    const key = (quest) => `${quest.kind}:${quest.target ?? ''}`;
    const next = rerolledQuest(drawn, 'daily', 1, context, monday, content);
    assert.equal(next.daily.quests[1].rerolled, true);
    assert.ok(!drawn.daily.quests.some((quest) => key(quest) === key(next.daily.quests[1])));
    assert.deepEqual([next.daily.quests[0], ...next.daily.quests.slice(2)], [drawn.daily.quests[0], ...drawn.daily.quests.slice(2)]);
    assert.equal(next.daily.rerolled, undefined);
    assert.equal(questsView(next, monday, content).daily.quests[1].rerolled, true);
    assert.equal(rerolledQuest(next, 'daily', 1, context, monday, content), null);
    assert.equal(rerolledQuest(next, 'daily', 9, context, monday, content), null);
    // A done quest, an open chest or a day drawn anew all at once keep theirs.
    const done = { ...drawn, daily: { ...drawn.daily, quests: drawn.daily.quests.map((quest, index) => (index === 0 ? { ...quest, progress: quest.count } : quest)) } };
    assert.equal(rerolledQuest(done, 'daily', 0, context, monday, content), null);
    assert.equal(rerolledQuest({ ...drawn, daily: { ...drawn.daily, chest: true } }, 'daily', 2, context, monday, content), null);
    assert.equal(rerolledQuest({ ...drawn, daily: { ...drawn.daily, rerolled: true } }, 'daily', 2, context, monday, content), null);
    // A new character in the first place asks for as many kinds as there
    // are: its die draws the same quest anew.
    const fresh = newCharacter('warrior');
    const first = { character: fresh, seed: 3 };
    const firstDay = currentQuests({}, first, monday, content);
    const anew = rerolledQuest(firstDay, 'daily', 0, first, monday, content);
    assert.ok(anew, 'something drawn anew');
    assert.equal(anew.daily.quests[0].rerolled, true);
    assert.equal(new Set(anew.daily.quests.map(key)).size, anew.daily.quests.length);
  });

  test('the quests not done yet are drawn anew once a period; done and claimed ones stay', () => {
    // The author: "jednorazowa możliwość przelosowania zadań dziennych -
    // dziennie i tygodniowych - tygodniowo".
    const character = newCharacter('cleric', { level: 12, classLevel: 12 });
    const context = { character, hasTable: true, seed: 9 };
    const monday = at('2026-10-26T08:00:00Z');
    const drawn = currentQuests({}, context, monday, content);
    const done = { ...drawn.daily.quests[0], progress: drawn.daily.quests[0].count };
    const claimed = { ...drawn.daily.quests[1], progress: drawn.daily.quests[1].count, claimed: true };
    // The rest begun, not done.
    const quests = { ...drawn, daily: { ...drawn.daily, quests: [done, claimed, ...drawn.daily.quests.slice(2).map((quest) => ({ ...quest, progress: quest.count - 1 }))] } };
    const next = rerolledQuests(quests, 'daily', context, monday, content);
    assert.equal(next.daily.rerolled, true);
    assert.deepEqual(next.daily.quests.slice(0, 2), [done, claimed]);
    // The others anew, from the start, none twice and others than before.
    const key = (quest) => `${quest.kind}:${quest.target ?? ''}`;
    assert.equal(new Set(next.daily.quests.map(key)).size, next.daily.quests.length);
    assert.ok(next.daily.quests.slice(2).every((quest) => quest.progress === 0 && !quest.claimed));
    assert.ok(next.daily.quests.slice(2).some((quest, index) => key(quest) !== key(quests.daily.quests[index + 2])));
    assert.equal(next.weekly, quests.weekly);
    assert.equal(questsView(next, monday, content).daily.rerolled, true);
    // Once a period, and only with something left to draw anew.
    assert.equal(rerolledQuests(next, 'daily', context, monday, content), null);
    const all = { ...drawn, weekly: { ...drawn.weekly, quests: drawn.weekly.quests.map((quest) => ({ ...quest, progress: quest.count })) } };
    assert.equal(rerolledQuests(all, 'weekly', context, monday, content), null);
    // A week's drawn anew asks for as much as the week was drawn with, on
    // its last day too (the code review: on a Sunday it asked for a
    // seventh, for the whole chest). The week keeps its share; a day's
    // quests are always whole.
    assert.ok(Math.abs(drawn.weekly.share - weekShare(12, 7, content)) < 1e-9);
    assert.equal(drawn.daily.share, undefined);
    const sunday = at('2026-11-01T08:00:00Z');
    const onMonday = rerolledQuests(drawn, 'weekly', context, monday, content).weekly;
    assert.deepEqual(rerolledQuests(drawn, 'weekly', context, sunday, content).weekly, onMonday);
    assert.ok(onMonday.quests.filter((quest) => quest.kind === 'explore').every((quest) => quest.count >= 240), JSON.stringify(onMonday.quests));
    // A week drawn late keeps the share of the days it was drawn for: from
    // a Thursday, four of seven.
    const thursday = at('2026-10-29T08:00:00Z');
    const late = currentQuests({}, context, thursday, content);
    assert.ok(Math.abs(late.weekly.share - weekShare(12, 4, content)) < 1e-9);
    assert.deepEqual(rerolledQuests(late, 'weekly', context, sunday, content).weekly, rerolledQuests(late, 'weekly', context, thursday, content).weekly);
    // A week kept before its share was: the whole week at the level.
    const { share: _share, ...older } = drawn.weekly;
    assert.deepEqual(rerolledQuests({ ...drawn, weekly: older }, 'weekly', context, sunday, content).weekly.quests, onMonday.quests);
  });

  test('no quest asks to open the daily chest; a kept one is drawn anew, to be done in what is left of the week', () => {
    assert.ok(!content.quests.kinds.some((kind) => kind.id === 'dailies'));
    const character = newCharacter('cleric', { level: 12, classLevel: 12 });
    const context = { character, hasTable: false, seed: 4, createdAt: at('2026-10-01T10:00:00Z') };
    const sunday = at('2026-11-01T08:00:00Z');
    const quest = (kind, extra = {}) => ({ kind, count: 4, progress: 1, reward: { kind: 'gold', amount: 9 }, claimed: false, ...extra });
    const stored = {
      daily: currentQuests({}, context, sunday, content).daily,
      weekly: { period: '2026-10-26', chest: false, scaled: true, quests: [quest('dailies'), quest('explore', { count: 120, progress: 60 }), quest('dailies', { progress: 4, claimed: true })] },
    };
    const healed = currentQuests(stored, context, sunday, content).weekly;
    const [fresh, kept, claimed] = healed.quests;
    assert.ok(['killAny', 'unlock'].includes(fresh.kind), fresh.kind);
    assert.deepEqual([fresh.progress, fresh.claimed], [0, false]);
    // On the last day: a seventh of the share at level 12.
    if (fresh.kind === 'killAny') assert.ok(fresh.count <= Math.ceil(200 * 2 * weekShare(12, 1, content)), String(fresh.count));
    assert.deepEqual(kept, stored.weekly.quests[1]);
    // One claimed stays as it was, hidden from the page.
    assert.deepEqual(claimed, stored.weekly.quests[2]);
    assert.ok(!questsView({ daily: stored.daily, weekly: healed }, sunday, content).weekly.quests.some((one) => one.kind === 'dailies'));
    assert.deepEqual(currentQuests({ ...stored, weekly: healed }, context, sunday, content).weekly, healed);
  });

  test('with the table built, its work comes into the draw', () => {
    const character = newCharacter('archer', { level: 12, classLevel: 10 });
    const kinds = new Set();
    for (let seed = 0; seed < 40; seed++) for (const quest of drawQuests('daily', { character, hasTable: true, seed }, content)) kinds.add(quest.kind);
    assert.deepEqual([...kinds].sort(), ['explore', 'kill', 'killAny', 'process', 'salvage']);
  });

  test('no quest sends a character to the creatures of a place too easy for it', () => {
    const kinds = (character) => {
      const found = new Set();
      for (let seed = 0; seed < 40; seed++) for (const quest of drawQuests('daily', { character, hasTable: true, seed }, content)) found.add(quest.kind);
      return [...found].sort();
    };
    // A class far behind the character opens only Krucze Wykroty (11–15):
    // too easy at level 19, still fine at 18.
    const behind = newCharacter('archer', { level: 19, classLevel: 14 });
    assert.equal(questArea(behind, content).id, 'raven-hollows');
    assert.deepEqual(kinds(behind), ['explore', 'process', 'salvage']);
    assert.ok(kinds({ ...behind, level: 18 }).includes('kill'));
    // Past every place of the game the same.
    const top = content.areas.at(-1).maxLevel;
    assert.ok(!kinds(newCharacter('archer', { level: top + 10, classLevel: top + 19 })).includes('kill'));
  });

  test('a quest asks for as many creatures as its fights bring; the week for creatures of any kind only', () => {
    // Skraj Wiatrołomów at level 1: wolves come in 30 fights of 84, badgers
    // in 20, squirrels in 18 and grass snakes in 16, and each fight brings
    // one creature.
    const character = newCharacter('mage');
    const shares = { wolf: 30 / 84, badger: 20 / 84, squirrel: 18 / 84, 'grass-snake': 16 / 84 };
    for (const periodId of ['daily', 'weekly']) {
      for (let seed = 0; seed < 30; seed++) {
        for (const quest of drawQuests(periodId, { character, hasTable: false, seed }, wholeWeek).filter((candidate) => candidate.kind.startsWith('kill'))) {
          const [fewest, most] = content.quests.kinds.find((kind) => kind.id === quest.kind)[periodId].fights;
          const share = quest.kind === 'killAny' ? 1 : shares[quest.target];
          assert.ok(quest.count >= Math.max(1, Math.round(fewest * share)) && quest.count <= Math.round(most * share), `${periodId} ${quest.target} ${quest.count}`);
          assert.ok(periodId === 'daily' || quest.kind === 'killAny', 'a single creature for the week');
        }
      }
    }
    // A creature of few fights in the place (here a bat in Wilcze Kręgi of
    // the test): never a quest of its own.
    const later = newCharacter('mage', { level: 42, classLevel: 40 });
    assert.equal(questArea(later, content).id, 'wolf-circles');
    const rare = { ...content.areasById['wolf-circles'], encounters: [{ weight: 60, monsters: ['she-wolf'] }, { weight: 4, monsters: ['bat'] }] };
    const rareContent = { ...content, areas: content.areas.map((area) => (area.id === rare.id ? rare : area)) };
    const targets = (periodId, who = later, data = rareContent) =>
      new Set(Array.from({ length: 60 }, (_, seed) => drawQuests(periodId, { character: who, hasTable: false, seed }, data)).flat().map((quest) => quest.target));
    assert.ok(!targets('daily').has('bat'));
    assert.ok(!targets('weekly').has('bat'));
    // The champion is never a quest's target.
    const last = newCharacter('mage', { level: 23, classLevel: 22 });
    assert.equal(questArea(last, content).id, 'boar-thicket');
    assert.ok(!targets('daily', last, content).has('tusker'));
  });

  test('rewards: gold, resources and parts, more for a higher level and for the week', () => {
    const rewards = (periodId, level) =>
      Array.from({ length: 60 }, (_, seed) => drawQuests(periodId, { character: newCharacter('warrior', { level, classLevel: level }), hasTable: true, seed }, content))
        .flat()
        .map((quest) => quest.reward);
    const daily = rewards('daily', 10);
    const weekly = rewards('weekly', 10);
    // Herbs, minerals and the land's materials too (#458); no scroll a day, no Odłamki with the Rdzeń still shut.
    assert.deepEqual([...new Set(daily.map((reward) => reward.kind))].sort(), ['gold', 'herb', 'material', 'mineral', 'part', 'resource']);
    const gold = (list) => list.filter((reward) => reward.kind === 'gold').map((reward) => reward.amount);
    assert.ok(Math.min(...gold(weekly)) > Math.max(...gold(daily)), 'a weekly quest pays more');
    assert.ok(Math.min(...gold(rewards('daily', 40))) > Math.max(...gold(daily)), 'a higher level pays more');
    for (const reward of daily.filter((candidate) => candidate.kind === 'resource')) assert.ok(content.resourcesById[reward.id]);
    // Parts by the level's band: Ścinki at first, Rzemienie from level 25.
    assert.ok(daily.filter((reward) => reward.kind === 'part').every((reward) => reward.id === 'scraps'));
    assert.ok(rewards('daily', 30).filter((reward) => reward.kind === 'part').every((reward) => reward.id === 'straps'));
    assert.equal(questLevel(1, content).part, 'scraps');
    assert.equal(questLevel(499, content).fromLevel, 400);
  });

  test('#458: herbs and minerals the character knows from its professions, the land\'s materials, Odłamki Rdzenia only with the Rdzeń open, a Zwój utrwalenia only weekly or monthly', () => {
    const draw = (periodId, extra = {}, level = 120) =>
      Array.from({ length: 80 }, (_, seed) => drawQuests(periodId, { character: { ...newCharacter('warrior', { level, classLevel: level }), ...extra }, hasTable: true, seed }, content))
        .flat()
        .map((quest) => quest.reward);
    const professions = { herbalism: { level: 30 }, mining: { level: 45 } };
    const kindsOf = (list) => new Set(list.map((reward) => reward.kind));
    // No Odłamki before the Rdzeń opens, then some; the scroll never in a day's quests.
    assert.ok(!kindsOf(draw('monthly', { professions })).has('shards'));
    const open = draw('monthly', { professions, coreOpen: true });
    assert.ok(kindsOf(open).has('shards') && kindsOf(open).has('scroll'));
    assert.ok(!kindsOf(draw('daily', { professions, coreOpen: true })).has('scroll'));
    for (const reward of open.filter((entry) => entry.kind === 'scroll')) assert.equal(reward.id, content.quests.rewards.scroll);
    for (const reward of open.filter((entry) => entry.kind === 'shards')) assert.ok(reward.amount >= content.quests.rewards.monthly.shards.base * 0.5);
    // Herbs and minerals only those its professions' levels found, gems up to the top rarity.
    const weekly = draw('weekly', { professions });
    const herbs = weekly.filter((reward) => reward.kind === 'herb');
    const minerals = weekly.filter((reward) => reward.kind === 'mineral');
    assert.ok(herbs.length > 0 && minerals.length > 0);
    for (const reward of herbs) assert.ok(content.herbsById[reward.id].level <= 30, reward.id);
    const top = content.rarities.findIndex((rarity) => rarity.id === content.quests.rewards.mineralTop);
    for (const reward of minerals) {
      const mineral = content.mineralsById[reward.id];
      assert.ok(mineral.level <= 45, reward.id);
      if (mineral.kind === 'gem') assert.ok(content.rarities.findIndex((rarity) => rarity.id === mineral.rarity) <= top, reward.id);
    }
    // A higher level of the profession knows more, never less.
    const known = (list) => new Set(list.filter((reward) => reward.kind === 'herb').map((reward) => reward.id));
    assert.ok(known(draw('weekly', { professions: { herbalism: { level: 1 } } })).size <= known(weekly).size);
    // The land's materials: pieces of the creatures of the character's land.
    for (const reward of weekly.filter((entry) => entry.kind === 'material')) {
      const { materialId } = parseStack(reward.id);
      assert.ok(content.materialsById[materialId], reward.id);
      assert.ok(reward.amount >= 1);
    }
    // The window shows them with their names.
    const now = at('2026-12-18T12:00:00Z');
    const named = new Set();
    for (let seed = 0; seed < 40; seed++) {
      const context = { character: { ...newCharacter('warrior', { level: 120, classLevel: 120 }), professions, coreOpen: true }, hasTable: true, seed };
      for (const period of Object.values(questsView(currentQuests({}, context, now, content), now, content, null, 120))) {
        for (const { reward } of period.quests) {
          if (!['herb', 'mineral', 'material', 'scroll'].includes(reward.kind)) continue;
          assert.ok(reward.name && reward.name !== reward.id, JSON.stringify(reward));
          named.add(reward.kind);
        }
      }
    }
    assert.deepEqual([...named].sort(), ['herb', 'material', 'mineral', 'scroll']);
  });

  test('a period keeps its quests until midnight, then new ones come', () => {
    const context = { character: newCharacter('cleric'), hasTable: false, seed: 5 };
    const morning = at('2026-10-21T06:00:00Z');
    const stored = currentQuests({}, context, morning, content);
    assert.equal(stored.daily.period, '2026-10-21');
    assert.equal(stored.weekly.period, '2026-10-19');
    const busy = addQuestProgress(stored, { minutes: 15 });
    // Later that day the quests and their progress stay, also for a stronger character.
    const evening = currentQuests(busy, { ...context, character: newCharacter('cleric', { level: 9, classLevel: 8 }) }, at('2026-10-21T21:59:00Z'), content);
    assert.deepEqual(evening, busy);
    assert.ok(!questsStale(busy, at('2026-10-21T21:59:00Z'), content));
    // After midnight the day's quests are new and the week's stay.
    const next = currentQuests(busy, context, at('2026-10-21T22:00:00Z'), content);
    assert.ok(questsStale(busy, at('2026-10-21T22:00:00Z'), content));
    assert.equal(next.daily.period, '2026-10-22');
    assert.ok(next.daily.quests.every((quest) => quest.progress === 0));
    assert.equal(next.weekly, busy.weekly);
  });

  // The code review (0.2.71): a request begun before midnight and done after
  // another one of the new day drew the day before anew over the new day's
  // quests, which opened their rewards and chest again.
  test('the quests of a later period stay when a request\'s clock is earlier', () => {
    const context = { character: newCharacter('cleric'), hasTable: false, seed: 5 };
    const newDay = addQuestProgress(currentQuests({}, context, at('2026-10-21T22:30:00Z'), content), { minutes: 15 });
    assert.equal(newDay.daily.period, '2026-10-22');
    const late = at('2026-10-21T21:59:00Z');
    assert.ok(!questsStale(newDay, late, content));
    assert.deepEqual(currentQuests(newDay, context, late, content), newDay);
    // Missing quests still are stale.
    assert.ok(questsStale({ daily: newDay.daily }, late, content));
  });

  // The same for the Pustelnik's Punkty Czasu: a record of a later day
  // leaves nothing to buy, so it never goes back a day and opens the limit.
  test('the Pustelnik\'s record of a later day leaves nothing to buy when a request\'s clock is earlier', () => {
    const { daily } = content.settlement.hermit.timePoints;
    const late = at('2026-10-21T21:59:00Z');
    assert.equal(timePointsOffer({ day: '2026-10-22', count: daily }, late, content).left, 0);
    assert.equal(timePointsOffer({ day: '2026-10-22', count: 1 }, late, content).left, 0);
    assert.equal(timePointsOffer({ day: '2026-10-21', count: 10 }, late, content).left, daily - 10);
    assert.equal(timePointsOffer({ day: '2026-10-20', count: daily }, late, content).left, daily);
    assert.equal(timePointsOffer(null, late, content).left, daily);
  });

  test('a week drawn while it is under way asks for the days left of it, its rewards whole', () => {
    // The tester's new character on a Sunday (the author: "błąd mocny",
    // "ustaw na robienie do końca czasu pozostałego"): 1320 minutes of
    // explorations with 15 hours left.
    const context = { character: newCharacter('cleric'), hasTable: false, seed: 11 };
    const monday = currentQuests({}, context, at('2026-10-26T08:00:00Z'), unfactored).weekly;
    const sunday = currentQuests({}, context, at('2026-11-01T08:00:00Z'), unfactored).weekly;
    const thursday = currentQuests({}, context, at('2026-10-29T08:00:00Z'), unfactored).weekly;
    assert.deepEqual([monday.days, monday.scaled], [undefined, true]);
    assert.equal(sunday.days, 1);
    assert.equal(thursday.days, 4);
    // The same quests and rewards; fewer of each, the fewer days are left.
    assert.deepEqual(sunday.quests.map((quest) => [quest.kind, quest.reward]), monday.quests.map((quest) => [quest.kind, quest.reward]));
    const count = (period, kind) => period.quests.find((quest) => quest.kind === kind)?.count;
    // At level 1: 0.3 of 900–1800 minutes in the week, an hour on its last day.
    assert.ok(count(monday, 'explore') >= 240 && count(monday, 'explore') <= 540, String(count(monday, 'explore')));
    assert.equal(count(sunday, 'explore'), 60);
    assert.ok(count(thursday, 'explore') >= 120 && count(thursday, 'explore') <= 300 && count(thursday, 'explore') % 60 === 0);
    for (const period of [sunday, thursday]) {
      for (const quest of period.quests) assert.ok(quest.count >= 1 && quest.count <= count(monday, quest.kind), JSON.stringify(quest));
    }
    // The words under the week's quests.
    const view = questsView({ daily: currentQuests({}, context, at('2026-11-01T08:00:00Z'), content).daily, weekly: sunday }, at('2026-11-01T08:00:00Z'), content);
    assert.equal(view.weekly.late, 'Ten tydzień zaczął się dla Ciebie później, więc zadania są na 1 z 7 dni.');
    assert.equal(view.daily.late, undefined);
  });

  test('a week drawn before 0.0.73 is cut to the level\'s share and, for a character that came during it, the days left then; once', () => {
    // The tester's week as drawn before: a character of level 12 made on
    // Saturday, seen on Sunday.
    const saturday = at('2026-10-31T10:00:00Z');
    const now = at('2026-11-01T08:00:00Z');
    const character = newCharacter('cleric', { level: 12, classLevel: 12 });
    const context = { character, hasTable: false, seed: 11 };
    const quest = (kind, count, progress, extra = {}) => ({ kind, count, progress, reward: { kind: 'gold', amount: 50 }, claimed: false, ...extra });
    const stored = {
      daily: currentQuests({}, context, now, content).daily,
      weekly: {
        period: '2026-10-26',
        chest: false,
        quests: [quest('killAny', 150, 55), quest('explore', 1320, 270), quest('dailies', 4, 1), quest('unlock', 3, 3, { claimed: true })],
      },
    };
    const share = weekShare(12, 2, content);
    const late = currentQuests(stored, { ...context, createdAt: saturday }, now, content).weekly;
    assert.deepEqual([late.days, late.scaled], [2, true]);
    const [kills, minutes, ...rest] = late.quests;
    assert.deepEqual([kills.count, kills.progress], [Math.round(150 * share), Math.round(150 * share)]);
    assert.deepEqual([minutes.count, minutes.progress], [Math.max(60, Math.round((1320 * share) / 60) * 60), Math.max(60, Math.round((1320 * share) / 60) * 60)]);
    // The daily chests' quest has nothing to be drawn for in its place: it
    // goes, and the claimed one stays, so the week's chest opens.
    assert.deepEqual(rest, [stored.weekly.quests[3]]);
    assert.ok(chestReady(late));
    // Once: the cut week stays as it is.
    assert.equal(currentQuests({ ...stored, weekly: late }, { ...context, createdAt: saturday }, now, content).weekly, late);
    // A character there before the week began: the level's share only.
    const older = currentQuests(stored, { ...context, createdAt: at('2026-10-20T10:00:00Z') }, now, content).weekly;
    assert.equal(older.days, undefined);
    assert.equal(older.quests[1].count, Math.round((1320 * weekShare(12, 7, content)) / 60) * 60);
  });

  test('the day asks for creatures of the newest open inner region and the one before it, the week for none', () => {
    const character = newCharacter('cleric', { level: 23, classLevel: 27 });
    const targets = (periodId) =>
      new Set(
        Array.from({ length: 80 }, (_, seed) => drawQuests(periodId, { character, hasTable: true, seed }, content))
          .flat()
          .filter((quest) => quest.kind === 'kill')
          .map((quest) => quest.target),
      );
    assert.deepEqual([...targets('daily')].sort(), ['bat', 'black-stork', 'boar', 'imp', 'mossling', 'stag', 'stoneling', 'wildcat']);
    assert.deepEqual([...targets('weekly')], []);
  });

  test('a kept quest for a creature the class cannot reach is drawn anew, the others stay', () => {
    // As drawn on 28.10 before the creatures moved to inner regions of their
    // own (0.0.27): Wadera now lives only where class level 40 goes.
    const character = newCharacter('cleric', { level: 23, classLevel: 27 });
    const context = { character, hasTable: true, seed: 7 };
    const now = at('2026-10-28T18:00:00Z');
    const quest = (kind, target, extra = {}) => ({ kind, ...(target && { target }), count: 2, progress: 0, reward: { kind: 'gold', amount: 9 }, claimed: false, ...extra });
    const drawn = currentQuests({}, context, now, content);
    const stored = {
      ...drawn,
      daily: {
        ...drawn.daily,
        quests: [quest('kill', 'she-wolf'), quest('kill', 'stoneling'), quest('kill', 'spider', { progress: 2 }), quest('explore', null, { count: 60, progress: 60, claimed: true }), quest('salvage')],
      },
    };
    const healed = currentQuests(stored, context, now, content);
    const [fresh, ...kept] = healed.daily.quests;
    // A new quest the period does not ask for yet, from what the class may get.
    assert.notEqual(fresh.target, 'she-wolf');
    assert.ok(!['explore', 'salvage'].includes(fresh.kind) && fresh.target !== 'stoneling');
    assert.ok(fresh.kind !== 'kill' || ['bat', 'mossling', 'imp', 'boar', 'stag', 'wildcat', 'black-stork'].includes(fresh.target));
    assert.deepEqual([fresh.progress, fresh.claimed], [0, false]);
    // Reachable, done or claimed quests stay as they were.
    assert.deepEqual(kept, stored.daily.quests.slice(1));
    assert.equal(healed.weekly, stored.weekly);
    // The same every time, and nothing more once saved.
    assert.deepEqual(currentQuests(stored, context, now, content), healed);
    assert.equal(currentQuests(healed, context, now, content).daily, healed.daily);
  });

  test('beaten creatures, minutes and the table move the quests on, up to their count', () => {
    const quests = {
      daily: {
        period: '2026-10-25',
        chest: false,
        quests: [
          { kind: 'kill', target: 'wolf', count: 3, progress: 1, reward: { kind: 'gold', amount: 9 }, claimed: false },
          { kind: 'kill', target: 'fox', count: 2, progress: 0, reward: { kind: 'gold', amount: 9 }, claimed: false },
          { kind: 'explore', count: 30, progress: 25, reward: { kind: 'gold', amount: 9 }, claimed: false },
          { kind: 'process', count: 4, progress: 0, reward: { kind: 'gold', amount: 9 }, claimed: false },
          { kind: 'salvage', count: 1, progress: 0, reward: { kind: 'gold', amount: 9 }, claimed: false },
        ],
      },
      weekly: { period: '2026-10-19', chest: false, quests: [] },
    };
    const after = addQuestProgress(quests, { kills: { wolf: 5, viper: 2 }, minutes: 10 });
    assert.deepEqual(after.daily.quests.map((quest) => quest.progress), [3, 0, 30, 0, 0]);
    const table = addQuestProgress(after, { processed: 3, salvaged: 1 });
    assert.deepEqual(table.daily.quests.map((quest) => quest.progress), [3, 0, 30, 3, 1]);
    assert.ok(!chestReady(table.daily));
    const done = addQuestProgress(table, { kills: { fox: 2 }, processed: 9 });
    assert.ok(chestReady(done.daily));
    assert.ok(!chestReady(done.weekly), 'no quests, no chest');
    const claimed = withChest(withClaimed(done, 'daily', 1), 'daily');
    assert.deepEqual(claimed.daily.quests.map((quest) => quest.claimed), [false, true, false, false, false]);
    assert.equal(claimed.daily.chest, true);
    assert.equal(done.daily.chest, false);
  });

  test('only the creatures of won fights count as beaten', () => {
    const kills = huntKills({
      fights: [
        { won: true, enemies: [{ monsterId: 'wolf' }, { monsterId: 'wolf' }] },
        { won: true, enemies: [{ monsterId: 'fox' }] },
        { won: false, enemies: [{ monsterId: 'bear' }] },
      ],
    }, content);
    assert.deepEqual(kills, { wolf: 2, fox: 1 });
    const hunt = simulateHunt({ character: newCharacter('warrior'), equipped: [], name: 'Test', areaId: 'windfalls-edge', minutes: 30, seed: 'zadania' }, content);
    const beaten = Object.values(huntKills(hunt, content)).reduce((sum, count) => sum + count, 0);
    const won = hunt.fights.filter((fight) => fight.won === true).reduce((sum, fight) => sum + fight.enemies.length, 0);
    assert.equal(beaten, won);
  });

  test('an exploration tracks the creatures the quests still ask for, if they live there', () => {
    const quest = (kind, target, progress = 0) => ({ kind, ...(target && { target }), count: 3, progress, reward: { kind: 'gold', amount: 5 }, claimed: false });
    const quests = {
      daily: { period: 'd', quests: [quest('kill', 'badger'), quest('kill', 'wolf', 3), quest('kill', 'bear'), quest('explore'), quest('killAny')], chest: false },
      weekly: { period: 'w', quests: [quest('kill', 'badger', 1), quest('kill', 'viper')], chest: false },
    };
    assert.deepEqual(questCreatures(quests, content.areasById['windfalls-edge']), ['badger']);
    assert.deepEqual(questCreatures(quests, content.areasById['glade-heart']), ['bear']);
  });

  test('the weekly chest holds an item of the level for the class, its rarity by the level', () => {
    const counts = {};
    for (let i = 0; i < 300; i++) {
      const item = chestItem({ level: 12, classId: 'mage' }, ['weapon', 'chest'], createRng(`skrzynia-${i}`), content);
      assert.equal(item.level, 12);
      assert.ok(canUse(item.base, 'mage', content));
      counts[item.rarity] = (counts[item.rarity] ?? 0) + 1;
    }
    assert.deepEqual(Object.keys(counts).sort(), Object.keys(questLevel(12, content).chestRarities).sort());
    const late = chestItem({ level: 120, classId: 'warrior' }, [], createRng('późno'), content);
    assert.ok(Object.keys(questLevel(120, content).chestRarities).includes(late.rarity));
  });

  test('the weekly chest may hold the Otoczak from class level 10, wherever the character explores', () => {
    const worn = content.slots.map((slot) => slot.id).filter((id) => id !== 'talisman');
    const talismans = (classLevel) =>
      Array.from({ length: 300 }, (_, i) => chestItem({ level: 12, classId: 'mage', classLevel }, worn, createRng(`tydzień-${i}`), content))
        .filter((item) => item.slot === 'talisman')
        .map((item) => item.base);
    assert.ok(!talismans(9).includes('holed-stone'));
    assert.ok(talismans(10).includes('holed-stone'));
  });

  test('the creatures of the place the quests are about name the affixes in the weekly chest', () => {
    const area = questArea({ classLevel: 1 }, content);
    const living = new Set(areaDangers(area, content).map((danger) => danger.monsterId));
    let affixes = 0;
    for (let i = 0; i < 200; i++) {
      const item = chestItem({ level: 30, classId: 'cleric', classLevel: 1 }, [], createRng(`skrzynia-miejsca-${i}`), content);
      for (const affix of item.affixes) {
        assert.ok(living.has(affix.monster), affix.monster);
        affixes += 1;
      }
    }
    assert.ok(affixes > 100);
  });

  test('quests read in Polish, with the noun to go with the number', () => {
    assert.deepEqual([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 102, 112].map((count) => countedForm(count, ['wilka', 'wilki', 'wilków'])), [
      'wilka', 'wilki', 'wilki', 'wilków', 'wilków', 'wilków', 'wilków', 'wilków', 'wilki', 'wilków', 'wilki', 'wilków',
    ]);
    const text = (quest) => questText({ progress: 0, ...quest }, content);
    assert.equal(text({ kind: 'kill', target: 'wolf', count: 3 }), 'Pokonaj 3 wilki.');
    assert.equal(text({ kind: 'kill', target: 'viper', count: 1 }), 'Pokonaj 1 żmiję.');
    assert.equal(text({ kind: 'kill', target: 'lynx', count: 5 }), 'Pokonaj 5 rysiów.');
    assert.equal(text({ kind: 'explore', count: 45 }), 'Spędź na wyprawach łącznie 45 minut.');
    assert.equal(text({ kind: 'process', count: 2 }), 'Przerób na Stole rozbiórki 2 materiały.');
    assert.equal(text({ kind: 'salvage', count: 1 }), 'Rozbierz na Stole rozbiórki 1 przedmiot.');
    assert.deepEqual([1, 3, 12].map((count) => text({ kind: 'killAny', count })), [
      'Pokonaj łącznie 1 stwora.', 'Pokonaj łącznie 3 stwory.', 'Pokonaj łącznie 12 stworów.',
    ]);
    for (const monster of Object.values(content.monstersById)) assert.equal(monster.counted.length, 3, monster.id);
    // A creature the character has not met yet keeps its secret, as on the list of dangers.
    assert.equal(questText({ kind: 'kill', target: 'viper', count: 1, progress: 0 }, content, ['wolf']), 'Pokonaj 1 ???.');
    assert.equal(questText({ kind: 'kill', target: 'wolf', count: 3, progress: 0 }, content, ['wolf']), 'Pokonaj 3 wilki.');
    assert.equal(questText({ kind: 'explore', count: 45, progress: 0 }, content, []), 'Spędź na wyprawach łącznie 45 minut.');
  });

  test('the page gets each period with its end, its quests and its chest', () => {
    const now = at('2026-10-25T10:00:00Z');
    // A day drawn with a quest for the time of explorations.
    const draw = (seed) => currentQuests({}, { character: newCharacter('shadow'), hasTable: false, seed }, now, content);
    const quests = draw([...Array(20).keys()].find((seed) => draw(seed).daily.quests.some((quest) => quest.kind === 'explore')));
    const view = questsView(addQuestProgress(quests, { minutes: 240 }), now, content);
    assert.deepEqual(Object.keys(view), ['daily', 'weekly', 'monthly']);
    assert.equal(view.daily.name, 'Dzienne');
    assert.equal(iso(view.daily.endsAt), '2026-10-25T23:00:00.000Z');
    assert.equal(iso(view.monthly.endsAt), '2026-10-31T23:00:00.000Z');
    assert.deepEqual(view.weekly.chest, { ...content.quests.periods.weekly.chest, gold: 0, ready: false, opened: false });
    const explore = view.daily.quests.find((quest) => quest.kind === 'explore');
    assert.ok(explore.done && !explore.claimed && explore.progress === explore.count);
    assert.deepEqual(view.daily.quests.map((quest) => quest.index), [0, 1, 2, 3, 4]);
    assert.ok(view.daily.quests.filter((quest) => quest.kind === 'kill').every((quest) => quest.monsterId && quest.text.startsWith('Pokonaj')));
    // A quest of a creature no longer in the data is left out, the others keep their places.
    const gone = { ...quests, daily: { ...quests.daily, quests: [{ ...quests.daily.quests[0], kind: 'kill', target: 'dragon' }, ...quests.daily.quests.slice(1)] } };
    assert.deepEqual(questsView(gone, now, content).daily.quests.map((quest) => quest.index), [1, 2, 3, 4]);
  });
});

describe('the confirmation mail', () => {
  test('names the player, the link and the Punkty Systemu, as text and as a page', () => {
    const link = 'https://insightrpg.com/api/auth/confirm?token=abc&x=<y>';
    const mail = confirmationEmail({ login: 'Karol_97', link }, content);
    assert.equal(mail.subject, 'Potwierdź adres e-mail w grze Insight');
    assert.match(mail.text, /^Cześć, Karol_97!/);
    assert.ok(mail.text.includes(`\n\n${link}\n\n`));
    assert.match(mail.text, /dostaniesz 10 Punktów Systemu/);
    // The page escapes what it shows, the link too.
    assert.ok(mail.html.includes('href="https://insightrpg.com/api/auth/confirm?token=abc&amp;x=&lt;y&gt;"'));
    assert.ok(!mail.html.includes('<y>'));
    assert.match(mail.html, />Potwierdź adres e-mail</);
  });
});
