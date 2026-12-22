// The threat of a Drużyna's trip with the whole party (gracz (poz. 95),
// 24.11.2026: „żeby system przeliczał ryzyko wyprawy dla drużyny razem z
// innymi graczami w drużynie”): the engine's sample fights and trips with
// the other players beside the character (src/engine/threat.js, `partners`),
// and a member's threat of a place with "Z drużyną" (GET
// /api/hunts/options?party=1; src/server/parties.js: threatCrew): since
// 1.12.2026 any member's, with the copies of the others that would go, at
// full HP and without potions. Before, the leader's alone (926 B), then
// the leader's with the members free at that moment (24.11.2026).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { THREAT_LEVELS, canUse, createRng, faintChances, generateItem, threatSamples } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rng = createRng('party-threat');
const gear = (classId, level) =>
  content.slots
    .map(({ id: slot }) => content.bases.find((one) => one.slot === slot && !one.family && canUse(one.id, classId, content)))
    .filter(Boolean)
    .map((base) => generateItem({ baseId: base.id, level, rarityId: 'common' }, rng, content));

describe('the threat with the party (engine)', () => {
  const areaId = 'mossy-boulders';
  const level = 28;
  const character = newCharacter('warrior', { level, classLevel: level, points: { strength: 40, vitality: 40 } });
  const equipped = gear('warrior', level);
  const partners = [
    { character: newCharacter('mage', { level, classLevel: level, points: { intelligence: 60, vitality: 40 } }), equipped: gear('mage', level), name: 'Druh' },
    { character: newCharacter('archer', { level, classLevel: level, points: { agility: 60, vitality: 40 } }), equipped: gear('archer', level), name: 'Trzeci' },
  ];
  const chances = (samples) => faintChances({ character, equipped, areaId }, content, samples);
  const alone = threatSamples({ character, equipped, areaId }, content);
  const party = threatSamples({ character, equipped, areaId, partners }, content);

  test('the others beside the character make a trip safer than the character alone, and go on its trips', () => {
    const solo = chances(alone);
    const together = chances(party);
    assert.ok(solo[60] > 0.2, `alone: ${solo[60]}`);
    assert.ok(together[60] < solo[60] / 4, `together: ${together[60]}, alone: ${solo[60]}`);
    for (const minutes of Object.keys(solo)) assert.ok(together[minutes] <= solo[minutes], `${minutes} min`);
    // The party's trips are fought, as the companions' are, and since 1429 B
    // the character's alone too.
    assert.ok(alone.trips.length > 0);
    assert.ok(party.trips.length > 0);
  });

  test('the others setting out at a tenth of their HP make it more dangerous than at full HP', () => {
    // On a Trudna wyprawa: on a plain one this party's 4-hour trips here end
    // in a faint neither from full HP nor with the others at a tenth since
    // the creatures stand halfway (25.11.2026; from 24.11 only 2 of the 100
    // with the others tired), so nothing there would tell the two apart. On
    // a Trudna wyprawa 10% against 30%.
    const hard = true;
    const harder = (samples) => faintChances({ character, equipped, areaId, hard }, content, samples);
    const weak = threatSamples({ character, equipped, areaId, partners: partners.map((one) => ({ ...one, hpShare: 0.1 })), hard }, content);
    const tired = harder(weak);
    const fresh = harder(threatSamples({ character, equipped, areaId, partners, hard }, content));
    assert.ok(tired[240] > fresh[240], `${tired[240]} > ${fresh[240]}`);
  });

  test('a party trip goes without companions: they count no more beside the party', () => {
    const companion = { id: 1, classId: 'warrior', level, appearance: 'female', name: 'Dobrogost', gear: [] };
    const withCompanion = threatSamples({ character, equipped, areaId, partners, companions: [companion] }, content);
    assert.deepEqual(chances(withCompanion), chances(party));
  });
});

describe("a member's threat of a place with the party (API)", () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on' });
  const cookies = {};
  const sql = async (query, ...binds) => (await db()).prepare(query).bind(...binds);
  const player = async (login, name, classId) => {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId, appearance: 'female' } });
    await (await sql(`UPDATE characters SET level = 28, class_level = 28, points = '{"strength":40,"vitality":40,"intelligence":40,"agility":40}', hp_at = 0 WHERE name = ?`, name)).run();
  };
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const options = async (login, party) => {
    const answer = await as(login, 'GET', `/api/hunts/options?area=mossy-boulders${party ? '&party=1' : ''}`);
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    return answer.data.areas[0];
  };
  const rank = (level) => THREAT_LEVELS.indexOf(level);

  beforeEach(async () => {
    await player('lider', 'Lider', 'warrior');
    await player('druh', 'Druh', 'mage');
    await player('trzeci', 'Trzeci', 'archer');
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
    await as('trzeci', 'POST', '/api/party/accept', { partyId: data.party.id });
  });

  test('with "Z drużyną" any member sees the whole party\'s threat: no higher than its own, for every length', async () => {
    for (const login of ['lider', 'druh']) {
      const alone = await options(login);
      const together = await options(login, true);
      assert.equal(alone.party, undefined);
      assert.equal(together.party, true);
      for (const [minutes, level] of Object.entries(alone.threat)) assert.ok(rank(together.threat[minutes]) <= rank(level), `${login} ${minutes} min: ${together.threat[minutes]} / ${level}`);
      // By the chance itself, not its level: against the place's elite or
      // champion, met for sure (22.12.2026), three without gear fall as one
      // does; with them avoided the party goes on where one alone does not.
      for (const [minutes, chance] of Object.entries(alone.faint)) assert.ok(together.faint[minutes] <= chance, `${login} ${minutes} min: ${together.faint[minutes]} / ${chance}`);
      assert.ok(Object.keys(alone.faint).some((minutes) => together.faintAvoiding[minutes] < alone.faintAvoiding[minutes]), JSON.stringify([alone, together]).slice(0, 3000));
    }
  });

  test("the copies count as they would go: a member busy elsewhere counts all the same, at full HP; one out of the range does not", async () => {
    const all = await options('lider', true);
    assert.equal((await as('druh', 'POST', '/api/professions/gather', { herbs: ['comfrey'], minutes: 60 })).status, 201);
    // Wounded and busy, its copy goes at full HP: the threat as before.
    await (await sql("UPDATE characters SET hp = 1, hp_at = ? WHERE name = 'Druh'", Date.now())).run();
    assert.deepEqual((await options('lider', true)).threat, all.threat);
    // Out of the range, Trzeci's and Druh's copies stay home: the threat is
    // the character's own.
    await (await sql("UPDATE characters SET class_level = 59 WHERE name IN ('Druh', 'Trzeci')")).run();
    const none = await options('lider', true);
    assert.equal(none.party, undefined);
    assert.deepEqual(none.threat, (await options('lider')).threat);
  });
});
