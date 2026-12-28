// Who has looked into a Chata (src/server/house-visitors.js; DECISIONS.md, „Kto
// zajrzał do Chaty”): anybody's look at somebody else's house, noted once a Polish
// day, and what its host hears of it: the last ones as they look now, those new to him
// once, and nobody he hides. The names are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { characterRemoval } from '../src/server/characters.js';
import { readFeatures } from '../src/server/features.js';
import { getHouse } from '../src/server/house.js';
import { visitHouse } from '../src/server/house-visits.js';
import { content } from './helpers/content.js';
import { DAY, FLAGS, HOUR, NOON, code, setting } from './helpers/house.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const { kept } = content.house.visitors;

describe('who has looked into a Chata', () => {
  const server = useServer({ ...FLAGS, HOUSE: 'on', TEST_CLOCK: 'on' });
  const { call, db } = server;
  const { run, first, raise, player, stand } = setting(server);
  let ala;
  let bolek;

  const visit = (who, name, now = NOON) => call('GET', `/api/house/visit/${encodeURIComponent(name)}`, { cookie: who.cookie, now });
  // The host's own look at his house: who came, and the dot after it.
  const home = async (who, now = NOON) => (await call('GET', '/api/house', { cookie: who.cookie, now })).data;
  const came = async (who, now = NOON) => (await home(who, now)).house.visitors;
  const dot = async (who, now = NOON) => (await call('GET', '/api/character', { cookie: who.cookie, now })).data.houseNews.visitors;
  const noted = async (who) => (await (await db()).prepare('SELECT c.name, v.came_at FROM house_visitors v JOIN characters c ON c.id = v.character_id WHERE v.house_id = ? ORDER BY v.came_at, c.name').bind(who.id).all()).results.map((one) => [one.name, one.came_at]);

  beforeEach(async () => {
    ala = await player('Ala');
    bolek = await player('Bolek');
    await stand(ala, 1);
  });

  test('a look at it is noted once a Polish day, a character once with the last time it came, and never the host’s own', async () => {
    assert.deepEqual([await came(ala), await dot(ala)], [[], null]);
    for (const now of [NOON, NOON + HOUR]) assert.equal((await visit(bolek, 'Ala', now)).status, 200);
    assert.deepEqual(await noted(ala), [['Bolek', NOON]]);
    // After midnight, though less than a day has passed.
    await visit(bolek, 'ala', NOON + 14 * HOUR);
    assert.deepEqual(await noted(ala), [['Bolek', NOON + 14 * HOUR]]);
    // The host himself, and another character of his.
    await visit(ala, 'Ala');
    await run("UPDATE characters SET role = 'aside' WHERE id = ?", ala.id);
    const second = await player('Alka', { cookie: ala.cookie });
    assert.equal((await visit(second, 'Ala')).data.visit.own, true);
    assert.equal((await noted(ala)).length, 1);
    // Nothing to look into, nothing noted.
    assert.deepEqual(await code(visit(second, 'Bolek')), [404, 'no_house']);
    assert.deepEqual(await noted(bolek), []);
  });

  test('the host hears of each once as new, the last first, in the look worn now, with a dot on the Obóz till he has seen his house', async () => {
    const cela = await player('Cela', { level: 58 });
    await stand(cela, 2);
    await visit(bolek, 'Ala');
    await visit(cela, 'Ala', NOON + HOUR);
    assert.equal(await dot(ala, NOON + HOUR), 0);
    // Evolved since: another look, and another name for the class.
    await run("UPDATE characters SET evolution = 'barbarian' WHERE id = ?", bolek.id);
    const now = NOON + 2 * HOUR;
    const seen = await home(ala, now);
    const [one, other] = seen.house.visitors;
    assert.deepEqual(one, { name: 'Cela', level: 58, className: content.classesById.warrior.name, look: { classId: 'warrior', appearance: 'female', skin: one.look.skin, evolution: null, outfit: null, form: null }, at: NOON + HOUR, house: true, fresh: true });
    assert.deepEqual([other.name, other.at, other.house, other.fresh, other.look.evolution, other.className === one.className], ['Bolek', NOON, false, true, 'barbarian', false]);
    // Seen with that very look at the house, so new no more, and no dot.
    assert.deepEqual([seen.houseNews.visitors, await dot(ala, now)], [null, null]);
    assert.deepEqual((await came(ala, now)).map((who) => [who.name, who.fresh]), [['Cela', undefined], ['Bolek', undefined]]);
    // Another day one of them comes back: new again, and the other is not.
    await visit(bolek, 'Ala', now + DAY);
    assert.equal(await dot(ala, now + DAY), 0);
    assert.deepEqual((await came(ala, now + DAY)).map((who) => [who.name, who.fresh]), [['Bolek', true], ['Cela', undefined]]);
  });

  test(`of a house the last ${kept} stay, and with a character everything of its visits goes`, async () => {
    const others = [];
    for (const name of ['Cela', 'Darek', 'Ewa']) others.push(await player(name));
    // As if so many had come before, one a minute.
    await run(
      `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, position, hp, hp_at, created_at)
       WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) SELECT ?, 'aside', 'Dawny ' || i, 'dawny ' || i, 'mage', 'male', 'front', 10, 0, 1 FROM n`,
      kept,
      bolek.user,
    );
    await run("INSERT INTO house_visitors (house_id, character_id, came_at) SELECT ?, id, ? + 60000 * CAST(substr(name, 7) AS INTEGER) FROM characters WHERE name LIKE 'Dawny %'", ala.id, NOON - DAY);
    for (const [index, who] of others.entries()) await visit(who, 'Ala', NOON + index);
    const all = await noted(ala);
    assert.deepEqual([all.length, all[0][0], all.at(-1)[0]], [kept, 'Dawny 4', 'Ewa']);
    assert.deepEqual((await came(ala, NOON + HOUR)).map((who) => who.name).slice(0, 4), ['Ewa', 'Darek', 'Cela', `Dawny ${kept}`]);
    // One removed is not on the list, and a house removed keeps nobody.
    await (await db()).batch(characterRemoval(await db(), others[2].id, NOON));
    assert.equal((await came(ala, NOON + HOUR))[0].name, 'Darek');
    await (await db()).batch(characterRemoval(await db(), ala.id, NOON));
    assert.deepEqual(await noted(ala), []);
  });

  test('nobody the host hides in the chat is told of, neither on the list nor by the dot; one kept from the others is not either', async () => {
    const cela = await player('Cela');
    const hides = (who, other) => run("INSERT INTO chat_blocks (user_id, blocked_id, name, created_at) VALUES (?, ?, 'x', 1)", who.user, other.user);
    await hides(ala, bolek);
    // The one who hides the host is a guest as any other.
    await hides(cela, ala);
    assert.equal((await visit(bolek, 'Ala')).status, 200);
    assert.deepEqual([await dot(ala), await came(ala)], [null, []]);
    await visit(cela, 'Ala');
    assert.deepEqual([await dot(ala), (await came(ala)).map((who) => who.name)], [0, ['Cela']]);
    // Shown again, he is there with the day he came.
    await run('DELETE FROM chat_blocks WHERE user_id = ?', ala.user);
    assert.deepEqual((await came(ala)).map((who) => who.name).sort(), ['Bolek', 'Cela']);
    await run("UPDATE characters SET role = 'parked' WHERE id = ?", cela.id);
    assert.deepEqual((await came(ala)).map((who) => who.name), ['Bolek']);
  });

  test('a house nobody has looked at yet begins its row with its first guest, and one is shown even if the visit cannot be noted', async () => {
    const cela = await player('Cela');
    await raise(cela, 2);
    assert.equal(await first('SELECT 1 FROM houses WHERE character_id = ?', cela.id), null);
    assert.equal((await visit(bolek, 'Cela')).status, 200);
    assert.deepEqual([await noted(cela), await first('SELECT level, visited_at FROM houses WHERE character_id = ?', cela.id)], [[['Bolek', NOON]], { level: 2, visited_at: NOON }]);
    assert.equal(await dot(cela), 0);
    await run("CREATE TRIGGER no_visitors BEFORE INSERT ON house_visitors BEGIN SELECT RAISE(ABORT, 'not now'); END");
    try {
      const { status, data } = await visit(cela, 'Ala');
      assert.deepEqual([status, data.visit.name], [200, 'Ala']);
    } finally {
      await run('DROP TRIGGER no_visitors');
    }
    assert.deepEqual([await noted(ala), await dot(ala)], [[], null]);
  });

  // The game waits for the database once for a page.
  test('a visit waits for one write more on the first look of a day, and for nothing after it; the host’s house for no question more', async () => {
    readFeatures({ ...FLAGS, HOUSE: 'on' });
    const base = await db();
    const asked = async (who, run) => {
      const { DB, count } = rounds(base);
      await run({ env: { DB }, request: new Request('https://insightrpg.com/api/house', { headers: { Cookie: who.cookie } }), now: NOON, params: { name: 'Ala' } });
      return count();
    };
    assert.deepEqual([await asked(bolek, visitHouse), await asked(bolek, visitHouse)], [2, 1]);
    // What time brought the character is settled by the game's own look.
    await call('GET', '/api/character', { cookie: ala.cookie, now: NOON });
    assert.deepEqual([await asked(ala, getHouse), await asked(ala, getHouse)], [2, 1]);
  });
});
