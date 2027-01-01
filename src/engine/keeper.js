// @ts-check
// The Opiekun Grodu (data/keeper.json; src/server/guild-keeper.js keeps it and
// answers the page, src/client/guild-keeper.js; DECISIONS.md, „Opiekun
// Grodu”; the author, 30.12.2026: „każda gildia na początku modułu miała
// jajko. Można z tego zrobić takie zaawansowane Tamagotchi”): the guild's own
// beast, raised together from an egg. Its needs (0–100) fall from hour to
// hour and every member may help it a few times a day; it grows through the
// time all its needs stand well (`good`) and through no other, from the egg
// to its last form. Hungry for a whole day it falls into a rage, which ends
// once it is fed again to `calm`; hungry for days on end it leaves. What it
// eats decides what it grows into (its paths). Only what has been written
// down moves here, by the hours passed since: nothing ticks. Pure: the time
// and the seeds are the server's.

import { createRng, shuffled } from './rng.js';

const HOUR = 3600000;
const FULL = 100;

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, hours: number, after?: boolean }} Need A need of the Opiekun: in how many hours it falls from full to nothing, `after` for one that falls only while another stands at nothing (its health). */
/** @typedef {{ kind: string, seed: string, stage: string, at: number, needs: Record<string, number>, growth: number, path: Record<string, number>, skills?: Record<string, number>, stageAt: number, hungryAt: number | null, rageAt: number | null }} Keeper The Opiekun as written down at `at`: its needs then, the good time grown through in its stage (ms), the points of its paths, since when it is in its stage, since when it is hungry (its food below `good`), since when it rages. */
/** @typedef {{ left: number, at: number }} Care The helps a member has left, and since when the next one is coming back. */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const keeperRules = (content) => content.keeper ?? null;

/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const keeperStage = (id, content) => keeperRules(content).stages.find((/** @type {{ id: string }} */ stage) => stage.id === id);

// The needs of a stage: the egg's, or the beast's.
/**
 * @param {string} stage
 * @param {Content} content
 * @returns {Need[]}
 */
export const keeperNeeds = (stage, content) => keeperRules(content).needs[keeperStage(stage, content).needs];

// How a kind moves in a stage: the frames of its drawing there and back, round and round,
// or as a loop of their own (data/keeper.json, `round` and `loop`).
/**
 * @param {{ round: string[], loop: string[] }} kind
 * @param {string} stage
 * @returns {'back' | 'round' | 'loop'}
 */
export const keeperPlay = (kind, stage) => (kind.loop.includes(stage) ? 'loop' : kind.round.includes(stage) ? 'round' : 'back');

const full = (/** @type {Need[]} */ needs) => Object.fromEntries(needs.map((need) => [need.id, FULL]));

// A new egg: its kind drawn from those not in `except` (the kinds of other
// guilds and the one that has just left), from all where none is left.
/**
 * @param {string} seed
 * @param {number} now
 * @param {Content} content
 * @param {string[]} [except]
 * @returns {Keeper}
 */
export function newKeeper(seed, now, content, except = []) {
  const { kinds, stages, paths } = keeperRules(content);
  const free = kinds.filter((/** @type {{ id: string }} */ kind) => !except.includes(kind.id));
  const pool = free.length ? free : kinds;
  const kind = createRng(`${seed}:kind`).pick(pool);
  return {
    kind: kind.id,
    seed,
    stage: stages[0].id,
    at: now,
    needs: full(keeperNeeds(stages[0].id, content)),
    growth: 0,
    path: Object.fromEntries(paths.map((/** @type {{ id: string }} */ path) => [path.id, 0])),
    stageAt: now,
    hungryAt: null,
    rageAt: null,
  };
}

// How long each need lasts to `floor` (ms); `after` needs start to fall once
// the first of the others is at nothing.
/**
 * @param {Record<string, number>} values
 * @param {Need[]} needs
 * @param {number} floor
 * @returns {number[]}
 */
function lasts(values, needs, floor) {
  const till = (/** @type {Need} */ need, /** @type {number} */ to) => (Math.max(0, values[need.id] - to) / FULL) * need.hours * HOUR;
  const out = Math.min(...needs.filter((need) => !need.after).map((need) => till(need, 0)));
  return needs.map((need) => (values[need.id] < floor ? 0 : till(need, floor) + (need.after ? out : 0)));
}

/**
 * @param {Record<string, number>} values
 * @param {Need[]} needs
 * @param {number} ms
 * @returns {Record<string, number>}
 */
function fallen(values, needs, ms) {
  const fall = (/** @type {Need} */ need, /** @type {number} */ time) => Math.max(0, values[need.id] - (time / (need.hours * HOUR)) * FULL);
  const out = Math.min(...needs.filter((need) => !need.after).map((need) => (values[need.id] / FULL) * need.hours * HOUR));
  return Object.fromEntries(needs.map((need) => [need.id, fall(need, need.after ? Math.max(0, ms - out) : ms)]));
}

// The Opiekun at `now`: its needs fallen since it was written down, grown
// through the time they all stood well, a stage on for each it has filled, an
// egg hatched after `latest` at the latest however cold it stood
// (a hatched one starts with all its needs full), hungry since its food fell
// below `good` and raging a day after. `gone`: when it has left, hungry for too long.
/**
 * @param {Keeper} keeper
 * @param {number} now
 * @param {Content} content
 * @returns {Keeper & { gone?: number }}
 */
export function keeperAt(keeper, now, content) {
  const rules = keeperRules(content);
  let { stage, at, needs, growth, stageAt, hungryAt, rageAt } = keeper;
  while (at < now) {
    const list = keeperNeeds(stage, content);
    const good = Math.min(now - at, ...lasts(needs, list, rules.good));
    const { hours, latest } = keeperStage(stage, content);
    const grown = (hours ?? Infinity) * HOUR - growth;
    const step = Math.min(grown <= good ? grown : Infinity, Math.max(0, stageAt + (latest ?? Infinity) * HOUR - at));
    if (step <= now - at) {
      const next = rules.stages[rules.stages.findIndex((/** @type {{ id: string }} */ one) => one.id === stage) + 1];
      const other = keeperNeeds(next.id, content);
      needs = other === list ? fallen(needs, list, step) : full(other);
      at += step;
      growth = 0;
      stage = next.id;
      stageAt = at;
      continue;
    }
    const eats = list.find((need) => need.id === 'food');
    if (eats && hungryAt === null) {
      const low = at + (Math.max(0, needs.food - rules.good) / FULL) * eats.hours * HOUR;
      if (low <= now) hungryAt = low;
    }
    needs = fallen(needs, list, now - at);
    growth += good;
    at = now;
  }
  // One whose food stood that low already as it was written down.
  if (hungryAt === null && needs.food <= rules.good) hungryAt = at;
  if (hungryAt !== null && rageAt === null && now >= hungryAt + rules.rage.hours * HOUR) rageAt = hungryAt + rules.rage.hours * HOUR;
  const next = { ...keeper, stage, at: Math.max(at, keeper.at), needs, growth, stageAt, hungryAt, rageAt };
  const leaves = hungryAt === null ? Infinity : hungryAt + rules.leaves.hours * HOUR;
  return now >= leaves ? { ...next, gone: leaves } : next;
}

// When the server has something to do though nobody has come: its next form,
// if all its needs hold till then (or the egg's last day), its growing hungry (its
// members hear of it), the rage's toll, or the Opiekun leaving. Null: nothing before
// it is touched again.
/**
 * @param {Keeper} keeper
 * @param {Content} content
 * @returns {number | null}
 */
export function keeperDueAt(keeper, content) {
  const rules = keeperRules(content);
  const { hours, latest } = keeperStage(keeper.stage, content);
  const list = keeperNeeds(keeper.stage, content);
  const grown = (hours ?? Infinity) * HOUR - keeper.growth;
  const times = [];
  if (grown <= Math.min(...lasts(keeper.needs, list, rules.good))) times.push(keeper.at + grown);
  if (latest) times.push(keeper.stageAt + latest * HOUR);
  const eats = list.find((need) => need.id === 'food');
  if (eats) {
    const { hungryAt } = keeper;
    if (hungryAt === null) times.push(keeper.at + (Math.max(0, keeper.needs.food - rules.good) / FULL) * eats.hours * HOUR);
    else times.push(hungryAt + (keeper.rageAt === null ? rules.rage.hours : rules.leaves.hours) * HOUR);
  }
  return times.length ? Math.ceil(Math.min(...times)) : null;
}

// What one help is worth, in points of a need: a guild of any size needs the
// same share of its members' helps, `active` of them in the last days.
/**
 * @param {number} active
 * @param {Content} content
 * @returns {number}
 */
export function careWorth(active, content) {
  const { total, least, most } = keeperRules(content).care;
  return Math.max(least, Math.min(most, Math.round(total / Math.max(1, active))));
}

// A member's helps at `now`: one comes back every `hours`, at most `kept`
// wait. `next`: when the next one comes (null: all are here).
/**
 * @param {Care | null} care
 * @param {number} now
 * @param {Content} content
 * @returns {Care & { next: number | null }}
 */
export function careLeft(care, now, content) {
  const { kept, hours } = keeperRules(content).care;
  if (!care) return { left: kept, at: now, next: null };
  const back = Math.max(0, Math.floor((now - care.at) / (hours * HOUR)));
  const left = Math.min(kept, care.left + back);
  const at = left === kept ? now : care.at + back * hours * HOUR;
  return { left, at, next: left === kept ? null : at + hours * HOUR };
}

// How the Opiekun likes a food: „loves”, „likes” or „hates”, its own from the
// egg on, the same for all of its guild.
/**
 * @param {Keeper} keeper
 * @param {string} food
 * @param {Content} content
 * @returns {'loves' | 'likes' | 'hates'}
 */
export function keeperTaste(keeper, food, content) {
  const { loves, hates } = keeperRules(content).tastes;
  const roll = createRng(`${keeper.seed}:taste:${food}`).next();
  if (roll < loves.share) return 'loves';
  return roll < loves.share + hates.share ? 'hates' : 'likes';
}

// The Opiekun (as it stands now, keeperAt) after a help worth `worth` on a
// need: a rage ends once it has eaten its fill to `calm`.
/**
 * @param {Keeper} keeper
 * @param {string} need
 * @param {number} worth
 * @param {Content} content
 * @returns {Keeper}
 */
export function tendKeeper(keeper, need, worth, content) {
  const { rage, good } = keeperRules(content);
  const value = Math.min(FULL, keeper.needs[need] + worth);
  const fed = need === 'food' && value >= good;
  return {
    ...keeper,
    needs: { ...keeper.needs, [need]: value },
    hungryAt: fed ? null : keeper.hungryAt,
    rageAt: fed && value >= rage.calm ? null : keeper.rageAt,
  };
}

// Fed with a food of a path (`path`): what it loves fills it more and what it
// hates less, and it grows that way by as much.
/**
 * @param {Keeper} keeper
 * @param {{ id: string, path: string }} food
 * @param {number} worth
 * @param {Content} content
 * @returns {Keeper & { taste: 'loves' | 'likes' | 'hates' }}
 */
export function feedKeeper(keeper, food, worth, content) {
  const taste = keeperTaste(keeper, food.id, content);
  const filled = Math.max(1, Math.round(worth * (taste === 'likes' ? 1 : keeperRules(content).tastes[taste].worth)));
  const next = tendKeeper(keeper, 'food', filled, content);
  return { ...next, path: { ...next.path, [food.path]: (next.path[food.path] ?? 0) + filled }, taste };
}

// What the whole guild has from it now: its stage's bonus while all its needs
// stand well, `neglected` of it while one does not, nothing in a rage. While an old one
// still guards the gród, the bonus of its stage (`stage`) by the care for the young one.
/**
 * @param {Keeper} keeper
 * @param {Content} content
 * @param {string} [stage]
 * @returns {Record<string, number>}
 */
export function keeperBonus(keeper, content, stage = keeper.stage) {
  const rules = keeperRules(content);
  const { bonus } = keeperStage(stage, content);
  const well = keeperNeeds(keeper.stage, content).every((need) => keeper.needs[need.id] >= rules.good);
  const share = keeper.rageAt !== null ? 0 : well ? 1 : rules.neglected;
  return Object.fromEntries(Object.entries(bonus).map(([kind, value]) => [kind, Math.round(value * share * 10000) / 10000]));
}

// --- The generations --------------------------------------------------------

/** @typedef {{ kind: string, name: string | null, stage: string, path: Record<string, number>, skills?: Record<string, number>, growth: number }} OldKeeper One the guild has let go, on guard until the young one is grown. */

// Whether the young one is grown enough for the old one to leave.
/**
 * @param {string} stage
 * @param {Content} content
 */
export function keeperRelieved(stage, content) {
  const { stages, generations } = keeperRules(content);
  const at = (/** @type {string} */ id) => stages.findIndex((/** @type {{ id: string }} */ one) => one.id === id);
  return at(stage) >= at(generations.until);
}

// What the gifts of those who have gone give together, by the bonus: each a small part.
/**
 * @param {string[]} raised
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function keeperGifts(raised, content) {
  const { kinds, generations } = keeperRules(content);
  /** @type {Record<string, number>} */
  const gifts = {};
  for (const id of raised) {
    const { bonus } = kinds.find((/** @type {{ id: string }} */ kind) => kind.id === id)?.gift ?? {};
    if (bonus) gifts[bonus] = Math.round(((gifts[bonus] ?? 0) + generations.gift) * 10000) / 10000;
  }
  return gifts;
}

// --- What happens to it ---------------------------------------------------

// The adventure of the Opiekun's window of `slotHours` hours that `now` lies
// in, drawn by its seed and the window: { id, startsAt, endsAt, slot }, or null
// in a window with none and before its hour. None while it is hungry or rages: one
// that ran off comes back by itself then, so it can always be fed. `midnight`: the
// Polish midnight the day's windows are counted from.
/**
 * @param {Keeper} keeper
 * @param {number} now
 * @param {number} midnight
 * @param {Content} content
 * @returns {{ id: string, slot: string, startsAt: number, endsAt: number } | null}
 */
export function keeperEvent(keeper, now, midnight, content) {
  if ((keeper.hungryAt ?? null) !== null || (keeper.rageAt ?? null) !== null) return null;
  const { slotHours, chance, list } = keeperRules(content).events;
  const length = slotHours * HOUR;
  const from = midnight + Math.floor((now - midnight) / length) * length;
  const slot = String(from);
  const rng = createRng(`${keeper.seed}:event:${slot}`);
  const startsAt = from + Math.floor(rng.next() * 0.5 * length);
  if (!rng.chance(chance) || now < startsAt) return null;
  // Drawn from all of them, so that a stage grown in the middle of a window
  // changes nothing but whether this one fits it.
  const event = rng.pick(list.filter((/** @type {{ at: string[] }} */ one) => one.at.includes(keeper.stage)));
  return { id: event.id, slot, startsAt, endsAt: from + length };
}

// --- The Sunday's fight ----------------------------------------------------

/** @typedef {{ kind: string, name: string, hp: number, blow: number, might: number, force: number, chance: number }} KeeperBeast An Opiekun ready to fight: its HP, its plain blow, the blow its own move grows from (`might`), how many times stronger that move is than one untrained (`force`) and its chance. */
/** @typedef {{ side: 0 | 1, act: 'hit' | 'strike' | 'burn' | 'stun' | 'shield' | 'heal', amount: number, left: [number, number] }} BeastTurn A turn of the fight: whose, what it did, the damage (of a shield or healing: how much), both sides' HP after it. */

// How much a guild's duels strengthen its Opiekun: won ones against `full` of
// all that its `active` members could fight by `days` days, up to `most`.
/**
 * @param {number} won
 * @param {number} active
 * @param {number} days
 * @param {Content} content
 * @returns {number}
 */
export function duelsPower(won, active, days, content) {
  const { perDay, full, most } = keeperRules(content).week.duels;
  return Math.round(most * Math.min(1, won / Math.max(1, active * days * perDay * full)) * 1000) / 1000;
}

// What one skill has come to with `points` of training: its level, how far the next one is
// (`part`, a whole at the last level) and the points it still takes.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {{ level: number, part: number, left: number }}
 */
export function keeperSkill(points, content) {
  const { levels, cost } = keeperRules(content).skills;
  let level = 0;
  let rest = points;
  const next = () => cost.base + cost.step * level;
  while (level < levels && rest >= next()) {
    rest -= next();
    level += 1;
  }
  return level === levels ? { level, part: 1, left: 0 } : { level, part: rest / next(), left: next() - rest };
}

// Every help and every training takes something from the member who gives it (the author,
// 31.12.2026: „nie powinno być zadnych darmowych pomocy ani nic takiego, każda inwestycja
// powinna cos zabierac czlonkom na rzecz pozniejszych stalych bonusow”): so many pieces of
// what it is made of (`takes`), more with the level.
/**
 * @param {{ base: number, perLevel: number }} takes
 * @param {number} level
 * @returns {number}
 */
export const keeperPieces = ({ base, perLevel }, level) => Math.round(base + perLevel * level);

// `count` pieces out of a stock, from the goods in the order given, the simplest first; null
// while it has fewer.
/**
 * @param {Record<string, number>} stock
 * @param {string[]} ids
 * @param {number} count
 * @returns {Record<string, number> | null}
 */
export function piecesInTurn(stock, ids, count) {
  /** @type {Record<string, number>} */
  const taken = {};
  let left = count;
  for (const id of ids) {
    const piece = Math.min(left, stock[id] ?? 0);
    if (piece > 0) taken[id] = piece;
    left -= piece;
    if (left <= 0) return taken;
  }
  return null;
}

// A training of a skill: as many points as a help gives a need, what is over a level going
// into the next one. Null once the skill has all its levels.
/**
 * @param {Keeper} keeper
 * @param {string} id
 * @param {number} worth
 * @param {Content} content
 * @returns {Keeper | null}
 */
export function trainKeeper(keeper, id, worth, content) {
  const { levels, cost } = keeperRules(content).skills;
  const points = keeper.skills?.[id] ?? 0;
  const all = levels * cost.base + (cost.step * levels * (levels - 1)) / 2;
  return points >= all ? null : { ...keeper, skills: { ...keeper.skills, [id]: Math.min(all, points + worth) } };
}

// What the next Opiekun begins with once the guild has let one go: half of each skill's levels,
// an odd one passing on as the half of a level (3993-A, 31.12.2026: what the members have put
// into it is never wholly lost). One that has left hungry takes everything with it.
/**
 * @param {Record<string, number> | undefined} skills
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function skillsPassed(skills, content) {
  const { levels, cost } = keeperRules(content).skills;
  const pass = (/** @type {number} */ points) => {
    const { level, part } = keeperSkill(points, content);
    const half = (level + (level === levels ? 0 : part)) / 2;
    const whole = Math.floor(half);
    return Math.round(whole * cost.base + (cost.step * whole * (whole - 1)) / 2 + (half - whole) * (cost.base + cost.step * whole));
  };
  return Object.fromEntries(Object.entries(skills ?? {}).map(([id, points]) => [id, pass(points)]));
}

// What the skills of an Opiekun and the gear of its guild (`gear`: the rank of each piece)
// add in a fight: how many times stronger its blow, its own move and its HP are, and how
// much oftener it uses the move.
/** @typedef {{ blow: number, move: number, hp: number, chance: number }} KeeperForce */
/**
 * @param {{ skills?: Record<string, number>, gear?: Record<string, number> }} keeper
 * @param {Content} content
 * @returns {KeeperForce}
 */
export function keeperForce({ skills = {}, gear = {} }, content) {
  const rules = keeperRules(content);
  const force = { blow: 1, move: 1, hp: 1, chance: 0 };
  const add = (/** @type {keyof KeeperForce} */ effect, /** @type {number} */ value) => (force[effect] = effect === 'chance' ? force[effect] + value : force[effect] * (1 + value));
  for (const { id, effect, perLevel } of rules.skills.list) add(effect, perLevel * keeperSkill(skills[id] ?? 0, content).level);
  for (const { id, effect, perRank } of rules.gear.list) add(effect, perRank * (gear[id] ?? 0));
  return force;
}

// What the next rank of a piece of gear costs with `rank` ranks of it: gold and pieces of its
// resource; null at the last one.
/**
 * @param {number} rank
 * @param {Content} content
 * @returns {{ gold: number, resource: number } | null}
 */
export function gearCost(rank, content) {
  const { ranks, cost } = keeperRules(content).gear;
  if (rank >= ranks) return null;
  const times = (rank + 1) ** cost.power;
  return { gold: Math.round((cost.gold * times) / 10000) * 10000, resource: Math.round((cost.resource * times) / 10) * 10 };
}

// How much a member of `level` gives for its gear at once, of gold or of the piece's resource,
// for that to count as a help.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {{ gold: number, resource: number }}
 */
export function gearHelp(level, content) {
  const { goldPerLevel, resource } = keeperRules(content).gear.help;
  return { gold: goldPerLevel * level, resource: keeperPieces(resource, level) };
}

// How much stronger training and gear make an Opiekun, in one number for the page: its HP
// and what it deals together, with its own move at about the part of its damage it has.
/**
 * @param {KeeperForce} force
 * @returns {number}
 */
export const keeperStrength = ({ hp, blow, move, chance }) => Math.sqrt(hp * blow * (1 + (move - 1) * 0.4) * (1 + chance * 0.7)) - 1;

// The Opiekun as it goes to the fight: its stage's HP and blow, stronger by
// the paths it grew by (each by its share of all it has eaten), by its skills, its guild's
// gear and the duels, weaker while a need of it runs low or it rages (`fit`, given for a
// wild one).
/**
 * @param {{ kind: string, name: string, stage: string, path: Record<string, number>, skills?: Record<string, number>, gear?: Record<string, number>, needs?: Record<string, number>, rageAt?: number | null, fit?: number }} keeper
 * @param {number} power
 * @param {Content} content
 * @returns {KeeperBeast}
 */
export function keeperBeast(keeper, power, content) {
  const { good, week } = keeperRules(content);
  const { stages, paths, move } = week;
  const { hp, blow } = stages[keeper.stage];
  const own = keeperRules(content).kinds.find((/** @type {{ id: string }} */ kind) => kind.id === keeper.kind).move.kind;
  const eaten = Object.values(keeper.path).reduce((sum, value) => sum + value, 0);
  const share = (/** @type {string} */ path) => (eaten > 0 ? (keeper.path[path] ?? 0) / eaten : 0) * paths[path];
  const low = Object.values(keeper.needs ?? {}).some((value) => value < good);
  const fit = keeper.fit ?? ((keeper.rageAt ?? null) !== null ? week.fit.rage : low ? week.fit.low : 1);
  const strong = Math.sqrt((1 + power) * fit);
  const trained = keeperForce(keeper, content);
  // A move whose damage is not all it does gains more from the same training (move.trained),
  // so that no kind outgrows the others.
  const force = 1 + (trained.move - 1) * move.trained[own];
  const strength = blow * (1 + share('strength')) * strong * trained.blow;
  return {
    kind: keeper.kind,
    name: keeper.name,
    hp: Math.round(hp * (1 + share('stamina')) * strong * trained.hp),
    blow: Math.round(strength),
    might: Math.round(strength * force),
    force,
    chance: move.chance + share('wisdom') + trained.chance,
  };
}

// How strong it is, to pair the guilds: HP and blow together.
/** @param {KeeperBeast} beast */
export const beastPower = (beast) => Math.sqrt(beast.hp * beast.blow);

// The guilds' pairs of a week, by their Opiekunowie's strength: each with the
// nearest it did not meet the week before (`met`: that week's pairs, null for a wild
// Opiekun). Of an odd number one meets a wild one: the weakest that had none then.
/**
 * @param {{ id: number, power: number }[]} guilds
 * @param {[number, number | null][]} met
 * @param {string} seed
 * @returns {[number, number | null][]}
 */
export function keeperPairs(guilds, met, seed) {
  const before = new Set(met.flatMap(([one, other]) => [`${one}:${other}`, `${other}:${one}`]));
  const list = shuffled(guilds, createRng(`${seed}:pairs`)).sort((one, other) => other.power - one.power);
  /** @type {[number, number | null][]} */
  const pairs = [];
  if (list.length % 2 === 1) {
    const fresh = list.findLastIndex((guild) => !before.has(`${guild.id}:null`));
    pairs.push([list.splice(fresh < 0 ? list.length - 1 : fresh, 1)[0].id, null]);
  }
  while (list.length > 0) {
    const [one] = list.splice(0, 1);
    const next = list.findIndex((guild) => !before.has(`${one.id}:${guild.id}`));
    pairs.push([one.id, list.splice(Math.max(0, next), 1)[0].id]);
  }
  return pairs;
}

// The fight of two Opiekunowie, turn by turn, the first to move drawn: a
// blow, or its kind's own move (`move.kind`): a strike harder, a burn that
// goes on for the foe's next turn, a stun that takes that turn, a shield
// against the next blow, or healing. After `turns` turns the one with the
// larger part of its HP left wins.
/**
 * @param {[KeeperBeast, KeeperBeast]} beasts
 * @param {string} seed
 * @param {Content} content
 * @returns {{ winner: 0 | 1, turns: BeastTurn[] }}
 */
export function keeperFight(beasts, seed, content) {
  const { week, kinds } = keeperRules(content);
  const { move, spread, turns: most } = week;
  const rng = createRng(`${seed}:fight`);
  const left = /** @type {[number, number]} */ ([beasts[0].hp, beasts[1].hp]);
  const state = [{ stunned: false, shield: false, burn: 0 }, { stunned: false, shield: false, burn: 0 }];
  const moves = beasts.map((beast) => kinds.find((/** @type {{ id: string }} */ kind) => kind.id === beast.kind).move.kind);
  /** @type {BeastTurn[]} */
  const turns = [];
  let side = /** @type {0 | 1} */ (rng.chance(0.5) ? 0 : 1);
  while (turns.length < most && left[0] > 0 && left[1] > 0) {
    const foe = /** @type {0 | 1} */ (1 - side);
    const own = state[side];
    if (own.burn > 0) {
      left[side] = Math.max(0, left[side] - own.burn);
      own.burn = 0;
      if (left[side] === 0) break;
    }
    if (own.stunned) {
      own.stunned = false;
      side = foe;
      continue;
    }
    const swing = rng.float(1 - spread, 1 + spread);
    const special = rng.chance(beasts[side].chance);
    const kind = special ? moves[side] : 'hit';
    const blow = (special ? beasts[side].might : beasts[side].blow) * swing;
    let amount = Math.round(blow * (special && kind !== 'shield' ? move[kind] : 1));
    if (kind === 'heal') {
      amount = Math.min(beasts[side].hp - left[side], Math.round(beasts[side].hp * move.heal * beasts[side].force));
      left[side] += amount;
    } else {
      if (state[foe].shield) {
        amount = Math.round((amount * move.shield) / beasts[foe].force);
        state[foe].shield = false;
      }
      amount = Math.min(left[foe], amount);
      left[foe] -= amount;
      if (kind === 'stun') state[foe].stunned = true;
      if (kind === 'burn') state[foe].burn = Math.round(blow * (move.burn - 1));
      if (kind === 'shield') own.shield = true;
    }
    turns.push({ side, act: kind, amount, left: [left[0], left[1]] });
    side = foe;
  }
  const part = left.map((hp, index) => hp / beasts[index].hp);
  return { winner: part[0] === part[1] ? (rng.chance(0.5) ? 0 : 1) : part[0] > part[1] ? 0 : 1, turns };
}
