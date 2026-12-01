// Who of the character's companions can wear an item on the Targowisko (the
// author, 1.12.2026: „Nie widać co może założyć jakiś towarzysz niech
// będzie, że na Targowisku przy przedmiotach konkretnych wyświetla się co
// może założyć dany towarzysz. Taka osobna ramka po kliknieciu danej ikonki
// przedmiotu "Może założyć: x i y"”; a player asked from which class level
// his companion would wear an off-hand on offer): from when each companion
// who cannot wear it now can, at its character's levels (companionWearFrom
// and wearFromOf in the engine), and the offers' `wearFrom` through the API.
// The frame on the item's card: market-wearers-page.test.js.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { companionWearBlock, companionWearFrom, createRng, evolutionName, generateItem, wearFromOf, wearLevelFor, wearersOf } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const item = (baseId, level, rarityId = 'legendary') => generateItem({ baseId, level, rarityId }, createRng(`${baseId}:${level}`), content);
// Two skills of its class, the first the path its forms follow (896 A).
const skillsOf = (classId, first) => [first, ...content.skills.filter((skill) => skill.classId === classId && skill.id !== first).map((skill) => skill.id)].slice(0, 2);
const companion = (id, name, classId, first) => ({ id, name, appearance: 'male', classId, level: 1, traits: [], skills: skillsOf(classId, first), gear: [], relation: 0 });
const radoslaw = companion('r', 'Radosław', 'warrior', 'power-strike');
const milena = { ...companion('m', 'Milena', 'cleric', 'exorcism'), appearance: 'female' };
const bogdan = companion('b', 'Bogdan', 'archer', 'aimed-shot');
// The player's levels: 168, and the class ahead of them.
const OWNER = { level: 168, classLevel: 190 };

describe('from when a companion can wear an item, in the engine', () => {
  test('the shields of Tier VI and X: now, from the level the lock asks for, from the Tier\'s class level, or from both', () => {
    // Tier VI asks for class level 100; level 190 is within the lock.
    assert.equal(companionWearFrom(radoslaw, item('jousting-shield', 190), content, OWNER), null);
    // The player's own case: a legendary off-hand of level 271 and Tier VI.
    // The lock asks for level 229 of the character or its class.
    assert.equal(wearLevelFor(271, content), 229);
    assert.deepEqual(companionWearFrom(radoslaw, item('jousting-shield', 271), content, OWNER), { classLevel: null, level: 229 });
    // Tier X asks for class level 200.
    assert.deepEqual(companionWearFrom(radoslaw, item('lech-shield', 195), content, OWNER), { classLevel: 200, level: null });
    assert.deepEqual(companionWearFrom(radoslaw, item('lech-shield', 271), content, OWNER), { classLevel: 200, level: 229 });
    // A class level past the lock's level covers it: level 230 is worn from
    // 191, below the 200 the Tier asks for.
    assert.equal(wearLevelFor(230, content), 191);
    assert.deepEqual(companionWearFrom(radoslaw, item('lech-shield', 230), content, { level: 140, classLevel: 150 }), { classLevel: 200, level: null });
    // The character's levels count, not the companion's own of before.
    assert.deepEqual(companionWearFrom({ ...radoslaw, level: 300 }, item('jousting-shield', 271), content, OWNER), { classLevel: null, level: 229 });
    assert.equal(companionWearFrom(radoslaw, item('jousting-shield', 271), content, { level: 229, classLevel: 190 }), null);
    // As "Załóż z plecaka" asks (companionWearBlock): null there, null here.
    for (const shield of [item('jousting-shield', 190), item('jousting-shield', 271), item('lech-shield', 195)]) {
      assert.equal(companionWearFrom(milena, shield, content, OWNER) === null, companionWearBlock(milena, shield, content, OWNER) === null, `${shield.base} ${shield.level}`);
    }
  });

  test('a class whose forms never take the kind, and a slot a companion has not, never', () => {
    assert.deepEqual(companionWearFrom(bogdan, item('jousting-shield', 190), content, OWNER), { never: true });
    assert.deepEqual(companionWearFrom(bogdan, item('lech-shield', 271), content, OWNER), { never: true });
    // The Rdzeń's slot, the character's alone.
    assert.deepEqual(companionWearFrom(bogdan, { ...item('ring', 100), slot: 'core' }, content, OWNER), { never: true });
    // Jewellery any class wears.
    assert.equal(companionWearFrom(bogdan, item('ring', 190), content, OWNER), null);
  });

  test('a form that takes another class\'s kind (988): the Truciciel wears the Nekromanta\'s kostur from class level 100, and no dagger of a Tier past it', () => {
    const poisoner = companion('p', 'Bolko', 'shadow', 'poisoned-blade');
    const before = { level: 85, classLevel: 90 };
    // A Laska gwiezdna of Tier IV (class level 50): the Nekromanta's, at 100.
    assert.deepEqual(companionWearFrom(poisoner, item('star-staff', 90), content, before), { classLevel: 100, level: null });
    // A Jatagan of Tier IV the Truciciel wears now; a Cinquedea of Tier VI
    // (class level 100) never, as a Nekromanta takes no daggers.
    assert.equal(companionWearFrom(poisoner, item('yataghan', 90), content, before), null);
    assert.deepEqual(companionWearFrom(poisoner, item('cinquedea', 90), content, before), { never: true });
    // A Nekromanta already: a dagger never, a staff of a later Tier from its
    // class level (the Licz's at 200 keeps the Nekromanta's gear).
    assert.deepEqual(companionWearFrom(poisoner, item('dagger', 120), content, OWNER), { never: true });
    assert.deepEqual(companionWearFrom(poisoner, item('veles-staff', 190), content, OWNER), { classLevel: 200, level: null });
    // The Inkwizytor's line takes the Wojownik's swords from the Wielki
    // Inkwizytor on, at class level 100.
    assert.deepEqual(companionWearFrom(milena, item('sword', 70), content, { level: 60, classLevel: 60 }), { classLevel: 100, level: null });
  });

  test("the team's companions who cannot wear an item now, in its order, beside wearersOf's who can", () => {
    const team = { classId: 'warrior', classLevel: OWNER.classLevel, level: OWNER.level, companions: [radoslaw, milena, bogdan] };
    const now = item('jousting-shield', 190);
    assert.deepEqual(wearersOf(now, team, content), ['me', 'r', 'm']);
    assert.deepEqual(wearFromOf(now, team, content), [{ id: 'b', never: true }]);
    const high = item('jousting-shield', 271);
    assert.deepEqual(wearersOf(high, team, content), []);
    assert.deepEqual(wearFromOf(high, team, content), [
      { id: 'r', classLevel: null, level: 229 },
      { id: 'm', classLevel: null, level: 229 },
      { id: 'b', never: true },
    ]);
    // No companions, nothing.
    assert.deepEqual(wearFromOf(high, { ...team, companions: [] }, content), []);
    assert.deepEqual(wearFromOf(high, { classId: 'warrior', classLevel: 190, level: 168 }, content), []);
  });
});

describe('from when a companion can wear an item, through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  const cookies = {};
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  async function player(name, classId, levels) {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    await run('UPDATE characters SET level = ?, class_level = ?, gold = 100000 WHERE name = ?', levels.level, levels.classLevel, name);
    cookies[name] = cookie;
  }
  const act = (name, path, body) => call('POST', `/api/market/${path}`, { cookie: cookies[name], body });

  beforeEach(async () => {
    await player('Kramarka', 'warrior', { level: 300, classLevel: 300 });
    await player('Tarczowniczka', 'warrior', OWNER);
    await run('UPDATE characters SET settlement = ? WHERE name = ?', JSON.stringify({ companions: [radoslaw, milena, bogdan] }), 'Tarczowniczka');
    for (const shield of [item('jousting-shield', 190), item('jousting-shield', 271)]) {
      const { id } = await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind('Kramarka').first();
      const made = await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)', id, JSON.stringify(shield));
      const listed = await act('Kramarka', 'list', { kind: 'item', itemId: made.meta.last_row_id, startPrice: 1000 });
      assert.equal(listed.status, 200, JSON.stringify(listed.data));
    }
  });

  test('each item offer says from when the companions who cannot wear it can, beside who can; the team names their classes', async () => {
    const { market } = (await call('GET', '/api/market?show=all&kind=item&sort=new', { cookie: cookies.Tarczowniczka })).data;
    const [high, now] = market.offers;
    assert.deepEqual([now.goods.level, now.wearers, now.wearFrom], [190, ['me', 'r', 'm'], [{ id: 'b', never: true }]]);
    assert.deepEqual(
      [high.goods.level, high.wearers, high.wearFrom],
      [
        271,
        [],
        [
          { id: 'r', classLevel: null, level: 229 },
          { id: 'm', classLevel: null, level: 229 },
          { id: 'b', never: true },
        ],
      ],
    );
    // The archer's class by its form at class level 190 (the Strzelec
    // Wyborowy, the Snajper's next form), for the frame's „Nie dla klasy”.
    assert.deepEqual(
      market.team.map((one) => [one.id, one.className]),
      [
        ['r', evolutionName(content.evolutionsById.berserker, 'male')],
        ['m', evolutionName(content.evolutionsById['grand-inquisitor'], 'female')],
        ['b', evolutionName(content.evolutionsById.marksman, 'male')],
      ],
    );
    // The seller's own offers say it too, for its companions (none here).
    const { market: own } = (await call('GET', '/api/market', { cookie: cookies.Kramarka })).data;
    assert.deepEqual(
      own.mine.map((offer) => offer.wearFrom),
      [[], []],
    );
  });
});
