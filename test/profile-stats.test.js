// A character's numbers on its card, for every player (#473; the author,
// 18.12.2026, of a rival on the Arena whose armour came from its
// professions: „daj graczom wgląd na Arenie w statystyki przeciwnika”).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

describe("a character's numbers on its card (#473)", () => {
  let cookie;
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on' });

  beforeEach(async () => {
    ({ cookie } = await signUp('wedrowny'));
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Gornik', classId: 'warrior', appearance: 'male' } })).status, 201);
    // Górnictwo and Rolnictwo at the 20th level: 19 × 8 Wytrzymałości each.
    await (await db())
      .prepare('UPDATE characters SET level = 30, class_level = 30, professions = ?')
      .bind(JSON.stringify({ mining: { level: 20, xp: 0 }, farming: { level: 20, xp: 0 } }))
      .run();
  });

  test('the card shows the combat values and each stat with its points by source, the professions among them', async () => {
    const { stats } = (await call('GET', '/api/profile/Gornik', { cookie })).data.profile;
    const own = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual(
      [stats.maxHp, stats.maxMana, stats.damage, stats.damageKind, stats.armor.total, stats.magicResist, stats.speed],
      [own.combat.maxHp, own.combat.maxMana, own.combat.damage, own.combat.damageKind, own.combat.extra.armor.total, own.combat.extra.magicResist.total, own.combat.extra.speed],
    );
    assert.deepEqual([stats.dodge, stats.crit], [own.combat.extra.dodge.chance, own.combat.extra.crit.chance]);
    assert.deepEqual(
      stats.attributes.map((stat) => [stat.id, stat.total, stat.sources]),
      own.stats.map((stat) => [stat.id, stat.total, stat.sources]),
    );
    const endurance = stats.attributes.find((stat) => stat.id === 'endurance');
    assert.equal(endurance.sources.professions, 2 * 19 * 8);
    // The armour: its items' and its Wytrzymałość's, 3 for each point.
    assert.equal(stats.armor.endurance, endurance.total * 3);
    assert.equal(stats.armor.total, stats.armor.equipment + stats.armor.endurance);
  });
});
