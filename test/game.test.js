// Character and items through the API. Hunts, the camp, Time Points, the
// narrator's quests and the professions are in game-*.test.js (split out
// on 1.12.2026, so the deploy's eight shards share the longest tests).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { classXpToNext, createRng, generateItem, itemName, meetingChances, notificationsDue, questPeriod, simulateHunt, unknownCreatures, upgradeCost, xpToNext } from '../src/engine/index.js';
import { engineCharacter } from '../src/server/characters.js';
import { skipTime } from '../src/server/testing.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { call, db, signUp: account } = useServer();
// What a new character finds in the abandoned camp (data/balance.json).
const supply = content.balance.startingSupply;

async function signUp(login = 'karol') {
  const { cookie } = await account(login);
  return cookie;
}

// A chapter's words of skipping, whatever else it has (its name in the
// Samouczki, whether it may be told again: 1039).
const skipWords = ({ skipLabel, skippedText }) => ({ skipLabel, skippedText });

async function newCharacter(cookie, classId = 'warrior', name = 'Mira', appearance = 'female') {
  return call('POST', '/api/character', { cookie, body: { name, classId, appearance } });
}

// Moves the current hunt into the past, as if its time had passed. The seed is
// fixed, so the outcome is always the same: a random one now and then starts
// with the elite and brings no XP.
async function finishHunt() {
  await (await db())
    .prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'")
    .bind(Date.now() - 1)
    .run();
}


describe('content', () => {
  test('describes classes, regions and durations for the page', async () => {
    const { status, data } = await call('GET', '/api/content');
    assert.equal(status, 200);
    assert.deepEqual(data.classes.map((cls) => cls.id), ['warrior', 'archer', 'mage', 'cleric', 'shadow']);
    // The top bar shows the class by a short name.
    assert.deepEqual(data.classes.map((cls) => cls.short), ['Woj', 'Łuc', 'Mag', 'Kle', 'Cień']);
    // No class tells an easier or a harder start (the author, 9.12.2026).
    assert.ok(data.classes.every((cls) => cls.start === undefined));
    // Explorations of up to 8 hours (the author, 15.12.2026); a character
    // reaches the longest ones with its level (huntDurations).
    assert.deepEqual(data.durations, { min: 1, step: 5, max: 480 });
    assert.equal(data.regions[0].name, 'Wiatrołomy');
    assert.deepEqual(data.regions[0].areas.map((area) => [area.minLevel, area.maxLevel]), [[1, 5], [6, 10], [11, 15], [16, 20], [21, 25]]);
    assert.equal(data.regions[0].areas[0].name, 'Skraj Wiatrołomów');
    // An inner region opens at the class level just below its lowest one.
    assert.deepEqual(data.regions[0].areas.map((area) => area.unlockClassLevel), [1, 5, 10, 15, 20]);
    assert.equal(data.regions[1].areas[0].unlockClassLevel, 25);
    assert.equal(data.stats.length, 8);
    assert.equal(data.unlocks.find((unlock) => unlock.id === 'professions').level, 10);
    // Skills open at a class level, and the locked tab says which.
    assert.equal(data.unlocks.find((unlock) => unlock.id === 'skills').classLevel, 10);
    assert.match(data.elements.find((element) => element.id === 'fire').color, /^#[0-9a-f]{6}$/);
  });

  // The shortcuts under the Osada in the computer's menu (507 A) name its
  // places as its board does; the Arena's only where ARENA is on
  // (pvp-arena.test.js), the oak's where the Teren Bractw is off
  // (settlement-oak.test.js).
  test("names the Osada's places for the computer's menu", async () => {
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.settlementPlaces, content.settlement.places.filter((place) => !place.feature || place.feature === 'oak').map(({ id, name }) => ({ id, name })));
  });
});

describe('character creation', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
  });

  test('there is no character until one is created', async () => {
    const { status, data } = await call('GET', '/api/character', { cookie });
    assert.equal(status, 404);
    assert.equal(data.error.code, 'no_character');
    assert.equal((await call('GET', '/api/character')).status, 401);
  });

  test('a character has a look, chosen at the start and changed at any time', async () => {
    const missing = await call('POST', '/api/character', { cookie, body: { name: 'Mira', classId: 'archer' } });
    assert.equal(missing.status, 400);
    assert.equal(missing.data.error.code, 'invalid_appearance');
    assert.equal((await newCharacter(cookie, 'archer', 'Mira', 'male')).data.character.appearance, 'male');
    const changed = await call('POST', '/api/character/appearance', { cookie, body: { appearance: 'female' } });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.character.appearance, 'female');
    assert.equal((await call('POST', '/api/character/appearance', { cookie, body: { appearance: 'troll' } })).status, 400);
  });

  test('a character has a skin tone, chosen at the start and changed at any time', async () => {
    const wrong = await call('POST', '/api/character', { cookie, body: { name: 'Mira', classId: 'archer', appearance: 'female', skin: 'green' } });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.error.code, 'invalid_skin');
    const made = await call('POST', '/api/character', { cookie, body: { name: 'Mira', classId: 'archer', appearance: 'female', skin: 'dark' } });
    assert.equal(made.status, 201);
    assert.equal(made.data.character.skin, 'dark');
    const changed = await call('POST', '/api/character/skin', { cookie, body: { skin: 'golden' } });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.character.skin, 'golden');
    assert.equal((await call('POST', '/api/character/skin', { cookie, body: { skin: 'green' } })).status, 400);
    // The tones reach the screen with their dots; none is the portrait as
    // drawn any more, Jasna is recoloured as the others are (the author: "567 A").
    const { skins } = (await call('GET', '/api/content')).data;
    assert.ok(skins.tones.some((tone) => tone.id === skins.default));
    assert.equal(skins.tones.filter((tone) => tone.drawn).length, 0);
  });

  test('without a chosen skin tone the character starts in the default one', async () => {
    assert.equal((await newCharacter(cookie, 'archer', 'Mira', 'male')).data.character.skin, 'light');
  });

  test('creates a level 1 character with full HP and no items', async () => {
    const { status, data } = await newCharacter(cookie, 'warrior', '  Mira   z Boru ');
    assert.equal(status, 201);
    const character = data.character;
    assert.equal(character.name, 'Mira z Boru');
    assert.equal(character.className, 'Wojownik');
    assert.equal(character.appearance, 'female');
    assert.equal(character.level, 1);
    assert.equal(character.hp, character.maxHp);
    assert.equal(character.freePoints, 0);
    assert.deepEqual(Object.values(character.equipment).filter(Boolean), []);
    assert.deepEqual(character.bag, []);
    assert.match(character.combat.damage, /^\d+–\d+$/);
    assert.equal(character.stats.find((stat) => stat.id === 'strength').sources.class, 8);
    // Witalność gives HP by the class's own table (data/classes.json).
    const vitality = character.stats.find((stat) => stat.id === 'vitality');
    const { hp: each } = content.classes.find((one) => one.id === 'warrior').statGives.vitality;
    assert.equal(vitality.gives.maxHp, Math.round(each * vitality.total));
    // The first level takes about 4 minutes of exploring.
    // The first levels take about 20 minutes of exploring each.
    assert.ok(character.hoursToNext * 60 > 15 && character.hoursToNext * 60 <= 25);
  });

  test('"Zacznij od nowa" removes the character, so a new one can be made', async () => {
    await newCharacter(cookie, 'mage');
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const removed = await call('DELETE', '/api/character', { cookie });
    assert.equal(removed.status, 200);
    assert.equal((await call('GET', '/api/character', { cookie })).data.error.code, 'no_character');
    const rows = await (await db()).prepare('SELECT (SELECT COUNT(*) FROM characters) AS c, (SELECT COUNT(*) FROM activities) AS a').first();
    assert.deepEqual(rows, { c: 0, a: 0 });
    assert.equal((await newCharacter(cookie, 'archer', 'Druga')).status, 201);
  });

  test('Punkty Systemu belong to the character and go with "Zacznij od nowa"', async () => {
    await newCharacter(cookie, 'mage');
    await (await db()).prepare('UPDATE characters SET system_points = 25').run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.systemPoints, 25);
    await call('DELETE', '/api/character', { cookie });
    await newCharacter(cookie, 'archer', 'Druga');
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.systemPoints, 0);
  });

  test('checks the input of a new character', async () => {
    assert.equal((await newCharacter(cookie)).status, 201);
    const other = await signUp('inny');
    assert.equal((await newCharacter(other, 'warrior', 'X')).data.error.code, 'invalid_name');
    assert.equal((await newCharacter(other, 'warrior', 'Bob<script>')).data.error.code, 'invalid_name');
    assert.equal((await newCharacter(other, 'warrior', '725')).data.error.code, 'invalid_name');
    assert.equal((await newCharacter(other, 'warrior', 'Justi_')).data.error.code, 'invalid_name');
    assert.equal((await newCharacter(other, 'necromancer')).data.error.code, 'invalid_class');
  });

  test('a name may have digits and underscores, as players like it, and a curly apostrophe', async () => {
    assert.equal((await newCharacter(cookie, 'warrior', 'Justi_725')).data.character.name, 'Justi_725');
    const other = await signUp('inny');
    assert.equal((await newCharacter(other, 'mage', 'D\u2019Artagnan')).data.character.name, "D'Artagnan");
  });

  test("what a phone's keyboard adds unseen does not stop a name, and a wrong one says why", async () => {
    // An invisible mark after the name, and an accent typed apart from its letter.
    assert.equal((await newCharacter(cookie, 'cleric', 'Justi\u200b')).data.character.name, 'Justi');
    const other = await signUp('inny');
    assert.equal((await newCharacter(other, 'mage', 'Zos\u0301ka')).data.character.name, 'Zośka');
    const third = await signUp('trzeci');
    const message = async (name) => (await newCharacter(third, 'warrior', name)).data.error.message;
    assert.equal(await message('X'), 'Imię postaci musi mieć od 2 do 20 znaków.');
    assert.equal(await message('Bob<script>'), 'Imię postaci nie może zawierać znaku „<”. Mogą być litery alfabetu łacińskiego, greckiego albo cyrylicy, cyfry, spacje, myślniki, apostrofy i podkreślniki.');
    assert.equal(await message('725'), 'Imię postaci musi zaczynać się od litery.');
    assert.equal(await message('Justi_'), 'Imię postaci musi kończyć się literą albo cyfrą.');
  });

  test('a name belongs to one player in the whole game, whatever the letter case', async () => {
    assert.equal((await newCharacter(cookie, 'warrior', 'Łucja')).status, 201);
    const other = await signUp('inny');
    const taken = await newCharacter(other, 'mage', 'ŁUCJA');
    assert.equal(taken.status, 409);
    assert.deepEqual(taken.data.error, { code: 'name_taken', message: 'To imię nosi już inna postać w grze. Wybierz inne.' });
    // "Zacznij od nowa" frees the name.
    await call('DELETE', '/api/character', { cookie });
    assert.equal((await newCharacter(other, 'mage', 'łucja')).status, 201);
  });

  test('the fresh start removes every character with its Punkty Systemu, and the accounts stay', async () => {
    const other = await signUp('inny');
    await newCharacter(cookie, 'warrior', 'Ola');
    await newCharacter(other, 'mage', 'Ewa');
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const database = await db();
    await database.prepare('UPDATE characters SET system_points = 7').run();
    const migration = readFileSync('migrations/0010_fresh_start.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));

    const left = await database
      .prepare('SELECT (SELECT COUNT(*) FROM characters) AS characters, (SELECT COUNT(*) FROM activities) AS activities, (SELECT COUNT(*) FROM users) AS users')
      .first();
    assert.deepEqual(left, { characters: 0, activities: 0, users: 2 });
    assert.equal((await call('GET', '/api/character', { cookie })).data.error.code, 'no_character');
    // A new character starts with the introduction, and the name is free again.
    const again = await newCharacter(cookie, 'archer', 'Ewa');
    assert.equal(again.status, 201);
    assert.deepEqual(again.data.character.tutorial, []);
    assert.equal(again.data.character.systemPoints, 0);
  });

  test('players made before unique names keep them, and nobody new takes them', async () => {
    const others = [await signUp('inny'), await signUp('trzeci')];
    await newCharacter(cookie, 'warrior', 'Ola');
    await newCharacter(others[0], 'mage', 'Ewa');
    await newCharacter(others[1], 'archer', 'Iga');
    // The database as it was before migrations/0009: two players share a name.
    const database = await db();
    await database.batch([
      database.prepare('DROP INDEX characters_unique_name'),
      database.prepare('ALTER TABLE characters DROP COLUMN name_key'),
      database.prepare("UPDATE characters SET name = 'Łucja' WHERE name = 'Ola'"),
      database.prepare("UPDATE characters SET name = 'ŁUCJA' WHERE name = 'Ewa'"),
    ]);
    const migration = readFileSync('migrations/0009_unique_names.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));

    const { results } = await database.prepare('SELECT id, name, name_key FROM characters ORDER BY id').all();
    assert.deepEqual(results.map((row) => row.name_key), ['łucja', `łucja#${results[1].id}`, 'iga']);
    assert.equal((await call('GET', '/api/character', { cookie: others[0] })).data.character.name, 'ŁUCJA');
    const late = await signUp('czwarty');
    assert.equal((await newCharacter(late, 'cleric', 'łucja')).data.error.code, 'name_taken');
    assert.equal((await newCharacter(late, 'cleric', 'IGA')).data.error.code, 'name_taken');
    assert.equal((await newCharacter(late, 'cleric', 'Ola')).status, 201);
  });
});

describe('free points', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'archer');
    await (await db()).prepare('UPDATE characters SET level = 3, class_level = 2').run();
  });

  test('14 points per level can be spent, none come from the class level (3335 A)', async () => {
    const before = await call('GET', '/api/character', { cookie });
    assert.equal(before.data.character.freePoints, 14 * 2);
    const spent = await call('POST', '/api/character/points', { cookie, body: { points: { dexterity: 5, will: 1 } } });
    assert.equal(spent.status, 200);
    assert.equal(spent.data.character.freePoints, 22);
    const dexterity = spent.data.character.stats.find((stat) => stat.id === 'dexterity');
    assert.equal(dexterity.sources.character, 5);
  });

  test('cannot spend more than there is, or nonsense', async () => {
    const over = await call('POST', '/api/character/points', { cookie, body: { points: { strength: 29 } } });
    assert.equal(over.data.error.code, 'not_enough_points');
    for (const points of [{ luck: 1 }, { strength: -1 }, { strength: 1.5 }, {}, null]) {
      const result = await call('POST', '/api/character/points', { cookie, body: { points } });
      assert.equal(result.data.error.code, 'invalid_points', JSON.stringify(points));
    }
  });

  test('the points chosen show what they would add, each stat on its own, and nothing is given (#533)', async () => {
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    const preview = await call('POST', '/api/character/points/preview', { cookie, body: { points: { vitality: 6, dexterity: 4, will: 0 } } });
    assert.equal(preview.status, 200);
    const { gains } = preview.data;
    assert.deepEqual(Object.keys(gains).sort(), ['dexterity', 'vitality']);
    // As much more HP as the Witalność gives once the points are given.
    const spent = (await call('POST', '/api/character/points', { cookie, body: { points: { vitality: 6 } } })).data.character;
    const vitality = (character) => character.stats.find((stat) => stat.id === 'vitality').gives.maxHp;
    assert.ok(gains.vitality.maxHp > 0);
    assert.ok(Math.abs(gains.vitality.maxHp - (vitality(spent) - vitality(before))) < 1e-6);
    assert.equal(spent.freePoints, before.freePoints - 6);
    // Not more than the free points, nor nonsense.
    assert.equal((await call('POST', '/api/character/points/preview', { cookie, body: { points: { strength: 23 } } })).data.error.code, 'not_enough_points');
    for (const points of [{ luck: 1 }, { strength: -1 }, null]) {
      assert.equal((await call('POST', '/api/character/points/preview', { cookie, body: { points } })).data.error.code, 'invalid_points');
    }
  });

  test('"Rozdaj według klasy" spends everything and reset is free up to level 20', async () => {
    const auto = await call('POST', '/api/character/points/auto', { cookie });
    assert.equal(auto.data.character.freePoints, 0);
    assert.equal(auto.data.character.canResetPoints, true);
    const reset = await call('POST', '/api/character/points/reset', { cookie });
    assert.equal(reset.data.character.freePoints, 28);
    await (await db()).prepare('UPDATE characters SET level = 21').run();
    const locked = await call('POST', '/api/character/points/reset', { cookie });
    assert.equal(locked.status, 403);
  });
});

describe('equipment', () => {
  let cookie;
  let bagItemId;
  let swordId;
  let mailId;
  const addItem = async (item) => {
    const result = await (await db())
      .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters')
      .bind(JSON.stringify(item))
      .run();
    return result.meta.last_row_id;
  };
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
    swordId = await addItem({ base: 'sword', slot: 'weapon', level: 1, rarity: 'common', affixes: [], damage: { min: 7, max: 10 } });
    mailId = await addItem({ base: 'chainmail', slot: 'chest', level: 1, rarity: 'common', affixes: [], armor: 15 });
    bagItemId = await addItem({ base: 'axe', slot: 'weapon', level: 2, rarity: 'rare', affixes: [{ id: 'bear', kind: 'prefix', stat: 'strength', value: 3 }], damage: { min: 8, max: 14 } });
  });

  test('wearing an item puts the previous one in the bag', async () => {
    await call('POST', `/api/items/${swordId}/equip`, { cookie });
    const { data } = await call('POST', `/api/items/${bagItemId}/equip`, { cookie });
    assert.equal(data.character.equipment.weapon.name, 'Niedźwiedzi Topór');
    assert.equal(data.character.equipment.weapon.rarityName, 'rzadki');
    assert.deepEqual(data.character.bag.map((item) => item.name), ['Kolczuga', 'Miecz']);
    const strength = data.character.stats.find((stat) => stat.id === 'strength');
    assert.equal(strength.sources.equipment, 3);
  });

  test('taking off and throwing away', async () => {
    const worn = (await call('POST', `/api/items/${mailId}/equip`, { cookie })).data.character.equipment.chest;
    const off = await call('POST', `/api/items/${worn.id}/unequip`, { cookie });
    assert.equal(off.data.character.equipment.chest, null);
    assert.equal((await call('POST', `/api/items/${worn.id}/discard`, { cookie })).status, 200);
    await call('POST', `/api/items/${swordId}/equip`, { cookie });
    assert.equal((await call('POST', `/api/items/${swordId}/discard`, { cookie })).data.error.code, 'equipped');
    assert.equal((await call('POST', '/api/items/99999/equip', { cookie })).status, 404);
  });

  test('a preview shows what wearing an item changes', async () => {
    const { data } = await call('GET', `/api/items/${mailId}/preview`, { cookie });
    assert.equal(data.equipped, false);
    assert.ok(data.after.reduction > data.now.reduction);
    assert.equal(data.after.damage, data.now.damage);
    const weapon = (await call('GET', `/api/items/${bagItemId}/preview`, { cookie })).data;
    assert.ok(weapon.after.damageAverage > weapon.now.damageAverage);
    // Each change as the game shows it, and the verdict on them all.
    assert.ok(data.changes.reduction > 0);
    assert.equal(data.changes.damage, undefined);
    assert.ok(['better', 'mixed'].includes(data.verdict));
    // The bag marks every item the class can wear, with its lines.
    const bag = (await call('GET', '/api/character', { cookie })).data.character.bag;
    const mail = bag.find((item) => item.id === mailId);
    assert.ok(['better', 'mixed'].includes(mail.verdict));
    assert.ok(mail.lines.some((line) => line.id === 'armor' && line.value > 0));
  });

  test('a weapon or armour of another class cannot be worn, and gloves fit anyone', async () => {
    const staffId = await addItem({ base: 'staff', slot: 'weapon', level: 1, rarity: 'common', element: 'fire', affixes: [], damage: { min: 6, max: 9 } });
    const robeId = await addItem({ base: 'robe', slot: 'chest', level: 1, rarity: 'common', affixes: [], armor: 8 });
    const glovesId = await addItem({ base: 'gloves', slot: 'hands', level: 1, rarity: 'common', affixes: [], armor: 5 });
    for (const id of [staffId, robeId]) {
      const { status, data } = await call('POST', `/api/items/${id}/equip`, { cookie });
      assert.equal(status, 403);
      assert.equal(data.error.code, 'wrong_class');
    }
    const bag = (await call('GET', '/api/character', { cookie })).data.character.bag;
    assert.deepEqual(bag.find((item) => item.id === staffId).classNames, ['Mag']);
    assert.deepEqual(bag.find((item) => item.id === robeId).classNames, ['Mag']);
    assert.deepEqual(bag.find((item) => item.id === mailId).classNames, ['Wojownik']);
    assert.equal(bag.find((item) => item.id === glovesId).classIds, null);
    assert.equal((await call('POST', `/api/items/${glovesId}/equip`, { cookie })).status, 200);
  });

  test('a later talisman waits for its class level, the first fits from the start', async () => {
    const stoneId = await addItem({ base: 'holed-stone', slot: 'talisman', level: 1, rarity: 'common', affixes: [], implicit: { stat: 'vitality', value: 2 } });
    const charmId = await addItem({ base: 'talisman', slot: 'talisman', level: 1, rarity: 'common', affixes: [], implicit: { stat: 'vitality', value: 1 } });
    const early = await call('POST', `/api/items/${stoneId}/equip`, { cookie });
    assert.equal(early.status, 403);
    assert.equal(early.data.error.code, 'class_level');
    assert.equal(early.data.error.message, 'Ten przedmiot założysz od poziomu klasy 10.');
    const bag = (await call('GET', '/api/character', { cookie })).data.character.bag;
    assert.equal(bag.find((item) => item.id === stoneId).classLevel, 10);
    assert.equal(bag.find((item) => item.id === stoneId).name, 'Otoczak');
    assert.equal(bag.find((item) => item.id === charmId).classLevel, null);
    assert.equal((await call('POST', `/api/items/${charmId}/equip`, { cookie })).status, 200);
    await (await db()).prepare('UPDATE characters SET class_level = 10').run();
    assert.equal((await call('POST', `/api/items/${stoneId}/equip`, { cookie })).data.character.equipment.talisman.name, 'Otoczak');
  });

  test('with armour bound to classes, what a character wore against its class goes back to the bag', async () => {
    const other = await signUp('lucznik');
    await newCharacter(other, 'archer', 'Iga');
    const database = await db();
    const archer = await database.prepare("SELECT id FROM characters WHERE class_id = 'archer'").first();
    const wear = async (characterId, base, slot) =>
      database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)')
        .bind(characterId, slot, JSON.stringify({ base, slot, level: 1, rarity: 'common', affixes: [], armor: 6 }))
        .run();
    // As before migrations/0012: an archer in a robe and a helmet, with a
    // hood in the bag and gloves on; the warrior in its own chainmail.
    await wear(archer.id, 'robe', 'chest');
    await wear(archer.id, 'helmet', 'head');
    await wear(archer.id, 'gloves', 'hands');
    await call('POST', `/api/items/${mailId}/equip`, { cookie });
    const migration = readFileSync('migrations/0012_class_armour.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));

    const archerView = (await call('GET', '/api/character', { cookie: other })).data.character;
    assert.equal(archerView.equipment.chest, null);
    assert.equal(archerView.equipment.head, null);
    assert.equal(archerView.equipment.hands.name, 'Rękawice');
    assert.deepEqual(archerView.bag.map((item) => item.name).sort(), ['Hełm', 'Szata']);
    const warriorView = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(warriorView.equipment.chest.name, 'Kolczuga');
  });

  test('the cleric now wears what the mage wears: its helmet and chainmail go back to the bag', async () => {
    const other = await signUp('kleryk');
    await newCharacter(other, 'cleric', 'Jagna');
    const database = await db();
    const cleric = await database.prepare("SELECT id FROM characters WHERE class_id = 'cleric'").first();
    const wear = async (base, slot) =>
      database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)')
        .bind(cleric.id, slot, JSON.stringify({ base, slot, level: 1, rarity: 'common', affixes: [], armor: 6 }))
        .run();
    // As before migrations/0013: a cleric in chainmail and a helmet, with
    // gloves on; the warrior in its own chainmail.
    await wear('chainmail', 'chest');
    await wear('helmet', 'head');
    await wear('gloves', 'hands');
    await call('POST', `/api/items/${mailId}/equip`, { cookie });
    const migration = readFileSync('migrations/0013_cleric_armour.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));

    const clericView = (await call('GET', '/api/character', { cookie: other })).data.character;
    assert.equal(clericView.equipment.chest, null);
    assert.equal(clericView.equipment.head, null);
    assert.equal(clericView.equipment.hands.name, 'Rękawice');
    assert.deepEqual(clericView.bag.map((item) => item.name).sort(), ['Hełm', 'Kolczuga']);
    const warriorView = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(warriorView.equipment.chest.name, 'Kolczuga');
  });

  test("with a set of its own, the cleric's hood and robe become a Kapuza and a Komża", async () => {
    const database = await db();
    const characterOf = async (login, classId, name) => {
      const owner = await signUp(login);
      await newCharacter(owner, classId, name);
      return { owner, id: (await database.prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id };
    };
    const cleric = await characterOf('kleryk', 'cleric', 'Jagna');
    const mage = await characterOf('mag', 'mage', 'Wanda');
    const give = async (characterId, base, slot, worn, affixes = []) =>
      database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)')
        .bind(characterId, worn ? slot : null, JSON.stringify({ base, slot, level: 1, rarity: affixes.length ? 'rare' : 'common', affixes, armor: 4 }))
        .run();
    // As before migrations/0014: a cleric in an owl hood and a robe, with
    // another robe in the bag; the mage in its own robe.
    await give(cleric.id, 'hood', 'head', true, [{ id: 'owl', kind: 'prefix', stat: 'wisdom', value: 2 }]);
    await give(cleric.id, 'robe', 'chest', true);
    await give(cleric.id, 'robe', 'chest', false);
    await give(mage.id, 'robe', 'chest', true);
    const migration = readFileSync('migrations/0014_cleric_set.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));

    const clericView = (await call('GET', '/api/character', { cookie: cleric.owner })).data.character;
    assert.equal(clericView.equipment.head.name, 'Puszczykowa Kapuza');
    assert.equal(clericView.equipment.chest.name, 'Komża');
    assert.deepEqual(clericView.equipment.chest.classNames, ['Kleryk']);
    assert.deepEqual(clericView.bag.map((item) => item.name), ['Komża']);
    const mageView = (await call('GET', '/api/character', { cookie: mage.owner })).data.character;
    assert.equal(mageView.equipment.chest.name, 'Szata');
  });

  test('the scrapper buys bag items up to the chosen rarity', async () => {
    await call('POST', `/api/items/${swordId}/equip`, { cookie });
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    // The worn sword stays; the common mail goes, the rare axe stays.
    const commons = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'common' } });
    assert.equal(commons.status, 200);
    assert.deepEqual(commons.data.sold, { count: 1, gold: 1 });
    assert.equal(commons.data.character.gold, before.gold + 1);
    assert.deepEqual(commons.data.character.bag.map((item) => item.name), ['Niedźwiedzi Topór']);
    assert.equal(commons.data.character.equipment.weapon.name, 'Miecz');

    const rares = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'rare' } });
    assert.deepEqual(rares.data.sold, { count: 1, gold: 4 });
    assert.deepEqual(rares.data.character.bag, []);
    const nothing = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'divine' } });
    assert.deepEqual(nothing.data.sold, { count: 0, gold: 0 });
    assert.equal(nothing.data.character.gold, before.gold + 5);
    assert.equal((await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'tin' } })).status, 400);
  });

  test("another player's items are out of reach", async () => {
    const other = await signUp('inny');
    await newCharacter(other, 'mage', 'Obcy');
    assert.equal((await call('POST', `/api/items/${bagItemId}/equip`, { cookie: other })).status, 404);
  });
});
