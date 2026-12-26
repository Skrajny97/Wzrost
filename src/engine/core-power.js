// @ts-check
// The Rdzeń by the simplified mode's one number, the Moc (#341; the author,
// 15.12.2026: „W trybie uproszczonym trzeba byłoby jakoś jeszcze uprościć
// Rdzeń.”): how much Moc the absorbed Artefakty add together and each of
// them, how much one level of upgrade of each would add, and how much each
// Artefakt of the Skrytka would add absorbed. And the two plans the page
// offers at a tap: „Wchłoń najlepsze” (the Artefakty of the Skrytka that
// raise the Moc most, into the free sockets) and „Ulepsz najlepiej” (the
// Odłamki spent level by level where each brings the most Moc). The Moc is
// gearPower's (preview.js), the character's in its gear with the Artefakty
// counted in: what decides a fight. Since 26.12.2026 it counts the Przebicia,
// Głębokie rany, Wysysanie and the abilities of the large Artefakty too, each
// by what it gives in fights, and Mana for those whose shield or summons come
// from it (preview.js: coreAttack, coreToughness, summonGuard). Wola changes
// no fight that was measured, so the plans never pick an Artefakt for it
// alone, nor for Mana where no HP comes from it; Leczenie po walce changes
// the Moc a little. Pure: the server gives the character, its gear, its
// Rdzeń and its Skrytka.

import { artifactRoll, artifactSize, artifactUpgradeCost, freeSockets, upgradedArtifact } from './core.js';
import { combatValues, exactPower, powerGear } from './preview.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as its row keeps it. */
/** @typedef {Record<string, any>} Item An item, as items.js makes it. */
/** @typedef {import('./core.js').Artifact} PowerArtifact */
/** @typedef {import('./core.js').Core} PowerCore */

// The work a plan may do at most, in counts of the Moc: past it, „Wchłoń
// najlepsze” weighs only the Artefakty that raise the Moc most on their own,
// so a Skrytka of hundreds stays quick.
const ABSORB_BUDGET = 1600;

// An Artefakt adds less than a whole Moc, an upgrade a tenth of it: the
// Moc is counted unrounded (exactPower), and its changes are given to the
// hundredth (the character's Moc itself whole, as everywhere).
/** @param {number} value */
const hundredth = (value) => Math.round(value * 100) / 100;

// Less than this is no rise: a pick must show on the page (+0,01 Mocy at
// least), so a plan spends no socket and no Odłamek on what Moc does not
// count.
const RISE = 0.005;

// The character's Moc with these Artefakty absorbed (and the gem of its
// Rdzeń), its gear counted once.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {PowerCore} core
 * @param {Content} content
 * @returns {(absorbed: PowerArtifact[]) => number}
 */
function powerWith(character, equipped, core, content) {
  const gear = powerGear(equipped, content);
  const gem = core.gem ?? null;
  return (absorbed) => exactPower(combatValues({ ...character, core: absorbed.length > 0 ? { absorbed, gem } : null }, gear, content), content);
}

// Two Artefakty with the same element, size, rarity, place in its range
// (artifactRoll), traits, ability and upgrade give the same numbers: one
// count of the Moc serves them all.
/** @param {PowerArtifact} artifact */
const sameKey = (artifact) =>
  [artifact.element, artifact.size, artifact.rarity, artifactRoll(artifact), [...artifact.traits].sort().join('+'), artifact.ability ?? '', artifact.upgrade ?? 0].join('|');

// What the Rdzeń adds to the Moc, for the page: the Moc now (`now`) and its
// share the Rdzeń gives (`core`); for each absorbed Artefakt, in the order of
// `core.absorbed`, the Moc it adds (`power`: the Moc now less the Moc
// without it) and what its next level of upgrade adds (`upgrade`, null at
// the top); for each Artefakt of the Skrytka, in the order of `stored`, what
// it adds absorbed (`power`) and whether it fits in the free sockets
// (`fits`).
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {PowerCore} core
 * @param {PowerArtifact[]} stored
 * @param {number} level The character's level, its sockets'.
 * @param {Content} content
 */
export function corePowers(character, equipped, core, stored, level, content) {
  const power = powerWith(character, equipped, core, content);
  const absorbed = core.absorbed ?? [];
  const now = power(absorbed);
  const free = freeSockets(core, level, content);
  /** @type {Map<string, number>} */
  const gains = new Map();
  return {
    now: Math.round(now),
    core: absorbed.length > 0 ? hundredth(now - power([])) : 0,
    absorbed: absorbed.map((artifact, index) => ({
      power: hundredth(now - power(absorbed.filter((_, other) => other !== index))),
      upgrade: artifactUpgradeCost(artifact, content) === null ? null : hundredth(power(absorbed.map((one, other) => (other === index ? upgradedArtifact(one, content) : one))) - now),
    })),
    stored: stored.map((artifact) => {
      const key = sameKey(artifact);
      if (!gains.has(key)) gains.set(key, hundredth(power([...absorbed, artifact]) - now));
      return { power: /** @type {number} */ (gains.get(key)), fits: artifactSize(artifact.size, content).sockets <= free };
    }),
  };
}

// One way of „Wchłoń najlepsze”: while sockets are free, the Artefakt of the
// Skrytka that raises the Moc most (by each socket it takes, `bySocket`, or
// in all), each counted with those taken before it, so two of one element
// that wake its resonance together count it. Only a rise counts.
// The first round takes each group's rise as counted already (`change`).
/**
 * @param {(absorbed: PowerArtifact[]) => number} power
 * @param {PowerArtifact[]} start
 * @param {{ sockets: number, artifacts: PowerArtifact[], change: number }[]} groups
 * @param {number} free
 * @param {boolean} bySocket
 */
function absorbWay(power, start, groups, free, bySocket) {
  let absorbed = [...start];
  let now = power(absorbed);
  let left = free;
  const taken = groups.map(() => 0);
  /** @type {{ artifact: PowerArtifact, change: number }[]} */
  const picks = [];
  for (;;) {
    let best = -1;
    let score = 0;
    let rise = 0;
    groups.forEach((group, index) => {
      if (taken[index] >= group.artifacts.length || group.sockets > left) return;
      const change = picks.length === 0 ? group.change : power([...absorbed, group.artifacts[taken[index]]]) - now;
      const value = bySocket ? change / group.sockets : change;
      if (change >= RISE && value > score) {
        best = index;
        score = value;
        rise = change;
      }
    });
    if (best < 0) break;
    const artifact = groups[best].artifacts[taken[best]];
    taken[best] += 1;
    absorbed = [...absorbed, artifact];
    left -= groups[best].sockets;
    now += rise;
    picks.push({ artifact, change: rise });
  }
  return { picks, after: now };
}

// „Wchłoń najlepsze”: the Artefakty of the Skrytka to absorb into the free
// sockets for the most Moc, each with its share of the rise (`change`;
// together `after - before`), in the order they go in. Two ways are weighed,
// by the rise each socket brings and by the rise in all (a large Artefakt
// may beat three small ones, or not), and the one with more Moc wins, the
// first on a tie. Empty when nothing fits or raises the Moc.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {PowerCore} core
 * @param {PowerArtifact[]} stored
 * @param {number} level
 * @param {Content} content
 * @returns {{ picks: { artifact: PowerArtifact, change: number }[], before: number, after: number }}
 */
export function bestAbsorb(character, equipped, core, stored, level, content) {
  const power = powerWith(character, equipped, core, content);
  const start = core.absorbed ?? [];
  const before = power(start);
  const free = freeSockets(core, level, content);
  /** @type {Map<string, { sockets: number, artifacts: PowerArtifact[], change: number }>} */
  const byKey = new Map();
  for (const artifact of stored) {
    const sockets = artifactSize(artifact.size, content).sockets;
    if (sockets > free) continue;
    const key = sameKey(artifact);
    const group = byKey.get(key);
    if (group) group.artifacts.push(artifact);
    else byKey.set(key, { sockets, artifacts: [artifact], change: power([...start, artifact]) - before });
  }
  let groups = [...byKey.values()];
  if (groups.length === 0) return { picks: [], before: Math.round(before), after: Math.round(before) };
  // A big Skrytka: only the groups that raise the Moc most on their own, by
  // each socket and in all.
  const most = Math.max(12, Math.floor(ABSORB_BUDGET / Math.max(1, free)));
  if (groups.length > most) {
    const half = Math.ceil(most / 2);
    const kept = new Set([
      ...[...groups].sort((a, b) => b.change / b.sockets - a.change / a.sockets).slice(0, half),
      ...[...groups].sort((a, b) => b.change - a.change).slice(0, half),
    ]);
    groups = groups.filter((group) => kept.has(group));
  }
  const bySocket = absorbWay(power, start, groups, free, true);
  const inAll = absorbWay(power, start, groups, free, false);
  const way = inAll.after > bySocket.after ? inAll : bySocket;
  return { picks: way.picks.map(({ artifact, change }) => ({ artifact, change: hundredth(change) })), before: Math.round(before), after: Math.round(way.after) };
}

// „Ulepsz najlepiej”: the Odłamki of the Rdzeń spent on its absorbed
// Artefakty one level at a time, each time on the level that brings the most
// Moc for each Odłamek it costs, as long as they last for a level that
// raises the Moc. The Moc a level brings is counted again when it may have
// changed (a lazy greedy: a level is taken once no other could beat it). For
// each Artefakt upgraded, in the order of `core.absorbed`: its id, its level
// before (`from`) and after (`to`), the Odłamki (`cost`) and its share of the
// rise (`change`); with the Odłamki in all (`cost`), the Moc before and
// after.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {PowerCore} core
 * @param {Content} content
 * @returns {{ steps: { id: number | undefined, from: number, to: number, cost: number, change: number }[], cost: number, before: number, after: number }}
 */
export function bestUpgrades(character, equipped, core, content) {
  const power = powerWith(character, equipped, core, content);
  const start = core.absorbed ?? [];
  let absorbed = [...start];
  const before = power(absorbed);
  let now = before;
  let shards = core.shards ?? 0;
  /** @param {number} index */
  const upgraded = (index) => absorbed.map((one, other) => (other === index ? upgradedArtifact(one, content) : one));
  /** @param {number} index */
  const riseOf = (index) => power(upgraded(index)) - now;
  // Each Artefakt's Moc a level brings for each Odłamek, and the round it
  // was counted in.
  const score = absorbed.map((artifact, index) => {
    const cost = artifactUpgradeCost(artifact, content);
    return cost === null ? 0 : riseOf(index) / cost;
  });
  const counted = absorbed.map(() => 0);
  const rises = absorbed.map(() => 0);
  let round = 0;
  for (;;) {
    let best = -1;
    let second = 0;
    absorbed.forEach((artifact, index) => {
      const cost = artifactUpgradeCost(artifact, content);
      if (cost === null || cost > shards || score[index] * cost < RISE) return;
      if (best < 0 || score[index] > score[best]) {
        if (best >= 0) second = Math.max(second, score[best]);
        best = index;
      } else second = Math.max(second, score[index]);
    });
    if (best < 0) break;
    const cost = /** @type {number} */ (artifactUpgradeCost(absorbed[best], content));
    if (counted[best] !== round) {
      // Counted before the last level taken: count it again, and take it
      // only if it still beats the rest.
      counted[best] = round;
      score[best] = riseOf(best) / cost;
      if (score[best] * cost < RISE || score[best] < second) continue;
    }
    const rise = score[best] * cost;
    absorbed = upgraded(best);
    shards -= cost;
    now += rise;
    rises[best] += rise;
    round += 1;
    // The next level costs more; its rise is about the same, counted again
    // when it comes to the top.
    const next = artifactUpgradeCost(absorbed[best], content);
    score[best] = next === null ? 0 : rise / next;
  }
  const steps = start.flatMap((artifact, index) => {
    const from = artifact.upgrade ?? 0;
    const to = absorbed[index].upgrade ?? 0;
    if (to === from) return [];
    return [{ id: artifact.id, from, to, cost: (absorbed[index].spent ?? 0) - (artifact.spent ?? 0), change: hundredth(rises[index]) }];
  });
  // The biggest rise first, as the sheet lists them.
  steps.sort((one, other) => other.change - one.change);
  return { steps, cost: (core.shards ?? 0) - shards, before: Math.round(before), after: Math.round(now) };
}
