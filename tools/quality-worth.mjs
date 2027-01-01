// What „Jakość” is worth (itemRoll in src/engine/items.js), and what drawing it anew at
// the Pustelnik's would cost and change (the author, 1.01.2027: „można zrobić losowanie
// jakości u Pustelnika w jakiś klimatyczny sposób dodatkowo”). Only the game's data and
// the engine: no player, nothing live. Prints, for the levels asked for:
//   - the main number of an item at 50%, 90% and 100%,
//   - the Moc of a model player (playerOf in difficulty-sim.mjs) with one item or all of
//     them at 100% in place of 50%, beside one more upgrade and one star on its weapon,
//     and the duels it wins against itself so (--duels, seeds each way);
//   - how many draws reach 80, 90 and 95%, and what they cost in gold, in hours of
//     exploring and in days of an active player's gold, beside an enchantment at the
//     Zaklinaczka, an upgrade at the Kowadło and a star;
//   - the same with a lowest result that rises with every draw (`floor`).
//
//   node tools/quality-worth.mjs [--levels 60,150,250] [--duels 40]

import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import * as engine from '../src/engine/index.js';
import { playerOf } from './difficulty-sim.mjs';
import { loadData } from './validate-data.mjs';

// The rules proposed: the Zaklinaczka's price of an affix for the same item, a quarter
// more each time up to twice the first, and Punkty Czasu in place of her materials.
export const RULES = { timePoints: 10, floorStep: 0.05, floorMost: 0.5 };
export const drawCost = (item, times, content) => ({ gold: engine.reforgeCost(item, times, content).gold, timePoints: RULES.timePoints });

const mainOf = (item, base) => (base.kind === 'weapon' ? item.damage.min : base.kind === 'armor' ? item.armor : item.implicit.value);

// An item with the bonus of its base at `share` of its range, all else of it as it was:
// what a draw anew gives. Null for a base of the first Ranga, which draws none.
export function atQuality(item, share, content) {
  const base = content.basesById[item.base];
  if (!base.bonus) return null;
  const drawn = mainOf(item, base) - engine.baseNumbers(base, item.level, content).min;
  const more = Math.round(base.bonus.min + share * (base.bonus.max - base.bonus.min)) - drawn;
  if (base.kind === 'weapon') return { ...item, damage: { min: item.damage.min + more, max: item.damage.max + more } };
  if (base.kind === 'armor') return { ...item, armor: item.armor + more };
  return { ...item, implicit: { ...item.implicit, value: item.implicit.value + more } };
}

// The chance that one draw gives at least `want` of 1, over the whole numbers the base
// draws from, when it draws from `floor` of its range up.
export function chanceOf(base, want, floor = 0) {
  const { min, max } = base.bonus;
  const least = Math.round(min + floor * (max - min));
  let good = 0;
  for (let drawn = least; drawn <= max; drawn += 1) if ((drawn - min) / (max - min) >= want - 1e-9) good += 1;
  return good / (max - least + 1);
}

// How many draws reach `want`: the average, the middle one and the one in ten that needs
// the most, with what the average costs (`price` of the n-th draw, from 0).
export function drawsTo(base, want, price, { rising = false } = {}) {
  const floorAt = (times) => (rising ? Math.min(RULES.floorMost, RULES.floorStep * times) : 0);
  let left = 1;
  const found = { mean: 0, gold: 0, half: null, nine: null };
  for (let times = 0; times < 2000 && left > 1e-9; times += 1) {
    found.mean += left;
    found.gold += left * price(times);
    left *= 1 - chanceOf(base, want, floorAt(times));
    if (found.half === null && left <= 0.5) found.half = times + 1;
    if (found.nine === null && left <= 0.1) found.nine = times + 1;
  }
  return found;
}

// The gold an active player earns in a day at a level (DECISIONS.md, „Więcej złota na
// wyższych poziomach”, 0.7.1:
// 16 hours of explorations, the Portal Złota and the Staw Midasa), between its points.
const DAILY = [[50, 20119], [100, 84891], [200, 146840], [300, 181562], [500, 291508]];
export function dailyGold(level) {
  const at = DAILY.findIndex(([point]) => point >= level);
  if (at <= 0) return DAILY[0][1];
  const [[a, low], [b, high]] = [DAILY[at - 1], DAILY[at]];
  return low + ((level - a) / (b - a)) * (high - low);
}

// The gold of an upgrade until it comes off, a Zwój utrwalenia on every try, which keeps
// the level, and a Zwój ochronny from where a failure may break the item.
export function upgradeGold(item, target, content) {
  const { scroll, steadyScroll } = content.settlement.forge;
  const warded = engine.breakChance(target - 1, content) > 0;
  return (engine.itemUpgradeCost(item, target, content).gold + steadyScroll.gold + (warded ? scroll.gold : 0)) / engine.upgradeChance(target, content);
}

// The gold of a star until it comes off, its chance growing with each try that fails.
export function starGold(item, star, content) {
  let left = 1;
  let tries = 0;
  for (let failed = 0; failed < 500 && left > 1e-9; failed += 1) {
    tries += left;
    left *= 1 - engine.starChance(star, content, failed);
  }
  return tries * engine.starCost(item, star, content).gold;
}

const mean = (list) => list.reduce((sum, one) => sum + one, 0) / list.length;
const percent = (share, digits = 1) => `${(share * 100).toFixed(digits)}%`;
const number = (value) => Math.round(value).toLocaleString('pl-PL');

function numbers(level, content) {
  console.log(`\n== Poziom ${level}: główna liczba przedmiotu swojej najwyższej Rangi`);
  for (const family of ['sword', 'staff', 'bow', 'dagger', 'aspergillum', 'chainmail', 'robe', 'helmet', 'shield', 'focus', 'boots', 'ring', 'talisman']) {
    const base = content.bases.filter((one) => engine.baseFamily(one) === family && (one.classLevel ?? 1) <= level).sort((a, b) => (b.classLevel ?? 1) - (a.classLevel ?? 1))[0];
    const item = engine.generateItem({ baseId: base.id, level, rarityId: 'legendary', affixIds: [] }, engine.createRng('worth'), content);
    const value = (share) => engine.itemLines(atQuality(item, share, content), content)[0].value;
    console.log(`  ${base.name.padEnd(22)} 50%: ${number(value(0.5))}  90%: ${number(value(0.9))} (+${percent(value(0.9) / value(0.5) - 1)})  100%: ${number(value(1))} (+${percent(value(1) / value(0.5) - 1)})  wyników: ${base.bonus.max - base.bonus.min + 1}`);
  }
}

function moc(level, content, duels) {
  console.log(`\n== Poziom ${level}: Moc postaci z modelu, jakość 100% zamiast 50%`);
  const rows = [];
  for (const cls of content.classes) {
    for (let set = 0; set < 4; set += 1) {
      const { character, equipped } = playerOf('realistic', cls.id, level, content, set);
      const gear = (share) => equipped.map((item) => atQuality(item, share, content) ?? item);
      const [middle, top] = [gear(0.5), gear(1)];
      const power = (items) => engine.gearPower(character, items, content);
      const base = power(middle);
      const swap = (slot, change) => power(middle.map((item) => (item.slot === slot ? change(item) : item))) / base - 1;
      const row = { cls: cls.name, all: power(top) / base - 1, nine: power(gear(0.9)) / base - 1, weapon: swap('weapon', (item) => atQuality(item, 1, content)), chest: swap('chest', (item) => atQuality(item, 1, content)), ring: swap('ring', (item) => atQuality(item, 1, content) ?? item), upgrade: swap('weapon', (item) => ({ ...item, upgrade: (item.upgrade ?? 0) + 1 })), star: swap('weapon', (item) => ({ ...item, stars: 1 })) };
      if (duels > 0) {
        let won = 0;
        for (let seed = 0; seed < duels; seed += 1)
          for (const attacks of [true, false]) {
            const [me, them] = [{ character, equipped: top, name: 'a' }, { character, equipped: middle, name: 'b' }];
            const { result } = engine.arenaDuel({ attacker: attacks ? me : them, defender: attacks ? them : me, seed: `quality:${cls.id}:${level}:${set}:${seed}:${attacks}` }, content, { record: false });
            won += result === 'draw' ? 0.5 : (result === 'win') === attacks ? 1 : 0;
          }
        row.won = won / (2 * duels);
      }
      rows.push(row);
    }
  }
  const show = (name, list) => {
    const at = (key) => percent(mean(list.map((row) => row[key])));
    console.log(`  ${name.padEnd(10)} cały strój +${at('all')} (90%: +${at('nine')}), sama broń +${at('weapon')}, pancerz +${at('chest')}, pierścień +${at('ring')} | broń o ulepszenie wyżej +${at('upgrade')}, z gwiazdką +${at('star')}${duels > 0 ? ` | wygrane pojedynki ze sobą samym: ${percent(mean(list.map((row) => row.won)), 0)}` : ''}`);
  };
  for (const cls of content.classes) show(cls.name, rows.filter((row) => row.cls === cls.name));
  show('średnio', rows);
}

function costs(level, content) {
  const hour = engine.exploringHourGold(level, content);
  const day = dailyGold(level);
  const time = (gold) => `${number(gold)} zł, ${(gold / hour).toFixed(1)} h wypraw, ${(gold / day).toFixed(1)} dnia`;
  console.log(`\n== Poziom ${level}: godzina wypraw ${number(hour)} zł, dzień aktywnego gracza ${number(day)} zł`);
  const base = content.bases.filter((one) => engine.baseFamily(one) === 'sword' && (one.classLevel ?? 1) <= level).sort((a, b) => (b.classLevel ?? 1) - (a.classLevel ?? 1))[0];
  for (const rarity of ['epic', 'legendary', 'mythic', 'divine']) {
    const item = { base: base.id, level, rarity, affixes: [] };
    const price = (times) => drawCost(item, times, content).gold;
    console.log(`  ${content.raritiesById[rarity].name}: losowanie ${number(price(0))}–${number(price(99))} zł (${(price(0) / hour).toFixed(1)}–${(price(99) / hour).toFixed(1)} h); ulepszenie +7 na +8: ${time(upgradeGold(item, 8, content))}; pierwsza gwiazdka: ${time(starGold(item, 1, content))}`);
    for (const want of [0.8, 0.9, 0.95]) {
      const plain = drawsTo(base, want, price);
      const rising = drawsTo(base, want, price, { rising: true });
      console.log(`    co najmniej ${percent(want, 0)}: średnio ${plain.mean.toFixed(1)} losowań (połowa graczy w ${plain.half}, pechowcy, co dziesiąty, po ${plain.nine}), ${time(plain.gold)}, ${number(plain.mean * RULES.timePoints)} Punktów Czasu | z rosnącym dołem: ${rising.mean.toFixed(1)} (${rising.half}, ${rising.nine}), ${time(rising.gold)}`);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { levels: { type: 'string', default: '60,150,250' }, duels: { type: 'string', default: '0' } } });
  const content = engine.buildContent(loadData());
  for (const level of values.levels.split(',').map(Number)) {
    numbers(level, content);
    moc(level, content, Number(values.duels));
    costs(level, content);
  }
}
