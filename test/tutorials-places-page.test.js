// The Samouczki (src/client/screens/tutorials.js) tell of the Gildia's
// places that are there: a line of a place still switched off, or of one
// that another took over, is left out (narrator.js, lineHere).

import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
let mountTutorials;
before(async () => {
  await page.ready;
  ({ mountTutorials } = await import('../src/client/screens/tutorials.js'));
});

// The words of the Gildia's part with these switches.
function told(switches) {
  page.state.content = { ...page.state.content, guildBoard: false, guildGate: false, guildDen: false, guildMap: false, ...switches };
  page.state.character = { ...page.state.character, tutorial: ['guild-tabs'] };
  const container = globalThis.document.createElement('main');
  mountTutorials(container).unmount();
  return container.textContent;
}

test('the old places are told while they stand, and the new ones once they are there', () => {
  const words = { beast: 'Bestia tygodnia jest wspólna', route: 'Każda minuta Twoich wypraw prowadzi gildię', gate: 'Codziennie o północy przy Bramie', den: 'Codziennie o północy w Leżu Bestii', map: 'Za Bramą co tydzień czeka nowa mapa', trials: 'Próby liczą się same' };
  const there = (switches) => {
    const text = told(switches);
    return Object.keys(words).filter((id) => text.includes(words[id]));
  };
  assert.deepEqual(there({}), ['beast', 'route', 'trials']);
  assert.deepEqual(there({ guildBoard: true, guildGate: true }), ['beast', 'gate', 'trials']);
  assert.deepEqual(there({ guildBoard: true, guildGate: true, guildDen: true, guildMap: true }), ['den', 'map', 'trials']);
});
