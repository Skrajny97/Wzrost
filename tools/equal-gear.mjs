// @ts-check
// Every form of a stage on the same gear (the author, 22.12.2026: „Chodzi o
// to, by klasy na tym samym stopniu ewolucji miały mniej więcej balans na tym
// samym eq i warunkach, a żeby jednocześnie kolejne formy były wyraźnie
// silniejsze”). The live Arena's own duels say little of it, as the players
// of a class wear better or worse things than another's. So here each
// character of the Arena is remade as every form of its stage, of every
// class, with all it has: its levels, its skills' levels, its professions,
// its Rdzeń, and its items, each made into the form's own kind with its
// rarity, level, upgrade, gem and affixes kept (regearItem), the affixes'
// statistics by their part in the build (the main one into the form's main
// one, and so on), and its points spread as „Rozdaj według klasy” does. Then
// it fights itself: each form against each other form of the stage, both
// attacking as often, by the Arena's rules.
//
// Beside the duels, in the game as it is: how the players of a class have
// given their points against „Rozdaj według klasy”, and what the affixes they
// wear add to (spreads), as means over the class's characters.
//
// And each character as each form against itself as the form it evolved from,
// that one with its skills at their top (ladder): an evolution must not
// weaken (the author's 3004–3006 A).
//
// At the first stage also every character of it seen in the last week, in the
// Arena or not, in three parts by how much its affixes and professions give
// (thirds): most new players have little of either. What each part has, and
// how its characters do as each class, a sample of them spread evenly.
//
// Only reads the live database. The repository and its logs are public, so
// it prints only means over all characters of a stage, in whole percent, and
// nothing at all for fewer than LEAST of them; no names, ids, guilds or
// levels, and an error says only where it was, never what it read.
//
//   STAGE=1 node tools/equal-gear.mjs        the first forms (1 to 4)
//   EQUAL_FAKE=1 STAGE=3 node tools/equal-gear.mjs   on model players, to try the code
//   PROPOSAL=1                               in a copy of the game with
//                                            tools/proposals/*.patch applied,
//                                            and with each set of numbers of
//                                            tools/equal-gear.json on top, if
//                                            there is one (its form:
//                                            tools/proposal-variants.mjs)
//
// Run by .github/workflows/equal-gear.yml, a job for each stage.

import { existsSync, readFileSync } from 'node:fs';

import { loadData } from './validate-data.mjs';
import { playerOf } from './difficulty-sim.mjs';
import { put } from './proposal-variants.mjs';
import { givenPoints } from './given-points.mjs';
import * as engine from '../src/engine/index.js';

/** @typedef {Record<string, any>} Any */

const FAKE = process.env.EQUAL_FAKE === '1';
const STAGE = Number(process.env.STAGE ?? 1);
// A cell is printed only from at least so many different characters.
const LEAST = 3;
// The duels of a pair of forms on one character, each way.
const SEEDS = Number(process.env.SEEDS ?? 2);
const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const WEEK = 7 * 24 * 60 * 60 * 1000;
// The most characters of a third of the stage that fight.
const SAMPLE = 20;

// Never what was read: only the kind of an error and where in the code.
/** @param {unknown} error @returns {never} */
function stop(error) {
  const places = String(/** @type {any} */ (error)?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${/** @type {any} */ (error)?.name ?? 'error'} at ${places.slice(0, 4).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const raw = loadData();
const content = engine.buildContent(raw);

/** @param {string | null | undefined} formId */
const stageOf = (formId) => {
  let stage = 0;
  for (let form = formId ? content.evolutionsById[formId] : null; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
const forms = content.evolutions.filter((/** @type {Any} */ form) => stageOf(form.id) === STAGE).sort((/** @type {Any} */ a, /** @type {Any} */ b) => CLASSES.indexOf(a.classId) - CLASSES.indexOf(b.classId));
const className = Object.fromEntries(content.classes.map((/** @type {Any} */ one) => [one.id, one.name]));

// --- The characters ---

/** @param {unknown} text @param {any} fallback */
const parse = (text, fallback) => {
  try {
    return JSON.parse(String(text ?? '')) ?? fallback;
  } catch {
    return fallback;
  }
};

/** @param {boolean} [everyone] every character of the stage seen in the last week, not only the Arena's
 * @returns {Promise<{ character: Any, equipped: Any[] }[]>} */
async function loadCharacters(everyone = false) {
  if (FAKE) {
    // Each class and path, at three levels of the stage.
    const levels = { 1: [50, 65, 85], 2: [95, 125, 160], 3: [190, 230, 270], 4: [290, 320, 350], 5: [370, 410, 450] }[STAGE] ?? [50];
    return content.classes.flatMap((/** @type {Any} */ cls) =>
      content.evolutions
        .filter((/** @type {Any} */ form) => form.classId === cls.id && !form.from)
        .flatMap((/** @type {Any} */ form, /** @type {number} */ path) => levels.map((level, set) => playerOf('realistic', cls.id, level, content, set + path, form.path))),
    );
  }
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) throw new Error('no access');
  // D1 is the live game's own database: a pause after each query, and when it
  // answers 429 a longer wait and another try, as in tools/arena-review.mjs.
  /** @param {string} path @param {RequestInit} [init] */
  const ask = async (path, init = {}) => {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      const answer = await response.json().catch(() => null);
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 400));
      if (response.status === 200) return answer;
      if (response.status !== 429 || attempt >= 8) {
        console.log(`the database answered ${response.status}`);
        process.exit(1);
      }
    }
  };
  const found = await ask('/d1/database?name=wzrost');
  const base = (found?.result ?? []).find((/** @type {Any} */ one) => one.name === 'wzrost');
  if (!base) throw new Error('no database');
  /** @param {string} text @param {unknown[]} params @returns {Promise<Any[]>} */
  const select = async (text, params) => (await ask(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) }))?.result?.[0]?.results ?? [];

  const mine = forms.map((/** @type {Any} */ form) => form.id);
  const rows = await select(
    `SELECT c.id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.skills, c.evolution, c.professions, c.core
     FROM ${everyone ? 'characters c' : 'arena_ratings r JOIN characters c ON c.id = r.character_id'} WHERE c.evolution IN (${mine.map(() => '?').join(', ')})${everyone ? " AND c.role = 'player' AND c.seen_at > ?" : ''}`,
    everyone ? [...mine, Date.now() - WEEK] : mine,
  );
  const byId = new Map();
  for (const row of rows) {
    const stored = parse(row.core, {});
    const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((/** @type {Any} */ artifact) => engine.knownArtifact(artifact, content));
    byId.set(row.id, {
      character: {
        classId: row.class_id,
        level: row.level,
        xp: row.xp,
        classLevel: row.class_level,
        classXp: row.class_xp,
        points: givenPoints(parse(row.points, {})),
        bonusPoints: row.bonus_points ?? 0,
        position: row.position,
        skills: parse(row.skills, {}),
        evolution: row.evolution,
        professions: parse(row.professions, {}),
        ...(absorbed.length > 0 && { core: { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } }),
      },
      equipped: [],
    });
  }
  const ids = [...byId.keys()];
  for (let start = 0; start < ids.length; start += 50) {
    const batch = ids.slice(start, start + 50);
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch);
    for (const item of worn) {
      const data = parse(item.data, null);
      if (data) byId.get(item.c)?.equipped.push({ id: `${start}`, equippedSlot: item.slot, ...data });
    }
  }
  return [...byId.values()];
}

// --- A character as a form ---

// The statistics by their part in a build: its own first (the points of
// „Rozdaj według klasy”, the most first, the Witalność always in its place),
// the ones it does not take after them, in the stats' order.
// `game`: the rules whose spread it is, as a proposal may spread them anew.
/** @param {string} key a gear key @param {Any} [game] */
const order = (key, game = content) => {
  const auto = engine.autoPointsOf(key, game);
  const taken = Object.keys(auto)
    .filter((stat) => stat !== 'vitality')
    .sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((/** @type {string} */ stat) => stat !== 'vitality' && !taken.includes(stat))];
};
/** @param {Any} fighter @param {Any} form @param {Any} game */
function as(fighter, form, game) {
  const { character: own, equipped } = fighter;
  const was = engine.gearKey(own.classId, own.evolution, game);
  const key = engine.gearKey(form.classId, form.id, game);
  const [from, to] = [order(was), order(key, game)];
  const stat = Object.fromEntries(from.map((id, k) => [id, to[k]]));
  const levels = game.evolutionsById[own.evolution].skills.map((/** @type {string} */ id) => own.skills?.[id] ?? 0);
  const character = {
    ...own,
    classId: form.classId,
    evolution: form.id,
    position: game.classesById[form.classId].position,
    skills: Object.fromEntries(form.skills.map((/** @type {string} */ id, /** @type {number} */ k) => [id, levels[k] ?? 0])),
    points: {},
  };
  character.points = engine.autoDistribute(character, game);
  return {
    character,
    name: 'x',
    equipped: equipped.map((/** @type {Any} */ item) => {
      const made = engine.regearItem(item, key, game) ?? item;
      return { ...made, affixes: (made.affixes ?? []).map((/** @type {Any} */ affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) };
    }),
  };
}

// --- The points given ---

// How the players of each class have given their points: the mean shares of
// the statistics by their part in the spread of their form („Rozdaj według
// klasy”): its first, its second, the Witalność, its others and those
// outside it; the share left ungiven, and how much of what is given lies
// elsewhere than the spread puts it. The same shares of what the affixes
// they wear add. Only means of whole characters' shares, in whole percent,
// and nothing for a class with fewer than LEAST of them.
/** @param {{ character: Any, equipped: Any[] }[]} fighters */
function spreads(fighters) {
  console.log(`\n=== rozdane punkty: ${STAGE}. etap, średni udział po postaciach klasy ===`);
  const PARTS = /** @type {const} */ (['główna', 'druga', 'Witalność', 'inne swoje', 'cudze']);
  for (const id of CLASSES) {
    const own = fighters.filter(({ character }) => character.classId === id);
    if (own.length < LEAST) {
      console.log(`  ${className[id]}: –`);
      continue;
    }
    const given = PARTS.map(() => 0);
    const worn = PARTS.map(() => 0);
    let free = 0;
    let moved = 0;
    for (const { character, equipped } of own) {
      const key = engine.gearKey(character.classId, character.evolution, content);
      const auto = engine.autoPointsOf(key, content);
      const as = engine.statAsOf(key, content);
      const [first, second] = order(key);
      /** @param {string} stat */
      const part = (stat) => (stat === 'vitality' ? 2 : stat === first ? 0 : !auto[stat] ? 4 : stat === second ? 1 : 3);
      /** @param {[string, number][]} entries @returns {Record<string, number>} */
      const shares = (entries) => {
        /** @type {Record<string, number>} */
        const sums = {};
        for (const [stat, value] of entries) if (content.statIds.includes(stat) && value > 0) sums[as[stat] ?? stat] = (sums[as[stat] ?? stat] ?? 0) + value;
        const all = Object.values(sums).reduce((sum, value) => sum + value, 0);
        return Object.fromEntries(Object.entries(sums).map(([stat, value]) => [stat, value / all]));
      };
      const points = shares(Object.entries(character.points));
      for (const [stat, share] of Object.entries(points)) given[part(stat)] += share;
      const affixes = equipped.flatMap((item) => (item.affixes ?? []).map((/** @type {Any} */ affix) => /** @type {[string, number]} */ ([affix.stat, affix.value])));
      for (const [stat, share] of Object.entries(shares(affixes))) worn[part(stat)] += share;
      const spent = engine.spentPoints(character);
      free += Math.max(0, 1 - spent / Math.max(1, engine.earnedPoints(character, content)));
      const suggested = shares(Object.entries(auto));
      moved += content.statIds.reduce((/** @type {number} */ sum, /** @type {string} */ stat) => sum + Math.abs((points[stat] ?? 0) - (suggested[stat] ?? 0)), 0) / 2;
    }
    /** @param {number[]} sums */
    const line = (sums) => PARTS.map((name, index) => `${name} ${pct(sums[index], own.length)}`).join(', ');
    console.log(`  ${className[id]}: punkty: ${line(given)}; nierozdane ${pct(free, own.length)}, inaczej niż podpowiedź ${pct(moved, own.length)}; właściwości przedmiotów: ${line(worn)}`);
  }
}

// --- What a character of the stage is made of ---

// What the characters of the stage have on average, so that a model of them
// (outside the live database) can be built alike: what the affixes they wear
// and their professions add to each statistic, a level, by its place in the
// spread of their form (order), the armour, the resistance and the weapon of
// their items against the model player's of the same form and level, their
// skills' levels and what their Rdzeń adds. One line of means over all the
// stage's characters, nothing for fewer than LEAST of them.
/** @param {{ character: Any, equipped: Any[] }[]} fighters @param {string} [who] */
function makeup(fighters, who = '') {
  console.log(`\n=== z czego jest postać${who}: ${STAGE}. etap, średnio po postaciach etapu ===`);
  if (fighters.length < LEAST) return console.log('–');
  const PLACES = 8;
  const worn = Array.from({ length: PLACES }, () => 0);
  const learned = Array.from({ length: PLACES }, () => 0);
  const items = { armor: 0, magicResist: 0, weapon: 0 };
  const skills = [0, 0];
  /** @type {Record<string, number>} */
  const core = {};
  const top = content.evolutionStages[STAGE - 1].skillMaxLevel;
  for (const [index, { character, equipped }] of fighters.entries()) {
    const key = engine.gearKey(character.classId, character.evolution, content);
    const as = engine.statAsOf(key, content);
    const places = ['vitality', ...order(key)];
    const { sources, bonuses } = engine.computeStats(character, equipped, content);
    for (const [stat, { equipment, professions }] of /** @type {[string, Any][]} */ (Object.entries(sources))) {
      const place = places.indexOf(as[stat] ?? stat);
      worn[place] += equipment / character.level;
      learned[place] += professions / character.level;
    }
    let first = content.evolutionsById[character.evolution];
    while (first.from) first = content.evolutionsById[first.from];
    const model = playerOf('realistic', character.classId, character.level, content, index % 8, first.path);
    const theirs = engine.computeStats({ ...model.character, evolution: character.evolution }, model.equipped, content).bonuses;
    /** @param {Any[]} list */
    const blow = (list) => {
      const held = list.find((item) => item.equippedSlot === 'weapon' || (!item.equippedSlot && item.slot === 'weapon'));
      const { min, max } = held ? engine.upgradedItem(held, content).damage : { min: 1, max: 1 };
      return (min + max) / 2;
    };
    items.armor += Math.log(Math.max(1, bonuses.armor) / Math.max(1, theirs.armor));
    items.magicResist += Math.log(Math.max(1, bonuses.magicResist) / Math.max(1, theirs.magicResist));
    items.weapon += Math.log(blow(equipped) / blow(model.equipped));
    content.evolutionsById[character.evolution].skills.forEach((/** @type {string} */ id, /** @type {number} */ k) => (skills[k] += (character.skills?.[id] ?? 0) / top));
    for (const [name, value] of Object.entries(character.core ? engine.coreEffects(character.core, key, content) : {})) if (typeof value === 'number') core[name] = (core[name] ?? 0) + value;
  }
  const n = fighters.length;
  /** @param {number[]} sums */
  const line = (sums) => sums.map((sum, place) => `${place === 0 ? 'Witalność' : place} ${(sum / n).toFixed(2)}`).join(', ');
  console.log(`  właściwości przedmiotów na poziom, według miejsca w rozkładzie: ${line(worn)}`);
  console.log(`  profesje na poziom: ${line(learned)}`);
  console.log(`  wobec modelu: ${[['pancerz', items.armor], ['odporność na magię', items.magicResist], ['broń', items.weapon]].map(([name, sum]) => `${name} ${Math.round(100 * Math.exp(Number(sum) / n))}%`).join(', ')}`);
  console.log(`  umiejętności: ${skills.map((sum) => pct(sum, n)).join(', ')} pełnego poziomu; Rdzeń: ${Object.entries(core).map(([name, sum]) => `${name} ${(sum / n).toFixed(3)}`).join(', ') || '–'}`);
}

// How much a character's affixes and professions give, a level.
/** @param {{ character: Any, equipped: Any[] }} fighter @returns {number} */
const development = ({ character, equipped }) =>
  Object.values(engine.computeStats(character, equipped, content).sources).reduce((/** @type {number} */ sum, /** @type {Any} */ { equipment, professions }) => sum + equipment + professions, 0) / character.level;

// The stage's characters in three equal parts by it, the least developed
// first, each with its name; none for fewer than LEAST in a part.
/** @param {{ character: Any, equipped: Any[] }[]} fighters @returns {[string, { character: Any, equipped: Any[] }[]][]} */
function thirds(fighters) {
  const sorted = fighters.map((fighter) => ({ fighter, value: development(fighter) })).sort((a, b) => a.value - b.value).map(({ fighter }) => fighter);
  const size = Math.floor(sorted.length / 3);
  if (size < LEAST) return [];
  return [['najsłabiej rozwinięta trzecia część', sorted.slice(0, size)], ['środkowa trzecia część', sorted.slice(size, sorted.length - size)], ['najlepiej rozwinięta trzecia część', sorted.slice(sorted.length - size)]];
}
// At most SAMPLE of a part, spread evenly over it.
/** @template T @param {T[]} list @returns {T[]} */
const sampled = (list) => (list.length <= SAMPLE ? list : Array.from({ length: SAMPLE }, (_, k) => list[Math.floor(((k + 0.5) * list.length) / SAMPLE)]));

// --- The first day of a proposal ---

// What a proposal does to the characters as they stand: each as it is
// today, against itself under the proposal's rules with its points given
// anew by „Rozdaj według klasy” and its items untouched, and then with each
// affix of a statistic its form does not live by changed into one it does.
// The strength is its blows' damage over time and what it stands against
// blows half physical, half magical, both in per cent of today's: means over
// a class, and over the weakest tenth of the stage (by today's strength
// beside the model player's of its level), nothing for fewer than LEAST.
/** @param {{ character: Any, equipped: Any[] }[]} fighters @param {Any} game @param {string} name */
function firstDay(fighters, game, name) {
  console.log(`\n=== ${name}: ${STAGE}. etap, pierwszy dzień: siła wobec dzisiejszej (cios / wytrzymałość), średnio ===`);
  /** @param {Any} one @param {Any} rules @returns {[number, number]} */
  const strength = (one, rules) => {
    const unit = /** @type {Any} */ (engine.playerCombatant({ ...one, name: 'x' }, rules));
    const { combat } = rules.balance;
    const level = one.character.level;
    const crit = /** @type {any} */ (engine).critChance(unit, level, rules.balance);
    const blow = ((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale * unit.speed * (1 + crit * (combat.critMultiplier - 1 + (unit.critPower ?? 0)));
    const taken = ((1 - engine.reduction(unit.armor, level, rules.balance)) * (1 - engine.cappedChance(unit.dodgeRating, level, combat.dodgeCap, rules.balance)) + 1 - engine.reduction(unit.magicResist, level, rules.balance)) / 2;
    return [Math.log(blow), Math.log(unit.maxHp / taken)];
  };
  const rows = fighters.map((fighter, index) => {
    const { character, equipped } = fighter;
    const now = strength({ character, equipped }, content);
    const anew = { ...character, points: {} };
    anew.points = engine.autoDistribute(anew, game);
    const same = strength({ character: anew, equipped }, game);
    const lives = /** @type {any} */ (engine).ownStatsOf(character, game);
    const as = engine.statAsOf(engine.gearKey(character.classId, character.evolution, game), game);
    const into = content.statIds.filter((/** @type {string} */ stat) => lives.includes(stat));
    let turn = 0;
    const changed = equipped.map((item) => ({
      ...item,
      affixes: (item.affixes ?? []).map((/** @type {Any} */ affix) => (content.statIds.includes(affix.stat) && !lives.includes(as[affix.stat] ?? affix.stat) ? { ...affix, stat: into[turn++ % into.length] } : affix)),
    }));
    const later = strength({ character: anew, equipped: changed }, game);
    let first = content.evolutionsById[character.evolution];
    while (first.from) first = content.evolutionsById[first.from];
    const model = playerOf('realistic', character.classId, character.level, content, index % 8, first.path);
    const theirs = strength({ ...model, character: { ...model.character, evolution: character.evolution } }, content);
    return { classId: character.classId, beside: now[0] + now[1] - theirs[0] - theirs[1], same: [same[0] - now[0], same[1] - now[1]], later: [later[0] - now[0], later[1] - now[1]] };
  });
  /** @param {string} who @param {typeof rows} some */
  const line = (who, some) => {
    if (some.length < LEAST) return console.log(`  ${who}: –`);
    /** @param {(row: (typeof rows)[number]) => number} pick */
    const mean = (pick) => `${Math.round(100 * Math.exp(some.reduce((sum, row) => sum + pick(row), 0) / some.length))}%`;
    console.log(`  ${who}: przedmioty bez zmian ${mean((row) => row.same[0])} / ${mean((row) => row.same[1])}, po zamianie cudzych właściwości ${mean((row) => row.later[0])} / ${mean((row) => row.later[1])}`);
  };
  for (const id of CLASSES) line(className[id], rows.filter((row) => row.classId === id));
  const weakest = [...rows].sort((a, b) => a.beside - b.beside).slice(0, Math.max(LEAST, Math.round(rows.length / 10)));
  line('najsłabsza dziesiąta część etapu', rows.length < LEAST ? [] : weakest);
}

// --- The duels ---

const SCORE = /** @type {Record<string, number>} */ ({ win: 1, draw: 0.5, loss: 0 });
/** @param {number} sum @param {number} count */
const pct = (sum, count) => (count ? `${Math.round((100 * sum) / count)}%` : '–');

/** @param {{ character: Any, equipped: Any[] }[]} fighters @param {Any} game @param {string} label */
function measure(fighters, game, label) {
  console.log(`\n=== ${label}: ${STAGE}. etap, każda postać w każdej formie, sama ze sobą ===`);
  // Fewer characters than LEAST: nothing.
  if (fighters.length < LEAST) return console.log('–');
  const list = forms.map((/** @type {Any} */ form) => game.evolutionsById[form.id]);
  const score = list.map(() => list.map(() => 0));
  let limits = 0;
  let duels = 0;
  // What a form's character has against the model player's
  // (tools/difficulty-sim.mjs) of the same form at the same level: the mean
  // of the ratios over the characters and the class's forms.
  const VALUES = /** @type {const} */ (['maxHp', 'blow', 'armor', 'magicResist', 'critRating', 'dodgeRating', 'speed']);
  /** @type {Record<string, Record<string, number>>} */
  const ratios = Object.fromEntries(CLASSES.map((id) => [id, Object.fromEntries(VALUES.map((value) => [value, 0]))]));
  /** @param {Any} one */
  const values = (one) => {
    const unit = /** @type {Any} */ (engine.playerCombatant(one, game));
    return /** @type {Any} */ ({ ...unit, blow: ((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale });
  };
  for (const [index, fighter] of fighters.entries()) {
    const made = list.map((/** @type {Any} */ form) => as(fighter, form, game));
    for (const [i, form] of list.entries()) {
      let first = form;
      while (first.from) first = game.evolutionsById[first.from];
      const model = playerOf('realistic', form.classId, fighter.character.level, game, index % 8, first.path);
      const [mine, theirs] = [values(made[i]), values({ ...model, character: { ...model.character, evolution: form.id }, name: 'x' })];
      for (const value of VALUES) ratios[form.classId][value] += Math.log(Math.max(1, mine[value]) / Math.max(1, theirs[value]));
    }
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        for (const [attacker, defender] of [[i, j], [j, i]]) {
          for (let seed = 0; seed < SEEDS; seed++) {
            const duel = engine.arenaDuel({ attacker: made[attacker], defender: made[defender], seed: `equal:${index}:${attacker}:${defender}:${seed}` }, game, { record: false });
            score[attacker][defender] += SCORE[duel.result];
            score[defender][attacker] += 1 - SCORE[duel.result];
            duels += 1;
            if (duel.limit) limits += 1;
          }
        }
      }
    }
  }
  const each = 2 * SEEDS * fighters.length;
  /** @param {number} i @param {(j: number) => boolean} pick */
  const against = (i, pick) => {
    const rivals = list.map((/** @type {Any} */ _, /** @type {number} */ j) => j).filter((/** @type {number} */ j) => j !== i && pick(j));
    return [rivals.reduce((/** @type {number} */ sum, /** @type {number} */ j) => sum + score[i][j], 0), rivals.length * each];
  };
  console.log(`postaci: co najmniej ${LEAST}; pojedynków zakończonych przez sędziego: ${pct(limits, duels)}`);
  console.log('Formy: wygrane z pozostałymi formami etapu');
  for (const id of CLASSES) {
    console.log(`  ${className[id]}: ${list.map((/** @type {Any} */ form, /** @type {number} */ i) => [form, i]).filter(([form]) => form.classId === id).map(([form, i]) => `${form.name} ${pct(.../** @type {[number, number]} */ (against(i, () => true)))}`).join(', ')}`);
  }
  console.log('Klasy: wygrane z innymi klasami, razem i z każdą');
  for (const id of CLASSES) {
    const mine = list.map((/** @type {Any} */ form, /** @type {number} */ i) => [form, i]).filter(([form]) => form.classId === id).map(([, i]) => i);
    /** @param {(j: number) => boolean} pick */
    const all = (pick) => mine.map((/** @type {number} */ i) => against(i, pick)).reduce((sum, [won, count]) => [sum[0] + won, sum[1] + count], [0, 0]);
    const others = CLASSES.filter((other) => other !== id).map((other) => `${className[other]} ${pct(.../** @type {[number, number]} */ (all((j) => list[j].classId === other)))}`);
    console.log(`  ${className[id]}: ${pct(.../** @type {[number, number]} */ (all((j) => list[j].classId !== id)))} (${others.join(', ')})`);
  }
  console.log('Wartości postaci wobec modelu symulacji (model = 100%), średnio po postaciach i formach klasy');
  for (const id of CLASSES) {
    const count = fighters.length * list.filter((/** @type {Any} */ form) => form.classId === id).length;
    console.log(`  ${className[id]}: ${[['HP', 'maxHp'], ['cios', 'blow'], ['pancerz', 'armor'], ['odporność na magię', 'magicResist'], ['krytyk', 'critRating'], ['unik', 'dodgeRating'], ['szybkość', 'speed']].map(([name, value]) => `${name} ${Math.round(100 * Math.exp(ratios[id][value] / count))}%`).join(', ')}`);
  }
}

// --- Each form against its previous one ---

// Each character as each form of the stage against itself as the form it
// evolved from (at the first stage as its class without an evolution), with
// the skills of that one at their top: the share won, over all the
// characters. Nothing for fewer than LEAST of them.
/** @param {{ character: Any, equipped: Any[] }[]} fighters @param {Any} game @param {string} label */
function ladder(fighters, game, label) {
  console.log(`\n=== ${label}: ${STAGE}. etap, każda forma przeciw swojej poprzedniej ===`);
  if (fighters.length < LEAST) return console.log('–');
  /** @type {Record<string, string[]>} */
  const lines = Object.fromEntries(CLASSES.map((id) => [id, []]));
  for (const { id } of forms) {
    const form = game.evolutionsById[id];
    const from = form.from ? game.evolutionsById[form.from] : null;
    const top = from ? game.evolutionStages[STAGE - 2].skillMaxLevel : game.balance.skills.maxLevel;
    const root = game.skills.filter((/** @type {Any} */ skill) => skill.classId === form.classId && !skill.evolution).map((/** @type {Any} */ skill) => skill.id);
    const known = from ? from.skills : [form.path, root.find((/** @type {string} */ skill) => skill !== form.path)];
    let won = 0;
    let duels = 0;
    for (const [index, fighter] of fighters.entries()) {
      const mine = as(fighter, form, game);
      const theirs = as(fighter, from ?? { ...form, skills: known }, game);
      theirs.character.skills = Object.fromEntries(known.map((/** @type {string} */ skill) => [skill, top]));
      if (!from) delete theirs.character.evolution;
      for (const attacks of [true, false]) {
        for (let seed = 0; seed < SEEDS; seed++) {
          const duel = engine.arenaDuel({ attacker: attacks ? mine : theirs, defender: attacks ? theirs : mine, seed: `ladder:${index}:${id}:${attacks}:${seed}` }, game, { record: false });
          won += attacks ? SCORE[duel.result] : 1 - SCORE[duel.result];
          duels += 1;
        }
      }
    }
    lines[form.classId].push(`${form.name} ${pct(won, duels)}`);
  }
  for (const id of CLASSES) console.log(`  ${className[id]}: ${lines[id].join(', ')}`);
}

const fighters = (await loadCharacters()).filter((one) => stageOf(one.character.evolution) === STAGE);
const started = performance.now();
const label = process.env.PROPOSAL === '1' ? 'propozycja' : 'gra teraz';
const parts = STAGE === 1 ? thirds(await loadCharacters(true)) : [];
measure(fighters, content, label);
if (process.env.PROPOSAL !== '1') {
  ladder(fighters, content, label);
  spreads(fighters);
  makeup(fighters);
  if (parts.length > 0) {
    const usual = fighters.reduce((sum, fighter) => sum + development(fighter), 0) / fighters.length;
    console.log(`\n=== rozwój postaci: ${STAGE}. etap, wszystkie z ostatniego tygodnia, wobec średniej z Areny ===`);
    for (const [who, some] of parts) console.log(`  ${who}: ${pct(some.reduce((sum, fighter) => sum + development(fighter), 0) / usual, some.length)} punktów z przedmiotów i profesji`);
  }
  for (const [who, some] of parts) {
    makeup(some, `, ${who}`);
    measure(sampled(some), content, `${label}, ${who}`);
  }
}
const sets = new URL('./equal-gear.json', import.meta.url);
if (process.env.PROPOSAL === '1' && existsSync(sets)) {
  for (const { name, set } of JSON.parse(readFileSync(sets, 'utf8'))) {
    // The sets stop when the job has taken long enough.
    if (performance.now() - started > 12 * 60 * 1000) break;
    const data = structuredClone(raw);
    for (const [path, value] of Object.entries(set)) put(data, path, value);
    const game = engine.buildContent(data);
    measure(fighters, game, name);
    ladder(fighters, game, name);
    if (/** @type {any} */ (engine).ownStatsOf) firstDay(fighters, game, name);
    for (const [who, some] of parts) measure(sampled(some), game, `${name}, ${who}`);
  }
}
