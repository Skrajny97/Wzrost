// The weeks of the year on server time (src/engine/weeks.js, data/weeks.json;
// the author, 10.11.2026: „buffy i debuffy obszarowe tygodniowe dla każdego
// gracza w zależności jaki tydzień jest [...] Tygodniowe bonusy ustawione na
// stało na sztywno.”): the week of a moment, which an exploration and a
// profession's work keep from their start and everything else takes as it
// happens, and what one of its kinds multiplies. Where the weeks are off
// (WEEKS, features.js) there is no week, and every factor is 1.

import { omenEffects, patronEffects, questPeriod, weekAt, weekFactor, weekView, wishEffects } from '../engine/index.js';
import { content } from './content.js';
import { weeksOn } from './features.js';

// The week as the character's view gives it (weekView: this week and the
// three after it), or null where the weeks are off; with `notice` while the
// character has not been told of this week yet (the author: „tylko musi być
// jakaś informacja o takich obszarówkach dla gracza”): on its first visit in
// a week that began after it came into the game, the page names the week
// and its effects once (`week_seen`, the start of the week it was last told
// of; weekNoticeSeen in characters.js).
export function weekOfCharacter(row, now) {
  if (!weeksOn()) return null;
  const view = weekView(now, content());
  const told = row.created_at >= view.startsAt || (row.week_seen ?? 0) >= view.startsAt;
  return told ? view : { ...view, notice: true };
}

// The week at `now` as an activity keeps it ({ number, effects }), or null.
export const weekNow = (now) => (weeksOn() ? weekAt(now, content()).week : null);

// The character's fortunes of Andrzejki (characters.andrzejki, andrzejki.js),
// or none.
function fortunesOf(row) {
  try {
    return JSON.parse(row?.andrzejki ?? 'null');
  } catch {
    return null;
  }
}

// The character's Andrzejki omens running at `now` (1083 C): each an effect
// of the weeks, marked with its omen, and until when it runs.
export const omensOf = (row, now) => omenEffects(fortunesOf(row), now, content().winter.andrzejki);

// The wishes of the character's New Year fireworks running at `now`
// (newyear.js): each an effect of the weeks, marked with its wish.
function wishesOf(row, now) {
  if (!row?.winter || !row.winter.includes('"newyear"')) return [];
  try {
    return wishEffects(JSON.parse(row.winter), now, content().winter.newyear);
  } catch {
    return [];
  }
}

// The effects of the guild's patron from the Kącina (1201 A) for a
// character at `now`, marked with its god (patronEffects): those of the
// patron its row brings (`guild_patron`, the latest one of its guild,
// loaded with it in characters.js), while the week it reigns lasts; none
// outside a guild, in a week without a patron, or for a row read without it.
function patronOfRow(row, now) {
  let kept = null;
  try {
    kept = JSON.parse(row?.guild_patron ?? 'null');
  } catch {
    return [];
  }
  if (!kept?.god || kept.week !== questPeriod('weekly', now, content()).key) return [];
  return patronEffects(kept.god, content());
}

// The week at `now` for a character (its row): the week's effects, its
// Andrzejki omens and its New Year wishes running then and its guild's
// patron of the week, so an
// activity keeps them and a factor takes them as the week's own; the week
// alone when it has none of them. The omens are a character's own week
// effects, so where the weeks are off they are too; the patron is the
// guild's, so it gives its effects also there (a week of effects alone).
export function weekFor(row, now) {
  const week = weekNow(now);
  const omens = week ? omensOf(row, now).map(({ kind, value, omen }) => ({ kind, value, omen })) : [];
  const wishes = week ? wishesOf(row, now).map(({ kind, value, wish }) => ({ kind, value, wish })) : [];
  const own = [...omens, ...wishes, ...patronOfRow(row, now)];
  return own.length === 0 ? week : { ...week, effects: [...(week?.effects ?? []), ...own] };
}

// What the week, the character's omens and its guild's patron at `now`
// multiply a kind by: the Kowadło's chance, what the camp's buildings give.
export const weekFactorFor = (row, now, kind) => weekFactor(weekFor(row, now), kind);

// The character's omens of rest, each with when it runs, for the pace of
// resting (weekRest): also one that ended within a rest counts there.
export function restOmens(row) {
  const { omens, hours, value } = content().winter.andrzejki;
  const rest = new Set(omens.filter((omen) => omen.kind === 'rest').map((omen) => omen.id));
  return Object.values(fortunesOf(row) ?? {})
    .filter((fortune) => rest.has(fortune.omen))
    .map((fortune) => ({ at: fortune.at, until: fortune.at + hours * 3600000, value }));
}

// The week an activity's options keep (`week`), or null: one begun before
// the weeks, or where they were off.
export function keptWeek(options) {
  try {
    const week = (typeof options === 'string' ? JSON.parse(options) : options)?.week;
    return week && Array.isArray(week.effects) ? week : null;
  } catch {
    return null;
  }
}
