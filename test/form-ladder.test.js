// No form loses to its previous form (#536; 1495 A: an evolution must not
// weaken; the author's 3004–3006 A, 20.12.2026). The same character as each
// form of a stage and as the form it evolved from, the realistic player of
// tools/difficulty-sim.mjs in each of its gear sets, its skill points
// spread by the model, fight the Arena's duels both ways, as
// tools/stage-duels.mjs counts them ("z poprzednią formą"): the form wins
// at least half (a draw for half). Late in each stage, at the class level
// where the form has nearly all its skill points (class level about 195,
// 287, 389 and 495). And early in the second stage (#543, the author's
// 3010 A, 21.12.2026: the Widmo lost to itself as a Nocny Tancerz there):
// at level 95, class level about 111, eleven class levels after the
// second evolution, the skills of the form about half their top level.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { arenaDuel, autoDistribute } from '../src/engine/index.js';
import { GEAR_SETS, playerOf } from '../tools/difficulty-sim.mjs';
import { evolvedSkills } from '../tools/evolution-sim.mjs';
import { content } from './helpers/content.js';

const LEVELS = [165, 270, 350, 435];
const EARLY = [95];
const SEEDS = 3;

// The character as the form it evolved from, its points spread again (as
// asPrevious in tools/stage-duels.mjs).
const asPrevious = (character) => {
  const previous = content.evolutionsById[content.evolutionsById[character.evolution].from];
  const made = { ...character, evolution: previous.id, points: {}, skills: evolvedSkills(previous, character.classLevel, content) };
  made.points = autoDistribute(made, content);
  return made;
};

for (const level of [...EARLY, ...LEVELS]) {
  test(`every form ${EARLY.includes(level) ? 'early' : 'late'} in its stage beats its previous form (level ${level})`, () => {
    const losing = [];
    let forms = 0;
    for (const cls of content.classes) {
      for (const [index, skill] of content.skills.filter((one) => one.classId === cls.id).entries()) {
        const path = index === 0 ? null : skill.id;
        const players = Array.from({ length: GEAR_SETS }, (_, set) => playerOf('realistic', cls.id, level, content, set, path));
        const form = players[0].character.evolution;
        if (!form || !content.evolutionsById[form].from) continue;
        forms += 1;
        let won = 0;
        let fought = 0;
        for (const me of players) {
          const them = { ...me, character: asPrevious(me.character) };
          for (let seed = 0; seed < SEEDS; seed++) {
            for (const attacks of [true, false]) {
              const duel = arenaDuel({ attacker: attacks ? me : them, defender: attacks ? them : me, seed: `prev:${form}:${level}:${players.indexOf(me)}:${seed}:${attacks}` }, content, { record: false });
              fought += 1;
              if (duel.result === (attacks ? 'win' : 'loss')) won += 1;
              else if (duel.result === 'draw') won += 0.5;
            }
          }
        }
        if (won / fought < 0.5) losing.push(`${content.evolutionsById[form].name} ${((won / fought) * 100).toFixed(1)}%`);
      }
    }
    assert.ok(forms >= 15, `forms at level ${level}: ${forms}`);
    assert.deepEqual(losing, []);
  });
}
