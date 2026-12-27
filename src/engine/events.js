// @ts-check
// Events at the end of an exploration (data/events.json): someone met on
// the way back, a short text and a few options, and what follows, told in
// the report (the author: "zdarzenia na koniec wyprawy: wyświetla się nagle
// jakiś NPC który coś proponuje i jest parę opcji do wyboru jeszcze przed
// pokazaniem się Raportu z wyprawy (który będzie uwzględniał zdarzenie)").
// An exploration that ended as planned brings one in a tenth of cases
// (events.chance), each event of the list as likely as the others (the
// author: "niech trafiają się w 10% przypadków… każde będzie miało równe
// prawdopodobieństwo"), but not the very first (the tutorial's) and not a
// Szybkie Polowanie. An event may hide what is really going on: its cases
// (the wounded woman is a bait or truly hurt), drawn once, and each option
// leads to the outcome it has in that case (the author: "pomoc rannej
// kobiecie powinno móc czasem zrobić tak, że nie ma bandytów a ona
// odwdzięcza się złotem albo jakimś rzadkim przedmiotem"), or to one of a
// few, drawn by weight when it is chosen (the author: "Błędnica może się
// pojawić po zadaniu dodatkowych pytań albo umrzeć urażona"). Whether an
// event comes, which, its case and an option's outcome all come from the
// exploration's seed, so the same exploration always brings the same event
// and ends the same way. An option may lead to a further choice (the author:
// "z więcej niż jedną decyzją, po której kliknięciu dalej trzeba coś
// decydować"): its outcome of kind "choice" tells what happened and offers
// new options, and only the last option's outcome ends the event. A case
// gives the outcome of an option further on by its path ("lead/look"), and
// may tell a further choice its own way while its options stay.

import { simulateFight } from './combat.js';
import { companionCombatant, gendered } from './companions.js';
import { combatantView, playerCombatant } from './combatant.js';
import { encounterCombatants, fightingPlayer, hpKept, restedMana } from './hunt.js';
import { itemName, randomItem } from './items.js';
import { fightPotions } from './potions.js';
import { countList, knownHerbs, professionOpen, professionState } from './professions.js';
import { lateRewards, monsterXp } from './progression.js';
import { createRng } from './rng.js';
import { say, word } from './text.js';
import { weekChance, weekFactor, weekFighter } from './weeks.js';
import { gearKey } from './gear.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} GameEvent An event of data/events.json. */
/** @typedef {Record<string, any>} Option An option of an event or of a further choice. */
/** @typedef {Record<string, any>} Outcome What an option leads to. */
/** @typedef {Record<string, any>} Case A case behind an event. */
/** @typedef {Record<string, any>} Hunt An exploration as simulateHunt gives it. */
/** @typedef {Record<string, any>} Area An inner region (content.areas). */
/** @typedef {Record<string, any>} Mate A companion of the exploration: { id, name, appearance, classId, story, relation, errand, fainted }, and for its look the id of its form (`form`, #371) where the server knows it. */
/** @typedef {{ classId: string, level: number, purse: number }} Who The character choosing: its class, level and purse. */
/** @typedef {{ option: Option, outcome: Outcome, key: string }} Step A choice made and what it led to. */
/** @typedef {{ chosen: Case | null, steps: Step[], options: Option[] | null }} Walk The choices made so far and the options now. */
/** @typedef {import('./rng.js').Rng} Rng */

// The chance an exploration of `minutes` that ended as planned brings an
// event: `chance` at fullChanceMinutes and a share of it below, so a very
// short exploration brings no more events an hour than one of
// fullChanceMinutes (the author's 338 A: very short explorations farmed
// them); above, more and more the longer it is, up to longChance at
// longChanceMinutes (478: "dłuższa wyprawa ma mieć większą szansę max
// 20%"), the same step at each doubling of the time: 10% at half an hour,
// 13.3% at an hour, 16.7% at two, 20% at four. An hour of a long
// exploration still brings fewer events than an hour of short ones.
/**
 * @param {Content} content
 * @param {number} [minutes]
 * @returns {number}
 */
export function eventChance(content, minutes = content.events.fullChanceMinutes) {
  const { chance, fullChanceMinutes, longChance, longChanceMinutes } = content.events;
  if (minutes <= fullChanceMinutes) return chance * (minutes / fullChanceMinutes);
  const step = Math.min(1, Math.log(minutes / fullChanceMinutes) / Math.log(longChanceMinutes / fullChanceMinutes));
  return chance + (longChance - chance) * step;
}

// The events that can come after an exploration of an inner region: those
// that name it among their `areas`, or any region when they name none (the
// author: "to obecne z ranną kobietą może się pojawiać tylko w Skraju
// Wiatrołomów, Lisich Jarach i Kruczych Wykrotach, bo tylko tam jest
// Błędnica"), not one of their `exceptAreas`, and from `minLevel` only in
// the regions of that level and higher (the author of the fern flower
// without Licho: "powinno moc sie tez wyswietlac wszędzie", "ale nie na
// startowych lvlach"). A draft, an event the author has not approved yet,
// comes only where `drafts` are on (the test version), and an event of the
// Osada (`settlement`: the merchant who pays in the Kompania Kupców'
// reputation) only where the Osada is open, and not while one of the
// `strangers`, the residents whose places are still closed to the character on
// a server that opens them one after another (pace.js), would like it better
// for it (likedBy): nobody has met them yet. A brotherhood's event
// (`brotherhood`, #366, 1810 A: „żeby się nie mogły powtórzyć”) comes once:
// not again to a character who `met` it.
/**
 * @param {string} areaId
 * @param {boolean} drafts
 * @param {Content} content
 * @param {boolean} [settlement]
 * @param {string[]} [met]
 * @param {string[]} [strangers]
 * @returns {GameEvent[]}
 */
export const eventsIn = (areaId, drafts, content, settlement = false, met = [], strangers = []) =>
  content.events.list.filter(
    (/** @type {GameEvent} */ event) =>
      (drafts || !event.draft) &&
      (settlement || !event.settlement) &&
      !(strangers.length > 0 && likedBy(event).some((resident) => strangers.includes(resident))) &&
      !(event.brotherhood && met.includes(event.id)) &&
      (!event.areas || event.areas.includes(areaId)) &&
      !event.exceptAreas?.includes(areaId) &&
      (content.areasById[areaId]?.minLevel ?? 0) >= (event.minLevel ?? 0),
  );

// The residents of the Osada whose relation an event may raise: those its
// outcomes name (`relation`, by the resident's id), whatever leads to them.
/**
 * @param {unknown} part
 * @returns {string[]}
 */
export function likedBy(part) {
  if (part === null || typeof part !== 'object') return [];
  return Object.entries(part).flatMap(([key, value]) => (key === 'relation' && value !== null && typeof value === 'object' ? Object.keys(value) : likedBy(value)));
}

// The event an exploration brings, or null. `forced` (an event's id, from
// "Testuj zdarzenia" on the test version) brings that one without the draw,
// in any region, still only after an exploration that ended as planned.
// A companion's errand (`companion`, 817.7) comes only with a companion
// who can have it (errandMates), and a brotherhood's event only to a
// character who has not `met` it yet (eventsIn).
/**
 * @param {{ hunt: Hunt, seed: string, first?: boolean, quick?: boolean, forced?: string | null, drafts?: boolean, settlement?: boolean, mates?: Mate[], met?: string[], strangers?: string[] }} exploration
 * @param {Content} content
 * @returns {GameEvent | null}
 */
export function eventFor({ hunt, seed, first = false, quick = false, forced = null, drafts = false, settlement = false, mates = [], met = [], strangers = [] }, content) {
  if (!content.events || first || quick || hunt.result !== 'success') return null;
  const withMate = (/** @type {GameEvent} */ event) => !event.companion || errandMates(event, mates).length > 0;
  if (forced) {
    const event = content.eventsById[forced];
    return event && (drafts || !event.draft) && (settlement || !event.settlement) && withMate(event) ? event : null;
  }
  const rng = createRng(`${seed}:event`);
  if (!rng.chance(eventChance(content, hunt.minutes))) return null;
  const open = eventsIn(hunt.areaId, drafts, content, settlement, met, strangers).filter(withMate);
  return open.length ? rng.weighted(open, (event) => event.weight ?? 1) : null;
}

// The companions of the exploration a companion's errand (817.7: „Gdy
// towarzysz z relacją co najmniej Zaufanie idzie na wyprawę”) may come
// with: those who went and are still standing, at `companion.minRelation`
// points of relation or more, whose errand has not been settled yet (a
// companion sent on alone or gone with settles it, one told to go on not).
// `mates`: { id, name, appearance, classId, story, relation, errand, fainted }.
/**
 * @param {GameEvent} event
 * @param {Mate[]} [mates]
 * @returns {Mate[]}
 */
export const errandMates = (event, mates = []) =>
  event.companion ? mates.filter((mate) => !mate.fainted && (mate.relation ?? 0) >= event.companion.minRelation && !mate.errand) : [];

// The companion an errand comes with, drawn from the exploration's seed, or
// null for an event of no companion.
/**
 * @param {GameEvent} event
 * @param {string} seed
 * @param {Mate[]} [mates]
 * @returns {Mate | null}
 */
export function eventMate(event, seed, mates = []) {
  const open = errandMates(event, mates);
  return open.length > 0 ? createRng(`${seed}:event:mate`).pick(open) : null;
}

// A text of a companion's errand in its words: {name} its name, [a|b] the
// form for her and for him.
/**
 * @param {string} text
 * @param {Mate | null} mate
 * @returns {string}
 */
const personal = (text, mate) => (mate && typeof text === 'string' ? gendered(text.replaceAll('{name}', mate.name), mate.appearance) : text);

// An option's price in gold (`goldPerLevel` for each level of the
// character: the beggar's coins, the leshy's bread and coins), paid from the
// purse, the character's gold with the exploration's.
/**
 * @param {Option} option
 * @param {number} level
 * @returns {number}
 */
export const optionCost = (option, level) => (option.goldPerLevel ? Math.round(option.goldPerLevel * level) : 0);

// Why the character cannot take an option, or null: one of `classes` only
// (the exorcism, the Kleryk's and its evolutions'; the others see it greyed
// out, question 223 B), or a price above the purse.
/**
 * @param {Option} option
 * @param {Who} who
 * @param {Content} content
 * @returns {{ code: string, text: string } | null}
 */
export function optionLock(option, { classId, level, purse }, content) {
  if (option.classes && !option.classes.includes(classId)) {
    const classes = option.classes.map((/** @type {string} */ id) => content.classesById[id].name).join(word(content, ' i '));
    return { code: 'class_only', text: word(content, 'tylko {classes}', { classes }) };
  }
  if (optionCost(option, level) > purse) return { code: 'not_enough_gold', text: word(content, 'za mało złota') };
  return null;
}

// What the options of a path cost together, at the character's level.
/**
 * @param {Step[]} steps
 * @param {number} level
 * @returns {number}
 */
export const pathCost = (steps, level) => steps.reduce((sum, step) => sum + optionCost(step.option, level), 0);

// The choices made so far as the player reads them: each option and what it
// led to, its price so far as {cost}.
/**
 * @param {Step[]} steps
 * @param {number} level
 * @param {Mate | null} [mate]
 * @returns {{ label: string, text: string }[]}
 */
const stepsView = (steps, level, mate = null) =>
  steps.map((step, index) => ({
    label: personal(step.option.label, mate),
    text: personal(step.outcome.text.replaceAll('{cost}', String(pathCost(steps.slice(0, index + 1), level))), mate),
  }));

// An event as the player sees it: who, where, the text and the options. An
// event of any land (scene "land") stands in the land of the exploration's
// inner region (`area`), on its background (the author: "Tu byłoby używane tło
// danej krainy"). For the character (`who`: its class, level and purse) an
// option shows its price and why it is locked. Further on (`walk`, from
// eventChoices), the choices made so far come with their texts, and the
// options are those of the last one; what they cost is already out of the
// purse.
// A companion's errand (`mate`, eventMate) tells its story's title and text
// in the companion's words, and shows the companion instead of a figure.
/**
 * @param {GameEvent} event
 * @param {Area | null} [area]
 * @param {Who | null} [who]
 * @param {Content | null} [content]
 * @param {Walk | null} [walk]
 * @param {Mate | null} [mate]
 */
export const eventView = (event, area = null, who = null, content = null, walk = null, mate = null) => {
  const level = who?.level ?? 1;
  const spent = walk && who ? pathCost(walk.steps, level) : 0;
  const story = event.companion && mate ? event.cases[mate.story % event.cases.length] : null;
  return {
    id: event.id,
    title: personal(story?.title ?? event.title, mate),
    art: event.art,
    scene: event.scene === 'land' ? null : event.scene,
    ...(event.scene === 'land' && { land: area?.regionId ?? null }),
    figure: event.figure,
    text: personal(story?.text ?? event.text, mate),
    ...(story && mate && { companion: { id: mate.id, name: mate.name, classId: mate.classId, appearance: mate.appearance, form: mate.form ?? null } }),
    ...(walk && walk.steps.length > 0 && { steps: stepsView(walk.steps, level, mate) }),
    options: (walk?.options ?? event.options).map((/** @type {Option} */ option) => {
      const cost = who ? optionCost(option, who.level) : 0;
      const lock = who && content ? optionLock(option, { ...who, purse: who.purse - spent }, content) : null;
      return { id: option.id, label: personal(option.label, mate), ...(cost > 0 && { cost }), ...(lock && { locked: lock.text }) };
    }),
  };
};

// The case behind an event, drawn from the exploration's seed, or the one
// "Testuj zdarzenia" chose (`forced`); null for an event without cases. A
// companion's errand is the case of the companion's story (`mate`). An event
// with a first case (`firstCase`: Jagna in the bog, 817.1: „Jagnę spotkamy
// jednorazowo tylko, a reszta przypadków to będzie Topielica”) comes in it
// the first time the character meets the event (`met`: the ids of the events
// met before), and in one of the others after.
/**
 * @param {GameEvent} event
 * @param {string} seed
 * @param {string | null} [forced]
 * @param {{ met?: string[], mate?: Mate | null }} [known]
 * @returns {Case | null}
 */
export function eventCase(event, seed, forced = null, { met = [], mate = null } = {}) {
  if (!event.cases) return null;
  /** @type {Case[]} */
  const cases = event.cases;
  if (forced) return cases.find((candidate) => candidate.id === forced) ?? null;
  if (event.companion) return mate ? cases[mate.story % cases.length] : null;
  if (event.firstCase) {
    if (!met.includes(event.id)) return cases.find((candidate) => candidate.id === event.firstCase) ?? null;
    const rest = cases.filter((candidate) => candidate.id !== event.firstCase);
    return createRng(`${seed}:event:case`).weighted(rest, (candidate) => candidate.weight);
  }
  return createRng(`${seed}:event:case`).weighted(cases, (candidate) => candidate.weight);
}

// What an option leads to: its outcome in the case, or its own; either may
// be a list of outcomes, drawn from by weight. Further on, the case names
// the outcome by the option's path (`key`, "lead/look"). A case's further
// choice without options tells it its own way, with the option's options.
/**
 * @param {Option} option
 * @param {Case | null} chosen
 * @param {string} [key]
 * @returns {Outcome | Outcome[]}
 */
export function eventOutcome(option, chosen, key = option.id) {
  const own = option.outcome;
  const found = chosen?.outcomes[key] ?? own;
  if (!Array.isArray(found) && found?.kind === 'choice' && !found.options && own?.kind === 'choice') return { ...own, ...found };
  return found;
}

// A path of options chosen one after another (their ids): the case, each
// step's option and outcome, and the options it stands before now, or null
// once it has ended (its last outcome is not a further choice). Null for a
// path the event does not have. Each step's outcome of a list is drawn as
// at the event's end (resolveEvent), the same each time.
/**
 * @param {GameEvent} event
 * @param {string[]} path
 * @param {{ seed: string, caseId?: string | null, endingId?: string | null, drafts?: boolean, met?: string[], mate?: Mate | null }} walk
 * @returns {Walk | null}
 */
export function eventChoices(event, path, { seed, caseId = null, endingId = null, drafts = false, met = [], mate = null }) {
  const chosen = eventCase(event, seed, caseId, { met, mate });
  /** @type {Option[] | null} */
  let options = event.options;
  /** @type {Step[]} */
  const steps = [];
  for (const id of path) {
    const option = options?.find((candidate) => candidate.id === id);
    if (!option) return null;
    const key = [...steps.map((step) => step.option.id), id].join('/');
    const found = eventOutcome(option, chosen, key);
    const outcome = Array.isArray(found) ? listOutcome(found, { endingId, drafts }, createRng(`${seed}:event:${key}`)) : found;
    steps.push({ option, outcome, key });
    options = outcome.kind === 'choice' ? outcome.options : null;
  }
  return { chosen, steps, options };
}

// Every outcome a case leads to (`chosen`, or none), further choices' too,
// each list with all its outcomes.
/**
 * @param {GameEvent} event
 * @param {Case | null} chosen
 * @returns {Outcome[]}
 */
export function caseOutcomes(event, chosen) {
  /** @type {Outcome[]} */
  const all = [];
  /**
   * @param {Option[]} options
   * @param {string[]} prefix
   */
  const walk = (options, prefix) => {
    for (const option of options) {
      const path = [...prefix, option.id];
      for (const outcome of [eventOutcome(option, chosen, path.join('/'))].flat()) {
        all.push(outcome);
        if (outcome?.kind === 'choice' && outcome.options) walk(outcome.options, path);
      }
    }
  };
  walk(event.options, []);
  return all;
}

// Every outcome of an event, in each of its cases.
/**
 * @param {GameEvent} event
 * @returns {Outcome[]}
 */
export const eventOutcomes = (event) => (event.cases ? event.cases.flatMap((/** @type {Case} */ one) => caseOutcomes(event, one)) : caseOutcomes(event, null));

// One outcome of a list: the one "Testuj zdarzenia" chose (`endingId`), or
// one drawn by weight. A draft, an outcome the author has not approved yet,
// is there only where `drafts` are on (the test version).
/**
 * @param {Outcome[]} list
 * @param {{ endingId?: string | null, drafts?: boolean }} chosen
 * @param {Rng} rng
 * @returns {Outcome}
 */
function listOutcome(list, { endingId, drafts }, rng) {
  const open = list.filter((one) => drafts || !one.draft);
  return open.find((one) => one.id === endingId) ?? rng.weighted(open, (one) => one.weight);
}

// What an item found on an event may be, as for the exploration's finds.
/**
 * @param {Record<string, any>} character
 * @param {Record<string, any>[]} equipped
 * @param {Area} area
 * @param {Content} content
 */
function lootRules(character, equipped, area, content) {
  const { otherClass } = content.balance.items;
  const otherClassShare = character.level >= otherClass.fromLevel ? otherClass.share : 0;
  return { filled: new Set(equipped.map((item) => item.slot)), classId: gearKey(character.classId, character.evolution, content), maxClassLevel: area.maxLevel, area, otherClassShare };
}

// Herbs the character's Zielarstwo knows, once it is open, or none.
/**
 * @param {Record<string, any>} character
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
function herbsKnown(character, content) {
  const profession = content.gathering && content.professionsById[content.gathering.profession];
  if (!profession || !professionOpen(profession, character.level, content)) return [];
  return knownHerbs(professionState(character.professions, content.gathering.profession).level, content);
}

// Resources lost, as "Drewno −12, Kamień −5".
/**
 * @param {Record<string, number>} lost
 * @param {Content} content
 * @returns {string}
 */
const resourceLoss = (lost, content) =>
  Object.entries(lost)
    .map(([id, count]) => `${content.resourcesById[id].name} −${count}`)
    .join(', ');

// The exploration with the event's outcome for the option chosen, at the
// exploration's end, in the event's case (`caseId` from "Testuj zdarzenia",
// or drawn), with the outcome of a list that "Testuj zdarzenia" chose
// (`endingId`) or a drawn one, drafts only with `drafts`: the outcome's
// text, and what it brings. The option's price ({cost} in the texts) is paid
// from the purse, the character's gold (`purse`) with the exploration's,
// unless the outcome takes the gold another way (`free`); what the event
// takes from the purse is the exploration's `spent`.
//
// A reward is gold (`gold` times rewards.goldPerLevel at the character's
// level, ±25%), an item at the character's level of a rarity drawn from
// `itemRarities`, `herbs` for the bag (the Kwiat paproci), kept in the
// exploration's `herbs`, or `herbsKnown.count` herbs the character's
// Zielarstwo knows ({herbs}), and without Zielarstwo gold (`herbsKnown.gold`,
// told by its goldText), the XP of beating `xpFoes` at the character's level
// ({xp}), reputation with brotherhoods of the Osada (`reputation`), or today's
// rumor of an elite or a champion (`rumor`: the one the server passes, told
// with {area} and {creature}; noRumorText without one). It may also be a
// buff for the next explorations, as a potion for a time gives (`buff`, also
// a curse), or free stat points (`points`). A loss takes `goldShare` of the
// purse, at most `goldCapPerLevel` gold a level, or `resourcesShare` of the
// resources the exploration gathered, told by `lossText` ({gold},
// {resources}) when anything was lost. A faint loses `goldLoss` of the
// exploration's gold, told by `lossText` when anything was lost.
//
// A fight is against the foes at the character's level, with the
// character's HP of the exploration's end. In an ambush the foes all move first; a speed bonus
// makes the character quicker. Won, the fight pays as one of the
// exploration's reference fights does, the foes leave gold and, with
// itemChance, now and then an item, and `win` adds gold or an item of its
// rarities (told by its text, {item}); lost, the character faints (or, in a
// safe place, only gets away) as after a lost fight on the way. The week
// the exploration set out in (`hunt.week`, weeks.js) works in the fight as
// on the way: its share of the foes' XP and gold, of the chance of their
// item and of the character's stats; a reward with no fight gives just what
// its text names ("+15 reputacji u Kompanii Kupców").
/**
 * @param {{ hunt: Hunt, event: GameEvent, optionId: string | string[], caseId?: string | null, endingId?: string | null, drafts?: boolean, character: Record<string, any>, equipped: Record<string, any>[], name: string, seed: string, purse?: number, rumor?: { areaId: string, monsterId: string } | null, companions?: Record<string, any>[], potions?: Record<string, number>, healBelow?: number, buffs?: Record<string, Record<string, any>>, trophies?: Record<string, number>, met?: string[], mate?: Mate | null }} input
 * @param {Content} content
 * @returns {Hunt}
 */
export function resolveEvent(
  {
    hunt,
    event,
    optionId,
    caseId = null,
    endingId = null,
    drafts = false,
    character,
    equipped,
    name,
    seed,
    purse = 0,
    rumor = null,
    companions = [],
    potions = {},
    healBelow,
    buffs = {},
    trophies = {},
    met = [],
    mate = null,
  },
  content,
) {
  // `optionId` is the option chosen, or the path of options to it when the
  // event led to further choices (eventChoices).
  const path = [optionId].flat();
  const before = eventChoices(event, path.slice(0, -1), { seed, caseId, endingId, drafts, met, mate });
  const option = before?.options?.find((candidate) => candidate.id === path.at(-1));
  // The server takes only a path the event has (eventChoices), so this is
  // never met there.
  if (!before || !option) throw new Error(`No option ${path.join('/')} in the event ${event.id}.`);
  const chosen = before.chosen;
  const key = path.join('/');
  const t = hunt.minutes * 60000;
  const rng = createRng(`${seed}:event:${key}`);
  const found = eventOutcome(option, chosen, key);
  const outcome = Array.isArray(found) ? listOutcome(found, { endingId, drafts }, rng) : found;
  const area = content.areasById[hunt.areaId];
  // Every option of the path has its price, unless the outcome takes the
  // gold another way.
  const cost = outcome.free ? 0 : pathCost(before.steps, character.level) + optionCost(option, character.level);
  const spent = (hunt.spent ?? 0) + cost;
  // A companion's errand speaks of the companion (`mate`) in its words.
  /**
   * @param {string} text
   * @param {Record<string, string | number>} [values]
   */
  const fill = (text, values = {}) => personal(Object.entries({ cost, ...values }).reduce((done, [key, value]) => done.replaceAll(`{${key}}`, String(value)), text), mate);
  const steps = stepsView(before.steps, character.level, mate);
  const shown = eventView(event, area, null, null, null, mate);
  const label = personal(option.label, mate);
  const tell = (/** @type {string} */ text) => ({ t, type: 'event', text: `${shown.title}. ${[...steps.map((step) => `${step.label}: ${step.text}`), `${label}: ${text}`].join(' ')}` });
  const view = (/** @type {string} */ text) => ({
    ...shown,
    case: chosen?.id ?? null,
    ...(steps.length > 0 && { steps }),
    option: { id: option.id, label, text },
    fight: null,
    ...(cost > 0 && { cost }),
  });
  // What an event gives besides (818.3, 818.4): relation with residents of
  // the Osada (`relation`, points by resident), and for a companion's errand
  // the companion's relation (`companion.relation`: points, or "next", its
  // next standing at once) and its errand settled (`companion.errand`).
  // A won fight may also leave a blessing or a curse for the next fights
  // (`buff`) and free stat points (`points`), as a reward does (951.2: the
  // knight-errant's blessing, 951.7: the souls' thanks).
  const ties = (/** @type {Record<string, any> | undefined} */ gives) => ({
    ...(gives?.relation && { relation: gives.relation }),
    ...(gives?.companion && mate && { companion: { id: mate.id, ...gives.companion } }),
    ...(gives?.buff && { buff: gives.buff }),
    ...(gives?.points && { points: gives.points }),
  });
  const goldOf = (/** @type {number} */ times) => Math.round(content.balance.rewards.goldPerLevel * character.level * times * rng.float(0.75, 1.25) * lateRewards(character.classLevel ?? 0, content));
  const itemOf = (/** @type {Record<string, number>} */ rarities) => {
    const [rarityId] = rng.weighted(Object.entries(rarities), ([, weight]) => weight);
    return randomItem(character.level, rng, content, { ...lootRules(character, equipped, area, content), rarityId });
  };

  if (outcome.kind === 'none') {
    const text = fill(outcome.text);
    return { ...hunt, spent, entries: [...hunt.entries, tell(text)], event: view(text) };
  }

  if (outcome.kind === 'faint') {
    const lost = Math.min(hunt.gold, Math.max(hunt.gold > 0 ? 1 : 0, Math.round(hunt.gold * outcome.goldLoss)));
    const text = fill(lost > 0 ? `${outcome.text} ${outcome.lossText}` : outcome.text, { gold: lost });
    return { ...hunt, spent, gold: hunt.gold - lost, entries: [...hunt.entries, tell(text)], event: { ...view(text), loss: { gold: lost } } };
  }

  if (outcome.kind === 'loss') {
    const left = Math.max(0, purse + hunt.gold - spent);
    const cap = outcome.goldCapPerLevel ? outcome.goldCapPerLevel * character.level : Infinity;
    const gold = outcome.goldShare ? Math.min(left, Math.round(Math.min(left * outcome.goldShare, cap))) : 0;
    /** @type {Record<string, number>} */
    const resources = {};
    /** @type {Record<string, number>} */
    const lost = {};
    for (const [id, amount] of /** @type {[string, number][]} */ (Object.entries(hunt.resources ?? {}))) {
      const taken = Math.round(amount * (outcome.resourcesShare ?? 0));
      if (taken > 0) lost[id] = taken;
      if (amount - taken > 0) resources[id] = amount - taken;
    }
    const any = gold > 0 || Object.keys(lost).length > 0;
    const text = fill(any ? `${outcome.text} ${outcome.lossText}` : outcome.text, { gold, resources: resourceLoss(lost, content) });
    return {
      ...hunt,
      spent: spent + gold,
      ...(outcome.resourcesShare && { resources }),
      entries: [...hunt.entries, tell(text)],
      event: { ...view(text), loss: { gold, resources: lost } },
    };
  }

  if (outcome.kind === 'reward') {
    // A stake won back (`stakeBack` times what the option cost: the dice by
    // the fire, 817.5: „Za wygraną zgarniesz podwójną stawkę”).
    let gold = (outcome.gold ? goldOf(outcome.gold) : 0) + (outcome.stakeBack ? Math.round(cost * outcome.stakeBack) : 0);
    const items = [...hunt.items];
    const item = outcome.itemRarities ? itemOf(outcome.itemRarities) : null;
    if (item) items.push(item);
    /** @type {Record<string, number>} */
    const herbs = { ...hunt.herbs };
    /** @type {Record<string, number>} */
    const given = { ...outcome.herbs };
    let told = outcome.text;
    if (outcome.herbsKnown) {
      const known = herbsKnown(character, content);
      if (known.length > 0) {
        for (let i = 0; i < outcome.herbsKnown.count; i++) {
          const herb = rng.pick(known);
          given[herb.id] = (given[herb.id] ?? 0) + 1;
        }
      } else {
        gold += goldOf(outcome.herbsKnown.gold);
        told = outcome.herbsKnown.goldText;
      }
    }
    for (const [id, count] of Object.entries(given)) herbs[id] = (herbs[id] ?? 0) + count;
    const xp = outcome.xpFoes ? Math.round(outcome.xpFoes.reduce((/** @type {number} */ sum, /** @type {string} */ id) => sum + monsterXp(content.monstersById[id], character.level, content), 0) * (1 + content.balance.hunt.soloXpBonus)) : 0;
    const heard = outcome.rumor ? rumor : null;
    if (outcome.rumor && !heard) told = outcome.noRumorText;
    // A brotherhood's event that pleases its master (3380): their hearts on
    // the glade grow with it (likedOnTheWay in brotherhood-life.js).
    const master = outcome.reputation?.[event.brotherhood ?? ''] ? content.settlement?.brotherhoodsModule?.masters.find((/** @type {Record<string, any>} */ one) => one.brotherhood === event.brotherhood) : null;
    if (master) told = `${told} ${say(content.texts, 'brotherhoodLiked', 0, { name: master.name })}`;
    const text = fill(told, {
      gold,
      item: item ? itemName(item, content) : '',
      herbs: countList(given, content.herbsById),
      xp,
      area: heard ? content.areasById[heard.areaId].name : '',
      creature: heard ? content.monstersById[heard.monsterId].counted[0] : '',
    });
    const herbsGiven = Object.keys(given).length > 0;
    return {
      ...hunt,
      spent,
      gold: hunt.gold + gold,
      xp: hunt.xp + xp,
      items,
      ...(herbsGiven && { herbs }),
      entries: [...hunt.entries, tell(text)],
      event: {
        ...view(text),
        reward: {
          gold,
          item: item ? items.length - 1 : null,
          herbs: herbsGiven ? given : null,
          ...(xp > 0 && { xp }),
          ...(outcome.buff && { buff: outcome.buff }),
          ...(outcome.points && { points: outcome.points }),
          ...(outcome.reputation && { reputation: outcome.reputation }),
          ...(heard && { rumor: heard }),
          ...ties(outcome),
        },
      },
    };
  }

  const texts = content.texts;
  // The companions who went on the exploration and are still standing fight
  // beside the character, each with the HP it ended the exploration with (hpKept;
  // the author, 5.11.2026: "nie walczył w zdarzeniu to taki błąd") and full
  // mana, as in each fight on the way (hunt.js). With them the foes grow as
  // on the exploration; a character alone meets foes with only a share of
  // the late and end game's growth (438.3 A).
  /** @type {Map<string, Record<string, any>>} */
  const ended = new Map((hunt.companions ?? []).map((/** @type {Record<string, any>} */ one) => [one.id, one]));
  const mates = companions.flatMap((companion, index) => {
    const end = ended.get(companion.id);
    if (!end || end.fainted || end.hpEnd <= 0) return [];
    const unit = companionCombatant(companion, { area, id: `a${index + 1}`, level: character.level, classLevel: character.classLevel }, content);
    return [{ id: companion.id, unit: { ...unit, hp: hpKept(/** @type {any} */ (end), unit) } }];
  });
  // From the character's class level 250 they are stronger (the myth game,
  // monsterCombatant).
  const growth = mates.length > 0 ? {} : { growth: content.balance.monsters.soloGrowth };
  /** @type {Record<string, any>[]} */
  const enemies = encounterCombatants({ members: outcome.foes.map((/** @type {string} */ monsterId) => ({ monsterId, level: character.level })) }, content, {
    ...growth,
    classLevel: character.classLevel ?? 0,
  });
  // The potions the character still carries of those taken along, its
  // strengthening potions still working (in their number of the first
  // fights) and its trophies work in the event's fight as on the way (the
  // author, 5.11.2026: "niech towarzysze i mikstury działają też na walkach
  // ze zdarzeń").
  const left = Object.fromEntries(
    Object.entries(potions)
      .map(([id, count]) => /** @type {[string, number]} */ ([id, count - (hunt.potionsUsed?.[id] ?? 0)]))
      .filter(([, count]) => count > 0),
  );
  const kit = fightPotions(left, healBelow ?? content.potionUse?.healBelow, content);
  /** @type {Record<string, number>} */
  const on = {};
  for (const [kind, window] of Object.entries(buffs)) {
    if (Number.isFinite(window.fights) ? hunt.fights.length < window.fights : t < window.ms) on[kind] = window.bonus;
  }
  const fighter = weekFighter(character, hunt.week);
  const player = playerCombatant({ character: fighter, equipped, hp: hunt.hpEnd, name, area }, content);
  const armed = fightingPlayer({ unit: player, character: fighter, equipped, name, area, hp: hunt.hpEnd, mana: hunt.manaEnd ?? null, on, kit, trophies }, content);
  const ally = { ...armed, ...(outcome.speedBonus && { speed: armed.speed * (1 + outcome.speedBonus) }) };
  const allies = [ally, ...mates.map((mate) => mate.unit)];
  /** @type {Record<string, any>} */
  const fight = simulateFight({ allies, enemies, rng, content, record: true, trait: area.trait, ambush: outcome.ambush === true });
  const hpOf = (/** @type {Record<string, any>} */ unit) => Math.max(0, fight.units.find((/** @type {Record<string, any>} */ one) => one.id === unit.id).hp);
  // The potions drunk in it, and the fights of the strengthening ones.
  const potionsUsed = { ...(hunt.potionsUsed ?? {}) };
  for (const id of fight.drunk) potionsUsed[id] = (potionsUsed[id] ?? 0) + 1;
  const buffFights = { ...(hunt.buffFights ?? {}) };
  for (const kind of Object.keys(on)) buffFights[kind] = (buffFights[kind] ?? 0) + 1;
  const companionsAfter = hunt.companions?.map((/** @type {Record<string, any>} */ one) => {
    const mate = mates.find((candidate) => candidate.id === one.id);
    return mate ? { ...one, hpEnd: hpOf(mate.unit), maxHp: mate.unit.maxHp, fainted: hpOf(mate.unit) <= 0 } : one;
  });
  const index = hunt.fights.length;
  const hpBefore = hunt.hpEnd;
  let hpNow = fight.units.find((/** @type {Record<string, any>} */ unit) => unit.id === ally.id).hp;
  // The character's mana as the fight began (the exploration's, never above
  // its most) and as it ended, where the fight counted it, as on the way
  // (hunt.js), for the report's line under the fight (21.11.2026).
  const manaBefore = Math.min(ally.maxMana ?? 0, ally.mana ?? ally.maxMana ?? 0);
  const manaAfter = fight.units.find((/** @type {Record<string, any>} */ unit) => unit.id === ally.id).mana;
  const summary = {
    index,
    t,
    elite: false,
    champion: false,
    tough: false,
    event: true,
    enemies: enemies.map((enemy) => ({ name: enemy.name, level: enemy.level, monsterId: enemy.monsterId })),
    won: fight.won,
    hpBefore,
    hpAfter: hpNow,
    ...(manaAfter !== undefined && { manaBefore, manaAfter }),
    xp: 0,
    gold: 0,
    materials: {},
    chests: /** @type {number[]} */ ([]),
    recovered: 0,
    allies: allies.map((unit) => combatantView(unit, enemies[0].level, content)),
    enemiesView: enemies.map((enemy) => combatantView(enemy, ally, content)),
    events: fight.events,
  };
  const enemyList = enemies.map((enemy) => word(content, '{name} (poz. {level})', { name: enemy.name, level: enemy.level })).join(', ');
  const lines = [fill(outcome.start.replace('{enemies}', enemyList))];
  for (const mate of mates.filter((one) => hpOf(one.unit) <= 0)) lines.push(say(texts, 'companionDown', index, { name: mate.unit.name }));
  const items = [...hunt.items];
  let { result } = hunt;

  if (fight.won === true) {
    const { rewards } = content.balance;
    const loot = lootRules(character, equipped, area, content);
    let fightXp = 0;
    let fightGold = 0;
    for (const enemy of enemies) {
      const foe = content.monstersById[enemy.monsterId];
      fightXp += monsterXp(foe, enemy.level, content) * enemy.groupFactor;
      fightGold += rewards.goldPerLevel * enemy.level * foe.reward.gold * rng.float(0.5, 1.5) * enemy.groupFactor * weekFactor(hunt.week, 'gold') * lateRewards(character.classLevel ?? 0, content);
      if (rng.chance(weekChance(outcome.itemChance ?? 0, hunt.week, 'items'))) summary.chests.push(items.push(randomItem(enemy.level, rng, content, loot)) - 1);
    }
    // What the win leaves besides: the offerings' silver, the leshy's gift.
    if (outcome.win?.gold) fightGold += goldOf(outcome.win.gold);
    const won = outcome.win?.itemRarities ? itemOf(outcome.win.itemRarities) : null;
    // Each companion who fought takes its share, as on the exploration.
    summary.xp = Math.round(fightXp * (1 + content.balance.hunt.soloXpBonus) * (1 - mates.length * content.settlement.companions.xpCost) * weekFactor(hunt.week, 'xp'));
    summary.gold = Math.round(fightGold);
    summary.recovered = Math.round((player.maxHp - hpNow) * player.recovery);
    hpNow += summary.recovered;
    lines.push(say(texts, 'victory', index), word(content, 'HP: {before} → {after}. +{xp} XP, +{gold} złota.', { before: hpBefore, after: summary.hpAfter, xp: summary.xp, gold: summary.gold }));
    summary.chests.forEach((itemIndex, i) => lines.push(say(content.events.texts, 'loot', i, { item: itemName(items[itemIndex], content) })));
    if (won) {
      summary.chests.push(items.push(won) - 1);
      lines.push(fill(outcome.win.text.replace('{item}', itemName(won, content))));
    } else if (outcome.win?.text) lines.push(fill(outcome.win.text));
    if (summary.recovered > 0) lines.push(say(texts, 'recover', index, { hp: summary.recovered }));
  } else {
    result = fight.won === false && !area.safe ? 'fainted' : 'escaped';
    hpNow = fight.won === false ? Math.max(1, Math.round(player.maxHp * content.balance.hunt.hpAfterFaint)) : Math.max(1, hpNow);
    lines.push(say(texts, fight.won === null ? 'draw' : result === 'fainted' ? 'defeat' : 'escape', index, { target: name }));
    // A companion's errand fought and not won is settled too, without the
    // next standing (`lose`; 817.7: „Każda sprawa zdarza się jeden raz”).
    if (outcome.lose?.text) lines.push(fill(outcome.lose.text));
    summary.hpAfter = hpNow;
  }

  // The character's mana at the end (1220 B), with the rest after a won
  // fight, as on the way (restedMana).
  const manaLeft = manaAfter ?? hunt.manaEnd ?? null;
  const manaEnd = fight.won === true ? restedMana(manaLeft, ally.maxMana ?? 0, content, area.trait) : manaLeft;
  const told = fill(outcome.text);
  // A won fight gives what its win names besides (ties), and one not won
  // what its `lose` names (a companion's errand settled).
  const given = ties(fight.won === true ? outcome.win : outcome.lose);
  return {
    ...hunt,
    spent,
    result,
    xp: hunt.xp + summary.xp,
    gold: hunt.gold + summary.gold,
    items,
    hpEnd: hpNow,
    ...(manaEnd !== null && { manaEnd }),
    potionsUsed,
    buffFights,
    ...(companionsAfter && { companions: companionsAfter }),
    fights: [...hunt.fights, summary],
    entries: [...hunt.entries, tell(told), { t, type: 'fight', fight: index, text: lines.join(' ') }],
    // The report opens on the event's fight.
    keyFight: { index },
    event: { ...view(told), fight: index, ...(Object.keys(given).length > 0 && { reward: given }) },
  };
}
