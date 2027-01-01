// The „Jakość” of what the live characters wear (itemRoll in src/engine/items.js), for „Losowanie
// jakości” at the Pustelnik's (src/engine/quality.js): how high it is, how many worn items show none
// though their base draws one (made before its numbers were changed, so they could not be drawn anew),
// and what the gold and the Punkty Czasu in the purse would pay for. Those who fought on the Arena in
// the last two weeks. The repository is public: only counts, shares and medians of groups of at least
// five. Run by .github/workflows/evening-census.yml (what=quality).
//
//   node tools/quality-census.mjs

import * as engine from '../src/engine/index.js';
import { liveFighters } from './live-fighters.mjs';
import { loadData } from './validate-data.mjs';

const content = engine.buildContent(loadData());
const fighters = await liveFighters(content, new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10));
const quantile = (list, q) => { const sorted = [...list].sort((a, b) => a - b); return sorted.length ? sorted[Math.round(q * (sorted.length - 1))] : 0; };
const share = (part, of) => (of ? `${Math.round((100 * part) / of)}%` : '-');
const draws = (item) => { const bonus = content.basesById[item.base]?.bonus; return Boolean(bonus) && bonus.max > bonus.min; };
// The gold of `times` draws of an item from the first on.
const goldOf = (item, times) => { let sum = 0; for (let n = 0; n < times; n++) sum += engine.qualityCost({ ...item, redrawn: { times: n } }, content).gold; return sum; };

console.log(`== Jakość noszonych przedmiotów (${fighters.length} postaci z Areny) ==`);
for (const [from, to] of [[1, 49], [50, 99], [100, 149], [150, 199], [200, 249], [250, 999]]) {
  const own = fighters.filter((one) => one.character.level >= from && one.character.level <= to);
  if (own.length < 5) { console.log(`poziom ${from}–${to}: <5 postaci`); continue; }
  const items = own.flatMap((one) => one.equipped.filter(draws));
  const rolls = items.map((item) => engine.itemRoll(item, content));
  const known = rolls.filter((roll) => roll !== null);
  const without = own.filter((one) => one.equipped.some((item) => draws(item) && engine.itemRoll(item, content) === null)).length;
  const first = own.map((one) => quantile(one.equipped.filter((item) => draws(item) && engine.itemRoll(item, content) !== null).map((item) => goldOf(item, 1)), 0.5));
  const twelve = own.map((one) => quantile(one.equipped.filter((item) => draws(item) && engine.itemRoll(item, content) !== null).map((item) => goldOf(item, 12)), 0.5));
  console.log(
    `poziom ${from}–${to}: ${own.length} postaci, ${items.length} przedmiotów z losowaną liczbą, bez jakości na karcie ${share(items.length - known.length, items.length)} (ma taki ${share(without, own.length)} postaci); ` +
      `jakość: środek ${Math.round(100 * quantile(known, 0.5))}%, dolna ćwiartka ${Math.round(100 * quantile(known, 0.25))}%, górna ${Math.round(100 * quantile(known, 0.75))}%, 90% i więcej ${share(known.filter((roll) => roll >= 0.9).length, known.length)}; ` +
      `złoto w sakiewce: środek ${quantile(own.map((one) => one.gold), 0.5)}, górna ćwiartka ${quantile(own.map((one) => one.gold), 0.75)}; Punkty Czasu: środek ${quantile(own.map((one) => one.timePoints), 0.5)}; ` +
      `pierwsze losowanie ${quantile(first, 0.5)} złota, dwanaście ${quantile(twelve, 0.5)}`,
  );
}
