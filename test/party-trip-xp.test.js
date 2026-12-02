// The XP of a Drużyna's trip. Since 1.12.2026 (1284 A) every member sets
// out alone with copies of the others (src/server/parties.js), and each
// copy beside it takes parties.xpCost of the XP of the fights, as a player
// beside it in the Wieża Drużyn does: with 0.045 a trio 0.91, a duo 0.955
// (partyTripXpShare in src/engine/parties.js); the class gets the same XP.
// Later on 1.12.2026 the author removed the cost: parties.xpCost is 0.
// Before, from 1274 A (26.11.2026), each other player took 0.18, as the
// party skipped its trip's time together. Alone, with companions, with a
// mercenary of an exploration from before 1.12.2026 and in the Wieża
// Drużyn nothing changes. The names are synthetic.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { applyHunt, drawCandidates, partyTripXpShare, simulateHunt, towerFight } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const { parties } = content.balance;
const near = (actual, expected, within) => assert.ok(Math.abs(actual - expected) <= within, `${actual} vs ${expected}`);

// A player of a trip's roster as parties.js keeps it: a typical character
// of its class and level (tools/simulate.mjs) at full HP.
function member(id, classId, level) {
  const { character, equipped } = typicalCharacter(classId, level, content);
  return { id, name: id, character, equipped, hp: null, windows: {}, trophies: {} };
}

// The exploration of the one who set out with the copies of `roster`, as
// hunts.js claims it.
function trip(roster, data) {
  const [lead] = roster;
  return simulateHunt({ character: lead.character, equipped: lead.equipped, hp: lead.hp, name: lead.name, areaId: 'mossy-boulders', minutes: 60, seed: 'wyprawa-1284', lootSeed: 'łup-1284', roster, self: lead.id }, data);
}

describe("a Przymierze's trip with echoes: each echo takes parties.xpCost of the XP, none since 1.12.2026", () => {
  // The author, 1.12.2026: „usuń z gry karę doświadczenia za grę w
  // przymierzu”: parties.xpCost is 0. The mechanism is kept and tested with
  // the cost it had (1284 A: 0.045).
  const costly = { ...content, balance: { ...content.balance, parties: { ...parties, xpCost: 0.045 } } };
  const trio = [member('lider', 'warrior', 40), member('druh', 'cleric', 40), member('trzeci', 'mage', 40)];
  const duo = trio.slice(0, 2);

  test('no cost now: a trio, a duo and alone all of the XP; with 0.045 a trio 0.91 and a duo 0.955', () => {
    assert.equal(parties.xpCost, 0);
    for (const players of [1, 2, 3]) assert.equal(partyTripXpShare(players, content), 1);
    near(partyTripXpShare(3, costly), 0.91, 1e-9);
    near(partyTripXpShare(2, costly), 0.955, 1e-9);
    assert.equal(partyTripXpShare(1, costly), 1);
  });

  test('every fight of the trip pays its share of the XP, and the class as much', () => {
    // The game's trip (no cost) against the same trip with the cost of 1284 A.
    for (const roster of [trio, duo]) {
      const share = partyTripXpShare(roster.length, costly);
      const now = trip(roster, costly);
      const whole = trip(roster, content);
      assert.deepEqual(
        now.fights.map((fight) => fight.won),
        whole.fights.map((fight) => fight.won),
      );
      assert.ok(now.fights.filter((fight) => fight.won === true && fight.xp > 0).length >= 2, `${roster.length}: ${now.fights.length} fights`);
      now.fights.forEach((fight, index) => near(fight.xp, whole.fights[index].xp * share, 1));
      const character = roster[0].character;
      const after = applyHunt(character, now, content);
      const afterWhole = applyHunt(character, whole, content);
      assert.equal(after.characterXp, now.xp);
      // The class gets the trip's XP too, so its share less as well.
      if (after.classLevel === afterWhole.classLevel && after.classLevel === character.classLevel) near(after.classXp - character.classXp, (afterWhole.classXp - character.classXp) * share, now.fights.length);
    }
  });

  test('alone, with companions, with a mercenary of before and in the Wieża Drużyn the XP stays as before', () => {
    const { character, equipped } = typicalCharacter('archer', 40, content);
    const hunt = { character, equipped, hp: null, name: 'Sama', areaId: 'mossy-boulders', minutes: 60, seed: 'sama-1284' };
    const [companion] = drawCandidates({ character, seed: 'karczma-1284' }, Date.UTC(2026, 10, 26, 12), content);
    const hired = typicalCharacter('warrior', 40, content);
    const mercenary = { id: 9, name: 'Najemnik', character: hired.character, equipped: hired.equipped, hp: null };
    for (const one of [hunt, { ...hunt, companions: [companion] }, { ...hunt, partners: [mercenary] }]) {
      assert.ok(simulateHunt(one, content).fights.some((fight) => fight.won === true && fight.xp > 0));
    }
    // A mercenary of an exploration from before 1.12.2026 takes xpCost, as before.
    const alone = simulateHunt(hunt, content);
    const withMercenary = simulateHunt({ ...hunt, partners: [mercenary] }, content);
    assert.ok(withMercenary.xp > 0 && alone.xp > 0);
    const climber = typicalCharacter('warrior', 60, content);
    const partner = { ...typicalCharacter('cleric', 60, content), name: 'Druh' };
    // Floor 4 of the endless Wieże (2.12.2026), which the typical warrior wins
    // alone and with a partner.
    const floor = { character: climber.character, equipped: climber.equipped, name: 'Lider', floor: 4, seed: 'wieża-1284' };
    const fought = towerFight({ ...floor, partners: [partner] }, content);
    assert.equal(fought.result, 'success');
    assert.equal(towerFight(floor, content).result, 'success');
    near(fought.xp, towerFight(floor, content).xp * (1 - parties.xpCost), 1);
  });
});
