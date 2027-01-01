// What the Koło Fortuny gives by level, today and by the proposal
// (tools/proposals/wheel.mjs): only the game's data and the engine, no player
// and nothing live.
//   - what the prizes of each tier are worth, and what a spin gives back of its
//     stake, in the prices NPCs pay (the bound of test/casino.test.js: no spin
//     may pay for itself) and with what nobody buys as the exploring it saves;
//   - a day with the free spin alone, and with ten spins at the middle and at
//     the highest stake: the gold staked and what comes of it on average;
//   - how long the horseshoes of the free spins take, and what the same great
//     prize costs in gold by paid spins, at the smith's and at the Pustelnik's.
//
//   node tools/wheel-sim.mjs [--levels 30,80,150,220,270] [--days 4000] [--changes places,goods,cake,shoes]

import { parseArgs } from 'node:util';

import * as engine from '../src/engine/index.js';
import { typicalClassLevel } from './simulate.mjs';
import { CHANGES, NUMBERS, proposedPrizes, weakestPlaces, worthOf } from './proposals/wheel.mjs';
import { loadData } from './validate-data.mjs';

const { values } = parseArgs({ options: { levels: { type: 'string', default: '30,80,150,220,270' }, days: { type: 'string', default: '4000' }, changes: { type: 'string', default: CHANGES.join(',') } } });
const content = engine.buildContent(loadData());
const LEVELS = values.levels.split(',').map(Number);
const DAYS = Number(values.days);
const wanted = values.changes.split(',').filter(Boolean);
const mean = (list) => (list.length > 0 ? list.reduce((sum, one) => sum + one, 0) / list.length : 0);
const number = (value, digits = 0) => value.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (value, digits = 0) => `${number(100 * value, digits)}%`;
const tiers = content.settlement.casino.wheel.tiers.map((tier) => tier.id);
const NAMES = { item: 'przedmiot', material: 'materiał', resource: 'zasoby', time: 'Punkty Czasu', shards: 'Odłamki Rdzenia', potion: 'mikstury', dish: 'potrawy' };

// A character of a level as the Wheel keeps it: with no camp and no friends,
// or with the best prices there are.
const basisOf = (level, best) => {
  const basis = { level, classId: 'warrior', classLevel: typicalClassLevel(level, content), sellBonus: best ? 1 : 0, tanneryPremium: best ? 0.3 : 0.1 };
  return { ...basis, places: weakestPlaces([], basis, content) };
};
const poolsOf = (basis, changes, count = 300) => Array.from({ length: count }, (_, index) => ({ prizes: proposedPrizes(basis, `s${index}`, '2027-01-02', content, changes), won: [] }));
const backOf = (pools, stake, stakes, basis, way) => mean(pools.map((pool) => engine.spinExpectation(stake, pool, engine.wheelOdds(stake, stakes, content), (prize) => worthOf(prize, basis, content)[way]) + stake));

// A day of spins: what was won, by kind, and its worth.
function day(pool, basis, stakes, spins, seed) {
  const now = { ...pool, won: [] };
  spins.forEach((stake, index) => {
    const spin = engine.spinWheel(now, engine.wheelOdds(stake, stakes, content), `${seed}:${index}`);
    if (spin.win) now.won = [...now.won, spin.prize];
  });
  return now.won.map((place) => pool.prizes[place]);
}

for (const [title, changes] of [['DZIŚ', []], [`PO ZMIANIE (${wanted.join(', ')})`, wanted]]) {
  console.log(`\n==== ${title} ====`);
  for (const level of LEVELS) {
    const hour = engine.exploringHourGold(level, content);
    console.log(`\n${level}. poziom (klasa ${typicalClassLevel(level, content)}), godzina wypraw ${number(hour)} zł`);
    for (const best of [false, true]) {
      const basis = basisOf(level, best);
      const stakes = engine.wheelStakes(level, basis.sellBonus, content);
      const pools = poolsOf(basis, changes);
      const worths = tiers.map((id) => mean(pools.flatMap((pool) => pool.prizes.filter((prize) => prize.tier === id).map((prize) => worthOf(prize, basis, content).paid))));
      const some = [stakes[0], stakes[Math.floor((stakes.length - 1) / 2)], stakes.at(-1)];
      const tells = [...new Set(some)].map((stake) => {
        const [paid, asked] = ['paid', 'asked'].map((way) => backOf(pools, stake, stakes, basis, way) / stake);
        return `${number(stake)} zł: ${pct(paid)}${Math.abs(asked - paid) > 0.005 ? ` (${pct(asked)})` : ''}`;
      });
      console.log(`  ${best ? 'najlepsze ceny' : 'zwykłe ceny   '}: nagroda słaba ${number(worths[0])}, niezła ${number(worths[1])}, dobra ${number(worths[2])}, świetna ${number(worths[3])} zł; zakręcenie oddaje ze stawki ${tells.join(', ')}`);
    }
    const basis = basisOf(level, false);
    const stakes = engine.wheelStakes(level, basis.sellBonus, content);
    const pools = poolsOf(basis, changes);
    for (const [name, spins] of [['samo darmowe', [stakes[0]]], ['10 za środkową stawkę', Array(10).fill(stakes[Math.floor((stakes.length - 1) / 2)])], ['10 za najwyższą stawkę', Array(10).fill(stakes.at(-1))]]) {
      const free = name === 'samo darmowe';
      const won = Array.from({ length: DAYS }, (_, index) => day(pools[index % pools.length], basis, stakes, spins, `d${level}:${name}:${index}`));
      const kinds = {};
      for (const prize of won.flat()) {
        const id = prize.kind === 'item' ? `przedmiot ${content.raritiesById[prize.item.rarity].name}` : prize.key === NUMBERS.cake.id ? NUMBERS.cake.name : prize.kind === 'material' ? `materiał ${content.raritiesById[engine.parseStack(prize.key).rarityId].name}` : NAMES[prize.kind];
        // Of Punkty Czasu and Odłamki how many, of the rest how many prizes.
        kinds[id] = (kinds[id] ?? 0) + (['time', 'shards'].includes(prize.kind) ? prize.count : 1) / DAYS;
      }
      const sum = (way) => mean(won.map((list) => list.reduce((total, prize) => total + worthOf(prize, basis, content)[way], 0)));
      console.log(
        `  ${name}${free ? '' : ` (razem ${number(spins.reduce((a, b) => a + b, 0))} zł)`}: dzień bez żadnej nagrody ${pct(won.filter((list) => list.length === 0).length / DAYS)}; średnio ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([id, count]) => `${id} ${number(count, 2)}`).join(', ')}; warte u NPC ${number(sum('paid'))} zł${sum('asked') > sum('paid') + 1 ? `, z Punktami Czasu i Odłamkami ${number(sum('asked'))} zł` : ''}, czyli minut wypraw ${number((60 * sum('asked')) / hour, 1)}`,
      );
    }
  }
}

// The bound over every level, stake and price there is, of today and of the proposal.
for (const [title, changes] of [['dziś', []], ['po zmianie', wanted]]) {
  let highest = { paid: 0, asked: 0 };
  for (let level = 20; level <= 330; level += 5) {
    for (const sellBonus of [0, 0.5, 1]) {
      for (const tanneryPremium of [0.1, 0.3]) {
        const basis = { ...basisOf(level, false), sellBonus, tanneryPremium };
        const stakes = engine.wheelStakes(level, sellBonus, content);
        const pools = poolsOf(basis, changes, 60);
        for (const stake of [stakes[0], stakes[1], stakes.at(-1)].filter(Boolean)) {
          for (const way of ['paid', 'asked']) {
            const share = backOf(pools, stake, stakes, basis, way) / stake;
            if (share > highest[way]) highest = { ...highest, [way]: share, [`${way}At`]: `${level}. poziom, stawka ${stake} zł, Skup ${sellBonus}, premia ${tanneryPremium}` };
          }
        }
      }
    }
  }
  console.log(`\nNajwięcej, ile zakręcenie oddaje ze stawki ${title}: ${pct(highest.paid)} w cenach NPC (${highest.paidAt}); licząc Punkt Czasu jak minutę wyprawy, a Odłamek Rdzenia jak ${NUMBERS.shardMinutes} minut, ${pct(highest.asked)} (${highest.askedAt})`);
}

if (wanted.includes('shoes')) {
  const none = content.settlement.casino.wheel.none.low;
  console.log(`\nPodkowy: darmowe zakręcenie nic nie daje w ${pct(none)} dni, więc ${NUMBERS.shoes} podków zbiera się średnio przez ${number(NUMBERS.shoes / none, 1)} dnia codziennego kręcenia.`);
  for (const level of LEVELS) {
    const item = { level, rarity: 'legendary', affixes: [] };
    const { raise, level: up } = content.settlement.forge;
    const bases = [0, 1].map((bonus) => engine.wheelStakes(level, bonus, content).at(-1) / content.settlement.casino.wheel.tiers.at(-1).high);
    console.log(
      `  ${level}. poziom: świetna nagroda płatnymi zakręceniami za najwyższą stawkę średnio ${bases.map((gold) => number(gold)).join('–')} zł; kowal: rzadkość z epickiej na legendarną ${number(raise.goldPerLevel * level * content.raritiesById.legendary.sell)} zł, poziom o 20 w górę ${number(up.goldPerLevel * level * 20 * content.raritiesById.legendary.sell)} zł; jedno losowanie jakości u Pustelnika ${number(engine.qualityCost(item, content).gold)} zł`,
    );
  }
}
