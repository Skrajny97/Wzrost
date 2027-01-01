// The Cień's poison path, Truciciel → Nekromanta → Licz (1277 A,
// 27.11.2026; DECISIONS.md, „Cień i ścieżka Nekromanty (1277 A,
// 27.11.2026)”). A player asked whether the Cień is the weakest class: its
// single blows are the smallest in the game, but it moves twice as often and
// deals the most damage after the Łucznik. The weak one was this path: its
// damage is mostly poison, which does not stack, and summons, so the
// Nekromanta and the Licz killed 15–23% slower than the other forms, their
// companions fell, they fainted on long explorations and the Nekromanta won
// 26–36% of its duels. The author chose 1277 A: the two forms' own skills
// half as strong again (Wskrzeszenie's skeleton, Klątwa rozkładu's poison,
// Armia umarłych's knight), in every fight. Their later forms, the
// Truciciel and Dotyk śmierci stay as they were.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { contentIn } from '../src/server/content.js';
import { skillParams, skillText, topLevel } from '../src/engine/skills.js';
import { measure } from '../tools/pvp-arena-sim.mjs';
import { content } from './helpers/content.js';

const skill = (id) => content.skillsById[id];

describe('the Nekromanta and the Licz (1277 A)', () => {
  // The author, 2.12.2026: „Każda forma która ma Przywołańców powinna mieć je
  // silniejsze/częstsze a sama bić słabiej, jej siła ma z nich wynikać”. The
  // numbers themselves went up and down with the balance some ten times
  // (DECISIONS.md: 1277 A, 1495 A, 1588 B, 1632, 1770 C, #414, #539, „Balans
  // wszystkich form”); since the whole balance of 23.12.2026 this test keeps
  // what may not change with them.
  test('the summons grow with every form of the line and the form itself strikes weakly', () => {
    // The staff hits at 45% of a Mage's in the whole line (48% until
    // 1.01.2027, when each point of its Intelekt began to give the blows
    // more), the Truciciel's
    // dagger at some three quarters of its own (the balance moves it a little).
    for (const id of ['necromancer', 'lich', 'navia-king', 'navia-emperor']) assert.equal(content.evolutionsById[id].weaponDamage, 0.45, id);
    const dagger = content.evolutionsById.poisoner.weaponDamage;
    assert.ok(dagger > 0.6 && dagger < 0.8, `the Truciciel's dagger hits at ${dagger}`);
    const line = ['raise-dead', 'army-of-dead', 'navia-legion', 'eternal-legion'];
    const strikes = (id) => skill(id).params.power[1] * (skill(id).params.count ?? 1);
    for (const [index, id] of line.entries()) {
      const { params } = skill(id);
      for (const key of ['power', 'hp', 'dotPower']) assert.ok(params[key][1] > params[key][0], `${id} ${key} grows with its levels`);
      if (index > 0) assert.ok(strikes(id) > strikes(line[index - 1]), `${id} strikes harder than ${line[index - 1]}`);
    }
    // The knight comes every 13 of the Licz's moves and stands 5, as the
    // Król Nawii's Legion, and strikes harder for it (every 10 from
    // 22.12.2026 to 26.12.2026, every 8 before); the skeleton stands 5 of 9
    // (5 of 8 until then).
    assert.deepEqual([skill('army-of-dead').cooldown, skill('army-of-dead').params.turns], [13, 5]);
    assert.deepEqual([skill('raise-dead').cooldown, skill('raise-dead').params.turns], [9, 5]);
  });

  test('the skills\' words give their numbers, in Polish and in English, at the first and the top level', () => {
    const words = {
      'raise-dead': ['power', (n) => [`za ${n}% obrażeń`, `for ${n}% damage`], true],
      'curse-of-decay': ['dotPower', (n) => [`traci po ${n}% obrażeń`, `loses ${n}% of`], false],
      'army-of-dead': ['power', (n) => [`za ${n}% obrażeń`, `for ${n}% damage`], true],
    };
    // Of the damage on the card, which has the staff's spells in it
    // (25.12.2026): the dead strike with their blades, so that much less of
    // it, and the curse poisons as a spell does. (The server's content has
    // the Licz, whose staff it is, only with the second evolution on.)
    for (const [lang, index] of [['pl', 0], ['en', 1]]) {
      const data = contentIn(lang);
      for (const [id, [key, said, blade]] of Object.entries(words)) {
        const one = data.skillsById[id];
        const times = blade && data.evolutionsById[one.evolution] ? 1 / content.balance.combat.spellPower : 1;
        const at = (level) => skillText(one.effect, one, skillParams(one, level, data), data);
        for (const level of [1, topLevel(one, data)]) {
          const number = Math.round(skillParams(one, level, data)[key] * times * 100);
          assert.ok(at(level).includes(said(number)[index]), `${lang} ${id} ${level}: ${at(level)}`);
        }
      }
    }
  });

  test('in the Arena the Nekromanta at level 100 and the Licz at level 200 each win 5–95% of their duels: only a broken form fails (0.7.28; before 1277 A, by the old rules: 31% and 39%)', () => {
    // tools/pvp-arena-sim.mjs as the evolution tests take it: every path
    // against every path, one seed, the realistic gear. On real stats
    // (1495 A, 8.12.2026) the Nekromanta wins 46% and the Licz 41%; with
    // Zręczność's armour pierce and the forms' new numbers (1588 B) 42%
    // and 48%. Since 0.6.95 the Licz wins 29% here: its skills ×0.9
    // and the Łucznik's late forms stronger. In real duels it won 89% of its
    // fights and the replay of those fights gives it 59% with this change,
    // so the floor here is 25% (the author, 1632: „trzeba osłabić trochę
    // przywoływaczy”). Since 0.7.27 (its skills ×0.9 and the forms that
    // strike with blows ×1.1) the Licz wins 17% here and the Nekromanta 38%.
    // In real duels since 0.6.74 the Licz won 68% of 68 against 41% for the
    // simulation's players in the same pairs (with 3 times their HP), so
    // the floor here is 15%. Since 0.7.28 the bounds only catch a broken
    // form, from 5% to 95%, as everywhere (test/pvp-arena.test.js): in real
    // duels the Licz is among the strongest forms (66.7% of 69 duels since
    // 0.6.74, 33.6% for the simulation's players in the same pairs). Then
    // the Nekromanta won 37.5% here and the Licz 17.8%. From 1711 A
    // (12.12.2026) to 26.12.2026 the summons of the summoners of stages 1–3
    // struck at 70% in the duels, and this model's short fights took far more
    // from them than the real duels (test/pvp-arena.test.js), so their floor
    // was 1%. Now a summon strikes there as anywhere, the Nekromanta wins some
    // 36% here and the Licz 52%, and their floor is 5% again.
    const second = measure({ level: 100, seeds: 1, model: 'realistic', paths: true }, content);
    assert.ok(second.paths.necromancer >= 0.05 && second.paths.necromancer <= 0.95, `the Nekromanta wins ${second.paths.necromancer}`);
    const third = measure({ level: 200, seeds: 1, model: 'realistic', paths: true }, content);
    assert.ok(third.paths.lich >= 0.05 && third.paths.lich <= 0.95, `the Licz wins ${third.paths.lich}`);
  });
});
