// The goods kept by kind and key from before #295 (the author, 12.12.2026:
// one material per rarity, not one for each creature): migration 0205 moved
// them to the universal material of their rarity, and the cron's sweep
// (src/server/legacy-materials.js) moves the same way whatever the old
// version still put on the Targowisko, into a guild's request or into the
// Skrzynia Konta in the seconds of the deploy, the Skrzynia's rows of a
// rarity summed into one. At the top of an hour only, until the end of
// January 2027.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { keptRun } from '../src/server/hunts.js';
import { sweepLegacyMaterials } from '../src/server/legacy-materials.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = Date.UTC(2026, 11, 13, 10, 0);
const HERB = content.herbs[0].id;

describe('the sweep of the materials of before #295', () => {
  const { call, db, signUp } = useServer();
  let cookie;
  /** @type {{ character: number, user: number, guild: number }} */
  let ids;

  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;

  beforeEach(async () => {
    ({ cookie } = await signUp('zamiatacz'));
    const made = await call('POST', '/api/character', { cookie, body: { name: 'Mira', classId: 'warrior', appearance: 'female' } });
    assert.equal(made.status, 201, JSON.stringify(made.data));
    const [character] = await all('SELECT id, user_id FROM characters WHERE name = ?', 'Mira');
    await run('INSERT INTO guilds (name, name_key, tag, created_at) VALUES (?, ?, ?, ?)', 'Zamiatacze', 'zamiatacze', 'ZAM', HOUR);
    const [guild] = await all('SELECT id FROM guilds WHERE tag = ?', 'ZAM');
    ids = { character: character.id, user: character.user_id, guild: guild.id };
    // What the old version may have written in the seconds of the deploy,
    // beside what is already of #295.
    await run(
      "INSERT INTO market_offers (seller_id, seller_user_id, seller_name, kind, good, count, start_price, created_at, ends_at) VALUES (?, ?, 'Mira', 'material', 'wolf-pelt:rare', 3, 10, ?, ?), (?, ?, 'Mira', 'material', 'material:rare', 2, 10, ?, ?), (?, ?, 'Mira', 'herb', ?, 4, 10, ?, ?)",
      ...[ids.character, ids.user, HOUR, HOUR + 3600000],
      ...[ids.character, ids.user, HOUR, HOUR + 3600000],
      ...[ids.character, ids.user, HERB, HOUR, HOUR + 3600000],
    );
    await run("INSERT INTO market_parcels (character_id, kind, good, count, reason, created_at) VALUES (?, 'material', 'fox-pelt:common', 2, 'expired', ?)", ids.character, HOUR);
    await run("INSERT INTO market_log (character_id, event, kind, good, count, created_at) VALUES (?, 'sold', 'material', 'viper-scales:unique', 1, ?)", ids.character, HOUR);
    await run("INSERT INTO guild_requests (guild_id, character_id, kind, good, count, created_at, ends_at) VALUES (?, ?, 'material', 'wolf-pelt:epic', 10, ?, ?)", ids.guild, ids.character, HOUR, HOUR + 3600000);
    await run(
      "INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, 'material', 'wolf-pelt:rare', 4, 1), (?, ?, 'material', 'fox-pelt:rare', 3, 0), (?, ?, 'material', 'material:rare', 2, 0), (?, ?, 'material', 'owl-feather:common', 5, 5), (?, ?, 'herb', ?, 7, 0)",
      ...[ids.user, ids.character, ids.user, ids.character, ids.user, ids.character, ids.user, ids.character, ids.user, ids.character, HERB],
    );
  });

  // Every table's goods, as kept.
  async function goods() {
    return {
      offers: (await all('SELECT kind, good, count FROM market_offers ORDER BY id')).map(({ kind, good, count }) => [kind, good, count]),
      parcels: (await all('SELECT good FROM market_parcels')).map(({ good }) => good),
      log: (await all('SELECT good FROM market_log')).map(({ good }) => good),
      requests: (await all('SELECT good FROM guild_requests')).map(({ good }) => good),
      chest: (await all('SELECT kind, good, count, traded FROM chest_goods ORDER BY kind, good')).map(({ kind, good, count, traded }) => [kind, good, count, traded]),
    };
  }

  test('at the top of an hour every old key moves to the universal material of its rarity, the Skrzynia Konta summing a rarity into one row', async () => {
    await sweepLegacyMaterials(await db(), HOUR);
    assert.deepEqual(await goods(), {
      offers: [
        ['material', 'material:rare', 3],
        ['material', 'material:rare', 2],
        ['herb', HERB, 4],
      ],
      parcels: ['material:common'],
      log: ['material:unique'],
      requests: ['material:epic'],
      chest: [
        ['herb', HERB, 7, 0],
        ['material', 'material:common', 5, 5],
        ['material', 'material:rare', 9, 1],
      ],
    });
    // Once more, nothing left to move.
    const swept = await goods();
    await sweepLegacyMaterials(await db(), HOUR + 3600000);
    assert.deepEqual(await goods(), swept);
  });

  test('within an hour, or from February 2027, the sweep leaves everything as it is', async () => {
    const before = await goods();
    await sweepLegacyMaterials(await db(), HOUR + 60000);
    assert.deepEqual(await goods(), before);
    await sweepLegacyMaterials(await db(), Date.UTC(2027, 0, 31, 10, 0));
    assert.deepEqual(await goods(), before);
    assert.ok(before.chest.some(([, good]) => good === 'wolf-pelt:rare'));
  });

  // An exploration simulated as it set out (1581 A) keeps its loot until its
  // claim; one kept before #295 is read summed into the universal material.
  test("an exploration kept from before #295 is read with the universal material of each rarity, the fights' loot too", async () => {
    const hunt = { materials: { 'wolf-pelt:rare': 2, 'fox-pelt:rare': 1, 'material:common': 3 }, fights: [{ materials: { 'owl-feather:common': 1 } }, { materials: {} }, {}] };
    await run('INSERT INTO hunt_runs (character_id, seed, hunt) VALUES (?, ?, ?)', ids.character, 'wyprawa', JSON.stringify(hunt));
    const kept = await keptRun(await db(), ids.character, 'wyprawa');
    assert.deepEqual(kept.materials, { 'material:rare': 3, 'material:common': 3 });
    assert.deepEqual(kept.fights.map((fight) => fight.materials), [{ 'material:common': 1 }, {}, undefined]);
    assert.equal(await keptRun(await db(), ids.character, 'inna'), null);
  });
});
