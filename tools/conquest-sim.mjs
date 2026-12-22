// The defenders' bars of Podbój (CONQUEST_BARS; src/engine/conquest.js,
// conquestDefenderFight): how many attacks it takes to beat the three
// defenders of a held territory, by the attackers' level and the gap of the
// defenders'. Every attack is a duel of the Arena between the characters as
// they are, against what is left on the defender's bar. The attackers are of
// every class and path in turn, half of them with the realistic gear and
// half with the `low` one (tools/difficulty-sim.mjs), the defenders
// realistic, each with a Rdzeń full of small and medium Artefakty of the
// level (epic from 100, legendary from 250); the warriors and the archers
// have their class's day (×1,5), no podcięcia and no rally. Each defender is
// struck until it falls, then the next. A guild has 3 attacks a day for each
// member who plays, so 9 for three, 30 for ten; its size changes nothing else.
//
//   node tools/conquest-sim.mjs                      the table
//   node tools/conquest-sim.mjs --levels 60,120 --gaps -60,0,30,60,150 --reps 12
//   node tools/conquest-sim.mjs --duels              the rule before: three won duels of the Arena
//   node tools/conquest-sim.mjs --shares             one attack on a full defender: the share of its HP it takes,
//                                                    and how many attacks take less than 2%
//   node tools/conquest-sim.mjs --healing            attacks in a row on one defender of every form, the bar at the
//                                                    HP it ended each fight with against its lowest point in it
//
// More than `--most` attacks (300; 60 for --healing) is shown as „>300”.

import * as engine from '../src/engine/index.js';
import { contentWith, playerOf } from './difficulty-sim.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1] === undefined || args[at + 1].startsWith('--') ? true : args[at + 1];
};
const numbers = (text) => String(text).split(',').map(Number);
const content = contentWith();

// Every path of every class.
const PATHS = content.classes.flatMap((cls) => content.skills.filter((skill) => skill.classId === cls.id).map((skill, index) => ({ classId: cls.id, path: index === 0 ? null : skill.id })));
const made = new Map();
function fighter(model, index, level, set) {
  const { classId, path } = PATHS[index % PATHS.length];
  const key = `${model}:${classId}:${path}:${level}:${set}`;
  if (!made.has(key)) {
    const { character, equipped } = playerOf(model, classId, level, content, set, path);
    const rng = engine.createRng(`conquest-core:${key}`);
    const weights = { [level >= 250 ? 'legendary' : level >= 100 ? 'epic' : 'unique']: 1 };
    const absorbed = [];
    let free = level >= 50 ? engine.coreSockets(level, content) : 0;
    while (free > 0) {
      const artifact = engine.makeArtifact(weights, rng, content);
      const { sockets } = engine.artifactSize(artifact.size, content);
      if (sockets > Math.min(2, free)) continue;
      absorbed.push({ ...artifact, upgrade: model === 'low' ? 2 : 5 });
      free -= sockets;
    }
    const one = { character: { ...character, core: { absorbed, gem: null } }, equipped, name: classId };
    made.set(key, { ...one, hp: engine.conquestCardHp(one, content) });
  }
  return made.get(key);
}
const attackerOf = (level, index, turn) => fighter(index % 2 ? 'low' : 'realistic', index * 7 + turn * 4, level, (index + turn) % 4);
const power = (one) => (['warrior', 'archer'].includes(one.character.classId) ? content.guilds.classDay.power : 1);
const signed = (gap) => `${gap >= 0 ? '+' : ''}${gap}`;
const strike = (attacker, defender, hp, seed) => engine.conquestDefenderFight({ attacker, defender, bar: { hp, maxHp: defender.hp }, seed, power: power(attacker) }, content, { record: false });

// The attacks the three defenders take, up to `most`.
function siege({ level, gap, turn, duels, most }) {
  let attacks = 0;
  for (let place = 0; place < 3; place += 1) {
    const defender = fighter('realistic', turn * 7 + place * 5 + 2, level + gap, (turn + place) % 4);
    let hp = defender.hp;
    while (hp > 0 && attacks < most) {
      const attacker = attackerOf(level, attacks, turn);
      const seed = `${level}:${gap}:${turn}:${attacks}`;
      if (duels) hp = engine.arenaDuel({ attacker, defender, seed }, content, { record: false }).result === 'win' ? 0 : hp;
      else hp = strike(attacker, defender, hp, seed).left;
      attacks += 1;
    }
  }
  return attacks;
}

function table() {
  const duels = Boolean(option('duels', false));
  const most = Number(option('most', 300));
  const reps = Number(option('reps', 12));
  const gaps = numbers(option('gaps', '-60,0,30,60,150'));
  console.log(duels ? 'Trzy wygrane pojedynki (dotąd)' : 'Paski HP: ataki na całą trójkę, średnio (od–do)');
  for (const level of numbers(option('levels', '60,120,200,300'))) {
    const cells = gaps.map((gap) => {
      if (level + gap < 10) return `${signed(gap)}: —`.padEnd(22);
      const all = Array.from({ length: reps }, (_, turn) => siege({ level, gap, turn, duels, most })).sort((a, b) => a - b);
      const over = all.filter((one) => one >= most).length;
      const mean = all.reduce((sum, one) => sum + one, 0) / reps;
      return `${signed(gap)}: ${over > 0 ? `>${over === reps ? most : mean.toFixed(0)}` : mean.toFixed(1)} (${all[0]}–${over > 0 ? `>${most}` : all.at(-1)})`.padEnd(22);
    });
    console.log(`${String(level).padStart(4)}  ${cells.join('')}`);
  }
}

function shares() {
  for (const level of numbers(option('levels', '60,120,200,300'))) {
    for (const gap of numbers(option('gaps', '0,30,60,150'))) {
      const taken = Array.from({ length: 90 }, (_, index) => {
        const defender = fighter('realistic', index * 4 + 3 + Math.floor(index / 15), level + gap, (index + 1) % 4);
        return strike(attackerOf(level, index, 0), defender, defender.hp, `${level}:${index}`).damage / defender.hp;
      });
      console.log(`${String(level).padStart(4)} ${signed(gap).padStart(5)}  średnio ${((taken.reduce((sum, one) => sum + one, 0) / taken.length) * 100).toFixed(1)}% HP, poniżej 2%: ${((taken.filter((one) => one < 0.02).length / taken.length) * 100).toFixed(0)}% ataków`);
    }
  }
}

// Every form struck by attackers in a row, the bar by the two readings.
function healing() {
  const most = Number(option('most', 60));
  const reps = Number(option('reps', 3));
  for (const level of numbers(option('levels', '120,200'))) {
    for (const gap of numbers(option('gaps', '0,30,60'))) {
      const never = { ended: new Map(), lowest: new Map() };
      const sum = { ended: 0, lowest: 0 };
      for (let index = 0; index < PATHS.length; index += 1) {
        for (let turn = 0; turn < reps; turn += 1) {
          const defender = fighter('realistic', index, level + gap, (turn + 1) % 4);
          for (const rule of ['ended', 'lowest']) {
            let hp = defender.hp;
            let attacks = 0;
            for (; hp > 0 && attacks < most; attacks += 1) {
              const fight = strike(attackerOf(level, attacks, turn + index), defender, hp, `${level}:${gap}:${index}:${turn}:${attacks}`);
              hp = rule === 'lowest' ? fight.left : Math.min(hp, fight.ended);
            }
            sum[rule] += attacks;
            const form = content.evolutionsById[defender.character.evolution]?.name ?? defender.name;
            if (hp > 0) never[rule].set(form, (never[rule].get(form) ?? 0) + 1);
          }
        }
      }
      const all = PATHS.length * reps;
      const told = (rule) => `${(sum[rule] / all).toFixed(1)} ataku, nie padło ${[...never[rule].values()].reduce((a, b) => a + b, 0)} z ${all}`;
      console.log(`${String(level).padStart(4)} ${signed(gap).padStart(4)}  HP z końca walki: ${told('ended')}; najniższe HP: ${told('lowest')}${never.ended.size > 0 ? ` (${[...never.ended.keys()].join(', ')})` : ''}`);
    }
  }
}

if (option('healing', false)) healing();
else if (option('shares', false)) shares();
else table();
