// „Nowy początek” with the glade of the Bractwa (3523; what it gives is
// brotherhood-start.js in the engine): where BROTHERHOODS is on, the standing
// a character had with the brotherhoods is kept aside (`before` in the
// Osada's state) and the one it stands at is counted anew. It is done to the
// state as it is read, so nothing changes in the database until the switch is
// on and the character does something; should the switch go off again, the
// better of the two counts, so nobody loses anything.
//
// The perks of before go on for some days from the moment the glade opened
// (`start.days` in data/brotherhood-place.json), to the end of the Polish day,
// or till the new standing gives more. That moment is written down with the
// first request that finds the switch on (server_settings, as statsByHandSince
// in stat-points.js) and never moves again.

import { bestOf, questPeriod, startGifts } from '../engine/index.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';

const DAY = 24 * 3600000;
const KEY = 'glade_opened_at';
let since = null;
// The request's own moment, for the perks asked for far from it (perks.js).
let moment = 0;

/** Since when the glade is open, or null: read once and kept, as each request begins. */
export async function gladeSince(db, now) {
  if (!brotherhoodsOn()) return null;
  moment = now;
  if (since !== null) return since;
  const read = async () => Number(await db.prepare('SELECT value FROM server_settings WHERE key = ?').bind(KEY).first('value')) || null;
  try {
    since = await read();
    if (since === null) {
      await db.prepare('INSERT INTO server_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING').bind(KEY, String(now)).run();
      since = await read();
    }
  } catch (error) {
    // The next request asks again; meanwhile the perks of before go on.
    console.error(error);
  }
  return since;
}

/** Till when the perks of before go on, or null once they are over (or the glade is not open). */
export function oldPerksUntil(now = moment) {
  if (!brotherhoodsOn()) return null;
  const { days } = content().brotherhoodPlace.start;
  const until = questPeriod('daily', (since ?? now) + days * DAY, content()).endsAt;
  return now < until ? until : null;
}

/** The Osada's state of a character (its row), with the fresh start in it. */
export function osadaOf(row) {
  const stored = JSON.parse(row.settlement ?? '{}');
  if (!brotherhoodsOn()) return stored.before?.reputation ? { ...stored, reputation: bestOf(stored.reputation ?? {}, stored.before.reputation) } : stored;
  if (stored.before) return stored;
  // The rewards for the standings wait anew too (`rewarded`).
  const { reputation = {}, rewarded, ...rest } = stored;
  return { ...rest, reputation: {}, before: { reputation } };
}

/** The points the brotherhoods' perks go by, of an Osada's state (osadaOf). */
export const perksBy = ({ reputation = {}, before }) => (before && oldPerksUntil() !== null ? bestOf(reputation, before.reputation) : reputation);

/** What waits for a character (its row) for its standings of before, or null: none, or taken already. */
export function giftsWaiting(row) {
  const { before } = osadaOf(row);
  return brotherhoodsOn() && before && !before.paid ? startGifts(before.reputation, row.level, content()) : null;
}
