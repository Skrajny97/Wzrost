// Every fight goes on to its end (the author, 27.12.2026: „powinni ogólnie
// wszyscy walczyć do końca chyba, że wychodzi to na remis i niemożliwość
// dociągnięcia do końca”): no retreat after 300 moves, no judge. A draw only
// when nobody can finish the fight (balance.json, combat.standstill), and an
// exploration goes on after one. An attack on a bar of many keeps its set
// length (combat.attackMoves), as there the damage counts, not the win.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { beastLairs, createRng, guildBeastFight, monsterCombatant, playerCombatant, simulateFight, simulateHunt } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const { combat } = content.balance;
const withCombat = (numbers) => ({ ...content, balance: { ...content.balance, combat: { ...combat, ...numbers } } });
const warrior = playerOf('realistic', 'warrior', 100, content);
const unit = () => playerCombatant({ ...warrior, name: 'Ala' }, content);
const boar = (hp, more = {}) => ({ ...monsterCombatant({ monsterId: 'boar', level: 100, id: 'e0' }, content), hp, maxHp: hp, ...more });
const shareOf = (fight, id, maxHp) => fight.units.find((one) => one.id === id).hp / maxHp;

describe('Fights to the end', () => {
  test('a fight longer than an attack goes on till one side falls', () => {
    // A foe with so much HP that the 300 moves of a retreat were not enough.
    const ally = { ...unit(), hp: 1e9, maxHp: 1e9 };
    const attack = simulateFight({ allies: [ally], enemies: [boar(1e9)], rng: createRng('miara'), content, maxActions: 300 });
    const hp = Math.round((1e9 - attack.units.find((one) => one.id === 'e0').hp) * 2.5);
    const fight = simulateFight({ allies: [ally], enemies: [boar(hp)], rng: createRng('miara'), content });
    assert.equal(fight.won, true);
    assert.ok(fight.actions > 600, `${fight.actions}`);
    // The first 300 moves are the same as ever.
    const before = simulateFight({ allies: [ally], enemies: [boar(hp)], rng: createRng('miara'), content, maxActions: 300 });
    assert.equal(before.won, null);
    assert.equal(before.actions, 300);
  });

  test('a fight nobody can finish is a draw once neither side comes nearer to its fall', () => {
    const { moves, share } = combat.standstill;
    const fight = simulateFight({ allies: [{ ...unit(), hp: 1e12, maxHp: 1e12 }], enemies: [boar(1e12)], rng: createRng('pat'), content });
    assert.equal(fight.won, null);
    // The first look sees where they stand, the second that nothing changes.
    assert.equal(fight.actions, 2 * moves);
    assert.ok(1 - shareOf(fight, 'e0', 1e12) < share);
    // A foe that loses a little more than the share between two looks is
    // fought on, but never longer than the guard of the server.
    const slow = simulateFight({ allies: [{ ...unit(), hp: 1e12, maxHp: 1e12 }], enemies: [boar(1e12)], rng: createRng('pat'), content: withCombat({ standstill: { moves, share: 0 } }) });
    assert.equal(slow.won, null);
    assert.equal(slow.actions, combat.maxActions);
  });

  test('an exploration goes on after a draw, with nothing for the fight', () => {
    // No fight may end: every one is a draw before its first move.
    const drawn = withCombat({ maxActions: 0 });
    const { maxHp } = unit();
    const hunt = simulateHunt({ ...warrior, hp: maxHp, name: 'Ala', areaId: 'glade-heart', minutes: 60, seed: 'remis' }, drawn);
    assert.equal(hunt.result, 'success');
    assert.equal(hunt.fights.length, hunt.plannedFights);
    assert.ok(hunt.fights.length > 1);
    for (const fight of hunt.fights) assert.deepEqual([fight.won, fight.xp, fight.gold, fight.materials, fight.chests], [null, 0, 0, {}, []]);
    assert.equal(hunt.xp, 0);
    const told = hunt.entries.filter((entry) => entry.type === 'fight');
    assert.ok(told.every((entry) => entry.text.includes('kończy się remisem')), told[0].text);
    // As the game has it, the same exploration is won.
    const whole = simulateHunt({ ...warrior, hp: maxHp, name: 'Ala', areaId: 'glade-heart', minutes: 60, seed: 'remis' }, content);
    assert.ok(whole.fights.every((fight) => fight.won === true));
  });

  test("an attack on the guild's Bestia lasts as long as it did, and says that its time was up", () => {
    const lair = beastLairs(content)[3];
    const { character, equipped } = playerOf('realistic', 'cleric', 200, content);
    const beast = { monsterId: lair.champion, areaId: lair.id, level: 60, hp: 1e12, maxHp: 1e12 };
    const fight = guildBeastFight({ character, equipped, name: 'Ala', beast, seed: 'atak' }, content);
    assert.equal(fight.won, null);
    assert.equal(fight.actions, combat.attackMoves);
    assert.equal(fight.replay.over, true);
    assert.ok(fight.damage > 0);
  });
});
