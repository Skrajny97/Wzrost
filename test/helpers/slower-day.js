// The day the levels take longer (src/server/slower-levels.js), on a database
// of the tests: the migration's mark, and the new code's own count after it.

import { readFileSync } from 'node:fs';

import { readFeatures } from '../../src/server/features.js';

// The migration that leaves the mark, as one statement.
export const MARK = readFileSync(new URL('../../migrations/0351_slower_levels.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '').trim();

let copies = 0;
/** The count's own file as a fresh isolate has it, which has not looked for the mark yet. */
export const freshIsolate = async () => import(`../../src/server/slower-levels.js?${(copies += 1)}`);

/** The whole day on `database`, of the server `PACE`: the mark, the first request, and one after the half an hour. */
export async function slowerDay(database, { PACE = '0', now = Date.UTC(2026, 11, 28, 5) } = {}) {
  await database.prepare(MARK).run();
  readFeatures({ PACE });
  const { levelsReady, WAIT } = await freshIsolate();
  await levelsReady({ DB: database }, now);
  await levelsReady({ DB: database }, now + WAIT + 5000);
}
