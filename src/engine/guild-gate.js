// @ts-check
// The Brama Wypraw as a week of bosses (data/guilds.json `gate`;
// src/server/guild-gate.js; DECISIONS.md, "Brama Wypraw: tydzień bossów"),
// in place of the Wyprawa Gildii's route of minutes (guild-expedition.js)
// where GUILD_GATE is on. The author, 22.12.2026: „Powinien być solidny
// rework i podział na dni, że każdego dnia trzeba działać i jak uda się
// wszystkie bossy dzień po dniu w tygodniu pokonać to na końcu tygodnia
// jest jeden główny boss tygodnia”.
//
// Monday to Saturday each bring a boss at midnight, six different elites of
// the whole game, and Sunday the boss of the week, a champion, to a guild
// that beat all six. A boss not beaten on its day waits for the rest of the
// week (`missedWaits`), or leaves and closes the way to the boss of the
// week. Every member fights it at its own level, as the Postrach
// Krainy, and what the bar loses is the damage against the usual damage of
// that level (`typical`), so an attack of a member far below the others'
// levels weighs as much as theirs.
//
// The bar's length comes from the members themselves: as a boss comes, the
// server fights it once with each member who was in the game in the last
// `activeDays` days (gateMeasure), and the bar takes the day's `attacks` of
// each of them. No table of levels tells how hard a real character hits:
// at one level the best one hits it 3 to 25 times as hard as the least. The
// attacks are as many as about two of three of those members make in a day,
// for the boss of the week three of four, so a boss falls only when most of
// them attack it (the author, 23.12.2026: „trzeba tak ustawić żeby było po
// co bić”; tools/guild-gate-sim.mjs --needed, --most).
// Pure: the time, the members and the seeds are the server's.

import { addCounts, stackKey } from './crafting.js';
import { guildBeastFight } from './guild-beast.js';
import { strikeHpGrowth } from './guild-strike.js';
import { landMaterial } from './hunt.js';
import { randomItem } from './items.js';
import { lateRewards } from './progression.js';
import { emptyRewardGoods, rewardGoods } from './reward-goods.js';
import { createRng, shuffled } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ monsterId: string, areaId: string }} GateBoss */
/** @typedef {{ fromLevel: number, rarities: Record<string, number> }} RarityStep Weights of the rarities from a level on. */
/** @typedef {{ attacks: number, gold: { base: number, perLevel: number }, pieces?: number, fine?: number, itemChance: number, goods?: number, goodsChance?: number }} GateTuning A boss of data/guilds.json `gate.days`, or `gate.week`. */
/** @typedef {'out' | 'ahead' | 'today' | 'late' | 'fallen' | 'lost' | 'shut'} GateState */
/** @typedef {{ character: Record<string, any>, equipped: Record<string, any>[], name: string }} Fighter */

/**
 * @param {Content} content
 * @returns {{ attacksPerDay: number, activeDays: number, missedWaits: boolean, days: GateTuning[], week: GateTuning, strength: { floor: number, above: number, kept: number }, typical: [number, number][], items: { day: RarityStep[], week: RarityStep[] }, fine: RarityStep[] }}
 */
const rules = (content) => content.guilds.gate;

// How many bosses a week has: one a day and the boss of the week, the last.
/** @param {Content} content */
export const gateStages = (content) => rules(content).days.length + 1;

/**
 * @param {number} stage
 * @param {Content} content
 */
export const gateWeekly = (stage, content) => stage === gateStages(content);

/**
 * @param {number} stage
 * @param {Content} content
 * @returns {GateTuning}
 */
export const gateTuning = (stage, content) => rules(content).days[stage - 1] ?? rules(content).week;

// The stage a boss is written down under beside the route's guardians (1 to
// 7) of the same week: 11 to 17.
export const GATE_STAGE = 10;

// The bosses of a week (`seed`, the server's "<guild>:<week>"): the days'
// different elites, then a champion, each in one of its places (whose land's
// trait and creatures count). None of `avoid` (the week before's) while
// there are others, so two weeks in a row never look alike.
/**
 * @param {{ seed: unknown, avoid?: string[] }} week
 * @param {Content} content
 * @returns {GateBoss[]}
 */
export function gateBosses({ seed, avoid = [] }, content) {
  const rng = createRng(`${seed}:gate`);
  const past = new Set(avoid);
  /** @param {'elite' | 'champion'} kind */
  const drawn = (kind) => {
    /** @type {Map<string, string[]>} */
    const places = new Map();
    for (const area of content.areas) if (area[kind]) places.set(area[kind], [...(places.get(area[kind]) ?? []), area.id]);
    const ids = shuffled([...places.keys()], rng);
    return [...ids.filter((id) => !past.has(id)), ...ids.filter((id) => past.has(id))].map((monsterId) => ({ monsterId, areaId: rng.pick(places.get(monsterId) ?? []) }));
  };
  return [...drawn('elite').slice(0, rules(content).days.length), ...drawn('champion').slice(0, 1)];
}

// The usual damage of one attack of a realistic character of `level`
// (`typical`, measured by tools/guild-gate-sim.mjs): on the line between the
// measured levels, below the first as at the first, above the last in
// proportion to the level.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function gateTypical(level, content) {
  const points = rules(content).typical;
  const [firstLevel, firstDamage] = points[0];
  if (level <= firstLevel) return firstDamage;
  const [lastLevel, lastDamage] = points[points.length - 1];
  if (level >= lastLevel) return (lastDamage * level) / lastLevel;
  const next = points.findIndex(([at]) => at >= level);
  const [fromLevel, fromDamage] = points[next - 1];
  const [toLevel, toDamage] = points[next];
  return fromDamage + ((toDamage - fromDamage) * (level - fromLevel)) / (toLevel - fromLevel);
}

// One attack: a fight with the boss at the character's own level, as an
// attack on the Bestia (guildBeastFight), the bar (`hp` of `maxHp`, at the
// guild's `level`) turned into HP at the character's. The damage it gives
// is what the bar loses, all of it when the boss fell.
/**
 * @param {Fighter & { boss: GateBoss & { level: number, hp: number, maxHp: number }, seed: unknown, trophies?: Record<string, any>, power?: number }} attack
 * @param {Content} content
 */
export function gateFight({ character, equipped, name, boss, seed, trophies = {}, power = 1 }, content) {
  const scale = gateTypical(character.level, content) / gateTypical(boss.level, content);
  const own = (/** @type {number} */ hp) => Math.max(1, Math.round(hp * scale));
  const beast = { monsterId: boss.monsterId, areaId: boss.areaId, level: character.level, hp: own(boss.hp), maxHp: own(boss.maxHp) };
  const fight = guildBeastFight({ character, equipped, name, beast, seed, trophies, power }, content);
  return { ...fight, damage: fight.fallen ? boss.hp : Math.min(boss.hp, Math.round(fight.damage / scale)) };
}

// How hard a member hits the boss, against the usual damage of its level
// (1: as a realistic character): one plain attack on it with HP to spare.
// Two such attacks differ by about 6%.
/**
 * @param {Fighter & { boss: GateBoss, seed: unknown }} member
 * @param {Content} content
 * @returns {number}
 */
export function gateMeasure({ character, equipped, name, boss, seed }, content) {
  const beast = { ...boss, level: character.level, hp: 1e12, maxHp: 1e12 };
  return guildBeastFight({ character, equipped, name, beast, seed }, content).damage / gateTypical(character.level, content);
}

// What a member's measured strength counts for in the bar: at least `floor`
// (less than the least equipped character of its level has) and `kept` of
// the average of its last ones (`before`), so taking the gear off for the
// boss's coming does not make it weak; and only `above` of what it hits
// harder than usual, so a guild of strong characters has it a little easier.
/**
 * @param {number} measured
 * @param {number[]} before
 * @param {Content} content
 * @returns {number}
 */
export function gateStrength(measured, before, content) {
  const { floor, above, kept } = rules(content).strength;
  const past = before.length > 0 ? before.reduce((sum, one) => sum + one, 0) / before.length : 0;
  const strength = Math.max(measured, kept * past, floor);
  return Math.min(1, strength) + above * Math.max(0, strength - 1);
}

// The bar of the boss of `stage` for the members counted (`strengths`,
// gateStrength) at the guild's `level`: the stage's attacks of each, times
// strikeHpGrowth, as the classes of the day and the podcięcia hit harder.
/**
 * @param {{ stage: number, level: number, strengths: number[] }} boss
 * @param {Content} content
 * @returns {number}
 */
export function gateMaxHp({ stage, level, strengths }, content) {
  const sum = strengths.reduce((total, one) => total + one, 0);
  return Math.max(1, Math.round(gateTuning(stage, content).attacks * sum * gateTypical(level, content) * strikeHpGrowth(content)));
}

// Where each boss of the week stands on the day `day` (0 Monday to 6
// Sunday), with the stages that fell: "ahead" (its day has not come),
// "today", "late" (missed, still to beat), "lost" (missed for good, where a
// missed boss closes the way) and "fallen"; the boss of the week "today"
// once its day has come and all the others fell, and "shut" when they did
// not and no longer can. In the week the bosses first come to the game
// (`starts`, the day they come on) the days before are "out": neither
// missed nor beaten, and nothing waits for them; on a Sunday that is the
// whole week, the boss of the week too.
/**
 * @param {{ day: number, fallen: Iterable<number>, starts?: number }} week
 * @param {Content} content
 * @returns {GateState[]}
 */
export function gateStates({ day, fallen, starts = 0 }, content) {
  const down = new Set(fallen);
  const { days, missedWaits } = rules(content);
  /** @type {GateState[]} */
  const states = days.map((_, index) => {
    if (index < starts) return 'out';
    if (down.has(index + 1)) return 'fallen';
    if (index > day) return 'ahead';
    if (index === day) return 'today';
    return missedWaits ? 'late' : 'lost';
  });
  const all = states.every((state) => state === 'fallen' || state === 'out');
  const last = days.length + 1;
  states.push(starts >= days.length ? 'out' : down.has(last) ? 'fallen' : states.includes('lost') ? 'shut' : day >= days.length && all ? 'today' : 'ahead');
  return states;
}

// The weights of the rarities at `level`: of the last step it has reached.
/**
 * @param {RarityStep[]} steps
 * @param {number} level
 * @returns {Record<string, number>}
 */
export const gateRarities = (steps, level) => (steps.findLast((step) => step.fromLevel <= level) ?? steps[0]).rarities;

// The plain numbers of a boss's chest for a character: its gold, how many
// pieces of materials (`pieces` of the boss's land, `fine` of the better
// ones), the chance of an item and the chance of a few supplies. The same
// for every member of the guild as the boss fell, whether or not it
// attacked (the author, 23.12.2026: „niech każdy dostaje wszystko”).
/**
 * @param {{ stage: number, level: number, classLevel: number }} chest
 * @param {Content} content
 */
export function gateChestPlan({ stage, level, classLevel }, content) {
  const tuning = gateTuning(stage, content);
  return {
    gold: Math.round((tuning.gold.base + tuning.gold.perLevel * level) * lateRewards(classLevel, content)),
    pieces: tuning.pieces ?? 0,
    fine: tuning.fine ?? 0,
    itemChance: tuning.itemChance,
    goods: tuning.goods ?? 0,
    goodsChance: tuning.goodsChance ?? 0,
  };
}

// The materials of a chest: `pieces` of the boss's land and `fine` of the
// better ones (the Mapa za Bramą's too, guild-map.js).
/**
 * @param {{ pieces: number, fine: number }} counts
 * @param {{ level: number, regionId: string }} place
 * @param {ReturnType<typeof createRng>} rng
 * @param {Content} content
 */
export function drawnPieces({ pieces, fine }, { level, regionId }, rng, content) {
  /** @type {Record<string, number>} */
  let materials = {};
  for (let piece = 0; piece < pieces; piece++) {
    const key = landMaterial(regionId, level, rng, content);
    if (key) materials = addCounts(materials, { [key]: 1 });
  }
  const weights = Object.entries(gateRarities(rules(content).fine, level));
  for (let piece = 0; piece < fine; piece++) materials = addCounts(materials, { [stackKey(content.materials[0].id, rng.weighted(weights, ([, weight]) => weight)[0])]: 1 });
  return materials;
}

// What a chest opened before 0.8.64 without an attack on its boss still
// lacks (GATE_HALVES_SQL, src/server/guild-gate.js): the gold and the pieces
// less the half it gave then, the odd one of each included, at the
// character's level now; no item and no supplies, as the author chose. Of
// no use from 4 January 2027 on, as the halves on the server.
/**
 * @param {{ stage: number, level: number, classLevel: number, boss: GateBoss, seed: unknown }} chest
 * @param {Content} content
 * @returns {ReturnType<typeof gateChest>}
 */
export function gateOtherHalf({ stage, level, classLevel, boss, seed }, content) {
  const { gold, pieces, fine } = gateChestPlan({ stage, level, classLevel }, content);
  const rest = (/** @type {number} */ whole) => Math.floor(whole / 2);
  const { regionId } = content.areasById[boss.areaId];
  return { gold: rest(gold), materials: drawnPieces({ pieces: rest(pieces), fine: rest(fine) }, { level, regionId }, createRng(`${seed}:half`), content), item: null, goods: emptyRewardGoods() };
}

// The chest of a fallen boss for a character as it is (gateChestPlan): the
// gold; the pieces of its boss's land, as that land's fights leave them
// (landMaterial); the better pieces by the weights of `fine`; an item of its
// class it can wear, at its level, of the rarities of `items.day` or
// `items.week`, favouring its empty slots; and the supplies. The same seed,
// the same chest.
/**
 * @param {{ stage: number, level: number, classId: string, classLevel: number, wornSlots?: string[], boss: GateBoss, seed: unknown }} chest
 * @param {Content} content
 * @returns {{ gold: number, materials: Record<string, number>, item: Record<string, any> | null, goods: import('./reward-goods.js').RewardGoods }}
 */
export function gateChest({ stage, level, classId, classLevel, wornSlots = [], boss, seed }, content) {
  const plan = gateChestPlan({ stage, level, classLevel }, content);
  const { items } = rules(content);
  const rng = createRng(`${seed}:chest`);
  const area = content.areasById[boss.areaId];
  const roll = (/** @type {RarityStep[]} */ steps) => rng.weighted(Object.entries(gateRarities(steps, level)), ([, weight]) => weight)[0];
  const item = rng.chance(plan.itemChance)
    ? randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId: roll(gateWeekly(stage, content) ? items.week : items.day), filled: new Set(wornSlots), area }))
    : null;
  return {
    gold: plan.gold,
    materials: drawnPieces(plan, { level, regionId: area.regionId }, rng, content),
    item,
    goods: rng.chance(plan.goodsChance) ? rewardGoods({ level, pieces: plan.goods, seed: `${seed}:chest` }, content) : emptyRewardGoods(),
  };
}

// The guilds' data (guilds.json) with the words of the other parts that
// speak of the Brama (`gate.words`: the Sława's, the rally's…) in place of
// those about the Wyprawa Gildii's route.
/** @param {Record<string, any>} guilds @returns {Record<string, any>} */
export const withGateWords = (guilds) => withGuildWords(guilds, guilds.gate.words);

// The guilds' data where the Leże Bestii has the bosses (GUILD_DEN): the
// same, and over them the words of `den.words`, the bosses' own among them.
/** @param {Record<string, any>} guilds @returns {Record<string, any>} */
export const withDenWords = (guilds) => withGuildWords(withGateWords(guilds), guilds.den.words);

// The guilds' data where the Brama has the Mapa za Bramą (GUILD_MAP): the
// Leże's, and over them the words of `map.words`.
/** @param {Record<string, any>} guilds @returns {Record<string, any>} */
export const withMapWords = (guilds) => withGuildWords(withDenWords(guilds), guilds.map.words);

// The guilds' data with `words` laid over it: each a text by its path, a
// list's part by its number or its id ("board.places.gate.line").
/**
 * @param {Record<string, any>} guilds
 * @param {Record<string, string>} words
 * @returns {Record<string, any>}
 */
export function withGuildWords(guilds, words) {
  /**
   * @param {any} value
   * @param {string[]} path
   * @param {string} text
   * @returns {any}
   */
  const put = (value, [key, ...rest], text) => {
    if (key === undefined) return text;
    if (!Array.isArray(value)) return { ...value, [key]: put(value[key], rest, text) };
    return value.map((one, index) => (String(index) === key || one?.id === key ? put(one, rest, text) : one));
  };
  return Object.entries(words).reduce((data, [path, text]) => put(data, path.split('.'), text), guilds);
}
