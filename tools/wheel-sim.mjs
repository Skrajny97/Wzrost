// What the Koło Fortuny (src/engine/casino.js) gives by level: only the game's
// data and the engine, no player and nothing live.
//   - what the prizes of each tier are worth at an NPC, and what share of its
//     stake a spin gives back, at the lowest, the middle and the highest;
//   - a day with the free spin alone, and with ten spins at the middle and at
//     the highest stake: the gold staked and what comes of it on average;
//   - how long the horseshoes of the free spins take, and what the great prize
//     costs on average in paid spins.
// That nobody earns on it, at the Targowisko's prices too, is held by
// test/casino-earns.test.js; run this beside it before changing the numbers.
//
//   node tools/wheel-sim.mjs [--levels 30,80,150,220,270] [--days 4000]

import { parseArgs } from 'node:util';

import * as engine from '../src/engine/index.js';
import { typicalClassLevel } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const { values } = parseArgs({ options: { levels: { type: 'string', default: '30,80,150,220,270' }, days: { type: 'string', default: '4000' } } });
const content = engine.buildContent(loadData());
const { wheel } = content.settlement.casino;
const DAYS = Number(values.days);
const mean = (list) => (list.length > 0 ? list.reduce((sum, one) => sum + one, 0) / list.length : 0);
const number = (value, digits = 0) => value.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (value) => `${number(100 * value)}%`;
const NAMES = { resource: 'zasoby', time: 'Punkty Czasu', shards: 'Odłamki Rdzenia', potion: 'mikstury', dish: 'potrawy' };

// A character of a level as the Wheel keeps it, with no camp and no friends or
// with the best prices there are.
function basisOf(level, best) {
  const wearer = { classId: 'warrior', classLevel: typicalClassLevel(level, content) };
  return { ...wearer, level, sellBonus: best ? 1 : 0, tanneryPremium: best ? 0.3 : 0.1, places: engine.weakestPlaces([], wearer, content), core: true };
}
const poolsOf = (basis) => Array.from({ length: 300 }, (_, index) => ({ prizes: engine.wheelPrizes(basis, `s${index}`, '2027-01-02', content), won: [] }));

// What a day of spins wins.
function day(pool, stakes, spins, seed) {
  let now = { ...pool, won: [] };
  spins.forEach((stake, index) => {
    const spin = engine.spinWheel(now, engine.wheelOdds(stake, stakes, content), `${seed}:${index}`);
    if (spin.win) now = { ...now, won: [...now.won, spin.prize] };
  });
  return now.won.map((place) => pool.prizes[place]);
}

for (const level of values.levels.split(',').map(Number)) {
  const hour = engine.exploringHourGold(level, content);
  console.log(`\n${level}. poziom (klasa ${typicalClassLevel(level, content)}), godzina wypraw ${number(hour)} zł`);
  for (const best of [false, true]) {
    const basis = basisOf(level, best);
    const stakes = engine.wheelStakes(level, basis.sellBonus, content);
    const pools = poolsOf(basis);
    const worthOf = (prize) => engine.prizeWorth(prize, basis, content);
    const worths = wheel.tiers.map(({ id, name }) => `${name.toLowerCase()} ${number(mean(pools.flatMap((pool) => pool.prizes.filter((prize) => prize.tier === id).map(worthOf))))}`);
    const back = (stake) => mean(pools.map((pool) => engine.spinExpectation(stake, pool, engine.wheelOdds(stake, stakes, content), worthOf) + stake)) / stake;
    const some = [...new Set([stakes[0], stakes[Math.floor((stakes.length - 1) / 2)], stakes.at(-1)])];
    console.log(`  ${best ? 'najlepsze ceny' : 'zwykłe ceny'}: nagroda ${worths.join(', ')} zł; zakręcenie oddaje ze stawki ${some.map((stake) => `${number(stake)} zł: ${pct(back(stake))}`).join(', ')}`);
  }
  const basis = basisOf(level, false);
  const stakes = engine.wheelStakes(level, 0, content);
  const pools = poolsOf(basis);
  for (const [name, spins] of [['samo darmowe', [stakes[0]]], ['10 za środkową stawkę', Array(10).fill(stakes[Math.floor((stakes.length - 1) / 2)])], ['10 za najwyższą stawkę', Array(10).fill(stakes.at(-1))]]) {
    const won = Array.from({ length: DAYS }, (_, index) => day(pools[index % pools.length], stakes, spins, `d${level}:${name}:${index}`));
    const kinds = {};
    for (const prize of won.flat()) {
      const id = prize.kind === 'item' ? `przedmiot ${content.raritiesById[prize.item.rarity].name}` : prize.kind === 'material' ? `materiał ${content.raritiesById[engine.parseStack(prize.key).rarityId].name}` : NAMES[prize.kind];
      // Of Punkty Czasu and Odłamki how many, of the rest how many prizes.
      kinds[id] = (kinds[id] ?? 0) + (['time', 'shards'].includes(prize.kind) ? prize.count : 1) / DAYS;
    }
    const paid = name === 'samo darmowe' ? '' : ` (razem ${number(spins.reduce((a, b) => a + b, 0))} zł)`;
    const told = Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([id, count]) => `${id} ${number(count, 2)}`);
    console.log(`  ${name}${paid}: dzień bez nagrody ${pct(won.filter((list) => list.length === 0).length / DAYS)}; średnio ${told.join(', ')}; warte u NPC ${number(mean(won.map((list) => list.reduce((total, prize) => total + engine.prizeWorth(prize, basis, content), 0))))} zł`);
  }
  const great = [0, 1].map((bonus) => engine.wheelStakes(level, bonus, content).at(-1) / wheel.tiers.at(-1).high);
  console.log(`  świetna nagroda płatnymi zakręceniami za najwyższą stawkę: średnio ${great.map((gold) => number(gold)).join('–')} zł`);
}
console.log(`\nPodkowy: darmowe zakręcenie nic nie daje w ${pct(wheel.none.low)} dni, więc ${wheel.shoes.need} podków zbiera się średnio przez ${number(wheel.shoes.need / wheel.none.low, 1)} dnia codziennego kręcenia.`);
