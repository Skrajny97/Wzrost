// The Labirynt Systemu and the Rdzeń in the engine (src/engine/labyrinth.js,
// src/engine/core.js; DECISIONS.md, "Labirynt Systemu i Rdzeń", 850–866):
// the day's maps, the same for everyone and by their rules; the creatures,
// their strength by the level (Piekielny twice the third's); a room's
// fight with the HP carried on, a fight not won ending the day; the
// spring, the altar, the merchant and the blessings in the fights; the
// guardians' Artefakty by the levels' rarities, their sizes and elements;
// the sockets; the numbers of the traits with the upgrades and the gem;
// the ranges of the rarities, each Artefakt's place in its range and the
// ranges on its card (16.12.2026);
// the costs of the upgrades, the Odłamki of a break and of a dissolved
// Artefakt; the resonance; the Rdzeń in the stats and the fights; the
// danger of the rooms ahead on the board (899 A); the Labirynt measured
// against the party (labyrinthFit, 1253), with the blows of an elite and a
// guardian growing slower than the fit against a party with companions
// (singleBlows, 3.12.2026) and the HP healed back counted only in part in
// the measure of a party with companions (fit.heals, 3.12.2026); every
// creature 0.8 as strong as in 0.6.24 for every party (3.12.2026); and the
// strong rooms (1253).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  abilityRange,
  abilityValue,
  artifactName,
  artifactRoll,
  artifactUpgradeCost,
  artifactView,
  blessingChoices,
  blessingEffects,
  breakShards,
  buyAtMerchant,
  chooseBlessing,
  combatValues,
  completionLine,
  completionReward,
  computeStats,
  coreEffects,
  coreResonance,
  coreSockets,
  createRng,
  DANGER_LEVELS,
  dissolveShards,
  enterRoom,
  exploreStrength,
  freeSockets,
  labyrinthAreas,
  labyrinthCharLevel,
  labyrinthFight,
  labyrinthFighters,
  labyrinthFit,
  labyrinthFoes,
  labyrinthGold,
  labyrinthMap,
  labyrinthStrength,
  leaveMerchant,
  makeArtifact,
  merchantPrices,
  newLabyrinth,
  playerCombatant,
  rarityFactor,
  rarityRange,
  reachableRooms,
  resetLabyrinth,
  resetsLeft,
  roomDanger,
  roomsAhead,
  simulateFight,
  singleBlows,
  spentRoom,
  strongRoom,
  traitRange,
  traitValue,
  upgradedArtifact,
} from '../src/engine/index.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { loadData, validateData } from '../tools/validate-data.mjs';
import { strongClimber } from './helpers/climb.js';
import { content, newCharacter } from './helpers/content.js';

const rules = content.labyrinth;
const days = Array.from({ length: 200 }, (_, index) => `2026-${String(1 + (index % 12)).padStart(2, '0')}-${String(1 + (index % 28)).padStart(2, '0')}:${index}`);

describe('the day\'s maps', () => {
  test('the same for every player of a day, another the next day', () => {
    assert.deepEqual(labyrinthMap('2026-11-12', 1, content), labyrinthMap('2026-11-12', 1, content));
    assert.notDeepEqual(labyrinthMap('2026-11-12', 1, content), labyrinthMap('2026-11-13', 1, content));
    assert.notDeepEqual(labyrinthMap('2026-11-12', 1, content), labyrinthMap('2026-11-12', 2, content));
  });

  test('six rows of 2–3 rooms and the guardian; 2–3 roads from a room, every room reached; the first row only fights, no elites in rows 1–2, one merchant at most, a spring at least', () => {
    const counts = {};
    for (const day of days) {
      for (const level of [1, 2, 3, 4]) {
        const map = labyrinthMap(day, level, content);
        assert.equal(map.rows.length, rules.map.rows + 1);
        assert.deepEqual(map.rows.at(-1), [{ type: 'guardian', links: [] }]);
        map.rows.slice(0, -1).forEach((rooms, row) => {
          assert.ok(rooms.length >= 2 && rooms.length <= 3, `${day} ${level} row ${row}`);
          for (const room of rooms) {
            counts[room.type] = (counts[room.type] ?? 0) + 1;
            if (row === 0) assert.equal(room.type, 'fight');
            if (row < rules.map.eliteFromRow - 1) assert.notEqual(room.type, 'elite');
            const next = map.rows[row + 1];
            if (row + 1 < rules.map.rows) {
              assert.ok(room.links.length >= Math.min(2, next.length) && room.links.length <= 3, `${day} ${level} row ${row}: ${room.links}`);
              assert.ok(room.links.every((index) => index >= 0 && index < next.length));
              assert.equal(new Set(room.links).size, room.links.length);
            } else assert.deepEqual(room.links, [0]);
          }
          if (row + 1 < rules.map.rows) {
            const reached = new Set(rooms.flatMap((room) => room.links));
            assert.equal(reached.size, map.rows[row + 1].length, `${day} ${level}: every room of row ${row + 1} reached`);
          }
        });
        const types = map.rows.flat().map((room) => room.type);
        assert.ok(types.filter((type) => type === 'merchant').length <= rules.map.merchantMost);
        assert.ok(types.filter((type) => type === 'spring').length >= rules.map.springLeast);
      }
    }
    // Every kind of room comes.
    for (const kind of ['fight', 'elite', 'treasure', 'spring', 'altar', 'merchant']) assert.ok(counts[kind] > 0, kind);
  });

  test('the rooms open next: any of the first row at the entrance, then those the room leads to, none past the guardian', () => {
    const map = labyrinthMap('2026-11-12', 1, content);
    assert.deepEqual(reachableRooms(map, -1, null), map.rows[0].map((_, index) => index));
    assert.deepEqual(reachableRooms(map, 0, 1), map.rows[0][1].links);
    assert.deepEqual(reachableRooms(map, rules.map.rows - 1, 0), [0]);
    assert.deepEqual(reachableRooms(map, rules.map.rows, 0), []);
  });
});

describe('the creatures', () => {
  test('of the lands at or below the character\'s level, at its level; an elite in an elite\'s room, a champion as the guardian', () => {
    const areas = labyrinthAreas(37, content);
    assert.ok(areas.every((area) => area.minLevel <= 37));
    assert.ok(areas.some((area) => area.minLevel > 30));
    for (const [row, room, type] of [[0, 0, 'fight'], [3, 1, 'elite'], [6, 0, 'guardian']]) {
      const { areaId, encounter } = labyrinthFoes({ day: '2026-11-12', level: 2, row, room, type, charLevel: 37 }, content);
      assert.ok(content.areasById[areaId].minLevel <= 37);
      assert.ok(encounter.members.every((member) => member.level === 37));
      const monsters = encounter.members.map((member) => content.monstersById[member.monsterId]);
      if (type === 'elite') assert.ok(monsters[0].elite);
      if (type === 'guardian') assert.ok(monsters[0].champion);
      if (type === 'fight') assert.ok(monsters.every((monster) => !monster.elite && !monster.champion));
    }
    // The same for two characters of a level on a day.
    assert.deepEqual(labyrinthFoes({ day: 'd', level: 1, row: 2, room: 0, type: 'fight', charLevel: 50 }, content), labyrinthFoes({ day: 'd', level: 1, row: 2, room: 0, type: 'fight', charLevel: 50 }, content));
  });

  test('as strong as the newest place\'s creatures of the level, times the level\'s strength; Piekielny twice the third\'s (854 A)', () => {
    const base = exploreStrength({ minLevel: 80, maxLevel: 80 }, 80, content);
    const [first, second, third, hell] = [1, 2, 3, 4].map((level) => labyrinthStrength(level, 'fight', 80, content));
    assert.deepEqual(first, [base[0] * rules.levels[0].strength[0], base[1] * rules.levels[0].strength[1]]);
    assert.ok(second[0] > first[0] && third[0] > second[0]);
    assert.ok(Math.abs(hell[0] / third[0] - 2) < 1e-9 && Math.abs(hell[1] / third[1] - 2) < 1e-9);
  });
});

describe('a day of the Labirynt', () => {
  const { character, equipped } = strongClimber();
  const party = { character, equipped, name: 'Wspinacz', companions: [] };
  const fresh = (fields = {}) => ({ ...newLabyrinth({ day: '2026-11-12', charLevel: 30, companions: [], seed: 'test' }), ...fields });
  const map = labyrinthMap('2026-11-12', 1, content);
  // A room of a kind and a room of the row before that leads to it.
  const spotOf = (type) => {
    for (let row = 1; row < map.rows.length; row++) {
      const room = map.rows[row].findIndex((one) => one.type === type);
      if (room >= 0) return { row, room, from: map.rows[row - 1].findIndex((one) => one.links.includes(room)) };
    }
    return null;
  };

  test('a fight: its report, the XP and gold of a fight of an exploration, the HP carried on; a room not on the way refused', () => {
    const state = fresh();
    assert.throws(() => enterRoom(state, { row: 1, room: 0 }, party, 'seed', content), /row/);
    const done = enterRoom(state, { row: 0, room: 0 }, party, 'seed', content);
    assert.equal(done.type, 'fight');
    assert.equal(done.hunt.fights.length, 1);
    assert.equal(done.hunt.labyrinth.won, true);
    assert.ok(done.gains.xp > 0 && done.gains.gold > 0);
    assert.equal(done.state.row, 0);
    assert.deepEqual(done.state.path, [0]);
    assert.ok(done.state.hp.me > 0 && done.state.hp.me <= 1);
    assert.equal(done.state.hp.me, done.hunt.labyrinth.hp.me);
    // The next fight starts with that HP (852 A).
    const fighters = labyrinthFighters(done.state, party, content);
    assert.equal(fighters[0].unit.hp, Math.max(1, Math.round(fighters[0].unit.maxHp * done.state.hp.me)));
    const next = map.rows[0][0].links[0];
    const second = enterRoom(done.state, { row: 1, room: next }, party, 'seed2', content);
    assert.equal(second.state.row, 1);
    const off = map.rows[1].findIndex((_, index) => !map.rows[0][0].links.includes(index));
    if (off >= 0) assert.throws(() => enterRoom(done.state, { row: 1, room: off }, party, 'x', content), /room/);
  });

  test('a fight not won ends the day; the rewards taken stay', () => {
    const weak = { character: newCharacter('mage', { level: 60, classLevel: 50 }), equipped: [], name: 'Słaby', companions: [] };
    const state = fresh({ level: 4, charLevel: 60, gains: { xp: 5, gold: 6, shards: 7, artifacts: 1 } });
    const done = enterRoom(state, { row: 0, room: 0 }, weak, 'seed', content);
    assert.equal(done.hunt.labyrinth.won, false);
    assert.equal(done.state.over, 'fainted');
    assert.deepEqual(done.state.gains, { xp: 5, gold: 6, shards: 7, artifacts: 1 });
    assert.throws(() => enterRoom(done.state, { row: 1, room: 0 }, weak, 'x', content), /over/);
  });

  test('a spring heals everyone by its share, the fallen companions too; a treasure gives Odłamki and gold', () => {
    const spring = spotOf('spring');
    const state = fresh({ row: spring.row - 1, room: spring.from, hp: { me: 0.3, c1: 0 }, team: ['c1'] });
    const healed = enterRoom(state, { row: spring.row, room: spring.room }, party, 'x', content).state;
    assert.equal(healed.hp.me, Math.round((0.3 + rules.spring.heal) * 10000) / 10000);
    assert.equal(healed.hp.c1, rules.spring.heal);
    const treasure = spotOf('treasure');
    if (treasure) {
      const found = enterRoom(fresh({ row: treasure.row - 1, room: treasure.from }), { row: treasure.row, room: treasure.room }, party, 'x', content);
      assert.equal(found.gains.shards, rules.levels[0].shards.treasure);
      assert.ok(found.gains.gold > 0);
    }
  });

  test('the guardian: an Artefakt of the level\'s rarities, a choice of three blessings, the next level; Piekielny after the third, the day done after it', () => {
    const last = rules.map.rows;
    const at = (level) => fresh({ level, cleared: level - 1, row: last - 1, room: 0, path: Array(last).fill(0) });
    const first = enterRoom(at(1), { row: last, room: 0 }, party, 'g1', content);
    assert.equal(first.type, 'guardian');
    assert.equal(first.hunt.labyrinth.won, true);
    assert.ok(Object.keys(rules.levels[0].artifact).includes(first.artifact.rarity));
    assert.equal(first.state.level, 2);
    assert.equal(first.state.row, -1);
    assert.equal(first.state.cleared, 1);
    assert.equal(first.state.pending.kind, 'blessing');
    assert.equal(first.state.pending.choices.length, 3);
    assert.equal(first.state.gains.artifacts, 1);
    const third = enterRoom({ ...at(3), charLevel: 30 }, { row: last, room: 0 }, party, 'g3', content);
    if (third.hunt.labyrinth.won) assert.equal(third.state.level, 4);
    const hell = enterRoom({ ...at(4), charLevel: 30 }, { row: last, room: 0 }, party, 'g4', content);
    if (hell.hunt.labyrinth.won) {
      assert.equal(hell.state.over, 'done');
      assert.equal(hell.state.pending, null);
    }
  });

  test('blessings: three of the pool to choose from, one chosen joins the day\'s; the merchant\'s healing and choice, once each', () => {
    const choices = blessingChoices('seed', content);
    assert.equal(new Set(choices).size, 3);
    const state = fresh({ pending: { kind: 'blessing', from: 'altar', choices } });
    assert.equal(chooseBlessing(state, 'nope'), null);
    const chosen = chooseBlessing(state, choices[2]);
    assert.deepEqual(chosen.blessings, [choices[2]]);
    assert.equal(chosen.pending, null);
    const shop = fresh({ hp: { me: 0.2 }, pending: { kind: 'merchant', heal: false, blessing: false, choices: null } });
    const healed = buyAtMerchant(shop, 'heal', content);
    assert.equal(healed.hp.me, Math.round((0.2 + rules.merchant.heal) * 10000) / 10000);
    assert.equal(buyAtMerchant(healed, 'heal', content), null);
    const offered = buyAtMerchant(healed, 'blessing', content);
    assert.equal(offered.pending.choices.length, 3);
    assert.equal(leaveMerchant(offered), null);
    const taken = chooseBlessing(offered, offered.pending.choices[0]);
    assert.equal(taken.pending.kind, 'merchant');
    assert.equal(leaveMerchant(taken).pending, null);
    const prices = merchantPrices(60, content);
    assert.ok(prices.heal > 0 && prices.blessing > prices.heal);
  });

  test('a Labirynt lost starts again once a day, for free (the authors, 13.11 and 24.11.2026): the first level, full HP, no blessings, the day\'s rewards kept and the place of the defeat, the furthest of the day', () => {
    const day = '2026-11-13';
    const lost = { ...newLabyrinth({ day, charLevel: 64, companions: [], seed: 'a' }), level: 2, row: 3, room: 1, path: [0, 1, 0, 1], cleared: 1, over: /** @type {const} */ ('fainted'), hp: { me: 0 }, blessings: ['might'], gains: { xp: 5, gold: 7, shards: 2, artifacts: 1 } };
    assert.equal(resetsLeft({ ...lost, over: null }, content), 0);
    assert.equal(resetsLeft({ ...lost, over: 'done' }, content), 0);
    assert.equal(resetsLeft(lost, content), 1);
    assert.equal(resetLabyrinth({ ...lost, over: 'done' }, { companions: [], seed: 'b' }, content), null);
    const again = resetLabyrinth(lost, { companions: [], seed: 'b' }, content);
    assert.deepEqual(again, { ...newLabyrinth({ day, charLevel: 64, companions: [], seed: 'b' }), gains: lost.gains, resets: 1, lost: { level: 2, row: 3 } });
    // No price any more: the data has none.
    assert.deepEqual(Object.keys(rules.reset), ['perDay']);
    // Lost again the same day: no second try.
    assert.equal(resetsLeft({ ...again, over: 'fainted' }, content), 0);
    assert.equal(resetLabyrinth({ ...again, over: 'fainted' }, { companions: [], seed: 'c' }, content), null);
    // Were there two tries a day, the place of the defeat would stay the furthest.
    const twice = { ...content, labyrinth: { ...rules, reset: { perDay: 2 } } };
    assert.deepEqual(resetLabyrinth({ ...again, row: 1, room: 0, over: 'fainted' }, { companions: [], seed: 'c' }, twice)?.lost, { level: 2, row: 3 });
    assert.deepEqual(resetLabyrinth({ ...again, level: 3, row: 0, room: 0, over: 'fainted' }, { companions: [], seed: 'c' }, twice)?.lost, { level: 3, row: 0 });
    // Before it the rooms give nothing: the levels before its own and, on its
    // own, the rows before its row; its row and the rest pay again.
    assert.equal(spentRoom(again, 1, rules.map.rows), true);
    assert.equal(spentRoom(again, 2, 2), true);
    assert.equal(spentRoom(again, 2, 3), false);
    assert.equal(spentRoom(again, 3, 0), false);
    assert.equal(spentRoom(lost, 1, 0), false);
  });

  test('a level completed pays its completion reward with its guardian (a player, level 228; the author, 24.11.2026): the level\'s Odłamki and gold, growing with the level', () => {
    const last = rules.map.rows;
    const first = enterRoom(fresh({ row: last - 1, room: 0, path: Array(last).fill(0) }), { row: last, room: 0 }, party, 'g1', content);
    assert.equal(first.hunt.labyrinth.won, true);
    const reward = completionReward(1, 30, content);
    assert.deepEqual(first.completion, reward);
    assert.equal(reward.shards, rules.levels[0].completion.shards);
    assert.equal(reward.gold, labyrinthGold(rules.levels[0].completion.goldMinutes, 30, content));
    // The guardian's fight pays no XP nor gold of its own: all of it is the completion reward.
    assert.deepEqual(first.gains, { xp: 0, gold: reward.gold, shards: reward.shards });
    assert.deepEqual(first.state.gains, { xp: 0, gold: reward.gold, shards: reward.shards, artifacts: 1 });
    assert.equal(first.spent, false);
    // Growing with the level, the most for the 3rd, the whole Labirynt, and for Piekielny.
    const amounts = [1, 2, 3, 4].map((level) => completionReward(level, 100, content));
    amounts.slice(1).forEach((one, index) => assert.ok(one.shards > amounts[index].shards && one.gold > amounts[index].gold, `level ${index + 2}`));
    // Its words, with the Odłamki in their Polish form for the number.
    assert.equal(completionLine(2, { shards: 4, gold: 480 }, content), 'Za ukończenie 2. poziomu: +4 Odłamki Rdzenia, +480 złota.');
    assert.equal(completionLine(4, { shards: 16, gold: 2400 }, content), 'Za ukończenie poziomu Piekielnego: +16 Odłamków Rdzenia, +2400 złota.');
  });

  test('after starting again the rooms up to the place of the defeat give no rewards, only blessings; from it on the rewards come back; a level completed before pays no completion reward again', () => {
    const last = rules.map.rows;
    const spent = rules.texts.spent[0];
    // A fight of the first row before the place of the defeat: won, its XP,
    // gold and cards none; the same fight at the place of the defeat pays.
    const fight = enterRoom(fresh({ resets: 1, lost: { level: 2, row: 0 } }), { row: 0, room: 0 }, { ...party, cards: { maxed: [] } }, 'seed', content);
    assert.equal(fight.hunt.labyrinth.won, true);
    assert.equal(fight.spent, true);
    assert.deepEqual(fight.gains, { xp: 0, gold: 0, shards: 0 });
    assert.deepEqual([fight.hunt.xp, fight.hunt.gold, fight.hunt.cards], [0, 0, []]);
    assert.ok(fight.lines.includes(spent));
    const paid = enterRoom(fresh({ resets: 1, lost: { level: 1, row: 0 } }), { row: 0, room: 0 }, party, 'seed', content);
    assert.equal(paid.spent, false);
    assert.ok(paid.gains.xp > 0 && paid.gains.gold > 0);
    assert.ok(!paid.lines.includes(spent));
    // A treasure before it is empty; at it, full.
    const treasure = spotOf('treasure');
    if (treasure) {
      const before = (row) => fresh({ row: treasure.row - 1, room: treasure.from, resets: 1, lost: { level: 1, row } });
      const empty = enterRoom(before(treasure.row + 1), { row: treasure.row, room: treasure.room }, party, 'x', content);
      assert.deepEqual(empty.gains, { xp: 0, gold: 0, shards: 0 });
      assert.deepEqual(empty.lines, [spent]);
      const full = enterRoom(before(treasure.row), { row: treasure.row, room: treasure.room }, party, 'x', content);
      assert.equal(full.gains.shards, rules.levels[0].shards.treasure);
    }
    // An altar and an elite before it: their blessings as ever, the elite's Odłamki and gold none.
    const altarDay = days.find((day) => labyrinthMap(day, 1, content).rows.some((rooms) => rooms.some((one) => one.type === 'altar')));
    const altarMap = labyrinthMap(altarDay, 1, content);
    const altarRow = altarMap.rows.findIndex((rooms) => rooms.some((one) => one.type === 'altar'));
    const altarRoom = altarMap.rows[altarRow].findIndex((one) => one.type === 'altar');
    const altarFrom = altarMap.rows[altarRow - 1].findIndex((one) => one.links.includes(altarRoom));
    const atAltar = enterRoom(fresh({ day: altarDay, row: altarRow - 1, room: altarFrom, resets: 1, lost: { level: 2, row: 0 } }), { row: altarRow, room: altarRoom }, party, 'x', content);
    assert.equal(atAltar.state.pending.kind, 'blessing');
    assert.equal(atAltar.state.pending.choices.length, 3);
    const elite = spotOf('elite');
    if (elite) {
      const beaten = enterRoom(fresh({ row: elite.row - 1, room: elite.from, resets: 1, lost: { level: 2, row: 0 } }), { row: elite.row, room: elite.room }, party, 'e', content);
      if (beaten.hunt.labyrinth.won) {
        assert.deepEqual(beaten.gains, { xp: 0, gold: 0, shards: 0 });
        assert.equal(beaten.state.pending.kind, 'blessing');
        assert.equal(beaten.state.pending.choices.length, 3);
      }
    }
    // The guardian of a level completed before the reset: no Artefakt and no
    // completion reward again, but the next level and a blessing.
    const atGuardian = (lost) => fresh({ row: last - 1, room: 0, path: Array(last).fill(0), resets: 1, lost });
    const again = enterRoom(atGuardian({ level: 2, row: 4 }), { row: last, room: 0 }, party, 'g1', content);
    assert.equal(again.hunt.labyrinth.won, true);
    assert.equal(again.artifact, null);
    assert.equal(again.completion, null);
    assert.deepEqual(again.gains, { xp: 0, gold: 0, shards: 0 });
    assert.equal(again.state.gains.artifacts, 0);
    assert.equal(again.state.level, 2);
    assert.equal(again.state.cleared, 1);
    assert.equal(again.state.pending.kind, 'blessing');
    // The guardian of the level the party lost on pays both, the first time that day.
    const firstTime = enterRoom(atGuardian({ level: 1, row: 3 }), { row: last, room: 0 }, party, 'g1', content);
    assert.ok(firstTime.artifact);
    assert.deepEqual(firstTime.completion, completionReward(1, 30, content));
  });

  test('the blessings work in the fights: damage, armour, HP, a first critical blow, a shield, the companions\' damage and the healing after a won fight', () => {
    const effects = blessingEffects(['might', 'stone-skin', 'vigour', 'first-blood', 'ward', 'shoulder', 'breath', 'might'], content);
    assert.ok(Math.abs(effects.character.damage - 0.3) < 1e-9);
    assert.equal(effects.companions.damage, 0.2);
    assert.equal(effects.mend, 0.1);
    const plain = labyrinthFighters(fresh(), party, content)[0].unit;
    const blessed = labyrinthFighters(fresh({ blessings: ['might', 'stone-skin', 'vigour', 'first-blood', 'ward'] }), party, content)[0].unit;
    assert.ok(Math.abs(blessed.damageBonus - (plain.damageBonus ?? 0) - 0.15) < 1e-9);
    assert.equal(blessed.armor, Math.round(plain.armor * 1.15));
    assert.equal(blessed.maxHp, Math.round(plain.maxHp * 1.2));
    assert.equal(blessed.openingCrit, true);
    assert.equal(blessed.openingShield, 0.12);
    // In a fight: the shield takes the first blows, the first blow that lands is critical.
    const enemies = [playerCombatant({ character: newCharacter('warrior', { level: 30 }), equipped: [], name: 'Wróg', id: 'e0', side: 'enemy' }, content)];
    const fight = simulateFight({ allies: [blessed], enemies, rng: createRng('bless'), content, record: true });
    assert.ok(fight.events.some((event) => event.kind === 'skill' && event.shield > 0 && event.actor === blessed.id));
    const firstHit = fight.events.find((event) => (event.kind === 'hit' || event.kind === 'crit') && event.actor === blessed.id);
    assert.equal(firstHit.kind, 'crit');
    // Oddech Labiryntu: after a won fight, those standing get 10% back.
    const breath = enterRoom(fresh({ blessings: ['breath'] }), { row: 0, room: 0 }, party, 'seed', content);
    const without = enterRoom(fresh(), { row: 0, room: 0 }, party, 'seed', content);
    assert.equal(breath.state.hp.me, Math.min(1, Math.round((without.state.hp.me + 0.1) * 10000) / 10000));
  });
});

describe('the danger of the rooms on the board (899 A)', () => {
  const { character, equipped } = strongClimber();
  const strong = { character, equipped, name: 'Wspinacz', companions: [] };
  const weak = { character: newCharacter('mage', { level: 60, classLevel: 50 }), equipped: [], name: 'Słaby', companions: [] };
  const day = '2026-11-12';
  const fresh = (fields = {}) => ({ ...newLabyrinth({ day, charLevel: 30, companions: [], seed: 'test' }), ...fields });

  test('the rooms ahead: every room of the level from the entrance, then only those the roads lead to, never the rows behind', () => {
    const map = labyrinthMap(day, 1, content);
    const all = map.rows.flatMap((rooms, row) => rooms.map((_, index) => `${row}:${index}`));
    assert.deepEqual([...roomsAhead(map, -1, null)].sort(), [...all].sort());
    const ahead = roomsAhead(map, 0, 0);
    for (const next of map.rows[0][0].links) assert.ok(ahead.has(`1:${next}`));
    assert.ok([...ahead].every((key) => Number(key.split(':')[0]) >= 1));
    assert.ok(ahead.has(`${map.rows.length - 1}:0`));
    // From a room of the second row only what its roads reach in the third.
    const second = roomsAhead(map, 1, 0);
    assert.deepEqual([...second].filter((key) => key.startsWith('2:')).sort(), map.rows[1][0].links.map((next) => `2:${next}`).sort());
    assert.equal(roomsAhead(map, map.rows.length - 1, 0).size, 0);
  });

  test('a fight against the party as it is: easy for the strong, deadly for the weak in Piekielny; the same answer every time; none for a room without a fight', () => {
    const map = labyrinthMap(day, 1, content);
    const easy = roomDanger({ state: fresh(), type: 'fight', row: 0, room: 0, party: strong, seed: 'danger' }, content);
    assert.equal(easy, 'easy');
    assert.equal(roomDanger({ state: fresh(), type: 'fight', row: 0, room: 0, party: strong, seed: 'danger' }, content), easy);
    const hell = fresh({ level: 4, charLevel: 60 });
    assert.equal(roomDanger({ state: hell, type: 'fight', row: 0, room: 0, party: weak, seed: 'danger' }, content), 'deadly');
    assert.equal(roomDanger({ state: hell, type: 'guardian', row: map.rows.length - 1, room: 0, party: weak, seed: 'danger' }, content), 'deadly');
    for (const type of ['treasure', 'spring', 'altar', 'merchant']) assert.equal(roomDanger({ state: fresh(), type, row: 1, room: 0, party: strong, seed: 'danger' }, content), null);
  });

  test('a character who fell can only be in danger; the samples never change the day\'s state', () => {
    const state = fresh({ hp: { me: 0 } });
    const before = JSON.stringify(state);
    assert.equal(roomDanger({ state, type: 'fight', row: 0, room: 0, party: strong, seed: 'danger' }, content), 'deadly');
    assert.equal(JSON.stringify(state), before);
  });
});

describe('the Labirynt against the party (1253)', () => {
  const { character, equipped } = strongClimber();
  const strong = { character, equipped, name: 'Wspinacz', companions: [] };
  const naked = { character: newCharacter('mage', { level: 30, classLevel: 30 }), equipped: [], name: 'Nagi', companions: [] };
  const fresh = (fields = {}) => ({ ...newLabyrinth({ day: '2026-11-12', charLevel: 30, companions: [], seed: 'test' }), ...fields });

  test('a party stronger than the Labirynt needs meets stronger creatures than a weak one, which meets them at fit.least; the same answer all day', () => {
    const fit = labyrinthFit(fresh(), strong, content);
    assert.ok(fit > rules.fit.least * 2, String(fit));
    assert.equal(labyrinthFit(fresh(), strong, content), fit);
    assert.equal(labyrinthFit(fresh(), naked, content), rules.fit.least);
    // Less gear, weaker creatures.
    const lighter = labyrinthFit(fresh({ charLevel: 150 }), { ...strong, equipped: equipped.filter((item) => item.slot !== 'weapon') }, content);
    assert.ok(lighter < labyrinthFit(fresh({ charLevel: 150 }), strong, content), String(lighter));
    // Without the fit in the data the Labirynt is the same for everyone.
    const { fit: _, ...plain } = rules;
    assert.equal(labyrinthFit(fresh(), strong, { ...content, labyrinth: plain }), 1);
  });

  test('the HP kept, the blessings and the trophies do not change it: they stay the party\'s own edge', () => {
    const state = fresh({ charLevel: 150 });
    const fit = labyrinthFit(state, strong, content);
    assert.equal(labyrinthFit({ ...state, hp: { me: 0.2 }, blessings: ['might', 'vigour', 'ward'] }, strong, content), fit);
    const { encounter } = labyrinthFoes({ day: state.day, level: 1, row: 0, room: 0, type: 'fight', charLevel: 150 }, content);
    const trophies = Object.fromEntries(encounter.members.map((member) => [member.monsterId, 5]));
    assert.equal(labyrinthFit(state, { ...strong, trophies, week: { number: 1, effects: [{ kind: 'stat', stat: 'strength', value: 20 }] } }, content), fit);
  });

  test('every room\'s creatures that much stronger, in their blows and their HP; the board and the fight measure it as the server does', () => {
    const base = labyrinthStrength(2, 'fight', 30, content);
    assert.deepEqual(labyrinthStrength(2, 'fight', 30, content, 1.7), [base[0] * 1.7, base[1] * 1.7]);
    const state = fresh({ charLevel: 150 });
    const fit = labyrinthFit(state, strong, content);
    // roomDanger and labyrinthFight measure it themselves, as given.
    assert.equal(roomDanger({ state, type: 'fight', row: 0, room: 0, party: strong, seed: 'danger' }, content), roomDanger({ state, type: 'fight', row: 0, room: 0, party: { ...strong, fit }, seed: 'danger' }, content));
    const fight = (party) => labyrinthFight({ state, type: 'fight', row: 0, room: 0, party, seed: 'walka' }, content);
    const measured = fight(strong);
    assert.deepEqual(measured.fights[0].events, fight({ ...strong, fit }).fights[0].events);
    // Twice the fit, twice the creatures' HP.
    const hp = (one) => one.fights[0].enemiesView.reduce((sum, enemy) => sum + enemy.maxHp, 0);
    const ratio = hp(fight({ ...strong, fit: 2 })) / hp(fight({ ...strong, fit: 1 }));
    assert.ok(Math.abs(ratio - 2) < 0.02, String(ratio));
  });
});

// A moderator (level 263, 3.12.2026) has not beaten the guardian of
// Poziom 2 for days, well geared and with geared companions. Since the
// companions wear nine items (1287 B, 1.12.2026) a party's fit is about
// twice what it was, and a lone creature with blows as strong as the whole
// fit took a companion's whole HP in one blow (DECISIONS.md, „Labirynt:
// strażnik 2. poziomu znów do pokonania”). Only against a party with
// companions: the character alone was not hit by that and meets them as
// before.
describe('the blows of an elite and a guardian against a party with companions (3.12.2026)', () => {
  const single = rules.fit.single;
  const { single: _, ...wholeFit } = rules.fit;
  const without = { ...content, labyrinth: { ...rules, fit: wholeFit } };
  // The realistic warrior of level 200 of tools/difficulty-sim.mjs with its
  // two companions, or alone; creatures much stronger than for a party
  // weaker than it needs.
  const player = playerOf('realistic', 'warrior', 200, content);
  const companions = companionsOf(player.plan, 200, 0, content);
  const fit = single.from * 3;
  const partyOf = (going) => ({ character: player.character, equipped: player.equipped, name: 'Drużyna', companions: going, fit });
  const stateOf = (day, going) => ({ ...newLabyrinth({ day, charLevel: 150, companions: going, seed: 'test' }), level: 2 });
  const day = '2026-12-03';
  const guardianRow = labyrinthMap(day, 2, content).rows.length - 1;

  test('as the fit up to fit.single.from, then slower, as fit.single.from × (fit / from) ** power; never more than the fit, never less for a stronger party; the fit itself without fit.single', () => {
    assert.ok(single.from >= 1 && single.power > 0 && single.power < 1, JSON.stringify(single));
    for (const one of [single.from / 3, single.from / 2, single.from]) assert.equal(singleBlows(one, content), one);
    assert.ok(Math.abs(singleBlows(single.from * 4, content) - single.from * 4 ** single.power) < 1e-9);
    let last = 0;
    for (let one = 1; one <= 16; one += 0.25) {
      const blows = singleBlows(one, content);
      assert.ok(blows >= last && blows <= one, String(one));
      last = blows;
    }
    for (const one of [1, 4, 10, 16]) assert.equal(singleBlows(one, without), one);
  });

  test("with companions an elite's and a guardian's blows singleBlows times stronger, their HP the whole fit; an ordinary fight and a strong room the whole fit in both; the character alone the whole fit everywhere", () => {
    const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.abs(b);
    for (const type of ['elite', 'guardian']) {
      const base = labyrinthStrength(2, type, 60, content);
      const [damage, hp] = labyrinthStrength(2, type, 60, content, fit, false, true);
      assert.ok(close(damage, base[0] * singleBlows(fit, content)), type);
      assert.ok(close(hp, base[1] * fit), type);
      assert.ok(damage < base[0] * fit, type);
      assert.deepEqual(labyrinthStrength(2, type, 60, content, single.from, false, true), labyrinthStrength(2, type, 60, without, single.from, false, true));
      // Alone: the whole fit in the blows too, as without fit.single.
      assert.deepEqual(labyrinthStrength(2, type, 60, content, fit), [base[0] * fit, base[1] * fit]);
      assert.deepEqual(labyrinthStrength(2, type, 60, content, fit, false, false), labyrinthStrength(2, type, 60, without, fit, false, false));
    }
    for (const strong of [false, true]) {
      for (const withCompanions of [false, true]) assert.deepEqual(labyrinthStrength(2, 'fight', 60, content, fit, strong, withCompanions), labyrinthStrength(2, 'fight', 60, without, fit, strong, withCompanions));
    }
  });

  test('in the fight with companions the guardian has the whole fit in its HP and less in its blows, also once a companion has fallen', () => {
    const state = stateOf(day, companions);
    assert.equal(state.team.length, 2);
    const guardian = (data, at = state) => labyrinthFight({ state: at, type: 'guardian', row: guardianRow, room: 0, party: partyOf(companions), seed: 'strażnik' }, data).fights[0].enemiesView[0];
    const now = guardian(content);
    const before = guardian(without);
    assert.equal(now.maxHp, before.maxHp);
    const most = (enemy) => Number(enemy.damage.split('–')[1]);
    const ratio = most(now) / most(before);
    assert.ok(Math.abs(ratio - singleBlows(fit, content) / fit) < 0.02, String(ratio));
    // The companions going that day count, standing or not: the fit is measured with them.
    const fallen = { ...state, hp: { ...state.hp, [state.team[0]]: 0 } };
    assert.deepEqual(guardian(content, fallen), now);
  });

  test('a character alone meets the guardian and an elite as before fit.single, whatever its fit: the same strength, the same fight blow by blow, the same colour on the board; companions who do not go that day do not count', () => {
    const eliteDay = days.find((one) => labyrinthMap(one, 2, content).rows.some((rooms) => rooms.some((room) => room.type === 'elite')));
    const eliteRows = labyrinthMap(eliteDay, 2, content).rows;
    const eliteRow = eliteRows.findIndex((rooms) => rooms.some((room) => room.type === 'elite'));
    const rooms = [
      { type: 'guardian', at: day, row: guardianRow, room: 0 },
      { type: 'elite', at: eliteDay, row: eliteRow, room: eliteRows[eliteRow].findIndex((room) => room.type === 'elite') },
    ];
    for (const { type, at, row, room } of rooms) {
      const state = stateOf(at, []);
      const fight = (party, data) => labyrinthFight({ state, type, row, room, party, seed: 'sam' }, data).fights[0];
      const alone = fight(partyOf([]), content);
      const before = fight(partyOf([]), without);
      assert.deepEqual(alone.enemiesView, before.enemiesView, type);
      assert.deepEqual(alone.events, before.events, type);
      // Companions in the Kwatery who did not go into today's Labirynt.
      assert.deepEqual(fight(partyOf(companions), content).events, alone.events, type);
      const colour = (data) => roomDanger({ state, type, row, room, party: partyOf([]), seed: 'danger' }, data);
      assert.equal(colour(content), colour(without), type);
      assert.deepEqual(labyrinthStrength(2, type, 150, content, fit), labyrinthStrength(2, type, 150, without, fit), type);
    }
  });

  // On the guardian of Piekielny, the strongest, since the creatures are
  // weaker than in 0.6.24 (3.12.2026). At level 120, where it is beaten in 22
  // fights of 30 and would be in 12 (at 263, where this was looked at until
  // 26.12.2026, in 29 or 30 either way).
  test('a party with two companions beats the guardian of Piekielny more often than with blows as strong as the whole fit; a party of a fit up to fit.single.from fights it blow by blow as before', () => {
    let won = 0;
    let wonBefore = 0;
    let fights = 0;
    for (const classId of content.classes.map((cls) => cls.id)) {
      for (let i = 0; i < 3; i++) {
        const one = playerOf('realistic', classId, 120, content, i);
        const going = companionsOf(one.plan, 120, i, content);
        const party = { character: one.character, equipped: one.equipped, name: 'Drużyna', companions: going };
        const seed = `strażnik:${classId}:${i}`;
        const fresh = newLabyrinth({ day: `2026-12-0${i + 1}`, charLevel: labyrinthCharLevel(one.character), companions: going, seed });
        const measured = labyrinthFit(fresh, party, content);
        const state = { ...fresh, level: 4 };
        const row = labyrinthMap(state.day, 4, content).rows.length - 1;
        const fight = (data, at) => labyrinthFight({ state, type: 'guardian', row, room: 0, party: { ...party, fit: measured }, seed: `${seed}:${at}` }, data);
        for (let at = 0; at < 2; at++) {
          if (measured <= single.from) {
            assert.deepEqual(fight(content, at).fights[0].events, fight(without, at).fights[0].events);
            continue;
          }
          won += fight(content, at).labyrinth.won ? 1 : 0;
          wonBefore += fight(without, at).labyrinth.won ? 1 : 0;
          fights += 1;
        }
      }
    }
    assert.ok(fights >= 16, String(fights));
    assert.ok(won > wonBefore, `${won} / ${wonBefore} of ${fights}`);
  });
});

// A moderator (level 263, a Kleryk, 3.12.2026): „100% hp każdy i połowa
// stworów na czerwono/pomarańczowo na 2 poziomie”. The reference fight is
// short, so a healer tops the whole party up by its end, and a Kleryk's
// party with companions seemed to lose almost nothing: measured the
// strongest of all, it met the hardest creatures. With companions the HP
// healed back counts only as fit.heals of it (DECISIONS.md, „Labirynt:
// leczenie liczy się w połowie”); the character alone counts all of it.
describe('the heals in the measure of a party with companions (3.12.2026)', () => {
  const { heals: _, ...wholeHeals } = rules.fit;
  const without = { ...content, labyrinth: { ...rules, fit: wholeHeals } };
  const counted = (/** @type {number} */ share) => ({ ...content, labyrinth: { ...rules, fit: { ...rules.fit, heals: share } } });
  const partyOf = (/** @type {string} */ classId, alone = false) => {
    const one = playerOf('realistic', classId, 263, content);
    const going = alone ? [] : companionsOf(one.plan, 263, 0, content);
    const party = { character: one.character, equipped: one.equipped, name: 'Drużyna', companions: going };
    const state = newLabyrinth({ day: '2026-12-03', charLevel: labyrinthCharLevel(one.character), companions: going, seed: 'leczenie' });
    return { party, state };
  };

  test('a share between none and all of it; all of it is the measure as before fit.heals', () => {
    assert.ok(rules.fit.heals > 0 && rules.fit.heals < 1, String(rules.fit.heals));
    const { party, state } = partyOf('cleric');
    assert.equal(state.team.length, 2);
    assert.equal(labyrinthFit(state, party, counted(1)), labyrinthFit(state, party, without));
  });

  // Its heals in full put it far above all the others, about twice the
  // strongest of them. Since 0.6.65 the armour affix counts three times in
  // a fight (1572) and the Kleryk wears much of it, so its party is
  // measured a little above the others again: that is its armour, which
  // really keeps its HP, and no longer its heals. One day's measure moves
  // by whole steps of its bisection with a small change of any member: in
  // 0.6.95 the stronger archer companion moved the Kleryk's party of one
  // day from 3.79 to 5.53, while its average over six days went from 4.13
  // to 4.62 (+12%), as much as the other parties' (+2 to +13%). So the
  // parties are measured on six days and compared by their averages: with
  // its heals in full the Kleryk's party about twice the strongest other
  // party, with fit.heals about 1.16 times it, below the 1.3 that tells
  // „far above”. Since #508 (19.12.2026) the Uzdrowiciel's big heals wait
  // for someone below a quarter of the HP instead of a half, so in the short
  // reference fight they give back less, and even counted in full its party
  // is no longer far above: 4.72 against the strongest other 4.20 (1.12
  // times), 4.20 with fit.heals. Since 23.12.2026 not above at all.
  test("a Kleryk's party with companions measured weaker than with its heals in full: no longer far above all the classes' parties", () => {
    const seeds = Array.from({ length: 6 }, (_, day) => `leczenie-${day}`);
    const average = (/** @type {number[]} */ list) => list.reduce((sum, one) => sum + one, 0) / list.length;
    const fits = Object.fromEntries(content.classes.map((cls) => {
      const { party } = partyOf(cls.id);
      const states = seeds.map((seed) => newLabyrinth({ day: '2026-12-03', charLevel: labyrinthCharLevel(party.character), companions: party.companions, seed }));
      return [cls.id, { now: average(states.map((state) => labyrinthFit(state, party, content))), before: average(states.map((state) => labyrinthFit(state, party, without))) }];
    }));
    const others = Object.entries(fits).filter(([id]) => id !== 'cleric').map(([, fit]) => fit);
    const strongest = Math.max(...others.map((fit) => fit.now));
    assert.ok(fits.cleric.now < fits.cleric.before, JSON.stringify(fits));
    assert.ok(fits.cleric.now < strongest * 1.3, JSON.stringify(fits));
  });

  test('the character alone counts all its heals, as before', () => {
    const { party, state } = partyOf('cleric', true);
    assert.equal(state.team.length, 0);
    const before = labyrinthFit(state, party, without);
    assert.equal(labyrinthFit(state, party, content), before);
    assert.equal(labyrinthFit(state, party, counted(0)), before);
  });
});

// The author, 3.12.2026: „musisz mocno zmniejszyć poziom trudnosci
// Labiryntu gość z boskim eq tak ulepszonym itp to powinien sobie radzić
// dobrze i przechodzić nawet Piekielny dość sprawnie” and „ale to nie
// powinno być jakimiś funkcjami robione, że if boski ekwipunek to stwory
// słabsze tylko po prostu powinny być proporcjonalnie słabsze”, then, of
// the 0.4 of 0.6.25: „Ja myślałem raczej o zrobieniu -20% maks” and
// „maksymalnie myslalem zejsc 20% w dol do 80%”. fit.share, fit.least and
// fit.single.from are all 0.8 of what they were in 0.6.24, so every
// creature of the Labirynt is 0.8 as strong as it was against the same
// party, whatever its gear (DECISIONS.md, „Labirynt: stwory o 20% słabsze,
// nie o 60%”).
describe('every creature proportionally weaker for every party (3.12.2026)', () => {
  // The Labirynt of version 0.6.24.
  const was = { share: 0.5, least: 1, from: 3 };
  const before = { ...content, labyrinth: { ...rules, fit: { ...rules.fit, share: was.share, least: was.least, single: { ...rules.fit.single, from: was.from } } } };
  const times = rules.fit.share / was.share;
  const close = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= 1e-9 * Math.abs(b);
  const partyOf = (/** @type {string} */ classId, /** @type {number} */ level, alone = false) => {
    const one = playerOf('realistic', classId, level, content);
    const going = alone ? [] : companionsOf(one.plan, level, 0, content);
    const party = { character: one.character, equipped: one.equipped, name: 'Drużyna', companions: going };
    const state = newLabyrinth({ day: '2026-12-03', charLevel: labyrinthCharLevel(one.character), companions: going, seed: 'słabsze' });
    return { party, state };
  };

  test('the share, the least and fit.single.from all cut by the same part, by a fifth at most', () => {
    assert.ok(times >= 0.8 && times < 1, String(times));
    assert.ok(close(rules.fit.least, was.least * times), JSON.stringify(rules.fit));
    assert.ok(close(rules.fit.single.from, was.from * times), JSON.stringify(rules.fit));
  });

  test("every party, strong, weak or alone, measured that part of what it was, and every room's creatures that part as strong in their blows and their HP", () => {
    const naked = { party: { character: newCharacter('mage', { level: 30, classLevel: 30 }), equipped: [], name: 'Nagi', companions: [] }, state: newLabyrinth({ day: '2026-12-03', charLevel: 30, companions: [], seed: 'słabsze' }) };
    const parties = [partyOf('warrior', 263), partyOf('cleric', 263), partyOf('mage', 107), partyOf('shadow', 263, true), naked];
    for (const { party, state } of parties) {
      const now = labyrinthFit(state, party, content);
      const then = labyrinthFit(state, party, before);
      assert.ok(close(now, then * times), `${now} ${then}`);
      const withCompanions = state.team.length > 0;
      for (const level of [1, 2, 3, 4]) {
        for (const type of ['fight', 'elite', 'guardian']) {
          for (const strong of type === 'fight' ? [false, true] : [false]) {
            const a = labyrinthStrength(level, type, state.charLevel, content, now, strong, withCompanions);
            const b = labyrinthStrength(level, type, state.charLevel, before, then, strong, withCompanions);
            assert.ok(close(a[0], b[0] * times) && close(a[1], b[1] * times), `${level} ${type} ${strong}: ${a} ${b}`);
          }
        }
      }
    }
    // The floor too: the weak party at fit.least now as at fit.least then.
    assert.equal(labyrinthFit(naked.state, naked.party, content), rules.fit.least);
  });

  test('in the fight too: the guardian of Piekielny with that part of its HP and its blows', () => {
    const { party, state } = partyOf('warrior', 263);
    const hell = { ...state, level: 4 };
    const row = labyrinthMap(hell.day, 4, content).rows.length - 1;
    const guardian = (/** @type {Record<string, any>} */ data) => labyrinthFight({ state: hell, type: 'guardian', row, room: 0, party, seed: 'słabsze' }, data).fights[0].enemiesView[0];
    const now = guardian(content);
    const then = guardian(before);
    assert.ok(Math.abs(now.maxHp / then.maxHp - times) < 0.02, `${now.maxHp} ${then.maxHp}`);
    const most = (/** @type {{ damage: string }} */ enemy) => Number(enemy.damage.split('–')[1]);
    assert.ok(Math.abs(most(now) / most(then) - times) < 0.05, `${now.damage} ${then.damage}`);
  });
});

describe('the strong rooms (1253)', () => {
  const { strongRooms: _, ...plain } = rules;
  const without = { ...content, labyrinth: plain };

  test('at most one a row after the first, an ordinary fight, about the data\'s chance a row; the rooms and roads as without them; always a way around', () => {
    let marked = 0;
    let rows = 0;
    for (const day of days) {
      for (const level of [1, 2, 3, 4]) {
        const map = labyrinthMap(day, level, content);
        assert.deepEqual(
          map.rows.map((rooms) => rooms.map(({ type, links }) => ({ type, links }))),
          labyrinthMap(day, level, without).rows,
        );
        // The first row, where every level starts, has none.
        assert.ok(map.rows[0].every((room) => !room.strong));
        map.rows.slice(1, -1).forEach((rooms, index) => {
          const row = index + 1;
          if (rules.levels[level - 1].strongRooms !== false) rows += 1;
          const strong = rooms.filter((room) => room.strong);
          assert.ok(strong.length <= 1, `${day} ${level} row ${row}`);
          assert.ok(strong.every((room) => room.type === 'fight'));
          marked += strong.length;
          // From every room of the row before, a room that is not strong.
          for (const from of map.rows[row - 1]) assert.ok(from.links.some((next) => !rooms[next].strong), `${day} ${level} row ${row}`);
        });
        assert.ok(!map.rows.at(-1)[0].strong);
      }
    }
    // Fewer than the chance a row: a row without an ordinary fight has none.
    assert.ok(marked / rows > rules.strongRooms.chance * 0.6 && marked / rows <= rules.strongRooms.chance, `${marked} / ${rows}`);
  });

  test('their creatures strongRooms.strength times stronger, in their blows and HP, in the fight and on the board', () => {
    const [damage, hp] = rules.strongRooms.strength;
    const base = labyrinthStrength(2, 'fight', 60, content);
    assert.deepEqual(labyrinthStrength(2, 'fight', 60, content, 1, true), [base[0] * damage, base[1] * hp]);
    // An elite and the guardian are never strong rooms; the flag alone changes nothing for them in the map.
    const day = days.find((one) => labyrinthMap(one, 2, content).rows.some((rooms) => rooms.some((room) => room.strong)));
    const map = labyrinthMap(day, 2, content);
    const row = map.rows.findIndex((rooms) => rooms.some((room) => room.strong));
    const room = map.rows[row].findIndex((one) => one.strong);
    const { character, equipped } = strongClimber();
    const party = { character, equipped, name: 'Wspinacz', companions: [] };
    const state = { ...newLabyrinth({ day, charLevel: 60, companions: [], seed: 'test' }), level: 2 };
    const enemyHp = (data) => labyrinthFight({ state, type: 'fight', row, room, party, seed: 'walka' }, data).fights[0].enemiesView.reduce((sum, enemy) => sum + enemy.maxHp, 0);
    const ratio = enemyHp(content) / enemyHp(without);
    assert.ok(Math.abs(ratio - hp) < 0.02 * hp, String(ratio));
    // The board shows it: a strong room is never safer than the same room would be.
    const weak = { character: newCharacter('mage', { level: 60, classLevel: 60 }), equipped: [], name: 'Słaby', companions: [] };
    const rank = (data) => DANGER_LEVELS.indexOf(roomDanger({ state, type: 'fight', row, room, party: weak, seed: 'danger' }, data));
    assert.ok(rank(content) >= rank(without));
  });
});

describe('Poziom 1 without strong rooms (26.11.2026)', () => {
  // The author: „I co zrobiłeś z Labiryntem, że teraz ludzie padają jak
  // muchy na pierwszym poziomie już”: 95% of the days lost on Poziom 1 were
  // lost in a strong room (DECISIONS.md, „Labirynt: Poziom 1 znów do
  // przejścia”).
  test('Poziom 1 has none, Poziomy 2, 3 and Piekielny keep them; strongRoom says what the map says; the level\'s flag in the data decides', () => {
    assert.equal(rules.levels[0].strongRooms, false);
    const counts = [0, 0, 0, 0];
    for (const day of days) {
      for (const level of [1, 2, 3, 4]) {
        labyrinthMap(day, level, content).rows.forEach((rooms, row) =>
          rooms.forEach((room, index) => {
            if (room.strong) counts[level - 1] += 1;
            assert.equal(strongRoom({ day, level }, row, index, content), Boolean(room.strong), `${day} ${level} ${row}:${index}`);
          }),
        );
      }
    }
    assert.equal(counts[0], 0);
    for (const level of [2, 3, 4]) assert.ok(counts[level - 1] > days.length, `level ${level}: ${counts[level - 1]} in ${days.length} days`);
    // With the flag on, Poziom 1 would have them again.
    const levels = rules.levels.map((level, index) => (index === 0 ? { ...level, strongRooms: true } : level));
    const back = { ...content, labyrinth: { ...rules, levels } };
    assert.ok(days.some((day) => labyrinthMap(day, 1, back).rows.some((rooms) => rooms.some((room) => room.strong))));
  });

  test('a fight of Poziom 1 is as strong as an ordinary one: no room of it is six times stronger', () => {
    const { character, equipped } = strongClimber();
    const party = { character, equipped, name: 'Wspinacz', companions: [] };
    const levels = rules.levels.map((level, index) => (index === 0 ? { ...level, strongRooms: true } : level));
    const back = { ...content, labyrinth: { ...rules, levels } };
    const day = days.find((one) => labyrinthMap(one, 1, back).rows.some((rooms) => rooms.some((room) => room.strong)));
    const row = labyrinthMap(day, 1, back).rows.findIndex((rooms) => rooms.some((room) => room.strong));
    const room = labyrinthMap(day, 1, back).rows[row].findIndex((one) => one.strong);
    const state = newLabyrinth({ day, charLevel: 60, companions: [], seed: 'test' });
    const enemyHp = (data) => labyrinthFight({ state, type: 'fight', row, room, party: { ...party, fit: 1 }, seed: 'walka' }, data).fights[0].enemiesView.reduce((sum, enemy) => sum + enemy.maxHp, 0);
    // The room that was strong is now an ordinary fight, 1 time, not 6.
    const ratio = enemyHp(back) / enemyHp(content);
    assert.ok(Math.abs(ratio - rules.strongRooms.strength[1]) < 0.02 * rules.strongRooms.strength[1], String(ratio));
  });
});

describe('the Artefakty', () => {
  test('a guardian\'s by its level\'s rarities, never above them (857); sizes by their weights; any of the eight elements', () => {
    const rng = createRng('drops');
    const counts = { rarity: {}, size: {}, element: {} };
    const n = 6000;
    for (let i = 0; i < n; i++) {
      const artifact = makeArtifact(rules.levels[0].artifact, rng, content);
      for (const key of ['rarity', 'size', 'element']) counts[key][artifact[key]] = (counts[key][artifact[key]] ?? 0) + 1;
      const size = rules.core.sizes.find((one) => one.id === artifact.size);
      assert.equal(artifact.traits.length, size.traits);
      assert.equal(Boolean(artifact.ability), size.ability);
      const element = rules.core.elements.find((one) => one.id === artifact.element);
      assert.ok(artifact.traits.every((trait) => element.traits.includes(trait)));
    }
    assert.deepEqual(Object.keys(counts.rarity).sort(), ['common', 'rare', 'unique']);
    assert.ok(Math.abs(counts.rarity.common / n - 0.55) < 0.03);
    assert.ok(Math.abs(counts.size.small / n - 0.6) < 0.03);
    assert.ok(Math.abs(counts.size.large / n - 0.1) < 0.02);
    assert.equal(Object.keys(counts.element).length, 8);
    // Each level a little more of the rarer ones, never for certain; only
    // Piekielny can give the rarest.
    const share = (weights, ids) => ids.reduce((sum, id) => sum + (weights[id] ?? 0), 0) / Object.values(weights).reduce((sum, weight) => sum + weight, 0);
    const rarer = rules.levels.map((level) => share(level.artifact, ['unique', 'epic', 'legendary', 'mythic', 'divine']));
    assert.ok(rarer[1] > rarer[0] && rarer[2] > rarer[1] && rarer[3] > rarer[2]);
    assert.ok(rules.levels.every((level) => level.artifact.common > 0));
    assert.ok(rules.levels.slice(0, 3).every((level) => !level.artifact.mythic && !level.artifact.divine));
    assert.ok(rules.levels[3].artifact.divine > 0);
  });

  test('sockets: a tenth of the level, at least three (858 v2 A); a small one takes 1, a medium 2, a large 3', () => {
    assert.equal(coreSockets(1, content), 3);
    assert.equal(coreSockets(39, content), 3);
    assert.equal(coreSockets(40, content), 4);
    assert.equal(coreSockets(205, content), 20);
    const core = { absorbed: [{ element: 'fire', size: 'large', rarity: 'common', traits: ['damage', 'main-stat'], ability: 'shield' }, { element: 'fire', size: 'small', rarity: 'common', traits: ['damage'] }] };
    assert.equal(freeSockets(core, 50, content), 1);
  });

  test('the numbers: the rarity\'s budget, the size, +10% a level of upgrade (+10 doubles them), the gem\'s bonus', () => {
    const artifact = { element: 'fire', size: 'medium', rarity: 'epic', traits: ['damage', 'main-stat'], upgrade: 0 };
    const base = traitValue(artifact, 'damage', 0, content);
    assert.ok(Math.abs(base - 0.005 * 2.1) < 1e-12);
    assert.ok(Math.abs(traitValue({ ...artifact, upgrade: 10 }, 'damage', 0, content) / base - 2) < 1e-9);
    assert.ok(Math.abs(traitValue({ ...artifact, upgrade: 3 }, 'damage', 0, content) / base - 1.3) < 1e-9);
    assert.ok(Math.abs(traitValue(artifact, 'damage', 0.35, content) / base - 1.35) < 1e-9);
    assert.ok(Math.abs(traitValue({ ...artifact, size: 'large' }, 'damage', 0, content) / base - 1.25) < 1e-9);
    assert.ok(abilityValue({ ...artifact, size: 'large', ability: 'shield' }, 0, content) > 0);
    // An ability's number grows with the square root of the budget: a boski
    // Drugi oddech at +10 with a diamond gives back about a quarter of the HP.
    const rally = rules.core.abilities.find((one) => one.id === 'rally').value;
    assert.ok(Math.abs(abilityValue({ ...artifact, size: 'large', rarity: 'divine', ability: 'rally', upgrade: 10 }, 0.35, content) - rally * 2 * 2 * 1.35) < 1e-12);
    assert.equal(abilityValue({ ...artifact, size: 'large', ability: 'sure-first' }, 0, content), 0);
    assert.equal(artifactName({ ...artifact, size: 'small' }, content), 'Mały Artefakt ognia');
  });

  test('upgrades up to +10, each dearer, no failure; a dissolved one gives back half its Odłamki, a broken one its rarity\'s for each socket and half of them', () => {
    let artifact = { element: 'earth', size: 'large', rarity: 'rare', traits: ['armor', 'endurance'], ability: 'rally', upgrade: 0, spent: 0 };
    const costs = [];
    while (artifactUpgradeCost(artifact, content) !== null) {
      costs.push(artifactUpgradeCost(artifact, content));
      artifact = upgradedArtifact(artifact, content);
    }
    assert.equal(artifact.upgrade, 10);
    assert.deepEqual(costs, rules.core.upgrade.costs.map((cost) => cost * 3));
    assert.ok(costs.every((cost, index) => index === 0 || cost > costs[index - 1]));
    const spent = costs.reduce((sum, cost) => sum + cost, 0);
    assert.equal(artifact.spent, spent);
    assert.equal(upgradedArtifact(artifact, content), artifact);
    assert.equal(dissolveShards(artifact, content), Math.floor(spent / 2));
    assert.equal(breakShards({ ...artifact, upgrade: 0, spent: 0 }, content), rules.core.break.rare * 3);
    assert.equal(breakShards(artifact, content), rules.core.break.rare * 3 + Math.floor(spent / 2));
  });

  // A player, 15.11.2026: „Mam artefakt który daje 1% do głównej statystyki
  // klasy, tylko jak sprawdzić która to jest główna?”.
  test('the trait of the class\'s main stat names that stat for the character\'s class; without a class as before', () => {
    const artifact = { element: 'fire', size: 'small', rarity: 'rare', traits: ['main-stat'], ability: null, upgrade: 0 };
    const plain = artifactView(artifact, content).traits[0].text;
    assert.match(plain, /głównej statystyki klasy$/);
    const named = Object.fromEntries(['warrior', 'archer', 'mage', 'cleric', 'shadow'].map((classId) => [classId, artifactView(artifact, content, 0, classId).traits[0].text]));
    assert.deepEqual(named, {
      warrior: `${plain} (Siła)`,
      archer: `${plain} (Zręczność)`,
      mage: `${plain} (Intelekt)`,
      cleric: `${plain} (Intelekt)`,
      shadow: `${plain} (Zręczność)`,
    });
    // Another trait stays as it is.
    assert.equal(artifactView({ ...artifact, traits: ['damage'] }, content, 0, 'archer').traits[0].text, artifactView({ ...artifact, traits: ['damage'] }, content).traits[0].text);
  });

  test('every level of upgrade shows in the numbers, small ones too (the author, 14.11.2026: a Mały Artefakt trucizny +4 still read 0,2%)', () => {
    const poison = { element: 'poison', size: 'small', rarity: 'common', traits: ['lifesteal'], ability: null, upgrade: 0, spent: 0 };
    const kwarc = 0.05;
    const texts = Array.from({ length: 11 }, (_, upgrade) => artifactView({ ...poison, upgrade }, content, kwarc).traits[0].text);
    assert.equal(texts[0], '0,16% zadanych obrażeń wraca jako HP');
    assert.equal(texts[4], '0,22% zadanych obrażeń wraca jako HP');
    assert.ok(texts.every((text, index) => index === 0 || text !== texts[index - 1]), texts.join(' | '));
    assert.equal(texts[3], '0,20% zadanych obrażeń wraca jako HP');
    // Below 1% two decimals, from 1% one, as before.
    assert.equal(artifactView({ element: 'fire', size: 'small', rarity: 'rare', traits: ['damage'], ability: null, upgrade: 2 }, content).traits[0].text, '+0,81% obrażeń');
    assert.equal(artifactView({ element: 'fire', size: 'large', rarity: 'divine', traits: ['damage'], ability: null, upgrade: 0 }, content).traits[0].text, '+2,5% obrażeń');
  });

  // A moderator, 16.12.2026: a pospolity Mały Artefakt trucizny in the Rdzeń
  // (with its gem) and a rzadki one in the Skrytka both at 0,20% („Czy to
  // normalne?”); the author: „Zakresy powinny być różne i wraz z poziomem
  // rzadkości - Artefakty silniejsze”.
  test('each rarity has its range, from its budget (the numbers before the ranges) to just under the next one\'s: a rarer Artefakt always has the bigger number, before the gem', () => {
    const ids = content.rarities.map((rarity) => rarity.id);
    for (const [index, id] of ids.entries()) {
      const [bottom, top] = rarityRange(id, content);
      assert.equal(bottom, content.raritiesById[id].budget, id);
      assert.ok(top > bottom, id);
      const next = ids[index + 1] ? rarityRange(ids[index + 1], content)[0] : null;
      if (next !== null) assert.ok(top < next && next - top < 0.011, `${id}: ${top}, then ${next}`);
    }
    // The top rarity's range as wide as the one under it.
    const width = (id) => rarityRange(id, content)[1] / rarityRange(id, content)[0];
    assert.ok(Math.abs(width('divine') - width('mythic')) < 0.01);
    // Every trait and the abilities, of every size, at every upgrade: the top
    // of a rarity's range under the bottom of the next one's.
    for (const size of rules.core.sizes) {
      for (let upgrade = 0; upgrade <= rules.core.upgrade.max; upgrade++) {
        const kinds = [
          ...rules.core.traits.map((trait) => [trait.id, (rarity) => traitRange({ element: 'fire', size: size.id, rarity, traits: [trait.id], upgrade }, trait.id, 0, content)]),
          ...['shield', 'rally'].map((ability) => [ability, (rarity) => abilityRange({ element: 'fire', size: size.id, rarity, traits: ['damage'], ability, upgrade }, 0, content)]),
        ];
        for (const [kind, rangeOf] of kinds) {
          const ranges = ids.map(rangeOf);
          for (const [index, [bottom, top]] of ranges.entries()) {
            assert.ok(bottom < top, `${kind} ${size.id} +${upgrade} ${ids[index]}`);
            if (index > 0) assert.ok(ranges[index - 1][1] < bottom, `${kind} ${size.id} +${upgrade}: ${ids[index - 1]} under ${ids[index]}`);
          }
        }
      }
    }
    // The report's Mały Artefakt trucizny: the best pospolity under the worst rzadki.
    const poison = (rarity, roll) => ({ element: 'poison', size: 'small', rarity, traits: ['lifesteal'], ability: null, upgrade: 0, roll });
    assert.ok(traitValue(poison('common', 1), 'lifesteal', 0, content) < traitValue(poison('rare', 0), 'lifesteal', 0, content));
    assert.deepEqual(
      ids.map((rarity) => artifactView(poison(rarity, 0.5), content).traits[0].range),
      ['0,15–0,20%', '0,20–0,25%', '0,26–0,31%', '0,32–0,39%', '0,39–0,48%', '0,48–0,60%', '0,60–0,75%'],
    );
  });

  test('a new Artefakt draws its place in its rarity\'s range, in hundredths, and each of its numbers lies in that range', () => {
    const rng = createRng('places');
    const rolls = [];
    for (let i = 0; i < 3000; i++) {
      const artifact = makeArtifact(rules.levels[3].artifact, rng, content);
      const roll = /** @type {number} */ (artifact.roll);
      rolls.push(roll);
      assert.ok(roll >= 0 && roll <= 1);
      assert.equal(Math.round(roll * 100) / 100, roll);
      for (const id of artifact.traits) {
        const [bottom, top] = traitRange(artifact, id, 0, content);
        const value = traitValue(artifact, id, 0, content);
        assert.ok(value >= bottom - 1e-15 && value <= top + 1e-15, `${artifact.rarity} ${id}`);
      }
      if (abilityValue(artifact, 0, content) > 0) {
        const [bottom, top] = abilityRange(artifact, 0, content);
        const value = abilityValue(artifact, 0, content);
        assert.ok(value >= bottom - 1e-15 && value <= top + 1e-15, `${artifact.rarity} ${artifact.ability}`);
      }
    }
    // Over the whole range alike.
    assert.equal(Math.min(...rolls), 0);
    assert.equal(Math.max(...rolls), 1);
    const mean = rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length;
    assert.ok(Math.abs(mean - 0.5) < 0.03, String(mean));
    // The rarity's factor: the range's bottom at 0, its top at 1.
    const epic = { element: 'fire', size: 'small', rarity: 'epic', traits: ['damage'], upgrade: 0 };
    assert.equal(rarityFactor({ ...epic, roll: 0 }, content), 2.1);
    assert.ok(Math.abs(rarityFactor({ ...epic, roll: 1 }, content) - 2.59) < 1e-12);
    assert.ok(Math.abs(rarityFactor({ ...epic, roll: 0.5 }, content) - 2.345) < 1e-12);
  });

  test('an Artefakt from before the ranges (no roll) takes its place from its id: the same every time, never below its old numbers; with neither, the bottom', () => {
    const old = { element: 'poison', size: 'small', rarity: 'rare', traits: ['lifesteal'], ability: null, upgrade: 2, spent: 4 };
    // Neither a roll nor an id: the bottom, the numbers before the ranges.
    const before = traitValue(old, 'lifesteal', 0, content);
    assert.ok(Math.abs(before - 0.0015 * 1.35 * 1.2) < 1e-15);
    const places = Array.from({ length: 1000 }, (_, index) => artifactRoll({ ...old, id: index + 1 }));
    for (const [index, place] of places.entries()) {
      const id = index + 1;
      assert.equal(artifactRoll({ ...old, id }), place);
      assert.ok(place >= 0 && place <= 1 && Math.round(place * 100) / 100 === place);
      assert.ok(traitValue({ ...old, id }, 'lifesteal', 0, content) >= before);
    }
    // Spread over the whole range, not at its bottom.
    const mean = places.reduce((sum, place) => sum + place, 0) / places.length;
    assert.ok(mean > 0.45 && mean < 0.55, String(mean));
    // The same after an upgrade (the id stays); a roll of its own goes first.
    assert.equal(artifactRoll(upgradedArtifact({ ...old, id: 7 }, content)), places[6]);
    assert.equal(artifactRoll({ ...old, id: 7, roll: 0.25 }), 0.25);
  });

  test('the card gives each number its rarity\'s range at the Artefakt\'s size and upgrade, with the same gem as the number; an ability with a number too', () => {
    const large = { id: 12, element: 'nature', size: 'large', rarity: 'epic', traits: ['hp', 'vitality'], ability: 'rally', upgrade: 3, roll: 0.4 };
    const lines = (view) => ({ traits: view.traits.map((trait) => [trait.text, trait.range]), ability: view.ability && [view.ability.text, view.ability.range], gem: view.gem });
    assert.deepEqual(lines(artifactView(large, content)), {
      traits: [
        ['+2,2% maks. HP', '2–2,5%'],
        ['+3% Witalności', '2,7–3,4%'],
      ],
      ability: ['Raz na walkę, gdy HP postaci spadnie poniżej 30% maks. HP, wraca jej 9,8% maks. HP.', '9,4–10%'],
      gem: 0,
    });
    // Absorbed, with the Rdzeń's diamond in the numbers and in their ranges.
    assert.deepEqual(lines(artifactView(large, content, 0.35)), {
      traits: [
        ['+3% maks. HP', '2,8–3,4%'],
        ['+4% Witalności', '3,7–4,5%'],
      ],
      ability: ['Raz na walkę, gdy HP postaci spadnie poniżej 30% maks. HP, wraca jej 13% maks. HP.', '13–14%'],
      gem: 0.35,
    });
    // An ability without a number has no range.
    assert.equal(artifactView({ ...large, ability: 'sure-first' }, content).ability?.range, null);
    // In English with a decimal point.
    const poison = { element: 'poison', size: 'small', rarity: 'rare', traits: ['lifesteal'], ability: null, upgrade: 0, roll: 0.5 };
    assert.equal(artifactView(poison, { ...content, language: 'en' }).traits[0].range, '0.20–0.25%');
  });

  test('the data check: a range for every rarity, from its bottom up, each over the one below it', () => {
    const data = loadData();
    const { divine: _, ...ranges } = data.labyrinth.core.ranges;
    data.labyrinth.core.ranges = { ...ranges, rare: [1.3, 1.69], epic: [2.59, 2.1], ancient: [5, 6] };
    assert.deepEqual(validateData(data), [
      'labyrinth.json: ranges ma nieznaną rzadkość "ancient"',
      'labyrinth.json: zakres rzadkości rare musi zaczynać się powyżej zakresu common',
      'labyrinth.json: zakres rzadkości epic od większej do mniejszej',
      'labyrinth.json: ranges nie ma zakresu rzadkości "divine"',
    ]);
  });

  test('resonance: 2, 4 and 6 of one element give its growing bonus (861 A)', () => {
    const fire = { element: 'fire', size: 'small', rarity: 'common', traits: ['damage'] };
    const tiers = [1, 2, 3, 4, 5, 6, 7].map((count) => coreResonance(Array(count).fill(fire), content).find((one) => one.element === 'fire'));
    assert.deepEqual(tiers.map((one) => one.tier), [0, 1, 1, 2, 2, 3, 3]);
    assert.deepEqual(tiers.map((one) => one.next), [2, 4, 4, 6, 6, null, null]);
    const values = rules.core.elements.find((one) => one.id === 'fire').resonance.values;
    const damage = (count) => coreEffects({ absorbed: Array(count).fill(fire) }, 'warrior', content).damage;
    assert.ok(Math.abs(damage(2) - (2 * 0.005 + values[0])) < 1e-12);
    assert.ok(Math.abs(damage(6) - (6 * 0.005 + values[2])) < 1e-12);
  });

  test('the Rdzeń in the character\'s stats (the `core` source) and fights; the gem raises it; companions untouched', () => {
    // With points in Witalność, which no class level gives since 22.12.2026.
    const character = newCharacter('archer', { level: 80, classLevel: 60, points: { vitality: 200 } });
    const core = {
      absorbed: [
        { element: 'fire', size: 'medium', rarity: 'epic', traits: ['damage', 'main-stat'], upgrade: 5 },
        { element: 'nature', size: 'medium', rarity: 'epic', traits: ['hp', 'vitality'], upgrade: 5 },
        { element: 'lightning', size: 'large', rarity: 'legendary', traits: ['speed', 'crit'], ability: 'first-strike', upgrade: 2 },
      ],
      gem: null,
    };
    const plain = computeStats(character, [], content);
    const cored = computeStats({ ...character, core }, [], content);
    assert.equal(plain.sources.dexterity.core, 0);
    assert.ok(cored.sources.dexterity.core > 0, 'the archer\'s main stat');
    assert.ok(cored.sources.vitality.core > 0);
    assert.equal(cored.totals.dexterity, plain.totals.dexterity + cored.sources.dexterity.core);
    const before = combatValues(character, [], content);
    const after = combatValues({ ...character, core }, [], content);
    assert.ok(after.damage > before.damage && after.maxHp > before.maxHp && after.speed > before.speed);
    const withGem = combatValues({ ...character, core: { ...core, gem: 'diamond' } }, [], content);
    assert.ok(withGem.maxHp > after.maxHp);
    const unit = playerCombatant({ character: { ...character, core }, equipped: [], name: 'A' }, content);
    assert.equal(unit.firstStrike, true);
    // Pierwszy ruch: the character moves first.
    const enemies = [playerCombatant({ character: newCharacter('shadow', { level: 80 }), equipped: [], name: 'Szybki', id: 'e0', side: 'enemy' }, content)];
    const fight = simulateFight({ allies: [unit], enemies, rng: createRng('first'), content, record: true });
    const firstMove = fight.events.find((event) => ['hit', 'crit', 'dodge', 'skill'].includes(event.kind));
    assert.equal(firstMove.actor, unit.id);
    // A fight without any of it draws the same as before.
    const a = simulateFight({ allies: [playerCombatant({ character, equipped: [], name: 'A' }, content)], enemies, rng: createRng('same'), content });
    const b = simulateFight({ allies: [playerCombatant({ character: { ...character, core: { absorbed: [] } }, equipped: [], name: 'A' }, content)], enemies, rng: createRng('same'), content });
    assert.deepEqual(a.units, b.units);
  });
});
