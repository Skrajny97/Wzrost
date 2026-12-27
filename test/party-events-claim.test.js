// Zdarzenia drużynowe on the server (src/server/party-events.js; the
// author's 844 A, 845 A, 846 A, 847 B and 848, 12.11.2026), on a trip of
// the new Drużyny (1.12.2026; src/server/parties.js): the claim of the trip
// by the one who set out brings its party event; its choice gives that one
// a report of its own, with its gold, XP and relation, while the copies
// of the others fight in its fight and get nothing; nobody choosing, the
// event settles itself after 12 hours (the cron); an option that gives away
// a healing potion waits for one, and takes it; the boon goes on the next
// party trip of the one who earned it (characters.party_boon); and a result
// is never given twice. Each trip's seed is set to one that brings the
// event the test needs.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { partyEventFor, resolvePartyEvent } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTES = 30;
const texts = content.partyEvents.texts;

// The first trip seed that brings `eventId` (none: no event at all), with
// the outcome `outcomeId` of its option `optionId` when asked.
function seedFor(eventId, { optionId = null, outcomeId = null } = {}) {
  for (let i = 0; i < 20000; i++) {
    const seed = `test-trip-${i}`;
    const event = partyEventFor({ hunt: { result: 'success', minutes: MINUTES }, seed }, content);
    if ((event?.id ?? null) !== eventId) continue;
    if (optionId && resolvePartyEvent({ event, optionId, seed, areaId: 'windfalls-edge', level: 30, leaderId: 0, members: [] }, content).outcome !== outcomeId) continue;
    return seed;
  }
  throw new Error(`no seed for ${eventId}`);
}

describe("a Drużyna's party event on a trip with copies", () => {
  const { call, db, signUp, server } = useServer({ EVENTS: 'on' });
  const cookies = {};
  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds);
  // A strong level 30 character, not on its first exploration, at full HP.
  const player = async (login, name) => {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await sql(`UPDATE characters SET level = 30, class_level = 30, points = '{"strength":150,"vitality":140}', hp_at = 0 WHERE name = ?`, name)).run();
    await (await sql("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) SELECT id, 'earlier-' || id, 'hunt', 0, '{}', '{}' FROM characters WHERE name = ?", name)).run();
  };
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const row = async (name) => (await sql('SELECT * FROM characters WHERE name = ?', name)).first();
  const activity = async (name) => (await sql('SELECT a.* FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = ?', name)).first();
  const reports = async (name) => (await (await sql('SELECT r.id, r.kind FROM reports r JOIN characters c ON c.id = r.character_id WHERE c.name = ? ORDER BY r.id', name)).all()).results;
  const kept = async () => (await sql('SELECT * FROM party_events')).first();
  const cron = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  // Druh sets out with Lider's copy; its trip gets `seed`, and ends.
  const trip = async (seed) => {
    const went = await as('druh', 'POST', '/api/party/hunt', { areaId: 'windfalls-edge', minutes: MINUTES });
    assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 400));
    assert.deepEqual(went.data.went, ['Lider']);
    await (await sql("UPDATE activities SET options = json_set(options, '$.party.seed', ?)", seed)).run();
    await (await sql('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?', MINUTES * 60000, MINUTES * 60000)).run();
  };
  // The one 'party-event' report of `name`, as its Dziennik opens it.
  const eventReport = async (login, name) => {
    const own = (await reports(name)).find((one) => one.kind === 'party-event');
    assert.ok(own, `${name} has no party event report`);
    return (await as(login, 'GET', `/api/reports/${own.id}`)).data.report;
  };

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
  });

  test('the claim of the one who set out brings the event; its choice gives it a report of its own, the copy nothing', async () => {
    await trip(seedFor('wounded-hunter'));
    const before = { Lider: await row('Lider'), Druh: await row('Druh') };
    const shown = await as('druh', 'POST', '/api/hunts/claim');
    assert.equal(shown.status, 200, JSON.stringify(shown.data).slice(0, 400));
    const { event } = shown.data;
    assert.equal(event.id, 'wounded-hunter');
    assert.equal(event.note, 'Decydujesz za całe przymierze: Lider.');
    assert.deepEqual(
      event.options.map((option) => [option.id, option.locked ?? null]),
      [
        ['escort', null],
        ['potion', 'brak mikstury leczenia'],
        ['leave', null],
      ],
    );
    assert.ok(await activity('Druh'));
    const waiting = await kept();
    assert.equal(waiting.leader_name, 'Druh');
    const members = JSON.parse(waiting.members);
    assert.deepEqual(
      members.map((one) => [one.name, one.copy ?? false]),
      [
        ['Druh', false],
        ['Lider', true],
      ],
    );
    // The copy as it set out, for the event's fight, and the HP of each with
    // the most it had then.
    assert.equal(members[1].character.level, 30);
    for (const one of members) assert.ok(one.hpEnd > 0 && one.hpEnd <= one.maxHp, JSON.stringify([one.name, one.hpEnd, one.maxHp]));
    assert.equal((await as('druh', 'POST', '/api/hunts/claim', { choice: 'fly' })).data.error.code, 'invalid_choice');
    const chosen = await as('druh', 'POST', '/api/hunts/claim', { choice: 'escort' });
    assert.equal(chosen.status, 200, JSON.stringify(chosen.data).slice(0, 400));
    const line = 'Zdarzenie przymierza: Ranny łowca. Wybrana droga: Odprowadzamy go do osady. Wynik jest w osobnym raporcie w Dzienniku.';
    assert.ok(chosen.data.report.system.includes(line), JSON.stringify(chosen.data.report.system));
    const settled = await kept();
    assert.deepEqual([settled.choice, settled.chosen_by, settled.applied], ['escort', 'leader', 1]);
    const result = JSON.parse(settled.result);
    const report = await eventReport('druh', 'Druh');
    assert.equal(report.resultText, 'Wybrana droga: Odprowadzamy go do osady.');
    assert.equal(report.summary.gold, result.members[before.Druh.id].gold);
    assert.deepEqual(JSON.parse((await row('Druh')).settlement).relations, { tanner: 15 });
    // Below level 100 the Osada's oak sleeps, so not a word of its acorns.
    assert.ok(!report.system.some((line) => line.includes('żołędzia')), JSON.stringify(report.system));
    assert.equal((await row('Druh')).gold, before.Druh.gold + chosen.data.report.summary.gold + result.members[before.Druh.id].gold);
    // The copy's member gets nothing: no report, its gold and relations as before.
    assert.equal((await reports('Lider')).filter((one) => one.kind !== 'hunt').length, 0);
    assert.equal((await row('Lider')).gold, before.Lider.gold);
    assert.equal(JSON.parse((await row('Lider')).settlement ?? '{}').relations, undefined);
  });

  test('nobody chose in 12 hours: the cron settles it with the careful option, for the one who set out', async () => {
    await trip(seedFor('wounded-hunter'));
    assert.equal((await as('druh', 'POST', '/api/hunts/claim')).data.event.id, 'wounded-hunter');
    const waiting = await kept();
    await cron(waiting.auto_at - 3600000);
    assert.equal((await kept()).choice, null);
    await cron(waiting.auto_at + 1000);
    const settled = await kept();
    assert.deepEqual([settled.choice, settled.chosen_by, settled.applied], ['escort', 'auto', 1]);
    assert.equal((await eventReport('druh', 'Druh')).resultText, 'Nikt nie wybrał w ciągu 12 godzin, więc przymierze wybrało najostrożniej: Odprowadzamy go do osady.');
    assert.equal((await reports('Lider')).filter((one) => one.kind === 'party-event').length, 0);
    const claim = await as('druh', 'POST', '/api/hunts/claim');
    assert.equal(claim.data.event, undefined);
    assert.ok(
      claim.data.report.system.includes('Zdarzenie przymierza: Ranny łowca. Nikt nie wybrał w ciągu 12 godzin, więc przymierze wybrało najostrożniej: Odprowadzamy go do osady. Wynik jest w osobnym raporcie w Dzienniku.'),
      JSON.stringify(claim.data.report.system),
    );
  });

  test('an option that gives away a healing potion waits for one, and takes the best', async () => {
    await trip(seedFor('wounded-hunter'));
    const refused = await as('druh', 'POST', '/api/hunts/claim', { choice: 'potion' });
    assert.equal(refused.data.error.code, 'no_potion');
    await (await sql(`UPDATE characters SET potions = '{"healing":2,"lesser-healing":1}' WHERE name = 'Druh'`)).run();
    const chosen = await as('druh', 'POST', '/api/hunts/claim', { choice: 'potion' });
    assert.equal(chosen.status, 200, JSON.stringify(chosen.data).slice(0, 400));
    assert.deepEqual(JSON.parse((await row('Druh')).potions), { healing: 1, 'lesser-healing': 1 });
    assert.deepEqual(JSON.parse((await row('Druh')).settlement).relations, { tanner: 30 });
    assert.equal(JSON.parse((await row('Lider')).settlement ?? '{}').relations, undefined);
  });

  test("the boon goes on the next party trip of the one who earned it: a shorter wait, more XP and gold, once", async () => {
    await trip(seedFor('campfire-tales'));
    assert.equal((await as('druh', 'POST', '/api/hunts/claim', { choice: 'listen' })).status, 200);
    assert.deepEqual(JSON.parse((await row('Druh')).party_boon), { xp: 0.1 });
    assert.equal((await row('Lider')).party_boon, null);
    await (await sql(`UPDATE characters SET party_boon = '{"haste":0.1,"xp":0.1,"gold":0.1}' WHERE name = 'Druh'`)).run();
    // Its own exploration alone keeps it for a party trip.
    assert.equal((await as('druh', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: MINUTES })).status, 201);
    assert.equal(JSON.parse((await activity('Druh')).options).party, undefined);
    await as('druh', 'POST', '/api/hunts/cancel');
    assert.equal((await as('druh', 'POST', '/api/party/hunt', { areaId: 'windfalls-edge', minutes: MINUTES })).status, 201);
    assert.equal((await row('Druh')).party_boon, null);
    const going = await activity('Druh');
    assert.equal(going.ends_at - going.started_at, MINUTES * 60000 * 0.9);
    assert.deepEqual(JSON.parse(going.options).party.boon, { haste: 0.1, xp: 0.1, gold: 0.1 });
    await (await sql("UPDATE activities SET options = json_set(options, '$.party.seed', ?)", seedFor(null))).run();
    await (await sql('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?', MINUTES * 60000, MINUTES * 60000)).run();
    const { report } = (await as('druh', 'POST', '/api/hunts/claim')).data;
    const fights = report.fights.reduce((sum, fight) => sum + fight.xp, 0);
    assert.ok(fights > 0);
    assert.equal(report.summary.xp, Math.round(fights * 1.1));
    for (const line of ['Premia przymierza: ta wyprawa była o 10% krótsza.', 'Premia przymierza: +10% PD z tej wyprawy.', 'Premia przymierza: +10% złota z tej wyprawy.']) {
      assert.ok(report.system.includes(line), JSON.stringify(report.system));
    }
    assert.equal((await as('druh', 'POST', '/api/party/hunt', { areaId: 'windfalls-edge', minutes: MINUTES })).status, 201);
    assert.equal(JSON.parse((await activity('Druh')).options).party.boon, undefined);
  });

  test('a result is given once: settled again, or given again, nobody gets it twice', async () => {
    await trip(seedFor('rope-bridge', { optionId: 'ford', outcomeId: 'cache' }));
    assert.equal((await as('druh', 'POST', '/api/hunts/claim', { choice: 'ford' })).status, 200);
    const settled = await kept();
    const given = await row('Druh');
    const count = (await reports('Druh')).length;
    await (await sql('UPDATE party_events SET applied = 0')).run();
    await cron(settled.resolved_at + 120000);
    assert.equal((await kept()).applied, 1);
    await (await sql('UPDATE party_events SET choice = NULL, chosen_by = NULL, result = NULL, resolved_at = NULL, applied = 0')).run();
    await cron(settled.auto_at + 1000);
    const now = await row('Druh');
    assert.deepEqual([now.gold, now.xp, now.level], [given.gold, given.xp, given.level]);
    assert.equal((await reports('Druh')).length, count);
    assert.equal((await reports('Lider')).filter((one) => one.kind === 'party-event').length, 0);
  });

  test("a fight of the whole party: the copy fights beside the one who set out, which alone gets its XP, gold and materials, or faints", async () => {
    await trip(seedFor('smugglers-camp'));
    const before = { Lider: await row('Lider'), Druh: await row('Druh') };
    assert.equal((await as('druh', 'POST', '/api/hunts/claim', { choice: 'attack' })).status, 200);
    const result = JSON.parse((await kept()).result);
    assert.equal(result.kind, 'fight');
    const report = await eventReport('druh', 'Druh');
    assert.deepEqual(
      report.fights[0].allies.map((ally) => ally.name),
      ['Druh', 'Lider'],
    );
    assert.equal(report.summary.xp, result.members[before.Druh.id].xp);
    const lider = await row('Lider');
    assert.deepEqual([lider.gold, lider.xp, lider.hp, lider.materials], [before.Lider.gold, before.Lider.xp, before.Lider.hp, before.Lider.materials]);
  });

  test('a trip that brings no event claims as ever: no event, no line', async () => {
    await trip(seedFor(null));
    const claim = await as('druh', 'POST', '/api/hunts/claim');
    assert.equal(claim.data.event, undefined);
    assert.ok(!claim.data.report.system.some((line) => line.startsWith(texts.reportTitle)));
    assert.equal(await kept(), null);
  });

  test('a Szybkie or a Błyskawiczne polowanie with the echoes ends in no party event: its report comes at once (4.12.2026)', async () => {
    // A trip whose seed brings one, marked as a quick one (hunts.js:
    // quickHunt claims it as it starts).
    await trip(seedFor('wounded-hunter'));
    await (await sql("UPDATE activities SET options = json_set(options, '$.quick', json('true'))")).run();
    const claim = await as('druh', 'POST', '/api/hunts/claim');
    assert.equal(claim.status, 200, JSON.stringify(claim.data).slice(0, 400));
    assert.equal(claim.data.event, undefined);
    assert.deepEqual(claim.data.report.party, ['Druh', 'Lider']);
    assert.ok(!claim.data.report.system.some((line) => line.startsWith(texts.reportTitle)));
    assert.equal(await kept(), null);
  });
});
