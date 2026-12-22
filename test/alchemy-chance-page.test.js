// The chance of an extra potion on the Alchemia's page
// (src/client/screens/professions.js, brewForm), on just enough of a page
// (helpers/narrator-page.js): with its decimal, as the other professions'
// mastery tells theirs, so a level of the mastery's 0.1 points shows.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();

describe("the Alchemia's chance of an extra potion", () => {
  let state;
  let screen;
  let kept;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { character: state.character, user: state.user, location: globalThis.location };
    state.user = { testMode: false };
    globalThis.location = { hash: '#/profesje/alchemia', replace() {} };
    screen = await import('../src/client/screens/professions.js');
  });
  after(() => {
    state.character = kept.character;
    state.user = kept.user;
    globalThis.location = kept.location;
  });

  const chance = (bonusChance) => {
    state.character = {
      id: 1,
      name: 'Druh',
      level: 50,
      gold: 1000,
      activity: null,
      professions: {
        list: [{ id: 'alchemy', name: 'Alchemia', level: 105, maxLevel: 200, xp: 10, xpToNext: 100, stats: [] }],
        brewing: {
          professionId: 'alchemy',
          place: { id: 'system-laboratory', name: 'Systemowa Pracownia', description: 'Kotły.' },
          potionMinutes: 5,
          maxMinutes: 720,
          bonusChance,
          recipes: [{ id: 'lesser-healing', name: 'Mniejsza mikstura leczenia', description: 'Leczy.', level: 1, herbs: [{ id: 'comfrey', name: 'Żywokost', need: 3, have: 30 }], ingredients: [], count: 0, most: 10 }],
        },
        avatar: { owned: false, name: 'Awatar Systemu', activity: null },
      },
    };
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    screen.mountProfessions(container, { params: { profession: 'alchemia' }, navigate() {} });
    return container.find((node) => node.tagName === 'P' && node.textContent.startsWith('Każda uwarzona mikstura')).map((node) => node.textContent);
  };

  test('whole up to the mastery, with its decimal past it', () => {
    assert.deepEqual(chance(0.05), ['Każda uwarzona mikstura ma 5% szans na jedną dodatkową.']);
    assert.deepEqual(chance(0.05 + 0.1 * 0.05), ['Każda uwarzona mikstura ma 5,5% szans na jedną dodatkową.']);
    assert.deepEqual(chance(0.15), ['Każda uwarzona mikstura ma 15% szans na jedną dodatkową.']);
  });
});
