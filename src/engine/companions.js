// @ts-check
// Companions (the Osada, part II, questions 104–113): the Karczma's
// innkeeper has four candidates a week, each with a class, two or three
// traits, two of its class's skills and a short story (data/settlement.json,
// `companions`). A companion hired goes on the character's explorations as
// a second member of the party, with its traits and the items the player
// puts on it. Without wages (question 110). Fainted in a fight, it is
// wounded until the character has rested to full HP (the author: "Niech
// rany towarzyszy goją się wraz z ranami postaci").
//
// Since 1287 B (1.12.2026; the author: „Potrzebny jest także mocny rework
// towarzyszy, bo na wyższych poziomach oni się do niczego nie nadają”, and a
// player: „Możliwość założenia większej ilości przedmiotów i sprawdzenie
// statystyk towarzyszy, żeby było to bardziej zbliżone do drużyny”) a
// companion counts in every fight at its character's level and class level
// (companionAt): the points of those levels spread by its class, its HP and
// mana, its skills, one level more every skillStep class levels, and the
// form of its line its character's class level has reached (896 A: by
// itself, along the path of the first skill on its card; the form's name,
// trait, growth and two skills, its own look). It wears an item in every
// slot the character has but the Rdzeń, by the character's own rules
// (companionWearBlock), and an item of another class's kind its form's
// gear no longer takes is made into the form's own, as a character's
// (regearItem, 988). So it has no XP of its own, no catching up and no
// paid training any more.
//
// Stored in the Osada: { id, name, appearance, classId, traits, skills,
// profession, story, gear: [items], relation, told, talkedOn, wounded,
// giftWeek, stays }. An item of `gear` the player gave from the bag is
// marked `given`; `stays` marks one told to stay in the Kwatery
// (companionStays). A companion hired before 1287 B still keeps its own
// `level`, `xp` and `trained`, which nothing reads any more.

import { classLevelFactor, playerCombatant } from './combatant.js';
import { evolutionName, evolutionOf, nextFormOf } from './evolutions.js';
import { armorPierce, cappedChance, critChance, hpGrowth, reduction, weaponSpell } from './formulas.js';
import { autoPointsOf, gearKey } from './gear.js';
import { bareIn, combatValues, equipVerdict, formPower, gearVerdict, healingForce, manaShield, ownRecovery, powerGear, powerOf, powerVerdict, summonBlows, summonGuard } from './preview.js';
import { bareItem, baseClassLevel, canUse, equipBlock, generateItem, isImproved, levelFits, regearItem, wearLevelFor, wornNow } from './items.js';
import { explorationGold } from './mining.js';
import { questPeriod, samePeriod, zoneMidnight } from './quests.js';
import { createRng } from './rng.js';
import { topLevel } from './skills.js';
import { autoDistribute, computeStats } from './stats.js';
import { word } from './text.js';
import { weekCount, weekFactor } from './weeks.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Companion A hired companion or a candidate, as the Osada keeps it. */
/** @typedef {Record<string, any>} Item An item as the gear keeps it. */
/** @typedef {{ code: string, message: string }} Block Why something cannot be done. */
/** @typedef {import('./rng.js').Rng} Rng */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
const tuning = (content) => content.settlement.companions;

// The skills of a class a candidate comes with: its own, not an
// evolution's (a form's come with the form, companionForm).
/**
 * @param {string} classId
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
const classSkills = (classId, content) => content.skills.filter((/** @type {Record<string, any>} */ skill) => skill.classId === classId);

// The class level a companion counts at: its character's, as companionAt
// puts it on it (1287 B); one taken without its character, its own level
// of before.
/**
 * @param {Companion} companion
 * @returns {number}
 */
export const companionClassLevel = (companion) => companion.classLevel ?? companion.level ?? 1;

// The companion as it is for its character (1287 B: „9 przedmiotów jak u
// gracza, walka na poziomie klasy postaci”): at the character's level and
// class level (`owner`: { level, classLevel }), and with the items it
// wears of a kind its form's gear no longer takes made into the gear's own,
// as a character's are at its evolution (regearItem in items.js; 1289: the
// Wielki Inkwizytor's kropidło into a miecz, the Nekromanta's sztylet into
// a kostur), so its weapon hits as its form's should. Without the levels,
// the levels it has (a companion stored before 1287 B its own).
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @returns {Companion}
 */
export function companionAt(companion, owner, content) {
  const at = companionLevels(companion, owner);
  const gear = regearedGear(at, content);
  return gear === companion.gear ? at : { ...at, gear };
}

// The companion at its character's levels alone, its gear as it is: all
// that who can wear what asks (companionWearBlock, companionWearFrom), so
// the bag's items, each asking it (2.12.2026), do not make its worn items
// into its form's gear anew every time (companionAt).
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @returns {Companion}
 */
function companionLevels(companion, owner) {
  const level = Math.max(1, Math.round(owner?.level ?? companion.level ?? 1));
  const classLevel = Math.max(1, Math.round(owner?.classLevel ?? companion.classLevel ?? level));
  return { ...companion, level, classLevel };
}

// The key of a companion's gear and build (gear.js): its class's, or its
// form's own where the form's line takes another class's gear (988).
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {string}
 */
export const companionGearKey = (companion, content) => gearKey(companion.classId, companionForm(companion, content)?.id ?? null, content);

// The companion's worn items made into its form's own gear where they are
// not (companionAt), or the same list when every one fits.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {Item[]}
 */
export function regearedGear(companion, content) {
  const worn = companion.gear ?? [];
  const key = companionGearKey(companion, content);
  let changed = false;
  const gear = worn.map((/** @type {Item} */ item) => {
    const made = regearItem(item, key, content);
    if (!made) return item;
    changed = true;
    return made;
  });
  return changed ? gear : worn;
}

// A skill's level at the companion's class level: the first at the
// skill's class level, one more every skillStep class levels, up to the
// skills' top level (1287 B: every 2 levels, before every 4). A form's
// skill (896 A) counts its levels from the class's first skill level, as
// the points of the class's skills come back for the form's at a
// character's evolution, so the companion's skills do not fall back to the
// first level when it evolves.
/**
 * @param {string} skillId
 * @param {number} classLevel
 * @param {Content} content
 * @returns {number}
 */
export function companionSkillLevel(skillId, classLevel, content) {
  const skill = content.skillsById[skillId];
  if (!skill || classLevel < skill.classLevel) return 0;
  const from = skill.evolution ? content.balance.skills.unlockClassLevel : skill.classLevel;
  return Math.min(topLevel(skill, content), 1 + Math.floor((classLevel - from) / tuning(content).skillStep));
}

// The form a companion has grown into (896 A; the author, 13.11.2026:
// "sam, bez wyboru, ścieżką pierwszej umiejętności ze swojej karty"): from
// the first evolution level (50) the first evolution of its class whose
// path is the first of its skills (else the second's), and at each later
// evolution level (100, 200…) the form that grows out of the one before,
// where the deployment has it, by the class level it counts at (its
// character's since 1287 B, companionAt). Null below the first evolution
// level or with the evolutions off. Its look is the form's own art where it
// is drawn (#371, companionFormId), never the character's portrait.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export function companionForm(companion, content) {
  const levels = content.balance.progression.classEvolutionLevels;
  const classLevel = companionClassLevel(companion);
  if (classLevel < levels[0]) return null;
  // The same class, skills and evolution levels reached give the same form,
  // for the evolutions the deployment has (`content.evolutions`, one list
  // for each of its states): kept, as the bag asks it for every item it
  // holds and each companion (wearFromOf).
  let known = formsCache.get(content.evolutions);
  if (!known) formsCache.set(content.evolutions, (known = new Map()));
  const key = `${companion.classId}|${companion.skills.join('|')}|${levels.filter((/** @type {number} */ level) => classLevel >= level).length}`;
  const kept = known.get(key);
  if (kept !== undefined) return kept;
  const firsts = content.evolutions.filter((/** @type {Record<string, any>} */ evolution) => evolution.classId === companion.classId && !evolution.from);
  /** @type {Record<string, any> | null} */
  let form = companion.skills.map((/** @type {string} */ id) => firsts.find((/** @type {Record<string, any>} */ evolution) => evolution.path === id)).find(Boolean) ?? null;
  for (let stage = 1; form && stage < levels.length && classLevel >= levels[stage]; stage++) {
    const next = nextFormOf(form, content);
    if (!next) break;
    form = next;
  }
  known.set(key, form);
  return form;
}
/** @type {WeakMap<Record<string, any>[], Map<string, Record<string, any> | null>>} */
const formsCache = new WeakMap();

// The id of the form a companion has at its character's levels (`owner`, as
// companionAt's), or null before its first evolution: the client shows its
// bust, figure, walk and ride in that form's look where they are drawn
// (#371: „musisz zrobić wszystkie ewolucje towarzyszy”), else in the forms'
// before it, else in its own. Null too for a companion as some views keep
// it, without its skills, whose path its form follows: only its look asks,
// which then stays its own.
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @returns {string | null}
 */
export const companionFormId = (companion, owner, content) =>
  Array.isArray(companion?.skills) ? (companionForm(companionLevels(companion, owner), content)?.id ?? null) : null;

// The skills a companion fights with: its form's two once it has evolved,
// else the two of its class it came with.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {string[]}
 */
export const companionSkills = (companion, content) => companionForm(companion, content)?.skills ?? companion.skills;

// The name a companion's class goes by: its form's (a woman's where it has
// one), else its class's; and the class's name beside a form's.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {{ name: string, base: string | null }}
 */
export function companionClassName(companion, content) {
  const form = companionForm(companion, content);
  const own = content.classesById[companion.classId]?.name ?? companion.classId;
  return form ? { name: evolutionName(form, companion.appearance), base: own } : { name: own, base: null };
}

// How many more materials from creatures a tracker's trait (the Łowca's
// Tropiciel and its later forms) brings on a trip: the most of the
// character's form and its companions' forms (896 A: a companion's form's
// trait works as a character's), counted once. The companions' forms at the
// character's class level (companionAt).
/**
 * @param {Record<string, any>} character
 * @param {Companion[]} companions
 * @param {Content} content
 * @returns {number}
 */
export function trackerMaterials(character, companions, content) {
  const traits = [evolutionOf(character, content)?.trait, ...companions.map((companion) => companionForm(companionAt(companion, character, content), content)?.trait)];
  return Math.max(0, ...traits.filter((trait) => trait?.kind === 'tracker').map((trait) => trait.params.materials));
}

// The gear a candidate comes with (question 108 B for the start; the
// player's items later): a common weapon of its class and the class's body
// armour, both at its level (its character's, 1287 B), bound to the
// account as all a companion wears (#418, #453).
/**
 * @param {string} classId
 * @param {number} level
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Item[]}
 */
function startingGear(classId, level, rng, content) {
  const cls = content.classesById[classId];
  /** @param {string} family */
  const firstOf = (family) =>
    content.bases.find((/** @type {Record<string, any>} */ base) => base.id === family) ??
    content.bases.find((/** @type {Record<string, any>} */ base) => (base.family ?? base.id) === family);
  const weapon = firstOf(cls.weapons[0]);
  const body = firstOf(cls.armor.at(-1));
  return [weapon, body].filter(Boolean).map((base) => ({ ...generateItem(/** @type {any} */ ({ baseId: base.id, level }), rng, content), bound: true }));
}

// This week's candidates (question 106: "czterech tylko"), the same all
// week for the character: drawn from its seed and the week. `taken` are
// the ids already hired, who no longer wait in the Karczma. `draw`: how
// many new draws the character paid for this week (890 B, candidateRedraw);
// each gives four others, with ids of their own, so a companion hired
// before keeps its id and hides no one of the new four. Each at the
// character's level (1287 B: a companion fights at its character's levels,
// so its werbunek and its gear go by them too). Each waiting candidate has
// a story of its own, none of the hired companions' (`busy`, their
// stories; #318, ownStories).
/**
 * @param {{ character: Record<string, any>, seed: string }} owner
 * @param {number} now
 * @param {Content} content
 * @param {string[]} [taken]
 * @param {number} [draw]
 * @param {number[]} [busy]
 * @returns {Companion[]}
 */
export function drawCandidates({ character, seed }, now, content, taken = [], draw = 0, busy = []) {
  const t = tuning(content);
  const week = questPeriod('weekly', now, content).key;
  const rng = createRng(draw > 0 ? `${seed}:candidates:${week}:${draw}` : `${seed}:candidates:${week}`);
  const used = new Set();
  /** @type {Companion[]} */
  const candidates = [];
  for (let index = 0; index < t.candidates; index++) {
    const classId = rng.pick(content.classes).id;
    const appearance = rng.pick(['female', 'male']);
    const names = t.names[appearance].filter((/** @type {string} */ name) => !used.has(name));
    const name = rng.pick(names);
    used.add(name);
    const level = Math.max(1, Math.min(content.balance.progression.maxLevel, character.level));
    // The draw that gave a level near the character's before 1287 B, kept
    // so the week's candidates keep the traits and skills they came with.
    rng.next();
    // Two traits, and now and then a third ("2–3 cechy", the design).
    const count = rng.chance(t.thirdTraitChance) ? 3 : 2;
    /** @type {string[]} */
    const traits = [];
    while (traits.length < count) {
      const trait = rng.pick(t.traits.filter((/** @type {Record<string, any>} */ one) => !traits.includes(one.id)));
      traits.push(trait.id);
    }
    // Two skills of its class (question 109: "dwie umiejetnosci klasy").
    const pool = classSkills(classId, content);
    /** @type {string[]} */
    const skills = [];
    while (skills.length < 2 && skills.length < pool.length) {
      skills.push(rng.pick(pool.filter((skill) => !skills.includes(skill.id))).id);
    }
    const profession = rng.pick(t.professions).id;
    const story = rng.int(0, t.stories.length - 1);
    const gear = startingGear(classId, level, rng, content);
    candidates.push({ id: draw > 0 ? `${week}:${draw}:${index}` : `${week}:${index}`, name, appearance, classId, level, traits, skills, profession, story, gear });
  }
  // The story drawn above stays a draw of its own, so the candidates keep
  // their names, traits and gear; only one met already moves on (ownStories).
  const stories = new Set(busy.filter(Number.isInteger).map((story) => story % t.stories.length));
  return candidates.filter((candidate) => !taken.includes(candidate.id)).map((candidate) => ownStory(candidate, stories, t.stories.length));
}

// A companion with a story none of `used` has: its own, or the next one
// free after it (the stories go round); `used` takes the story given. What
// it told of the story it had, its errand and its memory of that errand go
// with that story. One without a story (none in the game) stays as it is.
/**
 * @param {Companion} companion
 * @param {Set<number>} used
 * @param {number} count
 * @returns {Companion}
 */
function ownStory(companion, used, count) {
  if (!Number.isInteger(companion.story)) return companion;
  const own = companion.story % count;
  let story = own;
  while (used.has(story) && used.size < count) story = (story + 1) % count;
  used.add(story);
  if (story === own) return companion;
  const { told: _told, errand: _errand, recalled: _recalled, ...rest } = companion;
  return { ...rest, story };
}

// The hired companions, each with a story of its own (#318; the author,
// 13.12.2026: „Porozmawiaj ze wszystkimi” „nie zapisuje odpowiednich
// rozmów towarzyszom z Kwater”): before, each candidate drew its story by
// itself, so two hired could tell the same story word for word. The later
// of two takes the next story no earlier one has and tells it from its
// first piece, its errand still before it. The same list when all differ.
/**
 * @param {Companion[]} companions
 * @param {Content} content
 * @returns {Companion[]}
 */
export function ownStories(companions, content) {
  const count = tuning(content).stories.length;
  const used = new Set();
  const own = companions.map((companion) => ownStory(companion, used, count));
  return own.every((companion, index) => companion === companions[index]) ? companions : own;
}

// A new draw of the Karczma's candidates for gold (890 B; the players'
// idea passed on by the author, 12.11.2026: "losowanie towarzyszy za
// złoto", 2–3 times a week, "nie musi być tanie"): after `done` draws this
// week, the next one's gold, the gold of redraws.hours[done] hours of
// exploring at the character's `level` (explorationGold), and how many are
// left with it; null once redraws.perWeek are done.
/**
 * @param {number} level
 * @param {number} done
 * @param {Content} content
 * @returns {{ gold: number, left: number, perWeek: number } | null}
 */
export function candidateRedraw(level, done, content) {
  const { perWeek, hours } = tuning(content).redraws;
  if (done >= perWeek) return null;
  return { gold: Math.round(explorationGold(level, content) * hours[Math.min(done, hours.length - 1)]), left: perWeek - done, perWeek };
}

// What hiring one costs: goldPerLevel for each of its levels.
// What hiring costs at `points` of the relation with the innkeeper: the
// companion's level times goldPerLevel, times its standing's priceByStanding.
// Any standing may hire, a lower one for more (the author: "Nie uzależniaj
// możliwości a cenę werbunku od stopnia znajomości. Powinienem móc ale
// drożej niż na wyższym stopniu").
/**
 * @param {Companion} companion
 * @param {Content} content
 * @param {number} [points]
 * @returns {number}
 */
export function hireCost(companion, content, points = 0) {
  const { standings } = content.settlement;
  const standing = standings.findLast((/** @type {{ points: number }} */ one) => one.points <= points) ?? standings[0];
  return Math.round(companion.level * tuning(content).goldPerLevel * (tuning(content).priceByStanding[standing.id] ?? 1));
}

// The companion as the engine's character, at the levels it counts at
// (companionAt): the points of its level and class level spread by its
// class (the design: "automatyczny rozdział punktów według klasy"), or by
// its form's own spread where the form's line has one (988; before 1287 B
// the class's, so a Nekromanta put no point into its kostur's Intelekt),
// its skills at its class level, its class's place in the line, and its
// form once it has evolved (896 A), whose growth, trait and skills it takes
// as a character's evolution would.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function companionCharacter(companion, content) {
  const cls = content.classesById[companion.classId];
  const form = companionForm(companion, content);
  const classLevel = companionClassLevel(companion);
  const base = { classId: companion.classId, level: companion.level ?? classLevel, classLevel, points: {}, professions: {}, appearance: companion.appearance, ...(form && { evolution: form.id }) };
  /** @type {[string, number][]} */
  const levels = (form?.skills ?? companion.skills).map((/** @type {string} */ id) => [id, companionSkillLevel(id, classLevel, content)]);
  const skills = Object.fromEntries(levels.filter(([, level]) => level > 0));
  // A companion has no professions and gets a part of the HP of its level
  // alone (levelHp, formulas.js), by its class, so that none has less than
  // before the statistics' new tables (24.12.2026: with one part for all, a
  // Wojownik at the front of the party was a fifth weaker than the day before).
  // Its points go as many into Witalność as into its main statistic, whatever
  // the game advises the players (1.01.2027: a form that lives by damage puts
  // most of them in the main one): its gear is poorer than theirs, so it lives
  // on them, and would lose a fifth of its HP.
  const advice = autoPointsOf(gearKey(base.classId, form?.id, content), content);
  const [main, second] = Object.keys(advice).filter((stat) => stat !== 'vitality').sort((a, b) => advice[b] - advice[a]);
  const parts = content.balance.statRule.companionPoints;
  return { ...base, points: autoDistribute(base, content, { [main]: parts.main, vitality: parts.vitality, [second]: parts.second }), skills, position: cls.position, levelHpShare: content.balance.statRule.companionLevelHp[companion.classId] };
}

// The traits' changes, summed: { damage, armor, hp, dodge, crit, speed, will }.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function traitBonuses(companion, content) {
  /** @type {Record<string, number>} */
  const total = {};
  for (const id of companion.traits) {
    const trait = tuning(content).traits.find((/** @type {Record<string, any>} */ one) => one.id === id);
    for (const key of ['damage', 'armor', 'hp', 'dodge', 'crit', 'speed', 'will']) if (trait?.[key]) total[key] = (total[key] ?? 0) + trait[key];
  }
  return total;
}

// The standing of the relation with a companion: the residents' standings
// and their points (296 A: "stopnie są jak u mieszkańców"), under the
// companions' own names (the author, 5.11.2026: "stopnie relacji
// towarzyszy powinny brzmieć inaczej niż w Bractwach"), in the companion's
// form; its index and name, the points and the next standing.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {{ index: number, name: string, points: number, next: Record<string, any> | null }}
 */
export function companionStanding(companion, content) {
  const { standings } = content.settlement;
  const names = tuning(content).relation.standings;
  /** @param {number} index */
  const named = (index) => ({ ...standings[index], name: gendered(names[index] ?? standings[index].name, companion.appearance) });
  const points = companion.relation ?? 0;
  const index = Math.max(0, standings.findLastIndex((/** @type {{ points: number }} */ standing) => standing.points <= points));
  return { index, name: named(index).name, points, next: index + 1 < standings.length ? named(index + 1) : null };
}

// What the relation gives in a fight (296 A: "każdy stopień daje mu w walce
// +2% obrażeń i HP"): `bonus` for each standing above the first.
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {number}
 */
export const bondBonus = (companion, content) => companionStanding(companion, content).index * tuning(content).relation.bonus;

// The relation an exploration of `minutes` together brings (296 A: "rośnie
// z każdą wspólną wyprawą"): perHour points an hour, to the fraction, with
// no least point a trip (341 A: very short explorations farmed it).
/**
 * @param {number} minutes
 * @param {Content} content
 * @returns {number}
 */
export const bondPoints = (minutes, content) => (minutes * tuning(content).relation.perHour) / 60;

// A text in the form for a woman or a man: "[a|b]" is a for her, b for him.
/**
 * @param {string} text
 * @param {string | undefined} appearance
 * @returns {string}
 */
export const gendered = (text, appearance) => text.replace(/\[([^[\]|]*)\|([^[\]|]*)\]/g, (_, female, male) => (appearance === 'female' ? female : male));

// The pieces of its story a companion has told in talks (295 A).
/**
 * @param {Companion} companion
 * @param {Content} content
 * @returns {string[]}
 */
export function toldPieces(companion, content) {
  const { talks } = tuning(content);
  return talks.stories[companion.story % talks.stories.length].slice(0, companion.told ?? 0).map((/** @type {string} */ piece) => gendered(piece, companion.appearance));
}

// Whether the character has talked with the companion today.
/**
 * @param {Companion} companion
 * @param {number} now
 * @param {Content} content
 * @returns {boolean}
 */
// A talk of a later day counts as today's (laterPeriod in quests.js).
export const talkedToday = (companion, now, content) => samePeriod(companion.talkedOn, questPeriod('daily', now, content).key);

// A word of the day for a companion at the standing `index` (the author:
// "więcej opcji rozmów na różne stopnie"): one of that standing's chatter,
// or, with lowerChance, one of the standing just below, so the words repeat
// less. `rng` is seeded by the seed, the companion and the day, so the same
// three give the same word.
/**
 * @param {number} index
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string}
 */
function chatterLine(index, rng, content) {
  const { chatter, lowerChance } = tuning(content).talks;
  const below = index > 0 && rng.chance(lowerChance);
  return rng.pick(chatter[content.settlement.standings[below ? index - 1 : index].id]);
}

// A talk with a companion, once a day (295 A: "towarzysz opowiada kawałek
// swojej historii, kolejne kawałki odsłaniają się z relacją, a rozmowa ją
// podnosi"): the next piece of its story once the relation has reached
// that piece's standing, else a word of chatter of its standing, picked by
// the day; and the companion after it, `talk` points closer, with the share
// of the week (`week`, the week of the talk; reputation, weeks.js), made
// whole fairly.
/**
 * @param {Companion} companion
 * @param {{ seed: string, now: number, week?: Record<string, any> | null }} talk
 * @param {Content} content
 */
export function talkWith(companion, { seed, now, week = null }, content) {
  const t = tuning(content);
  const day = questPeriod('daily', now, content).key;
  const points = weekCount(t.relation.talk, weekFactor(week, 'reputation'), `${seed}:talk:${companion.id}:${day}:week`);
  const pieces = t.talks.stories[companion.story % t.talks.stories.length];
  const told = companion.told ?? 0;
  const { index } = companionStanding(companion, content);
  // After an errand gone on together (817.7) the next talk recalls it, once
  // (818.4: „wspomina ją w rozmowach w Kwaterach”): one line for each story.
  const memories = t.talks.memories ?? [];
  const memory = companion.errand === 'together' && !companion.recalled && memories.length > 0 ? memories[companion.story % memories.length] : null;
  const story = !memory && told < pieces.length && told <= index;
  const text = memory ?? (story ? pieces[told] : chatterLine(index, createRng(`${seed}:talk:${companion.id}:${day}`), content));
  return {
    talk: { text: gendered(text, companion.appearance), story, points, ...(memory && { memory: true }) },
    companion: { ...companion, relation: (companion.relation ?? 0) + points, ...(story && { told: told + 1 }), ...(memory && { recalled: true }), talkedOn: day },
  };
}

// A companion after its errand (817.7): its relation `relation` points
// closer, or at once at its next standing ("next"; 818.4: „towarzysz od
// razu wchodzi na kolejny stopień relacji”), and the errand settled
// (`errand`: how it went, so it does not come again).
/**
 * @param {Companion} companion
 * @param {{ relation?: number | 'next' | null, errand?: string | null }} outcome
 * @param {Content} content
 * @returns {Companion}
 */
export function companionAfterErrand(companion, { relation, errand }, content) {
  const points = companion.relation ?? 0;
  const { next } = companionStanding(companion, content);
  const raised = relation === 'next' ? Math.max(points, next?.points ?? points) : points + (relation ?? 0);
  return { ...companion, relation: raised, ...(errand && { errand }) };
}

// How much stronger the companions of a character of `classLevel` are
// (balance.companions.classLevelCurve; the author, 19.11.2026: „trzeba też
// w obliczu zmian wzmocnić towarzyszy jakoś, bo po zmianach - bez drużyny
// ciezko bedzie walczyć” and „to wypadaloby też wzmocnić towarzyszy od
// 100ego”): the multiplier of their blows and their HP, ×1 below the
// curve's first point, so that a character with its companions does about
// as well as a Drużyna of three players of its level
// (tools/difficulty-sim.mjs). By the character's own class level, as the
// creatures grow by it (monsterCombatant).
/**
 * @param {number} classLevel
 * @param {Content} content
 * @returns {number}
 */
export const companionBoost = (classLevel, content) => classLevelFactor(classLevel, content.balance.companions?.classLevelCurve);

// The companion in a fight: a character of its class at the level and
// class level of the character it fights for (`level`, `classLevel`; 1287
// B, companionAt), with its gear, its traits on top, and the relation's
// bonus (296 A). `hp` its HP now (full when not given). Its blows and HP
// grow from the class level the creatures grow from (companionBoost). Its
// gear counts up to the level lock of those levels, as a character's.
// Without the levels, at the levels it has (a candidate's or one stored
// before 1287 B).
/**
 * @param {Companion} companion
 * @param {{ hp?: number | null, area?: Record<string, any> | null, id?: string, level?: number, classLevel?: number }} fight
 * @param {Content} content
 */
export function companionCombatant(companion, { hp, area, id = 'a1', level, classLevel } = {}, content) {
  const at = companionAt(companion, { level: level ?? classLevel, classLevel: classLevel ?? level }, content);
  // Its form's portrait stays off: a companion has art of its own in each
  // form (`companionForm` below, #371), not the character's (896 A).
  const character = companionCharacter(at, content);
  // Its blow as a character's since 1287 B: a share of it from its main
  // stat (statBase, „Broń daje mniej, statystyka główna więcej”), as it now
  // wears all a character wears at the character's levels. Before, with
  // three items, a class level of its own and its strength set by
  // classLevelCurve, all of it from its weapon.
  // A companion has no Rdzeń and less of its second statistic than a
  // character of its levels, so its summons count it for as many times more
  // as its form says (`companionSummons`): they strike as before 26.12.2026.
  // It has less of its main one too, and only a part of the HP its level
  // gives, so since the forms give more by these two its blows and its HP
  // count as many times more as its form says (`companionBlows`,
  // `companionHp`): a companion is as strong as before.
  const own = companionForm(at, content);
  const summonTimes = own?.companionSummons ?? 1;
  const { evolution: form, ...unit } = playerCombatant({ character, equipped: at.gear, hp, name: at.name, area, id, statBase: true, summonTimes }, content);
  const bonus = traitBonuses(at, content);
  const bond = bondBonus(at, content);
  // Its blows (its weapon, as a creature's grow) and its HP, `boost` times.
  const boost = companionBoost(companionClassLevel(at), content);
  const maxHp = Math.max(1, Math.round(unit.maxHp * (1 + (bonus.hp ?? 0) + bond) * boost * (own?.companionHp ?? 1)));
  const blows = boost * (own?.companionBlows ?? 1);
  const weapon = blows === 1 ? unit.weapon : { ...unit.weapon, min: Math.max(1, unit.weapon.min * blows), max: Math.max(1, unit.weapon.max * blows) };
  return {
    ...unit,
    isPlayer: false,
    companion: true,
    // Its form's look for the playback (#371): the art of the form it has,
    // where drawn, in place of its own.
    ...(form && { companionForm: form }),
    weapon,
    maxHp,
    hp: Math.min(hp ?? maxHp, maxHp),
    armor: unit.armor * (1 + (bonus.armor ?? 0)),
    ...((bonus.damage || bond) && { damageBonus: (bonus.damage ?? 0) + bond }),
    dodgeRating: unit.dodgeRating * (1 + (bonus.dodge ?? 0)),
    critRating: unit.critRating * (1 + (bonus.crit ?? 0)),
    willRating: unit.willRating * (1 + (bonus.will ?? 0)),
    speed: unit.speed * (1 + (bonus.speed ?? 0)),
  };
}

// The companion after an exploration of `minutes`: the relation the time
// together brings (296 A), with the share of the week the exploration set
// out in (`week`, reputation, weeks.js), and wounded when it fainted, until
// the character rests to full HP (companionReady). No XP since 1287 B: it
// fights at its character's levels.
/**
 * @param {Companion} companion
 * @param {{ fainted?: boolean, minutes?: number, week?: Record<string, any> | null }} hunt
 * @param {Content} content
 * @returns {Companion}
 */
export function companionAfterHunt(companion, { fainted, minutes, week = null }, content) {
  const relation = minutes ? { relation: (companion.relation ?? 0) + bondPoints(minutes, content) * weekFactor(week, 'reputation') } : {};
  const { woundedUntil: _, ...after } = /** @type {Companion} */ ({ ...companion, ...relation });
  return fainted ? { ...after, wounded: true } : after;
}

// Whether the companion goes on an exploration: a wounded one only once
// the character has rested to full HP (`rested`), as its wounds heal with
// the character's.
/**
 * @param {Companion | null | undefined} companion
 * @param {boolean} rested
 * @returns {boolean}
 */
export const companionReady = (companion, rested) => !!companion && (!companion.wounded || rested);

// Whether a hired companion stays in the Kwatery: told to stay (`stays`,
// "Zostań w kwaterze"), or while the character is in a Drużyna (`inParty`),
// whose explorations go without companions (the author: "wtedy nie poluje
// się z towarzyszem, tylko samemu/z drużyną"). One who stays goes on no
// exploration, so it gains no XP and no relation from them; its talks, its
// gift and the healing of its wounds go on. Since 828 B (11.11.2026) the
// companions no longer keep the character out of a Drużyna: they stay by
// themselves while it is in one, and `stays`, the player's own setting, is
// left as it was, so out of the party each goes back to it.
/**
 * @param {Companion} companion
 * @param {boolean} [inParty]
 * @returns {boolean}
 */
export const companionStays = (companion, inParty = false) => inParty || companion.stays === true;

// Whether the companion goes on the character's exploration now: one who
// does not stay, a wounded one once the character has rested to full HP.
/**
 * @param {Companion} companion
 * @param {{ rested: boolean, inParty?: boolean }} state
 * @returns {boolean}
 */
export const companionGoes = (companion, { rested, inParty = false }) => !companionStays(companion, inParty) && companionReady(companion, rested);

// How many hired companions go on the explorations at most: the places of
// a party beside the character (parties.size). The Kwatery at their 3rd
// level give a third bed, and the third companion waits there as a reserve
// (the author, 10.11.2026: „rekrutować więcej towarzyszy o 1 (ale zabierać
// na wyprawy dalej max 2)”).
/**
 * @param {Content} content
 * @returns {number}
 */
export const companionsGoingMost = (content) => content.balance.parties.size - 1;

// How many of the hired companions are set to go on the explorations (not
// told to stay in the Kwatery).
/**
 * @param {Companion[]} companions
 * @returns {number}
 */
export const companionsSetToGo = (companions) => companions.filter((companion) => !companionStays(companion)).length;

// The companion told to stay in the Kwatery (`stays`) or to go on the
// explorations again.
/**
 * @param {Companion} companion
 * @param {boolean} stays
 * @returns {Companion}
 */
export function staying(companion, stays) {
  const { stays: _, ...rest } = companion;
  return stays ? { ...rest, stays: true } : rest;
}

// The companions sent away not long ago (23.12.2026: a player took the
// button that sends one away for the one that sends it on an exploration),
// kept in the Osada (`departed`, the oldest first, each { until, companion })
// so each can be called back in the Kwatery: until the end of the day
// balance.companions.recall.days days on, by the game's clock, and only the
// recall.most last.
/** @typedef {{ until: number, companion: Companion }} Departed */

/**
 * @param {number} now
 * @param {Content} content
 * @returns {number}
 */
export const recallUntil = (now, content) => zoneMidnight(now, content.quests.timeZone, content.balance.companions.recall.days + 1);

/**
 * @param {Departed[]} departed
 * @param {number} now
 * @returns {Departed[]}
 */
export const recallable = (departed, now) => departed.filter((one) => one.until > now);

// Those kept once `companion` leaves now: whole, but for the items it got
// from the bag (`given`), which it gives back.
/**
 * @param {Departed[]} departed
 * @param {Companion} companion
 * @param {number} now
 * @param {Content} content
 * @returns {Departed[]}
 */
export const departing = (departed, companion, now, content) =>
  [...recallable(departed, now), { until: recallUntil(now, content), companion: { ...companion, gear: companion.gear.filter((/** @type {Item} */ item) => !item.given) } }].slice(-content.balance.companions.recall.most);

// One of the companions' texts (texts in data/settlement.json) for a
// companion: in its own form ([a|b]), with its {name} and `vars` filled in.
/**
 * @param {string} key
 * @param {Companion} companion
 * @param {Content} content
 * @param {Record<string, unknown>} [vars]
 * @returns {string}
 */
export function companionText(key, companion, content, vars = {}) {
  /** @type {Record<string, unknown>} */
  const words = { name: companion.name, ...vars };
  return gendered(tuning(content).texts[key], companion.appearance).replace(/\{(\w+)\}/g, (_, name) => String(words[name] ?? ''));
}

// The one question before a character makes or joins a Drużyna (828 B,
// 11.11.2026: „Dobrogost i Dobrosława zostaną w Kwaterach, póki jesteś w
// drużynie: nie zdobędą XP ani relacji z wypraw.”), or null when no
// companion goes on the explorations: those who go, named ("A", "A i B",
// "A, B i C"), stay in the Kwatery while it is in the party. Before 828
// they kept it out of every party until told to stay.
/**
 * @param {Companion[]} companions
 * @param {Content} content
 * @returns {string | null}
 */
export function partyStayText(companions, content) {
  const names = companions.filter((companion) => !companionStays(companion)).map((companion) => companion.name);
  if (names.length === 0) return null;
  const { texts } = tuning(content);
  const listed = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')}${word(content, ' i ')}${names.at(-1)}`;
  return (names.length === 1 ? texts.partyStayOne : texts.partyStayMany).replace('{names}', listed);
}

// The companion after a try at upgrading the item it wears in `slot` on
// the Kowadło (rollUpgrade in items.js; the author: "niech tu będzie opcja
// kliknięcia w przedmiot i ulepszania go jak na Kowadle"): the item at its
// new level, with the try's seed (`roll`) as the character's items keep it,
// or gone from its slot when it broke.
/**
 * @param {Companion} companion
 * @param {string} slot
 * @param {{ result: string, upgrade?: number }} outcome
 * @param {unknown} roll
 * @returns {Companion}
 */
export function upgradedOnCompanion(companion, slot, outcome, roll) {
  const worn = companion.gear.find((/** @type {Item} */ item) => item.slot === slot);
  const gear =
    outcome.result === 'broken'
      ? companion.gear.filter((/** @type {Item} */ item) => item !== worn)
      : companion.gear.map((/** @type {Item} */ item) => (item === worn ? { ...item, upgrade: outcome.upgrade, lastRoll: roll } : item));
  return { ...companion, gear };
}

// The companion with `item` in place of what it wears in `slot`: the item
// as a service of the Osada left it (the Zaklinaczka's zaklęcia and stars,
// the Kuźnia's raise; gracz (poz. 213), 1.12.2026: „możliwość ulepszania
// zaklinania przedmiotów prosto z ekwipunku towarzyszy”).
/**
 * @template {{ gear: Item[] }} C
 * @param {C} companion
 * @param {string} slot
 * @param {Item} item
 * @returns {C}
 */
export const changedOnCompanion = (companion, slot, item) => ({ ...companion, gear: companion.gear.map((worn) => (worn.slot === slot ? item : worn)) });

// The slots a companion wears items in (1287 B: „9 przedmiotów jak u
// gracza”): every slot of the character's (data/slots.json) but the
// Rdzeń, locked to all but the character itself. Before, a weapon, body
// armour and one piece of jewellery (an amulet, a ring or a talisman).
/**
 * @param {Content} content
 * @returns {string[]}
 */
export const companionSlots = (content) => content.slots.filter((/** @type {Record<string, any>} */ slot) => !slot.locked).map((/** @type {Record<string, any>} */ slot) => slot.id);

// Why the companion cannot wear `item` from the character's bag (question
// 108 A: "gracz zakłada towarzyszowi przedmioty jego klasy z plecaka"), or
// null: by the character's own rules (equipBlock in items.js; 1287 B), at
// the levels of its character (`owner`, companionAt): a slot it has, its
// gear (its class's, or its form's own where the form's line takes another
// class's: 1289, the Wielki Inkwizytor's miecze), the class level the
// item's Tier asks for, and the level lock of the higher of the two levels.
/**
 * @param {Companion} companion
 * @param {Item} item
 * @param {Content} content
 * @param {{ level?: number, classLevel?: number }} [owner]
 * @returns {Block | null}
 */
export function companionWearBlock(companion, item, content, owner = {}) {
  const at = companionLevels(companion, owner);
  const code = companionSlots(content).includes(item.slot) ? equipBlock(item, companionGearKey(at, content), companionClassLevel(at), content, at.level) : 'slot_locked';
  if (code === null) return null;
  /** @type {Record<string, string>} */
  const messages = {
    slot_locked: 'Towarzysz nie nosi przedmiotów w tym miejscu.',
    wrong_class: 'Klasa towarzysza nie może używać tego przedmiotu.',
    class_level: `Ten przedmiot towarzysz założy od poziomu klasy ${baseClassLevel(item.base, content)}.`,
    item_level: `Ten przedmiot towarzysz założy od poziomu ${wearLevelFor(item.level, content)}.`,
  };
  return { code: code === 'slot_locked' ? 'wrong_slot' : code, message: messages[code] ?? messages.wrong_class };
}

// From when a companion can put `item` on, for the Targowisko's frame of who
// of the character's own wears an item (the author, 1.12.2026: „Może
// założyć: x i y”; a player asked from which class level his companion
// would wear an item on offer): null when it can now (companionWearBlock);
// `never` when the slot is not one it has or no form of its line takes the
// item's kind; else the class level it is worn from (`classLevel`: the
// item's Tier, or the first evolution level whose form takes the kind,
// 988: the Nekromanta's kostury for a Truciciel; null when the class level
// it has is enough) and the level, of the character or of its class, the
// level lock asks for (`level`, wearLevelFor; null when the class level it
// is worn from is enough for it, or the level it has). At the levels of its
// character (`owner`, companionAt), which it counts at.
/**
 * @param {Companion} companion
 * @param {Item} item
 * @param {Content} content
 * @param {{ level?: number, classLevel?: number }} [owner]
 * @returns {{ never: true } | { classLevel: number | null, level: number | null } | null}
 */
export function companionWearFrom(companion, item, content, owner = {}) {
  if (companionWearBlock(companion, item, content, owner) === null) return null;
  if (!companionSlots(content).includes(item.slot)) return { never: true };
  const at = companionLevels(companion, owner);
  const now = companionClassLevel(at);
  const start = Math.max(now, baseClassLevel(item.base, content));
  // Its form changes only at the evolution levels (companionForm).
  const steps = [start, ...content.balance.progression.classEvolutionLevels.filter((/** @type {number} */ level) => level > start)];
  const classLevel = steps.find((level) => canUse(item.base, companionGearKey({ ...at, classLevel: level }, content), content, level));
  if (classLevel === undefined) return { never: true };
  return {
    classLevel: classLevel > now ? classLevel : null,
    level: levelFits(item, Math.max(at.level, classLevel), content) ? null : wearLevelFor(item.level ?? 0, content),
  };
}

// The companion as the verdicts on its gear count it: its character at the
// levels of the character's (`owner`, companionAt), what it wears now, the
// slots taken, and the verdict on putting an item on in place of what its
// slot holds, every attribute by what it gives in a fight, as a character's
// bag item has it (equipVerdict, 1713 A): its worn gear and values counted
// once for all items. In
// the character's simplified mode (`simple`, Ustawienia), by the change of
// its Moc alone (companionPower), as the character's own bag items then
// have it (powerJudge, 1690 A).
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @param {boolean} [simple]
 */
function companionJudge(companion, owner, content, simple = false) {
  const at = companionAt(companion, owner, content);
  const character = companionCharacter(at, content);
  const worn = wornNow(at.gear ?? [], character, content);
  /** @type {any} */
  let values = null;
  /** @type {ReturnType<typeof companionPowers> | null} */
  let powers = null;
  return {
    character,
    worn,
    taken: new Set(worn.map((/** @type {Item} */ item) => item.slot)),
    /** @param {Item} item */
    verdict: (item) => {
      if (simple) {
        powers ??= companionPowers(companion, owner, content);
        return powerVerdict(powers.of(item).change);
      }
      values ??= combatValues(character, worn, content);
      return equipVerdict(character, item, content, worn, values);
    },
  };
}

// The verdict on each of `items` (bag items it can put on now,
// companionWearBlock), by the item's id, as the character's own bag items
// carry theirs (characterView): shown at once by each item of its slot's
// list (a player, 2.12.2026: „dopiero po rozwinięciu pokazuje się czy dany
// przedmiot jest lepszy czy gorszy”). `simple`: the character's simplified
// mode, by the Moc alone (companionJudge).
/**
 * @param {Companion} companion
 * @param {Item[]} items
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @param {{ simple?: boolean }} [options]
 * @returns {Record<string, string>}
 */
export function companionVerdicts(companion, items, owner, content, { simple = false } = {}) {
  if (items.length === 0) return {};
  const judge = companionJudge(companion, owner, content, simple);
  return Object.fromEntries(items.map((item) => [item.id, judge.verdict(item)]));
}

// What `judgeOf(the companion)` says of each of `items` as if nothing had been
// put into the item nor into what the companion wears in its place ("Bez
// ulepszeń i kamieni", as the character's own bag items have it too,
// characterView), by the item's id, for those where something was put into
// either; each slot's gear is counted once for all its items.
/**
 * @template T
 * @param {Companion} companion
 * @param {Item[]} items
 * @param {(bare: Companion) => (item: Item) => T} judgeOf
 * @returns {Record<string, T>}
 */
function bareCounted(companion, items, judgeOf) {
  const gear = companion.gear ?? [];
  /** @type {Map<string, (item: Item) => T>} */
  const judges = new Map();
  /** @type {Record<string, T>} */
  const counted = {};
  for (const item of items) {
    const worn = gear.find((/** @type {Item} */ one) => one.slot === item.slot);
    if (!worn || !(isImproved(item) || isImproved(worn))) continue;
    const judge = judges.get(item.slot) ?? judgeOf({ ...companion, gear: bareIn(gear, item.slot) });
    judges.set(item.slot, judge);
    counted[/** @type {any} */ (item).id] = judge(bareItem(item));
  }
  return counted;
}

// So its verdicts (companionVerdicts), and its Moc with each item
// (companionPowers).
/**
 * @param {Companion} companion
 * @param {Item[]} items
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @param {{ simple?: boolean }} [options]
 */
export const companionBareVerdicts = (companion, items, owner, content, { simple = false } = {}) => bareCounted(companion, items, (bare) => companionJudge(bare, owner, content, simple).verdict);
/**
 * @param {Companion} companion
 * @param {Item[]} items
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 */
export const companionBarePowers = (companion, items, owner, content) => bareCounted(companion, items, (bare) => companionPowers(bare, owner, content).of);

// The slots where the companion wears something that one of `items` (bag
// items it can put on now, companionWearBlock) would beat, for the mark on
// its page (the author, 2.12.2026: „Niech na karcie towarzysza na
// magentowy kolor podświetla się ikonka slotu nawet gdy ten ma coś założone
// w nim, ale tylko wtedy gdy do założenia jest coś lepszego”). Better as a
// character's bag item is (equipVerdict, 1713 A): at the levels of its
// character (`owner`, companionAt), something it fights with goes up and
// nothing down; an empty slot has its own mark, so it is left out.
// `verdicts`: those of companionVerdicts, when counted already; `simple`:
// the character's simplified mode, by the Moc alone (companionJudge).
/**
 * @param {Companion} companion
 * @param {Item[]} items
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @param {Record<string, string> | null} [verdicts]
 * @param {{ simple?: boolean }} [options]
 * @returns {string[]}
 */
export function companionBetterSlots(companion, items, owner, content, verdicts = null, { simple = false } = {}) {
  const judge = companionJudge(companion, owner, content, simple);
  /** @type {Set<string>} */
  const better = new Set();
  for (const item of items) {
    if (!judge.taken.has(item.slot) || better.has(item.slot)) continue;
    if ((verdicts ? verdicts[item.id] : judge.verdict(item)) === 'better') better.add(item.slot);
  }
  return [...better];
}

// The companion wearing `item` (marked as given) in its slot, and what it
// wore there, which goes back to the bag (`off`). Worn by a companion of
// the character, the item is bound to the account as when the character
// wears it itself (`bound`, #418, #453).
/**
 * @param {Companion} companion
 * @param {Item} item
 * @returns {{ companion: Companion, off: Item[] }}
 */
export function wearOnCompanion(companion, item) {
  /** @type {Item[]} */
  const off = companion.gear.filter((/** @type {Item} */ worn) => worn.slot === item.slot);
  return { companion: { ...companion, gear: [...companion.gear.filter((/** @type {Item} */ worn) => !off.includes(worn)), { ...item, given: true, bound: true }] }, off };
}

// The companion taking off what it wears in `slot` (the author: "Brakuje
// też opcji zdjęcia ekwipunku towarzyszowi"): the slot is empty after it,
// and the item (`off`, given or its own) goes to the bag, as one taken off
// by putting another on does. Nothing in the slot: nothing taken off.
/**
 * @param {Companion} companion
 * @param {string} slot
 * @returns {{ companion: Companion, off: Item[] }}
 */
export function takeOffCompanion(companion, slot) {
  /** @type {Item[]} */
  const off = companion.gear.filter((/** @type {Item} */ worn) => worn.slot === slot);
  return { companion: { ...companion, gear: companion.gear.filter((/** @type {Item} */ worn) => !off.includes(worn)) }, off };
}

// The numbers of a companion's card (1288: „Statystyki Towarzysza na jego
// karcie”), as it fights for its character (`owner`, companionAt): its blow
// (the least and the most, with its traits', relation's and
// companionBoost's shares in them), armour and the share of physical damage
// it takes away, HP, mana, the chances of a dodge, a critical hit and of
// keeping off an effect (Wola), its speed, its Odporność na magię
// (`magicRating`) and the share of magic damage it takes away
// (`magicResist`), and its stats' totals (`points`).
// The chances and reductions against a creature of its character's level,
// as the character's own Statystyki count them (preview.js). `gear`: other
// items than those it wears, for what putting one on would change
// (companionPreview).
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @param {Item[] | null} [gear]
 */
export function companionValues(companion, owner, content, gear = null) {
  const at = companionAt(gear ? { ...companion, gear } : companion, owner, content);
  const unit = companionCombatant(at, { level: at.level, classLevel: at.classLevel }, content);
  const character = companionCharacter(at, content);
  const { totals } = computeStats(character, wornNow(at.gear, character, content), content);
  const balance = content.balance;
  const tuning = balance.combat;
  const level = at.level;
  const scale = unit.damageScale * (1 + (unit.damageBonus ?? 0));
  const spell = weaponSpell(unit, balance);
  return {
    // As the character's own (preview.js combatValues).
    damageMin: Math.round(unit.weapon.min * scale * spell),
    damageMax: Math.round(unit.weapon.max * scale * spell),
    damage: ((unit.weapon.min + unit.weapon.max) / 2) * scale,
    armor: Math.round(unit.armor),
    reduction: reduction(unit.armor, level, balance),
    maxHp: unit.maxHp,
    mana: unit.maxMana,
    dodge: cappedChance(unit.dodgeRating, level, tuning.dodgeCap, balance),
    // Zręczność's armour pierce (1588 B), shown under the dodge.
    armorPierce: armorPierce(unit, level, balance),
    crit: critChance(unit, level, balance),
    effectResist: cappedChance(unit.willRating, level, tuning.willCap, balance),
    speed: unit.speed,
    magicRating: Math.round(unit.magicResist),
    magicResist: reduction(unit.magicResist, level, balance),
    /** @type {Record<string, number>} */
    points: Object.fromEntries(content.statIds.map((/** @type {string} */ stat) => [stat, Math.round(totals[stat] ?? 0)])),
    boost: companionBoost(companionClassLevel(at), content),
    // The share more its Mądrość gives its skills' heals and shields.
    wisdomForce: unit.wisdomForce ?? 0,
    // How much harder its summons strike by its mana or its Percepcja.
    summonForce: unit.summonForce ?? 0,
    // How many times harder its critical hit is, its Percepcja in it.
    critical: tuning.critMultiplier + (unit.critPower ?? 0),
    // And how much stronger its Intelekt makes its skills' blows.
    skillPower: unit.skillPower ?? 1,
  };
}

// The numbers of companionValues as the card shows them, and how each is
// rounded for a change: the blow's average to a tenth, the shares to a
// tenth of a per cent, the speed to a hundredth, the rest whole.
/** @type {[string, (value: number) => number][]} */
const SHOWN = [
  ['damage', (value) => Math.round(value * 10) / 10],
  ['armor', Math.round],
  ['reduction', (value) => Math.round(value * 1000) / 10],
  ['maxHp', Math.round],
  ['mana', Math.round],
  ['dodge', (value) => Math.round(value * 1000) / 10],
  ['crit', (value) => Math.round(value * 1000) / 10],
  ['magicRating', Math.round],
  ['magicResist', (value) => Math.round(value * 1000) / 10],
  ['effectResist', (value) => Math.round(value * 1000) / 10],
  ['speed', (value) => Math.round(value * 100) / 100],
];

// What putting `item` on the companion would change (1288: „przy wyborze
// przedmiotu, jak zmienią się te liczby”), as the bag's comparison does for
// the character (inventory.js previewItem): the numbers now and after it
// takes the place of what it wears in its slot, and each that changes, as
// the card shows them (the shares in per cent), keyed as the card's rows
// („magicResist”, „points.strength”), with a verdict on the whole (better,
// worse, mixed or the same), every attribute by what it gives in a fight
// (1713 A), as the bag's item and the mark by it in its slot's list have it
// (companionVerdicts; a player, 2.12.2026: the list's mark changed once the
// item was unfolded). With `item` null, taking off what it wears in
// `slot`. In the character's simplified mode (`simple`), the verdict by the
// Moc alone, as the marks by the items then have it (companionJudge).
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {{ item?: Item | null, slot?: string }} change
 * @param {Content} content
 * @param {{ simple?: boolean }} [options]
 */
export function companionPreview(companion, owner, { item = null, slot = item?.slot }, content, { simple = false } = {}) {
  const now = companionValues(companion, owner, content);
  const gear = [...(companion.gear ?? []).filter((/** @type {Item} */ worn) => worn.slot !== slot), ...(item ? [item] : [])];
  const after = companionValues(companion, owner, content, gear);
  /** @type {Record<string, number>} */
  const changes = {};
  for (const [key, shown] of SHOWN) {
    const change = Math.round((shown(/** @type {any} */ (after)[key]) - shown(/** @type {any} */ (now)[key])) * 100) / 100;
    if (change !== 0) changes[key] = change;
  }
  for (const stat of Object.keys(after.points)) {
    const change = after.points[stat] - now.points[stat];
    if (change !== 0) changes[`points.${stat}`] = change;
  }
  const judge = companionJudge(companion, owner, content, simple);
  // The simplified mode's card (1690 A for the companions): its Moc now and
  // after, the item's own and that of what it wears in the slot (null for
  // an empty slot).
  const powers = simple ? companionPowers(companion, owner, content) : null;
  const power = powers && {
    now: powers.now,
    after: item ? powers.now + powers.of(item).change : powers.empty(slot),
    item: item ? powers.of(item).item : null,
    worn: (companion.gear ?? []).some((/** @type {Item} */ worn) => worn.slot === slot) ? powers.worn(slot) : null,
  };
  const verdict = power
    ? powerVerdict(power.after - power.now)
    : item
      ? judge.verdict(item)
      : gearVerdict(
          judge.character,
          judge.worn,
          judge.worn.filter((/** @type {Item} */ worn) => worn.slot !== slot),
          content,
        );
  return { now, after, changes, verdict, ...(power && { power }) };
}

// The companion's Moc as its fights count it (companionCombatant: its
// traits, relation and boost), its gear counted as a character's
// (powerGear: the final numbers, all the attributes, 1698 A):
// the simplified mode's number on its page and by its items, as the
// character's own (powerOf; the author, 12.12.2026: „trzeba jeszcze
// Towarzyszy tak samo uprościć”). `gear`: other items than those it wears.
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 * @param {Item[] | null} [gear]
 * @returns {number}
 */
export function companionPower(companion, owner, content, gear = null) {
  const at = companionAt(gear ? { ...companion, gear } : companion, owner, content);
  const unit = companionCombatant({ ...at, gear: powerGear(at.gear ?? [], content) }, { level: at.level, classLevel: at.classLevel }, content);
  const balance = content.balance;
  const tuning = balance.combat;
  const level = at.level;
  return powerOf(
    {
      damage: ((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale * (1 + (unit.damageBonus ?? 0)),
      crit: critChance(unit, level, balance),
      critPower: tuning.critMultiplier - 1 + (unit.critPower ?? 0),
      speed: unit.speed,
      // What a side Siła and Mądrość give it, as the character's Moc counts
      // them (combatValues); a companion drinks no potions.
      plain: unit.plainPower ?? 1,
      skillPower: unit.skillPower ?? 1,
      healing: healingForce(unit),
      ownRecovery: ownRecovery(unit, level, content),
      reduction: reduction(unit.armor, level, balance),
      magicResist: reduction(unit.magicResist, level, balance),
      dodge: cappedChance(unit.dodgeRating, level, tuning.dodgeCap, balance),
      // The HP without what the level alone multiplies it by, as the
      // character's (combatValues): in 0.8.91 it was left in, and a companion
      // of the 300th level showed twice its Moc.
      maxHp: unit.maxHp,
      hpGrowth: hpGrowth(level, balance),
      // A magic weapon's spells as much harder as they strike (1712 A).
      spell: weaponSpell(unit, balance),
      shield: manaShield(unit),
      guard: summonGuard(unit),
      calls: summonBlows({ summonForce: unit.summonForce, skills: unit.skills, evolution: companionForm(at, content)?.id }, content),
      form: formPower(companionForm(at, content)?.id, at.classId, content),
    },
    content,
  );
}

// The companion's Moc as powerJudge has the character's: now (`now`), with
// a slot left empty (`empty`), what an item gives in place of what it wears
// in its slot (`of`: the item's own Moc and the change of the companion's)
// and the own Moc of what it wears in a slot (`worn`), each slot counted
// once for a whole bag.
/**
 * @param {Companion} companion
 * @param {{ level?: number, classLevel?: number }} owner
 * @param {Content} content
 */
export function companionPowers(companion, owner, content) {
  const gear = companion.gear ?? [];
  const now = companionPower(companion, owner, content);
  /** @param {string} slot */
  const without = (slot) => gear.filter((/** @type {Item} */ worn) => worn.slot !== slot);
  /** @type {Map<string, number>} */
  const emptied = new Map();
  /** @param {string} slot */
  const empty = (slot) => {
    if (!emptied.has(slot)) emptied.set(slot, companionPower(companion, owner, content, without(slot)));
    return /** @type {number} */ (emptied.get(slot));
  };
  return {
    now,
    empty,
    /** @param {Item} item */
    of: (item) => {
      const after = companionPower(companion, owner, content, [...without(item.slot), item]);
      return { item: after - empty(item.slot), change: after - now };
    },
    /** @param {string} slot */
    worn: (slot) => now - empty(slot),
  };
}
