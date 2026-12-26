// D1 takes a hundred bound values a query. A list bound one by one,
// `IN (?, ?, …)`, works until a player, a guild or the game has more of the thing
// than that: collecting many goods at the Targowisko and selling a full bag
// failed so (0.8.49, 22.12.2026; DECISIONS.md, "Listy w zapytaniach"). Such a list goes
// as one JSON value, `IN (SELECT value FROM json_each(?))`. Here every list still
// bound one by one is named with what keeps it short, so a new one is a
// choice made on purpose; and two of the readers are asked for more than a
// hundred at once.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { useServer } from './helpers/server.js';

// By file and what is listed: why it never gets long.
const SHORT = {
  'behind-door.js all': 'the columns of one row',
  'card-arena.js ids': 'the rivals offered at once',
  'chat.js ids': 'the items linked in one message',
  'chest.js kinds': 'the kinds of goods in the data',
  'guild-crest.js CHOOSERS': 'the two roles that choose a crest',
  'guild-help.js WORK_KINDS': 'the kinds of works in the code',
  'guild-siege.js roles': 'the roles of a guild',
  'guild-trials.js gains': 'the kinds of trials in the data',
  'guild-trials.js weeks': 'two weeks',
  'guilds.js nameKeys': 'the spellings of one name',
  'guilds.js roles': 'the roles of a guild',
  'guilds.js tags': 'the spellings of one tag',
  'inventory.js ids': 'one item a slot',
  'legacy-materials.js rarities': 'the rarities in the data',
  'mentions.js ids': 'the characters named in one message (MOST_NAMES)',
  'mentions.js keys': 'the names in one message (MOST_NAMES)',
  'news.js ids': 'the bigger changes on one page (limits in the data)',
  'news.js rated': 'the bigger changes on one page (limits in the data)',
  'parties.js ids': 'the members of one party',
  'parties.js staying': 'the members of one party',
  'party-events.js receivers(eventRow)': 'the members of one party',
  'professions.js values': 'the columns of one row',
  'push.js producing': 'the buildings in the data',
  'refused-names.js kinds': 'the kinds of names in the code',
  'trades.js giver.offer.items': 'the items of one trade',
  'trades.js ids': 'the items of one trade',
  'trades.js offer.items': 'the items of one trade',
  'work-orders.js columns': 'the columns of one row',
};

describe('lists bound into queries', () => {
  const { call, db, signUp } = useServer({ CARDS: 'on', CONQUEST: 'on', GUILD_WARS: 'on', GUILD_BOARD: 'on' });

  test('every list bound value by value is one that stays short, and every other goes as one JSON value', () => {
    const dir = new URL('../src/server/', import.meta.url);
    const found = new Set();
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.js'))) {
      for (const [, list] of readFileSync(new URL(file, dir), 'utf8').matchAll(/([\w.]+(?:\(\w+\))?)\.map\(\(\) => '\?'\)/g)) found.add(`${file} ${list}`);
    }
    assert.deepEqual([...found].filter((one) => !SHORT[one]), [], 'a list that may grow goes as JSON.stringify(list) into json_each(?); one that stays short is named above with why');
    assert.deepEqual(Object.keys(SHORT).filter((one) => !found.has(one)), [], 'no longer in the code');
  });

  test('more than a hundred characters asked for at once', async () => {
    const { effectDecksOf } = await import('../src/server/cards.js');
    const { fightersOf } = await import('../src/server/conquest.js');
    const ids = Array.from({ length: 130 }, (_, index) => index + 1);
    assert.equal((await effectDecksOf(await db(), ids)).size, 0);
    const { cookie } = await signUp('straznica');
    await call('POST', '/api/character', { cookie, body: { name: 'Strażnica', classId: 'warrior', appearance: 'female' } });
    const row = await (await db()).prepare('SELECT * FROM characters').first();
    assert.equal((await fightersOf(await db(), ids.map((id) => ({ ...row, id })))).size, 130);
  });
});
