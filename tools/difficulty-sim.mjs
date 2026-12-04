// Difficulty check: explorations in the newest inner region of a level, for
// the typical character of tools/simulate.mjs (gear from the hours played,
// rare items with the main stat, no upgrades, no evolution, no companions,
// no potions) and for a "realistic" player who uses what the game gives by
// then: the later bases (Tiers), rarer items, the Kowadło, the main path's
// evolutions, companions from the Kwatery, healing potions and trophies of
// the Encyklopedia (the author, 432: "jeśli bierzesz pod uwagę ekwipunek i
// towarzyszy, ludzie mówią, że jest za łatwo i tak"). Measures fainting and
// HP at the end of explorations, XP and gold an hour, and, apart, single
// fights with the place's elite and champion at full HP.
//
//   node tools/difficulty-sim.mjs                              all levels, 60 and 240 minutes
//   node tools/difficulty-sim.mjs --levels 75,100 --hunts 300 --models typical,casual,low,realistic
//   node tools/difficulty-sim.mjs --set monsters.endGame.damage=0.5 --json out.json --rare 200
//   node tools/difficulty-sim.mjs --models realistic-nocomp,realistic-noevo   one part left out
//   node tools/difficulty-sim.mjs --hard                       Trudne wyprawy (629 A)
//   node tools/difficulty-sim.mjs --hell                       Piekielne wyprawy (19.11.2026)
//   node tools/difficulty-sim.mjs --party 1,2,3 --levels 250,300   alone and in a Drużyna of 2 and 3
//
// `--party N` (N 2 or 3): a Drużyna's trip instead of the player with its
// companions (partyRoster below): N players of the model and level fight
// together, as the game sends a Drużyna (parties.js, trips.js), with no
// companions. The class measured leads the trip: its potions are the
// trip's, the other players carry none (a member's own are not taken), and
// each has its own trophies. The others' classes change from one
// exploration to the next as the companions' do (all pairs of classes in
// turn), each with its own draw of the gear. The HP measured is the
// leader's, as the player's alone; the party's average is in the JSON
// (`partyEndHp`). `1` is the player alone with its companions, as without
// the option.
//
// Models: `typical` (tools/simulate.mjs), `casual` (the least any player of
// the level has: the evolution, which the class waits for at 50 and 100, and
// the later bases that drop, with the typical character's rare items and
// nothing more), `casualcomp` (the same with companions as they come from
// the Karczma), `low` and `realistic` (below). `realistic-nocomp` and the
// like leave one part out: -nocomp, -noevo, -noupg, -nopot, -notier,
// -norarity, -notrophy, and -nocompgear, the player's items on the
// companions (they keep the weapon and body armour they came with).
//
// The newest inner region of a level is the one holding it (the character
// at its top, as at 50 in Serce Uroczyska, 46–50), and past the content a
// stand-in of five levels ending at it, with the last region's creatures,
// elite and champion. `--offset 1` takes the region five levels higher,
// `--offset -1` the one before.
//
// The realistic player (realisticPlan), from the game's own data:
// - class level, skills and stat points as the typical character; from
//   class level 50 the main path's first evolution, from 100 its second
//   form, from 200 its third (where the data has one), with the Skill
//   Points spent as they come (evolution-sim.mjs);
// - all nine slots from level 30 (two more than the typical character
//   before), items of the typical character's level (gearLevel), each of
//   the latest base its class level and the item's level allow (Tier II
//   from 10, III from 25, IV from 50), with the affixes the game rolls and
//   one of them the class's main stat (kept among the finds, or rolled
//   again by the Zaklinaczka), drawn GEAR_SETS times so that luck with the
//   finds averages out; rarities: rare up to 29, unique weapon and chest from 30, epic
//   weapon, chest and off-hand (unique elsewhere) from 50, a legendary
//   weapon (epic chest, off-hand and head) from 100, legendary weapon and
//   chest (epic elsewhere) from 150;
// - upgrades on the Kowadło: +1 at 10, +2 at 20, +3 at 30, +4 at 40, +5
//   from 50, +6 from 90, +7 from 125, the weapon one more from 50: a player
//   who puts most of its gold into gear (taking one whole set of items of
//   the level from +0 there costs, on average with the failures, 40–70% of
//   all the gold explored until then, e.g. about 40 000 of 60 000 at 50;
//   the Kowadło itself costs little), so an upper bound;
// - companions: none before 30 (the Osada opens at 20, the Kwatery and a
//   hire cost about 2 500 gold, ten hours of exploring then), one from 30,
//   two from 50 (the second bed costs 5 120 gold and 20 hours of building).
//   Each at the character's level and class level (1287 B, 1.12.2026: a
//   companion fights at its character's levels, with the form of its path
//   the class level has reached), of a class that changes from one
//   exploration to the next (all 20 pairs of classes in turn), with two of
//   its class's skills and two traits in turn, and all nine slots filled
//   with the player's hand-me-downs: rare items of the latest Tier at the
//   character's item level, with its form's main stat, upgraded two levels
//   below the character's (companionsOf), and the relation's standing
//   (Znajomy at 30, Stały klient at 40, Zaufany from 50, Przyjaciel from 90,
//   the second companion one standing lower). Before 1287 B: a level below
//   the character, a rare weapon, body armour and talisman;
// - healing potions: two Mniejsze at 20, then Zwykłe (35%) and from 100
//   Duże (50%): three on an hour's exploration, five on longer ones,
//   drunk below 40% HP (the game's default mark);
// - trophies (+5% damage) against the creatures of the place's usual
//   encounters from 30.
// The `low` variant is a weaker but still engaged player: one rarity lower
// everywhere, two upgrades fewer (a whole set from +0 costs 6–12% of the
// gold explored until then), companions with the gear they come with (a
// common weapon and body armour of their level) and the first standing,
// one potion strength lower and fewer of them, no trophies.

import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';
import { KIT, OTHER_BASES, SLOT_ORDER, hoursToReach, itemsPerHour, typicalCharacter, typicalClassLevel } from './simulate.mjs';
import { evolvedSkills } from './evolution-sim.mjs';

export const LEVELS = [10, 20, 30, 40, 50, 60, 75, 90, 100, 110, 125, 150];

const RARITY_STEPS = ['common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'];

// The newest inner region of a level (see above), `offset` regions of five
// levels away.
export function newestArea(level, content, offset = 0) {
  const top = level + 5 * offset;
  const real = content.areas.find((area) => top >= area.minLevel && top <= area.maxLevel);
  if (real) return real;
  const template = content.areas[content.areas.length - 1];
  const minLevel = 5 * Math.floor((top - 1) / 5) + 1;
  return { ...template, id: `generated-${minLevel}`, minLevel, maxLevel: minLevel + 4, safe: false };
}

export const withArea = (area, content) => (area.id in content.areasById ? content : { ...content, areasById: { ...content.areasById, [area.id]: area } });

// What a realistic player of a level has (the list above); `low` the weaker one.
export function realisticPlan(level, variant = 'realistic') {
  const rarity =
    level >= 150
      ? { weapon: 'legendary', chest: 'legendary', other: 'epic' }
      : level >= 100
        ? { weapon: 'legendary', chest: 'epic', offhand: 'epic', head: 'epic', other: 'unique' }
        : level >= 50
          ? { weapon: 'epic', chest: 'epic', offhand: 'epic', other: 'unique' }
          : level >= 30
            ? { weapon: 'unique', chest: 'unique', other: 'rare' }
            : { other: 'rare' };
  const upgrade = level >= 125 ? 7 : level >= 90 ? 6 : level >= 50 ? 5 : level >= 40 ? 4 : level >= 30 ? 3 : level >= 20 ? 2 : 1;
  const plan = {
    variant,
    rarity,
    upgrade,
    weaponUpgrade: upgrade + (level >= 50 ? 1 : 0),
    extraSlots: 2,
    companions: level >= 50 ? 2 : level >= 30 ? 1 : 0,
    companionGear: 'rare',
    companionUpgrade: Math.max(0, upgrade - 2),
    bond: level >= 90 ? 4 : level >= 50 ? 3 : level >= 40 ? 2 : 1,
    potion: level >= 100 ? 'greater-healing' : level >= 30 ? 'healing' : level >= 20 ? 'lesser-healing' : null,
    potionCount: (minutes) => (level < 30 ? 2 : minutes <= 60 ? 3 : 5),
    healBelow: 0.4,
    trophies: level >= 30,
    evolution: true,
    tiers: true,
  };
  // The least any player of the level has: the evolution (the class waits at
  // its evolution level until one is taken) and the later bases that drop,
  // with the typical character's rare items and nothing else.
  // `casualcomp`: the same with the companions of its level as they come
  // from the Karczma (a common weapon and body armour, the first standing).
  if (variant === 'casual' || variant === 'casualcomp') {
    const companions = variant === 'casualcomp' ? plan.companions : 0;
    return { ...plan, rarity: { other: 'rare' }, upgrade: 0, weaponUpgrade: 0, extraSlots: 0, companions, companionGear: 'starting', companionUpgrade: 0, bond: 0, potion: null, trophies: false };
  }
  if (variant !== 'low') return plan;
  const lower = (id) => RARITY_STEPS[Math.max(0, RARITY_STEPS.indexOf(id) - 1)];
  return {
    ...plan,
    rarity: Object.fromEntries(Object.entries(rarity).map(([slot, id]) => [slot, id === 'rare' ? 'rare' : lower(id)])),
    upgrade: Math.max(0, upgrade - 2),
    weaponUpgrade: Math.max(0, plan.weaponUpgrade - 2),
    companionGear: 'starting',
    companionUpgrade: 0,
    bond: 0,
    potion: level >= 100 ? 'healing' : level >= 30 ? 'lesser-healing' : null,
    potionCount: (minutes) => (minutes <= 60 ? 2 : 3),
    trophies: false,
  };
}

// The latest base of a family a class level allows.
export function bestBase(family, classLevel, content) {
  const bases = content.bases.filter((base) => engine.baseFamily(base) === family && engine.baseClassLevel(base.id, content) <= classLevel);
  return bases.reduce((best, base) => (engine.baseClassLevel(base.id, content) > engine.baseClassLevel(best.id, content) ? base : best));
}

// The class's main stat (its biggest share of autoPoints), or a gear key's
// (src/engine/gear.js: a form with its own spread, 988).
const mainStatOf = (classId, content) => Object.entries(engine.autoPointsOf(classId, content)).sort((a, b) => b[1] - a[1])[0][0];

// An item as a player keeps it: the affixes the game rolls, and one of them
// the class's main stat (kept among the finds, or rolled again by the
// Zaklinaczka). The other affixes stay as they came, so most of them are
// stats the class hardly needs.
export function keptItem({ baseId, level, rarityId, mainStat }, rng, content) {
  const item = engine.generateItem({ baseId, level, rarityId }, rng, content);
  if (item.affixes.length === 0 || item.affixes.some((affix) => affix.stat === mainStat)) return item;
  const [first, ...rest] = item.affixes;
  const own = first.kind === 'prefix' ? content.prefixes : content.suffixes;
  const other = first.kind === 'prefix' ? content.suffixes : content.prefixes;
  const affix = own.find((one) => one.stat === mainStat) ?? other.find((one) => one.stat === mainStat);
  const kind = content.prefixes.includes(affix) ? 'prefix' : 'suffix';
  const value = engine.affixValue(mainStat, engine.affixShare(level, rarityId, content), content.balance.items);
  return { ...item, affixes: [{ id: affix.id, kind, stat: mainStat, value }, ...rest] };
}

// The gear of a realistic player: the bases, rarities and upgrades of its
// plan; `set` picks one of several draws of the affixes, so a measurement
// over many explorations takes in luck with the finds.
function realisticGear(classId, level, classLevel, plan, content, set = 0, key = classId) {
  const rng = engine.createRng(`realistic-gear:${classId}:${level}:${plan.variant}:${set}`);
  const itemLevel = Math.max(1, Math.min(level - 1, engine.gearLevel(level, content)));
  // The gear of the form where its line takes another class's (gear.js, 988).
  const lists = engine.gearLists(key, content);
  // Its armour too, by the slot of each kind, where its line has its own.
  const armor = Object.fromEntries(lists.armor.map((family) => [content.basesById[family].slot, family]));
  const families = { weapon: lists.weapons[0], ...KIT[classId], ...(key !== classId && { offhand: lists.offhands[0], ...armor }), ...OTHER_BASES };
  // The slots the typical character has filled by now, and extraSlots more.
  const count = level === 1 ? 0 : Math.min(SLOT_ORDER.length, 1 + Math.floor(0.75 * itemsPerHour(content) * hoursToReach(level, content)) + plan.extraSlots);
  const mainStat = mainStatOf(key, content);
  return SLOT_ORDER.slice(0, count).map((slot) => {
    const base = plan.tiers ? bestBase(families[slot], Math.min(classLevel, itemLevel), content) : content.basesById[families[slot]];
    const rarityId = plan.rarity[slot] ?? plan.rarity.other;
    const item = keptItem({ baseId: base.id, level: itemLevel, rarityId, mainStat }, rng, content);
    const upgrade = slot === 'weapon' ? plan.weaponUpgrade : plan.upgrade;
    return upgrade > 0 ? { ...item, upgrade } : item;
  });
}

// How many draws of the realistic gear a measurement goes through.
export const GEAR_SETS = 8;

// The main path's evolution at the class level: the first from class level
// 50, its second form from 100, its third from 200, its fourth from 300 and
// its fifth from 400. `path`: the skill that
// leads another path of the class (tools/class-balance-sim.mjs measures all
// three).
export function mainEvolution(classId, classLevel, content, path = null) {
  const [levelOne, levelTwo, levelThree, levelFour, levelFive] = content.balance.progression.classEvolutionLevels;
  if (classLevel < levelOne) return null;
  const main = path ? content.skillsById[path] : content.skills.find((skill) => skill.classId === classId);
  const first = content.evolutions.find((evolution) => evolution.classId === classId && !evolution.from && evolution.path === main.id);
  // Without the second evolution in the game the first form stays, without
  // the third the second, without the fourth the third, and without the
  // fifth the fourth.
  const second = classLevel >= levelTwo ? (engine.nextFormOf?.(first, content) ?? first) : first;
  const third = classLevel >= levelThree ? (engine.nextFormOf?.(second, content) ?? second) : second;
  const fourth = classLevel >= levelFour ? (engine.nextFormOf?.(third, content) ?? third) : third;
  return classLevel >= levelFive ? (engine.nextFormOf?.(fourth, content) ?? fourth) : fourth;
}

// The character and gear of a model: `typical` (tools/simulate.mjs) or a
// realistic plan (`realistic`, `low`, or `realistic` without a part:
// `realistic-nocomp`, `-noevo`, `-noupg`, `-nopot`, `-notier`, `-norarity`).
// `path`: the evolution of another path than the main one (mainEvolution).
export function playerOf(model, classId, level, content, set = 0, path = null) {
  const typical = typicalCharacter(classId, level, content);
  if (model === 'typical') return { ...typical, plan: null };
  const [variant, ...without] = model.split('-');
  let plan = realisticPlan(level, variant);
  if (without.includes('nocomp')) plan = { ...plan, companions: 0 };
  if (without.includes('nocompgear')) plan = { ...plan, companionGear: 'starting', companionUpgrade: 0 };
  if (without.includes('noevo')) plan = { ...plan, evolution: false };
  if (without.includes('noupg')) plan = { ...plan, upgrade: 0, weaponUpgrade: 0, companionUpgrade: 0 };
  if (without.includes('nopot')) plan = { ...plan, potion: null };
  if (without.includes('notier')) plan = { ...plan, tiers: false };
  if (without.includes('norarity')) plan = { ...plan, rarity: { other: 'rare' } };
  if (without.includes('notrophy')) plan = { ...plan, trophies: false };
  const base = typical.character;
  let character = { ...base };
  const evolution = plan.evolution ? mainEvolution(classId, base.classLevel, content, path) : null;
  if (evolution) {
    character = { ...base, points: {}, evolution: evolution.id, skills: evolvedSkills(evolution, base.classLevel, content) };
    character.points = engine.autoDistribute(character, content);
  }
  const key = engine.gearKey(classId, character.evolution, content);
  return { character, equipped: realisticGear(classId, level, base.classLevel, plan, content, set, key), plan };
}

// The strongest player of today (1485 B, 4.12.2026; tools/tower-walls.mjs):
// the path's evolution at the typical class level, every profession at
// level 100 and every slot filled with an item of its own level, the best
// base of its class level, +10 and with a diamond: divine in the weapon,
// chest, offhand, head and amulet slots, legendary in the others, the
// affixes kept as the realistic player's (keptItem). `set` picks one of
// several draws of the affixes.
const BEST_DIVINE_SLOTS = new Set(['weapon', 'chest', 'offhand', 'head', 'amulet']);
export function bestPlayerOf(classId, level, content, set = 0, path = null) {
  const base = typicalCharacter(classId, level, content).character;
  const evolution = mainEvolution(classId, base.classLevel, content, path);
  const character = evolution ? { ...base, points: {}, evolution: evolution.id, skills: evolvedSkills(evolution, base.classLevel, content) } : { ...base };
  if (evolution) character.points = engine.autoDistribute(character, content);
  character.professions = Object.fromEntries(content.professions.map((profession) => [profession.id, { level: 100, xp: 0 }]));
  const key = engine.gearKey(classId, character.evolution, content);
  const lists = engine.gearLists(key, content);
  const armor = Object.fromEntries(lists.armor.map((family) => [content.basesById[family].slot, family]));
  const families = { weapon: lists.weapons[0], ...KIT[classId], ...(key !== classId && { offhand: lists.offhands[0], ...armor }), ...OTHER_BASES };
  const mainStat = mainStatOf(key, content);
  const rng = engine.createRng(`best-gear:${classId}:${path}:${level}:${set}`);
  const equipped = SLOT_ORDER.map((slot) => {
    const rarityId = BEST_DIVINE_SLOTS.has(slot) ? 'divine' : 'legendary';
    const item = keptItem({ baseId: bestBase(families[slot], base.classLevel, content).id, level, rarityId, mainStat }, rng, content);
    return { ...item, upgrade: 10, gem: 'diamond' };
  });
  return { character, equipped };
}

// The players of a model, one for each draw of the gear (the typical
// character has one), and the one for the `index`-th exploration.
function playersOf(model, classId, level, content) {
  const sets = model === 'typical' ? 1 : GEAR_SETS;
  return Array.from({ length: sets }, (_, set) => playerOf(model, classId, level, content, set));
}

// playersOf, made once per content, model, class and level: the other
// players of a Drużyna come again and again.
const madePlayers = new WeakMap();
function playersMade(model, classId, level, content) {
  if (!madePlayers.has(content)) madePlayers.set(content, new Map());
  const made = madePlayers.get(content);
  const key = `${model}:${classId}:${level}`;
  if (!made.has(key)) made.set(key, playersOf(model, classId, level, content));
  return made.get(key);
}

// The classes of the other players of a Drużyna of `size` on its
// `index`-th trip: as the companions' (companionsOf), all pairs of classes
// in turn.
export function partyClasses(size, index, content) {
  const classes = content.classes.map((cls) => cls.id);
  const first = index % classes.length;
  const second = (first + 1 + (Math.floor(index / classes.length) % (classes.length - 1))) % classes.length;
  return [first, second].slice(0, size - 1).map((which) => classes[which]);
}

// The roster of a Drużyna's trip (simulateHunt's `roster`, as parties.js
// sends it): the leader (`leader`, with the trip's potions and its mark),
// then `size` - 1 players of the model and level, each at full HP with its
// own trophies and no potions.
export function partyRoster({ model, level, size, index, leader, area, minutes }, content) {
  const kit = roadKit(leader.plan, area, minutes, content);
  const full = (one) => engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'Symulacja', area }, content).maxHp;
  const members = partyClasses(size, index, content).map((classId, n) => {
    const sets = playersMade(model, classId, level, content);
    const one = sets[(index + n + 1) % sets.length];
    return { id: `p${n + 1}`, name: `Gracz ${n + 2}`, character: one.character, equipped: one.equipped, hp: full(one), windows: {}, trophies: roadKit(one.plan, area, minutes, content).trophies ?? {} };
  });
  return [
    { id: 'lead', name: 'Symulacja', character: leader.character, equipped: leader.equipped, hp: full(leader), potions: kit.potions ?? {}, healBelow: kit.healBelow, windows: {}, trophies: kit.trophies ?? {} },
    ...members,
  ];
}

// The companions of a realistic player on its `index`-th exploration: the
// classes, skills and traits change from one to the next. Since 1287 B
// (1.12.2026) a companion fights at the character's level and class level
// (companionAt in the engine), so each is at the player's level, with its
// form of the player's class level, and wears all nine slots: hand-me-downs
// of the player (`companionGear`, rare, from the gear the player wore
// before), at the player's item level and of the latest Tier its class
// level and the item's level allow, with the main stat of its form's
// build among the affixes (as the player keeps its own), upgraded
// `companionUpgrade` (two below the player's). `starting`: as they come
// from the Karczma, a common weapon and body armour of the first Tier at
// the character's level, no upgrades.
export function companionsOf(plan, level, index, content) {
  if (!plan || plan.companions === 0) return [];
  const t = content.settlement.companions;
  const classes = content.classes.map((cls) => cls.id);
  const first = index % classes.length;
  const second = (first + 1 + (Math.floor(index / classes.length) % (classes.length - 1))) % classes.length;
  const classLevel = typicalClassLevel(level, content);
  const itemLevel = Math.max(1, Math.min(level - 1, engine.gearLevel(level, content)));
  return [first, second].slice(0, plan.companions).map((which, n) => {
    const classId = classes[which];
    const cls = content.classesById[classId];
    const skills = engine.skillsOfClass(classId, content).map((skill) => skill.id);
    const k = (index + n) % skills.length;
    const traits = [t.traits[(index + 3 * n) % t.traits.length].id, t.traits[(index + 3 * n + 4) % t.traits.length].id];
    const standing = content.settlement.standings[Math.max(0, plan.bond - n)];
    const companion = {
      id: `c${n}`,
      name: `Towarzysz ${n + 1}`,
      appearance: n === 0 ? 'female' : 'male',
      classId,
      level,
      traits,
      skills: [skills[k], skills[(k + 1) % skills.length]],
      profession: 'gathering',
      story: 0,
      gear: [],
      relation: standing.points,
    };
    const rng = engine.createRng(`companion-gear:${classId}:${level}:${plan.variant}:${index % GEAR_SETS}`);
    if (plan.companionGear === 'starting') {
      const gear = [cls.weapons[0], cls.armor.at(-1)].map((family) => engine.generateItem({ baseId: content.basesById[family].id, level }, rng, content));
      return { ...companion, gear };
    }
    // Its form's gear and build at the player's class level (gear.js, 988).
    const key = engine.companionGearKey(engine.companionAt(companion, { level, classLevel }, content), content);
    const lists = engine.gearLists(key, content);
    const armor = Object.fromEntries(lists.armor.map((family) => [content.basesById[family].slot, family]));
    const families = { weapon: lists.weapons[0], ...KIT[classId], ...(key !== classId && { offhand: lists.offhands[0], ...armor }), ...OTHER_BASES };
    const mainStat = mainStatOf(key, content);
    const gear = SLOT_ORDER.map((slot) => {
      const base = bestBase(families[slot], Math.min(classLevel, itemLevel), content);
      const item = keptItem({ baseId: base.id, level: itemLevel, rarityId: plan.companionGear, mainStat }, rng, content);
      return plan.companionUpgrade > 0 ? { ...item, upgrade: plan.companionUpgrade } : item;
    });
    return { ...companion, gear };
  });
}

// The exploration's options for a model: potions, the mark and trophies.
export function roadKit(plan, area, minutes, content) {
  if (!plan) return {};
  const fights = engine.potionsPerKind(minutes, content);
  const potions = plan.potion ? { [plan.potion]: Math.min(fights, plan.potionCount(minutes)) } : {};
  const trophies = {};
  if (plan.trophies) {
    const trophy = content.encyclopedia.trophy.damage;
    for (const encounter of area.encounters) for (const id of encounter.monsters) trophies[id] = trophy;
  }
  return { potions, healBelow: plan.healBelow, trophies };
}

// The `index`-th exploration of `minutes` of a model's player (`one`, its
// draw of the gear, at `hp`) in `area`: alone with its companions, or as
// the leader of a Drużyna's trip of `party` players (partyRoster).
// `kitMinutes`: the length the potions are taken for, the exploration's own
// by default. A Drużyna's trip goes as a Trudna wyprawa (`hard`) too, as
// in the game since 19.11.2026 (parties.js).
function explore({ model, level, one, hp, area, minutes, kitMinutes = minutes, index, party, seed, hard = false, rumor }, content) {
  const base = { character: one.character, equipped: one.equipped, hp, name: 'Symulacja', areaId: area.id, minutes, seed, hard, ...(rumor && { rumor }) };
  if (party > 1) {
    const roster = partyRoster({ model, level, size: party, index, leader: one, area, minutes: kitMinutes }, content);
    return engine.simulateHunt({ ...base, roster, self: 'lead', lootSeed: `${seed}:loot` }, content);
  }
  return engine.simulateHunt({ ...base, companions: companionsOf(one.plan, level, index, content), ...roadKit(one.plan, area, kitMinutes, content) }, content);
}

// HP at the end of a party's exploration, the leader's and the others',
// each as a share of its most.
const partyHp = (hunt) => [hunt.hpEnd / hunt.maxHp, ...(hunt.partners ?? []).map((one) => one.hpEnd / one.maxHp)];

// `hunts` explorations of `minutes` for a model at a level.
// `hard`: Trudne wyprawy (true, 629 A) or Piekielne ('hell'), from the
// challenge's level. `party`: the
// players of a Drużyna's trip (partyRoster), 1 for the player alone with
// its companions.
export function measureCell({ model, classId, level, minutes, hunts, offset = 0, hard = false, party = 1 }, content) {
  const area = newestArea(level, content, offset);
  const local = withArea(area, content);
  const players = playersOf(model, classId, level, local);
  const maxHps = players.map((one) => engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'Symulacja', area }, local).maxHp);
  const player = players[0];
  const totals = { fainted: 0, escaped: 0, xp: 0, penalty: 0, gold: 0, endHp: 0, partyEndHp: 0, fights: 0, rare: 0, rareLost: 0, potions: 0, companionsDown: 0 };
  // The same seeds alone as before the option, others for a party.
  const tag = party > 1 ? `difficulty-party${party}` : 'difficulty';
  for (let i = 0; i < hunts; i++) {
    const one = players[i % players.length];
    const hunt = explore({ model, level, one, hp: maxHps[i % players.length], area, minutes, index: i, party, seed: `${tag}:${classId}:${level}:${minutes}:${offset}:${i}`, hard }, local);
    const shares = partyHp(hunt);
    totals.partyEndHp += shares.reduce((sum, share) => sum + share, 0) / shares.length;
    if (hunt.result === 'fainted') {
      totals.fainted += 1;
      totals.penalty += engine.faintPenalty(level, engine.xpToNext(level, content), content);
    }
    if (hunt.result === 'escaped') totals.escaped += 1;
    totals.xp += hunt.xp;
    totals.gold += hunt.gold;
    totals.endHp += hunt.hpEnd / hunt.maxHp;
    totals.fights += hunt.fights.length;
    for (const fight of hunt.fights) {
      if (fight.elite || fight.champion) {
        totals.rare += 1;
        if (fight.won !== true) totals.rareLost += 1;
      }
    }
    totals.potions += Object.values(hunt.potionsUsed ?? {}).reduce((sum, count) => sum + count, 0);
    totals.companionsDown += (hunt.companions ?? []).filter((one) => one.fainted).length;
  }
  const hours = (hunts * minutes) / 60;
  return {
    model,
    classId,
    level,
    minutes,
    offset,
    ...(hard && { hard }),
    ...(party > 1 && { party }),
    area: `${area.id} ${area.minLevel}-${area.maxLevel}`,
    classLevel: player.character.classLevel,
    evolution: player.character.evolution ?? null,
    maxHp: maxHps.reduce((sum, hp) => sum + hp, 0) / maxHps.length,
    faintRate: totals.fainted / hunts,
    escapeRate: totals.escaped / hunts,
    endHp: totals.endHp / hunts,
    partyEndHp: totals.partyEndHp / hunts,
    xpPerHour: totals.xp / hours,
    netXpPerHour: (totals.xp - totals.penalty) / hours,
    goldPerHour: totals.gold / hours,
    fights: totals.fights / hunts,
    rareMet: totals.rare / hunts,
    rareLost: totals.rareLost / hunts,
    potionsUsed: totals.potions / hunts,
    companionsDown: totals.companionsDown / hunts,
  };
}

// Single fights with the place's elite (`elite`) or champion (`champion`)
// at full HP, with the same kit as an hour's exploration: through a
// one-minute exploration whose only fight is that one (a rumour that makes
// it certain), so the fight goes exactly as on the way. `party` and `hard`
// (true for a Trudna wyprawa, 'hell' for a Piekielna): as in measureCell;
// the HP after a win is the leader's.
export function measureRare({ model, classId, level, kind, fights, offset = 0, party = 1, hard = false }, content) {
  const found = newestArea(level, content, offset);
  if (kind === 'champion' && !found.champion) return null;
  const area = kind === 'elite' ? { ...found, champion: null, id: `${found.id}-elite` } : found;
  const local = withArea(area, content);
  const players = playersOf(model, classId, level, local);
  const maxHps = players.map((one) => engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'Symulacja', area }, local).maxHp);
  let won = 0;
  let hpLeft = 0;
  let lost = 0;
  let companionsDown = 0;
  const tag = party > 1 ? `difficulty-party${party}-${kind}` : `difficulty-${kind}`;
  for (let i = 0; i < fights; i++) {
    const one = players[i % players.length];
    // An hour's kit, as alone (roadKit with 60 minutes).
    const hunt = explore({ model, level, one, hp: maxHps[i % players.length], area, minutes: 1, kitMinutes: 60, index: i, party, seed: `${tag}:${classId}:${level}:${offset}:${i}`, hard, rumor: 1e9 }, local);
    const fight = hunt.fights[0];
    if (!fight || !(fight.elite || fight.champion)) throw new Error(`no ${kind} fight at ${level}`);
    if (fight.won === true) {
      won += 1;
      hpLeft += hunt.fights[0].hpAfter / hunt.maxHp;
    } else lost += 1;
    companionsDown += (hunt.companions ?? []).filter((one) => one.fainted).length;
  }
  return { model, classId, level, kind, offset, ...(party > 1 && { party }), ...(hard && { hard }), monster: kind === 'elite' ? area.elite : area.champion, monsterLevel: area.maxLevel + (kind === 'elite' ? content.balance.hunt.eliteLevelBonus : content.balance.hunt.championLevelBonus), winRate: won / fights, lossRate: lost / fights, hpLeft: won ? hpLeft / won : 0, companionsDown: companionsDown / fights };
}

// --set monsters.lateGame.damage=0.5: a balance value changed for the run
// (a JSON value), before the content is built.
export function contentWith(sets = []) {
  const raw = loadData();
  for (const assignment of sets) {
    const [path, value] = assignment.split('=');
    const keys = path.split('.');
    let target = raw.balance;
    for (const key of keys.slice(0, -1)) {
      target[key] ??= {};
      target = target[key];
    }
    target[keys.at(-1)] = JSON.parse(value);
  }
  return engine.buildContent(raw);
}

function parseArgs(argv) {
  const options = { set: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const name = argv[i].slice(2);
    const next = argv[i + 1];
    const value = next === undefined || next.startsWith('--') ? true : (i++, next);
    if (name === 'set') options.set.push(value);
    else options[name] = value;
  }
  return options;
}

const list = (value, fallback) => (typeof value === 'string' ? value.split(',') : fallback);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const content = contentWith(options.set);
  const classes = list(options.classes, content.classes.map((cls) => cls.id));
  const levels = list(options.levels, LEVELS.map(String)).map(Number);
  const minutesList = options.minutes === 'none' ? [] : list(options.minutes, ['60', '240']).map(Number);
  const models = list(options.models, ['typical', 'realistic']);
  const parties = list(options.party, ['1']).map(Number);
  const hunts = Number(options.hunts ?? 200);
  const rareFights = Number(options.rare ?? 0);
  const offset = Number(options.offset ?? 0);
  // --hell: a Piekielna wyprawa, before --hard when both are given, as in the game.
  const hard = options.hell === true ? 'hell' : options.hard === true;
  const rows = [];
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  // A party's rows are named by its size: "realistic ×3".
  const named = (model, party) => (party > 1 ? `${model} ×${party}` : model);
  for (const level of levels) {
    for (const classId of classes) {
      for (const model of models) {
        for (const party of parties) {
          const name = named(model, party);
          for (const minutes of minutesList) {
            const r = measureCell({ model, classId, level, minutes, hunts, offset, hard, party }, content);
            rows.push({ type: 'hunt', ...r });
            console.log(
              `${name.padEnd(17)} ${classId.padEnd(8)} ${String(level).padStart(3)} ${String(minutes).padStart(4)} min  omdlenia ${pct(r.faintRate).padStart(6)}  HP ${pct(r.endHp).padStart(6)}  XP/h ${r.xpPerHour.toFixed(0).padStart(7)} (netto ${r.netXpPerHour.toFixed(0).padStart(7)})  złoto/h ${r.goldPerHour.toFixed(0).padStart(5)}  ${r.area}`,
            );
          }
          for (const kind of rareFights > 0 ? ['elite', 'champion'] : []) {
            const r = measureRare({ model, classId, level, kind, fights: rareFights, offset, party, hard }, content);
            if (!r) continue;
            rows.push({ type: 'rare', ...r });
            console.log(`${name.padEnd(17)} ${classId.padEnd(8)} ${String(level).padStart(3)} ${kind.padEnd(8)} ${r.monster} poz. ${r.monsterLevel}: wygrane ${pct(r.winRate)}, HP po wygranej ${pct(r.hpLeft)}`);
          }
        }
      }
    }
  }
  // With more classes than one, the average of the classes for each model,
  // party, level and length, and for each elite and champion.
  if (classes.length > 1) {
    const mean = (group, key) => group.reduce((sum, row) => sum + row[key], 0) / group.length;
    const groups = new Map();
    for (const row of rows) {
      const key = [row.type, row.model, row.party ?? 1, row.level, row.type === 'hunt' ? row.minutes : row.kind].join('|');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    console.log('\nŚrednia klas:');
    for (const group of groups.values()) {
      const [row] = group;
      const name = named(row.model, row.party ?? 1).padEnd(17);
      if (row.type === 'hunt') {
        console.log(`${name} ${String(row.level).padStart(3)} ${String(row.minutes).padStart(4)} min  omdlenia ${pct(mean(group, 'faintRate')).padStart(6)}  HP ${pct(mean(group, 'endHp')).padStart(6)} (drużyna ${pct(mean(group, 'partyEndHp')).padStart(6)})  XP/h ${mean(group, 'xpPerHour').toFixed(0).padStart(7)}`);
      } else {
        console.log(`${name} ${String(row.level).padStart(3)} ${row.kind.padEnd(8)} ${row.monster} poz. ${row.monsterLevel}: wygrane ${pct(mean(group, 'winRate'))}, HP po wygranej ${pct(mean(group, 'hpLeft'))}`);
      }
    }
  }
  if (typeof options.json === 'string') writeFileSync(options.json, JSON.stringify({ sets: options.set, hunts, offset, rows }, null, 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
