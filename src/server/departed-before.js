// For a while only: this file, its use in departedOf (settlement.js) and
// test/departed-before.test.js can go after 4.01.2027.
//
// The companions sent away earlier this week, before 0.8.63 began to keep
// them (`departed` in the Osada), which only left their ids in `dismissed`.
// An id names the week, the draw and the place in it (drawCandidates in the
// engine), and the same draw gives the same person, traits, skills and gear
// (at the character's level of now), so each is drawn again and offered in
// the Kwatery to the end of the week. Its relation and talks were not kept.
// Its gift of the week counts as taken, as nothing says whether it was.
// Once the character sends one away or calls one back, the Osada has its
// own list (`departed`), with these on it, and this is not asked any more.

import { drawCandidates, questPeriod } from '../engine/index.js';

export function departedBefore(stored, owner, now, content) {
  const { key, endsAt } = questPeriod('weekly', now, content);
  const hired = (stored.companions ?? []).map((companion) => companion.id);
  const draws = new Map();
  const drawn = (id) => {
    // "week:place" of the week's own candidates, "week:draw:place" of a new
    // draw paid for.
    const parts = id.split(':');
    const draw = parts.length === 3 ? Number(parts[1]) : 0;
    if (!draws.has(draw)) draws.set(draw, drawCandidates(owner, now, content, [], draw));
    return draws.get(draw).find((candidate) => candidate.id === id);
  };
  return (stored.dismissed ?? [])
    .filter((id) => typeof id === 'string' && id.startsWith(`${key}:`) && !hired.includes(id))
    .map(drawn)
    .filter(Boolean)
    .map((companion) => ({ until: endsAt, companion: { ...companion, giftWeek: key } }))
    .slice(-content.balance.companions.recall.most);
}
