// The day the levels take longer (src/server/slower-levels.js), on a database
// of the tests: the migration's mark, and the new code's own count after it.

import { readFileSync } from 'node:fs';

import { readFeatures } from '../../src/server/features.js';

// The migrations, each one statement: the one that leaves the mark, and the one
// of the release after, by which server 1 got the pace of the game.
const statement = (name) => readFileSync(new URL(`../../migrations/${name}.sql`, import.meta.url), 'utf8').replace(/^--.*$/gm, '').trim();
export const MARK = statement('0351_slower_levels');
export const SERVER_1 = statement('0353_server_1_levels');

let copies = 0;
/** The count's own file as a fresh isolate has it, which has not looked for the mark yet. */
export const freshIsolate = async () => import(`../../src/server/slower-levels.js?${(copies += 1)}`);

/** The whole day on `database`: the mark, the first request, and one after the half an hour. */
export async function slowerDay(database, now = Date.UTC(2026, 11, 28, 5)) {
  await database.prepare(MARK).run();
  readFeatures({ PACE: '0' });
  const { levelsReady, WAIT } = await freshIsolate();
  await levelsReady({ DB: database }, now);
  await levelsReady({ DB: database }, now + WAIT + 5000);
}
