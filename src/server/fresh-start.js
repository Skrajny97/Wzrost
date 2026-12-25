// „Nowy początek” with the glade of the Bractwa (3523; what it gives is
// brotherhood-start.js in the engine): where BROTHERHOODS is on, the standing
// a character had with the brotherhoods is kept aside (`before` in the
// Osada's state) and the one it stands at is counted anew. It is done to the
// state as it is read, so nothing changes in the database until the switch is
// on and the character does something. Off again (the author, 25.12.2026, an
// hour after it had gone on in the game: „cofamy teren bractw […] trzeba do
// poprzedniego stanu przywrócić”), the standings are those of before with
// whatever was earned meanwhile on top (asBefore), so nobody loses anything.
//
// The perks of before go on for some days from the moment the glade opened
// (`start.days` in data/brotherhood-place.json), to the end of the Polish day,
// or till the new standing gives more. That moment is written down with the
// first request that finds the switch on (server_settings, as statsByHandSince
// in stat-points.js) and never moves again.

import { bestOf, guildPoints, questPeriod, relationsWith, standingOf, startGifts } from '../engine/index.js';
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

/**
 * The Osada's state as it was before the glade: the points of before and those
 * of the new count together. The rewards for the standings of before count as
 * taken, as the new count forgot which were and the gifts gave them all once
 * more; whether those were taken stays (`gifted`), for another opening. The
 * state written back has no `before`, so nothing is ever added twice.
 */
function asBefore({ before, reputation = {}, rewarded = {}, ...rest }) {
  const had = before.reputation ?? {};
  const points = Object.fromEntries([...new Set([...Object.keys(had), ...Object.keys(reputation)])].map((id) => [id, (had[id] ?? 0) + (reputation[id] ?? 0)]));
  const taken = Object.fromEntries(Object.entries(had).flatMap(([id, value]) => (standingOf(value, content()).index > 0 ? [[id, standingOf(value, content()).index]] : [])));
  return { ...rest, reputation: points, rewarded: bestOf(rewarded, taken), ...(before.paid && { gifted: before.paid }) };
}

// The Osada's state where the relations with the residents are all there is
// (relations.js): the reputation of before counts as the relation with
// whoever speaks for the Bractwo (relationsWith). It stays written as it was,
// and nothing adds to it.
const withResidents = (stored) => (stored.reputation ? { ...stored, relations: relationsWith(stored.relations, stored.reputation, content()) } : stored);

/** The Osada's state of a character (its row), with the fresh start in it. Whoever reads the relations or the standings reads them here. */
export function osadaOf(row) {
  const stored = JSON.parse(row.settlement ?? '{}');
  if (!brotherhoodsOn()) return withResidents(stored.before ? asBefore(stored) : stored);
  if (stored.before) return stored;
  // The rewards for the standings wait anew too (`rewarded`).
  const { reputation = {}, rewarded, gifted, ...rest } = stored;
  return { ...rest, reputation: {}, before: { reputation, ...(gifted && { paid: gifted }) } };
}

/** A character's points with each Bractwo, of an Osada's state (osadaOf): with the resident who speaks for it, or with the glade its own reputation. */
export const pointsWith = ({ reputation = {}, relations }) => (brotherhoodsOn() ? reputation : guildPoints(relations, content()));

/** The points the brotherhoods' perks go by, of an Osada's state (osadaOf). */
export const perksBy = (stored) => (stored.before && oldPerksUntil() !== null ? bestOf(stored.reputation ?? {}, stored.before.reputation) : pointsWith(stored));

/** What waits for a character (its row) for its standings of before, or null: none, or taken already. */
export function giftsWaiting(row) {
  const { before } = osadaOf(row);
  return brotherhoodsOn() && before && !before.paid ? startGifts(before.reputation, row.level, content()) : null;
}

/**
 * The same gifts for whoever had not taken them on the glade when it left the
 * game (the author, 25.12.2026: „daj te podarunki wszystkim pozostałym”), or
 * null: by the standings and the level of that evening (the table
 * standing_gifts, migration 0333), so nothing done since makes them bigger,
 * and only while the glade is not there to give them itself.
 */
export function giftsLeft(row) {
  if (brotherhoodsOn() || !row.standing_gifts || osadaOf(row).gifted) return null;
  const { level, reputation } = JSON.parse(row.standing_gifts);
  return startGifts(reputation, level, content(), content().brotherhoodStart);
}
