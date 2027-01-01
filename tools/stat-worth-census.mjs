// What a point of each statistic is worth to the live characters as they are (DECISIONS.md, „Główna
// statystyka ma dawać najwięcej”; the author, 1.01.2027: „Przecież główna statystyka klasy powinna
// dawać najwięcej”, „jak ktoś jest dpsem to powinien sie skupiac na obrazeniach”). For each who fought
// on the Arena in the last two weeks: an affix of the size it wears, of each statistic in turn, and
// how much stronger it makes its Moc; what its blow and its HP are made of. With `--proposal <module>`
// (its `VARIANTS`: a name and what it changes in the game's data) the same by the new numbers, and what
// every character would see change: its blow, its HP, its chance of a critical, its Moc. The repository
// is public: only classes, forms, counts, shares and medians of groups of at least three. Run by
// .github/workflows/evening-census.yml (what=stats).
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
if (process.argv.includes('--model')) {
  // The characters in a few numbers a class, to draw made-up ones like them elsewhere: each statistic's
  // logarithm by the level's, straight from the 50th level on, and how the rest spreads and goes
  // together. Of a class as a whole, never of a character.
  const PARTS = [
    ['główna', (one) => one.today.totals[one.today.main]],
    ['Witalność', (one) => one.today.totals.vitality],
    ['druga', (one) => one.today.totals[one.today.second]],
    ['inne', (one) => { const { totals, main, second } = one.today; const rest = today.statIds.filter((stat) => ![main, second, 'vitality'].includes(stat)).map((stat) => totals[stat] ?? 0).filter((value) => value > 0); return rest.reduce((sum, value) => sum + value, 0) / Math.max(1, rest.length); }],
    ['broń', (one) => one.today.weapon],
    ['pancerz', (one) => engine.playerCombatant({ ...one.fighter, name: 'x' }, today).armor],
    ['odporność', (one) => engine.playerCombatant({ ...one.fighter, name: 'x' }, today).magicResist],
    ['afiks', (one) => one.today.points],
  ];
  console.log('\n--- opis klas (od 50. poziomu): ln(statystyka) = a + b·ln(poziom/100), odchylenie, wspólne zmiany');
  for (const classId of CLASSES) {
    const own = all.filter((one) => one.classId === classId && one.fighter.character.level >= 50);
    if (own.length < 10) continue;
    const x = own.map((one) => Math.log(one.fighter.character.level / 100));
    const mx = x.reduce((sum, value) => sum + value, 0) / x.length;
    const rests = [];
    const line = PARTS.map(([name, pick]) => {
      const y = own.map((one) => Math.log(Math.max(1, pick(one))));
      const my = y.reduce((sum, value) => sum + value, 0) / y.length;
      const b = x.reduce((sum, value, i) => sum + (value - mx) * (y[i] - my), 0) / x.reduce((sum, value) => sum + (value - mx) ** 2, 0);
      const rest = y.map((value, i) => value - my - b * (x[i] - mx));
      rests.push(rest);
      return [name, +(my - b * mx).toFixed(3), +b.toFixed(3), +Math.sqrt(rest.reduce((sum, value) => sum + value * value, 0) / rest.length).toFixed(3)];
    });
    const together = rests.map((one) => rests.map((two) => +(one.reduce((sum, value, i) => sum + value * two[i], 0) / Math.sqrt(one.reduce((sum, value) => sum + value * value, 0) * two.reduce((sum, value) => sum + value * value, 0))).toFixed(2)));
    console.log(`MODEL ${JSON.stringify({ classId, of: own.length, line, together })}`);
    // How a line of forms (from one first form) differs from its class: the mean of the same logarithms'
    // rests, so that a form is weighed on the characters that play it.
    const firstOf = (form) => { let one = today.evolutionsById[form]; while (one?.from) one = today.evolutionsById[one.from]; return one?.id ?? null; };
    for (const first of today.evolutions.filter((form) => form.classId === classId && !form.from)) {
      const at = own.map((one, i) => i).filter((i) => own[i].form && firstOf(own[i].form) === first.id);
      for (const [name, part] of [['', at], [' od 2. ewolucji', at.filter((i) => own[i].stage >= 2)]]) if (part.length >= 3) console.log(`LINIA ${JSON.stringify({ first: first.id, part: name.trim(), of: part.length, rests: Object.fromEntries(PARTS.map(([part_], p) => [part_, +(part.reduce((sum, i) => sum + rests[p][i], 0) / part.length).toFixed(3)])) })}`);
    }
  }
  console.log(`POZIOMY ${JSON.stringify([...Map.groupBy(all.filter((one) => one.fighter.character.level >= 50), (one) => Math.floor(one.fighter.character.level / 25) * 25)].sort((a, b) => a[0] - b[0]).map(([level, own]) => [level, own.length < 3 ? '<3' : own.length]))}`);
  process.exit(0);
}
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
  const tops = (own, which, skip = null) => own.filter((one) => Object.entries(one[which].gain).every(([stat, value]) => stat === one[which].main || stat === skip || value <= one[which].gain[one[which].main] * 1.001)).length;
  const signed = (value) => `${Math.round(value) > 0 ? '+' : ''}${Math.round(value)}`;
  // Of ten: the one that loses most but one, the middle one, the one that gains most but one.
  const spread = (list) => (list.length >= 8 ? [0.1, 0.5, 0.9] : [0.5]).map((q) => signed(quantile(list, q))).join('/');
  const more = (own, pick) => own.map((one) => 100 * (pick(one.after) / pick(one.today) - 1));
  const rest = (one) => Math.max(...Object.entries(one.gain).filter(([stat]) => ![one.main, one.second, 'vitality', 'armor'].includes(stat)).map(([, value]) => value));
  const ratio = (own, pick) => { const list = own.map((one) => (100 * pick(one.after)) / one.after.gain[one.after.main]); return `${Math.round(median(list))}${own.length >= 8 ? ` do ${Math.round(quantile(list, 0.9))}` : ''}`; };
  const line = (title, own) => console.log(`${title} główna najlepsza ze statystyk u ${few(tops(own, 'after', 'armor'))} z ${own.length} (dziś ${few(tops(own, 'today', 'armor'))}), z Pancerzem u ${few(tops(own, 'after'))} (dziś ${few(tops(own, 'today'))}) | druga ${ratio(own, (one) => one.gain[one.second])}, Witalność ${ratio(own, (one) => one.gain.vitality)}, Pancerz ${ratio(own, (one) => one.gain.armor)}, inne ${ratio(own, rest)} | cios ${spread(more(own, (one) => one.shown))}, HP ${spread(more(own, (one) => one.hp))}, krytyk ${spread(own.map((one) => 100 * (one.after.now.crit - one.today.now.crit)))}, szybkość ${spread(more(own, (one) => one.now.speed))}, Moc ${spread(more(own, (one) => one.power))}`);
  for (const stage of [0, 1, 2, 3, 4, 5]) for (const classId of CLASSES) {
    const own = all.filter((one) => one.stage === stage && one.classId === classId);
    if (own.length >= 3) line(`${stage}. ${today.classesById[classId].name.padEnd(8)}`, own);
  }
  console.log('--- po formach');
  for (const form of today.evolutions) { const own = all.filter((one) => one.form === form.id); if (own.length >= 3) line(`${form.stage ?? 1}. ${form.name}`, own); }
  for (const stage of [1, 2, 3]) line(`== ${stage}. ewolucja razem:`, all.filter((one) => one.stage === stage));
}
