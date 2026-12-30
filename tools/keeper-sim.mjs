// How a guild's Opiekun Grodu fares with members who come as the live ones do
// (the counts of 14–20.12.2026 in tools/gate-census: the days a week, the hours
// of a day and how many times): for guilds of each size and each share of their
// active members who care for it, how much of the time it stands well, how often
// it rages, whether it leaves, and in how many days it grows up.
//   node tools/keeper-sim.mjs [rules.json] [days] [guilds a row]
import { readFileSync } from 'node:fs';

import { createRng } from '../src/engine/rng.js';
import { careLeft, careWorth, feedKeeper, keeperAt, keeperNeeds, keeperRules, newKeeper, tendKeeper } from '../src/engine/keeper.js';

const [file = 'data/keeper.json', days = '90', guilds = '24'] = process.argv.slice(2);
const content = { keeper: JSON.parse(readFileSync(file, 'utf8')) };
const HOUR = 3600000;
const pick = (random, table) => {
  let roll = random() * table.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of table) if ((roll -= weight) < 0) return value;
  return table[0][0];
};
const WEEK = [[1, 2], [2, 6], [3, 10], [4, 14], [5, 15], [6, 25], [7, 29]];
const VISITS = [[1, 30], [2, 28], [3, 20], [4, 11], [5, 6], [7, 5]];
const HOURS = [[0, 9], [1, 5], [2, 3], [3, 1], [4, 1], [5, 2], [6, 4], [7, 6], [8, 7], [9, 6], [10, 6], [11, 5], [12, 5], [13, 5], [14, 5], [15, 5], [16, 5], [17, 5], [18, 5], [19, 6], [20, 6], [21, 6], [22, 5], [23, 4]];

function life(size, share, seed) {
  const random = createRng(seed).next;
  const members = Array.from({ length: size }, () => ({ days: pick(random, WEEK) / 7, cares: random() < share, care: null }));
  // A guild where no one cares tells nothing: one at least does.
  if (!members.some((member) => member.cares)) members[Math.floor(random() * size)].cares = true;
  const worth = careWorth(size, content);
  let keeper = newKeeper(seed, 0, content);
  const out = { good: 0, time: 0, rages: 0, left: 0, stages: {}, helps: 0, full: 0 };
  let raging = false;
  const visits = [];
  for (let day = 0; day < Number(days); day++)
    for (const member of members) {
      if (random() >= member.days) continue;
      for (let count = pick(random, VISITS); count > 0; count--) visits.push({ at: (day * 24 + pick(random, HOURS) + random()) * HOUR, member });
    }
  visits.sort((a, b) => a.at - b.at);
  let last = 0;
  const pass = (now) => {
    const before = keeper;
    keeper = keeperAt(keeper, now, content);
    const list = keeperNeeds(before.stage, content);
    if (before.stage !== 'egg') {
      const good = keeper.stage === before.stage ? keeper.growth - before.growth : now - last;
      out.good += good;
      out.time += now - last;
      void list;
    }
    if (keeper.stage !== before.stage && !(keeper.stage in out.stages)) out.stages[keeper.stage] = now / HOUR / 24;
    if (keeper.rageAt !== null && !raging) out.rages++;
    raging = keeper.rageAt !== null;
    if (keeper.gone) {
      out.left++;
      keeper = newKeeper(`${seed}:${out.left}`, now, content);
      raging = false;
    }
    last = now;
  };
  for (const { at, member } of visits) {
    pass(at);
    if (!member.cares) continue;
    let { left, at: since } = careLeft(member.care, at, content);
    while (left > 0) {
      const lowest = keeperNeeds(keeper.stage, content).map((need) => need.id).sort((a, b) => keeper.needs[a] - keeper.needs[b])[0];
      if (keeper.needs[lowest] > 85) {
        out.full++;
        break;
      }
      const next = lowest === 'food' ? feedKeeper(keeper, { id: `food${Math.floor(random() * 40)}`, path: 'strength' }, worth, content) : tendKeeper(keeper, lowest, worth, content);
      keeper = { ...next, taste: undefined };
      raging = keeper.rageAt !== null;
      left--;
      out.helps++;
    }
    member.care = { left, at: since };
  }
  pass(Number(days) * 24 * HOUR);
  return out;
}

const mean = (list) => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : NaN);
const { care } = keeperRules(content);
console.log(`pomoc: ${care.total} / czynni (${care.least}–${care.most}), najwyżej ${care.kept}, nowa co ${care.hours} h; ${days} dni, ${guilds} gildii na wiersz`);
for (const size of (process.argv[5] ?? '1,2,3,5,8,12,20,30,40').split(',').map(Number)) {
  for (const share of (process.argv[6] ?? '0.15,0.33,0.5,0.8').split(',').map(Number)) {
    if (size * share < 0.6 && share < 0.5) continue;
    const lives = Array.from({ length: Number(guilds) }, (_, index) => life(size, share, `sim:${size}:${share}:${index}`));
    const day = (stage) => {
      const got = lives.map((one) => one.stages[stage]).filter((value) => value !== undefined);
      return got.length >= lives.length / 2 ? mean(got).toFixed(0) : '–';
    };
    console.log(
      `${String(size).padStart(2)} czynnych, dba ${Math.round(share * 100)}%: dobrze ${Math.round((100 * mean(lives.map((one) => one.good))) / Math.max(1, mean(lives.map((one) => one.time))))}% czasu, szałów na 30 dni ${((30 * mean(lives.map((one) => one.rages))) / Number(days)).toFixed(1)}, odejść ${mean(lives.map((one) => one.left)).toFixed(1)}; dni do: młodego ${day('baby')}, podrostka ${day('young')}, dorosłego ${day('adult')}, ostatniej ${day('elder')}; pomocy na dbającego dziennie ${(mean(lives.map((one) => one.helps)) / Math.max(1, size * share) / Number(days)).toFixed(1)}`,
    );
  }
}
