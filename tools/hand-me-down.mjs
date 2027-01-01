// An item brought down to the level of a weaker character of the same account: what that is
// worth, for „Obniżanie poziomu” at the Pustelnik's (a player, 30.12.2026: „mam mityczny
// talizman, który mogłabym założyć na moją drugą postać już teraz z uwagi na rangę […], ale nie
// mogę tego zrobić, gdyż sam poziom przedmiotu jest bardzo wysoki”). A proposal for the author,
// not in the game: its rules and numbers are in RULES and `lowered` below. Only the game's data
// and the engine: no player, nothing live. Prints:
//   - what it costs, beside an hour of exploring, a draw of the „Jakość” and the smith's raise;
//   - the road down, up the Kowadło and the stars, and back up at the smith's: what it would
//     save if the smith still raised an item brought down;
//   - the duels a character of each level wins against its equals with such items, beside what
//     its account can put on it today (an item up to the level lock: made in the Warsztat below
//     one's own level, or bought), and how high it climbs in the Wieża Solo (--towers);
// and that an item brought down has the very numbers of one found at the lower level.
//
//   node tools/hand-me-down.mjs [--levels 30,60,100] [--seeds 8] [--towers]
//   node tools/hand-me-down.mjs --fixture    writes the mock-up's items (src/client/hermit-level-fixture.js)

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import * as engine from '../src/engine/index.js';
import { bestBase, keptItem, playerOf } from './difficulty-sim.mjs';
import { starGold, upgradeGold } from './quality-worth.mjs';
import { KIT, OTHER_BASES, SLOT_ORDER } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

// The price of each level down, by the rarity's `sell`, and the level the Skrzynia Konta opens at.
export const RULES = { goldPerLevel: 6, timePoints: 1, fromLevel: 20 };

// `item` as it would be had it dropped at `level`, lower than its own: what follows the level
// falls, and the bonus its base drew, its rarity, affixes, upgrade, stars, gem and element stay
// (the smith's raiseLevel the other way). A number made by older rules keeps its share of what
// an item of that level has now.
export function lowered(item, level, content) {
  const tuning = content.balance.items;
  const base = content.basesById[item.base];
  const [was, will] = [engine.baseNumbers(base, item.level, content), engine.baseNumbers(base, level, content)];
  const [old, next] = [engine.affixShare(item.level, item.rarity, content), engine.affixShare(level, item.rarity, content)];
  const known = !base.bonus || engine.itemRoll(item, content) !== null;
  const main = (value, before, after) => (known ? value + after - before : Math.max(1, Math.round((value * after) / before)));
  return {
    ...item,
    level,
    ...(item.damage && { damage: { min: main(item.damage.min, was.min, will.min), max: main(item.damage.max, was.max, will.max) } }),
    ...(item.armor !== undefined && { armor: main(item.armor, was.min, will.min) }),
    ...(item.implicit && { implicit: { ...item.implicit, value: main(item.implicit.value, was.min, will.min) } }),
    affixes: item.affixes.map((affix) => ({ ...affix, value: Math.max(1, Math.round((affix.value * engine.affixValue(affix.stat, next, tuning)) / engine.affixValue(affix.stat, old, tuning))) })),
  };
}

// The level `item` would come to for a character, or why it would not: `chest` (below the
// Skrzynia Konta's level), `class`, `rank` (the Ranga asks for a higher class level), `wears`.
export function levelFor(item, { level, classLevel, classId, evolution = null }, content) {
  if (level < RULES.fromLevel) return { why: 'chest' };
  if (!engine.canUse(item.base, engine.gearKey(classId, evolution, content), content)) return { why: 'class' };
  const least = engine.baseClassLevel(item.base, content);
  if (classLevel < least) return { why: 'rank', from: least };
  if (engine.levelFits(item, Math.max(level, classLevel), content)) return { why: 'wears' };
  return { to: Math.max(level, least) };
}

export const costOf = (item, to, content) => ({ gold: RULES.goldPerLevel * (item.level - to) * content.raritiesById[item.rarity].sell, timePoints: RULES.timePoints * (item.level - to) });

const number = (value) => Math.round(value).toLocaleString('pl-PL');
const percent = (value) => `${(value * 100).toFixed(0)}%`;
const ofFamily = (family, classLevel, content) => content.bases.filter((base) => engine.baseFamily(base) === family && (base.classLevel ?? 1) <= classLevel).sort((a, b) => (a.classLevel ?? 1) - (b.classLevel ?? 1)).at(-1);
const made = (family, classLevel, level, rarityId, content, more = {}) => ({ ...engine.generateItem({ baseId: ofFamily(family, classLevel, content).id, level, rarityId }, engine.createRng('hand-me-down'), content), ...more });

// --- The numbers are those of an item found at the lower level ----------------

export function differences(content) {
  const plain = (item) => JSON.stringify([item.level, item.damage, item.armor, item.implicit, item.affixes.map((affix) => [affix.id, affix.value]).sort()]);
  let tried = 0;
  const wrong = [];
  for (const base of content.bases)
    for (const rarity of content.rarities)
      for (const [high, low] of [[300, 60], [250, 200], [242, 34], [180, 120], [130, 129]]) {
        const to = Math.max(low, base.classLevel ?? 1);
        if (to >= high) continue;
        const bonus = base.bonus ? engine.createRng(`${base.id}:${rarity.id}:${high}`).int(base.bonus.min, base.bonus.max) : 0;
        const at = (level, affixIds) => {
          const own = engine.createRng(`${base.id}:${level}`);
          const rng = { ...own, int: (min, max) => (min === base.bonus?.min && max === base.bonus?.max ? bonus : own.int(min, max)) };
          return engine.generateItem({ baseId: base.id, level, rarityId: rarity.id, element: base.elements?.[0], affixIds }, rng, content);
        };
        const old = at(high);
        const young = lowered(old, to, content);
        tried += 1;
        if (plain(young) !== plain(at(to, old.affixes.map((affix) => affix.id))) || engine.itemRoll(young, content) !== engine.itemRoll(old, content)) wrong.push(`${base.id} ${rarity.id} ${high} → ${to}`);
      }
  return { tried, wrong };
}

// --- What it costs, and the road back up -------------------------------------

function prices(content) {
  console.log('\n== Cena: 1 Punkt Czasu i 6 zł razy rzadkość za każdy poziom w dół');
  for (const [family, classLevel, high, low, rarity] of [
    ['talisman', 25, 242, 34, 'mythic'],
    ['sword', 50, 180, 60, 'legendary'],
    ['ring', 100, 130, 100, 'legendary'],
    ['sword', 200, 250, 200, 'mythic'],
    ['ring', 100, 300, 100, 'divine'],
    ['sword', 25, 60, 30, 'epic'],
  ]) {
    const item = made(family, classLevel, high, rarity, content);
    const { gold, timePoints } = costOf(item, low, content);
    console.log(`  ${rarity.padEnd(9)} ${high} → ${low}: ${timePoints} Punktów Czasu i ${number(gold)} zł (${(gold / engine.exploringHourGold(high, content)).toFixed(1)} h eksploracji); losowanie jakości ${number(engine.qualityCost(item, content).gold)} zł, kowal z ${low} na ${high} ${number(engine.levelOffer(lowered(item, low, content), high, 0, content).gold)} zł`);
  }
  console.log('\n== W dół, na Kowadło i do gwiazdek, i z powrotem w górę, gdyby kowal dalej mógł go podnieść (+10 i 5 gwiazdek)');
  for (const [family, classLevel, high, low, rarity] of [['sword', 200, 250, 200, 'mythic'], ['sword', 200, 300, 200, 'mythic'], ['sword', 250, 300, 250, 'divine'], ['talisman', 25, 250, 34, 'mythic']]) {
    const item = made(family, classLevel, high, rarity, content);
    const all = (one) => Array.from({ length: 10 }, (_, done) => upgradeGold({ ...one, upgrade: done }, done + 1, content)).reduce((sum, gold) => sum + gold, 0) + Array.from({ length: 5 }, (_, done) => starGold({ ...one, upgrade: 10, stars: done }, done + 1, content)).reduce((sum, gold) => sum + gold, 0);
    const low1 = lowered(item, low, content);
    const round = costOf(item, low, content).gold + all(low1) + engine.levelOffer(low1, high, Infinity, content).gold;
    console.log(`  ${rarity.padEnd(9)} od ${classLevel}. poziomu klasy, ${high} → ${low} → ${high}: wprost ${number(all(item))} zł, w kółko ${number(round)} zł, o ${percent(1 - round / all(item))} taniej`);
  }
  console.log('\n== U złomiarza, mityczny talizman z 242. po obniżeniu na 34. (ulepszenia liczą się po dawnym poziomie, jak po przekuciu u kowala)');
  for (const more of [{}, { upgrade: 7 }, { upgrade: 10, stars: 3 }]) {
    const item = made('talisman', 25, 242, 'mythic', content, more);
    const young = { ...lowered(item, 34, content), leveled: { level: 242, upgrade: more.upgrade ?? 0, stars: more.stars ?? 0 } };
    console.log(`  +${more.upgrade ?? 0}, gwiazdki: ${more.stars ?? 0}: przed ${number(engine.sellPrice(item, content))} zł, po ${number(engine.sellPrice(young, content))} zł`);
  }
}

// --- The duels and the Wieża -------------------------------------------------

// What the character wears in each measure: `items(slot, level, cap)` gives the rarity, level,
// upgrade and stars of the item in a slot, or nothing for its own one. `cap`: the highest level
// it can wear today.
const some = (slots, spec) => (slot, level, cap) => (slots === null || slots.includes(slot) ? spec(level, cap) : null);
const THREE = ['weapon', 'chest', 'talisman'];
export const WEARS = [
  ['swój zwykły ekwipunek', () => null],
  ['mityczny talizman +0, obniżony', some(['talisman'], (level) => ({ rarity: 'mythic', level }))],
  ['mityczna broń +0, obniżona', some(['weapon'], (level) => ({ rarity: 'mythic', level }))],
  ['mityczna broń +10, obniżona', some(['weapon'], (level) => ({ rarity: 'mythic', level, upgrade: 10 }))],
  ['3 mityczne +0, obniżone', some(THREE, (level) => ({ rarity: 'mythic', level }))],
  ['3 mityczne +10, obniżone', some(THREE, (level) => ({ rarity: 'mythic', level, upgrade: 10 }))],
  ['9 legendarnych +0, obniżonych', some(null, (level) => ({ rarity: 'legendary', level }))],
  ['9 mitycznych +0, obniżonych', some(null, (level) => ({ rarity: 'mythic', level }))],
  ['9 mitycznych +10, obniżonych', some(null, (level) => ({ rarity: 'mythic', level, upgrade: 10 }))],
  ['9 mitycznych +10 z 5 gwiazdkami, obniżonych', some(null, (level) => ({ rarity: 'mythic', level, upgrade: 10, stars: 5 }))],
  ['dziś: mityczna broń +0 z najwyższego poziomu', some(['weapon'], (level, cap) => ({ rarity: 'mythic', level: cap }))],
  ['dziś: 3 mityczne +0 z najwyższego poziomu', some(THREE, (level, cap) => ({ rarity: 'mythic', level: cap }))],
  ['dziś: 9 legendarnych +0 z najwyższego poziomu', some(null, (level, cap) => ({ rarity: 'legendary', level: cap }))],
  ['dziś: 9 mitycznych +0 z najwyższego poziomu', some(null, (level, cap) => ({ rarity: 'mythic', level: cap }))],
  ['dziś: 9 mitycznych +10 z najwyższego poziomu', some(null, (level, cap) => ({ rarity: 'mythic', level: cap, upgrade: 10 }))],
  ['dziś: 9 mitycznych +10 z 5 gwiazdkami z najwyższego poziomu', some(null, (level, cap) => ({ rarity: 'mythic', level: cap, upgrade: 10, stars: 5 }))],
];

// The realistic player of a class at a level with the items of one of WEARS on.
function dressed(classId, level, items, content, set) {
  const { character, equipped } = playerOf('realistic', classId, level, content, set);
  const key = engine.gearKey(classId, character.evolution, content);
  const lists = engine.gearLists(key, content);
  const own = key === classId ? {} : { offhand: lists.offhands[0], ...Object.fromEntries(lists.armor.map((family) => [content.basesById[family].slot, family])) };
  const families = { weapon: lists.weapons[0], ...KIT[classId], ...own, ...OTHER_BASES };
  const mainStat = Object.entries(engine.autoPointsOf(key, content)).sort((a, b) => b[1] - a[1])[0][0];
  const cap = engine.itemLevelCap(Math.max(character.level, character.classLevel), content);
  const rng = engine.createRng(`hand-me-down:${classId}:${level}:${set}`);
  const worn = SLOT_ORDER.flatMap((slot) => {
    const spec = items(slot, level, cap);
    if (!spec) return equipped.filter((item) => item.slot === slot);
    const item = keptItem({ baseId: bestBase(families[slot], character.classLevel, content).id, level: spec.level, rarityId: spec.rarity, mainStat }, rng, content);
    return [{ ...item, upgrade: spec.upgrade ?? 0, stars: spec.stars ?? 0 }];
  });
  return { character, equipped: worn, cap };
}

function duels(level, seeds, content) {
  const equals = content.classes.map(({ id }) => dressed(id, level, () => null, content, 5));
  const moc = ({ character, equipped }) => engine.gearPower(character, equipped, content);
  console.log(`\n== Postać ${level}. poziomu: pojedynki z równymi sobie (najwyższy przedmiot, jaki dziś założy: ${Math.min(...equals.map(({ cap }) => cap))}. poziom)`);
  for (const [name, items] of WEARS) {
    let [won, fought, power] = [0, 0, 0];
    content.classes.forEach(({ id }, index) => {
      for (const set of [0, 1]) {
        const me = dressed(id, level, items, content, set);
        power += moc(me) / moc(equals[index]) / 2 / content.classes.length;
        for (const rival of equals)
          for (let seed = 0; seed < seeds; seed += 1) {
            const sides = [me, rival].map(({ character, equipped }, side) => ({ character, equipped, name: String(side) }));
            const first = seed % 2 === 0;
            const { result } = engine.arenaDuel({ attacker: sides[first ? 0 : 1], defender: sides[first ? 1 : 0], seed: `${name}:${level}:${id}:${rival.character.classId}:${set}:${seed}` }, content, { record: false });
            fought += 1;
            won += result === 'draw' ? 0.5 : Number((result === 'win') === first);
          }
      }
    });
    console.log(`  ${name.padEnd(60)} wygrywa ${percent(won / fought).padStart(4)}, Moc ×${power.toFixed(2)}`);
  }
}

// The highest floor of the Wieża Solo won in at most 20 entries a floor, as its curve is counted.
function climb({ character, equipped }, content) {
  for (let floor = 1; ; floor += 1) {
    const { allies, enemies } = engine.towerSides({ character, equipped, name: 'x', floor }, content);
    const wins = (entry) => engine.simulateFight({ allies, enemies, rng: engine.createRng(`hand-me-down:${character.classId}:${floor}:${entry}`), content, trait: null }).won === true;
    if (!Array.from({ length: 20 }, (_, entry) => entry).some(wins)) return floor - 1;
  }
}

function towers(level, content) {
  console.log(`\n== Wieża Solo, postać ${level}. poziomu: najwyższe piętro, środkowa z pięciu klas`);
  for (const [name, items] of WEARS) {
    const floors = content.classes.map(({ id }) => climb(dressed(id, level, items, content, 1), content)).sort((a, b) => a - b);
    console.log(`  ${name.padEnd(60)} ${floors[2]}`);
  }
}

// --- The mock-up's account ----------------------------------------------------

// The people are those invented for the guild's mock-ups, no player's.
const PEOPLE = [
  { id: 'witoslawa', name: 'Witosława', classId: 'archer', appearance: 'female', skin: 'light', evolution: null, level: 34, classLevel: 36 },
  { id: 'lubomira', name: 'Lubomira', classId: 'mage', appearance: 'female', skin: 'light', evolution: 'druid', level: 128, classLevel: 141 },
  { id: 'ziemowit', name: 'Ziemowit', classId: 'cleric', appearance: 'male', skin: 'tan', evolution: null, level: 12, classLevel: 13 },
  { id: 'own', name: 'Stanimir', classId: 'warrior', appearance: 'male', skin: 'tan', evolution: 'world-shield', level: 250, classLevel: 267, own: true },
];
// Base, rarity, level, what else it has, how high its „Jakość” is, its affixes and the two creatures that name it.
const BAG = [
  ['fang-charm', 'mythic', 242, { upgrade: 4 }, 0.67, ['nimble', 'raven', 'stone', 'aurochs', 'steadfast'], ['wolf', 'eagle']],
  ['longbow', 'legendary', 238, { upgrade: 2 }, 0.4, ['nimble', 'raven', 'bear', 'roots'], ['eagle', 'lynx']],
  ['bracers', 'legendary', 219, {}, 0.8, ['lynx', 'mist', 'stone', 'roots'], ['fox', 'viper']],
  ['caduceus', 'epic', 231, {}, 0.55, ['crystal', 'leshy', 'oak'], ['viper', 'owl']],
  ['family-ring', 'mythic', 246, { upgrade: 1 }, 0.35, ['owl', 'spark', 'oak', 'silence', 'stone'], ['marten', 'crow']],
  ['necklace', 'legendary', 224, {}, 0.9, ['crystal', 'roots', 'owl', 'storm'], ['mistling', 'eagle-owl']],
  ['star-robe', 'epic', 208, {}, 0.2, ['crystal', 'roots', 'stone'], ['owl', 'fox']],
  ['arkona-sword', 'legendary', 250, { upgrade: 7 }, 0.3, ['bear', 'roots', 'stone', 'raven'], ['bear', 'alpha-wolf']],
  ['bathory-armor', 'epic', 250, { upgrade: 5 }, 0.6, ['oak', 'aurochs', 'stone'], ['boar', 'elk']],
  ['waligora-boots', 'legendary', 247, {}, 0.5, ['nimble', 'roots', 'stone', 'aurochs'], ['stag', 'wolf']],
  ['dratewka-gloves', 'epic', 240, {}, 0.1, ['bear', 'mist', 'oak'], ['badger', 'otter']],
];

function fixture(content) {
  const lines = (item) => engine.itemLines(item, content).map(({ label, text }) => [label, text]);
  const items = BAG.map(([baseId, rarityId, level, more, share, affixIds, creatures], index) => {
    const rng = { ...engine.createRng(`poziom:${baseId}`), int: (min, max) => Math.round(min + share * (max - min)) };
    const item = { ...engine.generateItem({ baseId, level, rarityId, affixIds }, rng, content), ...more };
    ['prefix', 'suffix'].forEach((kind, at) => (item.affixes.find((affix) => affix.kind === kind).monster = creatures[at]));
    const people = Object.fromEntries(
      PEOPLE.map((one) => {
        const { to, why, from } = levelFor(item, one, content);
        if (why) return [one.id, { why, ...(from && { from }) }];
        const young = lowered(item, to, content);
        return [one.id, { to, ...costOf(item, to, content), main: engine.mainNumber(young, content).text, lines: lines(young).map(([, text]) => text) }];
      }),
    );
    const rarity = content.raritiesById[rarityId];
    return { id: index + 1, base: baseId, rarityName: rarity.name, color: rarity.color, name: engine.itemName(item, content), level, upgrade: item.upgrade ?? 0, wear: engine.wearLevelFor(level, content), main: engine.mainNumber(item, content), lines: lines(item), people };
  });
  const text = `// MAKIETA (?makieta=poziom): the account behind hermit-level.js, made by the engine from the game's
// data (node tools/hand-me-down.mjs --fixture), nothing of it from the server. The people are those
// invented for the guild's mock-ups, no player's.
//
// An item: its numbers now (\`main\`, \`lines\`), from which level it is worn (\`wear\`), and for each
// of the \`people\` the level it would come to (\`to\`), what that costs and its numbers so, or \`why\`
// it is not for them: \`chest\` (below the Skrzynia Konta's level), \`class\`, \`rank\` (from the class
// level \`from\`), \`wears\` (they can already).

export const PEOPLE = ${JSON.stringify(PEOPLE.map(({ classLevel: _, ...one }) => one), null, 2)};

export const ITEMS = [
${items.map((item) => `  ${JSON.stringify(item)},`).join('\n')}
];
`;
  const file = fileURLToPath(new URL('../src/client/hermit-level-fixture.js', import.meta.url));
  writeFileSync(file, text);
  console.log(`${file}: ${items.length} przedmiotów`);
  for (const item of items) console.log(`  ${item.name} [${item.rarityName}] ${item.level}: ${Object.entries(item.people).map(([id, one]) => `${id} ${one.to ?? one.why}`).join(', ')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { levels: { type: 'string', default: '30,60,100' }, seeds: { type: 'string', default: '8' }, towers: { type: 'boolean', default: false }, fixture: { type: 'boolean', default: false } } });
  const content = engine.buildContent(loadData());
  if (values.fixture) fixture(content);
  else {
    const { tried, wrong } = differences(content);
    console.log(`Obniżony przedmiot ma te same liczby i tę samą jakość co znaleziony na niższym poziomie: ${tried - wrong.length} z ${tried}${wrong.length > 0 ? `, inaczej: ${wrong.slice(0, 5).join('; ')}` : ''}`);
    prices(content);
    for (const level of values.levels.split(',').map(Number)) duels(level, Number(values.seeds), content);
    if (values.towers) for (const level of values.levels.split(',').map(Number).filter((one) => one >= 50)) towers(level, content);
  }
}
