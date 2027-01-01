// Players and a crowd of characters for the tests of the Arena's leagues
// and rivals (arena-leagues.test.js, arena-rivals.test.js), over a test
// server (helpers/server.js).

import assert from 'node:assert/strict';

import { companionsOf, playerOf } from '../../tools/difficulty-sim.mjs';
import { content } from './content.js';

// `count` characters at each of the levels: { 45: 20, 55: 8 }.
export const crowd = (counts) => Object.entries(counts).flatMap(([level, count]) => Array.from({ length: count }, () => Number(level)));

export function arenaCrowd({ call, db, signUp }) {
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;

  // A player whose character may play in all three Arenas: with a companion
  // who goes on explorations, and Szczęsny's starter deck laid. `evolution`:
  // its form (null: before the first evolution).
  async function player(login, name, classId, level, evolution = null) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    const companions = companionsOf({ ...playerOf('realistic', classId, level, content).plan, companions: 1 }, level, 0, content).map((one, n) => ({ ...one, id: `${name}-${n}`, name: `${name} ${n + 1}` }));
    await run('UPDATE characters SET level = ?, class_level = ?, evolution = ?, tutorial = NULL, settlement = ? WHERE name = ?', level, level, evolution, JSON.stringify({ companions }), name);
    assert.equal((await call('POST', '/api/cards/starter', { cookie })).status, 200);
    return { cookie, id: (await first('SELECT id FROM characters WHERE name = ?', name)).id };
  }

  // Characters of these levels, all at the form `evolution`, set aside on the
  // account of `owner`, as its own otherwise (its companion too); their ids, in
  // the levels' order.
  let made = 0;
  async function others(owner, levels, evolution = null) {
    const columns = (await all('PRAGMA table_info(characters)')).map((one) => one.name).filter((name) => name !== 'id');
    const rows = levels.map((level) => [`Inny${(made += 1)}`, level]);
    const taken = { evolution: '?', role: "'aside'", name: "json_extract(j.value, '$[0]')", name_key: "lower(json_extract(j.value, '$[0]'))", level: "json_extract(j.value, '$[1]')", class_level: "json_extract(j.value, '$[1]')" };
    await run(`INSERT INTO characters (${columns.join(', ')}) SELECT ${columns.map((column) => taken[column] ?? `c.${column}`).join(', ')} FROM json_each(?) j, characters c WHERE c.id = ?`, evolution, JSON.stringify(rows), owner.id);
    return (await all("SELECT id FROM characters WHERE name IN (SELECT json_extract(value, '$[0]') FROM json_each(?)) ORDER BY id", JSON.stringify(rows))).map((one) => one.id);
  }

  return { run, first, all, player, others };
}
