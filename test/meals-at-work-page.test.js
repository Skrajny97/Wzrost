// The dishes among the „Aktywne bonusy” (src/client/bonuses.js), on just enough of a page
// (helpers/narrator-page.js): on an exploration under way what works on it, also once the trip
// has used the meal up, and what is left for the next ones (a player, 1.01.2027: „raz pokazują
// się obydwie potrawy zjedzone do wyprawy, raz tylko jedna, a czasem w ogóle się nie pokazują”).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const HOUR = 3600000;

describe('the dishes at work above the character', () => {
  let bonuses;
  before(async () => {
    await page.ready;
    bonuses = await import('../src/client/bonuses.js');
  });

  const zurek = { id: 'zurek', name: 'Żurek ×3', bonus: '+36% XP z wyprawy' };
  const soup = { id: 'switez-soup', name: 'Zupa', bonus: '+10% materiałów ze stworów' };
  const trip = (meals, ends = HOUR) => ({ kind: 'hunt', endsAt: Date.now() + ends, meals });
  const rows = (character) => bonuses.bonusList({ buffs: [], ...character })?.find((node) => node.classList.contains('bonus-row')).map((row) => row.textContent.replaceAll('\u00a0', ' ')) ?? null;

  test('at home: the time of the next explorations each works for', () => {
    assert.deepEqual(rows({ activity: null, meal: { ...zurek, left: 150 }, oak: { side: { current: { ...soup, left: 60 }, dishes: [] } } }), [
      'Posiłek: Żurek ×3: +36% XP z wyprawyjeszcze 2 h 30 min wypraw',
      'Druga potrawa: Zupa: +10% materiałów ze stworówjeszcze 1 h wypraw',
    ]);
    assert.equal(rows({ activity: null, meal: null }), null);
  });

  test('on a trip both, whether used up by it or not, until it is over', () => {
    const now = [{ ...zurek, minutes: 480, whole: 480 }, { ...soup, minutes: 150, whole: 480, second: true }];
    assert.deepEqual(rows({ activity: trip(now), meal: null }), [
      'Posiłek: Żurek ×3: +36% XP z wyprawydziała przez całą tę wyprawę',
      'Druga potrawa: Zupa: +10% materiałów ze stworówdziała przez 2 h 30 min z 8 h tej wyprawy',
    ]);
    assert.deepEqual(rows({ activity: trip(now.slice(0, 1)), meal: { ...zurek, left: 70 } }), ['Posiłek: Żurek ×3: +36% XP z wyprawydziała przez całą tę wyprawę, potem jeszcze 1 h 10 min']);
    assert.equal(rows({ activity: trip(now, -1000), meal: null }), null);
    // A trip without any, and work in the Profesje.
    assert.deepEqual(rows({ activity: trip(undefined), meal: { ...zurek, left: 60 } }), ['Posiłek: Żurek ×3: +36% XP z wyprawyjeszcze 1 h wypraw']);
  });
});
