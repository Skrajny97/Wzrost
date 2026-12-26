// A trait's sentence tells the numbers its fight uses (23.12.2026): the
// sentences are written by hand, the numbers under them move with every
// balance, and once 41 numbers of 28 forms told the balance before. So every
// number in a sentence is one of its trait's parameters, and every parameter
// is told, by its number or in words, in Polish and in English alike.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { loadData } from '../tools/validate-data.mjs';

const { balance, evolutions } = loadData();
// An element that comes with an arrow or a sword strikes as a spell does
// (balance.combat.spellPower), so it is told as that much more of the damage
// on the card, which has no spells in it (25.12.2026): the lightning of the
// charged arrowheads always, the burning of the Wielki Inkwizytor's line
// beside the burning by its spells.
const SPELLS = balance.combat.spellPower;
const forms = evolutions.evolutions.map((form) => (form.trait.kind === 'charged' ? { ...form, trait: { ...form.trait, params: { ...form.trait.params, power: form.trait.params.power * SPELLS } } } : form));
const burning = ({ trait: { kind, params } }) => (kind === 'zeal' ? [params.burn, params.burnAll].filter(Boolean).map((share) => share * SPELLS) : []);
const english = JSON.parse(readFileSync(new URL('../data/en/evolutions.json', import.meta.url), 'utf8')).evolutions;

// What a sentence tells in words: the parameter and the words, in Polish and
// in English, that have to be in it.
const COUNTS = { 2: ['dw', 'two'], 3: ['trz', 'three'], 4: ['cztere', 'four'], 5: ['pię', 'five'], 7: ['siedem', 'seven'] };
const counted = (value) => (value === 1 ? ['pierwszy', 'first'] : COUNTS[value]);
const WORDS = {
  aggro: () => ['częściej biją', 'more often'],
  // How much the mana strengthens the summons: its number depends on the
  // level, so the statistics page and the skill's card tell it.
  summonMana: () => ['im więcej many', 'the more mana'],
  crowd: (value) => (value === 1 ? ['nie dzielą się w drużynie', 'not s'] : ['słabiej dzielą się w drużynie', 'less thinly']),
  ticks: (value) => (value === 1 ? ['ruch dłużej', 'a turn longer'] : null),
  sure: counted,
  summons: counted,
  hidden: counted,
  // The healing that strikes a creature: as much as it restored, twice, thrice.
  aloneSmite: (value) => (value === 1 ? ['tyle HP, ile przywróciło', 'equal to the HP restored'] : value === 2 ? ['dwa razy tyle', 'twice'] : [`${COUNTS[value][0]}`, `${COUNTS[value][1]} times`]),
  bigGame: (value) => (value === 1 ? ['dwa razy więcej obrażeń', 'double damage'] : null),
};
// Not told on purpose: how strong a risen skeleton or wraith is.
const SILENT = new Set(['raiseHp', 'raisePower']);

// The numbers a trait gives beside its parameters as they are written.
function derived(form) {
  const { params } = form.trait;
  const start = params.start ?? {};
  return [
    ...burning(form),
    // The blessing a fight starts with, made stronger by the trait itself.
    ...Object.values(start).map((share) => share * (1 + params.bonus)),
    // An arrow that ignores armour and the critical one's part on top of it.
    ...(params.armorIgnore && params.critArmorIgnore ? [1 - (1 - params.armorIgnore) * (1 - params.critArmorIgnore)] : []),
    // How much less the roots of its oaks slow in the Wieże Systemu.
    ...(form.towerSummonRoot && form.towerSummonRoot < 1 ? [1 - form.towerSummonRoot] : []),
  ];
}
const percent = (share) => Math.round(share * 1000) / 10;
const near = (one, other) => Math.abs(one - other) < 0.51 && (Number.isInteger(one) || Math.abs(one - other) < 0.051);

describe("a trait's sentence and its numbers", () => {
  for (const [language, sentenceOf] of [['Polish', (form) => form.trait.text], ['English', (form) => english[form.id].trait.text]]) {
    const at = language === 'Polish' ? 0 : 1;

    test(`every number told in ${language} is one the fight uses`, () => {
      for (const form of forms) {
        const { params } = form.trait;
        const numbers = Object.values(params).filter((value) => typeof value === 'number');
        const shares = [...numbers, ...derived(form)].map(percent);
        const sentence = sentenceOf(form);
        for (const [token] of sentence.matchAll(/\d+(?:[.,]\d+)?%?(?: pkt proc| percentage points)?(?: HP)?/g)) {
          const value = Number.parseFloat(token.replace(',', '.'));
          // A blow survived with 1 HP is the engine's rule.
          if (token === '1 HP') {
            assert.ok(params.undying || params.lastStand, `${form.id}: „${token}”`);
            continue;
          }
          const known = /%|pkt|points/.test(token) ? shares.some((share) => near(value, share)) : numbers.includes(value);
          assert.ok(known, `${form.id}: „${token}” in „${sentence}” is none of ${JSON.stringify(params)}`);
        }
      }
    });

    test(`every number the fight uses is told in ${language}`, () => {
      for (const form of forms) {
        const sentence = sentenceOf(form);
        const told = [...sentence.matchAll(/(\d+(?:[.,]\d+)?)(%| pkt proc| percentage points)?/g)].map(([, number, unit]) => [Number.parseFloat(number.replace(',', '.')), Boolean(unit)]);
        for (const [key, value] of Object.entries(form.trait.params)) {
          if (typeof value !== 'number' || SILENT.has(key)) continue;
          const words = WORDS[key]?.(value);
          const inWords = words && sentence.toLowerCase().includes(words[at].toLowerCase());
          // (A critical arrow's own part is told together with every arrow's.)
          const shares = key === 'critArmorIgnore' && form.trait.params.armorIgnore ? derived(form) : [value];
          const inNumbers = told.some(([number, share]) => (share ? shares.some((one) => near(number, percent(one))) : number === value));
          assert.ok(inWords || inNumbers, `${form.id}: ${key} ${value} is not in „${sentence}”`);
        }
        for (const share of burning(form)) assert.ok(told.some(([number, unit]) => unit && near(number, percent(share))), `${form.id}: the burning by a plain blow, ${percent(share)}%, is not in „${sentence}”`);
      }
    });
  }

  test('two sides of one trait told by one number have that number both', () => {
    // „+15% pancerza i odporności na magię”: one number for both.
    for (const { id, trait } of forms) {
      const { armor, resist } = trait.params;
      if (armor && resist && /% pancerza i odporności/.test(trait.text)) assert.equal(armor, resist, id);
    }
  });
});
