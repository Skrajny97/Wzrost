// The HP bars of Podbój's defenders (CONQUEST_BARS; src/server/
// conquest-defenders.js, src/server/conquest.js, migration 0211; DECISIONS.md,
// "Podbój: paski HP obrońców"). On: another guild's three defenders each
// with a bar of the attacking guild's own, the HP of its card, made with its
// first attack, struck in a duel of the Arena with a Cios or a Podcięcie,
// kept over midnight, never growing; the race seen by other guilds and the
// holder; the guild's dot; the last bar emptied passing the territory on
// with its new defenders, the chests and the Kronika; a defender removed;
// echoes broken before the switch. Off (test/conquest.test.js has the
// duels): no word of the bars.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { questPeriod } from '../src/engine/index.js';
import { makeClimber } from './helpers/climb.js';
import { content } from './helpers/content.js';
import { linesOf } from './helpers/how-lines.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.conquest;
const HOUR = 3600000;
const DAY = 24 * HOUR;
// Tuesday 1 December 2026, noon in Poland.
const TUESDAY = Date.UTC(2026, 11, 1, 11);

function barsServer(vars) {
  const server = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on', CONQUEST: 'on', ...vars });
  const cookies = {};
  const clock = { now: TUESDAY };
  const as = (login, method, path, body) => server.call(method, path, { cookie: cookies[login], body, now: clock.now });
  const run = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await server.db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await server.db()).prepare(sql).bind(...binds).all()).results;
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const guildOf = async (tag) => (await first('SELECT id FROM guilds WHERE tag = ?', tag)).id;
  async function guild(tag, name, members) {
    for (const [index, [login, character, level]] of members.entries()) {
      ({ cookie: cookies[login] } = await server.signUp(login));
      await as(login, 'POST', '/api/character', { name: character, classId: 'warrior', appearance: index % 2 ? 'male' : 'female' });
      await run('UPDATE characters SET level = ?, class_level = ?, gold = 5000, created_at = ? WHERE name = ?', level, Math.min(level, 99), TUESDAY - 30 * DAY, character);
      await run('UPDATE sessions SET expires_at = ?', TUESDAY + 60 * DAY);
      await run('UPDATE users SET seen_at = ? WHERE login = ?', TUESDAY, login);
      if (index === 0) assert.equal((await as(login, 'POST', '/api/guild/found', { name, tag })).status, 200);
      else await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 2)", await idOf(character), await guildOf(tag));
    }
    await run('UPDATE guild_members SET joined_at = 2 WHERE guild_id = ?', await guildOf(tag));
  }
  const view = async (login) => {
    const answer = await as(login, 'GET', '/api/guild/conquest');
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    return answer.data.conquest;
  };
  // Gontyna holding the Kuźnia for five hours, defended by its three members
  // of level 200 with their gear, and Kruki as strong. Each defender's card
  // is written down as of four times its HP, so that no single attack empties
  // a full bar.
  async function scene() {
    clock.now = TUESDAY;
    await guild('GT', 'Gontyna', [
      ['wodz', 'Wódz', 146],
      ['druh', 'Druh', 146],
      ['mira', 'Mira', 146],
    ]);
    await guild('KR', 'Kruki', [
      ['wrona', 'Wrona', 120],
      ['kruk', 'Kruk', 120],
      ['sowa', 'Sowa', 120],
    ]);
    for (const name of ['Wódz', 'Druh', 'Mira']) await makeClimber(await server.db(), await idOf(name));
    for (const name of ['Wrona', 'Kruk', 'Sowa']) await makeClimber(await server.db(), await idOf(name));
    await view('wodz');
    const forge = await first("SELECT * FROM conquest_territories WHERE kind = 'forge'");
    await run('UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = ? WHERE id = ?', await guildOf('GT'), TUESDAY - 5 * HOUR, TUESDAY + 19 * HOUR, TUESDAY - 4 * HOUR, forge.id);
    for (const [place, name] of ['Wódz', 'Druh', 'Mira'].entries()) await run('INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (?, 2, ?, ?)', forge.id, await idOf(name), place);
    await view('wodz');
    await run('UPDATE conquest_defenders SET card_hp = card_hp * 4');
    return forge;
  }
  const strike = (login, territory, defender, kind = 'strike') => as(login, 'POST', '/api/guild/conquest/challenge', { territory, defender, kind });
  const territoryOf = async (login, id) => (await view(login)).territories.find((one) => one.id === id);
  return { ...server, as, run, first, all, idOf, guildOf, clock, guild, view, scene, strike, territoryOf };
}

describe("Podbój: the defenders' bars", () => {
  const { as, run, first, all, idOf, guildOf, clock, guild, view, scene, strike, territoryOf } = barsServer({ CONQUEST_BARS: 'on' });

  test("the guild's own bars from its first attack, kept over midnight, with the podcięcia, the race, the holder's look and the dot", async () => {
    const forge = await scene();
    const page = (await as('wrona', 'GET', '/api/content')).data.conquest;
    assert.equal(page.defenderBars, true);
    assert.equal(page.texts.defendersLead, rules.texts.bars.defendersLead);
    assert.ok(linesOf(page.texts.how).every((line) => !line.includes('{')));
    assert.equal(page.texts.bars, undefined);

    const before = await territoryOf('wrona', forge.id);
    const cards = await all('SELECT character_id, card_hp FROM conquest_defenders WHERE territory_id = ? ORDER BY place', forge.id);
    assert.ok(cards.every((one) => one.card_hp > 4000), JSON.stringify(cards));
    // Each bar is the HP of the defender's card, no more and no less.
    assert.deepEqual(before.defenders.map((foe) => [foe.name, foe.hp, foe.maxHp, foe.broken]), ['Wódz', 'Druh', 'Mira'].map((name, index) => [name, cards[index].card_hp, cards[index].card_hp, false]));
    assert.equal(before.defenders[0].help, undefined);
    assert.deepEqual(before.assault, { started: false, cleared: false, others: 0, leader: 0, hits: [] });
    const todo = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.todo.conquest;
    assert.equal(await todo('kruk'), false);

    const druh = await idOf('Druh');
    const struck = await strike('wrona', forge.id, druh);
    assert.equal(struck.status, 200, JSON.stringify(struck.data).slice(0, 300));
    const { attack } = struck.data;
    assert.ok(attack.damage > 0 && attack.fight.events.length > 0, `${attack.damage}`);
    assert.deepEqual([attack.name, attack.maxHp, attack.hp, attack.taken, attack.kind], ['Druh', cards[1].card_hp, cards[1].card_hp - attack.damage, false, 'strike']);
    assert.match(attack.text, /^Zbijasz .+ HP z paska obrońcy: Druh\./);
    assert.equal(struck.data.conquest.attacks.left, 2);
    // Every member sees it, and who knocked off how much; the dot shows.
    const seen = await territoryOf('kruk', forge.id);
    assert.deepEqual(seen.defenders.map((foe) => foe.hp), [cards[0].card_hp, attack.hp, cards[2].card_hp]);
    const whole = cards.reduce((sum, one) => sum + one.card_hp, 0);
    assert.deepEqual(seen.assault.hits.map((hit) => [hit.name, hit.own]), [['Wrona', false]]);
    assert.ok(Math.abs(seen.assault.hits[0].share - attack.damage / whole) < 1e-9);
    assert.equal(seen.assault.started, true);
    assert.equal(await todo('kruk'), true);
    // The holder sees how far the furthest guild got, but has no dot of it.
    const own = await territoryOf('mira', forge.id);
    assert.deepEqual(own.defenders.map((foe) => foe.hp), [cards[0].card_hp, attack.hp, cards[2].card_hp]);
    assert.deepEqual([own.assault.leader.tag, own.assault.others], ['KR', 0]);
    assert.equal(await todo('mira'), false);

    // A podcięcie waits for the next Cios on any of the three.
    const cut = await strike('kruk', forge.id, druh, 'undercut');
    assert.equal(cut.status, 200, JSON.stringify(cut.data).slice(0, 300));
    assert.equal(cut.data.attack.kind, 'undercut');
    assert.ok(cut.data.attack.hp <= attack.hp);
    const waiting = (await territoryOf('sowa', forge.id)).undercuts;
    assert.deepEqual([waiting.waiting.map((one) => one.name), waiting.boosted.percent], [['Kruk'], 60]);

    // Another guild strikes bars of its own and sees the race.
    await guild('LS', 'Lisy', [
      ['lis', 'Lis', 60],
      ['lisek', 'Lisek', 60],
      ['lisica', 'Lisica', 60],
    ]);
    const others = await territoryOf('lis', forge.id);
    assert.deepEqual(others.defenders.map((foe) => foe.hp), cards.map((one) => one.card_hp));
    assert.equal(others.assault.others, 1);
    assert.ok(others.assault.leader > 0);

    // After midnight the bars stand as they were left, the attacks are new.
    clock.now = questPeriod('daily', TUESDAY, content).endsAt + 60000;
    const next = await view('wrona');
    assert.equal(next.attacks.left, 3);
    assert.equal(next.territories.find((one) => one.id === forge.id).defenders[1].hp, cut.data.attack.hp);
    // The bar keeps what it was made with, whatever its defender wears now.
    await run('DELETE FROM items WHERE character_id = ?', druh);
    assert.equal((await territoryOf('wrona', forge.id)).defenders[1].maxHp, cards[1].card_hp);
    // The dot shows as long as the guild may still take that land: not with
    // one of its kind held, nor with three territories.
    assert.equal(await todo('kruk'), true);
    await run("INSERT INTO conquest_territories (kind, copy, tenure, guild_id, since, ends_at) VALUES ('forge', 2, 2, ?, ?, ?)", await guildOf('KR'), clock.now, clock.now + DAY);
    assert.equal(await todo('kruk'), false);
    await run("DELETE FROM conquest_territories WHERE kind = 'forge' AND copy = 2");
    assert.equal(await todo('kruk'), true);
    await run("UPDATE conquest_territories SET guild_id = ?, tenure = 2, since = ?, ends_at = ?, shield_until = 0 WHERE kind IN ('mine', 'lake', 'fields')", await guildOf('KR'), clock.now, clock.now + DAY);
    assert.equal(await todo('kruk'), false);
    assert.equal((await strike('wrona', forge.id, druh)).data.error.code, 'full');
  });

  test('the last bar emptied takes the territory: its new defenders, the chests, the Kronika; the refusals on the way', async () => {
    const forge = await scene();
    const ids = [await idOf('Wódz'), await idOf('Druh'), await idOf('Mira')];
    const sowa = await strike('sowa', forge.id, ids[2]);
    assert.equal(sowa.status, 200, JSON.stringify(sowa.data).slice(0, 300));
    assert.equal((await strike('wodz', forge.id, ids[1])).data.error.code, 'own');
    assert.equal((await strike('wrona', forge.id, 999999)).data.error.code, 'no_defender');
    // With one HP at the most: a defender who moves first would else heal out of the blow's reach.
    await run('UPDATE conquest_defender_bars SET hp = 1, max_hp = 1');
    for (const [index, id] of ids.entries()) {
      const done = await strike('wrona', forge.id, id);
      assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
      assert.deepEqual([done.data.attack.damage, done.data.attack.hp, done.data.attack.taken], [1, 0, index === 2]);
      assert.equal(done.data.attack.lootText, `Łup za ${index === 2 ? 'zdobycie i za ten atak' : 'ten atak'} czeka w skrzyni: Kuźnia Runiczna.`);
      if (index === 0) {
        const again = await strike('kruk', forge.id, id);
        assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'broken', rules.texts.bars.errors.broken]);
        assert.deepEqual((await territoryOf('kruk', forge.id)).defenders.map((foe) => foe.broken), [true, false, false]);
      }
    }
    const held = await first('SELECT * FROM conquest_territories WHERE id = ?', forge.id);
    assert.deepEqual([held.guild_id, held.tenure, held.since, held.shield_until], [await guildOf('KR'), 3, TUESDAY, TUESDAY + rules.protectionHours * HOUR]);
    // The new defenders by what they knocked off: Sowa's whole blow, then
    // Wrona's three points, then the rest of the guild.
    const defenders = await all('SELECT c.name FROM conquest_defenders d JOIN characters c ON c.id = d.character_id WHERE d.territory_id = ? AND d.tenure = 3 ORDER BY d.place', forge.id);
    assert.deepEqual(defenders.map((one) => one.name), ['Sowa', 'Wrona', 'Kruk']);
    assert.equal((await first('SELECT COUNT(*) AS count FROM conquest_defender_bars')).count, 0);
    assert.deepEqual((await all("SELECT hours, bonus FROM conquest_chests WHERE source = 'hold'")).map((one) => [one.hours, one.bonus]), Array(3).fill([5, 0]));
    // The Kruki's loot (4032-A): for the taking to each of them, for an attack to
    // who made it, won or lost; the refused ones brought nothing.
    const brought = await all("SELECT c.name, x.source, COUNT(*) AS count, SUM(x.loot) AS loot FROM conquest_chests x JOIN characters c ON c.id = x.character_id WHERE x.source <> 'hold' GROUP BY c.name, x.source ORDER BY c.name, x.source");
    assert.deepEqual(
      brought.map((one) => [one.name, one.source, one.count, one.loot]),
      [
        ['Kruk', 'taking', 1, 6],
        ['Sowa', 'attack', 1, 2],
        ['Sowa', 'taking', 1, 6],
        ['Wrona', 'attack', 3, 6],
        ['Wrona', 'taking', 1, 6],
      ],
    );
    const lines = async (tag) => (await all("SELECT text FROM chat_messages WHERE channel = ? AND chronicle_key LIKE 'conquest:%'", `guild:${await guildOf(tag)}`)).map((one) => one.text);
    assert.deepEqual(await lines('KR'), ['Podbój: gildia odbiera terytorium Kuźnia Runiczna I gildii [GT] Gontyna. Ostatni cios: Wrona.']);
    assert.equal((await lines('GT')).length, 1);
    // Shielded now, and Wrona's attacks of the day are used up.
    assert.equal((await strike('wodz', forge.id, await idOf('Sowa'))).data.error.code, 'shielded');
    assert.equal((await view('wrona')).attacks.left, 0);
    assert.equal(JSON.parse((await first('SELECT feats FROM characters WHERE name = ?', 'Wrona')).feats).conquestAttacks, 3);
  });

  test('a removed defender and an echo broken before the switch count as beaten; all three down with no blow left, the territory is taken at a tap', async () => {
    const forge = await scene();
    await run('INSERT INTO conquest_breaks (territory_id, tenure, guild_id, defender_id, breaker_id, at) VALUES (?, 2, ?, ?, ?, ?)', forge.id, await guildOf('KR'), await idOf('Wódz'), await idOf('Kruk'), TUESDAY - HOUR);
    await run('UPDATE conquest_defenders SET character_id = 987654 WHERE character_id = ?', await idOf('Druh'));
    const seen = await territoryOf('wrona', forge.id);
    assert.deepEqual(seen.defenders.map((foe) => [Boolean(foe.gone), foe.broken]), [[false, true], [true, true], [false, false]]);
    assert.equal((await strike('wrona', forge.id, await idOf('Wódz'))).data.error.code, 'broken');
    assert.equal((await strike('wrona', forge.id, await idOf('Mira'))).status, 200);
    await run('UPDATE conquest_defender_bars SET hp = 0');
    // A second copy of the kind, one too many for two guilds: the one taken
    // keeps the clock it had, as in the duels (test/conquest.test.js).
    await run("INSERT INTO conquest_territories (kind, copy, tenure, guild_id, since, ends_at) VALUES ('forge', 2, 2, ?, ?, ?)", await guildOf('GT'), TUESDAY - HOUR, TUESDAY + 23 * HOUR);
    assert.equal((await territoryOf('wrona', forge.id)).assault.cleared, true);
    const taken = await strike('wrona', forge.id, undefined);
    assert.equal(taken.status, 200, JSON.stringify(taken.data).slice(0, 300));
    assert.deepEqual([taken.data.attack.taken, taken.data.attack.damage, taken.data.conquest.attacks.left], [true, 0, 2]);
    assert.equal(taken.data.attack.lootText, 'Łup za zdobycie czeka w skrzyni: Kuźnia Runiczna.');
    const held = await first('SELECT guild_id, ends_at FROM conquest_territories WHERE id = ?', forge.id);
    assert.deepEqual([held.guild_id, held.ends_at], [await guildOf('KR'), TUESDAY + 19 * HOUR]);
  });
});

describe("Podbój without the defenders' bars", () => {
  const { as, scene, territoryOf } = barsServer({ CONQUEST_BARS: '' });

  test('no bars in the content nor on the map, the echoes to break as before', async () => {
    const forge = await scene();
    const page = (await as('wrona', 'GET', '/api/content')).data.conquest;
    assert.equal(page.defenderBars, false);
    assert.equal(page.texts.bars, undefined);
    assert.equal(page.texts.defendersLead, rules.texts.defendersLead);
    const seen = await territoryOf('wrona', forge.id);
    assert.equal(seen.assault, undefined);
    assert.ok(seen.defenders.every((echo) => echo.hp === undefined && !echo.broken));
  });
});
