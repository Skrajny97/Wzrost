// An item brought down to the level of a weaker character of the same account: what that is
// worth, for „Obniżanie poziomu” at the Pustelnik's (src/engine/lowering.js; a player,
// 30.12.2026: „mam mityczny talizman, który mogłabym założyć na moją drugą postać już teraz z
// uwagi na rangę […], ale nie mogę tego zrobić, gdyż sam poziom przedmiotu jest bardzo wysoki”;
// accepted by the author on 1.01.2027, 4043). Only the game's data and the engine: no player,
// nothing live. Prints:
//   - what it costs, beside an hour of exploring, a draw of the „Jakość” and the smith's raise;
//   - the road down, up the Kowadło and the stars, and back up at the smith's: what it would
//     save if the smith still raised an item brought down;
//   - the duels a character of each level wins against its equals with such items, beside what
//     its account can put on it without (an item up to the level lock: made in the Warsztat below
//     one's own level, or bought), and how high it climbs in the Wieża Solo (--towers).
// That an item brought down has the very numbers of one found there: test/hermit-level.test.js.
//
//   node tools/hand-me-down.mjs [--levels 30,60,100] [--seeds 8] [--towers]

import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import * as engine from '../src/engine/index.js';
import { bestBase, keptItem, playerOf } from './difficulty-sim.mjs';
import { starGold, upgradeGold } from './quality-worth.mjs';
import { KIT, OTHER_BASES, SLOT_ORDER } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const number = (value) => Math.round(value).toLocaleString('pl-PL');
const percent = (value) => `${(value * 100).toFixed(0)}%`;
const ofFamily = (family, classLevel, content) => content.bases.filter((base) => engine.baseFamily(base) === family && (base.classLevel ?? 1) <= classLevel).sort((a, b) => (a.classLevel ?? 1) - (b.classLevel ?? 1)).at(-1);
const made = (family, classLevel, level, rarityId, content, more = {}) => ({ ...engine.generateItem({ baseId: ofFamily(family, classLevel, content).id, level, rarityId }, engine.createRng('hand-me-down'), content), ...more });

// --- What it costs, and the road back up -------------------------------------

// What the smith would take to raise an item like it from `low`, at a relation's `points`.
const raised = (item, low, high, points, content) => engine.levelOffer({ ...item, level: low }, high, points, content).gold;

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
    const { gold, timePoints } = engine.lowerCost(item, low, content);
    console.log(`  ${rarity.padEnd(9)} ${high} → ${low}: ${timePoints} Punktów Czasu i ${number(gold)} zł (${(gold / engine.exploringHourGold(high, content)).toFixed(1)} h eksploracji); losowanie jakości ${number(engine.qualityCost(item, content).gold)} zł, kowal z ${low} na ${high} ${number(raised(item, low, high, 0, content))} zł`);
  }
  console.log('\n== W dół, na Kowadło i do gwiazdek, i z powrotem w górę, gdyby kowal dalej mógł go podnieść (+10 i 5 gwiazdek)');
  for (const [family, classLevel, high, low, rarity] of [['sword', 200, 250, 200, 'mythic'], ['sword', 200, 300, 200, 'mythic'], ['sword', 250, 300, 250, 'divine'], ['talisman', 25, 250, 34, 'mythic']]) {
    const item = made(family, classLevel, high, rarity, content);
    const all = (one) => Array.from({ length: 10 }, (_, done) => upgradeGold({ ...one, upgrade: done }, done + 1, content)).reduce((sum, gold) => sum + gold, 0) + Array.from({ length: 5 }, (_, done) => starGold({ ...one, upgrade: 10, stars: done }, done + 1, content)).reduce((sum, gold) => sum + gold, 0);
    const round = engine.lowerCost(item, low, content).gold + all(engine.lowerLevel(item, low, content)) + raised(item, low, high, Infinity, content);
    console.log(`  ${rarity.padEnd(9)} od ${classLevel}. poziomu klasy, ${high} → ${low} → ${high}: wprost ${number(all(item))} zł, w kółko ${number(round)} zł, o ${percent(1 - round / all(item))} taniej`);
  }
  console.log('\n== U złomiarza, mityczny talizman z 242. po obniżeniu na 34. (ulepszenia liczą się po dawnym poziomie)');
  for (const more of [{}, { upgrade: 7 }, { upgrade: 10, stars: 3 }]) {
    const item = made('talisman', 25, 242, 'mythic', content, more);
    const young = engine.lowerLevel(item, 34, content);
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { levels: { type: 'string', default: '30,60,100' }, seeds: { type: 'string', default: '8' }, towers: { type: 'boolean', default: false } } });
  const content = engine.buildContent(loadData());
  prices(content);
  for (const level of values.levels.split(',').map(Number)) duels(level, Number(values.seeds), content);
  if (values.towers) for (const level of values.levels.split(',').map(Number).filter((one) => one >= 50)) towers(level, content);
}
