// Who of the character's companions can wear each item of its bag (the
// author, 2.12.2026: „Zrób ramkę w plecaku wokół dostępnych przedmiotów dla
// towarzyszy […] i niech tego samego koloru będzie info wszędzie że
// Towarzysz może założyć”; a player asked to see which bag item to give a
// companion): the bag's items through the API with `wearers`, the ids of
// the companions who can put each on now, and `wearFrom`, from when the
// others can, as the Targowisko's offers have it (wearFromOf in the
// engine), and `betterFor`, those of the first it is better for than what
// they wear in its slot, for the corners around its tile (the author,
// 10.12.2026: „Niech różowe rogi pokazujące, że towarzysz może założyć
// przedmiot pokazuje się tylko wtedy, gdy ten przedmiot jest lepszy od
// założonego”), and the character's `team` with the names of their classes;
// and the kept forms of companionForm, which the bag asks for every item.
// The frame on the page: bag-wearers-page.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { companionForm, createRng, evolutionName, generateItem } from '../src/engine/index.js';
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

describe("who of the companions can wear the bag's items, through the API", () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  async function player(name, companions) {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' } });
    await run('UPDATE characters SET level = ?, class_level = ?, settlement = ? WHERE name = ?', OWNER.level, OWNER.classLevel, JSON.stringify({ companions }), name);
    const { id } = await (await db()).prepare('SELECT id FROM characters WHERE name = ?').bind(name).first();
    for (const one of [item('jousting-shield', 190), item('jousting-shield', 271), item('ring', 190), item('bow', 190)]) {
      await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)', id, JSON.stringify(one));
    }
    return cookie;
  }
  const bagOf = async (cookie) => (await call('GET', '/api/character', { cookie })).data.character;
  const find = (bag, base, level) => bag.find((one) => one.base === base && one.level === level);

  test("each bag item names the companions who can wear it now and from when the others can; the team names their classes", async () => {
    const character = await bagOf(await player('Tarczowniczka', [radoslaw, milena, bogdan]));
    const shield = find(character.bag, 'jousting-shield', 190);
    assert.deepEqual([shield.wearers, shield.wearFrom], [['r', 'm'], [{ id: 'b', never: true }]]);
    // The level lock of an item of level 271 asks for level 229.
    const high = find(character.bag, 'jousting-shield', 271);
    assert.deepEqual(
      [high.wearers, high.wearFrom],
      [
        [],
        [
          { id: 'r', classLevel: null, level: 229 },
          { id: 'm', classLevel: null, level: 229 },
          { id: 'b', never: true },
        ],
      ],
    );
    // Jewellery every class wears; a bow the character itself cannot.
    assert.deepEqual(find(character.bag, 'ring', 190).wearers, ['r', 'm', 'b']);
    const bow = find(character.bag, 'bow', 190);
    assert.deepEqual([bow.wearers, bow.equipBlock], [['b'], 'wrong_class']);
    // Their forms at class level 190, for „Nie dla klasy” on the card.
    assert.deepEqual(
      character.team,
      [
        { id: 'r', name: 'Radosław', appearance: 'male', className: evolutionName(content.evolutionsById.berserker, 'male'), level: 168 },
        { id: 'm', name: 'Milena', appearance: 'female', className: evolutionName(content.evolutionsById['grand-inquisitor'], 'female'), level: 168 },
        { id: 'b', name: 'Bogdan', appearance: 'male', className: evolutionName(content.evolutionsById.marksman, 'male'), level: 168 },
      ],
    );
  });

  test('the corners only for the companions an item is better for than what they wear in its slot', async () => {
    // Radosław wears a divine shield of the same make: the bag's legendary
    // one is worse for him. Milena wears none, so it is better for her.
    const divine = { ...item('jousting-shield', 190, 'divine'), id: 9001, given: true };
    const character = await bagOf(await player('Zbrojmistrzyni', [{ ...radoslaw, gear: [divine] }, milena, bogdan]));
    const shield = find(character.bag, 'jousting-shield', 190);
    assert.deepEqual([shield.wearers, shield.betterFor], [['r', 'm'], ['m']]);
    // The mark of each who can put it on now, beside their name on the
    // item's card (a player's idea, 11.12.2026), as on the companion's page.
    assert.deepEqual(shield.companionVerdicts, { r: 'worse', m: 'better' });
    // Nobody can put the one of level 271 on yet; a ring and a bow are
    // better than nothing for each who can wear them.
    assert.deepEqual(find(character.bag, 'jousting-shield', 271).betterFor, []);
    assert.deepEqual(find(character.bag, 'jousting-shield', 271).companionVerdicts, {});
    assert.deepEqual(find(character.bag, 'ring', 190).betterFor, ['r', 'm', 'b']);
    assert.deepEqual(find(character.bag, 'ring', 190).companionVerdicts, { r: 'better', m: 'better', b: 'better' });
    assert.deepEqual(find(character.bag, 'bow', 190).betterFor, ['b']);
  });

  test('without companions: no team, and the items say nothing of them', async () => {
    const character = await bagOf(await player('Samotniczka', []));
    assert.deepEqual(character.team, []);
    assert.equal(character.bag.length, 4);
    assert.ok(character.bag.every((one) => !('wearers' in one) && !('wearFrom' in one) && !('betterFor' in one) && !('companionVerdicts' in one)));
  });
});

describe("a companion's form, kept for the bag", () => {
  test('the same class, skills and evolution levels reached give the same form; the evolutions the deployment has count', () => {
    const at = (classLevel, skills = radoslaw.skills) => companionForm({ ...radoslaw, skills, classLevel }, content)?.id ?? null;
    // Power Strike first: the Barbarzyńca's line, asked twice each.
    for (let round = 0; round < 2; round++) {
      assert.deepEqual([49, 50, 99, 100, 190, 200].map((classLevel) => at(classLevel)), [null, 'barbarian', 'barbarian', 'berserker', 'berserker', 'horde-slayer']);
    }
    // The other skill first: the Gladiator's line.
    assert.deepEqual([99, 190].map((classLevel) => at(classLevel, [...radoslaw.skills].reverse())), ['gladiator', 'arena-champion']);
    // Without the evolutions (the deployment's switch off): none, though
    // the form was kept for the full list.
    assert.equal(companionForm({ ...radoslaw, classLevel: 190 }, { ...content, evolutions: [] }), null);
    assert.equal(at(190), 'berserker');
  });
});
