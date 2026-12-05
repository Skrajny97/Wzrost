// The Oblężenie Grodu through the API (src/server/guild-siege.js, where
// GUILD_BOARD is on; 1376–1414), on the tests' own clock (TEST_CLOCK), in
// the week of 30 November 2026: the week's sieges drawn once for every
// guild there is, a guild alone or made after the draw without one; the
// orders of a turn, refused before the siege, on a ring not open, a taken
// section, a way of the other side or at the Sala Narad, and changed till
// the turn's end, scouting seeing the rival's orders and ruses; a whole
// siege played turn by turn with the clock moved on, the cron resolving
// each turn once (its clashes fought, each to watch from either side, the
// rings falling one after another), the champions put up by the leader
// only and drawn by the server for a guild that put up none, the Sala
// Narad's duels taking the fort, and its end with the Sława in the guild's
// week, the chests of those who fought and the banner taken, given once;
// a siege nobody fights held to its last turn; the donations to the
// machines, refused below the Wymiana's level, beyond what the character
// holds or the machine lacks, and the machine built strengthening the
// orders on its sections; and the league of the wars not drawn while the
// sieges take its place.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { orderBase, siegeChest, siegeRewards } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const TURN = content.guilds.siege.turnHours * HOUR;
// Monday 30 November 2026, 00:10 in Poland: the week's first look.
const MONDAY = Date.UTC(2026, 10, 29, 23, 10);

function siegeServer(vars = {}) {
  const { server, call, db, signUp } = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on', ...vars });
  const cookies = {};
  const ids = {};
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const as = (login, method, path, body, now) => call(method, path, { cookie: cookies[login], body, now });
  const cron = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });

  // A character of an account of its own, at `level`, made the day before
  // the week.
  async function player(login, name, { level = 150, classId = 'warrior' } = {}) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId, appearance: 'male' }, now: MONDAY - DAY });
    await run('UPDATE characters SET level = ?, gold = 5000 WHERE name = ?', level, name);
    await run('UPDATE sessions SET expires_at = ?', MONDAY + 60 * DAY);
    ids[login] = (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  }

  // A guild founded by `leader` the day before the week, with `members`.
  async function guild(leader, name, tag, members = []) {
    const founded = await as(leader, 'POST', '/api/guild/found', { name, tag }, MONDAY - DAY);
    assert.equal(founded.status, 200, JSON.stringify(founded.data));
    for (const login of members) {
      await run(
        "INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT ?, guild_id, 'member', 2 + ? FROM guild_members WHERE character_id = ?",
        ids[login],
        ids[login],
        ids[leader],
      );
    }
    return (await first('SELECT guild_id FROM guild_members WHERE character_id = ?', ids[leader])).guild_id;
  }

  const siegeOf = (login, now) => as(login, 'GET', '/api/guild/siege', undefined, now);
  const order = (login, side, section, way, now) => as(login, 'POST', '/api/guild/siege/order', { side, section, way }, now);
  return { cookies, ids, run, first, all, as, cron, player, guild, siegeOf, order };
}

// A moment a minute into turn `number` (from 1) of a siege as the page
// shows it.
const inTurn = (siege, number) => siege.startsAt + (number - 1) * TURN + 60000;

describe('the siege through the API', () => {
  const s = siegeServer();

  test("the week's draw: two guilds besiege each other in the week's two parts; one made after the draw, or alone, has none", async () => {
    await s.player('alfa', 'Alfa');
    await s.player('beta', 'Beta');
    const alfa = await s.guild('alfa', 'Gontyna', 'GT');
    const beta = await s.guild('beta', 'Wilcza Wataha', 'WW');
    const { data } = await s.siegeOf('alfa', MONDAY);
    const { attack, defend } = data.sides;
    assert.equal(attack.rival.tag, 'WW');
    assert.equal(defend.rival.tag, 'WW');
    assert.deepEqual([attack.phase, defend.phase].sort(), [0, 1]);
    // The first part goes on from Monday's midnight, the second waits for
    // Thursday's.
    const going = attack.phase === 0 ? attack : defend;
    const waiting = attack.phase === 0 ? defend : attack;
    assert.deepEqual([going.state, going.turn.number, going.turn.of], ['going', 1, 18]);
    assert.equal(going.turn.endsAt, going.startsAt + TURN);
    assert.equal(waiting.state, 'waiting');
    assert.equal(waiting.startsAt, going.startsAt + 3 * DAY);
    assert.equal(data.side, going.side);
    assert.ok(data.texts.week.includes('[WW]'));
    assert.ok(content.guilds.siege.texts.phaseDays.every((days) => data.texts.week.includes(days)));
    // Each section whole, the walls under attack.
    assert.equal(going.ring, 1);
    assert.ok(Object.values(going.sections).every((section) => section.state === 'whole' && section.durability === 100));
    // Drawn once: the same sieges at the next look.
    const again = (await s.siegeOf('beta', MONDAY + HOUR)).data;
    assert.equal(again.sides.attack.phase, defend.phase);
    assert.equal((await s.all('SELECT * FROM guild_sieges')).length, 2);
    assert.deepEqual((await s.all('SELECT attacker_id FROM guild_sieges ORDER BY attacker_id')).map((row) => row.attacker_id), [alfa, beta].sort((a, b) => a - b));
    // A guild made after the draw waits for next week's.
    await s.player('gamma', 'Gamma');
    assert.equal((await s.as('gamma', 'POST', '/api/guild/found', { name: 'Krucza Straż', tag: 'KS' }, MONDAY + HOUR)).status, 200);
    const late = (await s.siegeOf('gamma', MONDAY + 2 * HOUR)).data;
    assert.deepEqual([late.sides.attack, late.sides.defend, late.none], [null, null, 'late']);
  });

  test('a guild alone in the game has no siege', async () => {
    await s.player('alfa', 'Alfa');
    await s.guild('alfa', 'Gontyna', 'GT');
    const { data } = await s.siegeOf('alfa', MONDAY);
    assert.deepEqual([data.sides.attack, data.sides.defend, data.none], [null, null, 'alone']);
    assert.equal(data.texts.week, content.guilds.siege.texts.none.alone);
  });

  test('the orders of a turn: refused off the ring under attack, before the siege, of the other side; changed till the turn ends; scouting sees the rival and its ruses', async () => {
    for (const [login, name] of [
      ['alfa', 'Alfa'],
      ['beta', 'Beta'],
      ['ala', 'Ala'],
      ['bea', 'Bea'],
    ]) {
      await s.player(login, name);
    }
    await s.guild('alfa', 'Gontyna', 'GT', ['ala']);
    await s.guild('beta', 'Wilcza Wataha', 'WW', ['bea']);
    const view = (await s.siegeOf('alfa', MONDAY)).data;
    // Alfa's guild's siege going on now, and the side it plays in it.
    const side = view.sides.attack.state === 'going' ? 'attack' : 'defend';
    const rival = side === 'attack' ? 'defend' : 'attack';
    // `mine`: the attackers of the siege going on; `theirs`: its defenders.
    const [mine, theirs] = side === 'attack' ? [['alfa', 'ala'], ['beta', 'bea']] : [['beta', 'bea'], ['alfa', 'ala']];
    const now = MONDAY + HOUR;
    const sideOf = (login) => (mine.includes(login) ? 'attack' : 'defend');
    const give = (login, section, way) => s.order(login, sideOf(login), section, way, now);
    assert.equal((await give(mine[0], 'lower-yard', 'storm')).status, 409);
    assert.equal((await give(mine[0], 'gate', 'pitch')).status, 400);
    assert.equal((await give(mine[0], 'nowhere', 'storm')).status, 400);
    // The siege of the week's second part waits for Thursday.
    assert.equal((await s.order('alfa', rival, 'gate', side === 'attack' ? 'man' : 'storm', now)).status, 409);
    const given = await give(mine[0], 'gate', 'storm');
    assert.equal(given.status, 200, JSON.stringify(given.data));
    const ours = given.data.sides[sideOf(mine[0])];
    assert.deepEqual(ours.order, { section: 'gate', way: 'storm' });
    assert.equal(ours.sections.gate.ours, 1);
    assert.equal(ours.orders.given, 1);
    // Changed in the same turn: still one order.
    const changed = (await give(mine[0], 'gate', 'sap')).data.sides[sideOf(mine[0])];
    assert.deepEqual([changed.order, changed.sections.gate.ours, changed.sections.gate.ways], [{ section: 'gate', way: 'sap' }, 1, { sap: 1 }]);
    // The defenders: shields on the East Wall and a ruse there.
    assert.equal((await give(theirs[0], 'east-wall', 'man')).status, 200);
    assert.equal((await give(theirs[1], 'east-wall', 'feint')).status, 200);
    // The attackers' scout sees one defender and the ruse's three more.
    const scouted = (await give(mine[1], 'east-wall', 'scout')).data.sides[sideOf(mine[1])];
    assert.deepEqual(
      scouted.scouting.map((scout) => [scout.section, scout.count]),
      [['east-wall', 1 + content.guilds.siege.feint]],
    );
    // For the achievements (0.6.26): one order a turn each, however often
    // changed in it; those refused count nothing.
    const orders = async (login) => JSON.parse((await s.first('SELECT feats FROM characters WHERE id = ?', s.ids[login])).feats).siegeOrders;
    assert.deepEqual(await Promise.all([...mine, ...theirs].map(orders)), [1, 1, 1, 1]);
  });

  test('„Powtarzaj mój rozkaz” (1491 B): the order comes back by itself in each next turn, changed or not, till turned off or its section falls; turned on without an order, the last one comes back at once; a repeated scouting sees the rival’s repeated orders; none at the Sala Narad', async () => {
    for (const [login, name] of [
      ['alfa', 'Alfa'],
      ['beta', 'Beta'],
      ['ala', 'Ala'],
    ]) {
      await s.player(login, name);
    }
    await s.guild('alfa', 'Gontyna', 'GT', ['ala']);
    await s.guild('beta', 'Wilcza Wataha', 'WW');
    const first = (await s.siegeOf('alfa', MONDAY)).data;
    // Alfa's guild's siege going on now, its side in it and Beta's.
    const side = first.sides.attack.state === 'going' ? 'attack' : 'defend';
    const rival = side === 'attack' ? 'defend' : 'attack';
    const siege = first.sides[side];
    assert.equal(siege.repeat, false);
    const words = content.guilds.siege.texts.order;
    const repeat = (login, own, on, now) => s.as(login, 'POST', '/api/guild/siege/repeat', { side: own, repeat: on }, now);
    const orderOf = async (login, own, number) => (await s.siegeOf(login, inTurn(siege, number))).data.sides[own].order;
    const orders = async (login) => JSON.parse((await s.first('SELECT feats FROM characters WHERE id = ?', s.ids[login])).feats).siegeOrders;
    // Turn 1 (ways that break nothing): Alfa scouts the East Wall, Ala's
    // ruse at the Gate, Beta's at the East Wall; Alfa and Beta repeat
    // theirs, Ala does not.
    const at = inTurn(siege, 1);
    assert.equal((await s.order('alfa', side, 'east-wall', 'scout', at)).status, 200);
    assert.equal((await s.order('ala', side, 'gate', 'feint', at)).status, 200);
    assert.equal((await s.order('beta', rival, 'east-wall', 'feint', at)).status, 200);
    const on = await repeat('alfa', side, true, at);
    assert.equal(on.status, 200, JSON.stringify(on.data));
    assert.deepEqual([on.data.sides[side].repeat, on.data.sides[side].order, on.data.text], [true, { section: 'east-wall', way: 'scout' }, words.repeatOn]);
    assert.equal((await repeat('beta', rival, true, at)).status, 200);
    // The turn ends: Alfa's and Beta's orders are there in turn 2, Ala's is
    // not; the scouting sees Beta's ruse given again.
    await s.cron(siege.startsAt + TURN);
    const second = (await s.siegeOf('alfa', inTurn(siege, 2))).data.sides[side];
    assert.deepEqual([second.turn.number, second.order, second.repeat], [2, { section: 'east-wall', way: 'scout' }, true]);
    assert.deepEqual(
      second.scouting.map((scout) => [scout.section, scout.count]),
      [['east-wall', content.guilds.siege.feint]],
    );
    assert.equal(await orderOf('ala', side, 2), null);
    assert.deepEqual(await orderOf('beta', rival, 2), { section: 'east-wall', way: 'feint' });
    // One order a turn for the achievements.
    assert.deepEqual([await orders('alfa'), await orders('ala'), await orders('beta')], [2, 1, 2]);
    // Changed in turn 2: the change comes back in turn 3.
    assert.equal((await s.order('alfa', side, 'west-wall', 'feint', inTurn(siege, 2))).status, 200);
    await s.cron(siege.startsAt + 2 * TURN);
    assert.deepEqual(await orderOf('alfa', side, 3), { section: 'west-wall', way: 'feint' });
    assert.equal(await orders('alfa'), 3);
    // Turned off: none in turn 4.
    const off = await repeat('alfa', side, false, inTurn(siege, 3));
    assert.deepEqual([off.status, off.data.sides[side].repeat, off.data.text], [200, false, words.repeatOff]);
    await s.cron(siege.startsAt + 3 * TURN);
    assert.equal(await orderOf('alfa', side, 4), null);
    // Turned on in a turn without an order: the last one comes back at once.
    const again = await repeat('alfa', side, true, inTurn(siege, 4));
    assert.deepEqual(again.data.sides[side].order, { section: 'west-wall', way: 'feint' });
    assert.equal(again.data.text, words.repeatGiven.replace('{order}', words.given.replace('{way}', 'Podstęp').replace('{section}', 'Mur zachodni')));
    assert.equal(await orders('alfa'), 4);
    // Its section fallen by the turn's end: not given again.
    const row = await s.first('SELECT id, sections FROM guild_sieges WHERE starts_at = ?', siege.startsAt);
    await s.run('UPDATE guild_sieges SET sections = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(row.sections), 'west-wall': 0 }), row.id);
    await s.cron(siege.startsAt + 4 * TURN);
    assert.equal(await orderOf('alfa', side, 5), null);
    assert.deepEqual(await orderOf('beta', rival, 5), { section: 'east-wall', way: 'feint' });
    // At the Sala Narad no orders and no repeating.
    await s.run('UPDATE guild_sieges SET ring = 3 WHERE id = ?', row.id);
    const hall = await repeat('alfa', side, true, inTurn(siege, 5));
    assert.equal(hall.status, 409);
  });
});

describe('a whole siege', () => {
  const s = siegeServer({ ENGLISH: 'on' });

  test('turn by turn: clashes fought and watched, the rings falling, the champions, the Sala Narad taken and its rewards given once', async () => {
    // A strong guild of three against a guild of one far below it.
    for (const login of ['silny', 'mocny', 'twardy']) await s.player(login, login[0].toUpperCase() + login.slice(1));
    await s.player('slaby', 'Słaby', { level: 30, classId: 'cleric' });
    const strong = await s.guild('silny', 'Gontyna', 'GT', ['mocny', 'twardy']);
    const weak = await s.guild('slaby', 'Wilcza Wataha', 'WW');
    let view = (await s.siegeOf('silny', MONDAY)).data;
    const siege = view.sides.attack;
    assert.equal(siege.rival.tag, 'WW');
    const goldBefore = Object.fromEntries(await Promise.all(['silny', 'mocny', 'twardy', 'slaby'].map(async (login) => [login, (await s.first('SELECT gold, system_points FROM characters WHERE id = ?', s.ids[login]))]))); // prettier-ignore
    // Turn by turn, two of the strong on the first section standing and the
    // third on the next, the weak one's shields on the first.
    let turn = 1;
    let clashed = false;
    while (true) {
      const at = inTurn(siege, turn);
      view = (await s.siegeOf('silny', at)).data;
      const attack = view.sides.attack;
      if (attack.hall || attack.state !== 'going') break;
      const standing = view.rings[attack.ring - 1].sections.filter((id) => attack.sections[id].state !== 'broken');
      const [target, next = target] = standing;
      assert.equal((await s.order('silny', 'attack', target, 'storm', at)).status, 200);
      assert.equal((await s.order('mocny', 'attack', target, 'volley', at)).status, 200);
      assert.equal((await s.order('twardy', 'attack', next, 'sap', at)).status, 200);
      assert.equal((await s.order('slaby', 'defend', target, 'man', at)).status, 200);
      // The turn ends: the cron resolves it, and once only.
      await s.cron(siege.startsAt + turn * TURN);
      await s.cron(siege.startsAt + turn * TURN + 60000);
      const resolved = await s.all('SELECT turn FROM guild_siege_turns WHERE siege_id = (SELECT id FROM guild_sieges WHERE attacker_id = ?)', strong);
      assert.equal(resolved.length, turn);
      if (!clashed) {
        clashed = true;
        const after = (await s.siegeOf('silny', inTurn(siege, turn + 1))).data.sides.attack;
        assert.equal(after.results.turn, turn);
        const row = after.results.rows.find((one) => one.section === target);
        assert.ok(row && ['damage', 'broken'].includes(row.outcome), JSON.stringify(after.results));
        // On the target the strongest pair fought: the strong guild's member
        // against the weak one's, and won; the other had no pair.
        const clash = after.clashes.sections.find((one) => one.section === target);
        assert.equal(clash.pairs.length, 1);
        assert.equal(clash.pairs[0].theirs.name, 'Słaby');
        assert.equal(clash.pairs[0].won, true);
        assert.equal(clash.alone.length, 1);
        // The weak guild's view of the same clash: lost, its own.
        const defended = (await s.siegeOf('slaby', inTurn(siege, turn + 1))).data.sides.defend;
        assert.equal(defended.clashes.own.result, 'lost');
        assert.equal(defended.clashes.sections.find((one) => one.section === target).pairs[0].won, false);
        // The fight to watch, the guild's own member at the bottom.
        const watched = await s.as('silny', 'GET', `/api/guild/siege/replay?fight=${encodeURIComponent(clash.pairs[0].fight)}`, undefined, inTurn(siege, turn + 1));
        assert.equal(watched.status, 200);
        assert.equal(watched.data.board, 'arena-board');
        assert.equal(watched.data.fight.allies.length, 1);
        assert.ok(watched.data.fight.events.length > 0);
        const flipped = await s.as('slaby', 'GET', `/api/guild/siege/replay?fight=${encodeURIComponent(clash.pairs[0].fight)}`, undefined, inTurn(siege, turn + 1));
        assert.equal(flipped.data.fight.allies[0].name, 'Słaby');
        assert.equal(watched.data.fight.enemies[0].name, 'Słaby');
        // Nobody else watches another guild's fight.
        await s.player('obcy', 'Obcy');
        assert.equal((await s.as('obcy', 'GET', `/api/guild/siege/replay?fight=${encodeURIComponent(clash.pairs[0].fight)}`, undefined, inTurn(siege, turn + 1))).status, 409);
      }
      turn += 1;
      assert.ok(turn < 18, 'the Sala Narad by the 17th turn');
    }
    // The walls and the courtyard fell: the Sala Narad, no orders any more.
    const attack = view.sides.attack;
    assert.equal(attack.ring, 3);
    assert.ok(['gate', 'west-wall', 'east-wall', 'north-tower', 'lower-yard', 'upper-yard'].every((id) => attack.sections[id].state === 'broken'));
    const at = inTurn(siege, turn);
    assert.equal((await s.order('silny', 'attack', 'hall', 'storm', at)).status, 409);
    assert.equal((await s.order('silny', 'attack', 'hall', 'scout', at)).status, 409);
    // The champions: the leader's, not a member's, all three of a guild of
    // three, each once.
    const { hall } = attack;
    assert.deepEqual([hall.count, hall.canSet, hall.champions, hall.last], [content.guilds.siege.champions, true, [], null]);
    const members = hall.members.map((one) => one.id);
    const champions = (body) => s.as('silny', 'POST', '/api/guild/siege/champions', body, at);
    assert.equal((await s.as('mocny', 'POST', '/api/guild/siege/champions', { side: 'attack', champions: members }, at)).status, 403);
    assert.equal((await champions({ side: 'attack', champions: [members[0], members[0], members[1]] })).status, 400);
    assert.equal((await champions({ side: 'attack', champions: members.slice(0, 2) })).status, 400);
    const put = await champions({ side: 'attack', champions: [members[2], members[0], members[1]] });
    assert.equal(put.status, 200);
    assert.deepEqual(
      put.data.sides.attack.hall.champions.map((one) => one.id),
      [members[2], members[0], members[1]],
    );
    // The weak guild puts up none: the server draws its only member.
    await s.cron(siege.startsAt + turn * TURN);
    const ended = (await s.siegeOf('silny', at + TURN)).data.sides.attack;
    assert.equal(ended.state, 'ended');
    assert.equal(ended.end.result, 'taken');
    assert.equal(ended.hall.last.result, 'won');
    assert.equal(ended.hall.last.drawn, false);
    assert.deepEqual([ended.hall.last.ours, ended.hall.last.theirs], [1, 0]);
    assert.equal(ended.hall.last.duels[0].theirs.name, 'Słaby');
    const lost = (await s.siegeOf('slaby', at + TURN)).data.sides.defend;
    assert.equal(lost.hall.last.drawn, true);
    assert.equal(lost.hall.last.result, 'lost');
    assert.equal(lost.end.text, content.guilds.siege.texts.end.defend.taken.replace('{rival}', 'Gontyna [GT]'));
    // What it brought: the Sława of all three rings for the strong guild,
    // none for the weak one; a chest for each ring for each who fought.
    const rewards = siegeRewards(3, content);
    assert.deepEqual(
      (await s.all('SELECT guild_id, side, rings, fame FROM guild_siege_results WHERE siege_id = (SELECT id FROM guild_sieges WHERE attacker_id = ?) ORDER BY side', strong)).map((row) => [row.guild_id, row.side, row.rings, row.fame]),
      [
        [strong, 'attack', 3, rewards.attack.fame],
        [weak, 'defend', 0, 0],
      ],
    );
    for (const login of ['silny', 'mocny', 'twardy']) {
      const now = await s.first('SELECT gold, system_points FROM characters WHERE id = ?', s.ids[login]);
      const chest = siegeChest(150, 3, content);
      assert.equal(now.gold - goldBefore[login].gold, chest.gold, login);
      assert.equal(now.system_points - goldBefore[login].system_points, chest.systemPoints, login);
    }
    const weakNow = await s.first('SELECT gold FROM characters WHERE id = ?', s.ids.slaby);
    assert.equal(weakNow.gold, goldBefore.slaby.gold);
    assert.ok(ended.end.lines.some((line) => line.includes(String(rewards.attack.fame))));
    // The banner taken hangs for a week.
    const banners = (await s.siegeOf('silny', at + TURN)).data.banners;
    assert.deepEqual(
      banners.map((banner) => banner.guild),
      ['Wilcza Wataha [WW]'],
    );
    // Given once: the cron again changes nothing.
    await s.cron(at + 2 * TURN);
    for (const login of ['silny', 'mocny', 'twardy']) {
      const now = await s.first('SELECT gold FROM characters WHERE id = ?', s.ids[login]);
      assert.equal(now.gold - goldBefore[login].gold, siegeChest(150, 3, content).gold);
    }
    assert.equal((await s.all('SELECT * FROM guild_siege_chests')).length, 3);
    // The siege's Sława counts in the guild's week.
    const ranking = (await s.as('silny', 'GET', '/api/ranking/guilds', undefined, at + TURN)).data;
    // (With the other siege of the week, should it have ended by then.)
    const fame = (await s.first('SELECT SUM(fame) AS fame FROM guild_siege_results WHERE guild_id = ?', strong)).fame;
    assert.ok(fame >= rewards.attack.fame);
    assert.equal(ranking.rows.find((row) => row.tag === 'GT').fame, fame);
    // The English playback of a fight, where English is on.
    const fight = (await s.first('SELECT log_en FROM guild_siege_fights LIMIT 1')).log_en;
    assert.ok(fight);
  });

  test("a siege nobody fights: held to its last turn, resolved at once by the cron, the defenders' Sława without chests", async () => {
    await s.player('alfa', 'Alfa');
    await s.player('beta', 'Beta');
    await s.guild('alfa', 'Gontyna', 'GT');
    await s.guild('beta', 'Wilcza Wataha', 'WW');
    const view = (await s.siegeOf('alfa', MONDAY)).data;
    const siege = view.sides.attack;
    // Long after its end: one run of the cron resolves all its turns.
    await s.cron(siege.endsAt + HOUR);
    const row = await s.first('SELECT * FROM guild_sieges WHERE id = (SELECT id FROM guild_sieges WHERE attacker_name = ?)', 'Gontyna');
    assert.deepEqual([row.turn, row.result, row.rings_taken, row.ring], [18, 'held', 0, 1]);
    assert.equal((await s.all('SELECT turn FROM guild_siege_turns WHERE siege_id = ?', row.id)).length, 18);
    const rewards = siegeRewards(0, content);
    assert.deepEqual(
      (await s.all('SELECT side, fame FROM guild_siege_results WHERE siege_id = ? ORDER BY side', row.id)).map((one) => [one.side, one.fame]),
      [
        ['attack', 0],
        ['defend', rewards.defend.fame],
      ],
    );
    // Nobody gave an order: no chests.
    assert.equal((await s.all('SELECT * FROM guild_siege_chests WHERE siege_id = ?', row.id)).length, 0);
    const held = (await s.siegeOf('beta', siege.endsAt + 2 * HOUR)).data.sides.defend;
    assert.equal(held.state, 'ended');
    assert.equal(held.end.result, 'held');
    assert.equal(held.end.rings, 3);
  });
});

describe('the machines', () => {
  const s = siegeServer();

  test('donations: refused below the level, past what one holds or the machine lacks; a machine built strengthens the orders on its sections', async () => {
    await s.player('alfa', 'Alfa');
    await s.player('beta', 'Beta');
    await s.player('mlody', 'Młody', { level: 12 });
    await s.guild('alfa', 'Gontyna', 'GT', ['mlody']);
    await s.guild('beta', 'Wilcza Wataha', 'WW');
    await s.run(`UPDATE characters SET resources = '${JSON.stringify({ wood: 5000, stone: 100, 'iron-ore': 2000 })}' WHERE id = ?`, s.ids.alfa);
    const view = (await s.siegeOf('alfa', MONDAY)).data;
    const siege = view.sides.attack;
    const at = siege.state === 'going' ? MONDAY + HOUR : siege.startsAt - DAY + HOUR;
    const donate = (login, body) => s.as(login, 'POST', '/api/guild/siege/donate', body, at);
    assert.equal((await donate('mlody', { side: 'attack', machine: 'ram', resources: { wood: 10 } })).status, 403);
    assert.equal((await donate('alfa', { side: 'attack', machine: 'nothing', resources: { wood: 10 } })).status, 400);
    assert.equal((await donate('alfa', { side: 'attack', machine: 'palisade', resources: { wood: 10 } })).status, 400);
    assert.equal((await donate('alfa', { side: 'attack', machine: 'ram', resources: {} })).status, 400);
    assert.equal((await donate('alfa', { side: 'attack', machine: 'ram', resources: { wood: 1.5 } })).status, 400);
    assert.equal((await donate('alfa', { side: 'attack', machine: 'ram', resources: { wood: 6000 } })).status, 409);
    assert.equal((await donate('alfa', { side: 'attack', machine: 'ram', resources: { 'iron-ore': 1300 } })).status, 409);
    const part = await donate('alfa', { side: 'attack', machine: 'ram', resources: { wood: 1000 } });
    assert.equal(part.status, 200, JSON.stringify(part.data));
    assert.deepEqual(part.data.sides.attack.machines.find((one) => one.id === 'ram'), { id: 'ram', ready: false, progress: { wood: [1000, 3000], 'iron-ore': [0, 1200] } });
    assert.equal(part.data.donation.have.wood, 4000);
    assert.ok(part.data.character);
    const built = await donate('alfa', { side: 'attack', machine: 'ram', resources: { wood: 2000, 'iron-ore': 1200 } });
    assert.equal(built.status, 200);
    assert.equal(built.data.sides.attack.machines.find((one) => one.id === 'ram').ready, true);
    assert.match(built.data.text, new RegExp(content.guilds.siege.machines.attack[0].name));
    assert.equal((await donate('alfa', { side: 'attack', machine: 'ram', resources: { wood: 1 } })).status, 409);
    const left = await s.first("SELECT json_extract(resources, '$.wood') AS wood, json_extract(resources, '$.\"iron-ore\"') AS ore FROM characters WHERE id = ?", s.ids.alfa);
    assert.deepEqual([left.wood, left.ore], [2000, 800]);
    // The Taran on the Gate: a storm there is 30% stronger.
    const turnAt = Math.max(at, siege.startsAt + 60000);
    assert.equal((await s.order('alfa', 'attack', 'gate', 'storm', turnAt)).status, 200);
    await s.cron(siege.startsAt + TURN);
    const after = (await s.siegeOf('alfa', siege.startsAt + TURN + 60000)).data.sides.attack;
    assert.equal(after.results.rows.find((row) => row.section === 'gate').attack, Math.round(orderBase(150, content) * 1.3));
    // After the siege nothing more goes to its machines.
    await s.cron(siege.endsAt + HOUR);
    assert.equal((await s.as('alfa', 'POST', '/api/guild/siege/donate', { side: 'attack', machine: 'catapult', resources: { wood: 10 } }, siege.endsAt + 2 * HOUR)).status, 409);
  });
});

describe('the sieges in place of the league', () => {
  const s = siegeServer({ GUILD_WARS: 'on' });

  test('where the sieges are on, the cron draws no league of the wars', async () => {
    await s.player('alfa', 'Alfa');
    await s.player('beta', 'Beta');
    await s.guild('alfa', 'Gontyna', 'GT');
    await s.guild('beta', 'Wilcza Wataha', 'WW');
    await s.cron(MONDAY + HOUR);
    assert.equal((await s.all('SELECT * FROM guild_war_weeks')).length, 0);
    assert.equal((await s.all('SELECT * FROM guild_siege_weeks')).length, 1);
    assert.equal((await s.all('SELECT * FROM guild_sieges')).length, 2);
  });

  test("a league drawn before the sieges came is fought to its end, with its places", async () => {
    await s.player('alfa', 'Alfa');
    await s.player('beta', 'Beta');
    const alfa = await s.guild('alfa', 'Gontyna', 'GT');
    const beta = await s.guild('beta', 'Wilcza Wataha', 'WW');
    // This week's league, drawn before the sieges: one match, on Monday's
    // evening.
    const guilds = JSON.stringify([
      { id: alfa, name: 'Gontyna', tag: 'GT' },
      { id: beta, name: 'Wilcza Wataha', tag: 'WW' },
    ]);
    await s.run("INSERT INTO guild_war_weeks (week, seed, drawn_at, guilds, first_day, ended_at) VALUES ('2026-11-30', 'liga', ?, ?, 0, NULL)", MONDAY - DAY, guilds);
    await s.run(
      "INSERT INTO guild_wars (week, day, round, guild_a, guild_b, name_a, tag_a, members_a, name_b, tag_b, members_b, seed, created_at) VALUES ('2026-11-30', 0, 0, ?, ?, 'Gontyna', 'GT', 1, 'Wilcza Wataha', 'WW', 1, 'liga:0', ?)",
      alfa,
      beta,
      MONDAY - DAY,
    );
    // Monday 20:01 in Poland: the evening's match fought.
    await s.cron(Date.UTC(2026, 10, 30, 19, 1));
    assert.equal((await s.first('SELECT days_done FROM guild_wars')).days_done, 1);
    // After Sunday's evening the league ends, with its places.
    await s.cron(Date.UTC(2026, 11, 6, 19, 1));
    assert.ok((await s.first("SELECT ended_at FROM guild_war_weeks WHERE week = '2026-11-30'")).ended_at);
    assert.equal((await s.all("SELECT * FROM guild_league_places WHERE week = '2026-11-30'")).length, 2);
    // And the week after, no league.
    await s.cron(Date.UTC(2026, 11, 7, 0, 30));
    assert.equal((await s.all("SELECT * FROM guild_war_weeks WHERE week = '2026-12-07'")).length, 0);
  });
});

describe('the sieges coming into the game mid-week', () => {
  const s = siegeServer();

  test("drawn on a Wednesday evening, only the week's second part has its sieges, from Thursday's midnight", async () => {
    await s.player('alfa', 'Alfa');
    await s.player('beta', 'Beta');
    await s.guild('alfa', 'Gontyna', 'GT');
    await s.guild('beta', 'Wilcza Wataha', 'WW');
    // Wednesday 2 December 2026, 21:00 in Poland.
    const evening = Date.UTC(2026, 11, 2, 20);
    const { data } = await s.siegeOf('alfa', evening);
    const sieges = await s.all('SELECT phase, starts_at FROM guild_sieges');
    assert.deepEqual(
      sieges.map((one) => one.phase),
      [1],
    );
    // One of the two guilds attacks, the other defends, from Thursday 00:00.
    const own = data.sides.attack ?? data.sides.defend;
    assert.equal(own.state, 'waiting');
    assert.equal(own.startsAt, Date.UTC(2026, 11, 2, 23));
    assert.equal(data.sides.attack === null || data.sides.defend === null, true);
  });
});
