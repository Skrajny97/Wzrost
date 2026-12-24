// The one sentence each statistic has on the Statystyki and in the sliders
// (data/stat-points.json) names what a point of it gives this character
// (statGives): nothing that is not there, and nothing big left out
// (23.12.2026: the sentences said „Twoje czary są mocniejsze” of a Mądrość
// that by then made the Mag quicker).

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gearKey, ownStatsOf, statAsOf, statGivesOf, statSentence } from '../src/engine/index.js';
import { content } from './helpers/content.js';

// What a sentence says, by its words, and the effects that make it true.
const SAID = [
  [/szybciej się (też )?ruszasz/i, ['speed']],
  [/uni(kasz|kniesz)/i, ['dodge']],
  [/więcej HP\.|Masz więcej HP/i, ['hp', 'recovery']],
  [/więcej many/i, ['mana']],
  [/trafiasz krytycznie/i, ['crit']],
  [/mocniej trafiasz krytycznie/i, ['critPower']],
  [/(znosisz (i ciosy, i )?czary|czary mniej Cię ranią)/i, ['magicResist']],
  [/więcej pancerza/i, ['armor']],
  [/leczysz i osłaniasz/i, ['heals']],
  [/umiejętności są mocniejsze/i, ['skills']],
  [/zwykłymi ciosami/i, ['plain']],
  [/(Bijesz odrobinę mocniej|czary są też trochę mocniejsze)/i, ['blows']],
];
// The effects a sentence of an own statistic has to name, from this size on.
const NAMED = { speed: [0.2, /ruszasz/i], dodge: [1, /unikasz/i], crit: [2, /krytycznie/i], heals: [1, /leczysz/i], mana: [3, /many/i], armor: [1, /(ciosy|pancerza)/i] };

test('each sentence says what the points of the statistic give this class and form', () => {
  for (const { classId, id } of [...content.classes.map((cls) => ({ classId: cls.id, id: null })), ...content.evolutions]) {
    const character = { classId, evolution: id, level: 80, classLevel: 60, points: {}, professions: {}, skills: {}, position: 'front' };
    const gives = statGivesOf(character, content);
    const own = ownStatsOf(character, content);
    // (A statistic the form counts as another has the page's own words for it.)
    const as = statAsOf(gearKey(classId, id, content), content);
    for (const stat of content.statIds.filter((one) => !as[one])) {
      const sentence = statSentence(stat, character, content);
      const effects = gives[stat] ?? {};
      const main = [content.statPoints.main, content.statPoints.mainQuick].includes(sentence);
      const name = `${id ?? classId}, ${stat}: „${sentence}”`;
      if (!main) {
        for (const [words, keys] of SAID) if (words.test(sentence)) assert.ok(keys.some((key) => (effects[key] ?? 0) > 0), `${name} gives no ${keys.join(' or ')}: ${JSON.stringify(effects)}`);
        if (own.includes(stat)) for (const [key, [size, words]] of Object.entries(NAMED)) if ((effects[key] ?? 0) >= size) assert.ok(words.test(sentence), `${name} says nothing of ${key} ${effects[key]}`);
      }
    }
  }
});
