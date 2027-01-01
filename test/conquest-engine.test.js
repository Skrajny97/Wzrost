// Podbój's rules in the engine (src/engine/conquest.js; data/guilds.json
// `conquest`; 1415–1428, 1433–1436): the map's copies by the guilds that
// play, the guardians' bars by a guild's active members and level, the
// defenders chosen, the race for a free territory as a guild sees it, the
// hours of a hold each member has with the bonus, and the loot: an hour's
// package of each kind at the character's level, what the taking, the hours and
// an attack bring of it, the bonus, the chests it gathers in, and one drawn.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  conquestBonus,
  conquestChest,
  conquestCopies,
  conquestDefenders,
  conquestEndsAt,
  conquestGuardianArea,
  conquestGuardianFight,
  conquestGuardianHp,
  conquestHourly,
  conquestKind,
  conquestMaterialOdds,
  conquestPayout,
  conquestRace,
  conquestRareOdds,
  conquestShares,
  conquestSurplus,
  conquestTerritoryName,
  conquestWaiting,
  conquestWorth,
  crewHpGrowth,
  cropsPerHour,
  expectedFish,
  expectedHerbs,
  gateMeasure,
  gateStrength,
  gateTypical,
  goodsEmpty,
  parseStack,
  rarerOdds,
  strikeHpGrowth,
  veinGoldPerHour,
} from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const rules = content.guilds.conquest;
const HOUR = 3600000;
const rank = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
// A member who practised the four gathering professions up to `level`
// (#463: the chests give only the goods the professions revealed).
const skilled = (level) => Object.fromEntries(['herbalism', 'fishing', 'farming', 'mining'].map((id) => [id, { level }]));

describe('Podbój: the map, the guardians and the defenders', () => {
  // Every started 9 guilds (1427 C) till 0.6.83, every started 5 till
  // 0.8.31 (the author, 9.12.2026: "kopie były częstsze niż jedna na każde
  // rozpoczęte 9 gildii (może 5-6?)"), every started 6 till 0.8.40 (the author,
  // 19.12.2026: "Zamiast 5 gildii z 3 członkami daj 6"), every started 7
  // since (21.12.2026: "z liczby 6 gildii na 7, bo jest za łatwo").
  test('one copy of each kind for every started 7 guilds that qualify, at least one', () => {
    assert.equal(rules.guildsPerCopy, 7);
    assert.deepEqual(
      [0, 1, 7, 8, 14, 15, 40].map((guilds) => conquestCopies(guilds, content)),
      [1, 1, 1, 2, 2, 3, 6],
    );
    assert.equal(conquestTerritoryName('mine', 2, content), 'Kopalnia II');
    assert.equal(conquestTerritoryName('obelisk', 1, content), 'Obelisk Systemu I');
    assert.equal(conquestKind('altar', content).monster, 'veles');
    assert.equal(conquestKind('nowhere', content), null);
    // A copy too many (22.12.2026): only over what the guilds call for.
    assert.deepEqual(
      [[1, 0], [2, 7], [2, 8], [3, 8], [2, 0]].map(([copies, qualifying]) => conquestSurplus({ copies, qualifying }, content)),
      [false, true, false, true, true],
    );
  });

  test("a territory taken has 24 hours, a surplus copy taken from another guild the clock it had", () => {
    const now = 1_000_000_000;
    const whole = now + rules.holdHours * HOUR;
    assert.equal(conquestEndsAt({ now, endsAt: null, surplus: false }, content), whole);
    assert.equal(conquestEndsAt({ now, endsAt: now + 5 * HOUR, surplus: false }, content), whole);
    assert.equal(conquestEndsAt({ now, endsAt: now + 5 * HOUR, surplus: true }, content), now + 5 * HOUR);
    // From the System it has no clock to keep, and never more than 24 hours.
    assert.equal(conquestEndsAt({ now, endsAt: null, surplus: true }, content), whole);
    assert.equal(conquestEndsAt({ now, endsAt: now + 90 * HOUR, surplus: true }, content), whole);
  });

  test("a guardian's bar: kind.attacks real attacks of each active member by its strength, in HP at the guild's level, grown with the crew, and never less than leastAttacks", () => {
    // The author, 29.12.2026: „Strażnicy Podboju nie mogą być tak silni, skoro graczy tak łatwo
    // tłuc”: some 4, 6 and 8 attacks of a guild of 38, as three took a territory from players.
    assert.deepEqual([...new Set(rules.kinds.map((kind) => kind.attacks))].sort(), [0.08, 0.12, 0.17]);
    for (const kind of rules.kinds) {
      assert.ok(content.monstersById[kind.monster], kind.monster);
      assert.ok(content.areasById[conquestGuardianArea(kind.monster, content)], kind.id);
      const bar = (strengths, level = 120) => conquestGuardianHp({ strengths, level, kind }, content);
      const one = bar([1]);
      assert.equal(one, Math.round(rules.leastAttacks * gateTypical(120, content)));
      const crew = Array.from({ length: 37 }, () => 1);
      assert.equal(bar(crew), Math.round(37 * kind.attacks * gateTypical(120, content) * crewHpGrowth(37, content)));
      assert.equal(crewHpGrowth(37, content), strikeHpGrowth(content));
      // A member who hits half as hard asks for half as much; no active member counts as one usual.
      const weak = Array.from({ length: 74 }, () => 0.5);
      assert.ok(Math.abs(bar(weak) / bar(crew) - crewHpGrowth(74, content) / crewHpGrowth(37, content)) < 0.001);
      assert.equal(bar([]), one);
      assert.ok(bar([1], 200) > one);
    }
    // The places of the guardians: a champion's own area, an elite's region.
    assert.equal(content.areasById[conquestGuardianArea('koschei', content)].champion, 'koschei');
  });

  test("an attack on a guardian: never more than the bar holds, its fight to play back, stronger with the attack's power", () => {
    const player = typicalCharacter('warrior', 150, content);
    const kind = conquestKind('altar', content);
    const maxHp = conquestGuardianHp({ strengths: [1, 1, 1, 1], level: 150, kind }, content);
    const guardian = { monsterId: kind.monster, level: 150, hp: maxHp, maxHp };
    const plain = conquestGuardianFight({ character: player.character, equipped: player.equipped, name: 'Ala', guardian, seed: 'cios' }, content);
    assert.ok(plain.damage > 0 && plain.damage <= maxHp);
    assert.ok(plain.replay.events.length > 0 && plain.replay.allies.length === 1 && plain.replay.enemies.length === 1);
    const harder = conquestGuardianFight({ character: player.character, equipped: player.equipped, name: 'Ala', guardian, seed: 'cios', power: 1.5 }, content);
    assert.ok(harder.damage > plain.damage);
    // The last bit of a bar: the attack takes what is left.
    const last = conquestGuardianFight({ character: player.character, equipped: player.equipped, name: 'Ala', guardian: { ...guardian, hp: 3 }, seed: 'cios' }, content);
    assert.equal(last.damage, 3);
  });

  // Until 27.12.2026 a guild of 37 felled the guardian of an ordinary
  // territory with one attack of one member (3734), then until 0.8.103 with some forty.
  test('a guild of every level fells an ordinary guardian with some four attacks, a weak member as useful as a strong one', () => {
    const kind = conquestKind('forest', content);
    const classes = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
    const guild = Array.from({ length: 40 }, (_, index) => playerOf('realistic', classes[index % classes.length], 30 * (1 + (index % 10)), content, index % 8));
    const boss = { monsterId: kind.monster, areaId: conquestGuardianArea(kind.monster, content) };
    const strengths = guild.map(({ character, equipped }, index) => gateStrength(gateMeasure({ character, equipped, name: 'x', boss, seed: `m${index}` }, content), [], content));
    const level = 165;
    const maxHp = conquestGuardianHp({ strengths, level, kind }, content);
    const parts = guild.map(({ character, equipped }, index) => conquestGuardianFight({ character, equipped, name: 'x', guardian: { monsterId: kind.monster, level, hp: maxHp, maxHp }, seed: `a${index}` }, content).damage / maxHp);
    const attacks = guild.length / parts.reduce((sum, one) => sum + one, 0);
    const asked = kind.attacks * guild.length * crewHpGrowth(guild.length, content);
    assert.ok(attacks > 0.8 * asked && attacks < 1.25 * asked, `${attacks} ${asked}`);
    assert.ok(attacks > 3 && attacks < 6, `${attacks}`);
    // Nobody fells it with one attack, and those of level 30 help as the others do.
    const told = parts.map((one) => one.toFixed(3)).join(' ');
    assert.ok(Math.max(...parts) < 1 && parts[0] > 0.3 / attacks, told);
  });

  test("the defenders: who dealt the guardian the most, then the strongest active members, then the others, of the guild's members only", () => {
    const members = [
      { id: 1, level: 90, active: true },
      { id: 2, level: 150, active: true },
      { id: 3, level: 200, active: false },
      { id: 4, level: 120, active: true },
      { id: 5, level: 60, active: true },
    ];
    // Character 9 left the guild: its hits count for nobody.
    const hits = [
      { characterId: 5, damage: 400 },
      { characterId: 9, damage: 900 },
      { characterId: 1, damage: 300 },
      { characterId: 5, damage: 100 },
    ];
    assert.deepEqual(conquestDefenders({ hits, members }, 3), [5, 1, 2]);
    assert.deepEqual(conquestDefenders({ hits: [], members }, 3), [2, 4, 1]);
    assert.deepEqual(conquestDefenders({ hits: [], members: members.slice(2, 3) }, 3), [3]);
  });

  test('the race (1435 B): the other guilds that have struck the guardian, and the largest share of its bar one of them has knocked off', () => {
    const bars = [
      { guildId: 1, hp: 500, maxHp: 1000 },
      { guildId: 2, hp: 100, maxHp: 400 },
      { guildId: 3, hp: 900, maxHp: 900 },
    ];
    assert.deepEqual(conquestRace(bars, 1), { others: 1, leader: 0.75 });
    assert.deepEqual(conquestRace(bars, 2), { others: 1, leader: 0.5 });
    assert.deepEqual(conquestRace(bars, 7), { others: 2, leader: 0.75 });
    assert.deepEqual(conquestRace([], 1), { others: 0, leader: 0 });
  });

  test("a hold's pay: each member's hours in the guild while it held the territory, and the bonus after 12 hours in a row", () => {
    const from = Date.UTC(2026, 11, 1, 10);
    const to = from + rules.holdHours * HOUR;
    const members = [
      { id: 1, joinedAt: 0 },
      { id: 2, joinedAt: to - 13 * HOUR },
      { id: 3, joinedAt: to - 11.5 * HOUR },
      { id: 4, joinedAt: to + HOUR },
    ];
    assert.deepEqual(conquestPayout({ from, to, members }, content), [
      { id: 1, hours: 24, bonus: true },
      { id: 2, hours: 13, bonus: true },
      { id: 3, hours: 11.5, bonus: false },
    ]);
    // Taken back after 10 hours: no bonus for anybody.
    assert.deepEqual(conquestPayout({ from, to: from + 10 * HOUR, members: members.slice(0, 1) }, content), [{ id: 1, hours: 10, bonus: false }]);
  });
});

// The yield of a kind's hour (#535): its package times this.
const yieldOf = (id) => rules.kinds.find((kind) => kind.id === id).yield ?? 1;

describe("Podbój's loot (1424 A)", () => {
  test("an hour of each kind at the character's level: the Kopalnia's gems only up to epic, the Kuźnia's parts, the Ołtarz's pieces, the Obelisk's scrolls", () => {
    const top = rank(rules.package.topRarity);
    for (const level of [1, 60, 150, 400]) {
      const craft = Math.min(level, content.professionsById.herbalism.maxLevel);
      const known = skilled(craft);
      for (const kind of rules.kinds) {
        const hourly = conquestHourly(kind.id, level, level, content, known);
        assert.ok(hourly.length > 0 && hourly.every((entry) => entry.count > 0 && entry.name), `${level} ${kind.id}`);
      }
      for (const entry of conquestHourly('mine', level, level, content, known)) {
        const mineral = content.mineralsById[entry.id];
        assert.ok(mineral.kind !== 'gem' || rank(mineral.rarity) <= top, `${level} ${entry.id}`);
      }
      const parts = conquestHourly('forge', level, level, content);
      assert.ok(Math.abs(parts.reduce((sum, entry) => sum + entry.count, 0) - rules.package.parts.count * yieldOf('forge')) < 1e-9);
      assert.ok(parts.every((entry) => rank(content.partsById[entry.id].rarity) <= rank('epic')));
      assert.deepEqual(
        conquestHourly('altar', level, level, content).map((entry) => entry.count),
        [rules.package.materials * yieldOf('altar')],
      );
      // #535: 8 Zwojów utrwalenia for a whole hold, 16 since 0.8.124.
      assert.deepEqual(conquestHourly('obelisk', level, level, content), [{ kind: 'scroll', id: 'steady-scroll', name: content.workshop.steadyScroll.name, count: 16 / rules.holdHours }]);
      // #419: the Puszcza's herbs, the Jezioro's fish and the Łany's crops
      // are `professionMinutes` of the profession's hour shared among all
      // the goods known, as the profession shared it before 0.8.49 (3044),
      // not each good's whole share.
      const total = (kind) => conquestHourly(kind, level, level, content, known).filter((entry) => entry.kind !== 'resource').reduce((sum, entry) => sum + entry.count, 0);
      const gathered = (expected) => Object.values(expected).reduce((sum, one) => sum + one.expected, 0);
      const herbIds = content.herbs.filter((herb) => herb.level <= craft).map((herb) => herb.id);
      // The Zagajnik's own #535 yield is not the Puszcza's.
      assert.ok(Math.abs(total('forest') - (yieldOf('forest') / content.gathering.yield) * gathered(expectedHerbs(herbIds, rules.package.professionMinutes, craft, content)) / herbIds.length) < 1e-9, `${level} forest`);
      const fishIds = content.fish.filter((fish) => fish.level <= craft).map((fish) => fish.id);
      assert.ok(Math.abs(total('lake') - (yieldOf('lake') / content.fishing.yield) * gathered(expectedFish(fishIds, rules.package.professionMinutes, craft, content)) / fishIds.length) < 1e-9, `${level} lake`);
    }
    // More gold, wood and stone a level higher.
    assert.ok(conquestHourly('treasury', 200, 200, content)[0].count > conquestHourly('treasury', 100, 100, content)[0].count);
  });

  test('the bonus: a rare piece of the Ołtarz, the Kuźnia and the Kopalnia, mythic or divine only from level 150; hours more of the Skarbiec and the Kamieniołom; the rarest good of the others', () => {
    for (const level of [1, 149, 150, 200, 300, 400]) {
      const odds = conquestRareOdds(level, content);
      assert.ok(Math.abs(odds.reduce((sum, one) => sum + one.share, 0) - 1) < 1e-9);
      const rare = odds.filter((one) => one.rarity === 'mythic' || one.rarity === 'divine');
      assert.equal(rare.length > 0, level >= 150, `${level}`);
      for (const kind of ['forge', 'altar']) assert.deepEqual(conquestBonus(kind, level, content), { rare: odds });
      // The Kopalnia's gem is Górnictwo's: by the odds as they are written.
      const step = rules.package.bonus.rare.findLast((one) => one.fromLevel <= level);
      assert.deepEqual(conquestBonus('mine', level, content).rare.map((one) => [one.rarity, Math.round(one.share * 100)]), Object.entries(step.rarities));
    }
    assert.deepEqual(conquestBonus('treasury', 100, content), { hours: rules.package.bonus.hours });
    assert.deepEqual(conquestBonus('quarry', 100, content), { hours: rules.package.bonus.hours });
    const [herb] = conquestBonus('forest', 100, content, skilled(100)).items;
    assert.equal(herb.id, content.herbs.filter((one) => one.level <= 100).at(-1).id);
    assert.equal(herb.count, rules.package.bonus.best);
    assert.deepEqual(conquestBonus('obelisk', 100, content).items.map((item) => [item.id, item.count]), [['ward-scroll', 4]]);
  });

  test('#463: the herbs, fish, crops and minerals of ten minutes of the profession, but only those the member found in it', () => {
    // The author: „Niech skrzynie z Podbojów dają wieksze ilości (np. ziół
    // czy kruszców) ale tylko te które gracz ma już odkryte przy pomocy
    // Profesji” (18.12.2026).
    // Twice the 5 minutes the package had then; its own are 10 too since
    // 0.8.124, and the professions' stay as they were.
    assert.equal(rules.package.professionMinutes, 10);
    const level = 200;
    const craft = Math.min(level, content.professionsById.herbalism.maxLevel);
    const lists = { forest: content.herbs, lake: content.fish, fields: content.crops };
    for (const [profession, low] of [['herbalism', 1], ['herbalism', 12], ['fishing', 20]]) {
      const kind = { herbalism: 'forest', fishing: 'lake' }[profession];
      const known = lists[kind].filter((good) => good.level <= low);
      const hourly = conquestHourly(kind, level, level, content, { [profession]: { level: low } });
      const goods = hourly.filter((entry) => entry.kind !== 'resource');
      // Only the goods found up to the member's level of the profession,
      // the rarest one of them by name, the others together.
      assert.ok(goods.every((entry) => entry.id === null || known.some((good) => good.id === entry.id)), `${profession} ${low}: ${goods.map((entry) => entry.id)}`);
      assert.equal(goods[0].id, known.at(-1).id, `${profession} ${low}`);
      // The same profession's hour, shared among fewer goods.
      const expected = (kind === 'forest' ? expectedHerbs : expectedFish)(known.map((good) => good.id), rules.package.professionMinutes, craft, content);
      const sum = Object.values(expected).reduce((total, one) => total + one.expected, 0) / known.length;
      const own = kind === 'forest' ? content.gathering.yield : content.fishing.yield;
      assert.ok(Math.abs(goods.reduce((total, entry) => total + entry.count, 0) - (yieldOf(kind) / own) * sum) < 1e-9, `${profession} ${low}`);
      // The bonus: the rarest the member knows.
      assert.equal(conquestBonus(kind, level, content, { [profession]: { level: low } }).items[0].id, known.at(-1).id);
    }
    // Never practised: the profession's first goods only.
    assert.ok(conquestHourly('fields', level, level, content).every((entry) => entry.id === null || content.cropsById[entry.id].level <= 1));
    // The Kopalnia: each mineral found in Górnictwo, twice what the
    // package's minutes of digging give, none the member has not found.
    for (const mining of [1, 30, craft]) {
      const hourly = conquestHourly('mine', level, level, content, { mining: { level: mining } });
      assert.ok(hourly.length > 0, `${mining}`);
      for (const entry of hourly) {
        const mineral = content.mineralsById[entry.id];
        assert.ok(mineral.level <= mining, `${mining} ${entry.id}`);
      }
    }
    const few = conquestHourly('mine', level, level, content, { mining: { level: 1 } }).length;
    const many = conquestHourly('mine', level, level, content, { mining: { level: craft } }).length;
    assert.ok(many > few, `${few} ${many}`);
    // A chest of the Puszcza of a member at herbalism 1: only its herbs.
    for (let n = 0; n < 20; n++) {
      const { herbs } = conquestChest({ kind: 'forest', level, classLevel: level, hours: 24, bonuses: 1, seed: `puszcza${n}`, professions: { herbalism: { level: 1 } } }, content);
      assert.ok(Object.keys(herbs).length > 0 && Object.keys(herbs).every((id) => content.herbsById[id].level <= 1), Object.keys(herbs).join());
    }
  });

  test('a chest: whole pieces of its hours of loot, the same for the same seed; the bonus as many times as it came', () => {
    const chest = (kind, hours, bonuses, seed = 'skrzynia') => conquestChest({ kind, level: 150, classLevel: 170, hours, bonuses, seed }, content);
    assert.deepEqual(chest('altar', 24, 1), chest('altar', 24, 1));
    // The Ołtarz: 24 pieces of the land's materials for a whole day's loot
    // (12 since #535 till 0.8.124), one more with the bonus, three with three.
    const pieces = (goods) => Object.values(goods.materials).reduce((sum, count) => sum + count, 0);
    assert.equal(pieces(chest('altar', 24, 0)), 24);
    assert.equal(pieces(chest('altar', 24, 1)), 25);
    assert.equal(pieces(chest('altar', 72, 3)), 75);
    // The Kuźnia: 6 parts an hour of loot.
    const parts = Object.values(chest('forge', 24, 0).parts).reduce((sum, count) => sum + count, 0);
    assert.ok(parts >= 141 && parts <= 147, `${parts}`);
    // The Skarbiec: gold, 6 hours of loot more with the bonus.
    const gold = chest('treasury', 24, 0).gold;
    const hourly = conquestHourly('treasury', 150, 170, content)[0].count;
    assert.ok(Math.abs(gold - 24 * hourly) <= 1);
    assert.ok(Math.abs(chest('treasury', 24, 1).gold - 30 * hourly) <= 1);
    assert.ok(Math.abs(chest('treasury', 48, 2).gold - 60 * hourly) <= 1);
    // The Obelisk: 16 Zwojów utrwalenia for a whole day's loot, 4 Zwoje
    // ochronne with the bonus (8 and 2 since #535 till 0.8.124).
    assert.deepEqual(chest('obelisk', 24, 1).scrolls, { 'steady-scroll': 16, 'ward-scroll': 4 });
    assert.deepEqual(chest('obelisk', 12, 0).scrolls, { 'steady-scroll': 8 });
    assert.deepEqual(chest('obelisk', 24, 2).scrolls, { 'steady-scroll': 16, 'ward-scroll': 8 });
    // The Jezioro: its fish in the Spiżarnia, the Łany's crops too.
    assert.ok(Object.keys(chest('lake', 10, 0).pantry).every((id) => content.fishById[id]));
    assert.ok(Object.keys(chest('fields', 10, 0).pantry).every((id) => content.cropsById[id]));
    assert.ok(Object.keys(chest('forest', 10, 0).herbs).every((id) => content.herbsById[id]));
    // Next to nothing in it: maybe nothing, as no chest the game opens is.
    assert.ok(goodsEmpty(conquestChest({ kind: 'obelisk', level: 150, classLevel: 170, hours: 0.01, seed: 'nic' }, content)));
  });

  test('#535: more of each kind, the Kamieniołom\'s veins of gold, the Skarbiec\'s Time Points', () => {
    // The author (20.12.2026): Kamieniołom 3 times, Puszcza 1.5, Kuźnia
    // 1.5, Ołtarz 2, Skarbiec 3, Jezioro 1.5, Łany 1.5 times what they gave;
    // the Kopalnia as it was. The professions' own new yields (Rolnictwo 2,
    // Zielarstwo and Rybołówstwo 1.5) are not in them.
    assert.deepEqual(
      Object.fromEntries(rules.kinds.map((kind) => [kind.id, kind.yield ?? 1])),
      { mine: 1, forest: 1.5, quarry: 3, forge: 1.5, altar: 2, treasury: 3, lake: 1.5, fields: 1.5, obelisk: 1 },
    );
    assert.deepEqual([content.farming.yield, content.gathering.yield, content.fishing.yield], [2, 1.5, 1.5]);
    const crops = conquestHourly('fields', 200, 200, content).reduce((sum, entry) => sum + entry.count, 0);
    const firstCrops = content.crops.filter((crop) => crop.level <= 1);
    const before = firstCrops.reduce((sum, crop) => sum + cropsPerHour(crop, Math.min(200, ...['herbalism', 'fishing', 'farming', 'mining'].map((id) => content.professionsById[id].maxLevel)), content), 0) / firstCrops.length;
    assert.ok(Math.abs(crops - 1.5 * before * (rules.package.professionMinutes / 60)) < 1e-9, `${crops} ${before}`);
    // The Kamieniołom: its stone and iron ore, and gold of veins as
    // Górnictwo strikes them, 20 minutes of digging an hour of loot (10 till
    // 0.8.124).
    const level = 150;
    const quarry = conquestHourly('quarry', level, level, content);
    assert.deepEqual(quarry.map((entry) => [entry.kind, entry.id]), [['resource', 'stone'], ['resource', 'iron-ore'], ['gold', 'veins']]);
    assert.ok(Math.abs(quarry[2].count - veinGoldPerHour(level, content) / 3) < 1e-9);
    let gold = 0;
    let none = 0;
    for (let n = 0; n < 400; n++) {
      const chest = conquestChest({ kind: 'quarry', level, classLevel: level, hours: 24, seed: `zyly${n}` }, content);
      gold += chest.gold;
      if (chest.gold === 0) none += 1;
      assert.ok(chest.resources.stone > 0 && chest.resources['iron-ore'] > 0);
    }
    // On average the hour's gold of the veins; a whole day's loot always has
    // some (16 veins on average, as countEvents draws them).
    assert.ok(Math.abs(gold / 400 - 24 * quarry[2].count) < 0.05 * 24 * quarry[2].count, `${gold / 400} vs ${24 * quarry[2].count}`);
    assert.equal(none, 0);
    // The Skarbiec: a whole day's loot always with 1–15 Time Points (half the
    // time till 0.8.124), a quarter of it in one of four, as the page says,
    // twice the day's twice; none of the other kinds'.
    const points = (hours, kind = 'treasury') => Array.from({ length: 1000 }, (_, n) => conquestChest({ kind, level, classLevel: level, hours, seed: `czas${n}` }, content).timePoints ?? 0);
    const whole = points(24);
    assert.ok(whole.every((count) => count >= 1 && count <= 15 && Number.isInteger(count)));
    assert.ok(new Set(whole).has(1) && new Set(whole).has(15));
    const share = (list) => list.filter((count) => count > 0).length / list.length;
    assert.ok(Math.abs(share(points(6)) - 0.25) < 0.05, `${share(points(6))}`);
    const mean = (list) => list.reduce((sum, count) => sum + count, 0) / list.length;
    assert.ok(points(48).every((count) => count >= 2 && count <= 30) && Math.abs(mean(points(48)) - 2 * mean(whole)) < 1);
    assert.equal(share(points(24, 'altar')), 0);
    // Time Points alone are not an empty chest.
    assert.ok(!goodsEmpty({ gold: 0, resources: {}, materials: {}, parts: {}, minerals: {}, herbs: {}, pantry: {}, scrolls: {}, timePoints: 3 }));
  });

  test("the Ołtarz's rare piece: a mythic one is the land's elite's trophy, a divine one its champion's", () => {
    const region = content.regionsById[content.areas.find((area) => area.minLevel <= 300 && 300 <= area.maxLevel).regionId];
    const champion = region.areas.map((area) => area.champion).find(Boolean);
    const seen = new Set();
    for (let n = 0; n < 200; n++) {
      const { materials } = conquestChest({ kind: 'altar', level: 300, classLevel: 320, hours: 12, bonuses: 1, seed: `oltarz${n}` }, content);
      for (const key of Object.keys(materials)) {
        const { materialId, rarityId } = parseStack(key);
        if (rarityId === 'mythic') assert.equal(materialId, content.materialsByMonster[region.elite].id, key);
        if (rarityId === 'divine') assert.equal(materialId, content.materialsByMonster[champion].id, key);
        seen.add(rarityId);
      }
    }
    assert.ok(seen.has('mythic') && seen.has('divine'), [...seen].join());
  });
});

// 4032-A, accepted by the author on 1.01.2027: a player's words on the chests of
// short holds („nagrody za podbicie terenu (…) potrafią być komiczne”), and the
// author's own: „plus zwiększone ilości wszystkich łupów i ich rzadkość (poza
// ziołami itp. które są zależne od profesji) około 2-krotnie”.
describe('Podbój: loot for the taking, the hours and the attacks (4032-A)', () => {
  const shares = conquestShares(content);
  const hold = (kind, hours, more = {}) => ({ id: 1, kind, copy: 1, hours, bonus: 0, source: 'hold', loot: shares.hour * hours, ...more });
  const taking = (kind, id = 2) => ({ id, kind, copy: 1, hours: 0, bonus: 0, source: 'taking', loot: shares.taking });
  const attack = (kind, id = 3) => ({ id, kind, copy: 1, hours: 0, bonus: 0, source: 'attack', loot: shares.attack });

  test("a quarter of the day's loot for the taking, the rest evenly by the hour, a third of the taking's for an attack, as the page's words say", () => {
    assert.deepEqual([shares.taking / rules.holdHours, rules.takingsPerDay], [1 / 4, 3]);
    assert.ok(Math.abs(shares.taking + shares.hour * rules.holdHours - rules.holdHours) < 1e-9);
    assert.equal(shares.attack * 3, shares.taking);
    // A taking opens a chest by itself, and so do the three attacks of a day.
    assert.equal(shares.least, shares.taking);
    assert.equal(shares.attack * rules.attacksPerDay, shares.least);
    // „Jeszcze raz tyle, co za zdobycie”, and „Za całą dobę zgarniesz też…”.
    assert.equal(rules.package.bonus.hours, shares.taking);
    assert.equal(conquestKind('treasury', content).timePoints.chance, 1);
  });

  test('twice the loot that comes of no profession, the herbs, fish, crops and minerals as they were', () => {
    // An hour of loot at level 150 as it was till 0.8.123, by a member whose
    // professions are at that level.
    const known = skilled(150);
    const before = { mine: 8.288, lake: 2.576, fields: 2.576, altar: 0.5, forge: 3, obelisk: 1 / 3 };
    const sum = (kind) => conquestHourly(kind, 150, 171, content, known).reduce((total, entry) => total + entry.count, 0);
    for (const kind of ['mine', 'lake', 'fields']) assert.ok(Math.abs(sum(kind) - before[kind]) < 0.01, `${kind} ${sum(kind)}`);
    for (const kind of ['altar', 'forge', 'obelisk']) assert.ok(Math.abs(sum(kind) - 2 * before[kind]) < 1e-9, `${kind} ${sum(kind)}`);
    const of = (kind, id) => conquestHourly(kind, 150, 171, content, known).find((entry) => entry.id === id).count;
    // Gold, wood, stone and ore: ten minutes of exploring, five till then.
    assert.ok(Math.abs(of('forest', 'wood') - 2 * 132.24) < 0.1 && Math.abs(of('quarry', 'stone') - 2 * 132.24) < 0.1 && Math.abs(of('quarry', 'iron-ore') - 2 * 132.24) < 0.1);
    assert.ok(Math.abs(of('treasury', 'gold') - 2 * 552.15) < 0.5 && Math.abs(of('quarry', 'veins') - 2 * 200.63) < 0.5);
    const herbs = conquestHourly('forest', 150, 171, content, known).filter((entry) => entry.kind === 'herb').reduce((total, entry) => total + entry.count, 0);
    assert.ok(Math.abs(herbs - 2.576) < 0.01, `${herbs}`);
  });

  test('the rarer of two draws: a rare piece about twice as often, the same odds on the page and in the chest', () => {
    const odds = (list) => Object.fromEntries(list.map(({ rarity, share }) => [rarity, Math.round(share * 1000) / 10]));
    const plain = [{ rarity: 'epic', share: 0.4 }, { rarity: 'legendary', share: 0.45 }, { rarity: 'mythic', share: 0.12 }, { rarity: 'divine', share: 0.03 }];
    assert.deepEqual(odds(rarerOdds(plain, 1, content)), { epic: 40, legendary: 45, mythic: 12, divine: 3 });
    assert.deepEqual(odds(rarerOdds(plain, 2, content)), { epic: 16, legendary: 56.3, mythic: 21.8, divine: 5.9 });
    assert.deepEqual(odds(conquestRareOdds(150, content)), { epic: 16, legendary: 56.3, mythic: 21.8, divine: 5.9 });
    assert.deepEqual(odds(conquestRareOdds(60, content)), { epic: 36, legendary: 64 });
    assert.deepEqual(odds(conquestRareOdds(400, content)), { legendary: 20.3, mythic: 48.6, divine: 31.1 });
    // The Kuźnia's parts: 50, 30, 15 and 5 of a hundred in one draw.
    const parts = conquestHourly('forge', 150, 170, content);
    assert.deepEqual(parts.map((entry) => [entry.id, Number(((100 * entry.count) / 6).toFixed(4))]), [['scraps', 25], ['straps', 39], ['fittings', 26.25], ['shards', 9.75]]);
    // The Ołtarz's pieces at every level: never rarer than an ordinary creature's
    // own, the epic ones near twice as often, and drawn as they are written.
    for (const level of [10, 40, 60, 150, 300]) {
      const [entry] = conquestHourly('altar', level, level, content);
      assert.deepEqual(entry.odds, conquestMaterialOdds(level, content));
      assert.ok(Math.abs(entry.odds.reduce((sum, one) => sum + one.share, 0) - 1) < 1e-9 && entry.odds.every((one) => rank(one.rarity) <= rank('epic')));
      const drawn = {};
      for (let n = 0; n < 200; n++) {
        for (const [key, count] of Object.entries(conquestChest({ kind: 'altar', level, classLevel: level, hours: 24, seed: `sztuki${n}` }, content).materials)) {
          const { rarityId } = parseStack(key);
          drawn[rarityId] = (drawn[rarityId] ?? 0) + count / 4800;
        }
      }
      for (const { rarity, share } of entry.odds) assert.ok(Math.abs((drawn[rarity] ?? 0) - share) < 0.03, `${level} ${rarity} ${drawn[rarity]} ${share}`);
    }
    assert.deepEqual(conquestMaterialOdds(150, content).map(({ rarity, share }) => [rarity, Math.round(share * 100)]), [['common', 8], ['rare', 25], ['unique', 41], ['epic', 27]]);
  });

  test('one chest for each kind of territory: what its loot came from, open from a quarter of a day on, smaller ones waiting', () => {
    const rows = [hold('altar', 1.9), taking('altar'), attack('forge', 4), attack('forge', 5), hold('lake', 24, { id: 6, bonus: 1 }), hold('lake', 2, { id: 7 })];
    const chests = conquestWaiting(rows, content);
    // In the order of the map: the Kuźnia, the Ołtarz, the Jezioro.
    assert.deepEqual(chests.map((one) => [one.kind, one.ids, one.ready, one.takings, one.hours, one.attacks, one.bonuses]), [
      ['forge', [4, 5], false, 0, 0, 2, 0],
      ['altar', [1, 2], true, 1, 1.9, 0, 0],
      ['lake', [6, 7], true, 0, 26, 0, 1],
    ]);
    assert.ok(Math.abs(chests[1].loot - (6 + 0.75 * 1.9)) < 1e-9);
    // The third attack of the day opens the Kuźnia's.
    assert.equal(conquestWaiting([...rows, attack('forge', 8)], content)[0].ready, true);
    // Hours alone: from eight of them.
    assert.deepEqual([7.9, 8].map((hours) => conquestWaiting([hold('mine', hours)], content)[0].ready), [false, true]);
    assert.deepEqual(conquestWaiting([], content), []);
  });

  test('a chest that waited before opens at once and is worth no less than it was', () => {
    for (const hours of [0.05, 1, 1.9, 8, 23, 24]) {
      const old = { id: 1, kind: 'altar', copy: 2, hours, bonus: 0, loot: null };
      assert.ok(conquestWorth(old, content) >= hours, `${hours}`);
      assert.equal(conquestWaiting([old], content)[0].ready, true);
    }
    assert.equal(conquestWorth({ hours: 24, loot: null }, content), 24);
    assert.equal(conquestWorth({ hours: 0, loot: 2 }, content), 2);
  });

  // The author's „Koniec pustych skrzyń”, on the accepted board.
  test('the least a chest holds: never nothing, never a single piece, at any level', () => {
    for (const level of [5, 25, 60, 150, 250, 400]) {
      for (const kind of rules.kinds) {
        for (let n = 0; n < 40; n++) {
          const goods = conquestChest({ kind: kind.id, level, classLevel: level, hours: shares.least, seed: `malo${n}`, professions: skilled(level) }, content);
          const pieces = ['resources', 'materials', 'parts', 'minerals', 'herbs', 'pantry', 'scrolls'].reduce((sum, key) => sum + Object.values(goods[key]).reduce((all, count) => all + count, 0), 0);
          assert.ok(pieces >= 4 || goods.gold >= 50, `${level} ${kind.id}: ${JSON.stringify(goods)}`);
        }
      }
      const pieces = (kind, key) => Object.values(conquestChest({ kind, level, classLevel: level, hours: shares.least, seed: 'malo' }, content)[key]).reduce((all, count) => all + count, 0);
      assert.deepEqual([pieces('altar', 'materials'), pieces('obelisk', 'scrolls')], [6, 4], `${level}`);
    }
  });
});
