// The Łowisko of the Teren Bractw (#366, 2249 B with the author's change:
// every creature, not the elites; hunting-ground.js): the creatures it
// offers and the place of each one's hunt, the hunt itself, every fight with
// the creature hunted and its trophy for sure, and all of it through the API
// behind the Bractwa module (BROTHERHOODS). The names are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, fightsBeaten, huntingGroundQuarries, playerCombatant, quarryArea, quarryEncounter, simulateHunt, trophyKey } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// A character of the Osada's first levels, and the creatures with trophies
// that no land has as its elite or champion.
const hunter = { level: 25, classLevel: 25 };
const creatures = Object.values(content.monstersById).filter((monster) => !monster.elite && !monster.champion && content.trophyByMonster[monster.id]);

describe('the Łowisko in the engine', () => {
  test('offers the creatures met whose trophies the character lacks, each in the highest place it may go to', () => {
    const offered = huntingGroundQuarries({ met: ['fox', 'wolf'], discovered: {}, ...hunter }, content);
    // In the order of the places' levels.
    assert.deepEqual(
      offered.map((one) => [one.monsterId, one.area.id]),
      [
        ['wolf', 'windfalls-edge'],
        ['fox', 'fox-ravines'],
      ],
    );
    // A trophy held, a creature not met: not offered.
    assert.deepEqual(
      huntingGroundQuarries({ met: ['fox', 'wolf'], discovered: { [trophyKey('wolf')]: 1 }, ...hunter }, content).map((one) => one.monsterId),
      ['fox'],
    );
    assert.deepEqual(huntingGroundQuarries({ met: [], discovered: {}, ...hunter }, content), []);
  });

  test('never offers an elite or a champion: they leave their trophies for sure on the way', () => {
    const bosses = Object.values(content.monstersById).filter((monster) => monster.elite || monster.champion);
    assert.ok(bosses.length > 0);
    assert.deepEqual(huntingGroundQuarries({ met: bosses.map((monster) => monster.id), discovered: {}, level: 500, classLevel: 500 }, content), []);
  });

  test("a creature of places the character may not go to yet waits for them; at the top every creature's trophy can be hunted", () => {
    const later = creatures.find((monster) => !quarryArea(monster.id, hunter, content));
    assert.ok(later);
    assert.deepEqual(huntingGroundQuarries({ met: [later.id], discovered: {}, ...hunter }, content), []);
    const top = huntingGroundQuarries({ met: creatures.map((monster) => monster.id), discovered: {}, level: 500, classLevel: 500 }, content);
    assert.deepEqual(top.map((one) => one.monsterId).sort(), creatures.map((monster) => monster.id).sort());
  });

  test("a fight of the Łowisko's hunt is with its creature alone, never the place's elite", () => {
    const area = content.areasById['windfalls-edge'];
    const rng = createRng('lowisko');
    for (let i = 0; i < 40; i++) {
      const encounter = quarryEncounter(area, 'wolf', rng, content, 25);
      assert.equal(encounter.elite, false);
      assert.ok(encounter.members.length > 0);
      assert.ok(encounter.members.every((member) => member.monsterId === 'wolf'));
    }
    // A creature the place meets in no fight alone comes alone at the
    // place's levels.
    const lone = quarryEncounter(area, 'fox', rng, content, 25);
    assert.deepEqual(
      lone.members.map((member) => member.monsterId),
      ['fox'],
    );
    assert.ok(lone.members[0].level >= area.minLevel, String(lone.members[0].level));
  });

  test('on the hunt every fight is with the creature hunted, and each one beaten leaves its trophy for sure', () => {
    const character = newCharacter('warrior', { level: 25, classLevel: 25 });
    const area = content.areasById['windfalls-edge'];
    const hp = playerCombatant({ character, equipped: [], name: 'Mira', area }, content).maxHp;
    const options = { character, equipped: [], hp, name: 'Mira', areaId: area.id, minutes: 60, seed: 'lowisko:1' };
    const hunt = simulateHunt({ ...options, quarry: 'wolf' }, content);
    assert.ok(hunt.fights.length > 1, String(hunt.fights.length));
    for (const fight of hunt.fights) {
      assert.equal(fight.quarry, true);
      assert.equal(fight.elite, false);
      assert.equal(fight.champion, false);
      assert.ok(fight.enemies.every((enemy) => enemy.monsterId === 'wolf'), fight.enemies.map((enemy) => enemy.monsterId).join(', '));
    }
    const beaten = fightsBeaten(hunt.fights, content);
    assert.ok(beaten.length > 0);
    assert.ok(beaten.every((one) => one.monsterId === 'wolf' && one.sure));
    // The same hour without the Łowisko meets the place's other creatures
    // too, and no trophy is sure there.
    const plain = simulateHunt(options, content);
    assert.ok(plain.fights.some((fight) => fight.enemies.some((enemy) => enemy.monsterId !== 'wolf')));
    assert.ok(plain.fights.every((fight) => !fight.quarry));
    assert.ok(fightsBeaten(plain.fights, content).every((one) => !one.sure || content.monstersById[one.monsterId].elite || content.monstersById[one.monsterId].champion));
  });
});

for (const on of [true, false]) {
  describe(`the Łowisko through the API, ${on ? 'with' : 'without'} the Bractwa module`, () => {
    const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ...(on && { BROTHERHOODS: 'on' }) });
    let cookie;

    const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();
    // Moves the hunt into the past, as if its time had passed, with a fixed
    // seed.
    const finishHunt = async () =>
      (await db()).prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'").bind(Date.now() - 1).run();
    const ground = async () => (await call('GET', '/api/brotherhoods/hunting-ground', { cookie })).data.huntingGround;
    const hunt = (body) => call('POST', '/api/brotherhoods/hunting-ground', { cookie, body });

    beforeEach(async () => {
      ({ cookie } = await signUp('lowczyni'));
      await call('POST', '/api/character', { cookie, body: { name: 'Łowczyni', classId: 'warrior', appearance: 'female' } });
      await set(`level = 25, class_level = 25, tutorial = NULL, met = '["fox","wolf"]'`);
      // At its full HP, so that the place's creatures are beaten whatever
      // the draw.
      const { maxHp } = (await call('GET', '/api/character', { cookie })).data.character;
      await set('hp = ?, hp_at = ?', maxHp, Date.now());
    });

    // Each test for the game with the module, or for the game without it.
    const onlyOn = on ? test : () => {};
    const onlyOff = on ? () => {} : test;

    onlyOff('without the module there is no Łowisko', async () => {
      assert.equal((await call('GET', '/api/brotherhoods/hunting-ground', { cookie })).status, 404);
      assert.equal((await hunt({ monsterId: 'wolf' })).status, 404);
    });

    onlyOn('the Łowisko offers the creatures met without their trophies, each with its trophy and place', async () => {
      const { minutes, creatures: offered } = await ground();
      assert.equal(minutes, content.settlement.brotherhoodsModule.huntingGround.minutes);
      assert.deepEqual(
        offered.map((one) => [one.id, one.area.id]),
        [
          ['wolf', 'windfalls-edge'],
          ['fox', 'fox-ravines'],
        ],
      );
      assert.deepEqual(offered[0], {
        id: 'wolf',
        name: content.monstersById.wolf.name,
        rarity: content.monstersById.wolf.rarity,
        trophy: { id: content.trophyByMonster.wolf.id, name: content.trophyByMonster.wolf.name, description: content.trophyByMonster.wolf.description },
        area: { id: 'windfalls-edge', name: content.areasById['windfalls-edge'].name, minLevel: content.areasById['windfalls-edge'].minLevel, maxLevel: content.areasById['windfalls-edge'].maxLevel },
      });
    });

    onlyOn('a creature the Łowisko does not offer cannot be hunted', async () => {
      for (const monsterId of ['lynx', 'no-such-creature', undefined]) {
        const refused = await hunt({ monsterId });
        assert.equal(refused.status, 409, String(monsterId));
        assert.equal(refused.data.error.code, 'no_quarry');
      }
      await set('discovered = ?', JSON.stringify({ [trophyKey('wolf')]: 1 }));
      assert.equal((await hunt({ monsterId: 'wolf' })).data.error.code, 'no_quarry');
      assert.equal((await (await db()).prepare('SELECT COUNT(*) AS n FROM activities').first()).n, 0);
    });

    onlyOn("the hunt: an hour in the creature's place, every fight with it, its trophy for sure", async () => {
      const start = await hunt({ monsterId: 'wolf' });
      assert.equal(start.status, 201, JSON.stringify(start.data).slice(0, 300));
      const { activity } = start.data.character;
      assert.equal(activity.areaName, content.areasById['windfalls-edge'].name);
      assert.equal(activity.endsAt - activity.startedAt, 60 * 60000);
      assert.equal((await hunt({ monsterId: 'fox' })).data.error.code, 'busy');

      await finishHunt();
      const claim = await call('POST', '/api/hunts/claim', { cookie });
      assert.equal(claim.status, 200, JSON.stringify(claim.data).slice(0, 300));
      const { report } = claim.data;
      assert.deepEqual(report.quarry, { id: 'wolf', name: content.monstersById.wolf.name });
      // No "Wyrusz ponownie": the next hunt is chosen on the Łowisko.
      assert.equal(report.again, undefined);
      assert.ok(report.fights.length > 1);
      assert.ok(report.fights.every((fight) => fight.enemies.every((enemy) => enemy.monsterId === 'wolf')));
      assert.ok(report.fights.some((fight) => fight.won));
      assert.equal(JSON.parse((await row()).discovered ?? '{}')[trophyKey('wolf')], 1);
      // The condensed report shows it among the finds.
      const { id, name } = content.trophyByMonster.wolf;
      assert.deepEqual(report.trophies, [{ id, name }]);
      // The trophy held, the wolf is no longer offered.
      assert.deepEqual(
        (await ground()).creatures.map((one) => one.id),
        ['fox'],
      );
    });

    onlyOn('the hunt lasts an hour, as the narrator says, also where an exploration is still shorter', async () => {
      // A character of the first levels, the Osada open to it for a test.
      // From the 20th level to the 24th an exploration lasts half an hour.
      await set(`level = 1, class_level = 1, settlement = '{"test":true}'`);
      const { minutes, creatures: offered } = await ground();
      assert.equal(minutes, 60);
      assert.deepEqual(
        offered.map((one) => one.id),
        ['wolf'],
      );
      const start = await hunt({ monsterId: 'wolf' });
      assert.equal(start.status, 201, JSON.stringify(start.data).slice(0, 300));
      assert.equal(start.data.character.activity.endsAt - start.data.character.activity.startedAt, minutes * 60000);
    });
  });
}
