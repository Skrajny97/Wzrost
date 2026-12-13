// The simplified mode's short texts (#299, 13.12.2026): every form of every
// class says what it is best and less good at (strong, weak) and its trait
// in a sentence (trait.brief), and every skill says what it does in a
// sentence (brief), in Polish and in English. The numbers stay under
// "Szczegóły", so no short text carries one.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const evolutions = read('evolutions.json');
const evolutionsEn = read('en/evolutions.json');
const skills = read('skills.json');
const skillsEn = read('en/skills.json');
const skillsEnById = Array.isArray(skillsEn) ? Object.fromEntries(skillsEn.map((one) => [one.id, one])) : (skillsEn.skills ?? skillsEn);

// A short text: a sentence with no digit, ending with a full stop.
function short(text, where) {
  assert.equal(typeof text, 'string', `${where}: missing`);
  assert.ok(text.length > 0, `${where}: empty`);
  assert.doesNotMatch(text, /\d|%/, `${where}: a number in "${text}"`);
  assert.match(text, /\.$/, `${where}: no full stop in "${text}"`);
}

describe('the simplified mode short texts (#299)', () => {
  test('every form has its strong and weak side and its trait in a sentence, in both languages', () => {
    assert.equal(evolutions.evolutions.length, 75);
    for (const form of evolutions.evolutions) {
      short(form.strong, `${form.id} strong`);
      short(form.weak, `${form.id} weak`);
      short(form.trait.brief, `${form.id} trait`);
      const en = evolutionsEn.evolutions[form.id];
      assert.ok(en, `${form.id}: no English entry`);
      short(en.strong, `${form.id} strong (en)`);
      short(en.weak, `${form.id} weak (en)`);
      short(en.trait?.brief, `${form.id} trait (en)`);
    }
  });

  test('every skill of the forms says what it does in a sentence, in both languages', () => {
    assert.equal(evolutions.skills.length, 150);
    for (const skill of evolutions.skills) {
      short(skill.brief, skill.id);
      short(evolutionsEn.skills[skill.id]?.brief, `${skill.id} (en)`);
    }
  });

  test('every path skill says what it does and where it is best and weaker, in both languages', () => {
    for (const skill of skills) {
      for (const key of ['brief', 'strong', 'weak']) {
        short(skill[key], `${skill.id} ${key}`);
        short(skillsEnById[skill.id]?.[key], `${skill.id} ${key} (en)`);
      }
    }
  });
});
