// Najazdy (src/engine/invasions.js; DECISIONS.md, „Najazdy”): whether its
// last fight is fair, and what a month of it brings.
//
//   node tools/invasions-sim.mjs fights 60,120,200,300 40    levels, explorers at each
//   node tools/invasions-sim.mjs fit 60,120 40               the strengths' formula against trial fights
//   node tools/invasions-sim.mjs season '{"open":0.4}'       a month among as many players as the game has
//
// `fights`: at each level explorers of every class and path
// (difficulty-sim.mjs: a tenth casual, three tenths low, the rest realistic,
// from level 100 on 15% of the strongest), each at the end of real
// explorations of 1 to 8 hours that went as planned, alone, with one and two
// companions and with one and two echoes of a Przymierze, with the potions
// left; against Najeźdźcy of every class and path at levels up to
// target.levelShare apart, drawn at random, those too strong and too weak
// for it left out (invasionReach), each with the penalty or the strengthening
// its trial fights find (invasionTrials). A row a side: how often the defence
// wins, against anyone, against one of about its own strength, and against a
// clearly stronger one.
//
// `fit`: the same fights with penalties drawn at random, and what the chance
// hangs on: the strengths' ratio with the levels' HP in it (levelStrength),
// the levels' and the penalty (strength.even, steep and levels in
// data/invasions.json come from it).
//
// `season`: by the formulas alone, no fights: the players active in a week by
// the game's census (sums only, 21.12.2026) and the Moc its characters of a
// level usually have (usual-characters.mjs, 23.12.2026), each a few times a
// day at the game; how many targets a look at the list shows, how many
// invasions come in a day of play, what a week brings, also to the weakest
// quarter, and in how many weeks each reward is bought.

import { fileURLToPath } from 'node:url';
import * as engine from '../src/engine/index.js';
import * as invasions from '../src/engine/invasions.js';
import { loadData } from './validate-data.mjs';
import { bestPlayerOf, companionsOf, newestArea, playerOf, realisticPlan, roadKit, withArea } from './difficulty-sim.mjs';

export const SIDES = [
  { kind: 'companions', count: 0, name: 'alone' },
  { kind: 'companions', count: 1, name: '1 companion' },
  { kind: 'companions', count: 2, name: '2 companions' },
  { kind: 'echoes', count: 1, name: '1 echo' },
  { kind: 'echoes', count: 2, name: '2 echoes' },
];
const average = (list) => (list.length > 0 ? list.reduce((sum, one) => sum + one, 0) / list.length : NaN);
const percent = (list) => (list.length > 0 ? `${Math.round(100 * average(list))}% (${list.length})` : '–');

// A player of a level, the `index`-th: its class and path in turn.
function person(level, index, model, rng, content) {
  const cls = content.classes[index % content.classes.length];
  const paths = content.skills.filter((skill) => skill.classId === cls.id).slice(0, 3);
  const path = level >= 45 ? paths[Math.floor(index / content.classes.length) % paths.length].id : null;
  const made = model === 'best' ? bestPlayerOf(cls.id, level, content, rng.int(0, 7), path) : playerOf(model, cls.id, level, content, rng.int(0, 7), path);
  const fighter = { character: made.character, equipped: made.equipped, name: `P${index}` };
  return { index, level, classId: cls.id, plan: made.plan ?? realisticPlan(level), fighter, power: invasions.invasionPower(fighter, content) };
}
function modelOf(level, rng) {
  const draw = rng.next();
  return draw < 0.1 ? 'casual' : draw < 0.4 ? 'low' : draw < 0.85 || level < 100 ? 'realistic' : 'best';
}
export function explorers(level, count, content, seed = 'explorers') {
  const rng = engine.createRng(`${seed}:${level}`);
  return Array.from({ length: count }, (_, index) => person(level, index, modelOf(level, rng), rng, content));
}
export function invaders(level, count, content, seed = 'invaders') {
  const rng = engine.createRng(`${seed}:${level}`);
  const { from, to } = invasions.invasionBand(level, content);
  return Array.from({ length: count }, (_, index) => person(Math.max(content.unlocksById.arena.level, rng.int(from, to)), index, modelOf(level, rng), rng, content));
}

// `want` ends of explorations of `one` with a side of that kind.
export function endings(one, { kind, count }, others, want, content, seed = 'trip') {
  const area = newestArea(one.level, content);
  const local = withArea(area, content);
  const fullHp = (player) => engine.playerCombatant({ character: player.fighter.character, equipped: player.fighter.equipped, name: 'x', area }, local).maxHp;
  const lengths = [60, 60, 120, 240, 480].filter((minutes) => minutes <= engine.longestHunt(one.level, content));
  const found = [];
  for (let trip = 0; trip < want * 6 && found.length < want; trip += 1) {
    const minutes = lengths[trip % lengths.length];
    const kit = roadKit(one.plan, area, minutes, content);
    const base = { ...one.fighter, hp: fullHp(one), areaId: area.id, minutes, seed: `${seed}:${kind}:${count}:${one.index}:${trip}`, ...kit };
    const companions = kind === 'companions' ? companionsOf(one.plan.companions ? one.plan : { ...one.plan, companions: 2 }, one.level, one.index + trip, local).slice(0, count) : [];
    const along = kind === 'echoes' ? Array.from({ length: count }, (_, at) => others[(one.index * 7 + trip * 3 + at * 5 + 1) % others.length]).filter((other) => other !== one) : [];
    const echoes = along.map((other, at) => ({ id: `p${at}`, ...other.fighter, hp: fullHp(other), windows: {} }));
    const roster = [{ id: 'lead', ...one.fighter, hp: base.hp, potions: kit.potions ?? {}, healBelow: kit.healBelow, windows: {} }, ...echoes];
    const hunt = engine.simulateHunt(echoes.length > 0 ? { ...base, roster, self: 'lead', lootSeed: `${base.seed}:loot` } : { ...base, companions }, local);
    const party = { fighter: one.fighter, companions, echoes, potions: kit.potions ?? {}, healBelow: kit.healBelow };
    const side = invasions.invasionSide(hunt, party);
    if (side) found.push({ ...side, power: invasions.explorerPower(hunt, party, content), minutes, share: side.explorer.share });
  }
  return found;
}

const TRIES = 4;
function defence(ending, invader, penalty, seed, content) {
  let won = 0;
  for (let index = 0; index < TRIES; index += 1) won += invasions.invasionFight({ ...ending, invader: invader.fighter, penalty, seed: `${seed}:${index}` }, content, { record: false }).winner === 'target';
  return won / TRIES;
}

// Every fight of a level: { side, ratio, won, penalty, alone, ... }.
export function trials(level, count, content, { each = 8, penalties = null } = {}) {
  const people = explorers(level, count, content);
  const foes = invaders(level, count * 2, content);
  const rng = engine.createRng(`trials:${level}`);
  const rows = [];
  for (const side of SIDES) {
    for (const one of people) {
      for (const [at, ending] of endings(one, side, people, 2, content).entries()) {
        for (let index = 0; index < each; index += 1) {
          const foe = foes[(one.index * 5 + index * 7 + at * 11 + 2) % foes.length];
          const ratio = invasions.invasionRatio({ power: foe.power, level: foe.level }, { power: ending.power, level }, content);
          const reach = invasions.invasionReach(ratio, content);
          if (reach && !penalties) {
            rows.push({ side: side.name, ratio, reach });
            continue;
          }
          const penalty = penalties ? penalties(ratio, rng) : invasions.invaderPenalty(invasions.invasionTrials({ ...ending, invader: foe.fighter, reckoned: ratio, seed: `${level}:${one.index}:${at}:${index}` }, content), content);
          if (penalty === null) continue;
          rows.push({ side: side.name, ratio, reach: null, penalty, levels: foe.level / level, raw: (foe.power / ending.power) * invasions.levelStrength(foe.level, level, content), share: ending.share, classId: one.classId, foeClass: foe.classId, won: defence(ending, foe, penalty, `${level}:${one.index}:${at}:${index}`, content) });
        }
      }
    }
  }
  return rows;
}

function printFights(levels, count, content) {
  const { edge } = invasions.invasionRules(content).penalty;
  const { even } = invasions.invasionRules(content).strength;
  for (const level of levels) {
    const rows = trials(level, count, content);
    console.log(`\nLevel ${level}`);
    for (const { name } of SIDES) {
      const all = rows.filter((row) => row.side === name);
      const fought = all.filter((row) => !row.reach);
      const share = (reach) => `${Math.round((100 * all.filter((row) => row.reach === reach).length) / all.length)}%`;
      const between = (low, high) => fought.filter((row) => row.ratio >= low && row.ratio < high).map((row) => row.won);
      const penalties = fought.map((row) => row.penalty).filter(Boolean).sort((a, b) => a - b);
      console.log(
        `  ${name.padEnd(12)} defended: anyone ${percent(fought.map((row) => row.won))} | weaker ${percent(between(0, even * 0.93))} | equal ${percent(between(even * 0.93, even * 1.07))} | stronger ${percent(between(edge, Infinity))} | too strong for it ${share('strong')}, too weak ${share('weak')} | penalised ${Math.round((100 * penalties.length) / fought.length)}%, usually −${Math.round(100 * (penalties[penalties.length >> 1] ?? 0))}%`,
      );
    }
    const stronger = rows.filter((row) => !row.reach && row.ratio >= edge);
    const by = (key) => [...new Set(stronger.map((row) => row[key]))].sort().map((id) => `${id} ${percent(stronger.filter((row) => row[key] === id).map((row) => row.won))}`).join(', ');
    console.log(`  against a stronger one, by the explorer's class: ${by('classId')}`);
    console.log(`                         by the Najeźdźca's class: ${by('foeClass')}`);
  }
}

// A logistic fit of the defences won on the logarithms of the three.
export function fitted(rows) {
  const input = rows.map((row) => [1, Math.log(row.raw), Math.log(row.levels), Math.log(1 - row.penalty)]);
  const middle = input[0].map((_, at) => (at ? average(input.map((one) => one[at])) : 0));
  const spread = input[0].map((_, at) => (at ? Math.sqrt(average(input.map((one) => (one[at] - middle[at]) ** 2))) || 1 : 1));
  const plain = input.map((one) => one.map((value, at) => (at ? (value - middle[at]) / spread[at] : 1)));
  let weights = [0, 0, 0, 0];
  for (let step = 0; step < 6000; step += 1) {
    const move = [0, 0, 0, 0];
    rows.forEach((row, index) => {
      const miss = row.won - 1 / (1 + Math.exp(-plain[index].reduce((sum, value, at) => sum + value * weights[at], 0)));
      for (let at = 0; at < 4; at += 1) move[at] += miss * plain[index][at];
    });
    weights = weights.map((value, at) => value + (1.5 * move[at]) / rows.length);
  }
  const real = weights.map((value, at) => value / spread[at]);
  const start = weights[0] - real.slice(1).reduce((sum, value, at) => sum + value * middle[at + 1], 0);
  return { steep: -real[1], levels: real[2] / real[1], penalty: real[3] / real[1], even: Math.exp(-start / real[1]) };
}

function printFit(levels, count, content) {
  const { even } = invasions.invasionRules(content).strength;
  // Penalties around the one that would make the fight even.
  const penalties = (ratio, rng) => {
    const near = 1 - even / ratio;
    return near < -0.35 ? null : Math.max(0, Math.min(0.9, near + (rng.next() - 0.5) * 0.4));
  };
  const all = [];
  const line = (name, rows) => {
    const { steep, levels: byLevel, penalty, even: at } = fitted(rows);
    console.log(`${name.padEnd(14)} ${String(rows.length).padStart(5)} fights: even at ${at.toFixed(2)}, steep ${steep.toFixed(1)}, the levels' power ${byLevel.toFixed(2)}, the penalty's ${penalty.toFixed(2)}`);
  };
  for (const level of levels) {
    const rows = trials(level, count, content, { penalties });
    line(`level ${level}`, rows);
    all.push(...rows);
  }
  line('all', all);
  for (const { name } of SIDES) line(name, all.filter((row) => row.side === name));
}

// The active players of a week by the census of 21.12.2026 ([from, to,
// count]; at 20–49 there are 146, of them about 115 from level 25 up), and
// the usual Moc at a level (usual-characters.mjs, counted by invasionPower).
const BANDS = [[25, 49, 115], [50, 99, 47], [100, 199, 35], [200, 299, 28]];
const USUAL_POWER = [[25, 330], [30, 520], [40, 1130], [60, 3420], [90, 9000], [125, 18500], [170, 42000], [235, 105000], [300, 190000]];
// What the model takes for granted: how many open their Szczelina, come on a
// day, look at the list at a visit and set out again when idle; how much the
// players of one level differ; and that they invade only with a chance of at
// least `wants`, the likeliest target first. `daily`: how likely a player
// comes on a day, on average; a share of them, `keen`, comes almost every
// day (`keenDaily`): the steed's price is counted for them.
export const SEASON = { days: 28, open: 0.6, daily: 0.65, keen: 0.3, keenDaily: 0.9, visits: [4, 9], looks: 0.7, setsOut: 0.75, spread: 0.35, wants: 0.12, guilds: 25, seed: 'season' };

function usualPower(level) {
  const next = Math.max(1, USUAL_POWER.findIndex(([at]) => at >= level) === -1 ? USUAL_POWER.length - 1 : USUAL_POWER.findIndex(([at]) => at >= level));
  const [[low, from], [high, to]] = [USUAL_POWER[next - 1], USUAL_POWER[next]];
  return Math.exp(Math.log(from) + (Math.log(level / low) / Math.log(high / low)) * Math.log(to / from));
}

export function season(options, content) {
  const rules = { ...SEASON, ...options };
  const { limits } = invasions.invasionRules(content);
  const rng = engine.createRng(rules.seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
  // The others come as often as leaves the average at `daily`.
  const often = Math.max(0, (rules.daily - rules.keen * rules.keenDaily) / (1 - rules.keen));
  const players = BANDS.flatMap(([from, to, count]) =>
    Array.from({ length: count }, () => {
      const level = Math.round(from * (to / from) ** rng.next());
      const luck = normal() * rules.spread;
      return { level, luck, power: usualPower(level) * Math.exp(luck), guild: rng.int(1, rules.guilds), open: rng.next() < rules.open, keen: rng.next() < rules.keen, days: 0, looks: [], within: [], made: 0, received: 0, won: 0, defended: 0, shards: 0, honor: 0 };
    }),
  );
  // Those who go along: alone three in twenty, else companions (one below
  // level 50) or, at times, echoes, with their share of the explorer's Moc.
  const sideOf = (player) => {
    const draw = rng.next();
    const mates = draw < 0.15 ? [] : player.level < 50 ? (draw < 0.85 ? [0.55] : [0.9]) : draw < 0.35 ? [0.55] : draw < 0.85 ? [0.55, 0.5] : draw < 0.93 ? [0.95] : [0.95, 0.85];
    return invasions.sidePower([player.power * Math.sqrt(0.65 + 0.35 * rng.next()), ...mates.map((share) => player.power * share * Math.exp(normal() * 0.25) * Math.sqrt(0.8 + 0.2 * rng.next()))]);
  };
  const chances = [];
  for (let day = 0; day < rules.days; day += 1) {
    for (const player of players) {
      player.today = { made: 0, received: 0, met: new Set() };
      const comes = rng.next() < (player.keen ? rules.keenDaily : often);
      player.at = comes ? Array.from({ length: rng.int(...rules.visits) }, () => rng.int(7 * 60, 23 * 60)) : [];
      if (comes) player.days += 1;
      // An exploration of the night, over in the morning.
      player.trip = comes && rng.next() < 0.6 ? { until: rng.int(7 * 60, 9 * 60), power: sideOf(player), taken: false } : null;
    }
    for (let minute = 0; minute < 24 * 60; minute += 15) {
      for (const player of players) {
        if (!player.at.some((at) => at >= minute && at < minute + 15)) continue;
        if (player.open && player.today.made < limits.made && rng.next() < rules.looks) {
          const seen = players.filter((other) => other !== player && other.open && other.guild !== player.guild && other.trip && !other.trip.taken && other.trip.until > minute && other.today.received < limits.received && !player.today.met.has(other) && invasions.invasionLevels(player.level, other.level, content));
          const rated = seen
            .map((other) => ({ other, ratio: invasions.invasionRatio(player, { power: other.trip.power, level: other.level }, content) }))
            .filter(({ ratio }) => !invasions.invasionReach(ratio, content))
            .map((one) => ({ ...one, chance: invasions.invasionChance(one.ratio, content) }))
            .sort((a, b) => b.chance - a.chance);
          player.looks.push(seen.length);
          player.within.push(rated.length);
          for (const { other, ratio, chance } of rated) {
            if (player.today.made >= limits.made || chance < rules.wants) break;
            const winner = rng.next() < chance ? 'invader' : 'target';
            const side = winner === 'invader' ? player : other;
            const { honor, shards } = invasions.invasionHonor(ratio, winner, content);
            chances.push(chance);
            side.honor += honor;
            side.shards += shards;
            if (winner === 'invader') player.won += 1;
            else other.defended += 1;
            player.made += 1;
            player.today.made += 1;
            other.received += 1;
            other.today.received += 1;
            other.trip.taken = true;
            player.today.met.add(other);
            other.today.met.add(player);
          }
        }
        if ((!player.trip || player.trip.until <= minute) && rng.next() < rules.setsOut) player.trip = { until: minute + [60, 60, 120, 240, 240, 480][rng.int(0, 5)], power: sideOf(player), taken: false };
      }
    }
  }
  return { rules, players: players.filter((player) => player.open), chances };
}

function printSeason(options, content) {
  const { rules, players, chances } = season(options, content);
  const weeks = rules.days / 7;
  console.log(`${JSON.stringify(rules)}\n${chances.length} invasions, ${Math.round(100 * (1 - average(chances)))}% of the defences won`);
  const { shop } = invasions.invasionRules(content);
  const row = (name, group) => {
    const week = (key) => average(group.map((player) => player[key])) / weeks;
    const day = (key) => average(group.map((player) => player[key] / Math.max(1, player.days)));
    const looks = group.flatMap((player) => player.looks);
    const within = group.flatMap((player) => player.within);
    console.log(
      `  ${name.padEnd(30)} on the list ${average(looks).toFixed(1)}, within reach ${average(within).toFixed(1)}, no target at ${Math.round((100 * within.filter((count) => count === 0).length) / Math.max(1, within.length))}% of the looks | a day of play: ${day('made').toFixed(1)} made, ${day('received').toFixed(1)} received | a week: ${week('won').toFixed(1)} won, ${week('defended').toFixed(1)} defended, ${Math.round(week('shards'))} shards, ${Math.round(week('honor'))} Honor${shop ? ` | weeks to ${shop.map((good) => `${good.id} ${(good.shards / week('shards')).toFixed(1)} (its Honor ${(good.honor / week('honor')).toFixed(1)})`).join(', ')}` : ''}`,
    );
  };
  for (const [from, to] of [...BANDS, [25, 299]]) {
    const group = players.filter((player) => player.level >= from && player.level <= to);
    row(`levels ${from}–${to} (${group.length})`, group);
    row('  the weakest quarter', [...group].sort((a, b) => a.luck - b.luck).slice(0, Math.ceil(group.length / 4)));
    row('  at the game almost daily', group.filter((player) => player.keen));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const content = engine.buildContent(loadData());
  const [mode = 'fights', first, second] = process.argv.slice(2);
  const levels = (mode === 'season' ? '' : (first ?? '60,120,200,300')).split(',').filter(Boolean).map(Number);
  if (mode === 'season') printSeason(first ? JSON.parse(first) : {}, content);
  else if (mode === 'fit') printFit(levels, Number(second ?? 40), content);
  else printFights(levels, Number(second ?? 40), content);
}
