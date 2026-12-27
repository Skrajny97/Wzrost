// The HP bars of Podbój's defenders in the engine (CONQUEST_BARS;
// src/engine/conquest.js; DECISIONS.md, "Podbój: paski HP obrońców"): an
// attack is a duel of the Arena between the two characters as they are, with
// nothing evened out, against what is left on the defender's bar; the bar
// stays at the defender's lowest point in the fight, so attackers in a row
// take one stronger than each of them; and how far each guild has got.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { arenaDuel, conquestAssaults, conquestCardHp, conquestDefenderFight } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const CLASSES = content.classes.map((cls) => cls.id);
const made = new Map();
const fighter = (classId, level, set = 0) => {
  const key = `${classId}:${level}:${set}`;
  if (!made.has(key)) {
    const { character, equipped } = playerOf('realistic', classId, level, content, set);
    made.set(key, { character, equipped, name: classId });
  }
  return made.get(key);
};
const full = (defender) => {
  const maxHp = conquestCardHp(defender, content);
  return { hp: maxHp, maxHp };
};

describe("Podbój: the defenders' bars", () => {
  test('the first attack on a defender is the duel the two would have on the Arena, whatever their levels', () => {
    for (const [index, classId] of CLASSES.entries()) {
      for (const [level, against] of [[120, 120], [60, 210], [250, 90]]) {
        const attacker = fighter(classId, level);
        const defender = fighter(CLASSES[(index + 2) % CLASSES.length], against, 1);
        const duel = arenaDuel({ attacker, defender, seed: `s${index}` }, content);
        const fight = conquestDefenderFight({ attacker, defender, bar: full(defender), seed: `s${index}` }, content);
        assert.equal(fight.actions, duel.moves);
        assert.deepEqual([fight.replay.allies, fight.replay.enemies], [duel.fight.allies, duel.fight.enemies]);
        // The same events, blow by blow; the Arena's judge has his word after
        // a duel out of moves, the bar needs none.
        assert.deepEqual(fight.replay.events, duel.fight.events.filter((event) => event.kind !== 'limit'));
      }
    }
  });

  test("the defender enters with what its bar has left, and the bar stays at its lowest point in the fight", () => {
    // An attacker 20 levels lower since 22.12.2026: one of the healer's own
    // level no longer gives it a chance to heal back in the fight.
    const attacker = fighter('mage', 130);
    const healer = fighter('cleric', 150);
    const { maxHp } = full(healer);
    let healed = 0;
    for (let n = 0; n < 16; n += 1) {
      const hp = Math.round(maxHp * 0.6);
      const fight = conquestDefenderFight({ attacker, defender: healer, bar: { hp, maxHp }, seed: n }, content);
      assert.deepEqual([fight.replay.enemies[0].hp, fight.replay.enemies[0].maxHp], [hp, maxHp]);
      assert.equal(fight.left, hp - fight.damage);
      assert.ok(fight.left >= 0 && fight.damage >= 0);
      assert.ok(fight.left <= Math.min(hp, fight.ended), `${fight.left} ${fight.ended}`);
      assert.equal(fight.fallen, fight.left === 0);
      if (fight.won) assert.ok(fight.fallen);
      // What it healed back in the fight does not come back to the bar.
      if (fight.ended > fight.left) healed += 1;
      assert.equal(conquestDefenderFight({ attacker, defender: healer, bar: { hp, maxHp }, seed: n }, content, { record: false }).damage, fight.damage);
    }
    assert.ok(healed > 0, 'the healer never healed');
  });

  test('one much weaker takes little and takes no help, but a guild of them in a row takes the defender down', () => {
    const defender = fighter('cleric', 150);
    const bar = full(defender);
    let { hp } = bar;
    let attacks = 0;
    let most = 0;
    for (; hp > 0 && attacks < 60; attacks += 1) {
      const fight = conquestDefenderFight({ attacker: fighter(CLASSES[attacks % CLASSES.length], 120, attacks % 4), defender, bar: { hp, maxHp: bar.maxHp }, seed: `w${attacks}` }, content, { record: false });
      assert.ok(fight.left <= hp);
      most = Math.max(most, fight.damage / bar.maxHp);
      hp = fight.left;
    }
    assert.equal(hp, 0);
    // (The first of them, a Wojownik, takes over four fifths of a healer's bar,
    // which stays at the lowest its HP fell: 0.81 and four more attacks until
    // 26.12.2026, 0.86 and one more since.)
    assert.ok(attacks >= 2, `${attacks}`);
    assert.ok(most < 1);
  });

  test("the attack's power counts as at the guardian; gear the defender takes off never makes its bar last longer", () => {
    const defender = fighter('warrior', 200);
    const bar = full(defender);
    const mean = (attacker, { power = 1, foe = defender } = {}) => Array.from({ length: 10 }, (_, n) => conquestDefenderFight({ attacker, defender: foe, bar, seed: n, power }, content, { record: false }).damage).reduce((sum, one) => sum + one, 0) / 10;
    const archer = fighter('archer', 180);
    assert.ok(mean(archer, { power: 1.5 }) > mean(archer));
    assert.ok(mean(archer, { power: 0.5 }) < mean(archer));
    assert.ok(mean(archer, { foe: { ...defender, equipped: [] } }) >= mean(archer));
  });

  test('how far each guild has got, the furthest first', () => {
    assert.deepEqual(
      conquestAssaults([
        { guildId: 7, hp: 50, maxHp: 100 },
        { guildId: 7, hp: 100, maxHp: 100 },
        { guildId: 9, hp: 0, maxHp: 100 },
        { guildId: 9, hp: 100, maxHp: 100 },
        { guildId: 4, hp: 100, maxHp: 100 },
      ]),
      [
        { guildId: 9, share: 0.5, down: 1 },
        { guildId: 7, share: 0.25, down: 0 },
      ],
    );
  });
});
