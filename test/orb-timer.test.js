// The timer to the next Kulka Systemu over the scene of an exploration
// (src/client/orbs.js). The next orb may be ten minutes away, and the game
// draws the scene anew whenever the character is fetched again: a timer that
// waited all that time held each scene before in memory, with its figures,
// pets and mounts. So it looks every fifteen seconds at most whether its
// scene is still on the page, and lets go of one that is not.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const rules = JSON.parse(readFileSync(new URL('../data/orbs.json', import.meta.url), 'utf8'));
let orbField;
let serverNow;

before(async () => {
  await page.ready;
  page.state.content.orbs = rules;
  ({ serverNow } = await import('../src/client/state.js'));
  ({ orbField } = await import('../src/client/orbs.js'));
});

// The timers the page sets while `work` runs, kept instead of started: each
// is run by hand, as if its time had come.
function withTimers(work) {
  const real = globalThis.setTimeout;
  const timers = [];
  globalThis.setTimeout = (callback, ms) => timers.push({ callback, ms });
  try {
    work(timers, () => timers.shift().callback());
  } finally {
    globalThis.setTimeout = real;
  }
}
// The scene of an exploration on the page, its orbs coming in `waits` ms.
function field(waits) {
  const now = serverNow();
  const host = orbField({ orbs: { at: waits.map((wait) => now + wait), claimed: [], left: waits.length, resetsAt: now + 86400000 } }, document.createElement('div'));
  document.body.append(host);
  return host;
}
const flying = (host) => host.find((node) => node.classList.contains('orb-flight'));

test('the timer to an orb ten minutes away looks again within fifteen seconds', () => {
  withTimers((timers, run) => {
    const host = field([600000]);
    assert.equal(timers.length, 1);
    run();
    assert.equal(timers.length, 1, 'one timer at a time');
    assert.ok(timers[0].ms > 0 && timers[0].ms <= 15000, `it waits ${timers[0].ms} ms`);
    run();
    assert.equal(timers.length, 1, 'and again, the orb still far away');
    assert.ok(timers[0].ms <= 15000);
    assert.equal(flying(host).length, 0, 'no orb before its time');
    host.remove();
  });
});

test('a scene drawn anew is let go by the timer of the one before', () => {
  withTimers((timers, run) => {
    const host = field([600000]);
    run();
    // The game puts a new scene in its place.
    host.remove();
    run();
    assert.equal(timers.length, 0, 'the timer of a scene off the page sets no other: nothing holds that scene');
  });
});

test('an orb nearer than that comes at its time, and one due flies at once', () => {
  withTimers((timers, run) => {
    const soon = field([4000]);
    run();
    assert.ok(timers[0].ms > 3000 && timers[0].ms <= 4000, `it waits ${timers[0].ms} ms for an orb four seconds away`);
    soon.remove();
    timers.length = 0;
    const due = field([-1000, 600000]);
    run();
    assert.equal(flying(due).length, 1, 'an orb a second into its flight is in the scene');
    // Its own timer takes it away at the flight's end, and the next orb's looks again soon.
    assert.deepEqual(timers.map(({ ms }) => ms <= 15000), [true, true]);
    assert.ok(timers.some(({ ms }) => Math.abs(ms - (rules.flightSeconds * 1000 - 1000)) < 500), 'gone at the end of its flight');
    due.remove();
  });
});
