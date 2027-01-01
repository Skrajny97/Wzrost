// Podbój, the Ziemie Niczyje (CONQUEST; src/server/conquest.js,
// src/engine/conquest.js, src/client/guild-conquest.js; 1415–1436). Off,
// as in the game until the author turns it on, nothing of it shows: the
// content has no conquest, the Namiot Wojenny no third part, its routes
// answer "not found" and the guild's dots have no word of it. On: the map
// made at the first look, a guild's own bar of a guardian from its active
// members, three attacks a Polish day, a guild without three active members
// kept out, the race seen by another guild (1435 B), the bar emptied taking
// the territory with its defenders, clock and shield and the Kronika's
// line, one territory of a kind and three at most; the defenders' echoes
// broken in duels of the Arena passing the territory on with the old
// holders' loot for their hours; a hold's 24 hours ended by the cron with the
// bonus, a chest opened once; the Skrzynia Sławy counting a Podbój attack; and
// the dot of Podbój only for an attack the guild may make or a chest (the
// author, 22.12.2026). The loot of the takings and the attacks (4032-A) is in
// test/conquest-loot.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { conquestGuardianHp, conquestKind, questPeriod } from '../src/engine/index.js';
import { makeClimber } from './helpers/climb.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.conquest;
const HOUR = 3600000;
const DAY = 24 * HOUR;
// Tuesday 1 December 2026, noon in Poland.
const TUESDAY = Date.UTC(2026, 11, 1, 11);

function conquestServer(vars) {
  const server = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on', ...vars });
  const cookies = {};
  const clock = { now: TUESDAY };
  const as = (login, method, path, body) => server.call(method, path, { cookie: cookies[login], body, now: clock.now });
  const run = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await server.db()).prepare(sql).bind(...binds).all()).results;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const guildOf = async (tag) => (await first('SELECT id FROM guilds WHERE tag = ?', tag)).id;
  // A character of an account of its own, at `level`, its account seen now.
  async function character(login, name, level, classId = 'warrior') {
    ({ cookie: cookies[login] } = await server.signUp(login));
    await server.call('POST', '/api/character', { cookie: cookies[login], body: { name, classId, appearance: 'female' }, now: clock.now });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 5000 WHERE name = ?', level, Math.min(level, 99), name);
    await run('UPDATE sessions SET expires_at = ?', TUESDAY + 60 * DAY);
    await run('UPDATE users SET seen_at = ? WHERE login = ?', clock.now, login);
  }
  // A guild of `tag` founded by its leader, with `members` (login, name,
  // level) joined long ago.
  async function guild(tag, name, [leader, ...members]) {
    await character(...leader);
    assert.equal((await as(leader[0], 'POST', '/api/guild/found', { name, tag })).status, 200);
    for (const member of members) {
      await character(...member);
      await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 2)", await idOf(member[1]), await guildOf(tag));
    }
    await run('UPDATE guild_members SET joined_at = 2 WHERE guild_id = ?', await guildOf(tag));
  }
  const gontyna = () =>
    guild('GT', 'Gontyna', [
      ['wodz', 'Wódz', 146],
      ['druh', 'Druh', 120],
      ['mira', 'Mira', 120],
    ]);
  const kruki = () =>
    guild('KR', 'Kruki', [
      ['wrona', 'Wrona', 146],
      ['kruk', 'Kruk', 110],
      ['sowa', 'Sowa', 100],
    ]);
  const view = async (login) => {
    const answer = await as(login, 'GET', '/api/guild/conquest');
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    return answer.data.conquest;
  };
  const territory = async (kind, copy = 1) => first('SELECT * FROM conquest_territories WHERE kind = ? AND copy = ?', kind, copy);
  const cron = (at) => server.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  const chronicle = async (tag) => all('SELECT text, chronicle_key FROM chat_messages WHERE channel = ? AND chronicle_key LIKE ? ORDER BY id', `guild:${await guildOf(tag)}`, 'conquest:%');
  return { ...server, as, run, first, all, idOf, guildOf, clock, character, gontyna, kruki, view, territory, cron, chronicle };
}

describe('Podbój off', () => {
  const { as, call, gontyna } = conquestServer({ CONQUEST: '' });

  test('no conquest in the content nor in the Namiot Wojenny, its routes "not found", no dot of it', async () => {
    await gontyna();
    const page = (await call('GET', '/api/content')).data;
    assert.equal(page.conquest, null);
    const tent = page.guildBoard.places.find((place) => place.id === 'tent');
    assert.ok(!tent.parts.includes('conquest'));
    assert.equal(tent.line, content.guilds.board.places.find((place) => place.id === 'tent').line);
    assert.ok(page.guildBoard.places.every((place) => !Object.hasOwn(place, 'lineConquest')));
    assert.equal((await as('wodz', 'GET', '/api/guild/conquest')).status, 404);
    for (const path of ['attack', 'challenge', 'claim']) assert.equal((await as('wodz', 'POST', `/api/guild/conquest/${path}`, {})).status, 404, path);
    const todo = (await as('wodz', 'GET', '/api/guild/todo')).data.todo;
    assert.equal(Object.hasOwn(todo, 'conquest'), false);
    // The Skrzynia Sławy's list has no Podbój while it is off.
    assert.ok(!(await as('wodz', 'GET', '/api/guild/fame-chest')).data.parts.includes('conquest'));
  });
});

describe('Podbój on', () => {
  const server = conquestServer({ CONQUEST: 'on' });
  const { as, run, first, all, idOf, guildOf, clock, gontyna, kruki, view, territory, cron, chronicle } = server;
  const attack = (login, where, kind = 'strike') => as(login, 'POST', '/api/guild/conquest/attack', { territory: where.id, kind });

  test("the map at the first look, the guild's own bar from its active members, three attacks a Polish day", async () => {
    clock.now = TUESDAY;
    await gontyna();
    const page = (await as('wodz', 'GET', '/api/content')).data;
    assert.deepEqual(
      page.conquest.kinds.map((kind) => kind.id),
      rules.kinds.map((kind) => kind.id),
    );
    assert.equal(page.conquest.texts.errors, undefined);
    const tent = page.guildBoard.places.find((place) => place.id === 'tent');
    assert.deepEqual([tent.parts.includes('conquest'), tent.line], [true, 'Oblężenia, krainy pod sztandarem i Podbój']);
    assert.equal(page.guildBoard.partNames.conquest, 'Podbój');

    const map = await view('wodz');
    // One guild with three active members: one copy of each kind.
    assert.equal(map.territories.length, rules.kinds.length);
    assert.deepEqual(map.guild, { id: await guildOf('GT'), tag: 'GT', name: 'Gontyna', active: 3, qualifies: true, held: 0 });
    assert.deepEqual(map.attacks, { left: 3, perDay: 3 });
    const mine = map.territories.find((one) => one.kind === 'mine');
    assert.equal(mine.name, 'Kopalnia I');
    assert.equal(mine.holder, null);
    // The bar the guild would get: its three active members, whom the Leże
    // has not measured yet, at their rounded average level, (146 + 120 + 120) / 3.
    const maxHp = conquestGuardianHp({ strengths: [1, 1, 1], level: 129, kind: conquestKind('mine', content) }, content);
    assert.deepEqual(mine.guardian, { monsterId: 'basilisk', name: content.monstersById.basilisk.name, level: 129, maxHp, hp: maxHp, started: false });
    assert.deepEqual(mine.race, { others: 0, leader: 0 });
    assert.equal(map.chests.length, 0);
    assert.ok(map.loot.mine.hourly.length > 0 && map.loot.altar.bonus.rare.length > 0);
    // #463: the Puszcza's herbs are those Zielarstwo revealed, and the view
    // says so; the Ołtarz's materials do not depend on a profession.
    assert.deepEqual(map.loot.forest.known, { profession: content.professionsById.herbalism.name, level: 1 });
    assert.equal(map.loot.altar.known, null);

    const struck = await attack('wodz', mine);
    assert.equal(struck.status, 200, JSON.stringify(struck.data).slice(0, 300));
    assert.ok(struck.data.attack.damage > 0 && struck.data.attack.fight.events.length > 0);
    assert.equal(struck.data.attack.hp, maxHp - struck.data.attack.damage);
    assert.equal(struck.data.attack.taken, false);
    const after = struck.data.conquest.territories.find((one) => one.kind === 'mine');
    assert.deepEqual([after.guardian.started, after.guardian.hp, struck.data.conquest.attacks.left], [true, maxHp - struck.data.attack.damage, 2]);
    // A podcięcie waits on the guild's bar for the others' Cios.
    const cut = await attack('wodz', mine, 'undercut');
    assert.equal(cut.status, 200);
    assert.equal(cut.data.attack.kind, 'undercut');
    const druh = (await view('druh')).territories.find((one) => one.kind === 'mine');
    assert.deepEqual(
      druh.undercuts.waiting.map((one) => one.name),
      ['Wódz'],
    );
    assert.deepEqual(druh.undercuts.boosted, { count: 1, cuts: 'podcięcie', percent: 60 });
    assert.equal((await attack('wodz', mine)).status, 200);
    const fourth = await attack('wodz', mine);
    assert.equal(fourth.status, 409);
    assert.equal(fourth.data.error.code, 'no_attacks');
    assert.equal((await first('SELECT COUNT(*) AS count FROM conquest_attacks WHERE character_id = ?', await idOf('Wódz'))).count, 3);
    // The next Polish day, three again.
    clock.now = questPeriod('daily', TUESDAY, content).endsAt + 60000;
    assert.equal((await view('wodz')).attacks.left, 3);
    assert.equal((await attack('wodz', mine)).status, 200);
    // Each attack made counts for the achievements (0.6.26), the refused one not.
    assert.equal(JSON.parse((await first('SELECT feats FROM characters WHERE id = ?', await idOf('Wódz'))).feats).conquestAttacks, 4);
  });

  test('a guild without three members active in the last 7 days is kept out; another guild sees the race (1435 B)', async () => {
    clock.now = TUESDAY;
    await gontyna();
    await kruki();
    await run('UPDATE users SET seen_at = ? WHERE login = ?', TUESDAY - 8 * DAY, 'mira');
    const map = await view('wodz');
    assert.deepEqual([map.guild.active, map.guild.qualifies], [2, false]);
    const mine = map.territories.find((one) => one.kind === 'mine');
    const refused = await attack('wodz', mine);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.error.code, 'not_qualified');
    // Back in the game, the guild strikes; the Kruki see one other guild
    // on the guardian, and how far it got.
    await run('UPDATE users SET seen_at = ? WHERE login = ?', TUESDAY, 'mira');
    const struck = await attack('wodz', mine);
    assert.equal(struck.status, 200, JSON.stringify(struck.data).slice(0, 300));
    const seen = (await view('wrona')).territories.find((one) => one.kind === 'mine');
    assert.equal(seen.race.others, 1);
    assert.ok(Math.abs(seen.race.leader - struck.data.attack.damage / struck.data.attack.maxHp) < 1e-9);
    assert.equal(seen.guardian.started, false);
    assert.deepEqual((await view('wodz')).territories.find((one) => one.kind === 'mine').race, { others: 0, leader: 0 });
  });

  test("the bar emptied takes the territory: its defenders, clock and shield, the Kronika's line, the other guild's bar gone; one of a kind, three at most", async () => {
    clock.now = TUESDAY;
    await gontyna();
    await kruki();
    const mine = (await view('wodz')).territories.find((one) => one.kind === 'mine');
    assert.equal((await attack('wrona', mine)).status, 200);
    assert.equal((await attack('druh', mine)).status, 200);
    await run('UPDATE conquest_bars SET hp = 1 WHERE guild_id = ?', await guildOf('GT'));
    const taken = await attack('wodz', mine);
    assert.equal(taken.status, 200, JSON.stringify(taken.data).slice(0, 300));
    assert.deepEqual([taken.data.attack.taken, taken.data.attack.hp, taken.data.attack.damage], [true, 0, 1]);
    assert.match(taken.data.attack.text, /Kopalnia I należy teraz do Twojej gildii/);
    const held = await territory('mine');
    assert.deepEqual(
      [held.guild_id, held.tenure, held.since, held.ends_at, held.shield_until],
      [await guildOf('GT'), 2, TUESDAY, TUESDAY + rules.holdHours * HOUR, TUESDAY + rules.protectionHours * HOUR],
    );
    // Its defenders: those who dealt the guardian the most (Druh, then the
    // last blow's Wódz), then the strongest active member.
    const defenders = await all('SELECT c.name FROM conquest_defenders d JOIN characters c ON c.id = d.character_id WHERE d.territory_id = ? AND d.tenure = 2 ORDER BY d.place', held.id);
    assert.equal(defenders.length, 3);
    assert.deepEqual(new Set(defenders.map((one) => one.name)), new Set(['Wódz', 'Druh', 'Mira']));
    assert.equal(defenders[2].name, 'Mira');
    assert.equal((await first('SELECT COUNT(*) AS count FROM conquest_bars WHERE territory_id = ?', held.id)).count, 0);
    const lines = await chronicle('GT');
    assert.deepEqual(lines, [{ text: 'Podbój: gildia zajmuje terytorium Kopalnia I. Ostatni cios: Wódz.', chronicle_key: `conquest:${held.id}:1:taken` }]);

    // As the guild sees it, and as the Kruki do.
    const ours = (await view('mira')).territories.find((one) => one.kind === 'mine');
    assert.deepEqual([ours.holder.own, ours.holder.tag, ours.endsAt - ours.since, ours.bonusAt - ours.since], [true, 'GT', rules.holdHours * HOUR, rules.bonusHours * HOUR]);
    const theirs = (await view('wrona')).territories.find((one) => one.kind === 'mine');
    assert.deepEqual([theirs.holder.own, theirs.defenders.length, theirs.defenders.every((one) => !one.broken)], [false, 3, true]);
    assert.equal((await view('wodz')).guild.held, 1);
    assert.equal((await attack('wrona', mine)).data.error.code, 'held');

    // A second copy of the Kopalnia: the guild has one of that kind.
    await run("INSERT INTO conquest_territories (kind, copy, tenure, guild_id, since) VALUES ('mine', 2, 1, NULL, ?)", TUESDAY);
    const second = await territory('mine', 2);
    assert.equal((await attack('druh', second)).data.error.code, 'kind_taken');
    // Three territories: no fourth.
    await run("UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = ? WHERE kind IN ('forge', 'altar')", await guildOf('GT'), TUESDAY, TUESDAY + DAY, TUESDAY + HOUR);
    const lake = await territory('lake');
    const full = await attack('druh', lake);
    assert.equal(full.data.error.code, 'full');
    assert.equal((await view('druh')).guild.held, 3);
  });

  test("the echoes: shielded at first, broken in duels of the Arena, the territory passes on with the old holders' loot for their hours", async () => {
    clock.now = TUESDAY;
    await gontyna();
    await kruki();
    await view('wodz');
    // Gontyna has held the Kopalnia for 5 hours; its defenders are weak.
    const mine = await territory('mine');
    const gt = await guildOf('GT');
    await run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = ? WHERE id = ?', gt, TUESDAY - 5 * HOUR, TUESDAY + 19 * HOUR, TUESDAY + HOUR, mine.id);
    const names = ['Wódz', 'Druh', 'Mira'];
    for (const [place, name] of names.entries()) await run('INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (?, 2, ?, ?)', mine.id, await idOf(name), place);
    await run("UPDATE characters SET level = 1, class_level = 1, created_at = ? WHERE name IN ('Wódz', 'Druh', 'Mira')", TUESDAY - DAY);
    // Wrona is a strong warrior of level 200.
    await makeClimber(await server.db(), await idOf('Wrona'));
    const challenge = (defender) => as('wrona', 'POST', '/api/guild/conquest/challenge', { territory: mine.id, defender });

    const shielded = await challenge(await idOf('Wódz'));
    assert.equal(shielded.status, 409);
    assert.equal(shielded.data.error.code, 'shielded');
    clock.now = TUESDAY + HOUR + 60000;
    assert.equal((await challenge(999999)).data.error.code, 'no_defender');
    for (const [index, name] of names.entries()) {
      const duel = await challenge(await idOf(name));
      assert.equal(duel.status, 200, JSON.stringify(duel.data).slice(0, 300));
      assert.equal(duel.data.duel.result, 'win', name);
      assert.ok(duel.data.duel.fight.events.length > 0);
      assert.equal(duel.data.duel.taken, index === names.length - 1);
      if (index === 0) {
        const seen = (await view('kruk')).territories.find((one) => one.id === mine.id);
        assert.deepEqual(
          seen.defenders.map((one) => one.broken),
          [true, false, false],
        );
        // Broken once is enough.
        assert.equal((await as('kruk', 'POST', '/api/guild/conquest/challenge', { territory: mine.id, defender: await idOf('Wódz') })).data.error.code, 'broken');
      }
    }
    const passed = await territory('mine');
    const kr = await guildOf('KR');
    assert.deepEqual([passed.guild_id, passed.tenure, passed.since, passed.shield_until], [kr, 3, clock.now, clock.now + rules.protectionHours * HOUR]);
    const defenders = await all('SELECT c.name FROM conquest_defenders d JOIN characters c ON c.id = d.character_id WHERE d.territory_id = ? AND d.tenure = 3 ORDER BY d.place', mine.id);
    assert.deepEqual(
      defenders.map((one) => one.name),
      ['Wrona', 'Kruk', 'Sowa'],
    );
    // Gontyna's members: loot each for the 6 hours held, no bonus.
    const chests = await all("SELECT c.name, x.hours, x.bonus, x.kind FROM conquest_chests x JOIN characters c ON c.id = x.character_id WHERE x.source = 'hold' ORDER BY c.name");
    const hours = Math.round(((clock.now - (TUESDAY - 5 * HOUR)) / HOUR) * 100) / 100;
    assert.deepEqual(
      chests.map((one) => [one.name, one.hours, one.bonus, one.kind]),
      [
        ['Druh', hours, 0, 'mine'],
        ['Mira', hours, 0, 'mine'],
        ['Wódz', hours, 0, 'mine'],
      ],
    );
    assert.deepEqual(
      (await chronicle('KR')).map((one) => one.text),
      ['Podbój: gildia odbiera terytorium Kopalnia I gildii [GT] Gontyna. Ostatni pojedynek: Wrona.'],
    );
    assert.deepEqual(
      (await chronicle('GT')).map((one) => one.text),
      ['Podbój: [KR] Kruki odbiera gildii terytorium Kopalnia I po 6 godz. Łup za te godziny czeka w Podboju.'],
    );
    // Three duels: Wrona's attacks of the day are used up; each counts for
    // the achievements (0.6.26), those refused before them not.
    assert.equal((await view('wrona')).attacks.left, 0);
    assert.equal(JSON.parse((await first('SELECT feats FROM characters WHERE id = ?', await idOf('Wrona'))).feats).conquestAttacks, 3);
  });

  // The author, 22.12.2026: „Podboje nie powinny się świecić na żółto
  // powiadomieniem, jeśli Gildia ma wszystkie 3 tereny możliwe zajęte”.
  test('the dot: an attack left while the guild strikes a guardian it may beat, never with all its territories held', async () => {
    clock.now = TUESDAY;
    await gontyna();
    const dot = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.todo.conquest;
    const gt = await guildOf('GT');
    const hold = (kind) => run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ? WHERE kind = ?', gt, TUESDAY - HOUR, TUESDAY + 23 * HOUR, kind);
    const free = (kind) => run('UPDATE conquest_territories SET guild_id = NULL, ends_at = NULL WHERE kind = ?', kind);
    await view('wodz');
    assert.equal(await dot('druh'), false);
    // A guardian struck: the others' attacks wait.
    assert.equal((await attack('wodz', await territory('mine'))).status, 200);
    assert.equal(await dot('druh'), true);
    // One place left: still an attack to make.
    const others = rules.kinds.map((kind) => kind.id).filter((kind) => kind !== 'mine');
    for (const kind of others.slice(0, rules.maxHeld - 1)) await hold(kind);
    assert.equal(await dot('druh'), true);
    // The last one held: nothing to take, so no dot, and the attack itself is refused.
    await hold(others[rules.maxHeld - 1]);
    assert.equal((await view('druh')).guild.held, rules.maxHeld);
    assert.equal(await dot('druh'), false);
    assert.equal((await attack('druh', await territory('mine'))).data.error.code, 'full');
    // A chest waits for its owner alone, whatever the guild holds.
    await run('INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at) VALUES (?, ?, ?, 1, 24, 1, 0, 1, ?)', await idOf('Druh'), gt, 'lake', TUESDAY);
    await run('UPDATE characters SET created_at = ? WHERE name = ?', TUESDAY - DAY, 'Druh');
    assert.deepEqual([await dot('druh'), await dot('mira')], [true, false]);
    // A place free again: the attack calls anew, but not one on a kind held
    // already nor of a guild with too few active members.
    await free(others[0]);
    assert.equal(await dot('mira'), true);
    await run("INSERT INTO conquest_territories (kind, copy, tenure, guild_id, since, ends_at) VALUES ('mine', 2, 2, ?, ?, ?)", gt, TUESDAY - HOUR, TUESDAY + 23 * HOUR);
    await free(others[1]);
    assert.equal(await dot('mira'), false);
    assert.equal((await attack('mira', await territory('mine'))).data.error.code, 'kind_taken');
    await run("DELETE FROM conquest_territories WHERE kind = 'mine' AND copy = 2");
    assert.equal(await dot('mira'), true);
    await run('UPDATE users SET seen_at = ? WHERE login = ?', TUESDAY - 8 * DAY, 'druh');
    assert.equal(await dot('mira'), false);
  });

  test("a hold's 24 hours: the cron gives the territory back to the System with a fresh guardian, the members' chests with the bonus, each opened once", async () => {
    clock.now = TUESDAY;
    await gontyna();
    await view('wodz');
    const obelisk = await territory('obelisk');
    const gt = await guildOf('GT');
    const since = TUESDAY - DAY - 60000;
    await run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = ? WHERE id = ?', gt, since, since + DAY, since + HOUR, obelisk.id);
    await run('INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (?, 2, ?, 0)', obelisk.id, await idOf('Druh'));
    await cron(TUESDAY);
    const back = await territory('obelisk');
    assert.deepEqual([back.guild_id, back.tenure, back.since, back.ends_at], [null, 3, since + DAY, null]);
    assert.equal((await first('SELECT COUNT(*) AS count FROM conquest_defenders')).count, 0);
    const chests = await all('SELECT character_id, hours, bonus FROM conquest_chests ORDER BY character_id');
    assert.deepEqual(
      chests.map((one) => [one.hours, one.bonus]),
      [
        [24, 1],
        [24, 1],
        [24, 1],
      ],
    );
    assert.deepEqual(
      (await chronicle('GT')).map((one) => one.text),
      ['Podbój: terytorium Obelisk Systemu I wraca do Systemu po 24 godz. Łup za te godziny czeka w Podboju.'],
    );
    // A second run ends nothing more.
    await cron(TUESDAY + 60000);
    assert.equal((await first('SELECT COUNT(*) AS count FROM conquest_chests')).count, 3);

    const map = await view('wodz');
    assert.deepEqual(
      map.chests.map((one) => [one.name, one.hours, one.bonus]),
      [['Obelisk Systemu', 24, true]],
    );
    assert.equal((await as('wodz', 'GET', '/api/guild/todo')).data.todo.conquest, true);
    const before = await first('SELECT scrolls, steady_scrolls FROM characters WHERE name = ?', 'Wódz');
    const opened = await as('wodz', 'POST', '/api/guild/conquest/claim', { chest: map.chests[0].id });
    assert.equal(opened.status, 200, JSON.stringify(opened.data).slice(0, 300));
    // 16 Zwojów utrwalenia for the whole hold, 4 Zwoje ochronne for the bonus (8
    // and 2 since #535 till 0.8.124).
    assert.deepEqual(opened.data.chest.goods.scrolls, { 'steady-scroll': 16, 'ward-scroll': 4 });
    // The same for the page's slots, each with its kind and name.
    const { held } = opened.data.chest;
    assert.deepEqual([held.gold, held.timePoints, held.materials], [0, 0, []]);
    assert.deepEqual(held.goods.map((good) => [good.kind, good.id, good.count]).sort(), [['scroll', 'steady-scroll', 16], ['scroll', 'ward-scroll', 4]]);
    assert.ok(held.goods.every((good) => /^Zwój /.test(good.name)), JSON.stringify(held.goods));
    assert.match(opened.data.chest.text, /^Skrzynia z terytorium Obelisk Systemu otwarta\. W środku: 16 × .+, 4 × .+\.$/);
    const now = await first('SELECT scrolls, steady_scrolls FROM characters WHERE name = ?', 'Wódz');
    assert.deepEqual([now.steady_scrolls - before.steady_scrolls, now.scrolls - before.scrolls], [16, 4]);
    assert.equal(opened.data.conquest.chests.length, 0);
    assert.equal(opened.data.character.name, 'Wódz');
    const again = await as('wodz', 'POST', '/api/guild/conquest/claim', { chest: map.chests[0].id });
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'claimed');
    // Another's chest is not the character's to open.
    const other = (await view('druh')).chests[0];
    assert.equal((await as('wodz', 'POST', '/api/guild/conquest/claim', { chest: other.id })).status, 404);
    assert.equal((await as('wodz', 'GET', '/api/guild/todo')).data.todo.conquest, false);

    // #535: the Skarbiec's chest of a whole hold, always with Time Points since
    // 0.8.124, given to the character and named in the chest's words.
    const wodz = await idOf('Wódz');
    await run('INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at) VALUES (?, ?, ?, 1, 24, 0, ?, ?, ?)', wodz, gt, 'treasury', since, since + DAY, TUESDAY);
    const had = await first('SELECT gold, time_points FROM characters WHERE id = ?', wodz);
    const treasury = await as('wodz', 'POST', '/api/guild/conquest/claim', { chest: (await view('wodz')).chests[0].id });
    assert.equal(treasury.status, 200, JSON.stringify(treasury.data).slice(0, 300));
    const { goods, held: shown, text } = treasury.data.chest;
    assert.ok(goods.gold > 0 && goods.timePoints >= 1 && goods.timePoints <= 15, JSON.stringify(goods));
    assert.deepEqual([shown.gold, shown.timePoints], [goods.gold, goods.timePoints]);
    const has = await first('SELECT gold, time_points FROM characters WHERE id = ?', wodz);
    assert.deepEqual([has.gold - had.gold, has.time_points - had.time_points], [goods.gold, goods.timePoints]);
    assert.match(text, /\d+ Punkt(y|ów)? Czasu\.$/);
  });

  test("a disbanded guild's territory goes back to the System at the next look, with nobody's chest", async () => {
    clock.now = TUESDAY;
    await gontyna();
    await kruki();
    await view('wrona');
    const lake = await territory('lake');
    const gt = await guildOf('GT');
    await run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = ? WHERE id = ?', gt, TUESDAY - 3 * HOUR, TUESDAY + 21 * HOUR, TUESDAY - 2 * HOUR, lake.id);
    await run('DELETE FROM guild_members WHERE guild_id = ?', gt);
    await run('DELETE FROM guilds WHERE id = ?', gt);
    const seen = (await view('wrona')).territories.find((one) => one.id === lake.id);
    assert.equal(seen.holder, null);
    assert.deepEqual([(await territory('lake')).tenure, (await territory('lake')).since], [3, TUESDAY]);
    assert.equal((await first('SELECT COUNT(*) AS count FROM conquest_chests')).count, 0);
  });

  test("the Skrzynia Sławy counts a Podbój attack as something done for the guild", async () => {
    clock.now = TUESDAY;
    await gontyna();
    const week = questPeriod('weekly', TUESDAY, content);
    const last = questPeriod('weekly', week.startsAt - 1, content);
    const gt = await guildOf('GT');
    await run('INSERT OR REPLACE INTO guild_fame (guild_id, week, points) VALUES (?, ?, 1200)', gt, last.key);
    await run("UPDATE characters SET created_at = ? WHERE name IN ('Druh', 'Mira')", last.startsAt);
    await run("INSERT INTO conquest_attacks (character_id, guild_id, territory_id, tenure, kind, damage, day, at) VALUES (?, ?, 1, 1, 'strike', 50, 'x', ?)", await idOf('Druh'), gt, last.startsAt + HOUR);
    const chest = async (login) => (await as(login, 'GET', '/api/guild/fame-chest')).data;
    const druh = await chest('druh');
    assert.equal(druh.last.state, 'ready');
    assert.ok(druh.parts.includes('conquest'));
    assert.equal((await chest('mira')).last.state, 'unearned');
  });

  // A kind with a copy too many (the author, 22.12.2026: „Wszystkiego w
  // Podboju jest po jednej kopii poza Skarbcem i Obeliskiem Systemu juz od
  // dluzszego czasu”): taken from guild to guild, it had a new clock every
  // time and never came back to the System to go.
  describe('a copy too many of a kind', () => {
    // Gontyna's hold of a copy since 5 hours, till `ends`, by its three weak
    // members; the Kruki's Wrona and Kruk of level 200.
    const NAMES = ['Wódz', 'Druh', 'Mira'];
    async function held(kind, copy, ends) {
      await run('INSERT OR IGNORE INTO conquest_territories (kind, copy, tenure, guild_id, since) VALUES (?, ?, 1, NULL, ?)', kind, copy, TUESDAY - 9 * HOUR);
      const place = await territory(kind, copy);
      await run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = ? WHERE id = ?', await guildOf('GT'), TUESDAY - 5 * HOUR, ends, TUESDAY - 4 * HOUR, place.id);
      for (const [index, name] of NAMES.entries()) await run('INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (?, 2, ?, ?)', place.id, await idOf(name), index);
    }
    async function scene() {
      clock.now = TUESDAY;
      await gontyna();
      await kruki();
      await view('wodz');
      await run("UPDATE characters SET level = 1, class_level = 1, created_at = ? WHERE name IN ('Wódz', 'Druh', 'Mira')", TUESDAY - DAY);
      for (const name of ['Wrona', 'Kruk']) await makeClimber(await server.db(), await idOf(name));
    }
    // All three echoes broken by `login`: the territory taken.
    async function take(login, kind, copy) {
      const place = await territory(kind, copy);
      for (const name of NAMES) {
        const duel = await as(login, 'POST', '/api/guild/conquest/challenge', { territory: place.id, defender: await idOf(name) });
        assert.equal(duel.data.duel?.result, 'win', JSON.stringify(duel.data).slice(0, 300));
      }
      return territory(kind, copy);
    }
    const copiesOf = async (kind) => (await all('SELECT copy, guild_id FROM conquest_territories WHERE kind = ? ORDER BY copy', kind)).map((one) => [one.copy, one.guild_id !== null]);
    const surplusOf = async (login, kind) => (await view(login)).territories.filter((one) => one.kind === kind).map((one) => one.surplus);

    test('taken from another guild it keeps its clock and goes from the map once it ends; a rightful one gets 24 hours', async () => {
      await scene();
      const ends = TUESDAY + 6 * HOUR;
      await held('mine', 1, ends);
      await held('mine', 2, TUESDAY + 19 * HOUR);
      await held('forge', 1, TUESDAY + 6 * HOUR);
      // Two guilds play: one copy of each kind is right.
      assert.deepEqual([await surplusOf('wrona', 'mine'), await surplusOf('wrona', 'forge')], [[true, true], [false]]);
      const mine = await take('wrona', 'mine', 1);
      assert.deepEqual([mine.guild_id, mine.since, mine.ends_at, mine.shield_until], [await guildOf('KR'), TUESDAY, ends, TUESDAY + rules.protectionHours * HOUR]);
      const forge = await take('kruk', 'forge', 1);
      assert.deepEqual([forge.guild_id, forge.ends_at], [await guildOf('KR'), TUESDAY + rules.holdHours * HOUR]);
      // On time it is back with the System and gone, the other copy stays, no
      // longer one too many, and once it is free too there is still one.
      await cron(ends);
      assert.deepEqual(await copiesOf('mine'), [[2, true]]);
      assert.equal((await first("SELECT COUNT(*) AS count FROM conquest_chests WHERE kind = 'mine' AND hours = 6 AND source = 'hold'")).count, 3);
      clock.now = ends;
      assert.deepEqual(await surplusOf('wrona', 'mine'), [false]);
      await cron(TUESDAY + 19 * HOUR);
      assert.deepEqual(await copiesOf('mine'), [[2, false]]);
      await cron(TUESDAY + 20 * HOUR);
      assert.deepEqual(await copiesOf('mine'), [[2, false]]);
    });

    test('its shield ends with it; more guilds playing keep it, with 24 hours again', async () => {
      await scene();
      const soon = TUESDAY + 20 * 60000;
      await held('mine', 1, soon);
      await held('mine', 2, TUESDAY + 9 * HOUR);
      const mine = await take('wrona', 'mine', 1);
      assert.deepEqual([mine.ends_at, mine.shield_until], [soon, soon]);
      // Six more guilds of three: eight call for two copies of each kind.
      await run("INSERT INTO users (login, password_hash, created_at, seen_at) VALUES ('reszta', 'x', 1, ?)", TUESDAY + 3 * HOUR);
      const { id: user } = await first("SELECT id FROM users WHERE login = 'reszta'");
      for (let n = 1; n <= 6; n += 1) {
        await run('INSERT INTO guilds (name, name_key, tag, created_at) VALUES (?, ?, ?, 1)', `Gród ${n}`, `gród ${n}`, `G${n}`);
        for (let m = 1; m <= 3; m += 1) {
          await run("INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at) SELECT ?, 'aside', ?, ?, class_id, appearance, 50, 50, position, hp, hp_at, 1 FROM characters WHERE name = 'Sowa'", user, `Osadnik ${n}${m}`, `osadnik ${n}${m}`);
          await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 2)", await idOf(`Osadnik ${n}${m}`), await guildOf(`G${n}`));
        }
      }
      assert.deepEqual(await surplusOf('wrona', 'mine'), [false, false]);
      await cron(soon);
      assert.deepEqual(await copiesOf('mine'), [[1, false], [2, true]]);
      const second = await take('kruk', 'mine', 2);
      assert.equal(second.ends_at, TUESDAY + rules.holdHours * HOUR);
    });
  });

  // The copies are counted anew every hour on the hour too, not only when a
  // hold ends, so that more guilds playing, or a new guildsPerCopy (7 since
  // 0.8.40, 6 since 0.8.31, 5 before), show on the map within the hour.
  test('the copies counted anew at the top of every hour', async () => {
    clock.now = TUESDAY;
    await gontyna();
    await view('wodz');
    const mines = async () => (await first("SELECT COUNT(*) AS count FROM conquest_territories WHERE kind = 'mine'")).count;
    await run("DELETE FROM conquest_territories WHERE kind = 'mine'");
    await cron(TUESDAY + 30 * 60000);
    assert.equal(await mines(), 0);
    await cron(TUESDAY + HOUR);
    assert.equal(await mines(), 1);
  });
});
