// Draft numbers for „Główna statystyka ma dawać najwięcej” (DECISIONS.md, 1.01.2027), weighed on the
// live characters by tools/stat-worth-census.mjs: the main statistic of a form also makes its blows
// stronger (`blows` in statGives, as the Mag's Mądrość does), by the form's stage of evolution. The
// blow of the middle character of each class and stage is kept as it is by `weaponDamage` (the tool
// counts by how much).
import { gearKey, weaponStatsOf } from '../../src/engine/index.js';

// The statistic a form strikes with, as the game's tables have it.
const mainOf = (form, content) => {
  const key = gearKey(form.classId, form.id, content);
  return weaponStatsOf(key, content).find((stat) => (form.growth ?? {})[stat]) ?? weaponStatsOf(key, content)[0];
};

// `blows`: by the stage; `life`: how much of a point of Witalność's HP stays, by the stage, the rest
// given by the level (`hp`), `second`: the same of what the second statistic gives.
export const variant = ({ blows = {}, second = {} }) => (data, content) => {
  for (const form of data.evolutions.evolutions) {
    const stage = content.evolutionsById[form.id].stage ?? 1;
    const main = mainOf(form, content);
    const gives = (form.statGives ??= {});
    if (blows[stage]) gives[main] = { ...gives[main], blows: blows[stage] };
    const other = Object.keys(form.growth).find((stat) => stat !== main);
    const table = content.classesById[form.classId].statGives[other] ?? {};
    if (second[stage] && other !== 'vitality') for (const effect of ['crit', 'critPower', 'speed', 'blows']) if ((gives[other]?.[effect] ?? table[effect]) !== undefined) gives[other] = { ...gives[other], [effect]: (gives[other]?.[effect] ?? table[effect]) * second[stage] };
  }
};

export const VARIANTS = [
  ['siła z głównej 0,3 / 0,6 / 1', variant({ blows: { 1: 0.3, 2: 0.6, 3: 1, 4: 1, 5: 1 } })],
  ['siła z głównej 0,5 / 1 / 1,5', variant({ blows: { 1: 0.5, 2: 1, 3: 1.5, 4: 1.5, 5: 1.5 } })],
  ['siła z głównej 1 / 2 / 3', variant({ blows: { 1: 1, 2: 2, 3: 3, 4: 3, 5: 3 } })],
];
