// „Jak to działa?” of the fighting and of the character's pages (src/client/how.js; DECISIONS.md,
// „Jak to działa? na pergaminie”): every {…} of their rules is a number their page fills in, so
// that no player reads „{minutes}”, and each `when` is one their page knows. The Arena's and the
// Najazdy's rules are read in their windows: arena-squares-page.test.js, invasions-page.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const data = (name) => JSON.parse(read(`data/${name}.json`));
const [towers, portals, labyrinth, texts] = ['towers', 'portals', 'labyrinth', 'texts'].map(data);
// Each list by the page that opens it.
const LISTS = {
  'tower-board.js': towers.how,
  'portal-board.js': portals.how,
  'labyrinth.js': labyrinth.how,
  'screens/core.js': labyrinth.core.how,
  'world-boss.js': data('world-bosses').texts.rules,
  'cultivation.js': texts.cultivationHow,
  'hunt-supplies.js': texts.suppliesHow,
  'real-damage.js': texts.averageHow,
  'wanted.js': data('settlement').wanted.texts.how,
  'screens/friends.js': data('community').friends.duels.texts.how,
};

for (const [page, rules] of Object.entries(LISTS)) {
  test(`${page}: every number of its rules is there, and every kind of player they are for`, () => {
    const source = read(`src/client/${page}`);
    const asked = (name) => new RegExp(`\\b${name}\\b\\s*[:,}]`);
    for (const { name = '', text = '', part = '', when } of rules) {
      for (const [, number] of `${name}${text}${part}`.matchAll(/\{(\w+)\}/g)) assert.match(source, asked(number), `„${name}” names {${number}}`);
      if (when) assert.match(source, asked(when), `„${name || part}” waits for ${when}`);
    }
  });
}
