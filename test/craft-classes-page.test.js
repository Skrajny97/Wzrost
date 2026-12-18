// The Rzemiosło's class tiles (src/client/screens/professions.js,
// craftClasses; #457, #481): a class's tile shows the patterns made for it
// and those for every class; a character whose form wears kinds of its own
// (a Wielki Inkwizytor's miecze and topory) has its form's tile right after
// its class's, showing what the character can put on, and the class's tile
// the class's own (the author, 18.12.2026: „taki błąd ze sie źle wyświetlają
// czasem itemy (tutaj dla wojownika zamiast kleryka)”). DECISIONS.md,
// „Kafelek formy w Rzemiośle (#481)”.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();

describe('the Rzemiosło’s class tiles (#481)', () => {
  let screen;
  let kept;
  before(async () => {
    await page.ready;
    kept = { location: globalThis.location, localStorage: globalThis.localStorage };
    const stored = new Map();
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    globalThis.location = { hash: '#/profesje/rzemieslnictwo', replace() {} };
    globalThis.HTMLElement ??= globalThis.Node;
    screen = await import('../src/client/screens/professions.js');
  });
  after(() => {
    globalThis.location = kept.location;
    globalThis.localStorage = kept.localStorage;
  });

  const classes = [
    { id: 'warrior', name: 'Wojownik' },
    { id: 'cleric', name: 'Kleryk' },
    { id: 'shadow', name: 'Cień' },
  ];
  const pattern = (id, family, classIds) => ({ id, family, classIds });
  const slots = [
    { id: 'weapon', patterns: [pattern('sword', 'sword', ['warrior']), pattern('axe', 'axe', ['warrior']), pattern('aspergillum', 'aspergillum', ['cleric']), pattern('dagger', 'dagger', ['shadow'])] },
    { id: 'offhand', patterns: [pattern('shield', 'shield', ['warrior', 'cleric']), pattern('charm', 'charm', null)] },
  ];
  const shown = (choice, id) =>
    slots
      .flatMap((slot) => slot.patterns)
      .filter((one) => choice.fits(one, id))
      .map((one) => one.id);

  test('a Kleryk: a tile for each class, the Kleryk’s with the Kleryk’s kropidło', () => {
    const choice = screen.craftClasses({ classId: 'cleric', gear: ['aspergillum', 'shield', 'focus'] }, classes, slots);
    assert.deepEqual(choice.ids, ['warrior', 'cleric', 'shadow']);
    assert.equal(choice.ownGear, false);
    assert.deepEqual(shown(choice, 'cleric'), ['aspergillum', 'shield', 'charm']);
    assert.deepEqual(shown(choice, 'warrior'), ['sword', 'axe', 'shield', 'charm']);
    assert.equal(choice.pickable('cleric'), true);
    assert.equal(choice.pickable(screen.FORM_TILE), false);
  });

  test('a Wielki Inkwizytor: the Kleryk’s tile with the Kleryk’s things, its form’s tile after it with its miecze and topory', () => {
    const choice = screen.craftClasses({ classId: 'cleric', gear: ['sword', 'axe', 'shield', 'helmet', 'chainmail'] }, classes, slots);
    assert.deepEqual(choice.ids, ['warrior', 'cleric', screen.FORM_TILE, 'shadow']);
    assert.equal(choice.ownGear, true);
    assert.deepEqual(shown(choice, 'cleric'), ['aspergillum', 'shield', 'charm']);
    assert.deepEqual(shown(choice, screen.FORM_TILE), ['sword', 'axe', 'shield', 'charm']);
    assert.deepEqual(shown(choice, 'warrior'), ['sword', 'axe', 'shield', 'charm']);
    assert.equal(choice.pickable(screen.FORM_TILE), true);
  });

  test('with no class picked, what the character can put on', () => {
    const choice = screen.craftClasses({ classId: 'cleric', gear: ['sword', 'axe', 'shield', 'helmet', 'chainmail'] }, classes, slots);
    assert.deepEqual(shown(choice, null), ['sword', 'axe', 'shield', 'charm']);
  });
});
