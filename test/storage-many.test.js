// The Przechowalnia with many items at once (1.12.2026: a player with about
// 1200 amulets there could do nothing with them: the list of the marked
// items' ids outgrew the 4 KB of a body, „Za dużo danych w żądaniu”). Its
// bodies may now hold about 9000 ids (storage.js), and the scrapper's sale
// binds its prices as one list, so its query stays short however many
// items are sold.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem, sellPrice } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('the Przechowalnia with 1200 amulets', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;
  let items;
  const act = (kind, ids) => call('POST', `/api/professions/storage/${kind}`, { cookie, body: { ids } });
  const rarities = ['common', 'rare', 'unique', 'epic'];

  beforeEach(async () => {
    ({ cookie } = await signUp('zbieraczka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zbieraczka', classId: 'warrior', appearance: 'female' } });
    const database = await db();
    await database.prepare('UPDATE characters SET level = 60, xp = 0').run();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 10, 0, 1 FROM characters").run();
    // Ids of seven digits, as the game's are by now, so each half of them
    // is a body over 4 KB.
    const rng = createRng('amulety');
    items = Array.from({ length: 1200 }, (_, index) => ({ id: 1_000_000 + index, item: generateItem({ baseId: 'amulet', level: 60, rarityId: rarities[index % rarities.length] }, rng, content) }));
    for (let start = 0; start < items.length; start += 100) {
      await database.batch(
        items.slice(start, start + 100).map(({ id, item }) => database.prepare('INSERT INTO storage_items (id, character_id, data, created_at) SELECT ?, id, ?, 0 FROM characters').bind(id, JSON.stringify(item))),
      );
    }
  });

  test('600 of them go onto the Stół rozbiórki and 600 to the scrapper, each at once', async () => {
    const half = items.slice(0, 600).map((one) => one.id);
    const rest = items.slice(600);
    assert.ok(JSON.stringify({ ids: half }).length > 4096);
    const salvaged = await act('salvage', half);
    assert.equal(salvaged.status, 200, JSON.stringify(salvaged.data));
    assert.equal(salvaged.data.salvaged.count, 600);
    assert.equal(salvaged.data.character.professions.storage.items.length, 600);
    const gold = salvaged.data.character.gold;
    const sold = await act('sell', rest.map((one) => one.id));
    assert.equal(sold.status, 200, JSON.stringify(sold.data));
    assert.equal(sold.data.sold.count, 600);
    const paid = rest.reduce((sum, one) => sum + sellPrice(one.item, content, 0), 0);
    assert.equal(sold.data.sold.gold, paid);
    assert.equal(sold.data.character.gold, gold + paid);
    assert.deepEqual(sold.data.character.professions.storage.items, []);
  });
});
