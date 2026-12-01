// What each member of a Drużyna is doing and until when, and whether its
// player is in the game (the author, 25.11.2026, on the report of gracz (poz.
// 120): „powinno być widoczne co robi dany gracz z drużyny i dlaczego nie
// może iść na wyprawę”). The server names each busy member's activity
// (src/server/parties.js, memberDoing), and the page says it under the
// member's name in the Drużyna and by its name in the Walka's box „Z
// drużyną” (src/client/party-doing.js). Since 1.12.2026 none of it keeps a
// member's copy home (every member sets out with copies of the others): it
// says only what the member does now.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { clockAt, doingText, presenceText } from '../src/client/party-doing.js';
import { dateTimeFormat, timeFormat } from '../src/client/format.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const clock = (at) => timeFormat.format(new Date(at));

describe("a member's words on the page", () => {
  const now = Date.UTC(2026, 10, 25, 11, 59);

  test('what it is doing, with when it is free again', () => {
    const until = now + 32 * MINUTE;
    const at = clock(until);
    assert.equal(doingText({ status: 'free' }, now), 'bez zajęć');
    const trip = { status: 'away', doing: { kind: 'trip', place: 'Smolne Doły', until } };
    assert.equal(doingText(trip, now), `na wyprawie przymierza: Smolne Doły, wróci o ${at}`);
    // The Walka's line leaves the place out.
    assert.equal(doingText(trip, now, { place: false }), `na wyprawie przymierza, wróci o ${at}`);
    assert.equal(doingText({ status: 'away', doing: { kind: 'hunt', place: 'Smolne Doły', until } }, now), `na własnej wyprawie: Smolne Doły, wróci o ${at}`);
    assert.equal(doingText({ status: 'working', doing: { kind: 'work', profession: 'Zielarstwo', until } }, now), `pracuje w profesji Zielarstwo do ${at}`);
    assert.equal(doingText({ status: 'working', doing: { kind: 'work', until } }, now), `pracuje w profesji do ${at}`);
    assert.equal(doingText({ status: 'meditating', doing: { kind: 'cultivation', until } }, now), `medytuje w Kultywacji do ${at}`);
  });

  test('a time 12 hours away or more has its day too', () => {
    assert.equal(clockAt(now + 11 * HOUR, now), timeFormat.format(new Date(now + 11 * HOUR)));
    assert.equal(clockAt(now + 30 * HOUR, now), dateTimeFormat.format(new Date(now + 30 * HOUR)));
    assert.notEqual(clockAt(now + 30 * HOUR, now), clockAt(now + 6 * HOUR, now));
  });

  test('whether its player is in the game, or since when it is away', () => {
    assert.equal(presenceText({ online: true, seenAt: now }, now), 'w grze');
    assert.equal(presenceText({ online: false, playsOther: true, seenAt: now }, now), 'gra teraz inną postacią');
    assert.equal(presenceText({ online: false, seenAt: now - 25 * MINUTE }, now), 'poza grą od 25 min');
    assert.equal(presenceText({ online: false, seenAt: now - 3 * HOUR }, now), 'poza grą od 3 godz.');
    assert.equal(presenceText({ online: false, seenAt: now - 30 * HOUR }, now), 'poza grą od wczoraj');
    assert.equal(presenceText({ online: false, seenAt: now - 12 * 24 * HOUR }, now), 'poza grą od 12 dni');
    assert.equal(presenceText({ online: false, seenAt: null }, now), null);
  });
});

describe('the Drużyna says what each member is doing', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on' });
  const cookies = {};
  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds);
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const activity = async (name) => (await sql('SELECT a.* FROM activities a JOIN characters c ON c.id = a.character_id WHERE c.name = ?', name)).first();
  const member = async (name) => (await as('lider', 'GET', '/api/party')).data.party.members.find((one) => one.name === name);
  // The account of `name` last seen `ago` ms before now.
  const seen = async (name, ago) => (await sql('UPDATE users SET seen_at = ? WHERE id = (SELECT user_id FROM characters WHERE name = ?)', Date.now() - ago, name)).run();
  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await (await sql('UPDATE characters SET level = 30, class_level = 30 WHERE name = ?', name)).run();
  }
  const join = async (login, name) => {
    const { data } = await as('lider', 'POST', '/api/party/invite', { name });
    assert.equal((await as(login, 'POST', '/api/party/accept', { partyId: data.party.id })).status, 200);
  };

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
    await player('trzeci', 'Trzeci');
  });

  test("a profession's work names the profession, a Kultywacja its end; each says whether its player is in the game", async () => {
    await join('druh', 'Druh');
    await join('trzeci', 'Trzeci');
    assert.equal((await as('druh', 'POST', '/api/professions/gather', { herbs: ['comfrey'], minutes: 60 })).status, 201);
    assert.equal((await as('trzeci', 'POST', '/api/cultivation', { minutes: 30 })).status, 201);
    await seen('Druh', 25 * MINUTE);
    await seen('Trzeci', 10000);
    const { members } = (await as('lider', 'GET', '/api/party')).data.party;
    const [lider, druh, trzeci] = members;
    assert.deepEqual([lider.name, lider.status, lider.doing], ['Lider', 'free', undefined]);
    assert.equal(druh.status, 'working');
    assert.deepEqual(druh.doing, { kind: 'work', profession: content.professionsById.herbalism.name, until: (await activity('Druh')).ends_at });
    assert.equal(trzeci.status, 'meditating');
    assert.deepEqual(trzeci.doing, { kind: 'cultivation', until: (await activity('Trzeci')).ends_at });
    // Druh's player away for 25 minutes, Trzeci's in the game.
    assert.deepEqual([druh.online, druh.playsOther], [false, undefined]);
    assert.ok(Math.abs(Date.now() - 25 * MINUTE - druh.seenAt) < MINUTE);
    assert.deepEqual([trzeci.online, trzeci.playsOther], [true, undefined]);
    // A player playing another of its characters now: not in the game with
    // this one, but there (its copy goes all the same).
    await (await sql("UPDATE characters SET role = 'aside' WHERE name = 'Trzeci'")).run();
    const aside = await member('Trzeci');
    assert.deepEqual([aside.online, aside.playsOther], [false, true]);
    // The Walka's box „Z drużyną”, as the other's page says it.
    const now = Date.now();
    assert.equal(doingText(druh, now, { place: false }), `pracuje w profesji Zielarstwo do ${clock(druh.doing.until)}`);
    assert.equal(doingText(trzeci, now, { place: false }), `medytuje w Kultywacji do ${clock(trzeci.doing.until)}`);
    assert.equal(presenceText(druh, now), 'poza grą od 25 min');
  });

  test("a member on its own party trip says so, with its place; one on an exploration of its own says that; neither keeps a copy home", async () => {
    await join('druh', 'Druh');
    await join('trzeci', 'Trzeci');
    assert.equal((await as('trzeci', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 30 })).status, 201);
    const went = await as('druh', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 });
    assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 400));
    assert.deepEqual(went.data.went, ['Lider', 'Trzeci']);
    const trip = await activity('Druh');
    const { members } = (await as('lider', 'GET', '/api/party')).data.party;
    const [lider, druh, trzeci] = members;
    assert.deepEqual([lider.status, lider.doing], ['free', undefined]);
    assert.equal(druh.status, 'away');
    assert.deepEqual(druh.doing, { kind: 'trip', place: content.areasById['mossy-boulders'].name, until: trip.ends_at });
    assert.deepEqual(trzeci.doing, { kind: 'hunt', place: content.areasById['windfalls-edge'].name, until: (await activity('Trzeci')).ends_at });
    assert.equal(doingText(druh, Date.now()), `na wyprawie przymierza: Omszałe Głazy, wróci o ${clock(trip.ends_at)}`);
    assert.equal(doingText(trzeci, Date.now()), `na własnej wyprawie: Skraj Wiatrołomów, wróci o ${clock(trzeci.doing.until)}`);
    // Lider sets out with both copies all the same.
    const next = await as('lider', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 });
    assert.equal(next.status, 201, JSON.stringify(next.data).slice(0, 400));
    assert.deepEqual(next.data.went, ['Druh', 'Trzeci']);
  });
});
