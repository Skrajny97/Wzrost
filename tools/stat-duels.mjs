// What each statistic is worth in duels, for every line at every stage (the
// author, 24.12.2026: „Ale to nie będzie teraz tak, że wszystkim się bedzie
// oplacalo ładować w intelekt skoro wzmacnia umiejętności...?”): a character
// with the game's advice against the fifteen lines of its stage, and the same
// character with a part of its points moved.
//
// The rivals are made as strong as it first (in damage and in HP), so that
// each fight is an even one and a small change tells. Every duel gives both a
// speed of their own, up to a tenth off, as their gear does: between two of
// the very same speed a hair of it decides, and there the points of any
// statistic with speed say nothing (a Truciciel against its own twin wins 82
// of 100 with no points in its second statistic at all, and half of them once
// the two differ a little). So never against its own twin either.
//
// The answer is in hundredths of strength, as many as the damage and the HP
// together would have to grow for the same: one of them is about four or five
// more duels won in a hundred of even ones.
//
//   node tools/stat-duels.mjs                  every line, from the class's three on
//   STAGE=4 node tools/stat-duels.mjs          those of one stage
//   FORM=immortal,titan node tools/stat-duels.mjs
//   SEEDS=20 node tools/stat-duels.mjs         more duels of each question (8)

import { fileURLToPath } from 'node:url';

import * as engine from '../src/engine/index.js';
import { linesOf, playerAs } from './form-power.mjs';
import { loadData } from './validate-data.mjs';

// The character levels of each stage: the live game's usual characters up to
// the third evolution, then the realistic players (playerAs).
const LEVELS = [[30, 40], [62], [128], [235], [300, 330, 360], [390, 420, 450]];
// How far the speeds may lie from the character's own.
const APART = 0.1;
const TENTHS = 10;

// The statistics of a line by their part: `main`, `second` (by the advice)
// and the `sides`, all the others that count on their own.
export function partsOf(player, content) {
  const { character } = player;
  const advice = engine.pointSpreadOf(character, content);
  const key = engine.gearKey(character.classId, character.evolution, content);
  const hits = engine.weaponStatsOf(key, content);
  const as = engine.statAsOf(key, content);
  const main = hits.find((stat) => advice[stat]) ?? hits[0];
  const second = Object.keys(advice).find((stat) => stat !== main && stat !== 'vitality');
  return { advice, main, second, sides: content.statIds.filter((stat) => ![main, second, 'vitality'].includes(stat) && !hits.includes(stat) && !as[stat]) };
}

const withPoints = (player, parts, sum, content) => ({
  ...player,
  character: { ...player.character, points: Object.fromEntries(content.statIds.map((stat) => [stat, Math.round((sum * (parts[stat] ?? 0)) / TENTHS)])) },
});

// What moving the points of a line changes, in hundredths of strength against
// the advice: `none`, the second statistic's part given nowhere; `instead`,
// that part in each side statistic; `fromMain`, a tenth of all the points
// taken from the main one, to each side statistic.
export function statDuels(line, content, { levels = LEVELS[line.stage], seeds = 8, fromMain = true, salt = '' } = {}) {
  const { maxMoves, drawMargin } = engine.arenaRules(content).duel;
  const rules = engine.duelRules(content);
  const lines = linesOf(content).filter(({ stage, id }) => stage === line.stage && id !== line.id);
  const won = {};
  let [steep, asked] = [0, 0];
  let parts = null;
  for (const [index, level] of levels.entries()) {
    const set = index % 2;
    const player = playerAs(line, level, set, content);
    if (!player) continue;
    parts = partsOf(player, content);
    const { advice, main, second, sides } = parts;
    const sum = engine.earnedPoints(player.character, content);
    const tempo = engine.duelTempo(level, level, content);
    const units = (one) => ({ ally: engine.duelist(one, 'a0', 'ally', tempo, content), enemy: engine.duelist(one, 'e0', 'enemy', tempo, content) });
    const spreads = { advice, none: { ...advice, [second]: 0 } };
    for (const stat of sides) {
      spreads[`instead ${stat}`] = { ...advice, [second]: 0, [stat]: advice[second] };
      if (fromMain) spreads[`fromMain ${stat}`] = { ...advice, [main]: advice[main] - 1, [stat]: 1 };
    }
    const mine = Object.fromEntries(Object.entries(spreads).map(([name, spread]) => [name, units(withPoints(player, spread, sum, content))]));
    for (const other of lines) {
      const rival = playerAs(other, level, set, content);
      if (!rival) continue;
      const foe = units({ ...rival, character: { ...rival.character, points: engine.autoDistribute({ ...rival.character, points: {} }, content) } });
      const times = (unit, by) => ({ ...unit, damageScale: unit.damageScale * by, maxHp: Math.round(unit.maxHp * by), hp: Math.round(unit.maxHp * by) });
      const paced = (unit, seed) => ({ ...unit, speed: unit.speed * (1 + APART * (2 * engine.createRng(seed).next() - 1)) });
      const share = (name, by, tag) => {
        let all = 0;
        for (let i = 0; i < seeds; i++) {
          for (const first of [true, false]) {
            const seed = `${salt}${tag}:${line.id}:${other.id}:${level}:${i}:${first}`;
            const [ally, enemy] = first
              ? [paced(mine[name].ally, `${seed}:mine`), paced(times(foe.enemy, by), `${seed}:foe`)]
              : [paced(times(foe.ally, by), `${seed}:foe`), paced(mine[name].enemy, `${seed}:mine`)];
            const fight = engine.simulateFight({ allies: [ally], enemies: [enemy], rng: engine.createRng(seed), content, record: false, maxActions: maxMoves, duel: rules });
            const ahead = fight.won === null ? engine.judgeShare(fight, [ally]) - engine.judgeShare(fight, [enemy]) : fight.won ? 1 : -1;
            const result = Math.abs(ahead) <= drawMargin ? 0.5 : ahead > 0 ? 1 : 0;
            all += first ? result : 1 - result;
          }
        }
        return all / (2 * seeds);
      };
      let [low, high] = [0.25, 4];
      while (high / low > 1.03) {
        const half = Math.sqrt(low * high);
        if (share('advice', half, 'find') >= 0.5) low = half;
        else high = half;
      }
      const even = Math.sqrt(low * high);
      for (const name of Object.keys(mine)) won[name] = (won[name] ?? 0) + share(name, even, 'ask');
      steep += (share('advice', even / 1.05, 'ask') - share('advice', even * 1.05, 'ask')) / (200 * Math.log(1.05));
      asked += 1;
    }
  }
  if (asked === 0) return null;
  const against = (name) => (won[name] - won.advice) / steep;
  const each = (kind) => Object.fromEntries(parts.sides.filter((stat) => won[`${kind} ${stat}`] !== undefined).map((stat) => [stat, against(`${kind} ${stat}`)]));
  return { ...parts, none: against('none'), instead: each('instead'), fromMain: each('fromMain'), perHundredth: (100 * steep) / asked };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const content = engine.buildContent(loadData());
  const only = process.env.FORM?.split(',');
  const names = Object.fromEntries(content.stats.map((stat) => [stat.id, stat.name]));
  console.log('druga statystyka klasy i poboczne w jej miejscu: ile siły daje piąta część punktów; dalej: dziesiąta część punktów przeniesiona z głównej');
  for (const line of linesOf(content)) {
    if (process.env.STAGE !== undefined && line.stage !== Number(process.env.STAGE)) continue;
    if (only && !only.includes(line.id)) continue;
    const found = statDuels(line, content, { seeds: Number(process.env.SEEDS ?? 8) });
    if (!found) continue;
    const listed = (values, base = 0) => Object.entries(values).sort((a, b) => b[1] - a[1]).map(([stat, value]) => `${names[stat]} ${(value - base).toFixed(1)}`).join(', ');
    const best = Math.max(...Object.values(found.instead));
    console.log(`${line.stage} ${line.name.padEnd(22)} ${names[found.second]} ${(-found.none).toFixed(1)}% | ${listed(found.instead, found.none)} | z głównej: ${listed(found.fromMain)}${best > 0.5 ? '  <<<' : ''}`);
  }
}
