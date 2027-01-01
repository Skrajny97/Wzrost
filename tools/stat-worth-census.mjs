// What a point of each statistic is worth to the live characters as they are (DECISIONS.md, „Główna
// statystyka ma dawać najwięcej”; the author, 1.01.2027: „Przecież główna statystyka klasy powinna
// dawać najwięcej”, „jak ktoś jest dpsem to powinien sie skupiac na obrazeniach”). For each who fought
// on the Arena in the last two weeks: an affix of the size it wears, of each statistic in turn, and
// how much stronger it makes its Moc; what its blow and its HP are made of. With `--proposal <module>`
// (its `change(data)`: the game's data changed) the same by the new numbers, and what every character
// would see change: its blow, its HP, its Moc. The repository is public: only classes, forms, counts,
// shares and medians of groups of at least three. Run by .github/workflows/evening-census.yml
// (what=stats).
//
//   node tools/stat-worth-census.mjs [--proposal tools/proposals/main-stat.mjs] [--self-test]

import * as engine from '../src/engine/index.js';
import { liveFighters } from './live-fighters.mjs';
import { partsOf, usualCharacters } from './usual-characters.mjs';
import { loadData } from './validate-data.mjs';

const at = process.argv.indexOf('--proposal');
const raw = loadData();
const today = engine.buildContent(raw);
const variants = at > 0 ? (await import(new URL(`../${process.argv[at + 1]}`, import.meta.url).href)).VARIANTS : [];
const fighters = process.argv.includes('--self-test') ? usualCharacters(today).filter((one) => one.character.classLevel >= 30).flatMap((one) => [one, one, one]) : await liveFighters(today, new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10));

const NAMES = { strength: 'Siła', dexterity: 'Zręczność', vitality: 'Witalność', endurance: 'Kondycja', intellect: 'Intelekt', wisdom: 'Mądrość', perception: 'Percepcja', will: 'Wola' };
const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const quantile = (list, q) => { const sorted = [...list].sort((a, b) => a - b); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))] : NaN; };
const median = (list) => quantile(list, 0.5);
const few = (count) => (count > 0 && count < 3 ? '<3' : String(count));

// One character by `content`: its numbers, and the worth of an affix of `points` of each statistic.
function judged({ character, equipped }, content) {
  const gear = engine.powerGear(engine.wornNow(equipped, character, content), content);
  const values = (extra = null) => engine.combatValues(character, extra ? [{ ...gear[0], affixes: [...(gear[0].affixes ?? []), extra] }, ...gear.slice(1)] : gear, content);
  const strength = (one) => Math.log(engine.exactPower(one, content));
  const now = values();
  const { totals } = engine.computeStats(character, gear, content);
  const { main, second, as } = partsOf(character, content);
  const sizes = gear.flatMap((item) => (item.affixes ?? []).filter((affix) => NAMES[affix.stat]).map((affix) => affix.value));
  const points = Math.max(1, Math.round(sizes.reduce((sum, value) => sum + value, 0) / Math.max(1, sizes.length)));
  const worth = (stat, value) => 100 * (strength(values({ stat, value })) - strength(now));
  const armorTimes = content.balance.combat.armorAffixWeight ?? 2;
  const gain = Object.fromEntries(content.statIds.filter((stat) => !as[stat]).map((stat) => [stat, worth(stat, points)]));
  gain.armor = worth('armor', points * armorTimes);
  const weapon = gear.find((item) => item.slot === 'weapon');
  const cls = content.classesById[character.classId];
  const own = character.evolution ? (content.evolutionsById[character.evolution].statDamage ?? 1) : 1;
  const share = engine.statDamageShare(character.level, content.balance);
  const fromStat = share * totals[main] * engine.statDamagePerPoint(character.level, cls.statDamage) * (typeof own === 'number' ? own : 1);
  const fromWeapon = weapon ? ((1 - share) * (weapon.damage.min + weapon.damage.max)) / 2 : 0;
  return { now, totals, main, second, points, gain, blowFromStat: fromStat / (fromStat + fromWeapon), weapon: weapon ? (weapon.damage.min + weapon.damage.max) / 2 : 0, power: engine.exactPower(now, content), shown: now.damage * now.spell, hp: now.maxHp };
}

const all = fighters.map((fighter) => {
  const stage = engine.evolutionStage(fighter.character, today);
  return { fighter, stage, classId: fighter.character.classId, form: fighter.character.evolution, today: judged(fighter, today) };
});
console.log(`=== Ile daje statystyka (${all.length} postaci z Areny, afiks takiej wielkości, jaką noszą) ===`);
const table = (title, which) => {
  console.log(`\n--- ${title}`);
  for (const stage of [0, 1, 2, 3, 4, 5]) for (const classId of CLASSES) {
    const own = all.filter((one) => one.stage === stage && one.classId === classId);
    if (own.length < 3) continue;
    const ratio = (pick) => own.map((one) => (100 * pick(one[which])) / one[which].gain[one[which].main]);
    const top = own.filter((one) => Object.entries(one[which].gain).every(([stat, value]) => stat === one[which].main || value <= one[which].gain[one[which].main] * 1.001)).length;
    const says = (name, pick) => { const list = ratio(pick); return `${name} ${Math.round(median(list))}${own.length >= 8 ? ` (do ${Math.round(quantile(list, 0.9))})` : ''}`; };
    const rest = (one) => Math.max(...Object.entries(one.gain).filter(([stat]) => ![one.main, one.second, 'vitality', 'armor'].includes(stat)).map(([, value]) => value));
    console.log(`${stage}. ewolucja, ${today.classesById[classId].name.padEnd(8)} ${String(own.length).padStart(3)} os., poz. ${median(own.map((one) => one.fighter.character.level))}: główna najlepsza u ${few(top)}; główna = 100: ${says('druga', (one) => one.gain[one.second])}, ${says('Witalność', (one) => one.gain.vitality)}, ${says('Pancerz', (one) => one.gain.armor)}, ${says('najlepsza z pozostałych', rest)} | cios z głównej ${Math.round(100 * median(own.map((one) => one[which].blowFromStat)))}%`);
  }
};
table('dziś', 'today');
console.log('\n--- z czego są zbudowane (środkowa postać; w nawiasie co czwarta mniej i więcej)');
for (const stage of [1, 2, 3, 4, 5]) for (const classId of CLASSES) {
  const own = all.filter((one) => one.stage === stage && one.classId === classId);
  if (own.length < 3) continue;
  const says = (pick) => { const list = own.map(pick); return `${Math.round(median(list))}${own.length >= 8 ? ` (${Math.round(quantile(list, 0.25))}–${Math.round(quantile(list, 0.75))})` : ''}`; };
  console.log(`${stage}. ewolucja, ${today.classesById[classId].name.padEnd(8)}: afiks ${says((one) => one.today.points)}, główna ${says((one) => one.today.totals[one.today.main])}, Witalność ${says((one) => one.today.totals.vitality)}, druga ${says((one) => one.today.totals[one.today.second])}, broń ${says((one) => one.today.weapon)}, HP ${says((one) => one.today.hp)}, unik ${Math.round(100 * median(own.map((one) => one.today.now.dodge)))}%, pancerz ${Math.round(100 * median(own.map((one) => one.today.now.reduction)))}%, krytyk ${Math.round(100 * median(own.map((one) => one.today.now.crit)))}%`);
}
for (const [name, change] of variants) {
  const data = structuredClone(raw);
  change(data, today);
  const content = engine.buildContent(data);
  for (const one of all) one.after = judged(one.fighter, content);
  console.log(`\n##### ${name}`);
  for (const stage of [1, 2, 3, 4, 5]) for (const classId of CLASSES) {
    const own = all.filter((one) => one.stage === stage && one.classId === classId);
    if (own.length < 3) continue;
    const more = (pick) => own.map((one) => pick(one.after) / pick(one.today));
    // The blow of the middle one kept: what `weaponDamage` has to be times.
    const keep = 1 / median(more((one) => one.shown));
    const says = (list) => [0.1, 0.5, 0.9].map((q) => `${quantile(list, q) >= 0 ? '+' : ''}${Math.round(quantile(list, q))}`).join('/');
    const blows = more((one) => one.shown).map((value) => 100 * (value * keep - 1));
    const moc = own.map((one) => 100 * ((one.after.power / one.today.power) * Math.sqrt(keep) - 1));
    const ratio = (pick) => { const list = own.map((one) => (100 * pick(one.after)) / one.after.gain[one.after.main]); return `${Math.round(median(list))} do ${Math.round(quantile(list, 0.9))}`; };
    const rest = (one) => Math.max(...Object.entries(one.gain).filter(([stat]) => ![one.main, one.second, 'vitality', 'armor'].includes(stat)).map(([, value]) => value));
    const top = own.filter((one) => Object.entries(one.after.gain).every(([stat, value]) => stat === one.after.main || value <= one.after.gain[one.after.main] * 1.001)).length;
    console.log(`${stage}. ${today.classesById[classId].name.padEnd(8)} główna najlepsza u ${few(top)} z ${own.length} | druga ${ratio((one) => one.gain[one.second])}, Witalność ${ratio((one) => one.gain.vitality)}, Pancerz ${ratio((one) => one.gain.armor)}, inne ${ratio(rest)} | cios (co dziesiąty/środkowy/co dziesiąty) ${says(blows)}%, Moc ${says(moc)}% | × ${keep.toFixed(3)}`);
  }
}
