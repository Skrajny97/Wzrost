// Drużyny (src/server/parties.js): from character level 10 (642 B), up to three
// characters of different players. Since 1.12.2026 every member sets out
// alone whenever it likes, with copies of the others made at that "Wyrusz"
// (the author: „każdy może wyruszać samemu tak naprawdę, klonując w gruncie
// rzeczy resztę postaci z drużyny”; the plan 1286): one exploration of its
// own, the copies beside it at full HP and without potions, gaining
// nothing; the others keep doing their own things. The founder only invites,
// cancels invitations, removes members and hands its role over (1285).
// Two characters fit when their class levels differ by at most 30, or 50
// above the lower one's 100th (engine partyFits): a joining fits every
// member, a departure takes only the copies that fit the one who sets out,
// and nobody leaves the party for its level.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { huntWait, partyFits, partyGap, partyRange, partySpread, partyTripXpShare, simulateHunt } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';

// The harder explorations from the 10th level (balance.challenge) aside, and
// every creature a third as strong: these fights test something else.
const mild = (monster) => ({ ...monster, hpFactor: monster.hpFactor / 3, attack: { ...monster.attack, damageFactor: monster.attack.damageFactor / 3 } });
const calm = {
  ...content,
  monstersById: Object.fromEntries(Object.entries(content.monstersById).map(([id, monster]) => [id, mild(monster)])),
  balance: { ...content.balance, challenge: { ...content.balance.challenge, fromLevel: Infinity } },
};
import { useServer } from './helpers/server.js';

describe('a party in the engine', () => {
  test('the class levels fit within 30, and within 50 once the lower one is above 100 (the author, 1.12.2026)', () => {
    const { classSpread, highClassSpread } = content.balance.parties;
    assert.deepEqual([classSpread, highClassSpread], [30, { above: 100, spread: 50 }]);
    assert.equal(partySpread(100, content), 30);
    assert.equal(partySpread(101, content), 50);
    assert.ok(partyFits(70, 100, content));
    assert.ok(!partyFits(69, 100, content));
    assert.ok(partyFits(100, 130, content));
    assert.ok(!partyFits(100, 131, content));
    assert.ok(partyFits(101, 151, content));
    assert.ok(!partyFits(101, 152, content));
    assert.ok(partyFits(150, 200, content) && partyFits(200, 150, content));
    assert.deepEqual(partyGap(100, 131, content), { gap: 31, most: 30 });
    assert.deepEqual(partyGap(160, 101, content), { gap: 59, most: 50 });
    assert.equal(partyGap(60, 30, content), null);
    // Whoever may join every member of `levels`: from the lowest that fits
    // the highest of them to the highest that fits the lowest.
    assert.deepEqual(partyRange([30], content), { from: 1, to: 60 });
    assert.deepEqual(partyRange([120], content), { from: 90, to: 170 });
    assert.deepEqual(partyRange([140], content), { from: 101, to: 190 });
    assert.deepEqual(partyRange([200], content), { from: 150, to: 250 });
    assert.deepEqual(partyRange([30, 50], content), { from: 20, to: 60 });
    // Members far apart (one grew out of the range) leave no place between them.
    const apart = partyRange([30, 100], content);
    assert.ok(apart.from > apart.to);
    // Each level of the range fits every member, and the next ones out do not.
    for (const levels of [[30], [120], [140], [200], [90, 125]]) {
      const { from, to } = partyRange(levels, content);
      for (const level of [from, to]) assert.ok(levels.every((one) => partyFits(level, one, content)), `${level} ${levels}`);
      for (const level of [from - 1, to + 1].filter((one) => one >= 1)) assert.ok(!levels.every((one) => partyFits(level, one, content)), `${level} ${levels}`);
    }
  });

  test('the copies fight beside the character and, since 1.12.2026, take none of its XP (parties.xpCost 0)', () => {
    // The author, 1.12.2026: „usuń z gry karę doświadczenia za grę w przymierzu” (1284 A was 0.045).
    const { xpCost } = content.balance.parties;
    assert.equal(xpCost, 0);
    assert.equal(partyTripXpShare(1, content), 1);
    assert.equal(partyTripXpShare(2, content), 1 - xpCost);
    assert.equal(partyTripXpShare(3, content), 1 - 2 * xpCost);
    const character = newCharacter('warrior', { level: 30, classLevel: 30 });
    const copy = { id: 7, name: 'Druh', character: newCharacter('mage', { level: 30, classLevel: 30 }), equipped: [], hp: 400, copy: true, windows: {}, trophies: {} };
    const base = { character, equipped: [], hp: 500, name: 'Lider', areaId: 'mossy-boulders', minutes: 60, seed: 'party' };
    const together = simulateHunt({ ...base, roster: [{ id: 1, name: 'Lider', character, equipped: [], hp: 500 }, copy], self: 1, lootSeed: 'own' }, calm);
    assert.ok(together.fights[0].allies.some((unit) => unit.name === 'Druh' && unit.classId === 'mage'));
    assert.deepEqual(together.partners.map((one) => one.id), [7]);
  });
});

describe('Drużyna through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on' });
  const cookies = {};

  async function player(login, name, { level = 30, classLevel = 30 } = {}) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ?, class_level = ? WHERE name = ?').bind(level, classLevel, name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const idOf = async (name) => (await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
  const sql = async (text, ...binds) => (await db()).prepare(text).bind(...binds);
  // A party of the founder Lider with those named, who join at once.
  async function party(...names) {
    let id = null;
    for (const name of names) {
      const invited = await as('lider', 'POST', '/api/party/invite', { name });
      assert.equal(invited.status, 200, JSON.stringify(invited.data));
      id = invited.data.party.id;
    }
    for (const name of names) assert.equal((await as(name.toLowerCase(), 'POST', '/api/party/accept', { partyId: id })).status, 200);
    return id;
  }
  const activities = async () =>
    (await (await sql('SELECT c.name, a.kind, a.started_at, a.ends_at, a.options FROM activities a JOIN characters c ON c.id = a.character_id ORDER BY c.name')).all()).results.map((row) => ({
      ...row,
      options: JSON.parse(row.options ?? '{}'),
    }));
  const pass = async (ms) => (await sql('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?', ms, ms)).run();

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
  });

  test('the Drużyna opens at character level 10', async () => {
    await (await sql("UPDATE characters SET level = 9, class_level = 9 WHERE name = 'Druh'")).run();
    const locked = await as('druh', 'GET', '/api/party');
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'locked');
    assert.match(locked.data.error.message, /poziomie postaci 10\./);
    const invited = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    assert.equal(invited.data.error.code, 'target_locked');
    await (await sql("UPDATE characters SET level = 10, class_level = 10 WHERE name IN ('Druh', 'Lider')")).run();
    const open = await as('druh', 'GET', '/api/party');
    assert.equal(open.status, 200, JSON.stringify(open.data));
    assert.equal(open.data.unlockLevel, 10);
    assert.equal((await as('lider', 'POST', '/api/party/invite', { name: 'Druh' })).status, 200);
  });

  test('any member sets out with copies of the others: one exploration of its own, the others untouched', async () => {
    const invited = await as('lider', 'POST', '/api/party/invite', { name: 'druh' });
    assert.equal(invited.status, 200, JSON.stringify(invited.data));
    assert.deepEqual(invited.data.party.invited.map((one) => one.name), ['Druh']);
    assert.equal(invited.data.party.members[0].leader, true);
    assert.equal((await as('druh', 'GET', '/api/chat/latest')).data.partyInvites, 1);
    const seen = await as('druh', 'GET', '/api/party');
    const joined = await as('druh', 'POST', '/api/party/accept', { partyId: seen.data.invites[0].partyId });
    assert.equal(joined.status, 200, JSON.stringify(joined.data));
    assert.equal(joined.data.text, 'Jesteś w przymierzu. Gdy wyruszysz na wyprawę, pójdą z Tobą echa sprzymierzeńców.');
    assert.deepEqual(
      joined.data.party.members.map((one) => [one.name, one.leader, one.copy ?? null]),
      [
        ['Lider', true, { goes: true }],
        ['Druh', false, null],
      ],
    );
    // The share of the XP the copies take, for "Jak to działa?": none since 1.12.2026.
    assert.deepEqual(joined.data.copiesXp, { one: 0, two: 0 });
    const before = await (await sql("SELECT xp, gold, hp, version FROM characters WHERE name = 'Lider'")).first();
    // The member, not the founder, sets out.
    const went = await as('druh', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    assert.deepEqual([went.data.went, went.data.left], [['Lider'], []]);
    const rows = await activities();
    assert.deepEqual(
      rows.map((row) => [row.name, row.kind]),
      [['Druh', 'hunt']],
    );
    const { party: crew } = rows[0].options;
    assert.equal(crew.copies, true);
    assert.deepEqual(crew.names, ['Druh', 'Lider']);
    assert.equal(crew.leader, 'Druh');
    // The roster: the one who set out, then the copy at full HP, without
    // potions or strengthening potions.
    assert.deepEqual(
      crew.roster.map((one) => [one.name, Boolean(one.copy)]),
      [
        ['Druh', false],
        ['Lider', true],
      ],
    );
    const copy = crew.roster[1];
    assert.equal(copy.potions, undefined);
    assert.deepEqual(copy.windows, {});
    const { maxHp } = (await as('lider', 'GET', '/api/character')).data.character;
    assert.equal(copy.hp, maxHp);
    // The copy walks beside it on the way, in Lider's look (640 A).
    const { character } = (await as('druh', 'GET', '/api/character')).data;
    assert.deepEqual(character.activity.party.walkers.map((one) => one.name), ['Lider']);
    assert.equal(character.activity.party.copies, true);
    // Lider goes on with its own doings: free, its row untouched.
    assert.equal((await as('lider', 'GET', '/api/character')).data.character.activity, null);
    assert.equal((await as('lider', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    await pass(1800000);
    const claimed = await as('druh', 'POST', '/api/hunts/claim');
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 400));
    assert.deepEqual(claimed.data.report.party, ['Druh', 'Lider']);
    assert.ok(claimed.data.report.fights.some((fight) => fight.allies.some((ally) => ally.name === 'Lider')));
    assert.equal(claimed.data.report.partyClaim, undefined);
    // The copy gained nothing: Lider's XP, gold and HP as they were, its own
    // exploration still going on.
    const after = await (await sql("SELECT xp, gold, hp FROM characters WHERE name = 'Lider'")).first();
    assert.deepEqual([after.xp, after.gold], [before.xp, before.gold]);
    assert.equal((await activities()).map((row) => row.name).join(), 'Lider');
  });

  test("a member's doings keep no copy home: away, at a profession's work or set aside, its copy goes and its own activity goes on", async () => {
    await player('trzeci', 'Trzeci');
    await party('Druh', 'Trzeci');
    assert.equal((await as('druh', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    assert.equal((await as('trzeci', 'POST', '/api/professions/gather', { herbs: ['comfrey'], minutes: 60 })).status, 201);
    const view = (await as('lider', 'GET', '/api/party')).data.party;
    assert.deepEqual(
      view.members.map((one) => [one.name, one.status, one.copy?.goes ?? null]),
      [
        ['Lider', 'free', null],
        ['Druh', 'away', true],
        ['Trzeci', 'working', true],
      ],
    );
    const went = await as('lider', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    assert.deepEqual(went.data.went, ['Druh', 'Trzeci']);
    assert.deepEqual(
      (await activities()).map((row) => [row.name, row.kind]),
      [
        ['Druh', 'hunt'],
        ['Lider', 'hunt'],
        ['Trzeci', 'herbs'],
      ],
    );
    assert.deepEqual((await activities()).find((row) => row.name === 'Druh').options.party, undefined);
  });

  test('setting out alone asks nothing (1178 B is gone): the member stays in the party', async () => {
    await party('Druh');
    const went = await as('druh', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    assert.equal((await as('druh', 'GET', '/api/party')).data.party.members.length, 2);
    assert.equal((await activities())[0].options.party, undefined);
  });

  test('switching characters asks nothing: a member set aside stays in the party and its copy goes', async () => {
    await party('Druh');
    assert.equal((await as('druh', 'POST', '/api/character', { name: 'Druga', classId: 'mage', appearance: 'female' })).status, 201);
    assert.equal((await (await sql("SELECT role FROM characters WHERE name = 'Druh'")).first()).role, 'aside');
    const went = await as('lider', 'POST', '/api/party/hunt', { areaId: 'windfalls-edge', minutes: 5 });
    assert.equal(went.status, 201, JSON.stringify(went.data).slice(0, 300));
    assert.deepEqual(went.data.went, ['Druh']);
  });

  test("a party is of characters of different players: another of its player's characters joins none it is in, and one from before leaves it", async () => {
    const partyId = await party('Druh');
    assert.equal((await as('druh', 'POST', '/api/character', { name: 'Druga', classId: 'mage', appearance: 'female' })).status, 201);
    await (await sql("UPDATE characters SET level = 30, class_level = 30 WHERE name = 'Druga'")).run();
    assert.equal((await as('lider', 'POST', '/api/party/invite', { name: 'Druga' })).status, 200);
    const refused = await as('druh', 'POST', '/api/party/accept', { partyId });
    assert.equal(refused.data.error.code, 'own_in_party');
    await (await sql('INSERT INTO party_members (character_id, party_id, joined_at) SELECT ?, party_id, MAX(joined_at) + 1 FROM party_members WHERE party_id = ?', await idOf('Druga'), partyId)).run();
    const view = (await as('lider', 'GET', '/api/party')).data.party;
    assert.deepEqual(view.members.map((one) => one.name), ['Lider', 'Druh']);
  });

  test('the trip is skipped, called back and ended by the test version alone, as an exploration of its own', async () => {
    await party('Druh');
    assert.equal((await as('lider', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 })).status, 201);
    assert.equal((await as('druh', 'POST', '/api/hunts', { areaId: 'mossy-boulders', minutes: 30 })).status, 201);
    const ends = async () => Object.fromEntries((await activities()).map((row) => [row.name, row.ends_at]));
    const before = await ends();
    await (await sql("UPDATE characters SET time_points = 10 WHERE name = 'Lider'")).run();
    const skipped = await as('lider', 'POST', '/api/time/skip', { target: 'activity' });
    assert.equal(skipped.status, 200, JSON.stringify(skipped.data));
    const after = await ends();
    assert.deepEqual([before.Lider - after.Lider, before.Druh - after.Druh], [600000, 0]);
    // No skips are kept for others: there are none to tell.
    assert.equal((await activities()).find((row) => row.name === 'Lider').options.skips, undefined);
    assert.equal((await as('lider', 'POST', '/api/test/skip-time')).status, 200);
    assert.ok((await ends()).Druh > Date.now());
    const claimed = await as('lider', 'POST', '/api/hunts/claim');
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    assert.equal(claimed.data.report.skips, undefined);
    // Called back, it ends alone too.
    assert.equal((await as('lider', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 })).status, 201);
    assert.equal((await as('lider', 'POST', '/api/hunts/cancel')).status, 200);
    assert.deepEqual((await activities()).map((row) => row.name), ['Druh']);
  });

  // The code review (10.12.2026): the call back lost the boon the trip took.
  test("a trip called back gives back the party event's boon it took, beside one given meanwhile", async () => {
    await party('Druh');
    const boon = async () => (await (await sql("SELECT party_boon FROM characters WHERE name = 'Lider'")).first()).party_boon;
    await (await sql(`UPDATE characters SET party_boon = '{"haste":0.1,"xp":0.1}' WHERE name = 'Lider'`)).run();
    assert.equal((await as('lider', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 })).status, 201);
    assert.equal(await boon(), null);
    assert.deepEqual((await activities()).find((row) => row.name === 'Lider').options.party.boon, { haste: 0.1, xp: 0.1 });
    // A boon given meanwhile keeps what it names.
    await (await sql(`UPDATE characters SET party_boon = '{"xp":0.2}' WHERE name = 'Lider'`)).run();
    assert.equal((await as('lider', 'POST', '/api/hunts/cancel')).status, 200);
    assert.deepEqual(JSON.parse(await boon()), { haste: 0.1, xp: 0.2 });
    // A call back of a trip without one leaves the boon waiting as it is.
    assert.equal((await as('lider', 'POST', '/api/hunts', { areaId: 'mossy-boulders', minutes: 30 })).status, 201);
    assert.equal((await as('lider', 'POST', '/api/hunts/cancel')).status, 200);
    assert.deepEqual(JSON.parse(await boon()), { haste: 0.1, xp: 0.2 });
  });

  test('a member leaves when it wants, a founder who leaves passes its role, and a party nobody is in goes', async () => {
    await player('trzeci', 'Trzeci');
    await party('Druh', 'Trzeci');
    await player('czwarty', 'Czwarty');
    assert.equal((await as('lider', 'POST', '/api/party/invite', { name: 'Czwarty' })).data.error.code, 'full');
    // Only the founder invites, cancels and removes.
    assert.equal((await as('druh', 'POST', '/api/party/invite', { name: 'Czwarty' })).data.error.message, 'Do przymierza zaprasza jego założyciel.');
    assert.equal((await as('druh', 'POST', '/api/party/kick', { characterId: await idOf('Trzeci') })).data.error.message, 'Z przymierza usuwa jego założyciel.');
    assert.equal((await as('druh', 'POST', '/api/party/cancel', { characterId: await idOf('Czwarty') })).data.error.message, 'Zaproszenia cofa założyciel.');
    const left = await as('lider', 'POST', '/api/party/leave');
    assert.equal(left.data.party, null);
    const after = (await as('druh', 'GET', '/api/party')).data.party;
    assert.deepEqual(after.members.map((one) => [one.name, one.leader]), [['Druh', true], ['Trzeci', false]]);
    assert.equal((await as('druh', 'POST', '/api/party/kick', { characterId: await idOf('Trzeci') })).status, 200);
    await as('druh', 'POST', '/api/party/leave');
    assert.equal((await (await sql('SELECT COUNT(*) AS count FROM parties')).first()).count, 0);
  });

  test("the party's chat: its members read and write it, nobody else, and it goes with the party but for a message reported", async () => {
    await player('obcy', 'Obcy');
    for (const login of ['lider', 'druh', 'obcy']) await as(login, 'POST', '/api/chat/rules');
    assert.equal((await as('lider', 'GET', '/api/chat?channel=party')).data.error.code, 'no_party');
    await party('Druh');
    const sent = await as('lider', 'POST', '/api/chat', { channel: 'party', text: 'Ruszamy o 18:00, @Druh?' });
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    const read = await as('druh', 'GET', '/api/chat?channel=party');
    assert.deepEqual(read.data.messages.map((message) => message.text), ['Ruszamy o 18:00, @Druh?']);
    assert.equal((await as('obcy', 'GET', '/api/chat?channel=party')).data.error.code, 'no_party');
    const reply = await as('druh', 'POST', '/api/chat', { channel: 'party', text: 'Pasuje.' });
    assert.equal((await as('lider', 'POST', '/api/chat/report', { messageId: reply.data.message.id })).status, 200);
    await as('druh', 'POST', '/api/party/leave');
    assert.equal((await as('lider', 'GET', '/api/party')).data.party, null);
    const left = await (await sql("SELECT text FROM chat_messages WHERE channel LIKE 'party:%'")).all();
    assert.deepEqual(left.results.map((row) => row.text), ['Pasuje.']);
  });

  test('no own character in the party', async () => {
    await call('POST', '/api/character', { cookie: cookies.lider, body: { name: 'Druga', classId: 'mage', appearance: 'female' } });
    await (await sql("UPDATE characters SET level = 30, class_level = 30 WHERE name = 'Druga'")).run();
    assert.equal((await as('lider', 'POST', '/api/party/invite', { name: 'Lider' })).data.error.code, 'own');
  });

  test('an invitation and a joining keep to the range with every member; the view says it', async () => {
    const level = async (name, classLevel) => (await sql('UPDATE characters SET class_level = ? WHERE name = ?', classLevel, name)).run();
    await level('Druh', 61);
    const far = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    assert.equal(far.data.error.code, 'level_gap');
    assert.equal(far.data.error.message, 'Druh ma 61. poziom klasy, a do tego przymierza dołączy teraz postać z poziomem klasy od 1 do 60.');
    await level('Druh', 60);
    const near = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    assert.equal(near.status, 200, JSON.stringify(near.data));
    assert.deepEqual(near.data.range, { from: 1, to: 60, spread: 30, high: { above: 100, spread: 50 } });
    // The founder's level is checked again when the invitation is accepted.
    await level('Lider', 29);
    const refused = await as('druh', 'POST', '/api/party/accept', { partyId: near.data.party.id });
    assert.equal(refused.data.error.code, 'level_gap');
    assert.equal(refused.data.error.message, 'Masz 60. poziom klasy, a do tego przymierza dołączy teraz postać z poziomem klasy od 1 do 59.');
    await level('Lider', 30);
    const again = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    assert.equal((await as('druh', 'POST', '/api/party/accept', { partyId: again.data.party.id })).status, 200);
    // A third must fit both: from 30 (Druh's 60 less 30) to 60.
    await player('trzeci', 'Trzeci', { classLevel: 29 });
    assert.equal((await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' })).data.error.code, 'level_gap');
    assert.deepEqual((await as('lider', 'GET', '/api/party')).data.range, { from: 30, to: 60, spread: 30, high: { above: 100, spread: 50 } });
    // Above the 100th the range is wider.
    await (await sql("UPDATE characters SET class_level = 150 WHERE name IN ('Lider', 'Druh')")).run();
    await level('Trzeci', 105);
    assert.equal((await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' })).status, 200);
  });

  test('one whose class level grows out of the range stays in the party: its copy stays home, and nobody goes when no copy fits', async () => {
    await player('trzeci', 'Trzeci');
    await party('Druh', 'Trzeci');
    await (await sql("UPDATE characters SET class_level = 61 WHERE name = 'Druh'")).run();
    const view = (await as('lider', 'GET', '/api/party')).data.party;
    assert.deepEqual(
      view.members.map((one) => [one.name, one.copy ?? null]),
      [
        ['Lider', null],
        ['Druh', { goes: false, gap: 31, most: 30 }],
        ['Trzeci', { goes: true }],
      ],
    );
    assert.deepEqual((await as('druh', 'GET', '/api/party')).data.party.members.map((one) => one.name), ['Lider', 'Druh', 'Trzeci']);
    const went = await as('lider', 'POST', '/api/party/hunt', { areaId: 'windfalls-edge', minutes: 5 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    assert.deepEqual([went.data.went, went.data.left], [['Trzeci'], ['Druh']]);
    assert.deepEqual((await activities())[0].options.party.roster.map((one) => one.name), ['Lider', 'Trzeci']);
    await as('lider', 'POST', '/api/hunts/cancel');
    // Druh sets out with nobody: Lider is 31 below it, Trzeci too.
    const none = await as('druh', 'POST', '/api/party/hunt', { areaId: 'windfalls-edge', minutes: 5 });
    assert.equal(none.status, 409);
    assert.equal(none.data.error.code, 'nobody_fits');
    assert.equal((await activities()).length, 0);
    // The Wieża Drużyn takes only those who fit too (towers.js), from its
    // 50th level.
    await (await sql('UPDATE characters SET level = 60')).run();
    const partners = async (login) => (await as(login, 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'party').partners.map((one) => one.name);
    assert.deepEqual(await partners('druh'), []);
    assert.deepEqual(await partners('lider'), ['Trzeci']);
  });

  test('a party of one is a party only while an invitation of it waits', async () => {
    const parties = async () => (await (await sql('SELECT COUNT(*) AS count FROM parties')).first()).count;
    await player('trzeci', 'Trzeci');
    const made = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    assert.deepEqual([made.data.party.members.map((one) => one.name), made.data.party.invited.map((one) => one.name)], [['Lider'], ['Druh']]);
    await as('druh', 'POST', '/api/party/decline', { partyId: made.data.party.id });
    assert.equal((await as('lider', 'GET', '/api/party')).data.party, null);
    assert.equal(await parties(), 0);
    const again = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' });
    await as('druh', 'POST', '/api/party/decline', { partyId: again.data.party.id });
    assert.deepEqual((await as('lider', 'GET', '/api/party')).data.party.invited.map((one) => one.name), ['Trzeci']);
    assert.equal((await as('lider', 'POST', '/api/party/cancel', { characterId: await idOf('Trzeci') })).data.party, null);
    assert.equal(await parties(), 0);
    const third = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: third.data.party.id });
    await as('druh', 'POST', '/api/party/leave');
    assert.equal((await as('lider', 'GET', '/api/party')).data.party, null);
    assert.equal((await as('lider', 'POST', '/api/party/hunt', { areaId: 'windfalls-edge', minutes: 5 })).data.error.code, 'no_party');
  });

  // The page asks before a member's exploration goes without the echoes
  // when the Przymierze itself does not load (screens/party.js:
  // partyEchoes; gracz (poz. 254), 2.12.2026): the character's own view
  // says whether it has allies.
  test('the character tells the page how many allies it has in its Przymierze', async () => {
    const allies = async (login) => (await as(login, 'GET', '/api/character')).data.character.allies;
    await player('trzeci', 'Trzeci');
    assert.equal(await allies('lider'), 0);
    // A party of one, waiting for the answer to its invitation: no ally yet.
    const made = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    assert.equal(made.status, 200, JSON.stringify(made.data));
    assert.equal(await allies('lider'), 0);
    assert.equal((await as('druh', 'POST', '/api/party/accept', { partyId: made.data.party.id })).status, 200);
    assert.deepEqual([await allies('lider'), await allies('druh'), await allies('trzeci')], [1, 1, 0]);
    await as('lider', 'POST', '/api/party/invite', { name: 'Trzeci' });
    assert.equal((await as('trzeci', 'POST', '/api/party/accept', { partyId: made.data.party.id })).status, 200);
    assert.deepEqual([await allies('lider'), await allies('druh'), await allies('trzeci')], [2, 2, 2]);
    // The answer of an action brings it too, as the character it carries.
    const went = await as('druh', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    assert.equal(went.data.character.allies, 2);
    assert.equal((await as('trzeci', 'POST', '/api/party/leave')).status, 200);
    assert.deepEqual([await allies('lider'), await allies('druh'), await allies('trzeci')], [1, 1, 0]);
  });

  test('a deleted account leaves its party', async () => {
    await player('trzeci', 'Trzeci');
    await party('Druh', 'Trzeci');
    const gone = await as('druh', 'DELETE', '/api/me', { login: 'druh' });
    assert.equal(gone.status, 200, JSON.stringify(gone.data));
    assert.deepEqual((await as('lider', 'GET', '/api/party')).data.party.members.map((one) => one.name), ['Lider', 'Trzeci']);
  });

  test("the one who sets out takes its own potions and meal; its copies take none, and the members' bags are untouched", async () => {
    await party('Druh');
    await (await sql(`UPDATE characters SET potions = '{"healing":5}' WHERE name IN ('Lider', 'Druh')`)).run();
    const went = await as('lider', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30, potions: { healing: 2 }, healBelow: 0.5 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    const [trip] = await activities();
    assert.deepEqual(trip.options.potions, { healing: 2 });
    assert.deepEqual(trip.options.party.roster[0].potions, { healing: 2 });
    assert.equal(trip.options.party.roster[1].potions, undefined);
    assert.deepEqual(JSON.parse((await (await sql("SELECT potions FROM characters WHERE name = 'Druh'")).first()).potions), { healing: 5 });
    assert.deepEqual(JSON.parse((await (await sql("SELECT potions FROM characters WHERE name = 'Lider'")).first()).potions), { healing: 3 });
  });

  test('a Szybkie and a Błyskawiczne polowanie take the echoes when asked (the author, 4.12.2026), over as they start', async () => {
    // The author: „Powinny byc szybkie/blyskawiczne ze sprzymierzeńcami”.
    await player('trzeci', 'Trzeci');
    await party('Druh', 'Trzeci');
    await (await sql("UPDATE characters SET class_level = 61 WHERE name = 'Trzeci'")).run();
    // Strong and at full HP, so the fights go on beside the copy.
    await (await sql(`UPDATE characters SET points = '{"strength":150,"vitality":140}', hp = 9999 WHERE name IN ('Druh', 'Lider')`)).run();
    // A boon of a trip before waits for the next "Wyrusz": a quick one has
    // no wait to shorten.
    const boon = '{"haste":0.1,"xp":0.1,"gold":0.1}';
    await (await sql('UPDATE characters SET party_boon = ? WHERE name = ?', boon, 'Druh')).run();
    const before = await (await sql("SELECT xp, gold, hp, version FROM characters WHERE name = 'Lider'")).first();
    const quick = await as('druh', 'POST', '/api/hunts/quick', { areaId: 'mossy-boulders', along: true });
    assert.equal(quick.status, 200, JSON.stringify(quick.data).slice(0, 400));
    assert.deepEqual([quick.data.went, quick.data.left], [['Lider'], ['Trzeci']]);
    const { report, character } = quick.data;
    assert.equal(report.quick, true);
    assert.equal(report.minutes, content.balance.quickHunt.minutes);
    assert.deepEqual(report.party, ['Druh', 'Lider']);
    assert.ok(report.fights.some((fight) => fight.allies.some((ally) => ally.name === 'Lider')));
    assert.equal(character.activity, null);
    assert.equal(character.quickHunts.left, content.balance.quickHunt.count - 1);
    assert.equal((await (await sql("SELECT party_boon FROM characters WHERE name = 'Druh'")).first()).party_boon, boon);
    // The Błyskawiczne too, counted on its own.
    await (await sql("UPDATE characters SET hp = 9999 WHERE name = 'Druh'")).run();
    const flash = await as('druh', 'POST', '/api/hunts/quick', { areaId: 'mossy-boulders', along: true, kind: 'flash' });
    assert.equal(flash.status, 200, JSON.stringify(flash.data).slice(0, 400));
    assert.equal(flash.data.report.flash, true);
    assert.equal(flash.data.report.minutes, content.balance.flashHunt.minutes);
    assert.deepEqual(flash.data.report.party, ['Druh', 'Lider']);
    assert.equal(flash.data.character.quickHunts.flash.left, content.balance.flashHunt.count - 1);
    assert.equal(flash.data.character.quickHunts.left, content.balance.quickHunt.count - 1);
    // Without `along` it goes alone, as before.
    await (await sql("UPDATE characters SET hp = 9999 WHERE name = 'Druh'")).run();
    const alone = await as('druh', 'POST', '/api/hunts/quick', { areaId: 'mossy-boulders' });
    assert.equal(alone.status, 200, JSON.stringify(alone.data).slice(0, 400));
    assert.equal(alone.data.report.party, undefined);
    assert.equal(alone.data.went, undefined);
    // The copy gained nothing: Lider as it was.
    const after = await (await sql("SELECT xp, gold, hp, version FROM characters WHERE name = 'Lider'")).first();
    assert.deepEqual(after, before);
    // Nobody fits: refused, and the count stays.
    await (await sql("UPDATE characters SET class_level = 61 WHERE name = 'Lider'")).run();
    const none = await as('druh', 'POST', '/api/hunts/quick', { areaId: 'mossy-boulders', along: true });
    assert.equal(none.status, 409);
    assert.equal(none.data.error.code, 'nobody_fits');
    const left = (await as('druh', 'GET', '/api/character')).data.character.quickHunts.left;
    assert.equal(left, content.balance.quickHunt.count - 2);
    assert.equal((await activities()).length, 0);
  });
});

describe("a Drużyna's trip and the Stajnia's mounts", () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', SETTLEMENT: 'on' });
  const cookies = {};
  async function player(login, name, mount) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, class_level = 30, settlement = ? WHERE name = ?').bind(JSON.stringify(mount ? { mount } : {}), name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  async function trip(login) {
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
    const went = await as(login, 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    const rows = (await (await db()).prepare('SELECT started_at, ends_at, minutes FROM activities').all()).results;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].minutes, 30);
    return rows[0].ends_at - rows[0].started_at;
  }

  test("the trip goes at the pace of the one's own mount who sets out (1286), not the slowest", async () => {
    await player('lider', 'Lider', 2);
    await player('druh', 'Druh', 1);
    assert.equal(await trip('lider'), huntWait(30, 2, content));
  });

  test('one without a mount goes its full length, whoever its copies are', async () => {
    await player('lider', 'Lider', 3);
    await player('druh', 'Druh', null);
    assert.equal(await trip('druh'), 30 * 60000);
  });
});

// A party hunts without companions (the author: "wtedy nie poluje się z
// towarzyszem, tylko samemu/z drużyną"); its members' own explorations, the
// portals and the Labirynt take theirs (18.11.2026: „z drużyną/z
// towarzyszami”), and since 828 B the page asks once before a party is made
// or joined.
describe('a Drużyna and the companions from the Kwatery', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', SETTLEMENT: 'on', LABYRINTH: 'on' });
  const cookies = {};
  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, class_level = 30, gold = 100000 WHERE name = ?').bind(name).run();
    await (await db()).prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 2, 0, 0 FROM characters WHERE name = ?").bind(name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  async function hire(login) {
    const [candidate] = (await as(login, 'GET', '/api/settlement')).data.settlement.companions.candidates;
    assert.equal((await as(login, 'POST', '/api/settlement/hire', { candidateId: candidate.id })).status, 200);
    return candidate;
  }
  const hunts = async () =>
    (await (await db()).prepare("SELECT c.name, a.options FROM activities a JOIN characters c ON c.id = a.character_id WHERE a.kind = 'hunt' ORDER BY c.name").all()).results.map((row) => ({
      name: row.name,
      options: JSON.parse(row.options),
    }));

  beforeEach(async () => {
    await player('lider', 'Lider');
    await player('druh', 'Druh');
  });

  test('the question before joining names the companion; in the party its own exploration takes it, and the trip with copies goes without any', async () => {
    const companion = await hire('druh');
    const question = {
      text: `${companion.name} nie pójdzie na wyprawy z przymierzem: idą na nie tylko echa sprzymierzeńców, bez towarzyszy z Kwater. Na Twoje własne wyprawy, do Labiryntu i Portali pójdzie z Tobą jak zawsze.`,
      make: { title: 'Założyć przymierze?', confirm: 'Załóż' },
      join: { title: 'Dołączyć do przymierza?', confirm: 'Dołącz' },
    };
    assert.deepEqual((await as('druh', 'GET', '/api/party')).data.companions, question);
    const { data } = await as('lider', 'POST', '/api/party/invite', { name: 'Druh' });
    const joined = await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
    assert.equal(joined.status, 200, JSON.stringify(joined.data));
    assert.deepEqual(joined.data.ownCompanions, [companion.name]);
    // Its own exploration takes it, with no question.
    assert.equal((await as('druh', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    assert.deepEqual((await hunts())[0].options.companions.map((one) => one.id), [companion.id]);
    await as('druh', 'POST', '/api/hunts/cancel');
    // The trip with copies takes none, neither its own nor the copy's.
    await hire('lider');
    const went = await as('druh', 'POST', '/api/party/hunt', { areaId: 'mossy-boulders', minutes: 30 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    const [trip] = await hunts();
    assert.equal(trip.options.companions, undefined);
    assert.deepEqual(trip.options.party.roster.map((one) => one.name), ['Druh', 'Lider']);
    await (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(1800000, 1800000).run();
    const claimed = await as('druh', 'POST', '/api/hunts/claim');
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 400));
    for (const fight of claimed.data.report.fights) assert.ok(fight.allies.every((ally) => ['Lider', 'Druh'].includes(ally.name)), fight.allies.map((ally) => ally.name).join(', '));
  });
});
