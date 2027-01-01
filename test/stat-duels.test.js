// No side statistic is worth more in a duel than the second one of the class
// (the author, 24.12.2026: „Ale to nie będzie teraz tak, że wszystkim się
// bedzie oplacalo ładować w intelekt skoro wzmacnia umiejętności...?”, and
// 23.12.2026: „poboczne statystyki dające więcej niż główne”). The rules of
// stat-sense.test.js go by the Moc; this one by the duels themselves, for it
// is there that a skill's strength, a crit or the magic resistance shows what
// it is worth to a form: until 0.8.70 a fifth of the points in Intelekt made
// a Nieśmiertelny and a Niepowstrzymany stronger than their own Zręczność
// and Wytrzymałość did.
//
// Measured by tools/stat-duels.mjs: each form against the fourteen others of
// its stage, made as strong as it first, in hundredths of strength. One form
// alone is measured here within a hundredth or two only, so the rules are of
// whole groups; `node tools/stat-duels.mjs` measures each form closer. (On
// eight duels of each question since 27.12.2026, four until then: on four,
// chance alone moved a group of nine forms by half a hundredth.)

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { linesOf } from '../tools/form-power.mjs';
import { statDuels } from '../tools/stat-duels.mjs';
import { content } from './helpers/content.js';

const LEVELS = [null, [62], [128], [235], [330], [420]];
const firstOf = (form) => (form.from ? firstOf(content.evolutionsById[form.from]) : form.id);
const nameOf = (id) => content.evolutionsById[id]?.name ?? content.classesById[id].name;
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe('in duels', () => {
  const found = linesOf(content)
    .filter(({ stage }) => stage > 0)
    .map((line) => ({ ...line, first: firstOf(content.evolutionsById[line.formId]), ...statDuels(line, content, { levels: LEVELS[line.stage], seeds: 8, fromMain: line.stage === 5 }) }));
  // What a statistic adds in the place of the second one, or of a tenth of
  // the points of the main one, over the forms that have it as a side one:
  // the mean of each group by `by`.
  const groups = (kind, by, of = found) => {
    const all = {};
    for (const one of of) for (const [stat, value] of Object.entries(one[kind])) (all[`${by(one)}|${stat}`] ??= []).push(value);
    return Object.entries(all).map(([key, values]) => {
      const [group, stat] = key.split('|');
      return { worth: mean(values), few: values.length < 9, told: `${nameOf(group)}, ${content.statsById[stat].name}: ${mean(values).toFixed(2)}` };
    });
  };

  test('the second statistic of the class is worth its points to every line', () => {
    assert.equal(found.length, 75);
    for (const first of new Set(found.map((one) => one.first))) {
      const worth = mean(found.filter((one) => one.first === first).map((one) => -one.none));
      assert.ok(worth > 1, `${nameOf(first)}: ${worth.toFixed(2)}`);
    }
  });

  test('no side one in its place makes a class stronger, neither in all its forms nor in the later ones', () => {
    // (Wytrzymałość is a side one to the Gladiator's line alone, whose rule is
    // the next one: the mean of so few forms moves by a hundredth by chance.
    // On sixteen duels it came out 0.15 below the second one on 1.01.2027.)
    for (const { worth, few, told } of groups('instead', (one) => one.classId)) assert.ok(few || worth < 0, told);
    // (0.8.70: a later Wojownik's Intelekt, +0.8.)
    const later = found.filter(({ stage }) => stage >= 3);
    // (Since 1.01.2027 the main statistic has a part of what the second one
    // gave, most of it in the fourth and the fifth form, where nobody is yet:
    // there Wola came out 0.6 above a Łucznik's Percepcja, in the third form
    // and before below it, as everywhere.)
    for (const { worth, few, told } of groups('instead', (one) => one.classId, later)) assert.ok(few || worth < 1, `later forms: ${told}`);
  });

  test('nor any line by more than about a hundredth', () => {
    // (Wola gives every class 2 Odporność na magię a point: the author's
    // choice, 1640 D. To those who fight with poison or with beasts, which
    // no crit helps, it is worth about as much as their Percepcja.)
    for (const { worth, told } of groups('instead', (one) => one.first)) assert.ok(worth < 1.2, told);
  });

  test('and none is worth more than the main one', () => {
    for (const { worth, told } of groups('fromMain', (one) => one.classId)) assert.ok(worth < 0.8, told);
  });
});
