// The loot of Podbój for the takings, the hours and the attacks (4032-A;
// src/server/conquest.js, src/engine/conquest.js, migration 0386;
// DECISIONS.md, „Podbój: łup już za samo zdobycie”): a taking's to every
// member there is then, three times a member's Polish day and each kind
// once; an attack's to who made it, won or lost; one chest for each kind of
// territory, opened once it holds a quarter of a day's loot, all its rows at
// once; and what was there before: chests that waited and holds going on as
// it came. The guardians and the duels are in test/conquest.test.js, the
// numbers in test/conquest-engine.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { questPeriod } from '../src/engine/index.js';
import { makeClimber } from './helpers/climb.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.conquest;
const { taking: TAKING, attack: ATTACK } = rules.package;
const HOUR = 3600000;
const DAY = 24 * HOUR;
// Tuesday 1 December 2026, noon in Poland.
const TUESDAY = Date.UTC(2026, 11, 1, 11);

describe('Podbój: the loot of the takings and the attacks', () => {
  const server = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on', CONQUEST: 'on' });
  const cookies = {};
  const clock = { now: TUESDAY };
  const as = (login, method, path, body) => server.call(method, path, { cookie: cookies[login], body, now: clock.now });
  const run = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await server.db()).prepare(sql).bind(...binds).all()).results;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const guildOf = async (tag) => (await first('SELECT id FROM guilds WHERE tag = ?', tag)).id;
  const cron = (at) => server.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  const join = async (name, tag) => run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 2)", await idOf(name), await guildOf(tag));
  async function character(login, name, level) {
    ({ cookie: cookies[login] } = await server.signUp(login));
    await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 5000, created_at = ? WHERE name = ?', level, Math.min(level, 99), TUESDAY - 30 * DAY, name);
    await run('UPDATE sessions SET expires_at = ?', TUESDAY + 60 * DAY);
    await run('UPDATE users SET seen_at = ? WHERE login = ?', TUESDAY, login);
  }
  async function guild(tag, name, [[login, leader, level], ...members]) {
    await character(login, leader, level);
    assert.equal((await as(login, 'POST', '/api/guild/found', { name, tag })).status, 200);
    await run('UPDATE guild_members SET joined_at = 2');
    for (const member of members) {
      await character(...member);
      await join(member[1], tag);
    }
  }
  const gontyna = () =>
    guild('GT', 'Gontyna', [
      ['wodz', 'Wódz', 146],
      ['druh', 'Druh', 120],
      ['mira', 'Mira', 120],
    ]);
  const view = async (login) => {
    const answer = await as(login, 'GET', '/api/guild/conquest');
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    return answer.data.conquest;
  };
  const dot = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.todo.conquest;
  const claim = (login, chest) => as(login, 'POST', '/api/guild/conquest/claim', { chest });
  // The guild's territory of `kind` free again a minute later, and its guardian
  // beaten, so that `login` takes it at a tap, with no attack.
  async function take(login, kind) {
    clock.now += 60000;
    await run('UPDATE conquest_territories SET guild_id = NULL, tenure = tenure + 1, since = ?, ends_at = NULL, shield_until = NULL', clock.now);
    const { id, tenure } = await first('SELECT id, tenure FROM conquest_territories WHERE kind = ?', kind);
    await run('INSERT INTO conquest_bars (territory_id, tenure, guild_id, level, members, max_hp, hp, created_at) VALUES (?, ?, ?, 120, 3, 100, 0, ?)', id, tenure, await guildOf('GT'), clock.now);
    const answer = await as(login, 'POST', '/api/guild/conquest/attack', { territory: id, kind: 'strike' });
    assert.deepEqual([answer.status, answer.data.attack?.taken], [200, true], JSON.stringify(answer.data).slice(0, 300));
    return answer.data;
  }
  const takingsOf = async (name) => (await all("SELECT kind FROM conquest_chests WHERE character_id = ? AND source = 'taking' ORDER BY id", await idOf(name))).map((one) => one.kind);

  test("a taking's loot at once to every member there is, the same for who struck and who did not; three a Polish day, each of another kind", async () => {
    clock.now = TUESDAY;
    await gontyna();
    assert.deepEqual((await view('mira')).takings, { left: 3, perDay: 3, kinds: [] });
    const mine = await take('wodz', 'mine');
    assert.deepEqual([mine.attack.text, mine.attack.lootText], ['Pasek pusty: Kopalnia I należy teraz do Twojej gildii!', 'Łup za zdobycie czeka w skrzyni: Kopalnia.']);
    for (const name of ['Wódz', 'Druh', 'Mira']) assert.deepEqual(await takingsOf(name), ['mine'], name);
    const seen = await view('mira');
    assert.deepEqual(seen.takings, { left: 2, perDay: 3, kinds: ['mine'] });
    assert.deepEqual(
      seen.chests.map(({ id, ...chest }) => [typeof id, chest]),
      [['number', { kind: 'mine', name: 'Kopalnia', loot: TAKING, ready: true, takings: 1, hours: 0, attacks: 0, bonus: false }]],
    );
    assert.equal(await dot('mira'), true);
    // The same kind again that day: the territory, but no loot of a taking.
    const again = await take('wodz', 'mine');
    assert.deepEqual([again.attack.text, again.attack.lootText], ['Pasek pusty: Kopalnia I należy teraz do Twojej gildii!', null]);
    assert.deepEqual(await takingsOf('Wódz'), ['mine']);
    await take('wodz', 'forge');
    await take('wodz', 'altar');
    assert.deepEqual((await view('druh')).takings, { left: 0, perDay: 3, kinds: ['mine', 'forge', 'altar'] });
    // The fourth kind brings nothing to them, but does to one new to the guild,
    // who had no loot of a taking that day: each member's own count.
    await character('jaga', 'Jaga', 60);
    await join('Jaga', 'GT');
    assert.equal((await take('wodz', 'lake')).attack.lootText, null);
    assert.deepEqual([await takingsOf('Wódz'), await takingsOf('Jaga')], [['mine', 'forge', 'altar'], ['lake']]);
    // Out of the guild, it keeps what it has and opens it.
    await run('DELETE FROM guild_members WHERE character_id = ?', await idOf('Jaga'));
    const alone = (await view('jaga')).chests;
    assert.deepEqual(alone.map((one) => [one.kind, one.ready]), [['lake', true]]);
    assert.equal((await claim('jaga', alone[0].id)).status, 200);
    // From midnight anew, the same kinds too.
    clock.now = questPeriod('daily', TUESDAY, content).endsAt + 60000;
    assert.deepEqual((await view('wodz')).takings, { left: 3, perDay: 3, kinds: [] });
    await take('druh', 'mine');
    assert.deepEqual(await takingsOf('Wódz'), ['mine', 'forge', 'altar', 'mine']);
    assert.deepEqual((await view('wodz')).chests.map((one) => [one.kind, one.takings, one.loot]), [['mine', 2, 2 * TAKING], ['forge', 1, TAKING], ['altar', 1, TAKING]]);
  });

  test("an attack's loot to who made it, a lost one's too; a chest with less than a quarter of a day's waits, then opens with all in it, once", async () => {
    clock.now = TUESDAY;
    await gontyna();
    await guild('KR', 'Kruki', [
      ['wrona', 'Wrona', 120],
      ['kruk', 'Kruk', 110],
      ['sowa', 'Sowa', 100],
    ]);
    await view('wodz');
    // Gontyna's Ołtarz, defended by its strong leader: no echo Wrona breaks.
    const altar = await first("SELECT id FROM conquest_territories WHERE kind = 'altar'");
    await run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = ? WHERE id = ?', await guildOf('GT'), TUESDAY - 5 * HOUR, TUESDAY + 19 * HOUR, TUESDAY - 4 * HOUR, altar.id);
    for (const [place, name] of ['Wódz', 'Druh', 'Mira'].entries()) await run('INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (?, 2, ?, ?)', altar.id, await idOf(name), place);
    await makeClimber(await server.db(), await idOf('Wódz'));
    await run("UPDATE characters SET level = 20, class_level = 20 WHERE name = 'Wrona'");
    const challenge = async () => as('wrona', 'POST', '/api/guild/conquest/challenge', { territory: altar.id, defender: await idOf('Wódz') });
    for (let n = 1; n <= rules.attacksPerDay; n++) {
      const lost = await challenge();
      assert.equal(lost.status, 200, JSON.stringify(lost.data).slice(0, 300));
      assert.deepEqual([lost.data.duel.result, lost.data.duel.lootText], ['loss', 'Łup za ten atak czeka w skrzyni: Ołtarz Pradawnych.']);
      const [chest, ...rest] = lost.data.conquest.chests;
      const ready = n * ATTACK >= TAKING;
      assert.deepEqual([chest.kind, chest.attacks, chest.loot, chest.ready, rest.length], ['altar', n, n * ATTACK, ready, 0]);
      assert.equal(await dot('wrona'), ready, `${n}`);
      if (!ready) {
        const refused = await claim('wrona', chest.id);
        assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [409, 'chest_small', rules.texts.errors.small]);
      }
    }
    assert.equal(ATTACK * rules.attacksPerDay, TAKING);
    assert.equal((await challenge()).data.error.code, 'no_attacks');
    // Nobody else has loot of it, and the three attacks' rows open as one chest,
    // even asked for twice at once.
    assert.deepEqual([(await view('kruk')).chests, (await view('wodz')).chests], [[], []]);
    const { chests } = await view('wrona');
    const asked = await Promise.all([claim('wrona', chests[0].id), claim('wrona', chests[0].id)]);
    assert.deepEqual(asked.map((one) => one.status).sort(), [200, 409]);
    const opened = asked.find((one) => one.status === 200).data;
    const materials = Object.values(JSON.parse((await first("SELECT materials FROM characters WHERE name = 'Wrona'")).materials)).reduce((sum, count) => sum + count, 0);
    assert.equal(Object.values(opened.chest.goods.materials).reduce((sum, count) => sum + count, 0), TAKING * rules.package.materials * 2);
    assert.equal(materials, TAKING * rules.package.materials * 2);
    assert.match(opened.chest.text, /^Skrzynia z terytorium Ołtarz Pradawnych otwarta\. W środku: /);
    const rows = await all("SELECT opened_at, contents FROM conquest_chests WHERE character_id = ? ORDER BY id", await idOf('Wrona'));
    assert.deepEqual(rows.map((one) => [one.opened_at, one.contents !== null]), [[TUESDAY, true], [TUESDAY, false], [TUESDAY, false]]);
    for (const row of await all('SELECT id FROM conquest_chests WHERE character_id = ?', await idOf('Wrona'))) assert.equal((await claim('wrona', row.id)).data.error.code, 'claimed');
    assert.deepEqual([opened.conquest.chests, await dot('wrona')], [[], false]);
  });

  test('what was there before: a chest that waited opens at once, a hold begun then has its taking with its hours, both as the new rule has them', async () => {
    clock.now = TUESDAY;
    await gontyna();
    await view('wodz');
    const gt = await guildOf('GT');
    const wodz = await idOf('Wódz');
    // A chest of 1,9 hours of the Ołtarz, as the player's, written down by the
    // version before.
    await run('INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at) VALUES (?, ?, ?, 2, 1.9, 0, ?, ?, ?)', wodz, gt, 'altar', TUESDAY - 3 * HOUR, TUESDAY - 1.1 * HOUR, TUESDAY - HOUR);
    const hour = (rules.holdHours - TAKING) / rules.holdHours;
    const [old] = (await view('wodz')).chests;
    assert.deepEqual([old.kind, old.hours, old.ready, old.takings], ['altar', 1.9, true, 0]);
    assert.ok(Math.abs(old.loot - (TAKING + hour * 1.9)) < 1e-9 && old.loot > 1.9);
    assert.equal(await dot('wodz'), true);
    // Two holds end: the Kuźnia's begun before, the Jezioro's taken with its
    // loot given.
    const since = TUESDAY - 20 * HOUR;
    await run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, looted = CASE kind WHEN ? THEN 1 ELSE 0 END WHERE kind IN (?, ?)', gt, since, TUESDAY, 'lake', 'lake', 'forge');
    await cron(TUESDAY);
    const held = Object.fromEntries((await view('druh')).chests.map((one) => [one.kind, one]));
    assert.deepEqual([held.forge.hours, held.forge.loot, held.forge.bonus, held.forge.ready], [20, TAKING + hour * 20, true, true]);
    assert.deepEqual([held.lake.hours, held.lake.loot, held.lake.bonus, held.lake.ready], [20, hour * 20, true, true]);
    // The old one opened with what came to it since: one chest of the kind.
    await run("INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at, source, loot) VALUES (?, ?, 'altar', 1, 0, 0, ?2, ?2, ?2, 'attack', 2)".replaceAll('?2', String(TUESDAY)), wodz, gt);
    const both = (await view('wodz')).chests.find((one) => one.kind === 'altar');
    assert.deepEqual([both.id, both.attacks, both.hours], [old.id, 1, 1.9]);
    const opened = await claim('wodz', both.id);
    assert.equal(opened.status, 200, JSON.stringify(opened.data).slice(0, 300));
    const count = Object.values(opened.data.chest.goods.materials).reduce((sum, one) => sum + one, 0);
    assert.ok(count >= 9 && count <= 10, `${count}`);
    assert.equal((await first("SELECT COUNT(*) AS count FROM conquest_chests WHERE character_id = ? AND kind = 'altar' AND opened_at IS NULL", wodz)).count, 0);
    // A character made since in its place has neither its loot nor its count.
    await run('UPDATE characters SET created_at = ? WHERE id = ?', TUESDAY + 1, wodz);
    assert.deepEqual((await view('wodz')).chests, []);
  });
});
