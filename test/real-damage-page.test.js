// „Średnio w walce” under „Obrażenia” in the Statystyki (src/client/
// real-damage.js), on just enough of a page (helpers/narrator-page.js): its card
// waits with an ellipsis, asks the server once for each mark of the character
// and keeps the answer; its „?” tells what the number is, and what it is alone
// for a form with Samotność; in the simplified mode it is asked for only once
// the fold with the numbers opens; a character before its first evolution has
// no such card. The numbers are made up.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const asked = [];
let answer;
let state;
let mountStats;
let dialog;
before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, unlocks: [{ id: 'professions', level: 10 }], classEvolutionLevels: [50, 100, 200, 300, 400] };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path) => {
    asked.push(path);
    const real = answer;
    return real ? new Response(JSON.stringify({ realDamage: real }), { status: 200 }) : new Response('{}', { status: 500 });
  };
  ({ mountStats } = await import('../src/client/screens/stats.js'));
});
beforeEach(() => {
  asked.length = 0;
  answer = { average: 28791, alone: null };
});

const character = (mark, more = {}) => ({
  id: 1,
  name: 'Zmierzchnik',
  level: 240,
  xp: 10,
  xpToNext: 1000,
  hoursToNext: 2,
  className: 'Władca Cieni',
  classLevel: 260,
  classXp: 5,
  classXpToNext: 900,
  features: ['stats', 'professions'],
  freePoints: 0,
  activity: null,
  canResetPoints: false,
  professions: null,
  skills: null,
  evolution: { current: { id: 'shadow-lord' } },
  stats: [],
  combat: { damage: '1688–1979', damageKind: 'fizyczne', reduction: 66, maxHp: 30573, maxMana: 3206, perClassLevel: { hp: 5, mana: 1 }, extra: null, ...(mark && { mark }) },
  equipment: {},
  bag: [],
  ...more,
});

const withClass = (node, name) => node.find((one) => one.classList.contains(name));
const line = (screen) => withClass(screen, 'value-average')[0] ?? null;
// (Intl writes the thousands with a space that does not break.)
const plain = (text) => text.replaceAll('\u00a0', ' ').trim();
const words = (screen) => (line(screen) ? plain(line(screen).children.slice(0, 2).map((one) => one.textContent).join(': ')) : null);
function statistics(view) {
  state.character = view;
  const screen = globalThis.document.createElement('main');
  return { screen, ...mountStats(screen) };
}

describe('„Średnio w walce” on the page', () => {
  test('it waits for the answer under „Obrażenia”, asks once for each mark and keeps what it was told', async () => {
    const { screen, update } = statistics(character('first'));
    assert.equal(words(screen), 'Średnio w walce: …');
    // A card of its own, right under the damage.
    const [damage, card] = withClass(screen, 'value-card--wide');
    assert.equal(withClass(damage, 'value-label')[0].textContent, 'Obrażenia');
    assert.equal(card, line(screen));
    // Drawn anew while the answer is on its way.
    update();
    await settled();
    assert.equal(words(screen), 'Średnio w walce: 28 791');
    assert.deepEqual(asked, ['/api/character/real-damage']);
    update();
    assert.equal(words(statistics(character('first')).screen), 'Średnio w walce: 28 791');
    await settled();
    assert.equal(asked.length, 1);

    // A better blade in its hand: another mark.
    answer = { average: 30012, alone: null };
    state.character = character('second');
    update();
    assert.equal(words(screen), 'Średnio w walce: …');
    await settled();
    assert.equal(words(screen), 'Średnio w walce: 30 012');
    assert.equal(asked.length, 2);
  });

  test('its „?” says what the number is, and for a form with Samotność the number alone', async () => {
    const explained = async (mark) => {
      const { screen } = statistics(character(mark));
      await settled();
      const help = withClass(screen, 'value-help')[0];
      assert.equal(help.getAttribute('aria-label'), 'Jak to działa?');
      help.click();
      assert.equal(dialog.open, true);
      return dialog.find((node) => node.tagName === 'P').map((node) => plain(node.textContent));
    };
    const usual = await explained('third');
    assert.equal(usual.length, 2);
    assert.match(usual[0], /^Tyle HP średnio zabierasz w walce zwykłemu stworowi na Twoim poziomie, zanim on znów się ruszy\./);
    assert.match(usual[1], /„Obrażenia” to tylko jeden zwykły cios/);
    answer = { average: 7697, alone: 16598 };
    const alone = await explained('fourth');
    assert.equal(alone.length, 3);
    assert.equal(alone[2], 'Tak bijesz z towarzyszem u boku. W pojedynkę bijesz mocniej: średnio 16 598.');
  });

  test('in the simplified mode it stands with the other numbers, and is asked for only once they are looked at', async () => {
    const { screen } = statistics(character('fifth', { simpleMode: true, combat: { ...character('fifth').combat, power: 1234 } }));
    await settled();
    assert.equal(asked.length, 0);
    const fold = screen.find((node) => node.tagName === 'DETAILS')[0];
    assert.equal(line(fold), line(screen));
    fold.open = true;
    fold.dispatchEvent({ type: 'toggle', currentTarget: fold });
    await settled();
    assert.equal(asked.length, 1);
    assert.equal(words(screen), 'Średnio w walce: 28 791');
  });

  test('without an answer the card goes, and the next look asks again', async () => {
    answer = null;
    const { screen } = statistics(character('sixth'));
    await settled();
    assert.equal(line(screen), null);
    answer = { average: 512, alone: null };
    const { screen: again } = statistics(character('sixth'));
    await settled();
    assert.equal(words(again), 'Średnio w walce: 512');
  });

  test('a character before its first evolution has no such card, and nothing is asked', async () => {
    const { screen } = statistics(character(null));
    await settled();
    assert.equal(line(screen), null);
    assert.equal(asked.length, 0);
    assert.equal(withClass(screen, 'value-number')[0].textContent, '1688–1979');
    assert.equal(withClass(screen, 'value-card--wide').length, 1);
  });
});
