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

import { itemMinutes, jewelMinutes, piecesWithin, professionState, scrollMinutes } from '../engine/index.js';
import { prefsOf } from './characters.js';
import { content } from './content.js';
import { workHaste } from './guild-lab.js';
import { perkOf } from './perks.js';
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

// The minutes of one item, scroll or jewel such an order makes, at the character's pace now; the
// other works are never longer than the shortest queue.
function pieceMinutes(row, { kind, rarity, scroll }) {
  const { workshop, jewelcrafting } = content();
  const levelOf = ({ profession }) => professionState(JSON.parse(row.professions ?? '{}'), profession).level;
  if (kind === 'jewels') return jewelMinutes(rarity, levelOf(jewelcrafting), content(), perkOf(row, 'jewelsFaster'));
  if (kind !== 'items') return 0;
  const faster = perkOf(row, 'workshopFaster');
  return scroll ? scrollMinutes(levelOf(workshop), content(), faster, scroll === 'steady' ? workshop.steadyScroll : workshop.scroll) : itemMinutes(rarity, levelOf(workshop), content(), faster);
}

// The last work of a worker for the page: as a work under way shows (`view`),
// with the request that begins it again; null with none, or when the game no
// longer has what it made. One longer than the `hours` of its queue, begun
// before they took a single order too (2.01.2027), comes again with as many
// pieces as they hold.
export function lastWork(player, worker, view, hours) {
  const { row } = player;
  const { kind, minutes = 0, ...asked } = prefsOf(row).works?.[`w${worker}`] ?? {};
  const work = WORKS[kind];
  if (!work) return null;
  const each = pieceMinutes(row, { kind, ...asked });
  if (each > 0) asked.count = Math.max(1, Math.min(asked.count, piecesWithin({ hours, each, haste: workHaste(player) })));
  const { startedAt: _, endsAt: __, finished: ___, ...shown } = view({ kind, minutes, options: JSON.stringify(asked), started_at: null, ends_at: null });
  if ([shown.potion, shown.dish, shown.base].includes(null)) return null;
  const { base, ...rest } = asked;
  return { ...shown, path: work.path, body: { ...(base && { baseId: base }), ...rest, ...(work.timed && { minutes }) } };
}
