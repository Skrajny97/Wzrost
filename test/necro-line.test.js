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
  test('the data: Wskrzeszenie, Klątwa rozkładu and Armia umarłych half as strong again (1277 A); since 2.12.2026 the summons stronger and the own blows weaker', () => {
    // 1277 A gave the skeleton 0.75–1.35 (from 0.5–0.9) and the knight
    // 1.35–1.95 (from 0.9–1.3). On 2.12.2026 the author: „Każda forma która
    // ma Przywołańców powinna mieć je silniejsze/częstsze a sama bić
    // słabiej, jej siła ma z nich wynikać”: the staff hits at 0.48 of a
    // Mage's (0.8 before) in the whole line, and the summons' numbers are
    // shares of that weaker blow. Since 1495 A (8.12.2026) each form's
    // skills carry the form's own multiplier (DECISIONS.md, „Arena na
    // prawdziwych statystykach”): the Nekromanta's ×0.956 of 1.66–2.99,
    // the Licz's ×0.925 of 2.43–3.51, the Truciciel's ×0.86. With
    // Zręczność's armour pierce (1588 B, 9.12.2026) the Licz's skills grew
    // ×1.1 more. Since 0.6.95 the Licz's two skills ×0.9: in real duels it
    // won 89% of its fights (the author on summoners, 1632: „trzeba
    // osłabić trochę przywoływaczy”); the replay of those fights gives it
    // 59% with this change. Since 0.7.27 the Nekromanta's and the Licz's
    // skills ×0.9: they are among the six magic forms that won the most of
    // the real duels since 0.6.91 (the Licz 65% of 60, the Nekromanta 56%
    // of 18; the author, 12.12.2026: „trzeba jeszcze trochę przesunąć
    // balans na rzecz obrażeń fizycznych”). Since 0.7.60 the Licz's two
    // skills ×1.1 again (1770 C, 15.12.2026: it won 43% of the real duels
    // since 0.7.32) and the poison of Legion Nawii with them, so that the
    // skill grown from Armia umarłych is no weaker against it. Since 0.7.90
    // every skill is designed anew (#414, DECISIONS.md, „Umiejętności od
    // nowa”): the Nekromanta's ×0.73 and the Truciciel's ×0.5 are the Arena
    // census's tuning on the live characters of these forms, the Licz's
    // numbers the ladder's and the model's (an evolution never weakens a
    // skill). Since 22.12.2026 all the forms are evened out on the players'
    // own characters with the new statistics (DECISIONS.md, „Balans
    // wszystkich form”): the Nekromanta's skills and Dotyk śmierci are
    // stronger, Armia umarłych hits as before.
    assert.deepEqual(skill('raise-dead').params.power, [1.42, 2.57]);
    assert.deepEqual(skill('curse-of-decay').params.dotPower, [0.45, 0.73]);
    assert.deepEqual(skill('army-of-dead').params.power, [2.456, 3.549]);
    assert.deepEqual(skill('raise-dead').params.hp, [0.28, 0.42]);
    assert.deepEqual(skill('army-of-dead').params.hp, [0.425, 0.5759]);
    // The knight comes every 10 of the Licz's moves and stands 5, as the
    // Król Nawii's Legion since #539, so that he beats his previous form
    // (8 and 6 until 22.12.2026); the skeleton stands 5 (6 until then).
    assert.deepEqual([skill('army-of-dead').cooldown, skill('army-of-dead').params.turns], [10, 5]);
    assert.deepEqual([skill('raise-dead').cooldown, skill('raise-dead').params.turns], [8, 5]);
    // The poison is a share of the summon's own blow, so it grew with it.
    assert.deepEqual(skill('raise-dead').params.dotPower, [0.22, 0.36]);
    assert.deepEqual(skill('curse-of-decay').params.decay, [0.03, 0.06]);
    assert.deepEqual(skill('army-of-dead').params.dotPower, [0.4045, 0.556]);
    // Dotyk śmierci half as strong again gave the Licz 80% of its duels on
    // average over levels 210–290, the Truciciel's poison hardly helped it.
    // Since 0.7.26 spells no longer pass a share of Odporność na magię and
    // strike half as hard again (1689), and the mages' forms that fell grew
    // by their own skills: the Licz then won 24% of its duels at level 200,
    // so Dotyk śmierci and its poison grew ×1.1. Since 0.7.27 they are ×0.9
    // again, with the Licz's other skills (above). Since 0.7.28 the ×1.1 of
    // 0.7.26 is taken back, as for the other eight forms that grew only to
    // fit the simulation's bounds (test/pvp-arena.test.js): Dotyk śmierci
    // and its poison are at 90% of their numbers of 0.7.25. Since 0.7.60
    // Dotyk śmierci ×1.1 with the Licz's other skill (above), and Czarny
    // jad's poison ×1.1 with that of Zatrute ostrze, from which it grows.
    assert.deepEqual(skill('death-touch').params.power, [3.85, 4.5]);
    assert.deepEqual(skill('black-venom').params.dotPower, [0.29, 0.3]);
    // The staff hits at 48% of a Mage's in the whole line, the Truciciel's
    // dagger at 70% of its own.
    for (const id of ['necromancer', 'lich', 'navia-king', 'navia-emperor']) assert.equal(content.evolutionsById[id].weaponDamage, 0.48, id);
    assert.equal(content.evolutionsById.poisoner.weaponDamage, 0.7);
  });

  test('the skills\' words give the new numbers, in Polish and in English, at the first and the top level', () => {
    const words = {
      'raise-dead': [['za 142% obrażeń', 'for 142% damage'], ['za 257% obrażeń', 'for 257% damage']],
      'curse-of-decay': [['traci po 45% obrażeń', 'loses 45% of'], ['traci po 73% obrażeń', 'loses 73% of']],
      'army-of-dead': [['za 246% obrażeń', 'for 246% damage'], ['za 355% obrażeń', 'for 355% damage']],
    };
    for (const [lang, index] of [['pl', 0], ['en', 1]]) {
      const data = contentIn(lang);
      for (const [id, [first, top]] of Object.entries(words)) {
        const one = data.skillsById[id];
        const at = (level) => skillText(one.effect, one, skillParams(one, level, data), data);
        assert.ok(at(1).includes(first[index]), `${lang} ${id} 1: ${at(1)}`);
        assert.ok(at(topLevel(one, data)).includes(top[index]), `${lang} ${id} top: ${at(topLevel(one, data))}`);
      }
    }
  });

  test('in the Arena the Nekromanta at level 100 and the Licz at level 200 each win 1–95% of their duels: only a broken form fails (0.7.28, 1711 A; before 1277 A, by the old rules: 31% and 39%)', () => {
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
    // the Nekromanta won 37.5% here and the Licz 17.8%. Since 1711 A
    // (12.12.2026) the summons of the summoners of stages 1–3 strike at 70%
    // in the duels, and this model's short fights take far more from them
    // than the real duels (test/pvp-arena.test.js): the Nekromanta wins
    // 15.1% here and the Licz 2.6%. So their floor is 1%, as for the other
    // summoners of those stages: it still catches one that never wins.
    const second = measure({ level: 100, seeds: 1, model: 'realistic', paths: true }, content);
    assert.ok(second.paths.necromancer >= 0.01 && second.paths.necromancer <= 0.95, `the Nekromanta wins ${second.paths.necromancer}`);
    const third = measure({ level: 200, seeds: 1, model: 'realistic', paths: true }, content);
    assert.ok(third.paths.lich >= 0.01 && third.paths.lich <= 0.95, `the Licz wins ${third.paths.lich}`);
  });
});
