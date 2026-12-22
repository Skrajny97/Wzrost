// @ts-check
// D1 gives at most a hundred columns in an answer (SQLite itself takes far
// more, so only the real database says so). Many queries read a whole
// character with a value or two beside it (`SELECT c.*, …`), and with three
// more they broke (guild-applications.js, 22.12.2026). So `characters` has
// room for one more column and no further: a new thing of a character's goes
// to a table of its own.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const D1_COLUMNS = 100;
// The most any query reads beside a whole character (team-arena.js, rivalsOf).
const BESIDE = 2;

test('no table grows past what the database gives in one answer', () => {
  const db = new DatabaseSync(':memory:');
  const folder = new URL('../migrations/', import.meta.url);
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(file, folder), 'utf8'));
  const tables = /** @type {{ name: string }[]} */ (/** @type {unknown} */ (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()));
  for (const { name } of tables) {
    const { count } = /** @type {{ count: number }} */ (/** @type {unknown} */ (db.prepare('SELECT COUNT(*) AS count FROM pragma_table_info(?)').get(name)));
    assert.ok(count <= D1_COLUMNS - BESIDE, `${name} has ${count} columns: put the new one in a table of its own`);
  }
  db.close();
});
