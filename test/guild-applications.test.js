// Applying to a Gildia (src/server/guild-applications.js; mock-ups 3243, 3244 A;
// DECISIONS.md, "Zgłoszenia do gildii"), through the API: the guilds one may
// apply to and a guild's card with why not; applying, taking it back, being
// accepted or refused and asking again; the limits and the races (two deputies at
// once, a double tap, the last place against an invitation, a character that
// joined elsewhere meanwhile); the words, which are the chat's: cleaned, reported,
// hidden; one's own characters; the settings; the phones, at most once an hour;
// what goes with a character, a guild and time.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { acceptApplication, applicationNotices, applyToGuild, sweepApplications } from '../src/server/guild-applications.js';
import { acceptGuildInvite } from '../src/server/guilds.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 23, 12, 30);
const rules = content.guilds.applications;

describe('applying to a Gildia', () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on' });
  const cookies = {};
  let clock;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const count = async (table, where = '1') => (await first(`SELECT COUNT(*) AS count FROM ${table} WHERE ${where}`)).count;
  const row = (name) => first('SELECT * FROM characters WHERE name = ?', name);
  const guildId = async (tag) => (await first('SELECT id FROM guilds WHERE tag = ?', tag)).id;

  async function player(name, { level = 60, classId = 'warrior', cookie = null } = {}) {
    if (cookie) cookies[name] = cookie;
    else {
      ({ cookie: cookies[name] } = await signUp(name.toLowerCase()));
      await run('UPDATE users SET chat_rules_at = 1, seen_at = ? WHERE login = ?', clock, name.toLowerCase());
      await run('UPDATE sessions SET expires_at = ?', NOW + 90 * DAY);
    }
    await call('POST', '/api/character', { cookie: cookies[name], body: { name, classId, appearance: 'female' }, now: clock });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 100000, seen_at = ? WHERE name = ?', level, level, clock, name);
  }
  const act = (name, path, body = {}) => call('POST', `/api/guild/${path}`, { cookie: cookies[name], body, now: clock });
  const get = (name, path) => call('GET', `/api/guild${path}`, { cookie: cookies[name], now: clock });
  const good = (response) => {
    assert.equal(response.status, 200, JSON.stringify(response.data).slice(0, 300));
    return response.data;
  };
  const code = (response) => response.data.error?.code;
  const found = async (name, guild, tag) => good(await act(name, 'found', { name: guild, tag }));
  // A member put straight into the base.
  const member = async (name, tag, role = 'member') => run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, ?)', (await row(name)).id, await guildId(tag), role, clock);
  const apply = async (name, tag, word) => act(name, 'apply', { guildId: await guildId(tag), word });
  const card = async (name, tag) => good(await get(name, `/card?id=${await guildId(tag)}`));
  const waiting = async (name) => good(await get(name, '')).guild.applications.waiting;
  const accept = async (name, whom) => act(name, 'applications/accept', { characterId: (await row(whom)).id });
  const refuse = async (name, whom) => act(name, 'applications/refuse', { characterId: (await row(whom)).id });
  // A handler called straight, with another request let in before its write.
  const straight = async (handler, name, path, body, pattern, between) => {
    const racing = meanwhile(await db(), pattern, between);
    let answer;
    try {
      answer = await handler({ request: posted(`/api/guild/${path}`, cookies[name], body), env: { DB: racing }, now: clock });
    } catch (error) {
      answer = { code: error.code };
    }
    assert.ok(racing.done);
    return answer;
  };

  beforeEach(async () => {
    clock = NOW;
    for (const name of ['Mistrz', 'Zastepca', 'Druh', 'Mira']) await player(name);
    await found('Mistrz', 'Stary Dąb', 'DAB');
    await member('Zastepca', 'DAB', 'deputy');
  });

  test('a guild takes applications from the start, from any level; the player finds it, applies and is in with a tap of the leader', async () => {
    const list = good(await get('Druh', '/recruiting'));
    assert.deepEqual(list, { guilds: [{ id: await guildId('DAB'), name: 'Stary Dąb', tag: 'DAB', members: 2, size: content.guilds.size, from: 1 }], offset: 0, total: 1 });
    const shown = await card('Druh', 'DAB');
    assert.deepEqual([shown.state, shown.word, shown.guild.leader, shown.guild.members, shown.guild.place, shown.rules.atOnce], ['open', 'open', 'Mistrz', 2, 1, 3]);

    const sent = good(await apply('Druh', 'DAB', '  Gram   codziennie wieczorem. '));
    assert.equal(sent.text, 'Zgłoszenie wysłane do gildii Stary Dąb.');
    assert.deepEqual(sent.applications, { atOnce: 3, own: [{ guildId: await guildId('DAB'), name: 'Stary Dąb', tag: 'DAB', until: NOW + rules.days * DAY }] });
    // It is off the list then, and its card says since when it waits.
    assert.equal(good(await get('Druh', '/recruiting')).total, 0);
    assert.deepEqual([(await card('Druh', 'DAB')).state, (await card('Druh', 'DAB')).until], ['waiting', NOW + rules.days * DAY]);

    const view = good(await get('Zastepca', '')).guild.applications;
    const [one] = view.waiting;
    assert.deepEqual([view.open, view.from, view.waiting.length], [true, 1, 1]);
    assert.deepEqual([one.name, one.level, one.classLevel, one.className, one.word, one.own, one.at, one.online], ['Druh', 60, 60, 'Wojownik', 'Gram codziennie wieczorem.', false, NOW, true]);
    // Moc only for one with the tryb uproszczony.
    assert.equal('power' in one, false);
    await run("UPDATE characters SET prefs = '{\"simple\":true}' WHERE name = 'Zastepca'");
    const [simple] = await waiting('Zastepca');
    assert.equal(simple.power, good(await call('GET', '/api/character', { cookie: cookies.Druh, now: clock })).character.combat.power ?? simple.power);
    assert.ok(simple.power > 0);

    // A member sees none and decides nothing; the dots are for those who do.
    await member('Mira', 'DAB');
    assert.equal(good(await get('Mira', '')).guild.applications, undefined);
    assert.equal(code(await accept('Mira', 'Druh')), 'not_allowed');
    assert.deepEqual([good(await get('Mistrz', '/todo')).todo.members, good(await get('Mira', '/todo')).todo.members], [true, false]);

    const taken = good(await accept('Mistrz', 'Druh'));
    assert.equal(taken.text, 'Druh jest w gildii.');
    const druh = taken.guild.members.find((one_) => one_.name === 'Druh');
    assert.deepEqual([druh.role, druh.rank, taken.guild.applications.waiting], ['member', 'novice', []]);
    assert.deepEqual([good(await get('Druh', '')).guild.tag, good(await get('Mistrz', '/todo')).todo.members], ['DAB', false]);
    // The words went with it.
    assert.equal(await count('chat_messages', "channel LIKE 'apply:%'"), 0);
  });

  test('three at a time, each taken back at will; in one guild nothing waits elsewhere', async () => {
    for (const [name, guild, tag] of [['Bogna', 'Zorza', 'ZOR'], ['Milosz', 'Wilki', 'WLK'], ['Dobrawa', 'Kruki', 'KRK']]) {
      await player(name);
      await found(name, guild, tag);
    }
    for (const tag of ['DAB', 'ZOR', 'WLK']) good(await apply('Druh', tag, 'Cześć!'));
    assert.deepEqual([code(await apply('Druh', 'KRK')), (await card('Druh', 'KRK')).state], ['limit', 'limit']);
    // The list stays, so there is something to change to.
    assert.equal(good(await get('Druh', '/recruiting')).total, 1);
    const back = good(await act('Druh', 'withdraw', { guildId: await guildId('ZOR') }));
    assert.deepEqual([back.text, back.applications.own.map((one) => one.tag).sort()], ['Zgłoszenie wycofane.', ['DAB', 'WLK']]);
    assert.equal(await count('chat_messages', "channel LIKE 'apply:%'"), 2);
    good(await apply('Druh', 'KRK'));
    good(await accept('Zastepca', 'Druh'));
    assert.deepEqual([await waiting('Milosz'), await waiting('Dobrawa'), await count('guild_applications', 'accepted_at IS NULL'), await count('chat_messages', "channel LIKE 'apply:%'")], [[], [], 0, 0]);
    assert.deepEqual([(await card('Druh', 'KRK')).state, (await card('Druh', 'DAB')).state, code(await apply('Druh', 'KRK'))], ['elsewhere', 'member', 'in_guild']);
    // Founding a guild ends them too.
    good(await apply('Mira', 'WLK', 'Hej'));
    await found('Mira', 'Mgła', 'MGL');
    assert.deepEqual([await waiting('Milosz'), await count('chat_messages', "channel LIKE 'apply:%'")], [[], 0]);
  });

  test('refused, it may ask that guild again after a week, and others at once; one not answered for a week is gone', async () => {
    good(await apply('Druh', 'DAB', 'Przyjmiecie?'));
    const refused = good(await refuse('Zastepca', 'Druh'));
    assert.deepEqual([refused.text, refused.guild.applications.waiting], ['Zgłoszenie odrzucone: Druh.', []]);
    const again = NOW + rules.againDays * DAY;
    assert.deepEqual(good(await get('Druh', '')).applications.own, [{ guildId: await guildId('DAB'), name: 'Stary Dąb', tag: 'DAB', again }]);
    assert.deepEqual([(await card('Druh', 'DAB')).state, (await card('Druh', 'DAB')).again, code(await apply('Druh', 'DAB')), await count('chat_messages', "channel LIKE 'apply:%'")], ['refused', again, 'refused', 0]);
    assert.equal(good(await get('Druh', '/recruiting')).total, 0);
    clock = again;
    await run('UPDATE characters SET seen_at = ?', clock);
    assert.deepEqual([(await card('Druh', 'DAB')).state, good(await get('Druh', '')).applications.own], ['open', []]);
    good(await apply('Druh', 'DAB'));
    // A week on, nobody answered: it waits no more, before the cron and after it.
    clock += rules.days * DAY;
    await run('UPDATE characters SET seen_at = ?', clock);
    assert.deepEqual([await waiting('Mistrz'), (await card('Druh', 'DAB')).state, code(await accept('Mistrz', 'Druh'))], [[], 'open', 'application_gone']);
    await sweepApplications(await db(), clock);
    assert.equal(await count('guild_applications'), 1);
    await sweepApplications(await db(), Math.ceil(clock / HOUR) * HOUR);
    assert.equal(await count('guild_applications'), 0);
  });

  test("why not, on the card and in the answer: closed, too low a level, full, nobody to answer, hidden from its leader, too many waiting, one's own", async () => {
    const dab = await guildId('DAB');
    const stands = async (state) => {
      assert.deepEqual([(await card('Druh', 'DAB')).state, code(await apply('Druh', 'DAB'))], [state, state]);
      assert.equal(good(await get('Druh', '/recruiting')).total, 0, state);
    };
    await run('UPDATE guilds SET applications = 0');
    await stands('closed');
    await run('UPDATE guilds SET applications = 1, applications_from = 61');
    await stands('level');
    await run('UPDATE guilds SET applications_from = 60');
    const names = Array.from({ length: content.guilds.size - 2 }, (_, index) => 500000 + index);
    for (const id of names) await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 0)", id, dab);
    await stands('full');
    await run('DELETE FROM guild_members WHERE character_id >= 500000');
    await run('UPDATE characters SET seen_at = ? WHERE name IN (?, ?)', clock - rules.quietDays * DAY, 'Mistrz', 'Zastepca');
    await stands('asleep');
    // One deputy who plays is enough.
    await run("UPDATE characters SET seen_at = ? WHERE name = 'Zastepca'", clock);
    assert.equal((await card('Druh', 'DAB')).state, 'open');
    const [leader, druh] = [(await row('Mistrz')).user_id, (await row('Druh')).user_id];
    for (const [user, hidden] of [[leader, druh], [druh, leader]]) {
      await run('INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, ?, 0)', user, hidden, 'x');
      await stands('hidden');
      await run('DELETE FROM chat_blocks');
    }
    for (let id = 600000; id < 600000 + rules.waitingMost; id += 1) await run('INSERT INTO guild_applications (guild_id, character_id, created_at) VALUES (?, ?, ?)', dab, id, clock);
    await stands('crowded');
    await run('DELETE FROM guild_applications');
    for (const name of ['Zastepca', 'Mistrz']) await run("UPDATE characters SET role = 'aside', user_id = ? WHERE name = ?", druh, name);
    await stands('own');
    assert.equal(code(await act('Druh', 'apply', { guildId: 987654 })), 'no_guild');
    assert.equal((await get('Druh', '/card?id=x')).status, 400);
  });

  test("one's own character: another of the guild's leaders accepts it, never its own player", async () => {
    await run("UPDATE characters SET role = 'aside', user_id = ? WHERE name = ?", (await row('Mistrz')).user_id, 'Druh');
    await run('INSERT INTO guild_applications (guild_id, character_id, created_at) VALUES (?, ?, ?)', await guildId('DAB'), (await row('Druh')).id, clock);
    assert.equal((await waiting('Mistrz'))[0].own, true);
    assert.equal(code(await accept('Mistrz', 'Druh')), 'own');
    good(await accept('Zastepca', 'Druh'));
  });

  test('to apply where an invitation waits is to join, and to invite one who applied is to accept', async () => {
    good(await act('Mistrz', 'invite', { name: 'Druh' }));
    assert.equal((await card('Druh', 'DAB')).state, 'invited');
    const joined = good(await apply('Druh', 'DAB', 'Już jestem'));
    assert.deepEqual([joined.joined, joined.guild.tag, await count('guild_invites'), await count('guild_applications')], [true, 'DAB', 0, 0]);
    good(await apply('Mira', 'DAB', 'A ja?'));
    const invited = good(await act('Zastepca', 'invite', { name: 'Mira' }));
    assert.deepEqual([invited.text, invited.guild.members.length, await count('guild_invites')], ['Mira jest w gildii.', 4, 0]);
  });

  test('two deputies at once and a double tap: the character is in once, and the second hears it is settled', async () => {
    good(await apply('Druh', 'DAB', 'Hej'));
    const druh = (await row('Druh')).id;
    const second = await straight(acceptApplication, 'Zastepca', 'applications/accept', { characterId: druh }, /INTO guild_members/, () => accept('Mistrz', 'Druh'));
    assert.equal(second.code, 'application_gone');
    assert.deepEqual([await count('guild_members'), await count('chat_messages', "system = 1 AND channel LIKE 'guild:%' AND chronicle LIKE '%Druh%'")], [3, 1]);
    // Refused by one just before the other accepts: refused it is.
    good(await apply('Mira', 'DAB'));
    const late = await straight(acceptApplication, 'Zastepca', 'applications/accept', { characterId: (await row('Mira')).id }, /INTO guild_members/, () => refuse('Mistrz', 'Mira'));
    assert.deepEqual([late.code, await count('guild_members')], ['application_gone', 3]);
    assert.equal(code(await refuse('Zastepca', 'Mira')), 'application_gone');
    // The one who decides is no deputy any more by the time it is written.
    await run('DELETE FROM guild_applications');
    good(await apply('Mira', 'DAB'));
    const demoted = await straight(acceptApplication, 'Zastepca', 'applications/accept', { characterId: (await row('Mira')).id }, /INTO guild_members/, () => run("UPDATE guild_members SET role = 'member' WHERE character_id = (SELECT id FROM characters WHERE name = 'Zastepca')"));
    assert.deepEqual([demoted.code, await count('guild_members')], ['application_gone', 3]);
  });

  test('the last free place goes once, against an invitation accepted at the same moment, and the application goes on waiting', async () => {
    const dab = await guildId('DAB');
    for (let id = 500000; id < 500000 + content.guilds.size - 3; id += 1) await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 0)", id, dab);
    good(await apply('Druh', 'DAB', 'Ostatnie miejsce'));
    await run('INSERT INTO guild_invites (guild_id, character_id, invited_by, created_at) VALUES (?, ?, 1, 0)', dab, (await row('Mira')).id);
    const late = await straight(acceptApplication, 'Mistrz', 'applications/accept', { characterId: (await row('Druh')).id }, /INTO guild_members/, () => act('Mira', 'accept', { guildId: dab }));
    assert.deepEqual([late.code, await count('guild_members')], ['full', content.guilds.size]);
    const [still] = await waiting('Mistrz');
    assert.deepEqual([still.name, still.word], ['Druh', 'Ostatnie miejsce']);
    // The other way round, and a place that comes free takes it.
    await run('DELETE FROM guild_members WHERE character_id = (SELECT id FROM characters WHERE name = ?)', 'Mira');
    await run('INSERT INTO guild_invites (guild_id, character_id, invited_by, created_at) VALUES (?, ?, 1, 0)', dab, (await row('Mira')).id);
    const other = await straight(acceptGuildInvite, 'Mira', 'accept', { guildId: dab }, /INTO guild_members/, () => accept('Mistrz', 'Druh'));
    assert.deepEqual([other.code, await count('guild_members'), await count('guild_invites'), good(await get('Druh', '')).guild.tag], ['full', content.guilds.size, 0, 'DAB']);
  });

  test('a character that came into another guild meanwhile is not taken out of it', async () => {
    await player('Bogna');
    await found('Bogna', 'Zorza', 'ZOR');
    for (const tag of ['DAB', 'ZOR']) good(await apply('Druh', tag));
    const late = await straight(acceptApplication, 'Mistrz', 'applications/accept', { characterId: (await row('Druh')).id }, /INTO guild_members/, () => accept('Bogna', 'Druh'));
    assert.deepEqual([late.code, good(await get('Druh', '')).guild.tag, await waiting('Mistrz')], ['application_gone', 'ZOR', []]);
  });

  test('the limits hold for applications written at the same moment, and a double tap writes one', async () => {
    const dab = await guildId('DAB');
    const druh = (await row('Druh')).id;
    const others = (from, to, guild, character) => run(`INSERT INTO guild_applications (guild_id, character_id, created_at) WITH RECURSIVE n(i) AS (SELECT ? UNION ALL SELECT i + 1 FROM n WHERE i + 1 < ?) SELECT ${guild}, ${character}, ${clock} FROM n`, from, to);
    for (const id of [700000, 700001, 700002, 700100]) await run('INSERT INTO guilds (id, name, name_key, tag, created_at) VALUES (?, ?, ?, ?, 0)', id, `G${id}`, `g${id}`, `T${id}`);
    // Two more of its own land just before the third would be the fourth.
    await others(700000, 700000 + rules.atOnce - 1, 'i', druh);
    const fourth = await straight(applyToGuild, 'Druh', 'apply', { guildId: dab, word: 'Hej' }, /INTO guild_applications/, () => others(700100, 700101, 'i', druh));
    assert.deepEqual([fourth.code, await count('guild_applications', `character_id = ${druh}`), await count('chat_messages', "channel LIKE 'apply:%'")], ['limit', rules.atOnce, 0]);
    await run('DELETE FROM guild_applications');
    await others(800000, 800000 + rules.waitingMost - 1, dab, 'i');
    const past = await straight(applyToGuild, 'Druh', 'apply', { guildId: dab, word: 'Hej' }, /INTO guild_applications/, () => others(800100, 800101, dab, 'i'));
    assert.deepEqual([past.code, await count('guild_applications')], ['crowded', rules.waitingMost]);
    await run('DELETE FROM guild_applications');
    const twice = await straight(applyToGuild, 'Druh', 'apply', { guildId: dab, word: 'Raz' }, /INTO guild_applications/, () => apply('Druh', 'DAB', 'Dwa'));
    assert.deepEqual([twice.status, await count('guild_applications'), (await all("SELECT text FROM chat_messages WHERE channel LIKE 'apply:%'")).map((one) => one.text)], [200, 1, ['Dwa']]);
    good(await apply('Druh', 'DAB', 'Trzy'));
    assert.deepEqual((await waiting('Mistrz')).map((one) => one.word), ['Dwa']);
    // The guild closes just before the write.
    await run('DELETE FROM guild_applications');
    const closed = await straight(applyToGuild, 'Druh', 'apply', { guildId: dab }, /INTO guild_applications/, () => run('UPDATE guilds SET applications = 0'));
    assert.deepEqual([closed.code, await count('guild_applications')], ['closed', 0]);
  });

  test("the words are the chat's: no links, rude ones starred, none from the silenced or before its rules, and in no channel of the chat", async () => {
    assert.equal(code(await apply('Druh', 'DAB', 'Zajrzyj na https://example.com')), 'link');
    assert.equal(code(await apply('Druh', 'DAB', 'a'.repeat(rules.wordLength + 1))), 'too_long');
    await run('UPDATE users SET chat_muted_until = ? WHERE login = ?', clock + DAY, 'druh');
    assert.deepEqual([(await card('Druh', 'DAB')).word, code(await apply('Druh', 'DAB', 'Hej'))], ['muted', 'muted']);
    await run("UPDATE users SET chat_muted_until = NULL, chat_rules_at = NULL WHERE login = 'druh'");
    assert.deepEqual([(await card('Druh', 'DAB')).word, code(await apply('Druh', 'DAB', 'Hej')), await count('guild_applications')], ['rules', 'rules', 0]);
    // Without words it goes either way.
    good(await apply('Druh', 'DAB', '   '));
    assert.equal('word' in (await waiting('Mistrz'))[0], false);
    const [bad] = content.chat.words;
    good(await apply('Mira', 'DAB', `Ty ${bad} jeden`));
    assert.equal((await waiting('Mistrz'))[1].word, `Ty ${'*'.repeat([...bad].length)} jeden`);
    for (const channel of ['apply', `apply:${await guildId('DAB')}`]) {
      assert.notEqual((await call('GET', `/api/chat?channel=${channel}`, { cookie: cookies.Mistrz, now: clock })).status, 200);
      assert.notEqual((await call('POST', '/api/chat', { cookie: cookies.Mistrz, now: clock, body: { channel, text: 'x' } })).status, 201);
    }
  });

  test('a leader or a deputy reports the words to the moderation, or hides their writer; nobody else reaches them', async () => {
    good(await apply('Druh', 'DAB', 'Coś paskudnego'));
    const [{ messageId }] = await waiting('Mistrz');
    const chat = (name, path) => call('POST', `/api/chat/${path}`, { cookie: cookies[name], body: { messageId }, now: clock });
    await member('Mira', 'DAB');
    assert.equal((await chat('Mira', 'report')).status, 404);
    assert.equal((await chat('Zastepca', 'report')).status, 200);
    // Decided, the words wait for the moderation all the same.
    good(await refuse('Mistrz', 'Druh'));
    await sweepApplications(await db(), Math.ceil(clock / HOUR) * HOUR);
    await run("UPDATE users SET chat_moderator = 1 WHERE login = 'mira'");
    const { reports } = good(await call('GET', '/api/chat/reports', { cookie: cookies.Mira, now: clock }));
    assert.deepEqual(reports.map((one) => [one.messageId, one.text, one.application]), [[messageId, 'Coś paskudnego', true]]);
    good(await call('POST', '/api/chat/moderate', { cookie: cookies.Mira, body: { messageId, action: 'hide' }, now: clock }));
    await sweepApplications(await db(), Math.ceil(clock / HOUR) * HOUR);
    assert.equal(await count('chat_messages', "channel LIKE 'apply:%'"), 0);
    // Hidden by the deputy, for the deputy; the leader still reads them.
    await run('DELETE FROM guild_applications');
    good(await apply('Druh', 'DAB', 'Drugi raz'));
    const again = (await waiting('Zastepca'))[0].messageId;
    good(await call('POST', '/api/chat/block', { cookie: cookies.Zastepca, body: { messageId: again }, now: clock }));
    assert.deepEqual([(await waiting('Zastepca'))[0].word, (await waiting('Mistrz'))[0].word], [undefined, 'Drugi raz']);
    // Taken down by the moderation: gone for all, and the application stays.
    good(await call('POST', '/api/chat/moderate', { cookie: cookies.Mira, body: { messageId: again, action: 'hide' }, now: clock }));
    assert.deepEqual([(await waiting('Mistrz')).length, (await waiting('Mistrz'))[0].word], [1, undefined]);
  });

  test('whether a guild takes applications and from which level: its leader and deputies say', async () => {
    const saved = good(await act('Zastepca', 'applications/settings', { open: true, from: 61 }));
    assert.deepEqual([saved.text, saved.guild.applications.open, saved.guild.applications.from], ['Zapisane.', true, 61]);
    assert.equal(code(await apply('Druh', 'DAB')), 'level');
    good(await act('Mistrz', 'applications/settings', { open: false, from: 1 }));
    assert.equal(code(await apply('Druh', 'DAB')), 'closed');
    for (const body of [{ open: 'tak', from: 1 }, { open: true, from: 0 }, { open: true, from: 1.5 }, { open: true, from: rules.levelMost + 1 }, {}]) assert.equal((await act('Mistrz', 'applications/settings', body)).status, 400);
    await member('Druh', 'DAB');
    assert.equal(code(await act('Druh', 'applications/settings', { open: true, from: 1 })), 'not_allowed');
    assert.equal(code(await act('Mira', 'applications/settings', { open: true, from: 1 })), 'no_guild');
  });

  test('the phones: the leader and the deputies at most once an hour, the accepted player once', async () => {
    const database = await db();
    // The deputy plays on an iPhone (apns.js), the others in a browser.
    await run('INSERT INTO apns_devices (token, user_id, created_at) VALUES (?, ?, 0)', 'a'.repeat(64), (await row('Zastepca')).user_id);
    for (const name of ['Mistrz', 'Druh', 'Mira']) await run('INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, 0)', `https://x/${name}`, (await row(name)).user_id, 'p', 'a');
    const heard = async (at) => Object.fromEntries([...(await applicationNotices(database, at - 60000, at))].map(([id, notices]) => [id, notices.map((notice) => notice.body)]));
    const [mistrz, zastepca, druh] = await Promise.all(['Mistrz', 'Zastepca', 'Druh'].map(async (name) => (await row(name)).user_id));
    good(await apply('Druh', 'DAB'));
    assert.deepEqual(await heard(clock + 1000), { [mistrz]: ['Druh chce dołączyć do Twojej gildii.'], [zastepca]: ['Druh chce dołączyć do Twojej gildii.'] });
    clock += 10 * 60000;
    good(await apply('Mira', 'DAB'));
    // Within the hour nothing, and then once of what came meanwhile.
    assert.deepEqual([await heard(clock + 1000), await heard(clock + 30 * 60000)], [{}, {}]);
    await run('INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, ?, 0)', zastepca, (await row('Mira')).user_id, 'Mira');
    assert.deepEqual(await heard(clock + 51 * 60000), { [mistrz]: ['Mira chce dołączyć do Twojej gildii.'] });
    assert.deepEqual(await heard(clock + 3 * HOUR), {});
    clock += 4 * HOUR;
    good(await accept('Mistrz', 'Druh'));
    assert.deepEqual(await heard(clock + 1000), { [druh]: ['Gildia przyjęła Twoje zgłoszenie. Zajrzyj do niej i przywitaj się na czacie.'] });
    assert.deepEqual(await heard(clock + 61000), {});
  });

  test('a deleted character and a guild gone take their applications and words along', async () => {
    good(await apply('Druh', 'DAB', 'Hej'));
    good(await apply('Mira', 'DAB', 'Hejka'));
    good(await call('DELETE', '/api/character', { cookie: cookies.Mira, now: clock }));
    assert.deepEqual([(await all('SELECT character_id FROM guild_applications')).map((one) => one.character_id), await count('chat_messages', "channel LIKE 'apply:%'")], [[(await row('Druh')).id], 1]);
    for (const name of ['Zastepca', 'Mistrz']) good(await act(name, 'leave'));
    assert.deepEqual([await count('guilds'), await count('guild_applications'), await count('chat_messages', "channel LIKE 'apply:%'")], [0, 0, 0]);
  });

  test('more guilds than a query may have bound values: a page at a time, those with the most Sława first', async () => {
    const leader = (await row('Mistrz')).id;
    const columns = (await all('PRAGMA table_info(characters)')).map((column) => column.name).filter((name) => name !== 'id');
    for (let index = 0; index < 130; index += 1) {
      await run('INSERT INTO guilds (name, name_key, tag, created_at) VALUES (?, ?, ?, 0)', `Gildia ${index}`, `gildia ${index}`, `G${index}`);
      const id = await guildId(`G${index}`);
      await run(`INSERT INTO characters (${columns}) SELECT ${columns.map((column) => ({ name: `'Lider${index}'`, name_key: `'lider${index}'`, role: `'aside'` })[column] ?? column)} FROM characters WHERE id = ?`, leader);
      await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES ((SELECT id FROM characters WHERE name = ?), ?, 'leader', 0)", `Lider${index}`, id);
    }
    const best = await guildId('G77');
    const { key } = (await import('../src/engine/index.js')).questPeriod('weekly', clock - 7 * DAY, content);
    await run('INSERT INTO guild_fame (guild_id, week, points) VALUES (?, ?, 500)', best, key);
    const page = good(await get('Druh', '/recruiting'));
    assert.deepEqual([page.total, page.guilds.length, page.guilds[0].tag], [131, rules.page, 'G77']);
    const seen = [];
    for (let offset = 0; offset < page.total; offset += rules.page) seen.push(...good(await get('Druh', `/recruiting?offset=${offset}`)).guilds.map((guild) => guild.id));
    assert.equal(new Set(seen).size, 131);
  });
});
