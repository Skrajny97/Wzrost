// Legion Nawii and Mgła Nawii, the Król Nawii's skills, grow evenly from
// level 1 to the top like the other fourth forms' skills (#526, the author,
// 20.12.2026: „Sprawdź rzeczywiste Areny i Wieże”, of a player at level 283
// whose archer lost every duel to a Król Nawii at level 276). Their numbers
// grew from a tenth of the top to the top, so that each level past the one
// fresh after the evolution gave about three times as much as another form's,
// and a Król Nawii with its points in Legion Nawii won nearly every duel
// (the Arena's characters replayed: 99.1%). Now they are as before fresh
// after the evolution and grow by a tenth more to the top, as the others.
// Since the balance of all the forms (30.12.2026; 3863, accepted by the author) his
// wraiths strike a sixth harder and Mgła Nawii by some 6%, and he has less HP
// himself: outside the duels he was one of the weakest of the fourth forms.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skillParams } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const FRESH = 146; // the 290 points back and the first class level's two
const BEFORE = {
  // The wraiths' blows without what the Percepcja of the Król Nawii gives them
  // since 26.12.2026 (summonForceOf); 2.1693 until 30.12.2026.
  'navia-legion': { hp: 0.5616, power: 2.5474, dotPower: 0.518 },
  // Mgła Nawii's: 5.8485 and 1.4621 from 22.12.2026 until 30.12.2026.
  'navia-mist': { power: 6.2232, dotPower: 1.5621, drain: 0.2674 },
};

test('Legion Nawii and Mgła Nawii as set on 30.12.2026 fresh after the evolution, both at the top at most a tenth more', () => {
  for (const [id, numbers] of Object.entries(BEFORE)) {
    const skill = content.skillsById[id];
    const fresh = skillParams(skill, FRESH, content);
    const top = skillParams(skill, skill.maxLevel ?? 195, content);
    const first = skillParams(skill, 1, content);
    for (const [key, value] of Object.entries(numbers)) {
      assert.ok(Math.abs(fresh[key] - value) / value < 0.005, `${id} ${key} fresh: ${fresh[key]} (set: ${value})`);
      assert.ok(top[key] <= fresh[key] * 1.1, `${id} ${key} at the top: ${top[key]}, fresh ${fresh[key]}`);
      assert.ok(first[key] >= top[key] * 0.6, `${id} ${key} grows evenly: ${first[key]} at level 1, ${top[key]} at the top`);
    }
  }
});

// Since 0.8.39 Legion Nawii comes every 10 of the Król Nawii's moves (8
// before) and its wraiths stand 5 (7 before) (#539, the author,
// 21.12.2026: „Król Nawii jest dalej zdecydowanie za mocny, na Arenie
// wygrywa z o wiele silniejszymi przeciwnikami”). They stood 7 moves of
// every 8, so through nearly the whole duel, and took the rival's blows
// for it: replayed, the Arena's duels of the Król Nawii were won 97.6%,
// 50% without Legion Nawii. Per move of the duel it stays stronger than
// the Licz's Armia umarłych, from which it grows, and is now weaker than
// the Cesarz Nawii's Wieczny legion, which grows from it (it was stronger).
// Since 26.12.2026 it comes every 13 moves, as every summon and heal comes
// more rarely: his HP grew with the level (balance.statRule.hpGrowth) and
// theirs, a share of it, with it.
test('Legion Nawii: 5 moves every 13, per move between Armia umarłych and Wieczny legion', () => {
  const legion = content.skillsById['navia-legion'];
  assert.deepEqual([legion.cooldown, legion.params.turns], [13, 5]);
  const perMove = (id, level) => {
    const skill = content.skillsById[id];
    const params = skillParams(skill, level, content);
    const share = Math.min(1, params.turns / skill.cooldown) * (params.count ?? 1);
    return { hp: params.hp * share, power: params.power * share, dotPower: params.dotPower * share };
  };
  for (const level of [1, 50, 100, FRESH, 195]) {
    const lower = perMove('army-of-dead', level);
    const mine = perMove('navia-legion', level);
    const higher = perMove('eternal-legion', level);
    for (const key of ['hp', 'power', 'dotPower']) {
      assert.ok(mine[key] > lower[key], `level ${level} ${key}: Legion Nawii ${mine[key]}, Armia umarłych ${lower[key]}`);
      assert.ok(mine[key] < higher[key], `level ${level} ${key}: Legion Nawii ${mine[key]}, Wieczny legion ${higher[key]}`);
    }
  }
});
