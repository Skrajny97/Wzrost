// The week of bosses in the Leże Bestii (GUILD_DEN; src/server/guild-gate.js,
// guild-beast.js; DECISIONS.md, „Leże Bestii: tydzień bossów”; the author's
// 3384, 23.12.2026): no beast of the week comes, the Skrzynia Bestii counts
// the bosses of the days beaten, by the steps the beast's bar had, one a
// week, the week's Sława as much as both places gave; and the start on any
// day of a week, with the bosses, their HP, the day's attacks and the chests
// as they were, and the beast of that week no longer hit, its chest by the
// better of the two.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { GATE_STAGE, denChestTier, questPeriod, withDenWords } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { linesOf } from './helpers/how-lines.js';
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
const { beast, den, fame, gate } = content.guilds;
const MIGRATION = readFileSync(new URL('../migrations/0374_lair_hits.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '').trim().replace(/;$/, '');

describe('the Leże in the rules', () => {
  test('two, three, five and six bosses beaten are the four steps of the beast\'s bar', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((beaten) => denChestTier(beaten, content)?.share ?? null), [null, null, 0.25, 0.5, 0.5, 0.75, 1]);
    assert.equal(beast.chests[0].bosses, gate.days.length);
  });

  test('a whole week gives the Sława both places gave', () => {
    const before = 100 * fame.beast.perPercent + fame.beast.fell + gate.days.length * fame.expedition.perGuardian + fame.expedition.bossOfWeek;
    assert.equal(gate.days.length * den.fame.perBoss + den.fame.nemesis, before);
  });

  test('its words lie over the Brama\'s, each at a place there is', () => {
    const guilds = withDenWords(content.guilds);
    for (const [path, text] of Object.entries(den.words)) {
      const found = path.split('.').reduce((value, key) => (Array.isArray(value) ? value.find((one, index) => String(index) === key || one?.id === key) : value?.[key]), guilds);
      assert.equal(found, text, path);
    }
    assert.ok(!/Bram/.test(linesOf(guilds.gate.texts.how).join(' ')), linesOf(guilds.gate.texts.how).join(' '));
    assert.ok(!/Bram|Bestię/.test([guilds.rally.texts.lead, guilds.rally.texts.pushBody, ...linesOf(guilds.rally.texts.how)].join(' ')));
  });
});

describe('the Leże through the API', () => {
  const { call, db, signUp } = useServer({ GUILD_GATE: 'on', GUILD_DEN: 'on', TEST_CLOCK: 'on' });
  const cookies = {};
  const week = '2027-01-11';
  const monday = questPeriod('weekly', Date.UTC(2027, 0, 12, 12), content).startsAt;
  const noon = (day) => monday + day * DAY + 12 * 3600000;
  let now = noon(0);
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body, now });
  const view = async (login) => {
    const { status, data } = await as(login, 'GET', '/api/guild/expedition');
    assert.equal(status, 200, JSON.stringify(data).slice(0, 400));
    return data;
  };
  const attack = (login, stage) => as(login, 'POST', '/api/guild/expedition/attack', { kind: 'strike', stage });
  const claim = (login, asked = week) => as(login, 'POST', '/api/guild/den/claim', { week: asked });
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const guildId = async () => (await first("SELECT id FROM guilds WHERE tag = 'SF'")).id;
  const hitsOf = async (name) => JSON.parse((await first('SELECT feats FROM characters WHERE name = ?', name)).feats ?? '{}').beastHits ?? 0;
  const fameOf = async () => (await as('lowczyni', 'GET', '/api/ranking/guilds?period=week')).data.rows.find((one) => one.tag === 'SF').fame;
  // The bosses of these places in the week felled by `login`, each on its day.
  async function fell(login, ...stages) {
    for (const stage of stages) {
      now = Math.max(now, noon(stage - 1));
      await run('UPDATE characters SET seen_at = ?', now);
      await view(login);
      await run('UPDATE guild_expedition_guardians SET hp = 1 WHERE stage = ? AND hp > 0', GATE_STAGE + stage);
      const { status, data } = await attack(login, stage);
      assert.equal(status, 200, JSON.stringify(data).slice(0, 300));
      assert.equal(data.attack.fell, true);
    }
  }
  async function player(login, name, level) {
    ({ cookie: cookies[login] } = await signUp(login));
    await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 5000, created_at = ?, seen_at = ? WHERE name = ?', level, level, monday - 30 * DAY, now, name);
  }
  async function join(login, name) {
    await as('lowczyni', 'POST', '/api/guild/invite', { name });
    const invites = (await as(login, 'GET', '/api/guild')).data.invites;
    assert.equal((await as(login, 'POST', '/api/guild/accept', { guildId: invites[0].guildId })).status, 200);
  }
  // The beast of the week as it stood before the release that moved the
  // bosses: `gone` of its bar knocked off, both members counted.
  async function oldBeast(gone) {
    const ids = [await idOf('Łowczyni'), await idOf('Tropiciel')];
    await run(
      'INSERT INTO guild_beasts (guild_id, week, monster_id, area_id, level, members, max_hp, hp, fallen_at, fallen_by, created_at, counted) VALUES (?, ?, ?, ?, 45, 2, 1000, ?, ?, ?, ?, ?)',
      await guildId(),
      week,
      content.areasById['boar-thicket'].champion ?? 'boar-king',
      'boar-thicket',
      Math.round(1000 * (1 - gone)),
      gone >= 1 ? now : null,
      gone >= 1 ? ids[0] : null,
      monday + 1,
      JSON.stringify(ids),
    );
  }

  beforeEach(async () => {
    now = noon(0) - 3600000;
    await player('lowczyni', 'Łowczyni', 40);
    await player('tropiciel', 'Tropiciel', 50);
    await as('lowczyni', 'POST', '/api/guild/found', { name: 'Sfora', tag: 'SF' });
    await join('tropiciel', 'Tropiciel');
    now = noon(0);
  });

  test('a new week has the bosses and an empty Skrzynia Bestii, and no beast comes', async () => {
    const seen = await view('lowczyni');
    assert.equal(seen.gate.bosses[0].state, 'today');
    assert.deepEqual([seen.den.beaten, seen.den.need, seen.den.ready, seen.den.opened], [0, 6, false, false]);
    assert.match(seen.den.holds, /^Pusta, dopóki nie pokonacie 2 bossów/);
    assert.match(seen.den.all, /przedmiot, 12 materiałów, 4 paczki zapasów/);
    assert.equal(seen.texts.title, 'Leże Bestii');
    assert.ok(seen.texts.how.some(({ name }) => name === 'Skrzynia Bestii'));
    // The page of before asks for its beast and gets none; its attack is refused in words.
    assert.equal((await as('lowczyni', 'GET', '/api/guild/beast')).data.beast, null);
    const old = await as('lowczyni', 'POST', '/api/guild/beast/attack', { kind: 'strike' });
    assert.equal(old.status, 409);
    assert.match(old.data.error.message, /już nie przychodzi/);
    assert.equal((await first('SELECT COUNT(*) AS n FROM guild_beasts')).n, 0);
    // The dot on the Leże's place, not on the Brama's.
    const { todo } = (await as('lowczyni', 'GET', '/api/guild/todo')).data;
    assert.deepEqual([todo.beast, todo.expedition], [true, false]);
    // An attack on a boss brings the Punkty Sławy the one on the beast did.
    await attack('lowczyni', 1);
    const points = (await as('lowczyni', 'GET', '/api/fame')).data;
    assert.equal(points.sources.find((one) => one.id === 'beast').label, 'Atak na bossa w Leżu Bestii');
    assert.equal((await first('SELECT SUM(points) AS n FROM fame_points WHERE character_id = ?', await idOf('Łowczyni'))).n, 5);
    // And counts for the achievements as that one did.
    assert.equal(await hitsOf('Łowczyni'), 1);
  });

  test('the attacks made before the achievements counted them are added once, those on the Brama and of a removed character not', async () => {
    await view('lowczyni');
    const boss = await first('SELECT g.id, e.id AS week FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id ORDER BY g.stage LIMIT 1');
    const den = noon(0) - 3 * 3600000;
    await run('UPDATE guild_expeditions SET den_at = ? WHERE id = ?', den, boss.week);
    const hit = async (name, at) => run("INSERT INTO guild_expedition_hits (guardian_id, character_id, day, damage, created_at) VALUES (?, ?, '2027-01-11', 10, ?)", boss.id, await idOf(name), at);
    // Two before the bosses stood in the Leże, three after; the other's only one before it was made.
    for (const at of [den - 2, den - 1, den, den + 1, den + 2]) await hit('Łowczyni', at);
    await run('UPDATE characters SET created_at = ? WHERE name = ?', den + 5, 'Tropiciel');
    await hit('Tropiciel', den + 1);
    await run('UPDATE characters SET feats = ? WHERE name = ?', JSON.stringify({ beastHits: 4, monsters: 7 }), 'Łowczyni');
    await run(MIGRATION);
    assert.deepEqual(JSON.parse((await first("SELECT feats FROM characters WHERE name = 'Łowczyni'")).feats), { beastHits: 7, monsters: 7 });
    assert.equal(await hitsOf('Tropiciel'), 0);
  });

  test('the chest grows with the bosses beaten, waits for the sixth or the week\'s end, and opens once', async () => {
    await fell('lowczyni', 1, 2, 3);
    const three = await view('tropiciel');
    assert.equal(three.den.beaten, 3);
    // An hour and a half of exploring at level 50 (chest-gold.js); none of it before 2.01.2027.
    assert.equal(three.den.holds, 'Teraz: 1800 złota, 6 materiałów, 2 paczki zapasów.');
    assert.equal(three.den.ready, false);
    assert.equal((await claim('tropiciel')).data.error.code, 'no_chest');
    // On Monday it holds what the three gave.
    now = noon(7);
    const after = await view('tropiciel');
    const waiting = after.chests.find((chest) => chest.beast);
    assert.deepEqual([waiting.week, waiting.title], [week, 'Skrzynia Bestii: 3 pokonani bossowie']);
    const goldOf = async () => (await first("SELECT gold FROM characters WHERE name = 'Tropiciel'")).gold;
    const before = await goldOf();
    const opened = await claim('tropiciel');
    assert.equal(opened.status, 200, JSON.stringify(opened.data).slice(0, 300));
    assert.equal(opened.data.chest.item, null);
    assert.deepEqual([opened.data.chest.gold, (await goldOf()) - before], [1800, 1800]);
    assert.match(opened.data.chest.text, /W środku: 1800 złota, /);
    assert.equal(opened.data.chest.materials.reduce((sum, one) => sum + one.count, 0), 6);
    assert.ok(opened.data.chest.goods.length > 0);
    assert.equal(opened.data.chests.some((chest) => chest.beast), false);
    assert.equal((await claim('tropiciel')).data.error.code, 'claimed');
  });

  test('all six open it at once, with an item, for every member, also one who never attacked', async () => {
    await fell('lowczyni', 1, 2, 3, 4, 5);
    // One who joins before the last falls has the whole guild's chest, as with a beast.
    await player('nowa', 'Nowicjuszka', 30);
    await join('nowa', 'Nowicjuszka');
    await fell('lowczyni', 6);
    for (const login of ['lowczyni', 'tropiciel', 'nowa']) {
      const seen = await view(login);
      assert.equal(seen.den.ready, true, login);
      const { status, data } = await claim(login);
      assert.equal(status, 200, JSON.stringify(data).slice(0, 300));
      assert.ok(data.chest.item, login);
      assert.equal(data.chest.materials.reduce((sum, one) => sum + one.count, 0), 12);
      assert.equal(data.den.opened, true);
    }
    // One who comes after them all has none of this week's.
    now += 60000;
    await player('spozniony', 'Spóźniony', 30);
    await join('spozniony', 'Spóźniony');
    assert.equal((await view('spozniony')).den.ready, false);
    assert.equal((await claim('spozniony')).data.error.code, 'no_chest');
    assert.equal(await fameOf(), 6 * den.fame.perBoss);
    await fell('tropiciel', 7);
    assert.equal(await fameOf(), 6 * den.fame.perBoss + den.fame.nemesis);
    // The members' Sława stands in the Bestia's part.
    const ranking = (await as('lowczyni', 'GET', '/api/guild/ranking')).data;
    assert.ok(JSON.stringify(ranking).includes('Leże'), JSON.stringify(ranking).slice(0, 500));
  });

  test('one who leaves keeps the bosses it hit itself', async () => {
    await fell('tropiciel', 1, 2);
    await fell('lowczyni', 3);
    await as('tropiciel', 'POST', '/api/guild/leave');
    now = noon(7);
    const seen = await view('tropiciel');
    assert.equal(seen.chests.find((chest) => chest.beast)?.title, 'Skrzynia Bestii: 2 pokonani bossowie');
    assert.equal((await claim('tropiciel')).status, 200);
  });

  // The release on each day of a week: what stood before it is the same
  // rows without their mark (den_at), with that week's beast beside them.
  const HOURS = [5 * 60000, 13 * 3600000 + 40 * 60000, 23 * 3600000 + 55 * 60000];
  for (let day = 0; day < 7; day++) {
    test(`the change on day ${day + 1} of the week keeps the bosses, their HP, the attacks and the chests`, async () => {
      const beaten = Array.from({ length: Math.min(day, 5) }, (_, index) => index + 1);
      await fell('lowczyni', ...beaten);
      now = monday + day * DAY + HOURS[day % 3];
      await run('UPDATE characters SET seen_at = ?', now);
      const standing = (await view('lowczyni')).gate.bosses.find((boss) => boss.standing);
      const used = standing ? await attack('lowczyni', standing.stage) : null;
      const gone = [0, 0.3, 0.6, 1, 0.8, 1, 0.55][day];
      await oldBeast(gone);
      // The chest of a beast fallen before was opened by the one, not by the other.
      if (gone >= 1) await run('INSERT INTO guild_beast_chests (character_id, week, beast_id, created_at) VALUES (?, ?, 1, ?)', await idOf('Łowczyni'), week, now);
      // Of the first boss's chest the other member had opened only a half, before 0.8.64.
      if (day > 0) {
        const { id } = await first('SELECT id FROM guild_expedition_guardians WHERE stage = ?', GATE_STAGE + 1);
        await run('INSERT INTO guild_expedition_chests (character_id, week, stage, guardian_id, claimed_at) VALUES (?, ?, ?, ?, ?)', await idOf('Tropiciel'), week, GATE_STAGE + 1, id, now);
      }
      const before = await view('tropiciel');
      await run('UPDATE guild_expeditions SET den_at = NULL');

      now += 60000;
      const after = await view('tropiciel');
      assert.deepEqual(after.gate.bosses.map((boss) => [boss.state, boss.hp]), before.gate.bosses.map((boss) => [boss.state, boss.hp]));
      assert.deepEqual(after.chests.filter((chest) => chest.gate).map((chest) => chest.stage), beaten.map((stage) => GATE_STAGE + stage));
      assert.deepEqual(after.chests.filter((chest) => chest.half).map((chest) => chest.stage), day > 0 ? [GATE_STAGE + 1] : []);
      const own = await view('lowczyni');
      if (used) assert.equal(own.attacks.left, used.data.attacks.left);
      const marked = (await first('SELECT den_at FROM guild_expeditions WHERE week = ?', week)).den_at;
      assert.equal(marked, now);
      // The beast can be hit no more, its bar's Sława stays, and the bosses count as the Leże's.
      assert.equal((await as('tropiciel', 'POST', '/api/guild/beast/attack', { kind: 'strike' })).status, 409);
      const bar = Math.floor(gone * 100) * fame.beast.perPercent + (gone >= 1 ? fame.beast.fell : 0);
      const fallen = after.gate.bosses.filter((boss) => boss.state === 'fallen' && !boss.weekly).length;
      assert.equal(await fameOf(), bar + fallen * den.fame.perBoss);
      // A fallen beast's chest waits at once for the one who had not opened it.
      assert.equal(after.den.ready, gone >= 1);
      assert.equal(own.den.opened, gone >= 1);
      // A later look, as after another release, changes nothing.
      now += 3600000;
      await view('lowczyni');
      assert.equal((await first('SELECT den_at FROM guild_expeditions WHERE week = ?', week)).den_at, marked);

      // On Monday each has one chest, by the better of the two counts.
      now = noon(7);
      const steps = beast.chests;
      const best = steps.find((step) => gone >= step.share || fallen >= step.bosses) ?? null;
      const next = await view('tropiciel');
      assert.equal(next.chests.filter((chest) => chest.beast).length, best ? 1 : 0);
      if (best) {
        const { data } = await claim('tropiciel');
        assert.equal(data.chest.materials.reduce((sum, one) => sum + one.count, 0), best.ordinary);
        assert.equal(Boolean(data.chest.item), best.item);
      }
      assert.equal((await view('lowczyni')).chests.some((chest) => chest.beast), gone < 1 && best !== null);
      // The new week is a whole one of the Leże, with no beast.
      assert.equal(next.gate.bosses[0].state, 'today');
      assert.equal((await first('SELECT COUNT(*) AS n FROM guild_beasts WHERE week > ?', week)).n, 0);
    });
  }
});
