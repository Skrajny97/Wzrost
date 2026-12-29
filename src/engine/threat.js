// @ts-check
// Threat level shown before an exploration, from the inner region, its length,
// current HP and the party: the chance of a defeat on an exploration that
// meets the place's elite or its champion, whichever of the two is stronger
// for this character (the author, 22.12.2026: „Po prostu powinno liczyć
// zawsze jakbyś spotkał elitę lub czempiona (silniejszego)”). Until then it
// was the chance over all explorations, most of which meet neither, so a
// danger that comes in one of five was spread thin over the average, and a
// character whom every champion beats saw „poniżej 1%”. With the elites and
// the champions avoided it stays the chance of an exploration without them
// (the author, the same day: „Tak "unikaj elit i czempionów" liczy tak jak
// do tej pory - z szansą o wiele mniejszą”), and so it is in a place without
// an elite and a champion, or a safe one, where one only flees from them.
//
// The number comes from sample explorations (tripsOf), THREAT_TRIPS of each
// length of THREAT_TRIP_MINUTES, fight after fight as simulateHunt fights
// them: the same combatants, everyone's HP carried on from what the character
// has now and the fallen out, the character's mana too (1220 B), the healing
// and mana potions taken along (potions.js), one of a kind a fight. One set
// goes without elites and champions; the other goes the same way with the
// same fights, but in one of its fights, each as often as any other, it meets
// the stronger of them for sure, and more of them by their own odds. A
// strengthening potion at work only makes the fights easier, so the estimate
// leaves it out and stays on the safe side.
//
// A wanted poster taken for the place (wanted.js; `wanted`) brings its target
// into both sets for sure, beside the elite or the champion: simulateHunt
// meets it in 18% of the fights, so in more than four of five long
// explorations, and avoiding the elites does not avoid it. Until 22.12.2026
// the estimate knew nothing of it. The shortest exploration has a single
// fight, so it meets the one or the other, never both: it is told the worse
// of the two (`lone`). Until 29.12.2026 it was told the elite's alone, and a
// party gone for a minute after a harsh target saw „z poszukiwanym poniżej
// 1%” and lost (players and the author: „to nie był wyjątek”).
//
// A Drużyna's trip counts the whole party as it would go (gracz (poz. 95),
// 24.11.2026: „żeby system przeliczał ryzyko wyprawy dla drużyny razem z
// innymi graczami w drużynie”): the other players (`partners`) fight beside
// the character with the HP they set out with, their own healing and mana
// potions and their mana, and, as on a trip, rest after each won fight and
// fight on after a fall; the creatures are the same as for one alone, and
// the trip goes without companions.
//
// What simulateHunt has and the estimate leaves out, and why: the creatures
// tracked (quests, those not met, the Strażnica's), which only move the
// weights of the ordinary encounters; the elite or the champion not met yet
// in a place long too easy (rareCatchUp), as one of them is met anyway; the
// strengthening potions (above); and an event at the end, whose fight the
// player chooses.

import { challengeStrength, playerCombatant } from './combatant.js';
import { simulateFight } from './combat.js';
import { companionCombatant } from './companions.js';
import { championEncounter, eliteEncounter, encounterCombatants, explorationPace, restedMana, rollEncounter, toughEncountersFor, withRareOdds } from './hunt.js';
import { carryLimit, fightPotions } from './potions.js';
import { createRng, rngOf, shuffled } from './rng.js';
import { durationsUpTo } from './unlocks.js';
import { wantedEncounter, wantedOf } from './wanted.js';
import { weekFighter } from './weeks.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/**
 * @typedef {{ character: Record<string, any>, equipped: Record<string, any>[], name?: string, hpShare?: number, potions?: Record<string, number>, healBelow?: number, trophies?: Record<string, number> }} Partner
 *   Another player of a Drużyna's trip, as it would set out: its character,
 *   its gear, its HP as a share of its most (full without one), and the
 *   healing and mana potions it takes along, with its healing mark.
 */
/**
 * @typedef {{ count: number, amount: number, below: number, amounts?: number[], potions?: Record<string, number> }} Healing
 *   The healing potions taken along: how many, their strengths (strongest
 *   first) and the mark below which one is drunk; `potions` by id, the
 *   mana potions taken along too: those the explorations drink.
 */
/**
 * @typedef {{ path: string, meets: number, seeks: number, faint: boolean, risks: number[] | null }} Trip
 *   One sample exploration: its fights in order (`path`: m the elite or the
 *   champion met for sure, w the wanted target, and by their odds c a
 *   champion, e an elite, t a demanding encounter, r a regular one), the
 *   fights those two are due in (-1 for none), whether it ended in a
 *   defeat, and, where they were fought again (steadied), each sure fight's
 *   chance of being lost, by its place among them.
 */
/** @typedef {{ minutes: number, fights: number, avoiding: Trip[], meeting: Trip[] | null, lone?: Trip[] }} ThreatTrips Explorations of `minutes`: without elites and champions, and with one for sure (null in a safe place and in one without either). */
/** @typedef {{ foe: 'elite' | 'champion' | null, wanted: boolean, trips: ThreatTrips[] }} ThreatSamples What the chances are counted from (threatSamples). */
/**
 * @typedef {{ character: Record<string, any>, equipped: Record<string, any>[], areaId: string, hp?: number | null, hpShare?: number | null, companions?: Record<string, any>[], partners?: Partner[],
 *   hard?: boolean | 'hell', healing?: Healing | null, longest?: number, wanted?: Record<string, any> | null, week?: Record<string, any> | null, trophies?: Record<string, number>, whole?: boolean, lengths?: number[] }} ThreatBuild
 *   `hp`: what the character has now, or `hpShare`, the share of its most
 *   (full without either). `longest`: the
 *   longest exploration to estimate, in minutes, by default the game's
 *   longest (balance.hunt.maxMinutes); the server asks for the character's
 *   own (longestHunt), as the Walka screen offers no other. `hard`: against
 *   the stronger creatures of a Trudna wyprawa (true, 629 A) or of a
 *   Piekielna ('hell'; challengeStrength in combatant.js). `wanted`: the
 *   poster's target for this place, or null. `week`: the week of the year
 *   (weeks.js), whose share of the players' stats works in the fights.
 *   `trophies`: the Sala trofeów's bonuses, as the exploration takes them. `whole`: every sample exploration, also where the
 *   first of them leave no doubt (QUICK_TRIPS). `lengths`: only the
 *   explorations of these lengths, some of tripLengths' (lengthsTo).
 */
/** @typedef {ThreatBuild & { avoidRare?: boolean, seekRare?: boolean, rumor?: number, rareMore?: number, upTo?: number | null }} ThreatInput `upTo`: only the lengths up to it (faintChances). `rumor`, `rareMore`: how much more often elites and champions come (withRareOdds). */

export const THREAT_LEVELS = ['low', 'moderate', 'high', 'very-high'];
// Highest chance of a defeat for "low", "moderate" and "high"; the Walka
// screen places its gauge's marker by them (1579). Since 22.12.2026 the
// author's 3299 B: „wdrażaj, ale z łagodniejszymi progami: umiarkowane od 5%,
// wysokie od 20%, bardzo wysokie od 50%”, as the chance is now that of an
// exploration that meets the elite or the champion; before, 1%, 5% and 15%.
export const THREAT_LIMITS = [0.05, 0.2, 0.5];
// The recommended place (screens/combat.js: highestSafe) is of a low or a
// moderate threat, and even without its elite and champion, so on most of
// its explorations, fewer than this share of them are lost.
export const RECOMMENDED_BELOW = 0.1;
// The sample explorations of each length of THREAT_TRIP_MINUTES the
// character may go on, and of its longest (tripLengths). A length between
// them takes those of the next one with at least as many fights, cut after
// its own number of fights.
export const THREAT_TRIPS = 100;
// Where the first QUICK_TRIPS of them all come home with more than
// STEADY_BELOW of the HP left after every fight, the rest are not gone on
// (`whole` asks for all): their chance is near zero either way, and a place
// far too easy for the character took the most fights of all, as none of its
// explorations ends early (24.12.2026, players: „tak długo szacuje
// procenty”).
export const QUICK_TRIPS = 40;
export const THREAT_TRIP_MINUTES = [30, 60, 120, 240];
// The fights from full HP that tell which of the two is the stronger one for
// this character (strongerFoe), against each.
const FOE_FIGHTS = 8;
// With at most this many of the explorations with a sure meeting lost, its
// fight is fought again this many times from where each of them stood
// (steadied): the chance near zero then rests on five times as many of the
// fights it hangs on, not on whether one of a hundred happened to be lost.
// Only the close ones, lost or won with at most STEADY_BELOW of the HP: one
// won easily is won again.
const STEADY_AT = 2;
const STEADY_FIGHTS = 4;
const STEADY_BELOW = 0.5;
// The numbers rollEncounter draws for one fight at most: the champion, the
// elite, a demanding encounter, which encounter, the creatures' level.
const ENCOUNTER_DRAWS = 5;
// The explorations' numbers, in the order of their strata (tripsOf).
const STRATA = Array.from({ length: THREAT_TRIPS }, (_, trip) => trip);

/**
 * @typedef {{ hp: number, low: number, mana: number | null, left: Record<string, number>, mateHp: number[], partnerHp: number[], partnerMana: (number | null)[], partnerLeft: Record<string, number>[] }} State
 *   Where an exploration stands between two fights: the character's HP, the
 *   share of it the last fight left before the rest (`low`), its mana
 *   (null: full, as it sets out) and potions left, each companion's HP (0
 *   once fallen) and the other players' HP, mana and potions.
 */
/** @param {State} state @returns {State} */
const copyOf = (state) => ({
  ...state,
  left: { ...state.left },
  mateHp: [...state.mateHp],
  partnerHp: [...state.partnerHp],
  partnerMana: [...state.partnerMana],
  partnerLeft: state.partnerLeft.map((kept) => ({ ...kept })),
});

/**
 * The lengths whose explorations are run for a character whose longest is
 * `longest`: those of THREAT_TRIP_MINUTES it reaches, and the longest itself
 * where it has more fights than the last of them. From 240 minutes on every
 * length's fights go alike (explorationPace), so the longest gives them all.
 * @param {number} longest
 * @param {Content} content
 * @returns {number[]}
 */
export function tripLengths(longest, content) {
  const fights = (/** @type {number} */ minutes) => explorationPace(minutes, content).fights;
  const lengths = THREAT_TRIP_MINUTES.filter((minutes) => minutes <= longest);
  if (lengths.length === 0 || fights(longest) > fights(/** @type {number} */ (lengths.at(-1)))) {
    if (lengths.at(-1) === THREAT_TRIP_MINUTES.at(-1)) lengths.pop();
    lengths.push(longest);
  }
  return lengths;
}

/**
 * Those of tripLengths the chance at `upTo` minutes stands on, and at every
 * length below it (faintChances): the circles of a land show an hour's alone,
 * a third of the fights of all the lengths (24.12.2026, players: the counting
 * takes long).
 * @param {number} upTo
 * @param {number} longest
 * @param {Content} content
 * @returns {number[]}
 */
export function lengthsTo(upTo, longest, content) {
  const lengths = tripLengths(longest, content);
  const { fights } = explorationPace(upTo, content);
  const last = lengths.findIndex((minutes) => explorationPace(minutes, content).fights >= fights);
  return last === -1 ? lengths : lengths.slice(0, last + 1);
}

// Those who go and against what: the character's current build with its
// companions (companions.js) at full HP beside it, or with the other players
// of a Drużyna's trip. All the sample explorations hang on it alone
// (threatKey).
/**
 * @param {ThreatBuild} build
 * @param {Content} content
 * @returns {Party}
 */
export function threatParty({ character: own, equipped, areaId, hp = null, hpShare = null, companions = [], partners = [], hard = false, healing = null, wanted = null, week = null, trophies = {} }, content) {
  const area = content.areasById[areaId];
  const character = weekFighter(own, week);
  /** @param {Record<string, number> | undefined} bonuses */
  const spoils = (bonuses) => (bonuses && Object.keys(bonuses).length > 0 ? { trophies: bonuses } : {});
  const player = { ...playerCombatant(/** @type {any} */ ({ character, equipped, name: 'próba', area }), content), ...spoils(trophies) };
  // The other players, after the character as on a trip (simulateHunt's
  // `p` ids).
  const others = partners.map((one, index) => ({
    unit: { ...playerCombatant(/** @type {any} */ ({ character: weekFighter(one.character, week), equipped: one.equipped, name: one.name ?? 'próba', area, id: `p${index + 1}` }), content), ...spoils(one.trophies) },
    hpShare: Math.min(1, Math.max(0.01, one.hpShare ?? 1)),
    potions: one.potions ?? {},
    healBelow: one.healBelow ?? content.potionUse?.healBelow ?? 0,
  }));
  const mates = others.length > 0 ? [] : companions.map((companion, index) => companionCombatant(companion, /** @type {any} */ ({ area, id: `a${index + 1}`, level: own.level, classLevel: own.classLevel }), content));
  const strength = challengeStrength(hard, character.level, content);
  // In a safe place losing to the elite, the champion or the wanted target
  // costs nothing (hunt.js), and none is met for sure: such a loss would
  // only make the exploration shorter and the number lower.
  const target = !area.safe && wantedOf(content) && wanted && wanted.areaId === area.id ? wanted : null;
  return { level: character.level, area, player, mates, partners: others, strength, target, potions: healing?.potions ?? {}, healBelow: healing?.below ?? content.potionUse?.healBelow ?? 0, share: Math.min(1, Math.max(0.01, hpShare ?? (hp === null ? 1 : hp / player.maxHp))) };
}

/**
 * What the sample explorations of a party hang on, whole: one key, the same
 * samples. The fighters as they stand in a fight, so what never reaches one
 * (the XP, a profession's work) does not count them anew: until 24.12.2026
 * every exploration of any ally of the Przymierze did.
 * @param {Party} party
 * @returns {string}
 */
export const threatKey = (party) => JSON.stringify({ ...party, area: party.area.id });

// The expensive part: the sample explorations of a party. The server keeps
// them by the party's key.
/**
 * @param {Party} party
 * @param {{ longest?: number, lengths?: number[], whole?: boolean }} of
 * @param {Content} content
 * @returns {ThreatSamples}
 */
export function partySamples(party, { longest = undefined, lengths = undefined, whole = false }, content) {
  const foe = party.area.safe ? null : strongerFoe(party, content);
  return {
    foe,
    wanted: Boolean(party.target),
    trips: (lengths ?? tripLengths(longest ?? content.balance.hunt.maxMinutes, content)).map((minutes) => tripsOf(minutes, party, foe, content, whole)),
  };
}

/**
 * The same from a build.
 * @param {ThreatBuild} build
 * @param {Content} content
 * @returns {ThreatSamples}
 */
export const threatSamples = (build, content) => partySamples(threatParty(build, content), build, content);

/**
 * @typedef {{ level: number, area: Record<string, any>, player: Record<string, any>, mates: Record<string, any>[], partners: { unit: Record<string, any>, hpShare: number, potions: Record<string, number>, healBelow: number }[], strength: [number, number], target: Record<string, any> | null, potions: Record<string, number>, healBelow: number, share: number }} Party
 *   Those who go and against what: the combatants, the creatures' strength
 *   and the wanted target's, the potions, and the share of its HP the
 *   character sets out with.
 */

// Which of the place's elite and champion is the stronger one for this
// character: the one more of FOE_FIGHTS fights from full HP are lost to, or,
// lost alike, the one that costs more HP. The only one there is, or null.
/**
 * @param {Party} party
 * @param {Content} content
 * @returns {'elite' | 'champion' | null}
 */
function strongerFoe({ area, player, mates, partners, strength }, content) {
  if (!area.champion) return area.elite ? 'elite' : null;
  if (!area.elite) return 'champion';
  /** @param {any} encounter */
  const cost = (encounter) => {
    let sum = 0;
    for (let i = 0; i < FOE_FIGHTS; i++) {
      const fight = simulateFight({ allies: [player, ...partners.map((one) => one.unit), ...mates].map((unit) => ({ ...unit })), enemies: encounterCombatants(encounter, content, { strength }), rng: createRng(`threat-foe:${area.id}:${i}`), content, trait: area.trait });
      const left = /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === player.id)).hp;
      sum += fight.won === false ? 2 : 1 - Math.max(0, left) / player.maxHp;
    }
    return sum;
  };
  return cost(championEncounter(area, content)) >= cost(eliteEncounter(area, content)) ? 'champion' : 'elite';
}

// The sample explorations of `minutes`: THREAT_TRIPS without elites and
// champions, and as many that meet `foe` for sure, each the same as the one
// without up to the first fight that differs, so it is only fought on from
// there. A lost fight ends one in a defeat, a drawn one in a return, and
// after each won fight everyone standing rests as on the way.
//
// Each fight draws from its own seed, the place's, the exploration's and the
// fight's number (common random numbers), the same for every build and every
// length, so a change that turns one fight turns only that one and the rating
// moves a little, not all at once (the author, 2.12.2026: „zmienia się jak
// szalone”). Its encounter comes in strata: each number rollEncounter draws
// for it comes, over the THREAT_TRIPS explorations, once from each of
// THREAT_TRIPS equal parts of its range, the parts shuffled for each fight
// and number by the place's seed, so the explorations meet each kind and
// level about as often as the odds say. The sure meetings fall alike: each
// fight has them in as many of the explorations as any other.
/**
 * @param {number} minutes
 * @param {Party} party
 * @param {'elite' | 'champion' | null} foe
 * @param {Content} content
 * @param {boolean} whole
 * @returns {ThreatTrips}
 */
function tripsOf(minutes, party, foe, content, whole) {
  const { level, area, player, mates, partners, target } = party;
  const pace = explorationPace(minutes, content, level);
  const calm = withRareOdds(pace, { avoidRare: true }, content);
  const { fights } = pace;
  /** @param {Record<string, any>} unit @param {number} hp */
  const rested = (unit, hp) => hp + Math.round((unit.maxHp - hp) * Math.min(1, unit.recovery + pace.restBonus));
  // The other players' potions for a trip of these minutes: of each at most
  // one a fight (carryLimit), as a member takes them along (parties.js).
  const carried = partners.map((one) =>
    Object.fromEntries(
      Object.entries(one.potions)
        .filter(([id, count]) => content.potionsById[id] && count > 0)
        .map(([id, count]) => [id, Math.min(count, carryLimit(content.potionsById[id], fights))]),
    ),
  );
  /** @returns {State} */
  const start = () => ({
    hp: Math.max(1, Math.round(player.maxHp * party.share)),
    low: 1,
    mana: null,
    left: { ...party.potions },
    mateHp: mates.map((mate) => mate.maxHp),
    partnerHp: partners.map((one) => Math.max(1, Math.round(one.unit.maxHp * one.hpShare))),
    partnerMana: partners.map(() => null),
    partnerLeft: carried.map((kept) => ({ ...kept })),
  });
  // The creatures of the encounters met so far, by their kinds and levels:
  // most come again and again, and a fight never changes the ones it is given.
  /** @type {Map<string, Record<string, any>[]>} */
  const met = new Map();
  /** @param {Record<string, any>} encounter */
  const creaturesOf = (encounter) => {
    const key = JSON.stringify([encounter.members, encounter.wanted ?? null]);
    const known = met.get(key);
    if (known) return known;
    const creatures = encounterCombatants(/** @type {any} */ (encounter), content, { strength: party.strength });
    met.set(key, creatures);
    return creatures;
  };
  const strata = Array.from({ length: fights }, (_, fight) =>
    Array.from({ length: ENCOUNTER_DRAWS }, (_, draw) => shuffled(STRATA, createRng(`threat-strata:${area.id}:${fight}:${draw}`))),
  );
  // The fights of the sure meetings: the elite's or the champion's, and the
  // wanted target's in another one, where there is another.
  const meetings = shuffled(STRATA, createRng(`threat-meets:${area.id}`)).map((order) => order % fights);
  const seekings = shuffled(STRATA, createRng(`threat-seeks:${area.id}`)).map((order) => order % Math.max(1, fights - 1));

  // One fight of `trip` against `encounter` from `state`, which it leaves as
  // the exploration goes on: 'lost' ends it, a draw does not (hunt.js).
  /**
   * @param {State} state
   * @param {Record<string, any>} encounter
   * @param {Rng} rng
   * @returns {'won' | 'lost'}
   */
  const fought = (state, encounter, rng) => {
    const kit = fightPotions(state.left, party.healBelow, content);
    /** @type {Record<string, any>[]} */
    const allies = [{ ...player, hp: state.hp, ...(state.mana !== null && { mana: state.mana }), ...(Object.keys(kit).length > 0 && { potions: kit }) }];
    partners.forEach((one, index) => {
      const own = fightPotions(state.partnerLeft[index], one.healBelow, content);
      const mana = state.partnerMana[index];
      allies.push({ ...one.unit, hp: state.partnerHp[index], ...(mana !== null && { mana }), ...(Object.keys(own).length > 0 && { potions: own }) });
    });
    mates.forEach((mate, index) => {
      if (state.mateHp[index] > 0) allies.push({ ...mate, hp: state.mateHp[index] });
    });
    const result = simulateFight({ allies, enemies: creaturesOf(encounter), rng, content, trait: area.trait });
    // A potion drunk is the one player's that drank it (combat.js:
    // `drinkers`), the character's when no other player carries it.
    result.drunk.forEach((/** @type {string} */ id, /** @type {number} */ index) => {
      const drinker = partners.findIndex((one) => one.unit.id === result.drinkers?.[index]);
      const from = drinker >= 0 ? state.partnerLeft[drinker] : state.left;
      from[id] = (from[id] ?? 0) - 1;
    });
    if (result.won === false) return 'lost';
    /** @param {string} id */
    const after = (id) => /** @type {{ hp: number, mana?: number } | undefined} */ (result.units.find((/** @type {{ id: string }} */ unit) => unit.id === id));
    state.low = (after(player.id)?.hp ?? 0) / player.maxHp;
    state.hp = rested(player, after(player.id)?.hp ?? 0);
    state.mana = restedMana(after(player.id)?.mana ?? state.mana, player.maxMana ?? 0, content, area.trait);
    // The other players rest as the character does, and one that fell
    // fights on (simulateHunt).
    partners.forEach((one, index) => {
      state.partnerHp[index] = rested(one.unit, after(one.unit.id)?.hp ?? 0);
      state.partnerMana[index] = restedMana(after(one.unit.id)?.mana ?? state.partnerMana[index], one.unit.maxMana ?? 0, content, area.trait);
    });
    mates.forEach((mate, index) => {
      const left = after(mate.id)?.hp ?? 0;
      if (state.mateHp[index] > 0) state.mateHp[index] = left > 0 ? rested(mate, left) : 0;
    });
    return 'won';
  };
  // The numbers of one fight, the first of them its encounter's, by the
  // strata; the fight goes on with the same.
  /** @param {number} trip @param {number} fight @param {Record<string, any>} odds */
  const drawnFor = (trip, fight, odds) => {
    const rng = createRng(`threat-trips:${area.id}:${trip}:${fight}`);
    const draws = strata[fight].map((order) => (order[trip] + rng.next()) / THREAT_TRIPS);
    let drawn = 0;
    const encounterRng = rngOf(() => (drawn < draws.length ? draws[drawn++] : rng.next()));
    return { rng, encounter: /** @type {Record<string, any>} */ (rollEncounter(area, encounterRng, content, level, /** @type {any} */ (odds))) };
  };
  const sure = foe === 'champion' ? championEncounter(area, content) : foe === 'elite' ? eliteEncounter(area, content) : null;
  /** @param {Record<string, any>} encounter @param {boolean} [met] */
  const letterOf = (encounter, met = false) => (met ? 'm' : encounter.wanted ? 'w' : encounter.champion ? 'c' : encounter.elite ? 'e' : encounter.tough ? 't' : 'r');

  // An exploration from `state` and `fight` on, after the fights of `path`;
  // `before` keeps where it stood before each fight, `low` the share of its
  // HP each left it.
  /**
   * @param {number} trip
   * @param {{ meets: number, seeks: number, odds: Record<string, any> }} plan
   * @param {{ state: State, path: string, before: State[], low: number[] }} from
   * @param {number} [until] how many fights it has, all by default
   * @returns {Trip & { before: State[], low: number[] }}
   */
  const walked = (trip, plan, { state, path, before, low }, until = fights) => {
    let faint = false;
    for (let fight = path.length; fight < until; fight++) {
      const { rng, encounter: drawn } = drawnFor(trip, fight, plan.odds);
      const met = fight === plan.meets;
      const encounter = met ? /** @type {Record<string, any>} */ (sure) : fight === plan.seeks ? wantedEncounter(/** @type {any} */ (target), content) : drawn;
      before[fight] = copyOf(state);
      path += letterOf(encounter, met);
      const end = fought(state, encounter, rng);
      low[fight] = end === 'won' ? state.low : 0;
      if (end === 'won') continue;
      faint = end === 'lost';
      break;
    }
    return { path, meets: plan.meets, seeks: plan.seeks, faint, risks: null, before, low };
  };

  // Each exploration's two fights: the wanted target's never falls with the
  // other's, unless there is but one fight to have.
  /** @param {number} trip */
  const planOf = (trip) => {
    const meets = sure ? meetings[trip] : -1;
    const seeks = !target || (sure && fights === 1) ? -1 : sure && seekings[trip] >= meets ? seekings[trip] + 1 : seekings[trip];
    return { meets, seeks };
  };
  /** @type {(Trip & { before: State[], low: number[] })[]} */
  const calmTrips = [];
  /** @param {number} trip */
  const calmTrip = (trip) => (calmTrips[trip] ??= walked(trip, { meets: -1, seeks: planOf(trip).seeks, odds: calm }, { state: start(), path: '', before: [], low: [] }));
  // Every exploration of a kind, or the first of them where they leave no
  // doubt (QUICK_TRIPS).
  /** @param {(trip: number) => Trip & { before: State[], low: number[] }} tripOf @param {number} [until] */
  const gone = (tripOf, until = fights) => {
    const first = STRATA.slice(0, whole ? THREAT_TRIPS : QUICK_TRIPS).map(tripOf);
    const easy = first.every((one) => one.path.length === until && one.low.every((left) => left > STEADY_BELOW));
    return easy ? first : [...first, ...STRATA.slice(first.length).map(tripOf)];
  };
  const without = gone(calmTrip);
  const meeting = sure
    ? gone((trip) => {
        const other = calmTrip(trip);
        const { meets, seeks } = planOf(trip);
        // Up to the sure meeting, or an elite or a champion that comes by
        // the odds, it went as the one without.
        let same = 0;
        while (same < other.path.length && same !== meets && (same === seeks || !['c', 'e'].includes(letterOf(drawnFor(trip, same, pace).encounter)))) same += 1;
        if (same === other.path.length) return { ...other, meets };
        return walked(trip, { meets, seeks, odds: pace }, { state: copyOf(other.before[same]), path: other.path.slice(0, same), before: other.before.slice(0, same), low: other.low.slice(0, same) });
      })
    : null;
  // The wanted target's fight alone, as an exploration of a single fight
  // meets it: beside the shortest of the lengths, which such one is cut from.
  const lone = target && minutes <= THREAT_TRIP_MINUTES[0] ? gone((trip) => walked(trip, { meets: -1, seeks: 0, odds: calm }, { state: start(), path: '', before: [], low: [] }, 1), 1) : null;

  // Near zero, each sure fight again from where the exploration stood before
  // it, with other numbers: its chance of being lost from all of them.
  /** @param {(Trip & { before: State[], low: number[] })[]} trips */
  const steadied = (trips) => {
    if (trips.filter((one) => one.faint).length > STEADY_AT) return trips;
    return trips.map((one, trip) => {
      const risks = [...one.path].flatMap((letter, fight) => {
        if (letter !== 'm' && letter !== 'w') return [];
        if (one.low[fight] > STEADY_BELOW) return [0];
        let lost = one.faint && fight === one.path.length - 1 ? 1 : 0;
        for (let again = 0; again < STEADY_FIGHTS; again++) {
          const encounter = letter === 'm' ? /** @type {Record<string, any>} */ (sure) : wantedEncounter(/** @type {any} */ (target), content);
          if (fought(copyOf(one.before[fight]), encounter, createRng(`threat-again:${area.id}:${trip}:${fight}:${again}`)) === 'lost') lost += 1;
        }
        return [lost / (STEADY_FIGHTS + 1)];
      });
      return { ...one, risks };
    });
  };
  /** @param {(Trip & { before: State[], low: number[] })[]} trips @returns {Trip[]} */
  const kept = (trips) => steadied(trips).map(({ path, meets, seeks, faint, risks }) => ({ path, meets, seeks, faint, risks }));
  return { minutes, fights, avoiding: kept(without), meeting: meeting && kept(meeting), ...(lone && { lone: kept(lone) }) };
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

// The share of the explorations `trips` lost within `fights` fights, had
// their encounters come by the odds `asked` instead of their own (`had`):
// each exploration weighed by how much likelier its kinds of encounter are
// so, the sure meetings the same either way. Only those whose sure meetings
// fall within these fights count (with a single fight, the elite's or the
// champion's alone).
/**
 * @param {Trip[]} trips
 * @param {number} fights
 * @param {Record<string, number>} asked
 * @param {Record<string, number>} had
 * @returns {number}
 */
function lostShare(trips, fights, asked, had) {
  let total = 0;
  let lost = 0;
  for (const { path, meets, seeks, faint, risks } of trips) {
    if (meets >= fights || (seeks >= fights && (fights > 1 || meets < 0))) continue;
    let weight = 1;
    // The chance it stands after its fights, and the one that it fell.
    let stands = 1;
    let fell = 0;
    let sure = 0;
    const last = Math.min(fights, path.length);
    for (let fight = 0; fight < last; fight++) {
      const letter = path[fight];
      if (letter === 'm' || letter === 'w') {
        const risk = risks?.[sure++] ?? 0;
        fell += stands * risk;
        stands *= 1 - risk;
      } else weight *= had[letter] > 0 ? asked[letter] / had[letter] : 1;
    }
    // Lost in its last fight: for sure, unless that fight's chance is
    // counted above.
    if (faint && path.length <= fights && !(risks && ['m', 'w'].includes(/** @type {string} */ (path.at(-1))))) fell += stands;
    total += weight;
    lost += weight * fell;
  }
  return total > 0 ? lost / total : 0;
}

// Chance of a defeat for every exploration length, between 0 and 1: on an
// exploration that meets the stronger of the place's elite and champion, or
// with them avoided (`avoidRare`) on one that meets neither. Sought
// (`seekRare`), or with a rumor or the odds of the reputation (rareOdds), more of them
// come beside the sure one.
/**
 * @param {ThreatInput} input
 * @param {Content} content
 * @param {ThreatSamples | null} [samples]
 * @returns {Record<string, number>}
 */
export function faintChances(input, content, samples) {
  const { character, areaId, avoidRare = false, seekRare = false, rumor = 1, rareMore = 0, longest = undefined, upTo = null } = input;
  const area = content.areasById[areaId];
  const { trips } = samples ?? threatSamples(input, content);
  /** @param {Record<string, any>} pace */
  const odds = (pace) => kindOdds(pace, Boolean(area.champion), toughEncountersFor(/** @type {any} */ (area), character.level).length > 0);
  /** @type {Record<string, number>} */
  const result = {};
  let shorter = 0;
  for (const minutes of durationsUpTo(longest ?? content.balance.hunt.maxMinutes, content)) {
    if (upTo !== null && minutes > upTo) break;
    const pace = explorationPace(minutes, content, character.level);
    const went = /** @type {ThreatTrips} */ (trips.find((one) => one.fights >= pace.fights) ?? trips.at(-1));
    const wentPace = explorationPace(went.minutes, content, character.level);
    const calm = { avoidRare: true };
    const alone = avoidRare || !went.meeting;
    const chance = lostShare(alone ? went.avoiding : /** @type {Trip[]} */ (went.meeting), pace.fights, odds(withRareOdds(pace, alone ? calm : { seekRare, rumor, more: rareMore }, content)), odds(alone ? withRareOdds(wentPace, calm, content) : wentPace));
    // With a single fight, the wanted target's own where that is the worse.
    const sought = pace.fights === 1 && went.lone ? lostShare(went.lone, 1, odds(pace), odds(pace)) : 0;
    // No longer exploration is shown safer than a shorter one: the lengths
    // stand on different samples, and where the chance hardly rises with
    // the length one of them may come a few points lower by chance.
    shorter = Math.min(1, Math.max(shorter, chance, sought));
    result[minutes] = shorter;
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
