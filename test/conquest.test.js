// Podbój, the Ziemie Niczyje (CONQUEST; src/server/conquest.js,
// src/client/guild-conquest.js; 1415–1428). Off, as in the game, on the test
// version and in the other tests, nothing of it shows: the content has no
// conquest and its route answers "not found". On (npm run dev, for the
// mock-ups), the made-up answer: two copies of each of the nine kinds, the
// character's guild holding two, the guardians' bars from its members, the
// defenders' echoes, and the loot at the character's level (1424 A): gems
// only up to epic an hour, the rare bonus without mythic and divine pieces
// below level 150 and with them from it.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.conquest;

// A character of `level` with the gold to found a guild, and its cookie.
async function character({ call, signUp, db }, login, name, level) {
  const { cookie } = await signUp(login);
  await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' } });
  await (await db()).prepare('UPDATE characters SET level = ?, class_level = ?, gold = 50000 WHERE name = ?').bind(level, level, name).run();
  return cookie;
}

describe('Podbój off', () => {
  const server = useServer();

  test('the content has no conquest and its route answers "not found"', async () => {
    const cookie = await character(server, 'ala', 'Ala', 146);
    assert.equal((await server.call('GET', '/api/content', { cookie })).data.conquest, null);
    assert.equal((await server.call('GET', '/api/guild/conquest', { cookie })).status, 404);
  });
});

describe('Podbój on, for the mock-ups', () => {
  const server = useServer({ CONQUEST: 'on' });
  const { call } = server;

  test('the map of the nine kinds, the guild holding two copies and the loot at the character\'s level', async () => {
    const cookie = await character(server, 'ala', 'Ala', 146);
    assert.equal((await call('POST', '/api/guild/found', { cookie, body: { name: 'Strażnicy Grodu', tag: 'SG' } })).status, 200);
    const page = (await call('GET', '/api/content', { cookie })).data.conquest;
    assert.deepEqual(
      page.kinds.map((kind) => kind.id),
      rules.kinds.map((kind) => kind.id),
    );
    assert.ok(page.kinds.every((kind) => kind.guardianName && kind.area.length === 4));

    const { status, data } = await call('GET', '/api/guild/conquest', { cookie });
    assert.equal(status, 200);
    const view = data.conquest;
    assert.equal(view.level, 146);
    assert.deepEqual(view.guild, { tag: 'SG', name: 'Strażnicy Grodu' });
    assert.equal(view.territories.length, rules.kinds.length * view.copies);
    const own = view.territories.filter((territory) => territory.holder?.own);
    assert.equal(view.held, own.length);
    assert.ok(own.length <= rules.maxHeld && new Set(own.map((territory) => territory.kind)).size === own.length);
    for (const territory of view.territories) {
      if (territory.holder) {
        assert.equal(territory.endsAt - territory.since, rules.holdHours * 3600000);
        assert.ok(territory.defenders.length > 0 && territory.defenders.length <= rules.defenders);
      } else assert.ok(territory.guardian.maxHp > 0 && territory.guardian.hp > 0 && territory.guardian.hp <= territory.guardian.maxHp);
    }

    // The loot of every kind; gems an hour only up to epic, and the rare
    // bonus without mythic and divine pieces below level 150.
    assert.deepEqual(Object.keys(view.loot).sort(), rules.kinds.map((kind) => kind.id).sort());
    const epic = content.rarities.findIndex((rarity) => rarity.id === 'epic');
    for (const entry of view.loot.mine.hourly) {
      const mineral = content.minerals.find((one) => one.id === entry.id);
      assert.ok(mineral.kind !== 'gem' || content.rarities.findIndex((rarity) => rarity.id === mineral.rarity) <= epic, entry.id);
    }
    for (const id of ['mine', 'forge', 'altar']) {
      const odds = view.loot[id].bonus.rare;
      assert.ok(Math.abs(odds.reduce((sum, one) => sum + one.share, 0) - 1) < 1e-9);
      assert.ok(odds.every((one) => !['mythic', 'divine'].includes(one.rarity)), id);
    }
    assert.ok(view.loot.treasury.hourly[0].count > 0);
  });

  test('from level 150 the rare bonus may be mythic or divine', async () => {
    const cookie = await character(server, 'ola', 'Ola', 260);
    const view = (await call('GET', '/api/guild/conquest', { cookie })).data.conquest;
    // Without a guild: the map and the loot, no part of a guild.
    assert.equal(view.guild, null);
    assert.equal(view.held, 0);
    assert.ok(view.loot.altar.bonus.rare.some((one) => one.rarity === 'mythic') && view.loot.altar.bonus.rare.some((one) => one.rarity === 'divine'));
  });
});
