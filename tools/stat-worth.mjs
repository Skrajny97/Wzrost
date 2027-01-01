// What a tenth of a character's points gives in each statistic, from the
// split the game advises, by the Moc: against the main statistic, and how far
// the advice stands from the best split in tenths between the main one,
// Witalność and the second one of the class. On the live game's characters
// (their level, gear, professions and Rdzeń; their points given by the
// advice), under several tables of what a point gives (stat-worth.json).
// Run by .github/workflows/form-balance.yml (`tool: worth`). Only reads;
// prints medians and shares of groups of at least three characters by class
// and level (the repository is public).
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { arena } from './arena-draft.mjs';
import { loadData } from './validate-data.mjs';
import { playerOf } from './difficulty-sim.mjs';
import * as engine from '../src/engine/index.js';

const FINE = 1000; // the blows as many times bigger, so that no rounding hides a point's worth
const BANDS = [5, 10, 15, 25, 35, 50, 75, 100, 150, 200, 250, 300, 400];
const bandOf = (level) => BANDS.findLastIndex((least) => level >= least);
const DAY = 24 * 3600000;

function build(set) {
  const raw = loadData();
  for (const cls of raw.classes) cls.statDamage = cls.statDamage.map(([level, value]) => [level, value * FINE]);
  for (const [path, value] of Object.entries(set)) {
    const [head, ...rest] = path.split('.');
    const [kind, id] = head.split(':');
    const one = kind === 'form' ? raw.evolutions.evolutions.find((form) => form.id === id) : raw.classes.find((cls) => cls.id === id);
    if (kind === 'rule') raw.balance.statRule[rest[0]] = value;
    else if (kind === 'base') raw.balance.character[rest[0]] = value;
    else if (kind === 'blow') raw.balance.combat.statDamage[rest[0]] = value;
    else if (kind === 'cls') {
      if (rest.length === 1) one[rest[0]] = rest[0] === 'statDamage' ? value.map(([level, points]) => [level, points * FINE]) : value;
      else one[rest[0]][rest[1]] = value;
    } else {
      one.statGives ??= {};
      one.statGives[rest[0]] ??= {};
      if (value === null) delete one.statGives[rest[0]][rest[1]];
      else one.statGives[rest[0]][rest[1]] = value;
    }
  }
  return engine.buildContent(raw);
}
const fine = (equipped) => equipped.map((item) => (item.damage ? { ...item, damage: { min: item.damage.min * FINE, max: item.damage.max * FINE } } : item));

// The statistic the advice gives the most to that the weapon hits with.
const mainOf = (key, advice, content) => {
  const top = Math.max(...Object.values(advice));
  return engine.weaponStatsOf(key, content).find((stat) => advice[stat] === top) ?? Object.keys(advice).find((stat) => stat !== 'vitality' && advice[stat] === top);
};
function judge({ character, equipped }, content) {
  const sum = engine.earnedPoints(character, content);
  const advice = engine.pointSpreadOf(character, content);
  const key = engine.gearKey(character.classId, character.evolution, content);
  const as = engine.statAsOf(key, content);
  const spread = (parts) => ({ ...character, points: Object.fromEntries(content.statIds.map((stat) => [stat, Math.round((sum * (parts[stat] ?? 0)) / 10)])) });
  const values = (parts) => engine.combatValues(spread(parts), equipped, content);
  const moc = (parts) => Math.log(engine.exactPower(values(parts), content));
  const main = mainOf(key, advice, content);
  const second = Object.keys(advice).find((stat) => stat !== main && stat !== 'vitality');
  const base = moc(advice);
  const more = (stat) => ({ ...advice, [stat]: (advice[stat] ?? 0) + 0.5 });
  const worth = Object.fromEntries(content.statIds.filter((stat) => !as[stat]).map((stat) => [stat, (moc(more(stat)) - base) * 2]));
  let best = -Infinity;
  let at = null;
  for (let a = 0; a <= 10; a++) for (let b = 0; a + b <= 10; b++) { const found = moc({ [main]: a, vitality: b, [second]: 10 - a - b }); if (found > best) [best, at] = [found, [a, b, 10 - a - b]]; }
  const side = Object.entries(worth).filter(([stat]) => ![main, second, 'vitality'].includes(stat)).sort((a, b) => b[1] - a[1]);
  const now = values(advice);
  const blow = (stat) => values(more(stat)).damage / now.damage - 1;
  const { totals } = engine.computeStats(spread(advice), equipped, content);
  const bare = engine.computeStats({ ...character, points: {} }, equipped, content).totals;
  return { sum, main: worth[main], vitality: worth.vitality / worth[main], second: worth[second] / worth.vitality, side: side[0][1] / worth[main], sides: Object.fromEntries(side.map(([stat, value]) => [stat, value / worth[main]])), loss: best - base, at, all: moc({ vitality: 10 }) - base, five: moc({ [main]: 5, vitality: 5 }) - base, wiser: blow('wisdom') / Math.max(1e-9, blow(main)), hp: now.maxHp, attack: now.damage / FINE * (1 + now.crit * now.critPower) * now.speed, stats: { main: bare[main], vitality: bare.vitality, second: bare[second], other: Object.entries(bare).filter(([stat]) => ![main, second, 'vitality'].includes(stat)).reduce((all, [, value]) => all + value, 0) / 5 }, power: Math.exp(base), total: totals[main] };
}
// The characters as averages of three or more of them alike (one class, one
// stage, near in level and in gear), for trying tables of numbers away from
// the database: their stats by the part they play, their armour and weapon.
function proxies(people, content) {
  const stageOf = (id) => { let stage = 0; for (let form = id ? content.evolutionsById[id] : null; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1; return stage; };
  const groups = new Map();
  for (const { character, equipped } of people) {
    if ((character.evolution && !content.evolutionsById[character.evolution]) || !equipped.some((item) => item.damage)) continue;
    const key = engine.gearKey(character.classId, character.evolution, content);
    const advice = engine.pointSpreadOf(character, content);
    const main = mainOf(key, advice, content);
    const second = Object.keys(advice).find((stat) => stat !== main && stat !== 'vitality');
    const as = engine.statAsOf(key, content);
    const { totals, bonuses } = engine.computeStats({ ...character, points: {}, core: null }, equipped, content);
    const others = content.statIds.filter((stat) => ![main, second, 'vitality'].includes(stat) && !as[stat]);
    const weapon = engine.upgradedItem(equipped.find((item) => item.damage), content).damage;
    const one = { level: character.level, classLevel: character.classLevel, sum: engine.earnedPoints(character, content), main: totals[main], vitality: totals.vitality, second: totals[second], other: others.reduce((all, stat) => all + totals[stat], 0) / others.length, armor: bonuses.armor, resist: bonuses.magicResist, weapon: (weapon.min + weapon.max) / 2 };
    const stage = stageOf(character.evolution);
    const at = `${character.classId}|${stage}|${stage === 0 ? BANDS[bandOf(character.level)] : ''}`;
    groups.set(at, [...(groups.get(at) ?? []), one]);
  }
  for (const [at, list] of groups) {
    if (list.length < 3) continue;
    list.sort((a, b) => a.main / a.level - b.main / b.level);
    const parts = Math.max(1, Math.floor(list.length / 4));
    for (let part = 0; part < parts; part++) {
      const these = list.slice(Math.floor((part * list.length) / parts), Math.floor(((part + 1) * list.length) / parts));
      if (these.length < 3) continue;
      const [classId, stage] = at.split('|');
      console.log(`PX ${JSON.stringify({ classId, stage: Number(stage), n: these.length, ...Object.fromEntries(Object.keys(these[0]).map((key) => [key, Math.round(these.reduce((all, one) => all + one[key], 0) / these.length)])) })}`);
    }
  }
}
// What the new rules change at once for a character with the points it has
// now, against the live game's rules (main, in a copy beside): its speed, HP
// and the strength of its blows. Points the game gives out by itself go out
// anew by the advice, as the server does it (engineCharacter).
async function changes(people, content) {
  execSync('git fetch --quiet --depth 1 origin main && git worktree add --quiet --detach /tmp/live FETCH_HEAD && ln -s "$PWD/node_modules" /tmp/live/node_modules', { stdio: 'ignore' });
  const live = await import('/tmp/live/src/engine/index.js');
  const { loadData: liveData } = await import('/tmp/live/tools/validate-data.mjs');
  const old = live.buildContent(liveData());
  const groups = new Map();
  for (const { character, equipped } of people) {
    if (character.evolution && !content.evolutionsById[character.evolution]) continue;
    const { gives: chosen, anew, ...own } = character;
    // Who has not given the points anew yet counts with all of them spread
    // by the class, under either rules.
    const gives = anew ? chosen : 'not yet';
    if (!anew) own.points = {};
    const now = { ...own };
    if (!anew || chosen === 'game') own.points = live.freePoints(own, old) > 0 ? live.autoDistribute(own, old) : own.points;
    if (!anew) now.points = engine.autoDistribute(now, content);
    // Who holds the game's old advice gets the new one with the release, also
    // when the points were given by hand (the coordinator, 24.12.2026).
    const moved = Boolean(anew) && engine.spreadBefore(now, content);
    if (moved) now.points = {};
    if ((moved || gives === 'game') && engine.freePoints(now, content) > 0) now.points = engine.autoDistribute(now, content);
    const kept = Boolean(anew) && !moved && chosen !== 'game';
    const values = (one, with_, game) => with_.combatValues(one, equipped, game);
    // By the game's advice: all the points given anew.
    const best = { ...now, points: {} };
    best.points = engine.autoDistribute(best, content);
    const [was, is, by] = [values(own, live, old), values(now, engine, content), values(best, engine, content)];
    const crit = (one) => 1 + one.crit * (one.critPower ?? 0.5);
    const blow = (one) => one.damage * crit(one) * one.speed;
    const stage = (() => { let at = 0; for (let form = own.evolution ? content.evolutionsById[own.evolution] : null; form; form = form.from ? content.evolutionsById[form.from] : null) at += 1; return at; })();
    const all = Math.max(1, Object.values(own.points).reduce((sum, one) => sum + one, 0));
    const worn = engine.computeStats({ ...now, points: {} }, equipped, content).totals;
    const all0 = Math.max(1, Object.values(worn).reduce((sum, one) => sum + one, 0));
    const found = { gear: Object.fromEntries(content.statIds.map((stat) => [stat, (worn[stat] ?? 0) / all0])), moved, kept, hp: is.maxHp / was.maxHp - 1, blow: blow(is) / blow(was) - 1, speed: is.speed / was.speed - 1, damage: is.damage / was.damage - 1, crit: crit(is) / crit(was) - 1, armor: (1 - was.reduction) / (1 - is.reduction) - 1, magic: (1 - was.magicResist) / (1 - is.magicResist) - 1, bestHp: by.maxHp / was.maxHp - 1, bestBlow: blow(by) / blow(was) - 1, bestSpeed: by.speed / was.speed - 1, points: Object.fromEntries(content.statIds.map((stat) => [stat, (own.points[stat] ?? 0) / all])), level: own.level };
    const band = own.level < 25 ? 'poniżej 25' : stage === 0 ? '25+' : stage;
    for (const key of ['razem', `razem|etap ${stage}`, ...(kept ? [`razem|etap ${stage}, własny podział`, `${own.classId}|etap ${stage}, własny podział`] : [`razem|etap ${stage}, podział gry`]), ...(stage > 3 ? [`${own.classId}|etapy 4-5`] : []), own.classId, `${own.classId}|${band}`, ...(kept ? [`${own.classId}|własny podział`, 'razem|własny podział'] : moved ? [`${own.classId}|przeniesieni`, 'razem|przeniesieni'] : []), ...(own.evolution ? [`${own.evolution}`] : [])]) groups.set(key, [...(groups.get(key) ?? []), found]);
  }
  for (const [key, list] of groups) {
    if (list.length < 3) continue;
    const share = (test) => { const count = list.filter(test).length; return count > 0 && count < 3 ? 'under 3' : count; };
    const mid = (pick) => round(middle(list.map(pick)), 3);
    const loses = (one) => one.hp < -0.05 || one.blow < -0.05;
    const losers = list.filter(loses);
    const mean = (these, pick) => round(these.reduce((sum, one) => sum + pick(one), 0) / these.length, 2);
    console.log(`CH ${JSON.stringify({ group: key, n: list.length, hp: mid((one) => one.hp), blow: mid((one) => one.blow), speed: mid((one) => one.speed), damage: mid((one) => one.damage), crit: mid((one) => one.crit), armor: mid((one) => one.armor), magic: mid((one) => one.magic), best: [mid((one) => one.bestHp), mid((one) => one.bestBlow), mid((one) => one.bestSpeed)], loses: share(loses), losesHp: share((one) => one.hp < -0.05), losesBlow: share((one) => one.blow < -0.05), slower: share((one) => one.speed < -0.03), shownBlow: share((one) => one.damage < -0.03), shownHp: share((one) => one.hp < -0.03), shownEither: share((one) => one.damage < -0.03 || one.hp < -0.03), lowestBlow: round([...list].sort((a, b) => a.damage - b.damage).slice(0, 3).reduce((sum, one) => sum + one.damage, 0) / 3, 3), lowestHp: round([...list].sort((a, b) => a.hp - b.hp).slice(0, 3).reduce((sum, one) => sum + one.hp, 0) / 3, 3), still: share((one) => loses(one) && (one.bestHp < -0.02 || one.bestBlow < -0.02)), ...(losers.length >= 3 && { lost: ['hp', 'blow', 'speed', 'damage', 'crit'].map((key) => mean(losers, (one) => one[key])), gear: Object.fromEntries(content.statIds.map((stat) => [stat, mean(losers, (one) => one.gear[stat])])), gearOthers: list.length - losers.length >= 3 ? Object.fromEntries(content.statIds.map((stat) => [stat, mean(list.filter((one) => !loses(one)), (one) => one.gear[stat])])) : undefined, points: Object.fromEntries(content.statIds.map((stat) => [stat, mean(losers, (one) => one.points[stat])]).filter(([, value]) => value >= 0.03)) }), ...(list.length - losers.length >= 3 && { others: Object.fromEntries(content.statIds.map((stat) => [stat, mean(list.filter((one) => !loses(one)), (one) => one.points[stat])]).filter(([, value]) => value >= 0.03)) }) })}`);
  }
}
const middle = (values, part = 0.5) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(part * values.length))];
const round = (value, digits = 2) => Number(value.toFixed(digits));

async function main() {
  const { sets, proxies: asked, changes: compared } = JSON.parse(readFileSync(new URL('./stat-worth.json', import.meta.url), 'utf8'));
  const people = process.env.FAKE === '1'
    ? [6, 12, 20, 30, 42, 60, 85, 120, 215, 310].flatMap((level) => ['warrior', 'archer', 'mage', 'cleric', 'shadow'].flatMap((id) => [0, 1, 2].map((set) => playerOf('realistic', id, level, engine.buildContent(loadData()), set))))
    : await arena(`SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin, c.skills, c.evolution, c.professions, c.core, c.prefs
     FROM characters c WHERE c.role = 'player' AND c.level >= 5 AND c.seen_at > ?`, [Date.now() - 21 * DAY]);
  console.log(`=== statystyki, postaci ${people.length}`);
  if (asked) proxies(people, engine.buildContent(loadData()));
  if (compared) await changes(people, engine.buildContent(loadData()));
  for (const { name, set } of sets) {
    const content = build(set);
    const groups = new Map();
    for (const { character, equipped } of people) {
      if (character.evolution && !content.evolutionsById[character.evolution]) continue;
      if (!equipped.some((item) => item.damage)) continue;
      const found = judge({ character: { ...character, simple: false }, equipped: fine(equipped) }, content);
      const key = `${character.classId}|${BANDS[bandOf(character.level)]}`;
      groups.set(key, [...(groups.get(key) ?? []), found]);
    }
    for (const [key, list] of groups) {
      if (list.length < 3) continue;
      const m = (pick, part) => round(middle(list.map(pick), part), 3);
      const wide = (pick) => [m(pick, 0.1), m(pick), m(pick, 0.9)];
      console.log(`WO ${JSON.stringify({ set: name, group: key, n: list.length, main: wide((one) => one.main), vitality: wide((one) => one.vitality), second: wide((one) => one.second), side: wide((one) => one.side), sides: Object.fromEntries(Object.keys(list[0].sides).map((stat) => [stat, m((one) => one.sides[stat] ?? 0)])), loss: wide((one) => one.loss), over: round(list.filter((one) => one.loss > 0.02).length / list.length), best: [0, 1, 2].map((place) => m((one) => one.at[place])), all: m((one) => one.all, 0.9), wiser: m((one) => one.wiser, 0.9), hp: m((one) => one.hp), attack: m((one) => one.attack), power: m((one) => one.power), sum: m((one) => one.sum), stats: ['main', 'vitality', 'second', 'other'].map((kind) => m((one) => one.stats[kind])) })}`);
    }
  }
}
main().catch((error) => {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 4).join(', ')}`);
  process.exit(1);
});
