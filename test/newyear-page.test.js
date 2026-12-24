// Niebo życzeń on a page left open for days (src/client/newyear.js), on just
// enough of a page (helpers/narrator-page.js): the event's button comes to
// the left edge as 31 December begins in Poland, waits with a new firework on
// 1 January and goes on 2 January, without a reload; only its first midnight
// asks the server. The name is synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { newyear } = read('winter');
const NEW_YEAR = Date.UTC(2026, 11, 31, 23);
const DAY = 86400000;

describe('Niebo życzeń on a page left open', () => {
  let kept;
  let state;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, offset: state.offset, random: Math.random };
    state.content = { ...state.content, winter: { newyear: { ...newyear, background: { id: 'bg-newyear', name: 'Noc fajerwerków', art: 'bg-newyear' } } } };
    Math.random = () => 0;
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    Math.random = kept.random;
    state.content = kept.content;
    state.offset = kept.offset;
  });

  test('its button comes, waits again and goes with the Polish days, and asks the server at the first midnight only', async () => {
    const { mountNewYearTab, offerNewYear } = await import('../src/client/newyear.js');
    let asked = 0;
    const lit = { wish: 'luck', at: NEW_YEAR - 5 * 3600000, x: 50, y: 20 };
    globalThis.fetch = async (path) => {
      assert.match(String(path), /\/api\/newyear$/);
      asked += 1;
      const now = Date.now() + state.offset;
      const on = now >= NEW_YEAR - DAY && now < NEW_YEAR + DAY;
      return new Response(JSON.stringify({ newyear: on ? { key: '2027', year: 2027, eve: now < NEW_YEAR, midnightAt: NEW_YEAR, endsAt: NEW_YEAR, lit, until: lit.at + DAY, other: false, background: true } : null, sky: on ? { count: 1, last: 1, latest: [] } : null }), { status: 200 });
    };
    // In the introduction, so that the window does not open by itself here.
    state.character = { id: 1, name: 'Próbna', level: 5, tutorial: [], cosmetics: { owned: [] }, newyear: null };
    const edge = globalThis.document.createElement('div');
    mountNewYearTab({ querySelector: () => edge });
    const [tab] = edge.children;
    const at = async (moment) => {
      state.offset = moment - Date.now();
      for (let second = 0; second < 3; second += 1) {
        offerNewYear();
        await settled();
      }
      return { asked, shown: !tab.hidden, waiting: tab.classList.contains('streak-tab--waiting') };
    };
    assert.deepEqual(await at(NEW_YEAR - DAY - 60000), { asked: 1, shown: false, waiting: false });
    assert.deepEqual(await at(NEW_YEAR - DAY + 60000), { asked: 2, shown: true, waiting: false });
    assert.equal(state.character.newyear.on, true);
    assert.deepEqual(await at(NEW_YEAR + 60000), { asked: 2, shown: true, waiting: true });
    assert.equal(state.character.newyear.eve, false);
    assert.equal((await at(NEW_YEAR + DAY + 60000)).shown, false);
    assert.equal(asked, 2);
    assert.equal(state.character.newyear.on, false);
  });
});
