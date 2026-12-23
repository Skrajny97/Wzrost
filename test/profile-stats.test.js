// A rival's numbers only in a fight on the Arena (#479; a player: „To był
// ten jedyny rąbek tajemnicy kto jak buduje postać żeby mieć „przewagę” na
// arenie”, and the author: „zrobię tak by to było widoczne dopiero w
// trakcie walki”): on every character's card from #473 (the author,
// 18.12.2026: „daj graczom wgląd na Arenie w statystyki przeciwnika”), now
// only in the playback of a fight with it, as it fought.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const classes = JSON.parse(readFileSync(new URL('../data/classes.json', import.meta.url), 'utf8'));

describe("a rival's numbers only in a fight (#473, #479)", () => {
  let cookie;
  let rival;
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', SETTLEMENT: 'on', ARENA: 'on' });

  beforeEach(async () => {
    ({ cookie } = await signUp('wedrowny'));
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Gornik', classId: 'warrior', appearance: 'male' } })).status, 201);
    ({ cookie: rival } = await signUp('rywalstaty'));
    assert.equal((await call('POST', '/api/character', { cookie: rival, body: { name: 'Rywal', classId: 'mage', appearance: 'female' } })).status, 201);
    // Both at the Arena's level; Górnik with Górnictwo and Rolnictwo at the
    // 20th level: 19 × 8 Wytrzymałości each.
    await (await db())
      .prepare("UPDATE characters SET level = 30, class_level = 30, tutorial = NULL, professions = CASE name WHEN 'Gornik' THEN ? ELSE professions END")
      .bind(JSON.stringify({ mining: { level: 20, xp: 0 }, farming: { level: 20, xp: 0 } }))
      .run();
  });

  // The numbers of a fight's playback beside those of the character's own
  // Statystyki and Parametry dodatkowe.
  const same = (stats, own) => {
    assert.deepEqual(
      [stats.maxHp, stats.maxMana, stats.damage, stats.damageKind, stats.armor.total, stats.magicResist, stats.speed, stats.dodge, stats.crit],
      [
        own.combat.maxHp,
        own.combat.maxMana,
        own.combat.damage,
        own.combat.damageKind,
        own.combat.extra.armor.total,
        own.combat.extra.magicResist.total,
        own.combat.extra.speed,
        own.combat.extra.dodge.chance,
        own.combat.extra.crit.chance,
      ],
    );
    assert.deepEqual(
      stats.attributes.map((stat) => [stat.id, stat.total, stat.sources]),
      own.stats.map((stat) => [stat.id, stat.total, stat.sources]),
    );
  };

  test("the card shows no numbers; a fight's playback shows each side's as it fought, the professions among them", async () => {
    const card = await call('GET', '/api/profile/Gornik', { cookie: rival });
    assert.equal(card.status, 200);
    assert.equal(card.data.profile.name, 'Gornik');
    assert.equal(card.data.profile.stats, undefined);

    // Rywal challenges Górnik: in the playback Górnik's numbers among the
    // foes, Rywal's own among the allies.
    await call('GET', '/api/settlement/arena', { cookie: rival });
    const { id: gornikId } = await (await db()).prepare("SELECT id FROM characters WHERE name = 'Gornik'").first();
    const answer = await call('POST', '/api/settlement/arena/fight', { cookie: rival, body: { rivalId: gornikId } });
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    const { fight } = answer.data.fight;
    const gornik = (await call('GET', '/api/character', { cookie })).data.character;
    const rywal = (await call('GET', '/api/character', { cookie: rival })).data.character;
    same(fight.enemies[0].stats, gornik);
    same(fight.allies[0].stats, rywal);
    const { stats } = fight.enemies[0];
    const endurance = stats.attributes.find((stat) => stat.id === 'endurance');
    assert.equal(endurance.sources.professions, 2 * 19 * 8);
    // The armour: its items' and what each statistic gives it by the class's
    // own table (data/classes.json): for the Wojownik its Wytrzymałość alone.
    const { armor: each } = classes.find((one) => one.id === 'warrior').statGives.endurance;
    assert.deepEqual(stats.armor.stats, [{ id: 'endurance', value: Math.round(endurance.total * each) }]);
    assert.equal(stats.armor.total, stats.armor.equipment + stats.armor.stats[0].value);

    // Górnik watches his defence: from his side, Rywal's numbers among the
    // foes and his own among the allies.
    const [seen] = (await call('GET', '/api/settlement/arena', { cookie })).data.arena.defences;
    const watched = await call('GET', `/api/settlement/arena/defences/${seen.id}`, { cookie });
    assert.equal(watched.status, 200, JSON.stringify(watched.data).slice(0, 300));
    same(watched.data.defence.fight.enemies[0].stats, rywal);
    same(watched.data.defence.fight.allies[0].stats, gornik);
  });
});
