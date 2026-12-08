// Fixes from the code review of explorations of 12.11.2026 (DECISIONS.md,
// "Wersja 0.2.72"): an exploration claimed while it moves pays once (the
// race came from a Drużyna's trip of before 1.12.2026, every member on an
// exploration of its own with one timer another member could skip; the
// claim's guard stays for every exploration), and a member's own rumor from
// the Karczma waits for its own exploration. Each test failed on the code
// as it was reviewed.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('review: a Drużyna trip claimed while another member skips its end', () => {
  const { call, db, signUp } = useServer();
  const cookies = {};
  const player = async (login, name) => {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, class_level = 30 WHERE name = ?').bind(name).run();
  };
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const row = async (name) => (await db()).prepare('SELECT * FROM characters WHERE name = ?').bind(name).first();

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
  });

  // The race: Druh taps "Przewiń" a moment before the trip ends (1 Time
  // Point, the trip moves ~2 s back, as a skip moved a trip of then), and
  // Lider taps "Odbierz raport" a moment after it ends. Lider's claim reads
  // its exploration (started_at X), then Druh's skip commits, then Lider's
  // claim batch runs. Druh's skip changes Lider's activity but not Lider's
  // version, so the claim's only guard (sameVersion) passes; its report goes
  // in under the key "id:X" and its "DELETE ... started_at = X" deletes
  // nothing. The skip's statements are run here by a trigger on the claim's
  // own settling of Time Points (characters.js: settleTimePoints), which
  // comes after the claim has read the character and before its batch:
  // exactly the moment the skip lands in the race.
  test('the trip pays once: of a claim raced by the skip and a claim after it, exactly one pays', async () => {
    const database = await db();
    // An earlier report, so neither claim is the very first exploration.
    const lider = await row('Lider');
    await database.prepare("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, 'earlier', 'hunt', 0, '{}', '{}')").bind(lider.id).run();
    // The trip as the leader's setting out wrote it before 1.12.2026: an
    // exploration of each, one crew, one timer; it has just ended for both.
    const druhRow = await row('Druh');
    const { party_id: partyId } = await database.prepare('SELECT party_id FROM party_members WHERE character_id = ?').bind(lider.id).first();
    const start = Date.now() - 1805000;
    const crew = {
      id: partyId,
      leader: 'Lider',
      names: ['Lider', 'Druh'],
      trip: start,
      seed: 'review-trip',
      roster: [lider, druhRow].map((one) => ({ id: one.id, name: one.name, character: newCharacter('warrior', { level: 30, classLevel: 30 }), equipped: [], hp: 300, windows: {}, trophies: {} })),
      encounter: { avoidRare: false, seekRare: false, rumor: 1, tracked: [], unknown: [], met: [] },
    };
    for (const one of [lider, druhRow]) {
      await database
        .prepare("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'hunt', 'windfalls-edge', 30, ?, ?, ?, 300, ?)")
        .bind(one.id, start, start + 1800000, `own-${one.id}`, JSON.stringify({ begun: start, levels: { level: 30, classLevel: 30 }, party: crew }))
        .run();
    }
    const trip = await database.prepare('SELECT started_at, options FROM activities WHERE character_id = ?').bind(lider.id).first();
    const { party } = JSON.parse(trip.options);
    const druh = await row('Druh');
    // Druh's "Przewiń" as time.js sends it with a few ms left: 1 point paid,
    // the whole trip 2 s and those ms back, Druh's skip recorded.
    const shift = 2005;
    const record = JSON.stringify({ id: druh.id, name: 'Druh', minutes: 1, female: true });
    await database.prepare('UPDATE characters SET time_points = 5 WHERE id = ?').bind(druh.id).run();
    await database.prepare('UPDATE characters SET time_points_at = time_points_at - 3600000 WHERE id = ?').bind(lider.id).run();
    await database
      .prepare(
        `CREATE TRIGGER skip_meanwhile AFTER UPDATE OF time_points_at ON characters WHEN NEW.id = ${lider.id}
         BEGIN
           UPDATE characters SET time_points = time_points - 1, version = version + 1 WHERE id = ${druh.id};
           UPDATE activities SET started_at = started_at - ${shift}, ends_at = ends_at - ${shift},
             options = json_set(options, '$.skips', json_insert(COALESCE(json_extract(options, '$.skips'), json_array()), '$[#]', json('${record}')))
           WHERE kind = 'hunt' AND started_at = ${trip.started_at} AND json_extract(options, '$.party.id') = ${party.id} AND json_extract(options, '$.party.trip') = ${party.trip};
         END`,
      )
      .run();
    let first;
    try {
      first = await as('lider', 'POST', '/api/hunts/claim');
    } finally {
      await database.prepare('DROP TRIGGER IF EXISTS skip_meanwhile').run();
    }
    // The raced claim either pays (and takes the exploration away) or is
    // refused as "changed meanwhile"; the player taps again either way.
    assert.ok([200, 409].includes(first.status), JSON.stringify(first.data).slice(0, 300));
    const goldAfterFirst = (await row('Lider')).gold;
    const left = await database.prepare('SELECT started_at FROM activities WHERE character_id = ?').bind(lider.id).first();
    const second = await as('lider', 'POST', '/api/hunts/claim');
    const reports = (await database.prepare("SELECT activity_key FROM reports WHERE character_id = ? AND activity_key <> 'earlier'").bind(lider.id).all()).results;
    const goldAfterSecond = (await row('Lider')).gold;
    const story =
      `first claim ${first.status}, exploration left after it: ${left ? `started_at ${left.started_at} (was ${trip.started_at})` : 'none'}, ` +
      `second claim ${second.status}, reports ${JSON.stringify(reports.map((one) => one.activity_key))}, gold ${lider.gold} → ${goldAfterFirst} → ${goldAfterSecond}`;
    assert.equal(reports.length, 1, story);
    assert.equal([first.status, second.status].filter((status) => status === 200).length, 1, story);
    assert.equal(await database.prepare('SELECT 1 AS found FROM activities WHERE character_id = ?').bind(lider.id).first(), null, story);
  });
});

describe('review: a Drużyna member\'s own rumor from the Karczma', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });
  const cookies = {};
  const player = async (login, name) => {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, class_level = 30, gold = 100000 WHERE name = ?').bind(name).run();
  };
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const row = async (name) => (await db()).prepare('SELECT * FROM characters WHERE name = ?').bind(name).first();

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
  });

  // Druh buys a mug and hears of a place. Before 1.12.2026 the leader took
  // the party there and Druh's rumor was used up for the leader's fights;
  // since then Lider sets out with Druh's copy, which brings nothing and
  // uses nothing, and Druh's own trip with the party uses it.
  test("a member's rumor waits for its own trip, and that trip's fights use it", async () => {
    const bought = await as('druh', 'POST', '/api/settlement/tavern');
    assert.equal(bought.status, 200, JSON.stringify(bought.data).slice(0, 300));
    const told = JSON.parse((await row('Druh')).settlement).rumor;
    assert.equal(told.used, false);
    const went = await as('lider', 'POST', '/api/party/hunt', { areaId: told.areaId, minutes: 30 });
    assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 300));
    assert.deepEqual(went.data.went, ['Druh']);
    assert.equal(JSON.parse((await row('Druh')).settlement).rumor.used, false);
    const own = await as('druh', 'POST', '/api/party/hunt', { areaId: told.areaId, minutes: 30 });
    assert.equal(own.status, 201, JSON.stringify(own.data).slice(0, 300));
    const druh = await row('Druh');
    assert.equal(JSON.parse(druh.settlement).rumor.used, true);
    const options = JSON.parse((await (await db()).prepare('SELECT options FROM activities WHERE character_id = ?').bind(druh.id).first()).options);
    assert.ok(options.party.encounter.rumor > 1, JSON.stringify(options.party.encounter));
  });
});
