// The element a called summon stands in from the start: that of its first
// blow, while it stands (the Arkanista's Żywiołak strikes each time with the
// element its foe is weakest to, combat.js summonActs, and has a picture for
// each, arena.js). Kept apart, so test/summon-element.test.js holds it against
// the engine's fights.

const BLOWS = new Set(['hit', 'crit', 'dodge']);
const ENDS = new Set(['gone', 'fell']);

// `call`: the event of `events` that called it. Null when it strikes no more,
// and in a report from before the blows named their kind (#405).
export function firstElement(events, call) {
  for (const event of events.slice(events.indexOf(call) + 1)) {
    if (event.kind === 'summon' && event.target === call.target && (event.summonSkill ?? event.skill) === call.skill && ENDS.has(event.state)) return null;
    if (BLOWS.has(event.kind) && event.actor === call.target && event.skill === call.skill) return typeof event.of === 'string' ? event.of : null;
  }
  return null;
}
