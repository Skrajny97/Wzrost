// The Arena's duels checked (data/settlement.json, arena;
// src/engine/pvp-arena.js): the realistic players of tools/difficulty-sim.mjs,
// every pair of classes (with `--paths all`, of forms) at a few levels, with
// every draw of their gear and several seeds. For how the data have the HP grow
// with the level (balance.json statRule.hpGrowth; or one factor at every level,
// `--growth 2`, or another table, `--growth 75:1,100:1.4`) and each move
// limit: how many moves a duel takes (the
// median and the 10th and 90th percentile; 1495 A wants about 30), how many
// end in a few moves (`krótkie`: at most `--short` moves of both sides
// together), how often the judge ends one (the move limit) and how often
// with a draw, and the winner's share of its HP left on average; then each
// class's (or form's) share of wins against the others. `--gap 10` gives the
// defender that many levels more. Then (1495 A: a character with better
// gear should win nearly always, whatever the classes) how often the side
// with the realistic gear beats one with the `low` gear (a rarity lower),
// either attacking, the pairs of classes (forms) it loses more often than
// it wins, and the five worst.
//
//   node tools/pvp-arena-sim.mjs                              the data's numbers
//   node tools/pvp-arena-sim.mjs --growth 2,3 --moves 60,80   one factor at every level
//   node tools/pvp-arena-sim.mjs --growth 75:1,100:1.4,300:4
//   node tools/pvp-arena-sim.mjs --levels 50,100,200,300,400,500 --seeds 3 --paths all
//
// No form has a strength of its own in duels: the forms are evened out by
// their skills (1495 A tuned them together for duels and the Towers), which
// work alike everywhere.

import { fileURLToPath } from 'node:url';
import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';
import { GEAR_SETS, playerOf } from './difficulty-sim.mjs';

const LEVELS = [50, 100, 200, 300, 400, 500];

// The content with another growth of the HP and other most moves of a fight for
// the run (balance.json statRule and combat).
function contentWith({ growth, maxMoves }) {
  const raw = loadData();
  raw.balance.statRule = { ...raw.balance.statRule, hpGrowth: growth };
  raw.balance.combat = { ...raw.balance.combat, maxActions: maxMoves };
  return engine.buildContent(raw);
}

function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    options[argv[i].slice(2)] = next === undefined || next.startsWith('--') ? true : (i++, next);
  }
  return options;
}

const list = (value, fallback) => (typeof value === 'string' ? value.split(',') : fallback);
const percentile = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
const pct = (value) => `${(value * 100).toFixed(1)}%`.padStart(6);

// The players of a class at a level, one for each draw of the gear, made
// once; `path`: the skill that leads its evolution, null for the main path.
// The content's own cache: a run may try several duel rules.
const cached = new WeakMap();
function playersOf(model, classId, level, content, path = null) {
  if (!cached.has(content)) cached.set(content, new Map());
  const players = cached.get(content);
  const key = `${model}:${classId}:${level}:${path}`;
  if (!players.has(key)) {
    players.set(
      key,
      Array.from({ length: GEAR_SETS }, (_, set) => {
        const { character, equipped } = playerOf(model, classId, level, content, set, path);
        return { character, equipped, name: `${classId}${set}` };
      }),
    );
  }
  return players.get(key);
}

// The sides that fight at a level: each class's main path, and with `paths`
// its other two once the class has evolved (`id`: the evolution's).
function sidesOf(model, level, content, paths) {
  const sides = [];
  for (const cls of content.classes) {
    for (const [index, skill] of content.skills.filter((one) => one.classId === cls.id).entries()) {
      const path = index === 0 ? null : skill.id;
      const [first] = playersOf(model, cls.id, level, content, path);
      if (index > 0 && (!paths || !first.character.evolution)) break;
      sides.push({ classId: cls.id, path, id: first.character.evolution ?? cls.id });
    }
  }
  return sides;
}

// Every duel of one level: each class against each (itself too), each draw
// of the attacker's gear against the next draw of the defender's, `seeds`
// seeds each; with `paths`, each path of each class against each. The
// shares of wins against the other classes, by class (`wins`) and, with
// `paths`, by path (`paths`).
export function measure({ level, gap = 0, seeds, model, paths = false }, content) {
  const sides = sidesOf(model, level, content, paths);
  const moves = [];
  let limits = 0;
  let draws = 0;
  let short = 0;
  let winnerHp = 0;
  let decided = 0;
  const tally = () => ({ won: 0, fought: 0 });
  const wins = Object.fromEntries(content.classes.map((cls) => [cls.id, tally()]));
  const byPath = Object.fromEntries(sides.map((side) => [side.id, tally()]));
  const shortMoves = Number(measure.short ?? 8);
  for (const a of sides) {
    for (const b of sides) {
      const attackers = playersOf(model, a.classId, level, content, a.path);
      const defenders = playersOf(model, b.classId, level + gap, content, b.path);
      // The main paths keep the seeds they always had.
      const pair = a.path || b.path ? `${a.id}:${b.id}` : `${a.classId}:${b.classId}`;
      for (let set = 0; set < GEAR_SETS; set++) {
        for (let seed = 0; seed < seeds; seed++) {
          const duel = engine.arenaDuel({ attacker: attackers[set], defender: defenders[(set + 1) % GEAR_SETS], seed: `${pair}:${level}:${set}:${seed}` }, content, { record: false });
          moves.push(duel.moves);
          if (duel.limit) limits += 1;
          if (duel.result === 'draw') draws += 1;
          else {
            decided += 1;
            winnerHp += duel.result === 'win' ? duel.shares.attacker : duel.shares.defender;
          }
          if (duel.moves <= shortMoves) short += 1;
          if (a.classId !== b.classId && duel.result !== 'draw') {
            const winner = duel.result === 'win' ? a : b;
            for (const [counts, key] of [[wins, 'classId'], [byPath, 'id']]) {
              counts[a[key]].fought += 1;
              counts[b[key]].fought += 1;
              counts[winner[key]].won += 1;
            }
          }
        }
      }
    }
  }
  moves.sort((x, y) => x - y);
  const total = moves.length;
  const shares = (counts) => Object.fromEntries(Object.entries(counts).map(([id, { won, fought }]) => [id, fought ? won / fought : 0]));
  return {
    level,
    total,
    median: percentile(moves, 0.5),
    p10: percentile(moves, 0.1),
    p90: percentile(moves, 0.9),
    short: short / total,
    limits: limits / total,
    draws: draws / total,
    winnerHp: decided ? winnerHp / decided : 0,
    wins: shares(wins),
    ...(paths && { paths: shares(byPath) }),
  };
}

// How often the side with the better gear wins (1495 A): each class (form)
// with the realistic gear against each with the `weak` gear, attacking and
// defending, every draw of the gear and `seeds` seeds each. `share`: of all
// those duels; `below`: the pairs of classes (forms) the better gear loses
// more often than it wins, of `pairs`; `worst`: the five worst pairs.
export function measureEdge({ level, seeds, weak = 'low', paths = false }, content) {
  const sides = sidesOf('realistic', level, content, paths);
  let won = 0;
  let fought = 0;
  /** @type {{ pair: string, share: number }[]} */
  const pairs = [];
  for (const a of sides) {
    for (const b of sides) {
      const strong = playersOf('realistic', a.classId, level, content, a.path);
      const weaker = playersOf(weak, b.classId, level, content, b.path);
      let pairWon = 0;
      let pairFought = 0;
      for (let set = 0; set < GEAR_SETS; set++) {
        for (let seed = 0; seed < seeds; seed++) {
          for (const attacks of [true, false]) {
            const [better, worse] = [strong[set], weaker[(set + 1) % GEAR_SETS]];
            const duel = engine.arenaDuel(
              { attacker: attacks ? better : worse, defender: attacks ? worse : better, seed: `edge:${a.id}:${b.id}:${level}:${set}:${seed}:${attacks}` },
              content,
              { record: false },
            );
            pairFought += 1;
            if (duel.result === (attacks ? 'win' : 'loss')) pairWon += 1;
          }
        }
      }
      won += pairWon;
      fought += pairFought;
      if (a.id !== b.id) pairs.push({ pair: `${a.id} > ${b.id}`, share: pairWon / pairFought });
    }
  }
  pairs.sort((x, y) => x.share - y.share);
  return { level, share: won / fought, below: pairs.filter((one) => one.share < 0.5).length, pairs: pairs.length, worst: pairs.slice(0, 5) };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const { balance, settlement } = loadData();
  const base = { growth: balance.statRule.hpGrowth, maxMoves: balance.combat.maxActions, drawMargin: settlement.arena.duel.drawMargin };
  // The growths tried: one factor each (--growth 2,3), a table (--growth
  // 75:1,100:1.4) or the data's.
  const growths =
    typeof options.growth === 'string'
      ? options.growth.includes(':')
        ? [options.growth.split(',').map((point) => point.split(':').map(Number))]
        : options.growth.split(',').map((factor) => [[1, Number(factor)]])
      : [base.growth];
  const paths = options.paths === 'all';
  const limits = list(options.moves, [String(base.maxMoves)]).map(Number);
  const levels = list(options.levels, LEVELS.map(String)).map(Number);
  const seeds = Number(options.seeds ?? 3);
  const gap = Number(options.gap ?? 0);
  measure.short = Number(options.short ?? 8);
  for (const growth of growths) {
    for (const maxMoves of limits) {
      const content = contentWith({ growth, maxMoves });
      const points = (curve) => curve.map(([level, value]) => (curve.length > 1 ? `${value} (poz. ${level})` : String(value))).join(', ');
      console.log(`\nHP postaci × ${points(growth)}, limit ${maxMoves} ruchów, remis do ${base.drawMargin * 100}% różnicy${gap ? `, obrońca +${gap} poz.` : ''}`);
      for (const level of levels) {
        const r = measure({ level, gap, seeds, model: 'realistic', paths }, content);
        const shares = Object.entries(r.paths ?? r.wins)
          .sort(([, x], [, y]) => y - x)
          .map(([id, share]) => `${id} ${pct(share).trim()}`)
          .join('  ');
        console.log(
          `poz. ${String(level).padStart(3)}: ruchy ${String(r.median).padStart(3)} (${String(r.p10).padStart(3)}–${String(r.p90).padStart(3)})  krótkie ${pct(r.short)}  sędzia ${pct(r.limits)}  remisy ${pct(r.draws)}  HP zwycięzcy ${pct(r.winnerHp)}`,
        );
        console.log(`${''.padEnd(10)}wygrane: ${shares}`);
        const edge = measureEdge({ level, seeds, paths }, content);
        console.log(
          `${''.padEnd(10)}lepszy ekwipunek wygrywa: ${pct(edge.share).trim()}, par przegrywanych częściej niż wygrywanych: ${edge.below} z ${edge.pairs}; najgorsze: ${edge.worst.map((one) => `${one.pair} ${pct(one.share).trim()}`).join(', ')}`,
        );
      }
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
