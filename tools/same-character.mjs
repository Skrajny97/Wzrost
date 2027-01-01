// The same character after a change of the balance against itself from before
// it: how much stronger a fight finds it, beside how much stronger its own
// numbers say it is (the Moc without the forms' strengths). Where the two go
// together, the forms' strengths in data/form-power.json are as true as they
// were, and a new measure of them (tools/form-power.mjs, whose yardstick is a
// copy without skills) would only move everybody's Moc by its own noise:
// 1.01.2027 it took 3% off the second and the third evolution, while the same
// characters stood 1 to 2% stronger in duels, as their numbers said.
//
// The usual characters of the live game (tools/usual-characters.mjs: those of
// 23.12.2026, past the third evolution the line of 1.01.2027 drawn on), a
// little poorer and a little richer, as every form of a stage. How many times
// stronger, in damage and in HP, the older one has to be to win half of the
// duels, by the whole of its chances at seven strengths.
//
//   git worktree add ../before <commit before the change>
//   (its node_modules: a link to this folder's)
//   node tools/same-character.mjs ../before [stage]

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import * as engine from '../src/engine/index.js';
import { evolvedSkills } from './evolution-sim.mjs';
import { linesOf, playerAs } from './form-power.mjs';
import { loadData } from './validate-data.mjs';

const [folder, only] = process.argv.slice(2);
if (!folder) {
  console.log('node tools/same-character.mjs <folder of the game before the change> [stage]');
  process.exit(1);
}
const from = (path) => import(pathToFileURL(resolve(folder, path)).href);
const before = { engine: await from('src/engine/index.js'), loadData: (await from('tools/validate-data.mjs')).loadData };
const content = engine.buildContent(loadData());
const old = before.engine.buildContent(before.loadData());

const LEVELS = [[30], [62], [128], [235], [330], [430]];
const DUELS = 30;
const STRENGTHS = [0.88, 0.92, 0.96, 1, 1.04, 1.08, 1.12];
const mean = (values) => Math.exp(values.reduce((sum, one) => sum + Math.log(one), 0) / values.length);
const share = (value) => `${value >= 1 ? '+' : ''}${(100 * (value - 1)).toFixed(1)}%`;

// One and the same character, in either game with the skills its form has there.
const duelist = (player, game, rules, id, side) => {
  const { character } = player;
  const form = rules.evolutionsById[character.evolution];
  return game.duelist({ ...player, character: form ? { ...character, skills: evolvedSkills(form, character.classLevel, rules) } : character }, id, side, rules);
};
// The Moc without the forms' strengths, by the same weights in both games.
const numbers = (player, game, rules) =>
  game.exactPower({ ...game.combatValues(player.character, game.powerGear(player.equipped, rules), rules), form: 1 }, { ...rules, plainShare: old.plainShare, formCalls: old.formCalls });

function timesStronger(player, seed) {
  const own = (id, side) => duelist(player, engine, content, id, side);
  const older = (id, side, times) => {
    const unit = duelist(player, before.engine, old, id, side);
    return { ...unit, damageScale: unit.damageScale * times, maxHp: Math.round(unit.maxHp * times), hp: Math.round(unit.maxHp * times) };
  };
  const won = STRENGTHS.map((times) => {
    let sum = 0;
    for (let i = 0; i < DUELS; i++) {
      const first = i % 2 === 0;
      const ally = first ? own('a0', 'ally') : older('a0', 'ally', times);
      const enemy = first ? older('e0', 'enemy', times) : own('e0', 'enemy');
      const fight = engine.simulateFight({ allies: [ally], enemies: [enemy], rng: engine.createRng(`same:${seed}:${i}`), content, maxActions: content.balance.combat.attackMoves });
      const ahead = fight.won === null ? 0.5 : fight.won ? 1 : 0;
      sum += first ? ahead : 1 - ahead;
    }
    return sum / DUELS;
  });
  // Where the line of its chances crosses the half.
  let best = { off: Infinity, at: 1 };
  for (let at = 0.8; at <= 1.25; at += 0.0025) {
    for (const steep of [10, 20, 40]) {
      const off = STRENGTHS.reduce((sum, times, index) => sum + (won[index] - 1 / (1 + Math.exp(-steep * Math.log(at / times)))) ** 2, 0);
      if (off < best.off) best = { off, at };
    }
  }
  return best.at;
}

const stages = only === undefined ? LEVELS.map((_, index) => index) : [Number(only)];
for (const stage of stages) {
  const all = [];
  for (const line of linesOf(content).filter((one) => one.stage === stage)) {
    const players = LEVELS[stage].flatMap((level) => [0, 1].map((set) => playerAs(line, level, set, content)));
    const real = mean(players.map((player, index) => timesStronger(player, `${line.id}:${index}`)));
    const told = mean(players.map((player) => numbers(player, engine, content) / numbers(player, before.engine, old)));
    all.push([real, told]);
    console.log(`${stage} ${line.name.padEnd(20)} w walce ${share(real).padStart(6)}   według liczb ${share(told).padStart(6)}`);
  }
  console.log(`  razem: w walce ${share(mean(all.map(([real]) => real)))}, według liczb ${share(mean(all.map(([, told]) => told)))}`);
}
