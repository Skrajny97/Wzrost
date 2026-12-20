// Legion Nawii and Mgła Nawii, the Król Nawii's skills, grow evenly from
// level 1 to the top like the other fourth forms' skills (#526, the author,
// 20.12.2026: „Sprawdź rzeczywiste Areny i Wieże”, of a player at level 283
// whose archer lost every duel to a Król Nawii at level 276). Their numbers
// grew from a tenth of the top to the top, so that each level past the one
// fresh after the evolution gave about three times as much as another form's,
// and a Król Nawii with its points in Legion Nawii won nearly every duel
// (the Arena's characters replayed: 99.1%). Now they are as before fresh
// after the evolution and grow by a tenth more to the top, as the others.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skillParams } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const FRESH = 146; // the 290 points back and the first class level's two
const BEFORE = {
  'navia-legion': { hp: 0.5616, power: 2.8246, dotPower: 0.518 },
  'navia-mist': { power: 2.7445, dotPower: 0.4831, drain: 0.2078 },
};

test('Legion Nawii and Mgła Nawii: as before fresh after the evolution, at the top at most a tenth more', () => {
  for (const [id, numbers] of Object.entries(BEFORE)) {
    const skill = content.skillsById[id];
    const fresh = skillParams(skill, FRESH, content);
    const top = skillParams(skill, skill.maxLevel ?? 195, content);
    const first = skillParams(skill, 1, content);
    for (const [key, value] of Object.entries(numbers)) {
      assert.ok(Math.abs(fresh[key] - value) / value < 0.005, `${id} ${key} fresh: ${fresh[key]} (before #526: ${value})`);
      assert.ok(top[key] <= fresh[key] * 1.1, `${id} ${key} at the top: ${top[key]}, fresh ${fresh[key]}`);
      assert.ok(first[key] >= top[key] * 0.6, `${id} ${key} grows evenly: ${first[key]} at level 1, ${top[key]} at the top`);
    }
  }
});
