// @ts-check
// Class evolutions (data/evolutions.json; DECISIONS.md, "Ewolucje: odpowiedzi
// autora" and "Ewolucje: budowa"). At the first class level of
// balance.progression.classEvolutionLevels the character chooses the
// evolution of one of its two paths (the skills it learned, the main one
// first). The class goes by the evolution's name, its stats grow by the
// evolution's growth from the next class level on, and it gains the
// evolution's trait. Its two skills make way for the evolution's two, at
// level 0, so the Skill Points they took come back for them; the other path
// is gone for good.
//
// At the second class level of the list (100) the evolution has one further
// form (its `from` names the evolution it grows out of; "Druga ewolucja
// klas"), taken without a choice the same way: a new name (a woman's too),
// a stronger trait, a bigger growth from the level after it and two skills
// of its own, the first grown out of one of the evolution's. The character
// keeps only the latest form (`character.evolution`); the line of forms
// before it follows from `from`. At the third level (200) the second form
// grows the same way into its third form ("Trzecia ewolucja klas"), where
// the deployment has the third forms on (the server's content.js).

import { isWise, playerCombatant } from './combatant.js';
import { gearKey, statDamageOf, weaponScalingOf } from './gear.js';
import { weaponStatsOf } from './side-stats.js';
import { pointsLeft, skillParams, skillText, skillsBlock } from './skills.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as its row keeps it. */
/** @typedef {Record<string, any>} Evolution An evolution or a later form (data/evolutions.json). */
/** @typedef {{ owner: Record<string, any>, from: number, to: number }} Span Class levels and the class or form that grows them. */

/**
 * @param {Character} character
 * @param {Content} content
 * @returns {Evolution | null}
 */
export const evolutionOf = (character, content) => (character.evolution ? (content.evolutionsById[character.evolution] ?? null) : null);

// The forms the character's class went through, the first evolution first
// and the one it has now last; none without an evolution.
/**
 * @param {Character} character
 * @param {Content} content
 */
export function evolutionLine(character, content) {
  /** @type {Evolution[]} */
  const line = [];
  for (let evolution = evolutionOf(character, content); evolution && line.length < 10; evolution = evolution.from ? content.evolutionsById[evolution.from] : null) {
    line.unshift(evolution);
  }
  return line;
}

// The form an evolution grows into at the next evolution level, or null.
/**
 * @param {Evolution | null | undefined} evolution
 * @param {Content} content
 * @returns {Evolution | null}
 */
export const nextFormOf = (evolution, content) => (evolution ? (content.evolutions.find((/** @type {Evolution} */ other) => other.from === evolution.id) ?? null) : null);

// An evolution's name for a look: a woman's where it has one.
/**
 * @param {Evolution} evolution
 * @param {string | null | undefined} appearance
 * @returns {string}
 */
export const evolutionName = (evolution, appearance) => (appearance === 'female' && evolution.nameFemale) || evolution.name;

// The name the class goes by: its evolution's, else its own.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {string}
 */
export function classNameOf(character, content) {
  const evolution = evolutionOf(character, content);
  return evolution ? evolutionName(evolution, character.appearance) : content.classesById[character.classId].name;
}

// The evolutions a character may choose: those of the paths it learned, the
// main one first. `all` (Testuj ewolucję, the test version only): every
// evolution of its class. Only first evolutions: a second form is not
// chosen, it grows out of one.
/**
 * @param {Character} character
 * @param {Content} content
 * @param {{ all?: boolean }} [options]
 * @returns {Evolution[]}
 */
export function evolutionChoices(character, content, { all = false } = {}) {
  /** @type {Evolution[]} */
  const ofClass = content.evolutions.filter((/** @type {Evolution} */ evolution) => evolution.classId === character.classId && !evolution.from);
  if (all) return ofClass;
  return /** @type {Evolution[]} */ (
    Object.keys(character.skills ?? {})
      .map((id) => ofClass.find((evolution) => evolution.path === id))
      .filter(Boolean)
  );
}

// Why a character cannot take an evolution, or null when it can: it has
// none yet, the evolution is one of its choices, and it is at the class
// level of the first evolution with its skills ready for it (the second
// path and the points, skillsBlock). A second or third form: the character
// has the form it grows out of, stands at that form's evolution level (100,
// 200) and has no Skill Point left that a skill could take. `test` lifts
// the level and the skills and opens every first evolution of the class.
/**
 * @param {Character} character
 * @param {string} evolutionId
 * @param {Content} content
 * @param {{ test?: boolean }} [options]
 * @returns {{ code: string, message: string } | null}
 */
export function evolveBlock(character, evolutionId, content, { test = false } = {}) {
  const levels = content.balance.progression.classEvolutionLevels;
  const target = content.evolutionsById[evolutionId];
  if (target?.from) {
    const current = evolutionOf(character, content);
    if (current && current.stage >= target.stage) return { code: 'evolved', message: 'Ta postać przeszła już tę ewolucję.' };
    if (current?.id !== target.from) return { code: 'unknown_evolution', message: 'Ta ewolucja nie jest dla tej postaci.' };
    if (test) return null;
    const level = levels[target.stage - 1];
    if (character.classLevel < level) return { code: 'class_level', message: `Kolejną ewolucję przyjmiesz na ${level}. poziomie klasy.` };
    if (pointsLeft(character, level, content)) return { code: 'skill_points', message: content.evolutionTexts.nextNotReady };
    return null;
  }
  if (character.evolution) return { code: 'evolved', message: 'Ta postać przeszła już ewolucję.' };
  if (!evolutionChoices(character, content, { all: test }).some((evolution) => evolution.id === evolutionId)) {
    return { code: 'unknown_evolution', message: 'Ta ewolucja nie jest dla tej postaci.' };
  }
  if (test) return null;
  const level = levels[0];
  if (character.classLevel < level) return { code: 'class_level', message: `Ewolucję wybierzesz na ${level}. poziomie klasy.` };
  const block = skillsBlock(character, content);
  if (block) return { code: block.code, message: content.evolutionTexts.notReady };
  return null;
}

// The skills after the evolution: the evolution's two at level 0, so the
// points of the class's come back for them.
/**
 * @param {string} evolutionId
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const evolvedSkills = (evolutionId, content) => Object.fromEntries(content.evolutionsById[evolutionId].skills.map((/** @type {string} */ id) => [id, 0]));

// The stretches of class levels and who grows the class over each: the
// class up to the first evolution's level, each form of the line from the
// level after its own evolution level up to the next one's (a third form
// from 201 on), and the last form on from there.
/**
 * @param {Character} character
 * @param {Content} content
 */
export function classSpans(character, content) {
  const cls = content.classesById[character.classId];
  const line = evolutionLine(character, content);
  const levels = content.balance.progression.classEvolutionLevels;
  /** @type {Span[]} */
  const spans = [{ owner: cls, from: 1, to: line.length > 0 ? levels[0] : Infinity }];
  line.forEach((evolution, index) => spans.push({ owner: evolution, from: levels[index] + 1, to: index < line.length - 1 ? levels[index + 1] : Infinity }));
  return spans;
}

// What the next class level adds to the HP and mana. The mana: the rate of
// the latest form of the character's line that has its own (the Arkanista's,
// the Druid's), else the class's, as perClassLevelOf counts it (the code
// review, 12.11.2026: the stats screen told the class's). The HP: what the
// finished combatant has more, as beside that rate each class level after an
// evolution brings a part of the HP up to the next one (evolvedLevelHp), and
// the character's level makes all of it so many times more (hpGrowth).
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ hp: number, mana: number }}
 */
export function classLevelRate(character, content) {
  const own = [...evolutionLine(character, content)].reverse().find((evolution) => evolution.perClassLevel);
  const { mana } = own?.perClassLevel ?? content.classesById[character.classId].perClassLevel;
  /** @param {number} classLevel */
  const hpAt = (classLevel) => playerCombatant(/** @type {any} */ ({ character: { ...character, classLevel }, equipped: [], name: '' }), content).maxHp;
  return { hp: hpAt(character.classLevel + 1) - hpAt(character.classLevel), mana };
}

// How many class levels from `lowest` up to `classLevel` fall in a span.
/**
 * @param {{ from: number, to: number }} span
 * @param {number} lowest
 * @param {number} classLevel
 */
export const levelsIn = (span, lowest, classLevel) => Math.max(0, Math.min(span.to, classLevel) - Math.max(span.from, lowest) + 1);

// HP and mana per class level as a whole: the class's up to the evolution,
// each form's own (perClassLevel, else the form's before it, or the
// class's) after it, so the formulas (formulas.js) give the sum of all.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ hp: number, mana: number }}
 */
export function perClassLevelOf(character, content) {
  const cls = content.classesById[character.classId];
  let rate = cls.perClassLevel;
  let own = false;
  const total = { hp: 0, mana: 0 };
  for (const span of classSpans(character, content)) {
    if (span.owner !== cls && span.owner.perClassLevel) rate = span.owner.perClassLevel;
    const count = levelsIn(span, 1, character.classLevel);
    if (count > 0 && rate !== cls.perClassLevel) own = true;
    total.hp += rate.hp * count;
    total.mana += rate.mana * count;
  }
  if (!own) return cls.perClassLevel;
  return { hp: total.hp / character.classLevel, mana: total.mana / character.classLevel };
}

// The evolution in the character's view: the one it took, with its card,
// or, once it may take one (class level 50 and the skills ready), the cards
// of its two to choose from. With an evolution, the form it grows into
// (`next`) once that can be taken, and the class level it comes at.
/**
 * @param {Character} character
 * @param {Content} content
 * @param {Record<string, any>[] | null} [equipped] What it wears, for what each form to take gives it at once (atOnceOf).
 */
export function evolutionPanel(character, content, equipped = null) {
  const current = evolutionOf(character, content);
  /** @param {Evolution} evolution */
  const card = (evolution) => ({ ...evolutionView(evolution, content, character), ...(equipped && { atOnce: atOnceOf(evolution, character, equipped, content) }) });
  if (current) {
    const next = nextFormOf(current, content);
    return {
      current: evolutionView(current, content, character),
      choices: [],
      next: next && !evolveBlock(character, next.id, content) ? card(next) : null,
      nextLevel: next ? content.balance.progression.classEvolutionLevels[next.stage - 1] : null,
    };
  }
  const ready = character.classLevel >= content.balance.progression.classEvolutionLevels[0] && !skillsBlock(character, content);
  return { current: null, choices: ready ? evolutionChoices(character, content).map(card) : [] };
}

// How a form fights (`style` in evolutions.json): the places of the game it
// shines in, those where it has it harder, and a sentence of it (the author,
// 23.12.2026: „jeśli któraś klasa radzi sobie lepiej w czymś, to gorzej w
// czymś innym”). The first form of a line says it for the whole line, so the
// choice at the first evolution holds; only a form that fights otherwise than
// its line has its own (the author, 30.12.2026: „Lodowy Bóg ma niby w słabych
// stronach walki przeciw pojedynczym bossom a zadaje im absurdalny damage”).
/**
 * @param {Evolution} evolution
 * @param {Content} content
 * @returns {{ shines: string[], uphill: string[], text: string } | null}
 */
export function styleOf(evolution, content) {
  let first = evolution;
  while (first.from) first = content.evolutionsById[first.from];
  return evolution.style ?? first.style ?? null;
}

// What a form gives a character at once beside its trait and its skills, for
// the card it is taken from: its maximum HP before and after, in the gear it
// wears, and how much stronger its blows are (`blow`, a share, all that the
// form gives them: its weapons' and its main statistic's part; none for a
// form that hits with another stat than the one before it, as there a point
// is worth something else).
/**
 * @param {Evolution} evolution
 * @param {Character} character
 * @param {Record<string, any>[]} equipped
 * @param {Content} content
 * @returns {{ hp: [number, number], blow: number }}
 */
export function atOnceOf(evolution, character, equipped, content) {
  const taken = /** @type {Character} */ ({ ...character, evolution: evolution.id, skills: evolvedSkills(evolution.id, content) });
  const [before, after] = [character, taken].map((one) => playerCombatant(/** @type {any} */ ({ character: one, equipped, name: '' }), content));
  /** @param {typeof before} unit */
  const blowOf = (unit) => (unit.weapon.min + unit.weapon.max) * unit.damageScale;
  const [was, key] = [character, taken].map((one) => gearKey(one.classId, one.evolution, content));
  // The stat the weapons hit with is told by their families too, not by the
  // line's own `scaling` alone: the Nekromanta's staffs hit with Intelekt and
  // the Truciciel's daggers with Zręczność, and neither form names a scaling,
  // so the card promised „siła ciosów +6%” for blows that fall by four fifths
  // until the dagger gives way to a staff (the audit of 23.12.2026).
  const hitsWith = (/** @type {string} */ one) => weaponStatsOf(one, content).join();
  const same = weaponScalingOf(key, content) === weaponScalingOf(was, content) && hitsWith(key) === hitsWith(was) && statDamageOf(key, content) === statDamageOf(was, content);
  const blow = same ? blowOf(after) / blowOf(before) - 1 : 0;
  return { hp: [before.maxHp, after.maxHp], blow: Math.max(0, Math.round(blow * 100) / 100) };
}

// An evolution's card: its name (for the character's look), its
// description, path or the evolution it grows out of, growth per class
// level, trait and skills with their numbers at the top level (the author:
// the numbers in their descriptions are those of the top level).
/**
 * @param {Evolution} evolution
 * @param {Content} content
 * @param {Character | null} [character]
 */
export function evolutionView(evolution, content, character = null) {
  const top = (content.evolutionStages?.[(evolution.stage ?? 1) - 1] ?? content.evolutionRules).skillMaxLevel;
  const appearance = character?.appearance;
  const from = evolution.from ? content.evolutionsById[evolution.from] : null;
  return {
    id: evolution.id,
    name: evolutionName(evolution, appearance),
    stage: evolution.stage ?? 1,
    description: evolution.description ?? null,
    // The simplified mode's short card (#299): the form's strong and weak
    // side and, below, its trait and skills in one sentence each.
    strong: evolution.strong ?? null,
    weak: evolution.weak ?? null,
    style: styleOf(evolution, content),
    // The level the skills' numbers are told at.
    skillLevel: top,
    path: evolution.path ?? null,
    pathName: evolution.path ? (content.skillsById[evolution.path]?.name ?? null) : null,
    fromName: from ? evolutionName(from, appearance) : null,
    growth: Object.entries(evolution.growth).map(([stat, value]) => ({ stat, name: content.statsById[stat].name, value })),
    trait: { name: evolution.trait.name, text: evolution.trait.text, brief: evolution.trait.brief ?? null },
    skills: evolution.skills.map((/** @type {string} */ id) => {
      const skill = content.skillsById[id];
      return {
        id,
        name: skill.name,
        style: skill.style,
        from: skill.from ? (content.skillsById[skill.from]?.name ?? null) : null,
        description: skill.description,
        brief: skill.brief ?? null,
        effect: skillText(skill.effect, skill, skillParams(skill, top, content), content),
        // The card tells of the form, not of a character: Mądrość gives such
        // a skill's heals and shields more than it says (combatant.js).
        ...(content.balance.statRule && isWise(skill.params) && { wise: true }),
      };
    }),
  };
}

// What the art of a second or third form and of its skills stands in with
// until they have their own (the client's art.js): a form takes the
// portrait, walk and ride of the form it grows out of (`forms`; a third
// form's chain goes on to the first evolution's); a grown skill the icon,
// sound and look of the skill it grew from, and a new one those of the
// skill of the form before it in the same place, or, where the grown skill
// came from that one, of the other (`skills`: the ids in their order, a
// third form's skill through its second form's to the first evolution's).
// Real art only needs its files and ids.
/** @param {Content} content */
export function evolutionArt(content) {
  /** @type {Record<string, string>} */
  const forms = {};
  /** @type {Record<string, string>} */
  const stand = {};
  for (const evolution of content.evolutions) {
    const parent = evolution.from ? content.evolutionsById[evolution.from] : null;
    if (!parent) continue;
    forms[evolution.id] = parent.id;
    const grownFrom = content.skillsById[evolution.skills[0]]?.from;
    evolution.skills.forEach((/** @type {string} */ id, /** @type {number} */ index) => {
      const from = content.skillsById[id]?.from;
      const same = parent.skills[index];
      stand[id] = from ?? (same === grownFrom ? (parent.skills.find((/** @type {string} */ other) => other !== grownFrom) ?? same) : same);
    });
  }
  // Each skill's whole line of stand-ins, the nearest first.
  /** @type {Record<string, string[]>} */
  const skills = {};
  for (const id of Object.keys(stand)) {
    /** @type {string[]} */
    const line = [];
    for (let next = stand[id]; next && line.length < 4; next = stand[next]) line.push(next);
    skills[id] = line;
  }
  return { forms, skills };
}
