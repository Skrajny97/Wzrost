// The page follows its character's activity (the author, 10.11.2026:
// „czasem robi sie błąd i nie pokazuje jednemu z graczy ze jest na wyprawie
// mimo ze jest drużynowo”). The page learns of what happened to its
// character elsewhere only from the chat's check, which tells its
// activity's end (src/server/chat.js, latestChat): any end other than the
// one the page shows makes it fetch the character (src/client/activity-sync.js).
// Before 1.12.2026 a leader sent the members out on their own explorations;
// since then every member sets out alone with copies of the others
// (src/server/parties.js), and the check still covers a report claimed or a
// skip made on another device.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { activityMoved } from '../src/client/activity-sync.js';

describe("the page follows its character's activity", () => {
  test('any end other than the one the page shows makes it fetch the character', () => {
    // Set out on another device while this page shows it at home.
    assert.equal(activityMoved(null, 1800000), true);
    // Back from one exploration and out on another.
    assert.equal(activityMoved({ kind: 'hunt', endsAt: 1000 }, 1800000), true);
    // A trip skipped elsewhere.
    assert.equal(activityMoved({ kind: 'hunt', endsAt: 1800000, party: { names: ['A', 'B'] } }, 1200000), true);
    // A report claimed on another device.
    assert.equal(activityMoved({ kind: 'hunt', endsAt: 1000 }, null), true);
    // Nothing new.
    assert.equal(activityMoved({ kind: 'hunt', endsAt: 1000 }, 1000), false);
    assert.equal(activityMoved(null, null), false);
    assert.equal(activityMoved(null, undefined), false);
  });
});
