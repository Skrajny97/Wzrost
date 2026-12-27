// The players and the houses the tests of the Chata's API share
// (house-api.test.js, house-visits-api.test.js): characters made through the API
// and raised in the database, and houses standing as wanted, the level of the
// whole of it with the camp's buildings, the rest in `houses`.

import assert from 'node:assert/strict';

import { questPeriod, stackKey, trophyKey } from '../../src/engine/index.js';
import { houseFrom, houseState } from '../../src/engine/house.js';
import { content } from './content.js';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
// Tomorrow's noon in Poland, so that no test crosses midnight and the
// sessions, made now, still hold.
export const NOON = Math.floor(Date.now() / DAY) * DAY + DAY + 11 * HOUR;
export const RICH = { wood: 5_000_000, stone: 5_000_000, 'iron-ore': 500_000 };
export const FLAGS = { SETTLEMENT: 'on', FORTRESS: 'on', ARENA: 'on', INVASIONS: 'on', ENGLISH: 'on', PACE: 'data', CARDS: 'on' };
export const dayOf = (now) => questPeriod('daily', now, content).key;
// The Encyklopedia's record of a character that has had every good there is.
export const hadAll = () =>
  Object.fromEntries([
    ...content.herbs.map((herb) => `herb:${herb.id}`),
    ...content.potions.map((potion) => `potion:${potion.id}`),
    ...content.pantry.map((good) => `pantry:${good.id}`),
    ...content.rarities.map((rarity) => `material:${stackKey(content.materials[0].id, rarity.id)}`),
  ].map((key) => [key, 1]));
export const discoveries = (monsters) => JSON.stringify(Object.fromEntries(monsters.map((id) => [trophyKey(id), 1])));

export function setting({ call, db, signUp }) {
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  // The camp's row of the whole house, at this level since long ago.
  const raise = (who, level, endsAt = 1) => run("INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'house', ?, ?, ?)", who.id, level, endsAt - 1, endsAt);
  return {
    run,
    first,
    raise,
    async player(name, { level = 120, resources = RICH, cookie = null } = {}) {
      const signed = cookie ?? (await signUp(name.toLowerCase())).cookie;
      const made = await call('POST', '/api/character', { cookie: signed, body: { name, classId: 'warrior', appearance: 'female' }, now: NOON });
      assert.equal(made.status, 201, JSON.stringify(made.data));
      const { id, user_id: user } = await first('SELECT id, user_id FROM characters WHERE name = ?', name);
      await run('UPDATE characters SET level = ?, class_level = ?, resources = ?, tutorial = NULL WHERE id = ?', level, level, JSON.stringify(resources), id);
      return { id, user, name, cookie: signed };
    },
    // A house as it would stand: the level of the whole of it and its rooms'.
    async stand(who, level, rooms = {}, { decor = 0, likes = 0, ...more } = {}) {
      await raise(who, level);
      await run('INSERT OR REPLACE INTO houses (character_id, state, decor, likes, level) VALUES (?, ?, ?, ?, ?)', who.id, JSON.stringify(houseState(houseFrom({ rooms, ...more }, level, 0))), decor, likes, level);
    },
    held: async (who, column = 'resources') => JSON.parse((await first(`SELECT ${column} AS held FROM characters WHERE id = ?`, who.id)).held ?? '{}'),
  };
}

// The answer to a refusal, as [status, code].
export async function code(answer) {
  const { status, data } = await answer;
  return [status, data.error?.code];
}
