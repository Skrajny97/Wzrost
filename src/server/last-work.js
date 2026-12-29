// „Powtórz ostatnie” in the Profesje (the author, 29.12.2026: „W profesjach
// można zrobić opcję "Powtórz ostatnie" i jeśli to możliwe to będzie
// wykonywało dokładnie te sama aktywność”): what each worker was last sent to
// do, kept with the character (`prefs.works`: w0 its own, w1 the Awatar's, w2
// the second one's), so that the phone and the computer repeat the same. It
// has no column of its own, as characters stands near D1's hundred (0203).
//
// Kept is what was asked for, not what the work took or gave. The page gets
// it back as the request that began it (`path`, `body`) and sends that once
// more, so a repeat is checked and paid for as any new order.

import { prefsOf } from './characters.js';
import { workerNumber } from './work-orders.js';

// Where a work of each kind is asked for, and what of its options was asked:
// the rest of them says what it took. A `timed` one is asked for by its
// length; the others last as long as their pieces take.
const WORKS = {
  herbs: { path: '/api/professions/gather', asked: ['herbs'], timed: true },
  minerals: { path: '/api/professions/mine', asked: [], timed: true },
  fish: { path: '/api/professions/fish', asked: ['fish'], timed: true },
  crops: { path: '/api/professions/farm', asked: ['plots'], timed: true },
  cultivation: { path: '/api/cultivation', asked: [], timed: true },
  potions: { path: '/api/professions/brew', asked: ['recipe', 'count'] },
  dishes: { path: '/api/professions/cook', asked: ['recipe', 'count'] },
  items: { path: '/api/professions/craft', asked: ['base', 'rarity', 'level', 'scroll', 'count'] },
  jewels: { path: '/api/professions/jewel', asked: ['base', 'rarity', 'level', 'count'] },
};

// The statements that keep a work as its worker's last, in the batch that
// begins it or puts it in the queue (insertWork in professions.js), and as
// it: only with the version of that batch, and with none asked (`alone`)
// where it writes nothing else of the character. A setting is not kept, for
// its gem stands in the item then and the same can not be done again: the
// work before it stays the last one.
export function keepWork(db, avatar, row, { kind, minutes, options, alone = false }) {
  const work = WORKS[kind];
  if (!work || options.set) return [];
  const asked = Object.fromEntries(work.asked.filter((key) => options[key] !== undefined).map((key) => [key, options[key]]));
  // Made at the character's own level, it is made at its own level next time
  // too, higher by then, and not at the one it had.
  if (asked.level === row.level) delete asked.level;
  return [
    db
      .prepare(`UPDATE characters SET prefs = json_set(CASE WHEN json_valid(prefs) THEN prefs ELSE '{}' END, '$.works.w${workerNumber(avatar)}', json(?)) WHERE id = ?${alone ? '' : ' AND version = ?'}`)
      .bind(JSON.stringify({ kind, ...(work.timed && { minutes }), ...asked }), row.id, ...(alone ? [] : [row.version + 1])),
  ];
}

// The last work of a worker for the page: as a work under way shows (`view`),
// with the request that begins it again; null with none, or when the game no
// longer has what it made.
export function lastWork(row, worker, view) {
  const { kind, minutes = 0, ...asked } = prefsOf(row).works?.[`w${worker}`] ?? {};
  const work = WORKS[kind];
  if (!work) return null;
  const { startedAt: _, endsAt: __, finished: ___, ...shown } = view({ kind, minutes, options: JSON.stringify(asked), started_at: null, ends_at: null });
  if ([shown.potion, shown.dish, shown.base].includes(null)) return null;
  const { base, ...rest } = asked;
  return { ...shown, path: work.path, body: { ...(base && { baseId: base }), ...rest, ...(work.timed && { minutes }) } };
}
