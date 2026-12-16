// Under the length of an exploration on a place's screen, the clock time it
// would end at if it set out now (a player's idea, 16.12.2026, #395: „o
// której dokładnie skończy się wyprawa”): beside the wait with the
// Stajnia's mount, or alone without one, „jutro” on the next day, and kept
// right as the clock goes on, on just enough of a page
// (helpers/narrator-page.js). The names are synthetic.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const area = {
  id: 'windfalls-edge',
  name: 'Skraj Wiatrołomów',
  minLevel: 1,
  maxLevel: 5,
  unlockClassLevel: 1,
  description: 'Polana.',
  dangers: [{ monsterId: 'boar' }],
  chest: { gold: 10, timePoints: 1, systemPoints: 1 },
};
const region = { id: 'windfalls', name: 'Wiatrołomy', minLevel: 1, maxLevel: 10, areas: [area] };

let state;
let timeFormat;
let kept;
before(async () => {
  await page.ready;
  ({ state } = page);
  ({ timeFormat } = await import('../src/client/format.js'));
  kept = { fetch: globalThis.fetch, content: state.content, user: state.user, offset: state.offset, localStorage: globalThis.localStorage };
  state.content = { ...state.content, regions: [region], resources: [], lengths: [{ upTo: 30, name: 'krótka' }, { name: 'długa' }] };
  state.user = { testMode: false };
  const stored = new Map([
    ['insight.motion', 'off'],
    ['insight.narratorVoice', 'off'],
  ]);
  globalThis.localStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };
  globalThis.fetch = async (path) => {
    const threat = { 5: 'low', 15: 'low', 30: 'low' };
    const answer = String(path).startsWith('/api/hunts/options') ? { areas: [{ id: area.id, threat, threatAvoiding: threat, threatSeeking: threat }] } : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  };
});
after(() => {
  globalThis.fetch = kept.fetch;
  globalThis.localStorage = kept.localStorage;
  state.content = kept.content;
  state.user = kept.user;
  state.offset = kept.offset;
});

// A character of level 30 at home, with the Stajnia's `mount` or none.
function character(id, mount) {
  return {
    id,
    name: `Jezdziec${id}`,
    level: 30,
    classLevel: 30,
    xp: 100,
    tutorial: null,
    features: [],
    hp: 100,
    maxHp: 100,
    regen: null,
    timePoints: 0,
    timePointsGain: { since: Date.now(), minutes: 30 },
    stats: [],
    equipment: {},
    bag: [],
    skills: [],
    buffs: [],
    activity: null,
    huntDurations: [5, 15, 30],
    huntNext: null,
    mount,
    quickHunts: null,
    hardHunt: null,
    hellHunt: null,
    wanted: null,
    potions: [],
    quests: { daily: { quests: [] } },
    met: [],
    pantry: [],
    meal: null,
  };
}

// The moment of today at `hours`:`minutes` by the device's clock, and the
// game's clock set to it.
function today(hours, minutes) {
  const day = new Date();
  day.setHours(hours, minutes, 0, 0);
  return day.getTime();
}
const clockAt = (moment) => {
  state.offset = moment - Date.now();
};
const clock = (moment) => timeFormat.format(new Date(moment));

// The place on the Walka screen of `who`: the line under the length, a
// longer exploration, and the screen's tick as the app gives it every second.
async function place(who) {
  state.character = who;
  const { mountCombat } = await import('../src/client/screens/combat.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const view = mountCombat(screen, { params: { region: region.id, area: area.id }, navigate() {} });
  await settled();
  const labelled = (label) => screen.find((node) => node.getAttribute('aria-label') === label)[0];
  const line = () => screen.find((node) => node.classList.contains('duration-end'))[0];
  return {
    line,
    end: () => line()?.textContent,
    minutes: () => screen.find((node) => node.classList.contains('duration-value'))[0].textContent,
    longer: () => labelled('Dłużej').click(),
    tick: (now) => view.tick(now),
    unmount() {
      view.unmount?.();
      screen.remove();
    },
  };
}

describe('the clock time an exploration would end at, under its length', () => {
  test('without a mount: the end of the full length, „jutro” after midnight', async () => {
    clockAt(today(23, 30));
    const here = await place(character(31, null));
    assert.equal(here.minutes(), '15 min');
    assert.equal(here.end(), `Koniec wyprawy o ${clock(today(23, 45))}`);
    here.longer();
    assert.equal(here.minutes(), '30 min');
    assert.equal(here.end(), `Koniec wyprawy jutro o ${clock(today(23, 30) + 30 * 60000)}`);
    here.unmount();
  });

  test('with the Stajnia\'s mount: beside the wait it shortens, the end of that wait', async () => {
    clockAt(today(12, 0));
    // A Kuc with Mirosław as a Znajomy: 6% (#394), so 30 minutes wait 28 min 12 s.
    const here = await place(character(32, { stage: 1, id: 'pony', name: 'Kuc', shorter: 0.06, own: 0.05, relation: 0.01 }));
    here.longer();
    assert.equal(here.minutes(), '30 min');
    assert.equal(here.end(), `Z wierzchowcem: 28 min 12 s · koniec o ${clock(today(12, 28))}`);
    here.unmount();
  });

  test('it follows the clock while the screen stays open', async () => {
    clockAt(today(9, 0));
    const here = await place(character(33, null));
    const line = here.line();
    assert.equal(line.textContent, `Koniec wyprawy o ${clock(today(9, 15))}`);
    clockAt(today(9, 7));
    here.tick(today(9, 7));
    await settled();
    // The same line, not a screen drawn anew.
    assert.equal(here.line(), line);
    assert.equal(line.textContent, `Koniec wyprawy o ${clock(today(9, 22))}`);
    here.unmount();
  });
});
