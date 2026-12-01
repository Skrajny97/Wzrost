// What came before the new Drużyny of 1.12.2026 and is still under way as
// they come (DECISIONS.md, „Nowe drużyny: każdy wyrusza sam z kopiami
// pozostałych”): a Drużyna's trip of before, every member on an exploration
// of its own with one shared roster and timer, still finishes, is claimed
// for all who went at once (hunts.js: claimTrip), skipped for all (time.js,
// trips.js) and left by one called back; an exploration that took a
// mercenary along still fights beside it (its own options.partners); and
// the migration settles the Karczma's mercenaries and moves a party's boon
// to its members (migrations/0177_parties_with_copies.sql).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('a Drużyna\'s trip of before 1.12.2026, under way as the new parties came', () => {
  const { call, db, signUp } = useServer();
  const cookies = {};
  const sql = async (query, ...binds) => (await db()).prepare(query).bind(...binds);
  const player = async (login, name) => {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await sql(`UPDATE characters SET level = 30, class_level = 30, points = '{"strength":150,"vitality":140}' WHERE name = ?`, name)).run();
    // Not its first exploration, which goes its own way.
    await (await sql("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) SELECT id, 'earlier-' || id, 'hunt', 0, '{}', '{}' FROM characters WHERE name = ?", name)).run();
  };
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const idOf = async (name) => (await (await sql('SELECT id FROM characters WHERE name = ?', name)).first()).id;
  const hunts = async () =>
    (await (await sql("SELECT c.name, a.started_at, a.ends_at, a.options FROM activities a JOIN characters c ON c.id = a.character_id WHERE a.kind = 'hunt' ORDER BY c.name")).all()).results.map((row) => ({
      ...row,
      options: JSON.parse(row.options),
    }));

  // The trip as the leader's setting out wrote it then: an exploration of
  // each who went, with the trip's crew (no `copies`), `ago` ms in.
  async function legacyTrip(ago = 0) {
    const ids = { Lider: await idOf('Lider'), Druh: await idOf('Druh') };
    const party = (await (await sql('SELECT party_id FROM party_members WHERE character_id = ?', ids.Lider)).first()).party_id;
    const now = Date.now() - ago;
    const crew = {
      id: party,
      leader: 'Lider',
      names: ['Lider', 'Druh'],
      trip: now,
      looks: ['Lider', 'Druh'].map((name) => ({ id: ids[name], name, classId: 'warrior', appearance: 'female' })),
      seed: 'legacy-trip',
      roster: ['Lider', 'Druh'].map((name) => ({ id: ids[name], name, character: newCharacter('warrior', { level: 30, classLevel: 30, points: { strength: 150, vitality: 140 } }), equipped: [], hp: 900, windows: {}, trophies: {} })),
      encounter: { avoidRare: false, seekRare: false, rumor: 1, tracked: [], unknown: [], met: [] },
    };
    for (const name of ['Lider', 'Druh']) {
      const options = { begun: now, levels: { level: 30, classLevel: 30 }, party: crew };
      await (
        await sql(
          "INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'hunt', 'windfalls-edge', 30, ?, ?, ?, 900, ?)",
          ids[name],
          now,
          now + 1800000,
          `own-${name}`,
          JSON.stringify(options),
        )
      ).run();
    }
  }

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
  });

  test('its first claim claims it for all who went, as the shared report did', async () => {
    await legacyTrip(1800000 + 5000);
    const claimed = await as('lider', 'POST', '/api/hunts/claim');
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 400));
    assert.equal(claimed.data.report.partyClaim.by, 'Lider');
    assert.deepEqual(
      claimed.data.report.partyClaim.members.map((one) => one.name),
      ['Lider', 'Druh'],
    );
    // Druh's too: its exploration is over, its report in its Dziennik and
    // marked on its Walka.
    assert.deepEqual(await hunts(), []);
    const report = await (await sql("SELECT r.id FROM reports r JOIN characters c ON c.id = r.character_id WHERE c.name = 'Druh' AND r.kind = 'hunt' AND r.data != '{}'")).first();
    assert.deepEqual((await as('druh', 'GET', '/api/character')).data.character.partyReport, { id: report.id, by: 'Lider' });
  });

  test('its "Przewiń" moves every exploration of it, and the others hear who skipped; one called back leaves the others\' roster', async () => {
    await legacyTrip();
    const { character } = (await as('lider', 'GET', '/api/character')).data;
    assert.equal(character.activity.party.copies, undefined);
    assert.deepEqual(character.activity.party.walkers.map((one) => one.name), ['Druh']);
    const before = Object.fromEntries((await hunts()).map((row) => [row.name, row.ends_at]));
    await (await sql("UPDATE characters SET time_points = 10 WHERE name = 'Druh'")).run();
    assert.equal((await as('druh', 'POST', '/api/time/skip', { target: 'activity' })).status, 200);
    const after = Object.fromEntries((await hunts()).map((row) => [row.name, row.ends_at]));
    assert.deepEqual([before.Lider - after.Lider, before.Druh - after.Druh], [600000, 600000]);
    assert.deepEqual((await as('lider', 'GET', '/api/character')).data.character.activity.party.skips.map((skip) => [skip.name, skip.minutes]), [['Druh', 10]]);
    assert.equal((await as('druh', 'POST', '/api/hunts/cancel')).status, 200);
    const [lider] = await hunts();
    assert.deepEqual([lider.name, lider.options.party.names, lider.options.party.roster.map((one) => one.name)], ['Lider', ['Lider'], ['Lider']]);
  });

  test('an exploration that took a mercenary along still fights beside it to its end', async () => {
    const id = await idOf('Lider');
    const start = Date.now() - 1800000 - 5000;
    const partner = { id: 999, name: 'Najemnik', character: newCharacter('mage', { level: 30, classLevel: 30, points: { intelligence: 150, vitality: 140 } }), equipped: [], hp: 700 };
    const options = { begun: start, levels: { level: 30, classLevel: 30 }, partners: [partner], mercenary: { id: 999, name: 'Najemnik', gold: 120 } };
    await (
      await sql(
        "INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'hunt', 'windfalls-edge', 30, ?, ?, 'hired', 900, ?)",
        id,
        start,
        start + 1800000,
        JSON.stringify(options),
      )
    ).run();
    assert.equal((await as('lider', 'GET', '/api/character')).data.character.activity.kind, 'hunt');
    const claimed = await as('lider', 'POST', '/api/hunts/claim');
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 400));
    assert.ok(claimed.data.report.fights.some((fight) => fight.allies.some((ally) => ally.name === 'Najemnik')));
  });
});

describe('the migration of the new Drużyny (0177)', () => {
  const { call, db, signUp } = useServer();
  const sql = async (query, ...binds) => (await db()).prepare(query).bind(...binds);
  // Its statements but the column it adds, which the tests' database has.
  const migrate = async () => {
    const text = readFileSync(new URL('../migrations/0177_parties_with_copies.sql', import.meta.url), 'utf8').replace(/^\s*--.*$/gm, '');
    for (const statement of text.split(';').map((one) => one.trim()).filter((one) => one && !one.startsWith('ALTER'))) await (await sql(statement)).run();
  };
  const player = async (login, name) => {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' } });
    await (await sql('UPDATE characters SET level = 30, class_level = 30, gold = 1000 WHERE name = ?', name)).run();
    return (await (await sql('SELECT id FROM characters WHERE name = ?', name)).first()).id;
  };

  test("a hired service is paid in full and every offer ends; a party's boon goes to each member", async () => {
    const hired = await player('najemna', 'Najemna');
    const offering = await player('wolna', 'Wolna');
    const hirer = await player('lider', 'Lider');
    const member = await player('druh', 'Druh');
    const now = Date.now();
    const service = JSON.stringify({ perHour: 100, hired: { by: hirer, name: 'Lider', area: 'Skraj Wiatrołomów', at: now, gold: 150 } });
    await (await sql("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'mercenary', '', 240, ?, ?, '', 100, ?)", hired, now, now + 3600000, service)).run();
    await (await sql("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'mercenary', '', 240, ?, ?, '', 100, ?)", offering, now, now + 3600000, '{"perHour":80}')).run();
    await (await sql('INSERT INTO parties (leader_id, created_at, boon) VALUES (?, 1, ?)', hirer, '{"xp":0.1,"haste":0.05}')).run();
    await (await sql('INSERT INTO party_members (character_id, party_id, joined_at) SELECT ?, id, 1 FROM parties', hirer)).run();
    await (await sql('INSERT INTO party_members (character_id, party_id, joined_at) SELECT ?, id, 2 FROM parties', member)).run();
    const versions = Object.fromEntries((await (await sql('SELECT id, version FROM characters')).all()).results.map((row) => [row.id, row.version]));
    await migrate();
    const rows = Object.fromEntries((await (await sql('SELECT id, gold, version, party_boon FROM characters')).all()).results.map((row) => [row.id, row]));
    assert.equal(rows[hired].gold, 1150);
    assert.equal(rows[hired].version, versions[hired] + 1);
    assert.equal(rows[offering].gold, 1000);
    assert.equal((await (await sql("SELECT COUNT(*) AS count FROM activities WHERE kind = 'mercenary'")).first()).count, 0);
    assert.deepEqual(JSON.parse(rows[hirer].party_boon), { xp: 0.1, haste: 0.05 });
    assert.deepEqual(JSON.parse(rows[member].party_boon), { xp: 0.1, haste: 0.05 });
    assert.equal(rows[hired].party_boon, null);
    assert.equal((await (await sql('SELECT boon FROM parties')).first()).boon, null);
    // A second run changes nothing.
    await migrate();
    assert.equal((await (await sql('SELECT gold FROM characters WHERE id = ?', hired)).first()).gold, 1150);
  });
});
