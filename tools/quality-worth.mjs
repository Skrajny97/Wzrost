// What „Jakość” is worth (itemRoll in src/engine/items.js), and what drawing it anew at
// the Pustelnik's costs and changes (src/engine/quality.js; the author, 1.01.2027: „można
// zrobić losowanie jakości u Pustelnika w jakiś klimatyczny sposób dodatkowo”, „Musi być
// droższe i rzadziej sie trafiać lepsze”, „pech słabnie ale pozycja startowa jest gorsza
// jak wyżej”). Only the game's data and the engine: no player, nothing live. Prints, for
// the levels asked for:
//   - the main number of an item at 50%, 90% and 100%,
//   - the Moc of a model player (playerOf in difficulty-sim.mjs) with one item or all of
//     them at 100% in place of 50%, beside one more upgrade and one star on its weapon,
//     and the duels it wins against itself so (--duels, seeds each way);
//   - how many draws reach 80, 90 and 95% (the engine's own, by --players players who keep
//     the better one each time), and what they cost in gold, in hours of exploring and in
//     days of an active player's gold, beside an upgrade at the Kowadło and a star;
// and how often the first draw and the tenth come high, beside an item found.
//
//   node tools/quality-worth.mjs [--levels 60,150,250] [--duels 40] [--players 20000]
//     [--power 2] [--gold 6]   (other numbers than the data's, to see what they would do)

import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import * as engine from '../src/engine/index.js';
import { playerOf } from './difficulty-sim.mjs';
import { loadData } from './validate-data.mjs';

// An item with its „Jakość” at `share` of its range; null for one that has none.
export const atQuality = (item, share, content) => (engine.itemRoll(item, content) === null ? null : engine.withQuality(item, share, content));

// How often a draw of an item drawn `times` before gives at least `want` of 1.
export function oftenAt(item, times, want, content, draws = 20000) {
  const rng = engine.createRng(`often:${times}`);
  const at = { ...item, redrawn: { times } };
  let good = 0;
  for (let draw = 0; draw < draws; draw += 1) if (engine.drawQuality(at, rng, content) >= want) good += 1;
  return good / draws;
}

// How many draws reach `want` from an item under it, and what they cost: the average, the
// half of the players who are there first and the nine in ten, over `players` of them.
export function drawsTo(item, want, content, players = 20000) {
  const counts = [];
  let gold = 0;
  let timePoints = 0;
  for (let player = 0; player < players; player += 1) {
    const rng = engine.createRng(`draws:${want}:${player}`);
    for (let times = 0; ; times += 1) {
      const at = { ...item, redrawn: { times } };
      const cost = engine.qualityCost(at, content);
      gold += cost.gold;
      timePoints += cost.timePoints;
      if (engine.drawQuality(at, rng, content) >= want) {
        counts.push(times + 1);
        break;
      }
    }
  }
  counts.sort((a, b) => a - b);
  return { mean: counts.reduce((sum, count) => sum + count, 0) / players, half: counts[Math.floor(players * 0.5)], nine: counts[Math.floor(players * 0.9)], gold: gold / players, timePoints: timePoints / players };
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

function costs(level, content, players) {
  const hour = engine.exploringHourGold(level, content);
  const day = dailyGold(level);
  const time = (gold) => `${number(gold)} zł, ${(gold / hour).toFixed(1)} h wypraw, ${(gold / day).toFixed(1)} dnia`;
  console.log(`\n== Poziom ${level}: godzina wypraw ${number(hour)} zł, dzień aktywnego gracza ${number(day)} zł`);
  const base = content.bases.filter((one) => engine.baseFamily(one) === 'sword' && (one.classLevel ?? 1) <= level).sort((a, b) => (b.classLevel ?? 1) - (a.classLevel ?? 1))[0];
  const made = (rarityId) => engine.generateItem({ baseId: base.id, level, rarityId, affixIds: [] }, engine.createRng('costs'), content);
  const found = (want) => 1 - Math.ceil((base.bonus.max - base.bonus.min) * want - 1e-9) / (base.bonus.max - base.bonus.min + 1);
  const often = (times) => [0.5, 0.8, 0.9, 0.95].map((want) => `${percent(want, 0)}: ${percent(oftenAt(made('legendary'), times, want, content))}`).join(', ');
  console.log(`  Jak często wypada co najmniej tyle (${base.name}, ${base.bonus.max - base.bonus.min + 1} wyników): znaleziony ${[0.5, 0.8, 0.9, 0.95].map((want) => `${percent(want, 0)}: ${percent(found(want))}`).join(', ')}`);
  for (const times of [0, 5, 10]) console.log(`    ${times + 1}. losowanie (od ${percent(engine.qualityFloor({ redrawn: { times } }, content), 0)}): ${often(times)}`);
  for (const rarity of ['epic', 'legendary', 'mythic', 'divine']) {
    const item = made(rarity);
    const price = (times) => engine.qualityCost({ ...item, redrawn: { times } }, content).gold;
    console.log(`  ${content.raritiesById[rarity].name}: losowanie ${number(price(0))}–${number(price(99))} zł (${(price(0) / hour).toFixed(1)}–${(price(99) / hour).toFixed(1)} h); ulepszenie +7 na +8: ${time(upgradeGold(item, 8, content))}; pierwsza gwiazdka: ${time(starGold(item, 1, content))}`);
    for (const want of [0.8, 0.9, 0.95]) {
      const { mean: draws, half, nine, gold, timePoints } = drawsTo(item, want, content, players);
      console.log(`    co najmniej ${percent(want, 0)}: średnio ${draws.toFixed(1)} losowań (połowa graczy najwyżej ${half}, dziewięciu na dziesięciu najwyżej ${nine}), ${time(gold)}, ${number(timePoints)} Punktów Czasu`);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { levels: { type: 'string', default: '60,150,250' }, duels: { type: 'string', default: '0' }, players: { type: 'string', default: '20000' }, power: { type: 'string' }, gold: { type: 'string' } } });
  const data = loadData();
  const quality = data.settlement.hermit.quality;
  if (values.power) quality.power = Number(values.power);
  if (values.gold) quality.goldPerLevel = Number(values.gold);
  const content = engine.buildContent(data);
  console.log(`Zasady: u^${quality.power}, dół o ${percent(quality.floorStep, 0)} wyżej co losowanie, do ${percent(quality.floorMost, 0)}, ${quality.goldPerLevel} zł za poziom razy rzadkość, co losowanie ×${quality.growth}, najwyżej ×${quality.maxGrowth}, i ${quality.timePoints} Punktów Czasu`);
  for (const level of values.levels.split(',').map(Number)) {
    numbers(level, content);
    moc(level, content, Number(values.duels));
    costs(level, content, Number(values.players));
  }
}
