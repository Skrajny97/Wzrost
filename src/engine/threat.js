// @ts-check
// Threat level shown before an exploration, from the inner region, its length,
// current HP and the party. Sample fights against every kind of encounter of
// the inner region (regular, demanding, the elite and, where it lives, the
// champion) show how much HP each kind
// costs. They use the same combatant as the exploration itself (stats,
// equipment, and later skills and companions), so the rating follows the whole
// character, not its level alone. The chance of fainting then follows from how
// likely each HP level is before every next fight, with the odds of each kind
// for that length and the rest after each won fight, as in a real
// exploration. HP is counted in steps of 4% of the maximum. Healing potions
// taken along (potions.js) count too: one a fight, drunk when HP falls below
// the player's mark. Speed potions only make the fights easier, so the
// estimate leaves them out and stays on the safe side. The sample fights
// start with full mana, though on the way the mana goes on from fight to
// fight (1220 B), and the companions' HP goes from fight to fight as the
// character's and some of them fall, after which the creatures turn on the
// character: so the sample fights alone are far too low (19.11.2026: a
// realistic player of level 100 with two companions was shown 1.8% where
// one 4-hour exploration in five ended in a faint; 2.12.2026: typical
// characters of levels 16–28 alone were shown 43% for 4 hours where 50%
// fainted, one of them 2% where 15% did). So every build also goes on
// explorations of 1, 2 and 4 hours (THREAT_TRIP_MINUTES), fight after fight
// as simulateHunt fights them, everyone's HP carried on and the fallen out,
// the character's mana too, with the potions taken along (tripFaints): the
// share of them fainted within each number of fights is the chance for an
// exploration of that many fights at that pace, and the sample fights'
// recursion only moves it by what changes from there to the exploration
// asked for (its own pace, the HP it starts with, the elite and the
// champion sought or avoided). Until 2.12.2026 only a build with companions
// or a Drużyna's echoes went on them (the author's 1429 B: alone too).
// A Drużyna's trip counts the whole party as it would go (gracz (poz. 95),
// 24.11.2026: „żeby system przeliczał ryzyko wyprawy dla drużyny razem z
// innymi graczami w drużynie”): the other players (`partners`) fight beside
// the character in every sample fight and every trip of tripFaints, with
// the HP they set out with, their own healing and mana potions and their
// mana, and, as on a trip, rest after each won fight and fight on after a
// fall; the creatures grow for them as on the trip (exploreStrength's
// players, by the highest class level among them), and the trip goes
// without companions.

import { exploreStrength, fightingClassLevel, playerCombatant } from './combatant.js';
import { simulateFight } from './combat.js';
import { companionCombatant } from './companions.js';
import {
  championEncounter,
  eliteEncounter,
  encounterCombatants,
  encountersFor,
  explorationPace,
  regularEncounter,
  restedMana,
  rollEncounter,
  toughEncountersFor,
  withRareOdds,
} from './hunt.js';
import { carryLimit, fightPotions } from './potions.js';
import { createRng, rngOf, shuffled } from './rng.js';
import { durationsUpTo } from './unlocks.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/**
 * @typedef {{ seed: string, build: (rng: Rng) => any, weight: number, times: number, counts: number[], fought: number }} SampleKind
 *   One kind of encounter and its sample fights.
 */
/**
 * @typedef {{ minutes: number, by: number[], count: number, paths: string[], faints: boolean[] }} ThreatTrips
 *   Explorations of `minutes` (tripFaints): `by[n]`, the
 *   share of the `count` of them fainted within their first n fights; each
 *   one's kinds of encounter (`paths`) and whether it ended in a faint.
 */
/**
 * @typedef {{ maxHp: number, recovery: number, potionBonus?: number, regular: number[], tough: number[] | null, elite: number[], champion: number[] | null, safe: boolean, trips?: ThreatTrips[] | null }} ThreatSamples
 *   The sample fights of a build, mixed by kind (threatSamples), and its
 *   explorations of each THREAT_TRIP_MINUTES (tripFaints).
 */
/**
 * @typedef {{ character: Record<string, any>, equipped: Record<string, any>[], name?: string, hpShare?: number, potions?: Record<string, number>, healBelow?: number }} Partner
 *   Another player of a Drużyna's trip, as it would set out: its character,
 *   its gear, its HP as a share of its most (full without one), and the
 *   healing and mana potions it takes along, with its healing mark.
 */
/**
 * @typedef {{ count: number, amount: number, below: number, amounts?: number[], potions?: Record<string, number> }} Healing
 *   The healing potions taken along: how many, their strengths (strongest
 *   first) and the mark below which one is drunk; `potions` by id, the
 *   mana potions taken along too, for the explorations of tripFaints.
 */
/**
 * @typedef {{ character: Record<string, any>, equipped: Record<string, any>[], hp: number, areaId: string, avoidRare?: boolean, seekRare?: boolean,
 *   catchUp?: any, healing?: Healing | null, hard?: boolean | 'hell', longest?: number }} ThreatInput
 *   `longest`: the longest exploration to estimate, in minutes, by default
 *   the game's longest (balance.hunt.maxMinutes); the server asks for the
 *   character's own (longestHunt), as the Walka screen offers no other.
 */

// Sample fights of each group of encounters (the regular ones, the
// demanding ones, the elite, the champion), shared among its encounters by
// how often each comes, at least MIN_FIGHTS each, the same number whatever
// the fights' outcome: before 2.12.2026 a kind whose fights were in doubt
// (one lost, or one that cost 60% of the HP) took more of them, so a
// stronger blow that settled one fight could take them away and move the
// rating by a whole level (a moderator (poz. 253): „raz mam umiarkowany a
// raz wysoki a skład taki sam”).
/** @type {Record<string, number>} */
const SAMPLE_FIGHTS = { regular: 36, tough: 18, elite: 8, champion: 8 };
const MIN_FIGHTS = 3;
const STEPS = 25;
const LOST = STEPS + 1;
export const THREAT_LEVELS = ['low', 'moderate', 'high', 'very-high'];
// Highest chance of fainting for "low", "moderate" and "high"; the Walka
// screen places its gauge's marker by them (1579).
export const THREAT_LIMITS = [0.01, 0.05, 0.15];
// Explorations every build goes on (tripFaints): of each length of
// THREAT_TRIP_MINUTES (the first and those up to the longest asked for),
// THREAT_TRIPS of them. Each length asked for takes the longest of them it
// reaches (the shorter ones the first), whose pace is nearest its own; with
// 100 a chance of one in five comes out within about four points, one in
// twenty within two. Explorations of up to 8 hours (#335, 15.12.2026) take
// the 4-hour ones for their first 10 fights and the sample fights'
// recursion for the 2 more: on typical characters within about a point of
// 8-hour ones of their own (a mage of level 26 alone in the Omszałe Głazy:
// 33.7% for 35.0%), which would make every estimate take half as long
// again. The server asks only for the lengths the character may go on
// (hunts.js), as a longer one is never shown and would only cost time.
export const THREAT_TRIPS = 100;
export const THREAT_TRIP_MINUTES = [60, 120, 240];
// The numbers rollEncounter draws for one fight at most: the champion, the
// elite, a demanding encounter, which encounter, the creatures' level.
const ENCOUNTER_DRAWS = 5;
// The explorations' numbers, in the order of their strata (tripFaints).
const STRATA = Array.from({ length: THREAT_TRIPS }, (_, trip) => trip);

// One kind of encounter: how many of its `times` sample fights cost each
// amount of HP, in steps, and how many were lost (the last bin). Each fight
// draws from its own seed, `seed` and its number (common random numbers):
// the same fight of every build meets the same creatures at the same level
// and rolls the same, so a change of the build changes only the fights it
// really changes, and the rating moves with it a little, not all at once.
// Before 2.12.2026 all the fights drew from one sequence seeded with the
// character's level, so a level, an item, a potion or an ally's echo that
// changed one fight changed every fight after it, and the rating jumped as
// if drawn anew (the author, 2.12.2026: „zmienia się jak szalone”).
/**
 * @param {string} seed
 * @param {(rng: Rng) => any} build
 * @param {number} weight
 * @param {number} times
 * @returns {SampleKind}
 */
const sampleKind = (seed, build, weight, times) => ({ seed, build, weight, times, counts: new Array(LOST + 1).fill(0), fought: 0 });

// A fight that drags on ends the exploration without fainting, so it is left out.
/**
 * @param {SampleKind} kind
 * @param {Record<string, any>} player
 * @param {Content} content
 * @param {Record<string, any>} area
 * @param {Record<string, any>[]} [mates] The other players of a Drużyna's trip first, then the companions.
 * @param {number[]} [strength]
 * @param {number} [classLevel] Of those who fight, for the myth game (monsterCombatant).
 * @param {number} [players] The Drużyna's players who fight, 1 alone (partyStrength).
 */
function fightSamples(kind, player, content, area, mates = [], strength = [1, 1], classLevel = 0, players = 1) {
  for (let i = 0; i < kind.times; i++) {
    const rng = createRng(`${kind.seed}:${i}`);
    const fight = simulateFight({ allies: [{ ...player }, ...mates.map((mate) => ({ ...mate }))], enemies: encounterCombatants(kind.build(rng), content, { strength, classLevel, players }), rng, content, trait: area.trait });
    if (fight.won === null) continue;
    kind.fought += 1;
    if (!fight.won) {
      kind.counts[LOST] += 1;
      continue;
    }
    // The player always fights.
    const left = /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === player.id)).hp;
    kind.counts[Math.round(((player.maxHp - left) / player.maxHp) * STEPS)] += 1;
  }
}

// Weighted mix of the kinds' shares of fights, by HP lost in steps.
/**
 * @param {SampleKind[]} kinds
 * @returns {number[]}
 */
function mix(kinds) {
  const total = kinds.reduce((sum, kind) => sum + kind.weight, 0);
  /** @type {number[]} */
  const shares = new Array(LOST + 1).fill(0);
  for (const kind of kinds) {
    if (kind.fought === 0) continue;
    for (let steps = 0; steps <= LOST; steps++) shares[steps] += (kind.counts[steps] / kind.fought) * (kind.weight / total);
  }
  return shares;
}

// Explorations of `minutes` (THREAT_TRIPS of them) from full HP and mana,
// each fight as simulateHunt fights it: the encounter drawn by its odds
// (rollEncounter), the character with the potions it took along (one of a
// kind a fight: healing below its mark, mana when short of it) and the
// mana the last fight left it (1220 B), and every companion still standing
// with the HP the last fight left it and full mana; a lost fight ends it
// in a faint (a retreat from the elite or the champion of a safe place), a
// drawn one in a return, and after each won fight everyone standing rests
// as on the way, the character's mana too (restedMana). Returns
// the share fainted within each number of fights, and each exploration's
// kinds of encounter in order (`paths`: c champion, e elite, t demanding, r
// regular) with whether it ended in a faint (`faints`), so other odds of
// those kinds weigh the same explorations (tripShare).
// Each fight draws from its own seed, the place's, the exploration's and the
// fight's number (common random numbers, as the sample fights: sampleKind),
// the same for every build and every length, so a change that turns one
// fight turns only that one. Its encounter comes in strata: each number
// rollEncounter draws for it comes, over the THREAT_TRIPS explorations, once
// from each of THREAT_TRIPS equal parts of its range, the parts shuffled for
// each fight and number by the place's seed. So the explorations meet the
// elite, the champion, the demanding encounters and each level about as
// often as the odds say, not as 100 draws happen to fall: drawn so, and the
// same for every build of the place, they would make the estimate of the
// whole place too high or too low (2.12.2026, explorations of 4 hours of ten
// builds with two echoes at level 253: from one set of draws to another
// their mean chance varied by 2.3 points (standard deviation), 1.7 with the
// strata; one build's by 2.9, about as before).
/**
 * @param {{ minutes: number, character: Record<string, any>, area: Record<string, any>, player: Record<string, any>, mates: Record<string, any>[], partners?: { unit: Record<string, any>, hpShare: number, potions: Record<string, number>, healBelow: number }[], strength: [number, number], classLevel: number, players?: number, potions: Record<string, number>, healBelow: number }} trip
 * @param {Content} content
 * @returns {ThreatTrips}
 */
function tripFaints({ minutes, character, area, player, mates, partners = [], strength, classLevel, players = 1, potions, healBelow }, content) {
  const pace = explorationPace(minutes, content, character.level);
  const fainted = new Array(pace.fights + 1).fill(0);
  /** @type {string[]} */
  const paths = [];
  /** @type {boolean[]} */
  const faints = [];
  /** @param {Record<string, any>} unit @param {number} hp */
  const rested = (unit, hp) => hp + Math.round((unit.maxHp - hp) * Math.min(1, unit.recovery + pace.restBonus));
  // The other players' potions for a trip of these minutes: of each at most
  // one a fight (carryLimit), as a member takes them along (parties.js).
  const carried = partners.map((one) =>
    Object.fromEntries(
      Object.entries(one.potions)
        .filter(([id, count]) => content.potionsById[id] && count > 0)
        .map(([id, count]) => [id, Math.min(count, carryLimit(content.potionsById[id], pace.fights))]),
    ),
  );
  const strata = Array.from({ length: pace.fights }, (_, fight) =>
    Array.from({ length: ENCOUNTER_DRAWS }, (_, draw) => shuffled(STRATA, createRng(`threat-strata:${area.id}:${fight}:${draw}`))),
  );
  for (let trip = 0; trip < THREAT_TRIPS; trip++) {
    let hp = player.maxHp;
    const mateHp = mates.map((mate) => mate.maxHp);
    // The other players of a Drużyna's trip: the HP each sets out with,
    // its mana (full: null) and its potions, as the character's.
    const partnerHp = partners.map((one) => Math.max(1, Math.round(one.unit.maxHp * one.hpShare)));
    /** @type {(number | null)[]} */
    const partnerMana = partners.map(() => null);
    const partnerLeft = carried.map((kept) => ({ ...kept }));
    // The character's mana, full as it sets out (null), then what each
    // fight leaves it.
    /** @type {number | null} */
    let mana = null;
    /** @type {Record<string, number>} */
    const left = { ...potions };
    let path = '';
    let faint = false;
    for (let fight = 0; fight < pace.fights; fight++) {
      const rng = createRng(`threat-trips:${area.id}:${trip}:${fight}`);
      const draws = strata[fight].map((order) => (order[trip] + rng.next()) / THREAT_TRIPS);
      let drawn = 0;
      const encounterRng = rngOf(() => (drawn < draws.length ? draws[drawn++] : rng.next()));
      const encounter = /** @type {Record<string, any>} */ (rollEncounter(area, encounterRng, content, character.level, pace));
      path += encounter.champion ? 'c' : encounter.elite ? 'e' : encounter.tough ? 't' : 'r';
      const kit = fightPotions(left, healBelow, content);
      const allies = [{ ...player, hp, ...(mana !== null && { mana }), ...(Object.keys(kit).length > 0 && { potions: kit }) }];
      partners.forEach((one, index) => {
        const own = fightPotions(partnerLeft[index], one.healBelow, content);
        const partnerManaNow = partnerMana[index];
        allies.push({ ...one.unit, hp: partnerHp[index], ...(partnerManaNow !== null && { mana: partnerManaNow }), ...(Object.keys(own).length > 0 && { potions: own }) });
      });
      mates.forEach((mate, index) => {
        if (mateHp[index] > 0) allies.push({ ...mate, hp: mateHp[index] });
      });
      const result = simulateFight({ allies, enemies: encounterCombatants(encounter, content, { strength, classLevel, players }), rng, content, trait: area.trait });
      // A potion drunk is the one player's that drank it (combat.js:
      // `drinkers`), the character's when no other player carries it.
      result.drunk.forEach((/** @type {string} */ id, /** @type {number} */ index) => {
        const drinker = partners.findIndex((one) => one.unit.id === result.drinkers?.[index]);
        const from = drinker >= 0 ? partnerLeft[drinker] : left;
        from[id] = (from[id] ?? 0) - 1;
      });
      if (result.won === null) break;
      if (result.won === false) {
        faint = !((encounter.elite || encounter.champion) && area.safe);
        if (faint) fainted[fight + 1] += 1;
        break;
      }
      /** @param {string} id */
      const after = (id) => /** @type {{ hp: number } | undefined} */ (result.units.find((/** @type {{ id: string }} */ unit) => unit.id === id))?.hp ?? 0;
      hp = rested(player, after(player.id));
      const manaLeft = /** @type {{ mana?: number } | undefined} */ (result.units.find((/** @type {{ id: string }} */ unit) => unit.id === player.id))?.mana;
      mana = restedMana(manaLeft ?? mana, player.maxMana ?? 0, content, area.trait);
      // The other players rest as the character does, and one that fell
      // fights on (simulateHunt).
      partners.forEach((one, index) => {
        partnerHp[index] = rested(one.unit, after(one.unit.id));
        const own = /** @type {{ mana?: number } | undefined} */ (result.units.find((/** @type {{ id: string }} */ unit) => unit.id === one.unit.id))?.mana;
        partnerMana[index] = restedMana(own ?? partnerMana[index], one.unit.maxMana ?? 0, content, area.trait);
      });
      mates.forEach((mate, index) => {
        if (mateHp[index] > 0) mateHp[index] = after(mate.id) > 0 ? rested(mate, after(mate.id)) : 0;
      });
    }
    paths.push(path);
    faints.push(faint);
  }
  const by = new Array(pace.fights + 1).fill(0);
  for (let fights = 1; fights <= pace.fights; fights++) by[fights] = by[fights - 1] + fainted[fights] / THREAT_TRIPS;
  return { minutes, by, count: THREAT_TRIPS, paths, faints };
}

// The odds of each kind of encounter of a fight at `pace` (rollEncounter):
// the champion first where the place has one, then the elite, then a
// demanding encounter where the place has them, else a regular one.
/**
 * @param {Record<string, any>} pace
 * @param {boolean} champion
 * @param {boolean} tough
 * @returns {Record<string, number>}
 */
const kindOdds = (pace, champion, tough) => {
  const c = champion ? pace.championChance : 0;
  const e = (1 - c) * pace.eliteChance;
  const t = (1 - c - e) * (tough ? pace.toughChance : 0);
  return { c, e, t, r: 1 - c - e - t };
};

// The share of the explorations `went` fainted within `fights` fights, had
// their encounters come by the odds of `pace` instead of their own
// (`ownPace`): each exploration weighed by how much likelier its kinds of
// encounter are so, the weights summing to one; null when no exploration
// could have gone so (an elite met by all, with the elite avoided).
/**
 * @param {ThreatTrips} went
 * @param {number} fights
 * @param {Record<string, any>} pace
 * @param {Record<string, any>} ownPace
 * @param {boolean} champion
 * @param {boolean} tough
 * @returns {number | null}
 */
function tripShare(went, fights, pace, ownPace, champion, tough) {
  const wanted = kindOdds(pace, champion, tough);
  const had = kindOdds(ownPace, champion, tough);
  let total = 0;
  let fainted = 0;
  went.paths.forEach((path, index) => {
    let weight = 1;
    for (let fight = 0; fight < Math.min(fights, path.length); fight++) weight *= wanted[path[fight]] / had[path[fight]];
    total += weight;
    if (went.faints[index] && path.length <= fights) fainted += weight;
  });
  return total > 0 ? fainted / total : null;
}

// The expensive part: sample fights for the character's current build, with
// its companions (companions.js) at full HP beside it, and its explorations
// (tripFaints), alone too since 1429 B, with the healing and mana potions
// taken along (`healing.potions`, by id: only those go along, as on the
// way). It does not depend on HP or the length, so the server can keep it
// until the build or those potions change.
// `hard`: against the stronger creatures of a Trudna wyprawa (true, 629 A)
// or of a Piekielna ('hell'; exploreStrength in combatant.js).
// `partners`: the other players of a Drużyna's trip, as it would set out
// (gracz (poz. 95), 24.11.2026; parties.js: threatCrew): they fight beside
// the character in the sample fights, with their potions, and in its
// explorations of tripFaints with the HP they set out with, and the
// creatures grow for all of them; a trip takes no companions. Before, the
// threat with "Z drużyną" was the character's alone (926 B).
/**
 * @param {{ character: Record<string, any>, equipped: Record<string, any>[], areaId: string, companions?: Record<string, any>[], partners?: Partner[], hard?: boolean | 'hell', healing?: Healing | null, longest?: number }} build
 * @param {Content} content
 * @returns {ThreatSamples}
 */
export function threatSamples({ character, equipped, areaId, companions = [], partners = [], hard = false, healing = null, longest = undefined }, content) {
  const area = content.areasById[areaId];
  const player = playerCombatant(/** @type {any} */ ({ character, equipped, name: 'próba', area }), content);
  // The other players, after the character as on a trip (simulateHunt's
  // `p` ids), each with its potions in the sample fights.
  const others = partners.map((one, index) => ({
    unit: playerCombatant(/** @type {any} */ ({ character: one.character, equipped: one.equipped, name: one.name ?? 'próba', area, id: `p${index + 1}` }), content),
    hpShare: Math.min(1, Math.max(0.01, one.hpShare ?? 1)),
    potions: one.potions ?? {},
    healBelow: one.healBelow ?? content.potionUse?.healBelow ?? 0,
  }));
  const companionsGoing = others.length > 0 ? [] : companions;
  const mates = [
    ...others.map((one) => {
      const kit = fightPotions(one.potions, one.healBelow, content);
      return { ...one.unit, ...(Object.keys(kit).length > 0 && { potions: kit }) };
    }),
    ...companionsGoing.map((companion, index) => companionCombatant(companion, /** @type {any} */ ({ area, id: `a${index + 1}`, level: character.level, classLevel: character.classLevel }), content)),
  ];
  // The creatures by the highest class level of those who fight and by the
  // Drużyna's players among them, as on the trip (simulateHunt).
  const classLevel = fightingClassLevel([character, ...partners.map((one) => one.character)]);
  const players = 1 + others.length;
  const strength = exploreStrength(area, character.level, content, hard, { classLevel, players });
  // Each encounter's fights seeded by the place, the group and its place in
  // the place's list (sampleKind), not by the character's level.
  /**
   * @param {'regular' | 'tough'} group
   * @param {Record<string, any>[]} all The place's encounters of the group.
   * @param {Record<string, any>[]} encounters Those met at the character's level.
   */
  const kinds = (group, all, encounters) => {
    const total = encounters.reduce((sum, encounter) => sum + encounter.weight, 0);
    return encounters.map((encounter) =>
      sampleKind(
        `threat:${area.id}:${group}:${all.indexOf(encounter)}`,
        (rng) => regularEncounter(encounter, area, rng, content, { tough: group === 'tough', characterLevel: character.level }),
        encounter.weight,
        Math.max(MIN_FIGHTS, Math.round((SAMPLE_FIGHTS[group] * encounter.weight) / total)),
      ),
    );
  };
  /** @type {Record<'regular' | 'tough' | 'elite' | 'champion', SampleKind[]>} */
  const groups = {
    regular: kinds('regular', area.encounters, encountersFor(area, character.level)),
    tough: kinds('tough', area.tough ?? [], toughEncountersFor(area, character.level)),
    elite: [sampleKind(`threat:${area.id}:elite`, () => eliteEncounter(area, content), 1, SAMPLE_FIGHTS.elite)],
    champion: area.champion ? [sampleKind(`threat:${area.id}:champion`, () => championEncounter(area, content), 1, SAMPLE_FIGHTS.champion)] : [],
  };
  for (const list of Object.values(groups)) for (const kind of list) fightSamples(kind, player, content, area, mates, strength, classLevel, players);
  const potions = healing?.potions ?? {};
  const healBelow = healing?.below ?? content.potionUse?.healBelow ?? 0;
  return {
    maxHp: player.maxHp,
    recovery: player.recovery,
    // Mądrość's share more of what a healing potion heals (balance.potionWisdom).
    potionBonus: player.potionBonus ?? 0,
    regular: mix(groups.regular),
    tough: groups.tough.length > 0 ? mix(groups.tough) : null,
    elite: mix(groups.elite),
    champion: groups.champion.length > 0 ? mix(groups.champion) : null,
    // Against the elite or the champion of a safe region running out of HP
    // is a retreat.
    safe: Boolean(area.safe),
    trips: THREAT_TRIP_MINUTES.filter((minutes, index) => index === 0 || minutes <= (longest ?? content.balance.hunt.maxMinutes)).map((minutes) =>
      tripFaints({ minutes, character, area, player, mates: mates.slice(others.length), partners: others, strength, classLevel, players, potions, healBelow }, content),
    ),
  };
}

// Chance of fainting for every exploration length, between 0 and 1.
// `healing`: the healing potions taken ({ count, amount, below }), at most
// one for each fight of a length; with `amounts` (strongest first) potions
// of several strengths, drunk the strongest first (959: a kind and the
// weaker ones that make up for it).
// With the explorations (samples.trips), each length takes the
// share of them that fainted within its number of fights, and the
// recursion below only says how much more or less often it ends so than
// those fights of the longest exploration from full HP: the chance of
// coming back is theirs times the recursion's for the length asked (its
// pace, HP and odds) over its own for those fights.
/**
 * @param {ThreatInput} input
 * @param {Content} content
 * @param {ThreatSamples | null} [samples]
 * @returns {Record<string, number>}
 */
export function faintChances({ character, equipped, hp, areaId, avoidRare = false, seekRare = false, catchUp = null, healing = null, hard = false, longest = undefined }, content, samples) {
  const { maxHp, recovery, potionBonus = 0, regular, tough, elite, champion, safe, trips = null } = samples ?? threatSamples({ character, equipped, areaId, hard, healing, longest }, content);
  const start = Math.round((Math.min(hp, maxHp) / maxHp) * STEPS);
  // A healing potion, in steps: what it heals, with the share more the
  // character's Mądrość gives (as combat.js drinks it), and the HP below
  // which it is drunk. The chances are kept for each number of potions left.
  const amounts = (healing ? (healing.amounts ?? Array.from({ length: healing.count }, () => healing.amount)) : []).map((amount) => Math.min(1, amount * (1 + potionBonus)));
  const mark = healing ? healing.below * STEPS : 0;
  /** @param {number} count */
  const layers = (count) => Array.from({ length: count + 1 }, () => new Float64Array(STEPS + 1));
  // Per length: the share of fights by HP lost, all kinds mixed by their odds,
  // and the chance that a fight begun with some HP ends in fainting.
  const shares = new Float64Array(LOST + 1);
  const faintFrom = new Float64Array(STEPS + 1);
  // The same with a potion at hand: a fight that would take up to its heal
  // more than the HP left is survived. One table for each strength.
  const strengths = [...new Set(amounts.map((amount) => Math.round(amount * STEPS)))];
  const faintWithPotion = new Map(strengths.map((steps) => [steps, new Float64Array(STEPS + 1)]));

  // The chance of fainting on an exploration of `pace`, begun at the HP step
  // `begin`.
  /**
   * @param {Record<string, any>} pace
   * @param {number} begin
   * @returns {number}
   */
  const recursion = (pace, begin) => {
    // HP after the rest that follows a won fight, for each HP left after it;
    // a longer exploration rests a little longer (restBonusByMinutes).
    const rest = Math.min(1, recovery + pace.restBonus);
    const rested = Array.from({ length: STEPS + 1 }, (_, left) => Math.round(left + (STEPS - left) * rest));
    // The champion is drawn first, then the elite (rollEncounter); a
    // character who avoids them meets neither, one who seeks them both more
    // often.
    const championShare = champion ? pace.championChance : 0;
    const eliteShare = (1 - championShare) * pace.eliteChance;
    const toughShare = tough ? pace.toughChance : 0;
    /** @type {number[]} */
    const losses = [];
    // The elite's and the champion's share of fights that cost `steps`.
    /** @param {number} steps */
    const rare = (steps) => eliteShare * elite[steps] + (champion ? championShare * champion[steps] : 0);
    for (let steps = 0; steps <= LOST; steps++) {
      // A share of demanding fights only comes with their samples.
      const fight = regular[steps] * (1 - toughShare) + (toughShare > 0 ? /** @type {number[]} */ (tough)[steps] * toughShare : 0);
      shares[steps] = (1 - eliteShare - championShare) * fight + rare(steps);
      if (steps < LOST && shares[steps] > 0) losses.push(steps);
    }
    // A lost fight, or one that takes all the HP left, ends in fainting, except
    // against the elite or the champion of a safe region.
    /** @param {number} steps */
    const fainting = (steps) => shares[steps] - (safe ? rare(steps) : 0);
    let tail = fainting(LOST);
    for (let steps = STEPS; steps >= 0; steps--) {
      tail += fainting(steps);
      faintFrom[steps] = tail;
    }
    for (const [potionSteps, table] of faintWithPotion) {
      for (let steps = 0; steps <= STEPS; steps++) {
        table[steps] = steps + potionSteps <= STEPS ? faintFrom[steps + potionSteps] : fainting(LOST);
      }
    }

    const potions = Math.min(amounts.length, pace.fights);
    let chances = layers(potions);
    let next = layers(potions);
    chances[potions][begin] = 1;
    let fainted = 0;
    for (let fight = 0; fight < pace.fights; fight++) {
      for (const layer of next) layer.fill(0);
      for (let left = 0; left <= potions; left++) {
        const from = chances[left];
        for (let step = 0; step <= STEPS; step++) {
          const chance = from[step];
          if (chance === 0) continue;
          if (left === 0) {
            fainted += chance * faintFrom[step];
            for (const loss of losses) {
              if (loss >= step) break;
              next[0][rested[step - loss]] += chance * shares[loss];
            }
            continue;
          }
          // With a potion: drunk once HP falls below the mark, the
          // strongest left first.
          const potionSteps = Math.round(amounts[potions - left] * STEPS);
          fainted += chance * /** @type {Float64Array} */ (faintWithPotion.get(potionSteps))[step];
          for (const loss of losses) {
            if (loss >= step + potionSteps) break;
            const after = step - loss;
            const drinks = after < mark;
            next[drinks ? left - 1 : left][rested[drinks ? Math.min(STEPS, after + potionSteps) : after]] += chance * shares[loss];
          }
        }
      }
      [chances, next] = [next, chances];
    }
    return Math.min(1, fainted);
  };

  /** @type {Record<string, number>} */
  const result = {};
  for (const minutes of durationsUpTo(longest ?? content.balance.hunt.maxMinutes, content)) {
    const pace = withRareOdds(explorationPace(minutes, content, character.level), { avoidRare, seekRare, catchUp }, content);
    const own = recursion(pace, start);
    if (!trips || trips.length === 0) {
      result[minutes] = own;
      continue;
    }
    // The longest of the explorations this one reaches, else the shortest:
    // their share fainted within its number of fights, weighed to its odds
    // of each kind of encounter (the elite and the champion avoided or
    // sought too). The recursion then moves it by what is left: the rest
    // after each fight and the HP it starts with.
    const went = trips.filter((trip) => trip.minutes <= minutes).at(-1) ?? trips[0];
    const wentPace = explorationPace(went.minutes, content, character.level);
    const fights = Math.min(pace.fights, went.by.length - 1);
    const share = tripShare(went, fights, pace, wentPace, Boolean(champion), Boolean(tough));
    if (share === null) {
      result[minutes] = own;
      continue;
    }
    const reference = recursion({ ...pace, restBonus: wentPace.restBonus, fights }, STEPS);
    const back = ((1 - share) * (1 - own)) / Math.max(1e-9, 1 - reference);
    result[minutes] = Math.min(1, Math.max(0, 1 - back));
  }
  return result;
}

/**
 * @param {number} chance
 * @returns {string}
 */
export function threatLevel(chance) {
  const index = THREAT_LIMITS.findIndex((limit) => chance < limit);
  return THREAT_LEVELS[index === -1 ? THREAT_LEVELS.length - 1 : index];
}

/**
 * @param {ThreatInput} input
 * @param {Content} content
 * @param {ThreatSamples | null} [samples]
 * @returns {Record<string, string>}
 */
export function estimateThreat(input, content, samples) {
  return Object.fromEntries(
    Object.entries(faintChances(input, content, samples)).map(([minutes, chance]) => [minutes, threatLevel(chance)]),
  );
}

// The lower or the higher of two threats for each length. In a safe region a
// retreat before the elite or the champion ends the exploration early, so
// without them the chance of fainting can come out a shade higher, and with
// more of them a shade lower; the threat shown for avoiding them is never
// higher than the one without, and the one for seeking them never lower.
/**
 * @param {Record<string, string>} threat
 * @param {Record<string, string>} other
 * @param {(a: number, b: number) => number} pick
 * @returns {Record<string, string>}
 */
const pickThreat = (threat, other, pick) =>
  Object.fromEntries(
    Object.entries(threat).map(([minutes, level]) => [
      minutes,
      THREAT_LEVELS[pick(THREAT_LEVELS.indexOf(level), THREAT_LEVELS.indexOf(other[minutes] ?? level))],
    ]),
  );
/**
 * @param {Record<string, string>} threat
 * @param {Record<string, string>} other
 */
export const lowerThreat = (threat, other) => pickThreat(threat, other, Math.min);
/**
 * @param {Record<string, string>} threat
 * @param {Record<string, string>} other
 */
export const higherThreat = (threat, other) => pickThreat(threat, other, Math.max);
