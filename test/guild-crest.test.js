// The guilds' crests (3460–3463; data/guilds.json, `crest`; DECISIONS.md, „Herby
// Gildii”): who chooses one and from what (src/server/guild-crest.js), the
// guild's crest beside its tag in every answer that has it
// (src/server/tag-and-crest.js), and the sheets of their pictures, made by
// tools/guild-crests.py, against the lists and the pictures they are made of.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { tagAndCrest } from '../src/server/tag-and-crest.js';
import { content } from './helpers/content.js';
import { coloursOf } from './helpers/png.js';
import { useServer } from './helpers/server.js';

const { signs, colours, texts, default: unchosen } = content.guilds.crest;
const HOUR = 3600000;
const DAY = 24 * HOUR;
// Monday 30 November 2026, 00:10 in Poland: the first look of a week.
const NOW = Date.UTC(2026, 10, 29, 23, 10);

describe("a guild's crest", () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', GUILD_BOARD: 'on', CONQUEST: 'on', CONQUEST_BARS: 'on' });
  const cookies = {};
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const guildId = async (tag) => (await first('SELECT id FROM guilds WHERE tag = ?', tag)).id;
  const as = (name, method, path, body, now = NOW) => call(method, path, { cookie: cookies[name], body, now });
  const good = async (...asked) => {
    const { status, data } = await as(...asked);
    assert.ok(status < 300, `${asked[2]}: ${JSON.stringify(data).slice(0, 300)}`);
    return data;
  };
  async function player(name) {
    const login = name.toLowerCase();
    ({ cookie: cookies[name] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[name], body: { name, classId: 'warrior', appearance: 'female' }, now: NOW - DAY });
    await run('UPDATE characters SET level = 120, class_level = 99, gold = 100000, seen_at = ? WHERE name = ?', NOW, name);
    await run('UPDATE users SET chat_rules_at = 1, seen_at = ? WHERE login = ?', NOW, login);
    await run('UPDATE sessions SET expires_at = ?', NOW + 60 * DAY);
  }
  // A guild with its leader, a deputy and a member, all of them long in it.
  async function guild(name, tag, [leader, ...members]) {
    for (const one of [leader, ...members]) await player(one);
    await good(leader, 'POST', '/api/guild/found', { name, tag }, NOW - DAY);
    for (const [index, one] of members.entries()) await run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, 2)', await idOf(one), await guildId(tag), index === 0 ? 'deputy' : 'member');
    await run('UPDATE guild_members SET joined_at = 2');
  }
  const choose = (name, sign, colour) => as(name, 'POST', '/api/guild/crest', { sign, colour });
  const crestOf = async (tag) => (await first('SELECT crest FROM guilds WHERE tag = ?', tag)).crest;

  test('its leader and its deputies choose it, for free and as often as they like; nobody else', async () => {
    await guild('Gontyna', 'GT', ['Ada', 'Bona', 'Celina']);
    await player('Dana');
    assert.equal(await crestOf('GT'), null);
    const gold = () => first('SELECT gold, system_points FROM characters c JOIN users u ON u.id = c.user_id WHERE c.name = ?', 'Ada');
    const before = await gold();
    assert.deepEqual(await good('Ada', 'POST', '/api/guild/crest', { sign: 'oak', colour: 'green' }), { crest: 'oak-green', text: texts.saved });
    assert.equal(await crestOf('GT'), 'oak-green');
    assert.equal((await choose('Bona', 'wolf', 'silver')).data.crest, 'wolf-silver');
    assert.equal((await choose('Bona', 'wolf', 'silver')).status, 200);
    assert.deepEqual(await gold(), before);
    // A member, a character of no guild and someone not signed in.
    const refused = await choose('Celina', 'bear', 'red');
    assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [403, 'not_allowed', 'Może to zrobić lider albo zastępca.']);
    assert.deepEqual([(await choose('Dana', 'bear', 'red')).status, (await choose('Dana', 'bear', 'red')).data.error.code], [409, 'no_guild']);
    assert.equal((await call('POST', '/api/guild/crest', { body: { sign: 'bear', colour: 'red' }, now: NOW })).status, 401);
    assert.equal(await crestOf('GT'), 'wolf-silver');
    // No longer a deputy, no longer the crest.
    await good('Ada', 'POST', '/api/guild/role', { characterId: await idOf('Bona'), role: 'member' });
    assert.equal((await choose('Bona', 'bear', 'red')).status, 403);
    // Only who may change it is told so, over the gród.
    for (const [name, may] of [['Ada', true], ['Bona', false]]) assert.equal((await good(name, 'GET', '/api/guild/fame-chest')).guild.canCrest, may);
  });

  test('only a sign and a colour of the lists', async () => {
    await guild('Gontyna', 'GT', ['Ada']);
    for (const [sign, colour] of [['cat', 'green'], ['oak', 'pink'], ['green', 'oak'], [undefined, 'green'], ['oak', undefined], [['oak'], 'green'], ['oak', { id: 'green' }], ['constructor', 'constructor'], ['oak-green', 'green'], ['', '']]) {
      const { status, data } = await choose('Ada', sign, colour);
      assert.deepEqual([status, data.error.code, data.error.message], [400, 'invalid_crest', texts.unknown], `${sign} ${JSON.stringify(colour)}`);
    }
    assert.equal(await crestOf('GT'), null);
    for (const { id } of signs) assert.equal((await choose('Ada', id, 'blue')).data.crest, `${id}-blue`);
    for (const { id } of colours) assert.equal((await choose('Ada', 'deer', id)).data.crest, `deer-${id}`);
  });

  test("everywhere the guild's tag shows, read anew each time; without a choice nothing, and the page has the default", async () => {
    await guild('Gontyna', 'GT', ['Ada', 'Bona', 'Celina']);
    await player('Dana');
    await player('Ewa');
    // Ada's friend and party, Dana's application, Ewa's invitation, and a word in the chat.
    await good('Ada', 'POST', '/api/friends/invite', { name: 'Dana' });
    const [invite] = (await good('Dana', 'GET', '/api/friends')).incoming;
    await good('Dana', 'POST', '/api/friends/accept', { id: invite.id });
    await good('Ada', 'POST', '/api/party/invite', { name: 'Dana' });
    await good('Ada', 'POST', '/api/guild/applications/settings', { open: true, from: 1 });
    await good('Ada', 'POST', '/api/guild/invite', { name: 'Ewa' });
    await good('Ada', 'POST', '/api/chat', { channel: 'global', text: 'Dzień dobry' });
    const id = await guildId('GT');
    await run("INSERT INTO guild_fame (guild_id, week, points) VALUES (?, '2026-W40', 100)", id);
    const looks = {
      "the character's own": async () => (await good('Ada', 'GET', '/api/character')).character,
      'the chat': async () => (await good('Dana', 'GET', '/api/chat?channel=global')).messages.find((one) => one.name === 'Ada'),
      'the players online': async () => (await good('Dana', 'GET', '/api/online/players')).players.find((one) => one.name === 'Ada'),
      'the Znajomi': async () => (await good('Dana', 'GET', '/api/friends')).friends.find((one) => one.name === 'Ada'),
      'the Drużyna': async () => (await good('Ada', 'GET', '/api/party')).party.members.find((one) => one.name === 'Ada'),
      'the Ranking': async () => (await good('Dana', 'GET', '/api/ranking')).rows.find((one) => one.name === 'Ada'),
      'the Ranking of guilds': async () => (await good('Dana', 'GET', '/api/ranking/guilds?period=all')).rows.find((one) => one.id === id),
      "the gród's heading": async () => (await good('Celina', 'GET', '/api/guild/fame-chest')).guild,
      "the Gildia's page": async () => (await good('Celina', 'GET', '/api/guild')).guild,
      'an invitation': async () => (await good('Ewa', 'GET', '/api/guild')).invites[0],
      'the guilds that take people': async () => (await good('Dana', 'GET', '/api/guild/recruiting')).guilds.find((one) => one.id === id),
      "the guild's card": async () => (await good('Dana', 'GET', `/api/guild/card?id=${id}`)).guild,
      "a character's card": async () => (await good('Dana', 'GET', '/api/profile/Ada')).profile.guild,
    };
    const shown = async () => {
      const found = {};
      for (const [name, look] of Object.entries(looks)) {
        const one = await look();
        assert.ok(one, name);
        found[name] = one.crest ?? one.guildCrest;
        assert.equal(one.tag ?? one.guildTag, 'GT', name);
      }
      return found;
    };
    const all = (crest) => Object.fromEntries(Object.keys(looks).map((name) => [name, crest]));
    assert.deepEqual(await shown(), all(undefined));
    for (const crest of ['zmij-red', 'moon-violet']) {
      await good('Bona', 'POST', '/api/guild/crest', { sign: crest.split('-')[0], colour: crest.split('-')[1] });
      assert.deepEqual(await shown(), all(crest));
      // One's own message, as it is shown the moment it is sent.
      assert.equal((await good('Celina', 'POST', '/api/chat', { channel: 'global', text: `Herb ${crest}` })).message.guildCrest, crest);
      await run('UPDATE chat_messages SET created_at = created_at - 3600000');
    }
    // One's own application waiting.
    await good('Dana', 'POST', '/api/guild/apply', { guildId: id });
    assert.equal((await good('Dana', 'GET', '/api/guild')).applications.own[0].crest, 'moon-violet');
    // The lists and the default go to the page with the content.
    const page = (await call('GET', '/api/content')).data.guildCrest;
    assert.deepEqual([page.default, page.signs, page.colours], [unchosen, signs, colours]);
    assert.equal(unchosen, 'deer-blue');
    assert.deepEqual(Object.keys(page.texts).sort(), ['change', 'colour', 'rule', 'save', 'sign', 'title']);
  });

  test('on the map of the Podbój and at the Oblężenie, both guilds', async () => {
    await guild('Gontyna', 'GT', ['Ada', 'Bona', 'Celina']);
    await guild('Kruki', 'KR', ['Dana', 'Ewa', 'Fela']);
    const own = async (name) => (await good(name, 'GET', '/api/guild/conquest')).conquest;
    await own('Ada');
    await run("UPDATE conquest_territories SET guild_id = ?, tenure = tenure + 1, since = ?, ends_at = ? WHERE kind = 'mine' AND copy = 1", await guildId('KR'), NOW - HOUR, NOW + 23 * HOUR);
    const holder = async () => (await own('Ada')).territories.find((one) => one.kind === 'mine' && one.holder).holder;
    const sides = async (name) => Object.values((await good(name, 'GET', '/api/guild/siege')).sides).map((one) => one.rival);
    assert.deepEqual([(await holder()).tag, Object.hasOwn(await holder(), 'crest'), Object.hasOwn((await own('Ada')).guild, 'crest')], ['KR', false, false]);
    assert.ok((await sides('Ada')).every((one) => one.tag === 'KR' && !Object.hasOwn(one, 'crest')));
    await good('Dana', 'POST', '/api/guild/crest', { sign: 'flame', colour: 'teal' });
    await good('Ada', 'POST', '/api/guild/crest', { sign: 'oak', colour: 'green' });
    assert.equal((await holder()).crest, 'flame-teal');
    assert.equal((await own('Ada')).guild.crest, 'oak-green');
    // The siege's draw wrote the rival's name; its crest is the one it has now.
    assert.deepEqual([await sides('Ada'), await sides('Dana')].map((all) => all.map((one) => [one.tag, one.crest])), [[['KR', 'flame-teal'], ['KR', 'flame-teal']], [['GT', 'oak-green'], ['GT', 'oak-green']]]);
  });
});

test('the tag and the crest in one value, as the lists of characters ask for them', () => {
  assert.deepEqual(tagAndCrest(null), { guildTag: null });
  assert.deepEqual(tagAndCrest(undefined), { guildTag: null });
  assert.deepEqual(tagAndCrest('DĄB'), { guildTag: 'DĄB' });
  assert.deepEqual(tagAndCrest('DĄB:oak-green'), { guildTag: 'DĄB', guildCrest: 'oak-green' });
});

// The pictures: the sheets are made of art/references/crests by
// tools/guild-crests.py, so a new sign or another picture of one goes there.
describe('the sheets of the crests', () => {
  const REMAKE = 'python3 tools/guild-crests.py';
  const BIG = [84, 45];
  const SMALL = [23, 24];
  const hex = ([red, green, blue]) => `#${[red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  // The drawn pixels of a cell of a sheet, by their places from the corner of
  // what is drawn: "x,y" to the colour.
  const cell = (rows, [width, height], column, row) => rows.slice(row * height, (row + 1) * height).map((line) => line.slice(column * width, (column + 1) * width));
  const drawn = (rows) => rows.flatMap((line, y) => line.flatMap((pixel, x) => (pixel[3] > 0 ? [[x, y, hex(pixel)]] : [])));
  const moved = (pixels) => {
    const [left, top] = [0, 1].map((axis) => Math.min(...pixels.map((pixel) => pixel[axis])));
    return pixels.map(([x, y, colour]) => `${x - left},${y - top} ${colour}`).sort();
  };
  const sheet = (name) => coloursOf(`art/crests/${name}.png`);
  const reference = (name) => coloursOf(`../../art/references/crests/${name}.png`);
  const dark = colours.filter((colour) => colour.dark);

  test('a cell for every sign and colour of the lists', () => {
    for (const [name, wide, high] of [['small', signs.length * SMALL[0], colours.length * SMALL[1]], ['cloths', colours.length * BIG[0], BIG[1]], ['signs', signs.length * BIG[0], (1 + dark.length) * BIG[1]]]) {
      const rows = sheet(name);
      assert.deepEqual([rows[0].length, rows.length], [wide, high], `${name}.png: ${REMAKE}`);
    }
  });

  test('the page asks for the sheets of these lists, so no phone shows them by a sheet kept from before', () => {
    const asked = [...readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8').matchAll(/url\('\/art\/crests\/(\w+)\.png(\?[^']*)?'\)/g)];
    assert.deepEqual([...new Set(asked.map(([, name]) => name))].sort(), ['cloths', 'signs', 'small']);
    for (const [address, , lists] of asked) assert.equal(lists, `?${signs.length}x${colours.length}`, address);
  });

  test('each sign is its picture, in gold and, of the same shape, dark; and it glints on its gold', () => {
    const rows = sheet('signs');
    for (const [index, { id, glint }] of signs.entries()) {
      const gold = drawn(cell(rows, BIG, index, 0));
      assert.deepEqual(moved(gold), moved(drawn(reference(id))), `${id}: ${REMAKE}`);
      const shape = (pixels) => pixels.map(([x, y]) => `${x},${y}`);
      dark.forEach((colour, row) => assert.deepEqual(shape(drawn(cell(rows, BIG, index, row + 1))), shape(gold), `${id} on ${colour.id}: ${REMAKE}`));
      // On the frame the banner's cell starts at 18, 3 (src/client/crest.js).
      const [x, y] = [glint[0] - 18, glint[1] - 3];
      const [red, green, blue, alpha] = cell(rows, BIG, index, 0)[y][x];
      assert.ok(alpha === 255 && red > 180 && red > green && green > blue, `${id} does not glint on its gold: ${[red, green, blue, alpha]}`);
    }
  });

  test('each cloth in its colour, as the window shows it', () => {
    const rows = sheet('cloths');
    for (const [index, { id, cloth, shade }] of colours.entries()) {
      const counted = new Map();
      for (const [, , colour] of drawn(cell(rows, BIG, index, 0))) counted.set(colour, (counted.get(colour) ?? 0) + 1);
      const [most] = [...counted].sort((a, b) => b[1] - a[1])[0];
      assert.equal(most, cloth, id);
      assert.ok(counted.has(shade), `${id}: ${shade}`);
    }
  });

  test('each small crest has the small sign in the middle of its cloth', () => {
    const rows = sheet('small');
    for (const [column, { id }] of signs.entries()) {
      const sign = drawn(reference(`small/${id}`));
      const [width, height] = [0, 1].map((axis) => Math.max(...sign.map((pixel) => pixel[axis])) + 1);
      const [left, top] = [11 - Math.floor(width / 2), 3 + Math.floor((17 - height) / 2)];
      for (const [row, colour] of colours.entries()) {
        const crest = cell(rows, SMALL, column, row);
        if (!colour.dark) for (const [x, y, gold] of sign) assert.equal(hex(crest[top + y][left + x]), gold, `${id} on ${colour.id}: ${REMAKE}`);
        assert.ok(drawn(crest).some((pixel) => pixel[2] === colour.cloth), `${id} on ${colour.id}`);
      }
    }
  });

  test('the Ramka Sztandaru glints where the stag of its own picture does, and the page puts the others there', () => {
    const frame = content.cosmetics.find((item) => item.id === 'frame-guild-banner');
    const { glint } = signs.find((one) => one.id === unchosen.split('-')[0]);
    assert.ok(frame.effect.points.some((point) => String(point) === String(glint)));
    const rows = coloursOf(`art/cosmetics/${frame.art}.png`);
    assert.deepEqual([rows[0].length, rows.length], [120, 160]);
  });
});
