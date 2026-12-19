// Podbój's rules in the engine (src/engine/conquest.js; data/guilds.json
// `conquest`; 1415–1428, 1433–1436): the map's copies by the guilds that
// play, the guardians' bars by a guild's active members and level, the
// defenders chosen, the race for a free territory as a guild sees it, the
// hours of a hold each member is paid for with the bonus, and the loot: an
// hour's package of each kind at the character's level, the bonus, and a
// chest drawn from them.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  beastAttackDamage,
  conquestBonus,
  conquestChest,
  conquestCopies,
  conquestDefenders,
  conquestGuardianArea,
  conquestGuardianFight,
  conquestGuardianHp,
  conquestHourly,
  conquestKind,
  conquestPayout,
  conquestRace,
  conquestRareOdds,
  conquestTerritoryName,
  expectedFish,
  expectedHerbs,
  goodsEmpty,
  parseStack,
  strikeHpGrowth,
} from '../src/engine/index.js';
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
  // rozpoczęte 9 gildii (może 5-6?)"), every started 6 since (the author,
  // 19.12.2026: "Zamiast 5 gildii z 3 członkami daj 6").
  test('one copy of each kind for every started 6 guilds that qualify, at least one', () => {
    assert.equal(rules.guildsPerCopy, 6);
    assert.deepEqual(
      [0, 1, 6, 7, 12, 13, 40].map((guilds) => conquestCopies(guilds, content)),
      [1, 1, 1, 2, 2, 3, 7],
    );
    assert.equal(conquestTerritoryName('mine', 2, content), 'Kopalnia II');
    assert.equal(conquestTerritoryName('obelisk', 1, content), 'Obelisk Systemu I');
    assert.equal(conquestKind('altar', content).monster, 'veles');
    assert.equal(conquestKind('nowhere', content), null);
  });

  test("a guardian's bar: kind.attacks typical attacks for each active member at the guild's level, grown as the Bestia's", () => {
    for (const kind of rules.kinds) {
      assert.ok(content.monstersById[kind.monster], kind.monster);
      assert.ok(content.areasById[conquestGuardianArea(kind.monster, content)], kind.id);
      const one = conquestGuardianHp({ members: 1, level: 120, kind }, content);
      assert.equal(one, Math.round(kind.attacks * beastAttackDamage(120, content) * strikeHpGrowth(content)));
      assert.ok(Math.abs(conquestGuardianHp({ members: 6, level: 120, kind }, content) - 6 * one) <= 3);
      // No active member counts as one; a higher level, a bigger bar.
      assert.equal(conquestGuardianHp({ members: 0, level: 120, kind }, content), one);
      assert.ok(conquestGuardianHp({ members: 1, level: 200, kind }, content) > one);
    }
    // The places of the guardians: a champion's own area, an elite's region.
    assert.equal(content.areasById[conquestGuardianArea('koschei', content)].champion, 'koschei');
  });

  test("an attack on a guardian: never more than the bar holds, its fight to play back, stronger with the attack's power", () => {
    const player = typicalCharacter('warrior', 150, content);
    const kind = conquestKind('altar', content);
    const maxHp = conquestGuardianHp({ members: 4, level: 150, kind }, content);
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

describe("Podbój's loot (1424 A)", () => {
  test("an hour of each kind at the character's level: the Kopalnia's gems only up to epic, the Kuźnia's two parts, the Ołtarz's quarter of a piece, the Obelisk's eighth of a scroll", () => {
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
      assert.ok(Math.abs(parts.reduce((sum, entry) => sum + entry.count, 0) - rules.package.parts.count) < 1e-9);
      assert.ok(parts.every((entry) => rank(content.partsById[entry.id].rarity) <= rank('epic')));
      assert.deepEqual(
        conquestHourly('altar', level, level, content).map((entry) => entry.count),
        [rules.package.materials],
      );
      assert.deepEqual(conquestHourly('obelisk', level, level, content), [{ kind: 'scroll', id: 'steady-scroll', name: content.workshop.steadyScroll.name, count: 0.125 }]);
      // #419: the Puszcza's herbs, the Jezioro's fish and the Łany's crops
      // are `professionMinutes` of the profession's hour shared among all
      // the goods known, as the profession shares it, not each good's whole
      // share.
      const total = (kind) => conquestHourly(kind, level, level, content, known).filter((entry) => entry.kind !== 'resource').reduce((sum, entry) => sum + entry.count, 0);
      const gathered = (expected) => Object.values(expected).reduce((sum, one) => sum + one.expected, 0);
      const herbIds = content.herbs.filter((herb) => herb.level <= craft).map((herb) => herb.id);
      assert.ok(Math.abs(total('forest') - gathered(expectedHerbs(herbIds, rules.package.professionMinutes, craft, content))) < 1e-9, `${level} forest`);
      const fishIds = content.fish.filter((fish) => fish.level <= craft).map((fish) => fish.id);
      assert.ok(Math.abs(total('lake') - gathered(expectedFish(fishIds, rules.package.professionMinutes, craft, content))) < 1e-9, `${level} lake`);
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
      for (const kind of ['mine', 'forge', 'altar']) assert.deepEqual(conquestBonus(kind, level, content), { rare: odds });
    }
    assert.deepEqual(conquestBonus('treasury', 100, content), { hours: rules.package.bonus.hours });
    assert.deepEqual(conquestBonus('quarry', 100, content), { hours: rules.package.bonus.hours });
    const [herb] = conquestBonus('forest', 100, content, skilled(100)).items;
    assert.equal(herb.id, content.herbs.filter((one) => one.level <= 100).at(-1).id);
    assert.equal(herb.count, rules.package.bonus.best);
    assert.deepEqual(conquestBonus('obelisk', 100, content).items.map((item) => [item.id, item.count]), [['ward-scroll', 1]]);
  });

  test('#463: twice the herbs, fish, crops and minerals, but only those the member found in the profession', () => {
    // The author: „Niech skrzynie z Podbojów dają wieksze ilości (np. ziół
    // czy kruszców) ale tylko te które gracz ma już odkryte przy pomocy
    // Profesji” (18.12.2026).
    assert.equal(rules.package.professionMinutes, 2 * rules.package.minutes);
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
      const sum = Object.values(expected).reduce((total, one) => total + one.expected, 0);
      assert.ok(Math.abs(goods.reduce((total, entry) => total + entry.count, 0) - sum) < 1e-9, `${profession} ${low}`);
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
      const { herbs } = conquestChest({ kind: 'forest', level, classLevel: level, hours: 24, bonus: true, seed: `puszcza${n}`, professions: { herbalism: { level: 1 } } }, content);
      assert.ok(Object.keys(herbs).length > 0 && Object.keys(herbs).every((id) => content.herbsById[id].level <= 1), Object.keys(herbs).join());
    }
  });

  test('a chest: whole pieces of its hours, the same for the same seed; the bonus with it when it came', () => {
    const chest = (kind, hours, bonus, seed = 'skrzynia') => conquestChest({ kind, level: 150, classLevel: 170, hours, bonus, seed }, content);
    assert.deepEqual(chest('altar', 24, true), chest('altar', 24, true));
    // The Ołtarz: 6 pieces of the land's materials for 24 hours, 7 with
    // the rare one.
    const pieces = (goods) => Object.values(goods.materials).reduce((sum, count) => sum + count, 0);
    assert.equal(pieces(chest('altar', 24, false)), 6);
    assert.equal(pieces(chest('altar', 24, true)), 7);
    // The Kuźnia: about 2 parts an hour.
    const parts = Object.values(chest('forge', 24, false).parts).reduce((sum, count) => sum + count, 0);
    assert.ok(parts >= 42 && parts <= 54, `${parts}`);
    // The Skarbiec: gold, 6 hours more with the bonus.
    const gold = chest('treasury', 24, false).gold;
    const hourly = conquestHourly('treasury', 150, 170, content)[0].count;
    assert.ok(Math.abs(gold - 24 * hourly) <= 1);
    assert.ok(Math.abs(chest('treasury', 24, true).gold - 30 * hourly) <= 1);
    // The Obelisk: an eighth of a Zwój Pewności an hour, a Zwój Ochrony with the bonus.
    assert.deepEqual(chest('obelisk', 24, true).scrolls, { 'steady-scroll': 3, 'ward-scroll': 1 });
    // The Jezioro: its fish in the Spiżarnia, the Łany's crops too.
    assert.ok(Object.keys(chest('lake', 10, false).pantry).every((id) => content.fishById[id]));
    assert.ok(Object.keys(chest('fields', 10, false).pantry).every((id) => content.cropsById[id]));
    assert.ok(Object.keys(chest('forest', 10, false).herbs).every((id) => content.herbsById[id]));
    // A few minutes held: maybe nothing.
    assert.ok(goodsEmpty(conquestChest({ kind: 'obelisk', level: 150, classLevel: 170, hours: 0.01, bonus: false, seed: 'nic' }, content)));
  });

  test("the Ołtarz's rare piece: a mythic one is the land's elite's trophy, a divine one its champion's", () => {
    const region = content.regionsById[content.areas.find((area) => area.minLevel <= 300 && 300 <= area.maxLevel).regionId];
    const champion = region.areas.map((area) => area.champion).find(Boolean);
    const seen = new Set();
    for (let n = 0; n < 200; n++) {
      const { materials } = conquestChest({ kind: 'altar', level: 300, classLevel: 320, hours: 12, bonus: true, seed: `oltarz${n}` }, content);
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
