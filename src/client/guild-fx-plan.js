// What the effects of the Oblężenia's, the Podbój's and the Laboratorium's
// actions show (guild-fx.js; GUILD_FX, DECISIONS.md, "Efekty Oblężeń i
// Podboju" and "Efekty w innych modułach", 1), worked out from the answers
// before and after an action, or from a siege against this device's mark
// of its last look at it. Plain functions of their arguments: no page, no
// storage and no clock, so the tests read them as they are
// (test/guild-fx.test.js).

// A bar's share of its whole, 0 to 1.
export const share = (value, whole) => (whole > 0 ? Math.max(0, Math.min(1, value / whole)) : 0);

// What a donation did to a siege machine (`before` and `after`, the side's
// machine as the answers before and after it give it: { ready, progress:
// { resource: [collected, needed] } }): each resource it raised, with its
// bar's place among the machine's bars (`index`), its share before and
// after, and what was collected of it before and after out of `need`; and
// whether it finished the machine. Null where it changed nothing.
export function donationChange(before, after) {
  if (!before || !after) return null;
  const resources = Object.entries(after.progress ?? {})
    .map(([resource, [collected, needed]], index) => {
      const was = before.progress?.[resource]?.[0] ?? collected;
      return { resource, index, from: share(was, needed), to: share(collected, needed), have: { from: was, to: collected }, need: needed, added: collected - was };
    })
    .filter((one) => one.added > 0);
  const built = !before.ready && Boolean(after.ready);
  return resources.length > 0 || built ? { resources, built } : null;
}

// What a donation did to a technology of the Laboratorium (`before` and
// `after`, the technology as the answers before and after it give it:
// { level, next: { level, cost: { gold, resource }, collected: { gold,
// resource } } or null at its top level }; `sent`, what was donated:
// { gold, resource }): its two bars, gold's and the resource's, each with
// whether the donation fed it (`fed`: bits fly into it), its share before
// and after, and what was collected of it before and after out of `need`;
// whether the donation took the technology up a level (`raised`: each bar
// fills to its end, then, at the next level, `anew` from nothing to what
// was carried over) and whether to its top (`top`: no bars after it), with
// the level now and the technology's resource (for its specks' colour).
// Null where it changed nothing.
export function technologyChange(before, after, sent = {}) {
  if (!before?.next || !after) return null;
  const raised = after.level > before.level;
  if (!raised && !after.next) return null;
  const bars = ['gold', 'resource'].map((kind) => {
    const was = before.next.collected[kind];
    const need = before.next.cost[kind];
    const fed = (sent[kind] ?? 0) > 0;
    if (!raised) {
      const now = after.next.collected[kind];
      return { kind, fed, from: share(was, need), to: share(now, need), have: { from: was, to: now }, need };
    }
    const next = after.next;
    return {
      kind,
      fed,
      from: share(was, need),
      to: 1,
      have: { from: was, to: need },
      need,
      anew: next ? { from: 0, to: share(next.collected[kind], next.cost[kind]), have: { from: 0, to: next.collected[kind] }, need: next.cost[kind] } : null,
    };
  });
  if (!raised && !bars.some((bar) => bar.fed || bar.to !== bar.from)) return null;
  return { bars, raised, top: !after.next, level: after.level, resource: after.resource?.id ?? null };
}

// How a siege's end or a duel for the Sala Narad came out for the side
// shown: 'win', 'loss' or null (no end, or a siege void as one of the
// guilds is gone). A siege's result is the attacker's: the fort taken or
// held.
export function endOutcome(side, result) {
  if (result === 'taken') return side === 'attack' ? 'win' : 'loss';
  if (result === 'held') return side === 'attack' ? 'loss' : 'win';
  return null;
}

// This device's mark of a siege as last shown: the siege by its start,
// the turn of its results, its ring under attack, whether it had ended and
// the turn of the Sala Narad's last duels.
export function siegeMark(siege) {
  return {
    startsAt: siege.startsAt,
    results: siege.results?.turn ?? 0,
    ring: siege.ring,
    ended: siege.state === 'ended',
    hall: siege.hall?.last?.turn ?? 0,
  };
}

export const sameMark = (one, other) => Boolean(one && other) && ['startsAt', 'results', 'ring', 'ended', 'hall'].every((key) => one[key] === other[key]);

// What came on a siege since this device's last look at it (`seen`, the
// mark then): the sections of a new turn's results, each with its
// durability before the turn (from the change the results give) and
// after it; the rings fallen since (by their numbers, 1 for the walls);
// how the siege ended and how the last duels for the Sala Narad came out,
// for the side shown. `ringCount` is the number of the fort's rings. Null
// on the first look at a siege on this device (no mark, or one of another
// siege), or where nothing new shows.
export function siegeNews(siege, seen, side, ringCount) {
  if (!siege || !seen || seen.startsAt !== siege.startsAt) return null;
  const rows =
    siege.results && siege.results.turn > seen.results
      ? siege.results.rows
          .filter((row) => row.outcome !== 'held' && siege.sections[row.section])
          .map((row) => {
            const after = siege.sections[row.section].durability;
            const before = row.outcome === 'repair' ? after - row.change : after + row.change;
            return { section: row.section, outcome: row.outcome, from: Math.max(0, Math.min(100, before)), to: after };
          })
      : [];
  // The rings behind the one under attack have fallen, and every ring once
  // the fort is taken.
  const fallenNow = siege.end?.result === 'taken' ? ringCount : siege.ring - 1;
  const fallenThen = seen.ring - 1;
  const rings = [];
  for (let ring = fallenThen + 1; ring <= fallenNow; ring += 1) rings.push(ring);
  const end = siege.state === 'ended' && !seen.ended ? endOutcome(side, siege.end?.result) : null;
  const last = siege.hall?.last;
  const hall = last && last.turn > seen.hall ? (last.result === 'won' ? 'win' : 'loss') : null;
  return rows.length > 0 || rings.length > 0 || end || hall ? { rows, rings, end, hall } : null;
}

// The effect of a Cios, a Podcięcie or "Zajmij" on a free territory's
// guardian (`before`, its bar then: { hp, maxHp }; `attack`, the answer's):
// the strike in its kind, or the territory taken; the damage, and the
// guardian's bar before and after.
export function strikeEffect(before, attack) {
  return {
    kind: attack.taken ? 'capture' : attack.kind === 'undercut' ? 'undercut' : 'strike',
    damage: attack.damage ?? 0,
    from: share(before.hp, before.maxHp),
    to: share(attack.hp, attack.maxHp),
    hp: { from: before.hp, to: attack.hp },
  };
}

// The effect of a duel with a defender's echo (`duel`, the answer's): the
// territory taken, the echo broken, or the echo standing.
export const duelEffect = (duel) => ({ kind: duel.taken ? 'capture' : duel.result === 'win' ? 'broken' : 'held' });

// The pieces out of a chest of a hold (`goods`, the answer's), as the
// pictures flying out of it: the gold first, then the goods by kind, at
// most `most` of them.
export function chestPieces(goods, most = 5) {
  const pieces = [];
  if (goods?.gold > 0) pieces.push({ kind: 'gold' });
  const kinds = [
    ['resources', 'resource'],
    ['materials', 'material'],
    ['parts', 'material'],
    ['minerals', 'mineral'],
    ['herbs', 'herb'],
    ['pantry', 'pantry'],
    ['scrolls', 'scroll'],
  ];
  for (const [column, kind] of kinds) {
    for (const [id, count] of Object.entries(goods?.[column] ?? {})) if (count > 0) pieces.push({ kind, id });
  }
  return pieces.slice(0, most);
}
