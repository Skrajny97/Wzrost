// Character, items, hunts and reports through the API.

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
    assert.deepEqual(data.classes.filter((cls) => cls.start === 'gentle').map((cls) => cls.name), ['Wojownik', 'Kleryk']);
    // The top bar shows the class by a short name.
    assert.deepEqual(data.classes.map((cls) => cls.short), ['Woj', 'Łuc', 'Mag', 'Kle', 'Cień']);
    assert.deepEqual(data.classes.filter((cls) => cls.start === 'hard').map((cls) => cls.name), ['Mag']);
    assert.deepEqual(data.durations, { min: 1, step: 5, max: 240 });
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
  // (pvp-arena.test.js).
  test("names the Osada's places for the computer's menu", async () => {
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.settlementPlaces, content.settlement.places.filter((place) => !place.feature).map(({ id, name }) => ({ id, name })));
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
    const vitality = character.stats.find((stat) => stat.id === 'vitality');
    assert.equal(vitality.gives.maxHp, 5 * vitality.total);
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

  test('8 points per level and 2 per class level can be spent', async () => {
    const before = await call('GET', '/api/character', { cookie });
    assert.equal(before.data.character.freePoints, 8 * 2 + 2 * 1);
    const spent = await call('POST', '/api/character/points', { cookie, body: { points: { dexterity: 5, will: 1 } } });
    assert.equal(spent.status, 200);
    assert.equal(spent.data.character.freePoints, 12);
    const dexterity = spent.data.character.stats.find((stat) => stat.id === 'dexterity');
    assert.equal(dexterity.sources.character, 5);
  });

  test('cannot spend more than there is, or nonsense', async () => {
    const over = await call('POST', '/api/character/points', { cookie, body: { points: { strength: 19 } } });
    assert.equal(over.data.error.code, 'not_enough_points');
    for (const points of [{ luck: 1 }, { strength: -1 }, { strength: 1.5 }, {}, null]) {
      const result = await call('POST', '/api/character/points', { cookie, body: { points } });
      assert.equal(result.data.error.code, 'invalid_points', JSON.stringify(points));
    }
  });

  test('"Rozdaj według klasy" spends everything and reset is free up to level 20', async () => {
    const auto = await call('POST', '/api/character/points/auto', { cookie });
    assert.equal(auto.data.character.freePoints, 0);
    assert.equal(auto.data.character.canResetPoints, true);
    const reset = await call('POST', '/api/character/points/reset', { cookie });
    assert.equal(reset.data.character.freePoints, 18);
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

describe('hunts and reports', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'cleric');
  });

  test('options show a threat level for every open inner region and duration', async () => {
    // Without a choice: the inner region of each region that fits the level, if it is open.
    const { status, data } = await call('GET', '/api/hunts/options', { cookie });
    assert.equal(status, 200);
    assert.deepEqual(data.areas.map((area) => area.id), ['windfalls-edge']);
    const steps = Object.keys(data.areas[0].threat);
    assert.equal(steps.length, 49);
    assert.deepEqual([steps[0], steps[1], steps[2], steps.at(-1)], ['1', '5', '10', '240']);
    assert.equal(data.areas[0].threat['5'], 'low');

    const one = await call('GET', '/api/hunts/options?area=windfalls-edge', { cookie });
    assert.deepEqual(one.data.areas.map((area) => area.id), ['windfalls-edge']);
    assert.deepEqual(one.data.areas[0].threat, data.areas[0].threat);
    assert.equal((await call('GET', '/api/hunts/options?area=moon', { cookie })).status, 400);
    const locked = await call('GET', '/api/hunts/options?area=boar-thicket', { cookie });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'area_locked');

    // The class level opens places above the character's level too.
    await (await db()).prepare('UPDATE characters SET class_level = 20').run();
    const far = await call('GET', '/api/hunts/options?area=boar-thicket', { cookie });
    assert.equal(far.data.areas[0].threat['1'], 'very-high');
  });

  test('inner regions open with the class level, lower ones stay open', async () => {
    const locked = await call('POST', '/api/hunts', { cookie, body: { areaId: 'fox-ravines', minutes: 5 } });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'area_locked');
    assert.equal(locked.data.error.message, 'To miejsce odblokujesz na poziomie klasy 5.');
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'mossy-boulders', minutes: 5 } })).status, 403);

    // A level 20 character with class level 22 may go to the first place of all.
    await (await db()).prepare('UPDATE characters SET level = 20, class_level = 22').run();
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'mossy-boulders', minutes: 5 } })).status, 403);
    const easy = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.equal(easy.status, 201);
    assert.equal(easy.data.character.activity.areaId, 'windfalls-edge');
  });

  test('a hunt runs on server time and pays out once, after it ends', async () => {
    const start = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    assert.equal(start.status, 201);
    const activity = start.data.character.activity;
    assert.deepEqual([activity.areaName, activity.regionName], ['Skraj Wiatrołomów', 'Wiatrołomy']);
    assert.equal(activity.endsAt - activity.startedAt, 30 * 60000);
    assert.equal(activity.finished, false);

    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } })).data.error.code, 'busy');
    assert.equal((await call('POST', '/api/character/points/auto', { cookie })).data.error.code, 'busy');
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.error.code, 'not_finished');

    await finishHunt();
    const [first, second] = await Promise.all([
      call('POST', '/api/hunts/claim', { cookie }),
      call('POST', '/api/hunts/claim', { cookie }),
    ]);
    const claims = [first, second].sort((a, b) => a.status - b.status);
    assert.equal(claims[0].status, 200);
    assert.equal(claims[1].status, 409);
    // The one that loses the race finds the report claimed, the exploration
    // gone, or the character changed under it (a 409 each way, no payout).
    assert.ok(['already_claimed', 'no_activity', 'character_changed'].includes(claims[1].data.error.code), claims[1].data.error.code);

    const { report, character } = claims[0].data;
    assert.deepEqual([report.areaId, report.areaName, report.regionName], ['windfalls-edge', 'Skraj Wiatrołomów', 'Wiatrołomy']);
    assert.ok(['success', 'escaped'].includes(report.result));
    assert.ok(report.summary.xp > 0);
    assert.equal(report.summary.classXp, report.summary.xp);
    assert.ok(report.fights[report.keyFight.index].events.length > 0);
    assert.ok(report.fights.every((fight) => fight.allies.length === 1 && fight.enemies.length >= 1));
    assert.equal(character.activity, null);
    assert.equal(character.gold, supply.gold + report.summary.gold);
    // Levels and class levels bring Time Points, on top of the narrator's.
    assert.equal(character.timePoints, content.balance.timePoints.start + report.summary.timePoints);
    // The first weapon goes straight into the empty slot, the rest into the bag.
    assert.ok(character.equipment.weapon);
    const worn = Object.values(character.equipment).filter(Boolean).length;
    assert.equal(character.bag.length + worn, report.items.length);
    assert.ok(report.system.some((line) => line.startsWith('Założono od razu: ')));
    assert.equal(character.level > 1 || character.xp === report.summary.xp, true);
    assert.equal(report.fights.length, report.summary.fights);

    const journal = await call('GET', '/api/reports', { cookie });
    assert.equal(journal.data.reports.length, 1);
    assert.equal(journal.data.reports[0].id, report.id);
    const again = await call('GET', `/api/reports/${report.id}`, { cookie });
    assert.deepEqual(again.data.report.summary, report.summary);
    assert.equal((await call('GET', '/api/reports/999999', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.error.code, 'no_activity');
  });

  test('the claim keeps only the 50 newest reports', async () => {
    const database = await db();
    await database
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 55)
         INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data)
         SELECT (SELECT id FROM characters), 'old:' || i, 'hunt', i, '{}', '{}' FROM n`,
      )
      .run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    await finishHunt();
    const { data } = await call('POST', '/api/hunts/claim', { cookie });
    const rows = await database.prepare('SELECT COUNT(*) AS count, MAX(id) AS newest, MIN(created_at) AS oldest FROM reports').first();
    assert.equal(rows.count, 50);
    assert.equal(rows.newest, data.report.id);
    // The 49 newest of the old ones stay: 7 to 55.
    assert.equal(rows.oldest, 7);
  });

  test('"Pomiń czas" in test mode ends the hunt at once, then the rest', async () => {
    assert.equal((await call('GET', '/api/me', { cookie })).data.user.testMode, true);
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const skipped = await call('POST', '/api/test/skip-time', { cookie });
    assert.equal(skipped.status, 200);
    const activity = skipped.data.character.activity;
    assert.equal(activity.finished, true);
    assert.equal(activity.endsAt - activity.startedAt, 30 * 60000);
    const claim = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claim.status, 200);
    assert.equal(claim.data.report.minutes, 30);

    // Without a hunt it fills HP.
    await (await db()).prepare('UPDATE characters SET hp = 1, hp_at = ?').bind(Date.now()).run();
    const rested = await call('POST', '/api/test/skip-time', { cookie });
    assert.equal(rested.data.character.hp, rested.data.character.maxHp);
  });

  test('without test mode "Pomiń czas" does not exist', async () => {
    await assert.rejects(skipTime({ env: { TEST_MODE: 'off' } }), (error) => error.status === 404);
  });

  test('hunts last up to 30 minutes at first; longer ones open at levels 25, 35 and 50', async () => {
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual([before.huntDurations[0], before.huntDurations[1], before.huntDurations.at(-1)], [1, 5, 30]);
    assert.deepEqual(before.huntNext, { level: 25, minutes: 60 });
    assert.deepEqual(before.features, []);
    const locked = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 35 } });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'duration_locked');
    assert.match(locked.data.error.message, /30 minut.*poziomie 25/);

    await (await db()).prepare('UPDATE characters SET level = 25').run();
    const after = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(after.huntDurations.at(-1), 60);
    assert.deepEqual(after.huntNext, { level: 35, minutes: 120 });
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 60 } })).status, 201);
  });

  test('a hunt can be called off early, without rewards', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const cancel = await call('POST', '/api/hunts/cancel', { cookie });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.data.character.activity, null);
    assert.equal(cancel.data.character.gold, supply.gold);
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).data.error.code, 'no_activity');
  });

  test('a faint loses everything the exploration brought, and costs XP (651 C)', async () => {
    const database = await db();
    // Not the very first exploration, which goes one way.
    await database.prepare('UPDATE characters SET level = 6, class_level = 6, xp = 100').run();
    await database.prepare("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) SELECT id, 'earlier', 'hunt', 0, '{}', '{}' FROM characters").run();
    const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'fox-ravines', minutes: 30 } });
    assert.equal(started.status, 201, JSON.stringify(started.data).slice(0, 300));
    // A seed whose exploration wins on the way and then faints, as the
    // claim will run it.
    const row = await database.prepare('SELECT * FROM characters').first();
    const activity = await database.prepare('SELECT * FROM activities').first();
    const options = JSON.parse(activity.options ?? '{}');
    const run = (seed, hp) =>
      simulateHunt(
        {
          character: engineCharacter(row),
          equipped: [],
          hp,
          name: row.name,
          areaId: 'fox-ravines',
          minutes: 30,
          seed,
          first: false,
          potions: options.potions ?? {},
          healBelow: options.healBelow,
          unknown: options.unknown ?? [],
          met: JSON.parse(row.met ?? '[]'),
        },
        content,
      );
    let found = null;
    for (let i = 0; i < 400 && !found; i++) {
      for (const share of [1, 0.6, 0.35]) {
        const hp = Math.max(1, Math.round(activity.hp_at_start * share));
        const hunt = run(`faint:${i}`, hp);
        if (hunt.result === 'fainted' && hunt.xp > 0 && hunt.gold > 0) {
          found = { seed: `faint:${i}`, hp, hunt };
          break;
        }
      }
    }
    assert.ok(found, 'a seed that wins on the way and then faints');
    await database.prepare('UPDATE activities SET seed = ?, hp_at_start = ?, ends_at = ?').bind(found.seed, found.hp, Date.now() - 1).run();
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    const { report, character } = claimed.data;
    assert.equal(report.result, 'fainted');
    assert.equal(report.fights.length, found.hunt.fights.length);
    assert.equal(report.summary.forfeit, content.texts.faintForfeit[0]);
    assert.deepEqual(
      [report.summary.xp, report.summary.classXp, report.summary.gold, report.summary.timePoints, report.summary.itemsFound, report.summary.bestFind],
      [0, 0, 0, 0, 0, null],
    );
    assert.deepEqual([report.items, report.summary.materials, report.summary.resources], [[], [], {}]);
    // Nothing of it reached the character: the gold, the camp's
    // resources, the materials, the bag and the Time Points are as before;
    // the penalty took its XP.
    assert.ok(report.summary.penalty > 0);
    assert.deepEqual([character.level, character.xp, character.classLevel], [6, 100 - report.summary.penalty, 6]);
    assert.equal(character.gold, supply.gold);
    assert.equal(character.timePoints, row.time_points);
    assert.equal(character.bag.length, 0);
    const after = await database.prepare('SELECT * FROM characters').first();
    assert.deepEqual([after.resources, after.materials, after.class_xp], [row.resources, row.materials, row.class_xp]);
    // The narrator's quests count neither its creatures nor its minutes.
    const quests = Object.values(JSON.parse(after.quests)).flatMap((period) => period.quests);
    assert.ok(quests.length > 0);
    assert.ok(quests.every((quest) => quest.progress === 0), JSON.stringify(quests.filter((quest) => quest.progress > 0)));
    // The Dziennik says so too.
    const journal = (await call('GET', '/api/reports', { cookie })).data.reports[0];
    assert.deepEqual([journal.forfeit, journal.xp, journal.gold, journal.penalty], [true, 0, 0, report.summary.penalty]);
  });

  test('an exploration can avoid the elite and the champion, or seek them, each with its own threat', async () => {
    const options = await call('GET', '/api/hunts/options?area=windfalls-edge', { cookie });
    const { threat, threatAvoiding, threatSeeking } = options.data.areas[0];
    assert.deepEqual(Object.keys(threatAvoiding), Object.keys(threat));
    assert.deepEqual(Object.keys(threatSeeking), Object.keys(threat));
    const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, avoidRare: 'tak' } });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.error.code, 'invalid_avoid');
    const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, avoidRare: true } });
    assert.equal(started.status, 201);
    assert.equal(started.data.character.activity.avoidRare, true);
    const row = await (await db()).prepare('SELECT avoid_rare FROM activities').first();
    assert.equal(row.avoid_rare, 1);
    await call('POST', '/api/test/skip-time', { cookie });
    const claim = await call('POST', '/api/hunts/claim', { cookie });
    assert.ok(claim.data.report.fights.every((fight) => !fight.elite && !fight.champion));
    // Seeking them instead ("Trop elity i czempiony"); not both at once.
    const both = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, avoidRare: true, seekRare: true } });
    assert.equal(both.status, 400);
    assert.equal(both.data.error.code, 'invalid_rare');
    const odd = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, seekRare: 1 } });
    assert.equal(odd.data.error.code, 'invalid_seek');
    const seeking = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, seekRare: true } });
    assert.equal(seeking.status, 201);
    assert.equal(seeking.data.character.activity.seekRare, true);
    assert.equal(seeking.data.character.activity.avoidRare, false);
    assert.equal((await (await db()).prepare('SELECT seek_rare FROM activities').first()).seek_rare, 1);
    await call('POST', '/api/test/skip-time', { cookie });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    // Without the choice the exploration goes as before.
    const plain = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    assert.equal(plain.data.character.activity.avoidRare, false);
    assert.equal(plain.data.character.activity.seekRare, false);
  });

  test('an exploration can track the creatures of the quests', async () => {
    const quest = (target, progress = 0) => ({ kind: 'kill', target, count: 2, progress, reward: { kind: 'gold', amount: 5 }, claimed: false });
    const stored = JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
    // A class that opens Lisie Jary, so a quest for foxes stays as it is.
    await (await db()).prepare('UPDATE characters SET class_level = 6').run();
    stored.daily.quests = [quest('badger'), quest('wolf', 2), quest('fox')];
    stored.weekly.quests = [];
    await (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(stored)).run();
    const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackQuests: 'tak' } });
    assert.equal(wrong.data.error.code, 'invalid_track');
    // Only the badger: the wolves are beaten already and no fox lives on the edge.
    const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackQuests: true } });
    assert.equal(started.status, 201);
    assert.equal(started.data.character.activity.tracksQuests, true);
    assert.equal((await (await db()).prepare('SELECT tracked FROM activities').first()).tracked, '["badger"]');
    await call('POST', '/api/test/skip-time', { cookie });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    // With no quest creature living there, nothing is tracked.
    stored.daily.quests = [quest('fox')];
    await (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(stored)).run();
    const none = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackQuests: true } });
    assert.equal(none.data.character.activity.tracksQuests, false);
    assert.equal((await (await db()).prepare('SELECT tracked FROM activities').first()).tracked, null);
  });

  test('an exploration can track the creatures not met yet', async () => {
    const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackUnknown: 'tak' } });
    assert.equal(wrong.data.error.code, 'invalid_track_unknown');
    await (await db()).prepare(`UPDATE characters SET met = '["badger","wolf"]'`).run();
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, trackUnknown: true } })).status, 201);
    const { unknown } = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    assert.deepEqual(unknown, unknownCreatures(content.areasById['windfalls-edge'], ['badger', 'wolf']));
    assert.ok(unknown.length > 0 && !unknown.includes('badger'));
    await call('POST', '/api/test/skip-time', { cookie });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
  });

  test('checks the place and the duration', async () => {
    const place = await call('POST', '/api/hunts', { cookie, body: { areaId: 'moon', minutes: 60 } });
    assert.equal(place.data.error.code, 'invalid_area');
    // Only steps of the slider: 5, 10, 15… up to 4 hours.
    for (const minutes of [7, 0, 245, '30']) {
      const wrong = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes } });
      assert.equal(wrong.data.error.code, 'invalid_duration');
    }
  });

  test('an exploration from before inner regions finishes in the inner region for the level', async () => {
    // "Wyrusz ponownie" from an old report sends the whole region.
    const start = await call('POST', '/api/hunts', { cookie, body: { regionId: 'windfalls', minutes: 5 } });
    assert.equal(start.data.character.activity.areaId, 'windfalls-edge');
    // The previous version stored the whole region with the activity.
    await (await db()).prepare("UPDATE activities SET region_id = 'windfalls'").run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.activity.areaName, 'Skraj Wiatrołomów');
    await finishHunt();
    const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(report.areaId, 'windfalls-edge');
  });

  test('HP lost on a hunt comes back with time', async () => {
    await (await db()).prepare('UPDATE characters SET hp = 1, hp_at = ?').bind(Date.now()).run();
    const wounded = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(wounded.hp, 1);
    assert.ok(wounded.regen.perMinute > 0);
    await (await db()).prepare('UPDATE characters SET hp_at = ?').bind(Date.now() - 600000).run();
    const rested = (await call('GET', '/api/character', { cookie })).data.character;
    assert.ok(rested.hp > 1 + 9 * wounded.regen.perMinute);
  });
});

describe('camp', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const build = (buildingId) => call('POST', '/api/camp/build', { cookie, body: { buildingId } });
  const finishBuilding = async () => (await db()).prepare('UPDATE buildings SET ends_at = ?').bind(Date.now() - 1).run();
  // Gold and resources for building, as if gathered on explorations.
  const stock = async (gold, resources) =>
    (await db()).prepare('UPDATE characters SET gold = ?, resources = ?').bind(gold, JSON.stringify(resources)).run();
  // Items straight into the bag, as if found earlier.
  async function fillBag(count, { baseId = 'helmet', rarityId = 'common', level = 3 } = {}) {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const rng = createRng('bag');
    for (let i = 0; i < count; i++) {
      const item = generateItem({ baseId, level, rarityId }, rng, content);
      await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(id, JSON.stringify(item), i).run();
    }
  }

  test("starts with nine buildings at level 0, the abandoned camp's supply and a bag of 30", async () => {
    const start = await character();
    assert.deepEqual(
      start.camp.buildings.map((building) => [building.id, building.level]),
      [['sawmill', 0], ['quarry', 0], ['mine', 0], ['midas-lake', 0], ['campfire', 0], ['loot-shed', 0], ['scrap-bench', 0], ['anvil', 0], ['craft-table', 0]],
    );
    assert.equal(start.camp.construction, null);
    // The Kwatery belong to the Osada: without it they are not in the camp.
    assert.equal((await build('quarters')).data.error.code, 'invalid_building');
    const campfire = start.camp.buildings.find((building) => building.id === 'campfire');
    assert.deepEqual(campfire.next, { level: 1, effect: 'Odpoczynek między wyprawami szybszy o 10%', minutes: 1, cost: { gold: 5, wood: 3 } });
    assert.equal(campfire.production, null);
    assert.deepEqual(start.resources, { wood: 15, stone: 3, 'iron-ore': 0 });
    assert.equal(start.gold, 15);
    assert.equal(start.systemPoints, 0);
    assert.equal(start.bagCapacity, 30);
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.resources.map((resource) => resource.name), ['Drewno', 'Kamień', 'Ruda żelaza']);
    assert.deepEqual(
      data.buildings.map((building) => building.name),
      ['Tartak', 'Kamieniołom', 'Kopalnia', 'Staw Midasa', 'Ognisko', 'Magazyn', 'Skup złomu', 'Kowadło', 'Stół rozbiórki'],
    );
  });

  test('the camp grows for gold alone, slowly, one level at a time up to 10, and then builds faster', async () => {
    const start = (await character()).camp.level;
    assert.deepEqual([start.id, start.name, start.level, start.maxLevel, start.effect], ['camp', 'Obóz', 1, 10, 'Budowy w zwykłym tempie']);
    assert.deepEqual(start.next, { level: 2, effect: 'Budowy szybsze o 10%', minutes: 240, cost: { gold: 500 } });
    assert.equal(start.evolution, null);
    // Gold alone: wood or stone do not help.
    await stock(499, { wood: 999, stone: 999, 'iron-ore': 999 });
    assert.equal((await build('camp')).data.error.code, 'not_enough');
    await stock(520, {});
    const started = await build('camp');
    assert.equal(started.status, 201);
    const running = started.data.character.camp.construction;
    assert.deepEqual([running.buildingId, running.name, running.level, running.endsAt - running.startedAt], ['camp', 'Obóz', 2, 4 * 3600000]);
    assert.equal(started.data.character.gold, 20);
    // It is a build like a building's: the Ognisko now waits for its end.
    await stock(100, { wood: 20 });
    const queued = await build('campfire');
    assert.equal(queued.status, 201);
    assert.deepEqual(queued.data.character.camp.queue.map((entry) => [entry.buildingId, entry.level, entry.startsAt]), [['campfire', 1, running.endsAt]]);
    await (await db()).prepare("UPDATE characters SET build_queue = '[]'").run();
    await finishBuilding();
    const grown = await character();
    assert.deepEqual([grown.camp.level.level, grown.camp.level.effect, grown.camp.level.next.cost], [2, 'Budowy szybsze o 10%', { gold: 1000 }]);
    // The buildings build 10% faster: the crafting table's 10 minutes to level 2 take 9.
    const table = (view) => view.camp.buildings.find((building) => building.id === 'craft-table');
    await (await db()).prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters").run();
    assert.equal(table(await character()).next.minutes, 9);
    // The highest level leaves only the Warownia to come.
    await (await db()).prepare("UPDATE buildings SET level = 10 WHERE building_id = 'camp'").run();
    const top = (await character()).camp.level;
    assert.deepEqual([top.level, top.next, top.effect], [10, null, 'Budowy szybsze o 90%']);
    assert.match(top.evolution, /Warownią/);
    // The Kamień węgielny Warowni counts the buildings at their highest level
    // and the camp's level; with all of them full it says the camp is ready.
    const waiting = (await character()).camp.cornerstone;
    assert.equal(waiting.name, 'Kamień węgielny Warowni');
    assert.deepEqual(waiting.rows.map((row) => [row.done, row.of]), [[0, 9], [10, 10]]);
    assert.equal(waiting.ready, null);
    const ids = ['sawmill', 'quarry', 'mine', 'midas-lake', 'campfire', 'loot-shed', 'scrap-bench', 'anvil', 'craft-table'];
    await (await db()).prepare("DELETE FROM buildings WHERE building_id != 'camp'").run();
    for (const id of ids) await (await db()).prepare('INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, ?, 10, 0, 1 FROM characters').bind(id).run();
    const ready = (await character()).camp.cornerstone;
    assert.deepEqual(ready.rows.map((row) => row.done), [9, 10]);
    assert.match(ready.ready, /Warownię/);
    await stock(10 ** 9, {});
    assert.equal((await build('camp')).data.error.code, 'max_level');
  });

  test('the strong inner regions say to go there with two companions (438.2 A)', async () => {
    const { data } = await call('GET', '/api/content');
    const areas = data.regions.flatMap((region) => region.areas);
    const advice = (id) => areas.find((area) => area.id === id).companionsAdvice ?? null;
    assert.equal(advice('drowned-forest'), null);
    assert.match(advice('willow-isles'), /dwoma towarzyszami/);
    assert.match(advice('old-diggings'), /dwoma towarzyszami/);
  });

  test('a building is paid in gold and resources and takes time', async () => {
    await stock(0, {});
    assert.equal((await build('campfire')).data.error.code, 'not_enough');
    assert.equal((await build('tower')).data.error.code, 'invalid_building');
    await stock(100, { wood: 20, stone: 5 });
    const before = await character();

    const started = await build('campfire');
    assert.equal(started.status, 201);
    const running = started.data.character.camp.construction;
    assert.deepEqual([running.buildingId, running.name, running.level, running.endsAt - running.startedAt], ['campfire', 'Ognisko', 1, 60000]);
    assert.equal(started.data.character.gold, 95);
    assert.deepEqual(started.data.character.resources, { wood: 17, stone: 5, 'iron-ore': 0 });
    // Until the end the building keeps its old level.
    const campfire = (view) => view.camp.buildings.find((building) => building.id === 'campfire');
    assert.equal(campfire(started.data.character).level, 0);

    await finishBuilding();
    const done = await character();
    assert.equal(done.camp.construction, null);
    assert.equal(campfire(done).level, 1);
    assert.equal(campfire(done).effect, 'Odpoczynek między wyprawami szybszy o 10%');
    // Ognisko: resting 10% faster from the end of the upgrade on, which came
    // after the HP saved at its start.
    assert.equal(done.regen.perMinute, before.regen.perMinute);
    assert.ok(Math.abs(done.regen.change.perMinute / before.regen.perMinute - 1.1) < 1e-6);

    // Level 2 takes more gold and wood, and stone too.
    const second = await build('campfire');
    assert.equal(second.status, 201);
    assert.equal(second.data.character.gold, 85);
    assert.deepEqual(second.data.character.resources, { wood: 12, stone: 2, 'iron-ore': 0 });
    assert.equal(second.data.character.camp.construction.endsAt - second.data.character.camp.construction.startedAt, 2 * 60000);
  });

  // Time passes for the camp: the builds, their stores and the queue move back.
  async function travel(ms) {
    const database = await db();
    await database
      .prepare('UPDATE buildings SET started_at = started_at - ?, ends_at = ends_at - ?, collected_at = collected_at - ?')
      .bind(ms, ms, ms)
      .run();
    const { build_queue: queue } = await database.prepare('SELECT build_queue FROM characters').first();
    const moved = JSON.parse(queue).map((entry) => ({ ...entry, startsAt: entry.startsAt - ms, endsAt: entry.endsAt - ms }));
    await database.prepare('UPDATE characters SET build_queue = ?').bind(JSON.stringify(moved)).run();
  }
  const find = (view, id) => view.camp.buildings.find((building) => building.id === id);

  test('up to three builds at once: the others wait in the queue, paid at once, and start one after another', async () => {
    await stock(1000, { wood: 200, stone: 100, 'iron-ore': 50 });
    const first = await build('sawmill');
    const running = first.data.character.camp.construction;
    assert.equal((await build('quarry')).status, 201);
    const third = await build('sawmill');
    assert.equal(third.status, 201);
    const { camp } = third.data.character;
    assert.deepEqual(camp.queue.map((entry) => [entry.buildingId, entry.name, entry.level]), [['quarry', 'Kamieniołom', 1], ['sawmill', 'Tartak', 2]]);
    assert.equal(camp.queue[0].startsAt, running.endsAt);
    assert.equal(camp.queue[1].startsAt, camp.queue[0].endsAt);
    assert.deepEqual([camp.underWay, camp.queueSize], [3, 3]);
    // Each was paid when it was queued: the Tartak twice and the Kamieniołom once.
    assert.equal(third.data.character.gold, 1000 - 8 - 8 - 16);
    assert.deepEqual(third.data.character.resources, { wood: 200 - 4 - 5 - 7, stone: 100 - 4 - 5, 'iron-ore': 50 });
    // The Tartak's next level comes after the queue.
    assert.deepEqual([find(third.data.character, 'sawmill').next.level, find(third.data.character, 'sawmill').queued], [3, [2]]);
    // A fourth build does not fit, and a waiting one cannot be paid twice.
    const fourth = await build('mine');
    assert.equal(fourth.data.error.code, 'queue_full');
    assert.equal((await character()).gold, 968);

    // The build under way skipped ("Pomiń czas"): the next one starts at once.
    const skipped = (await call('POST', '/api/test/skip-build', { cookie })).data.character;
    assert.equal(skipped.camp.construction.buildingId, 'quarry');
    assert.deepEqual(skipped.camp.queue.map((entry) => [entry.buildingId, entry.level]), [['sawmill', 2]]);
    assert.equal(skipped.camp.queue[0].startsAt, skipped.camp.construction.endsAt);
    assert.equal(find(skipped, 'sawmill').level, 1);
    // There is room again.
    assert.equal((await build('mine')).status, 201);

    // Hours later everything has started and ended by itself.
    await travel(3 * 3600000);
    const later = await character();
    assert.equal(later.camp.construction, null);
    assert.deepEqual(later.camp.queue, []);
    assert.deepEqual(['sawmill', 'quarry', 'mine'].map((id) => find(later, id).level), [2, 1, 1]);
  });

  test('a waiting build starts at its own time: the store made until then goes to the resources', async () => {
    await stock(3000, { wood: 100, stone: 50 });
    for (const id of ['craft-table', 'sawmill']) {
      await build(id);
      await call('POST', '/api/test/skip-build', { cookie });
    }
    // The Tartak works while the camp grows for 4 hours, then its upgrade starts.
    assert.equal((await build('camp')).status, 201);
    await build('sawmill');
    const queued = (await build('craft-table')).data.character;
    const [upgrade, table] = queued.camp.queue;
    assert.deepEqual([upgrade.buildingId, upgrade.level, upgrade.startsAt], ['sawmill', 2, queued.camp.construction.endsAt]);
    // They build in the camp the growth leaves behind: the table's 10 minutes take 9.
    assert.deepEqual([table.buildingId, table.level, table.endsAt - table.startsAt], ['craft-table', 2, 9 * 60000]);
    const wood = queued.resources.wood;
    await travel(4 * 3600000 + 30 * 60000);
    const later = await character();
    assert.equal(later.camp.level.level, 2);
    assert.equal(later.camp.construction?.buildingId ?? null, null);
    // Its store was full (2 hours, 12 wood) when the upgrade started, and went to the resources.
    assert.equal(later.resources.wood, wood + 12);
    assert.deepEqual([find(later, 'sawmill').level, find(later, 'craft-table').level], [2, 2]);
  });

  test('"Anuluj" gives a waiting build its whole cost back, with the higher levels that need it', async () => {
    await stock(1000, { wood: 200, stone: 100, 'iron-ore': 50 });
    const cost = (id, level) => upgradeCost(content.buildingsById[id], level);
    await build('sawmill');
    await build('sawmill');
    const before = (await build('quarry')).data.character;
    const [sawmill, quarry] = before.camp.queue;
    assert.deepEqual([sawmill.cost, quarry.cost], [cost('sawmill', 2), cost('quarry', 1)]);
    // The Tartak's level 2 called off: what it cost comes back, and the
    // Kamieniołom moves up to start as the build under way ends.
    const cancelled = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 2 } });
    assert.equal(cancelled.status, 200);
    assert.deepEqual(cancelled.data.refund, cost('sawmill', 2));
    const after = cancelled.data.character;
    assert.equal(after.gold, before.gold + cost('sawmill', 2).gold);
    assert.deepEqual(after.resources, { wood: before.resources.wood + cost('sawmill', 2).wood, stone: before.resources.stone + cost('sawmill', 2).stone, 'iron-ore': 50 });
    assert.deepEqual(after.camp.queue.map((entry) => [entry.buildingId, entry.level, entry.startsAt]), [['quarry', 1, before.camp.construction.endsAt]]);
    assert.equal(find(after, 'sawmill').next.level, 2);
    assert.equal((await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 2 } })).data.error.code, 'not_queued');
    // A level with a higher one waiting after it takes that one along.
    await build('quarry');
    const both = (await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'quarry', level: 1 } })).data;
    assert.deepEqual(both.cancelled, [{ buildingId: 'quarry', level: 1 }, { buildingId: 'quarry', level: 2 }]);
    assert.deepEqual(both.refund, { gold: cost('quarry', 1).gold + cost('quarry', 2).gold, wood: cost('quarry', 1).wood + cost('quarry', 2).wood, stone: cost('quarry', 1).stone + cost('quarry', 2).stone });
    assert.deepEqual(both.character.camp.queue, []);
    assert.equal(both.character.gold, 1000 - cost('sawmill', 1).gold);
  });

  test('"Przerwij budowę" stops the build under way: the building as it was, its whole cost back, the queue from now', async () => {
    await stock(1000, { wood: 200, stone: 100, 'iron-ore': 50 });
    const cost = (id, level) => upgradeCost(content.buildingsById[id], level);
    await build('sawmill');
    await build('sawmill');
    const before = (await build('quarry')).data.character;
    assert.deepEqual([before.camp.construction.buildingId, before.camp.construction.level], ['sawmill', 1]);
    assert.deepEqual(before.camp.construction.cost, cost('sawmill', 1));
    // The Tartak's first level stopped: it and its level 2 waiting in the
    // queue give back all they cost, the plot is empty again, and the
    // Kamieniołom starts at once.
    const stopped = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 1 } });
    assert.equal(stopped.status, 200, JSON.stringify(stopped.data).slice(0, 300));
    assert.deepEqual(stopped.data.cancelled, [{ buildingId: 'sawmill', level: 1 }, { buildingId: 'sawmill', level: 2 }]);
    const refund = { gold: cost('sawmill', 1).gold + cost('sawmill', 2).gold, wood: (cost('sawmill', 1).wood ?? 0) + (cost('sawmill', 2).wood ?? 0) };
    assert.equal(stopped.data.refund.gold, refund.gold);
    const after = stopped.data.character;
    assert.equal(after.gold, before.gold + refund.gold);
    assert.equal(after.resources.wood, before.resources.wood + refund.wood);
    assert.equal(find(after, 'sawmill').level, 0);
    assert.deepEqual([after.camp.construction?.buildingId, after.camp.construction?.level], ['quarry', 1]);
    assert.deepEqual(after.camp.queue, []);
    // Nothing left to stop: the same call again finds no such build.
    assert.equal((await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 1 } })).data.error.code, 'not_queued');
  });

  test('"Przerwij budowę" on a higher level: the building keeps the level it had, and a production building fills again from now', async () => {
    await stock(3000, { wood: 200, stone: 100 });
    await build('sawmill');
    await call('POST', '/api/test/skip-build', { cookie });
    await travel(3600000);
    const upgrading = (await build('sawmill')).data.character;
    assert.deepEqual([upgrading.camp.construction.buildingId, upgrading.camp.construction.level], ['sawmill', 2]);
    const stopped = (await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'sawmill', level: 2 } })).data.character;
    assert.equal(stopped.camp.construction, null);
    assert.equal(find(stopped, 'sawmill').level, 1);
    assert.equal(stopped.gold, upgrading.gold + upgradeCost(content.buildingsById.sawmill, 2).gold);
    // An hour later its store holds an hour of wood again.
    await travel(3600000);
    const later = await character();
    assert.ok(find(later, 'sawmill').production.amount > 0, JSON.stringify(find(later, 'sawmill').production));
    assert.equal(find(later, 'sawmill').production.paused, false);
  });

  test('"Przerwij budowę" gives back what the build was paid, also when the prices changed since', async () => {
    await stock(1000, { wood: 200, stone: 100 });
    const cost = (id, level) => upgradeCost(content.buildingsById[id], level);
    const database = await db();
    const kept = async (id) => JSON.parse((await database.prepare('SELECT cost FROM buildings WHERE building_id = ?').bind(id).first()).cost ?? 'null');
    // Started by hand, the build keeps what it cost.
    await build('sawmill');
    assert.deepEqual(await kept('sawmill'), cost('sawmill', 1));
    // A Kamieniołom waiting after it was paid 100 gold, a price changed by a
    // deployment since; it keeps that when it starts.
    await build('quarry');
    const { build_queue: queue } = await database.prepare('SELECT build_queue FROM characters').first();
    const paid = { gold: 100 };
    await database.prepare('UPDATE characters SET build_queue = ?').bind(JSON.stringify(JSON.parse(queue).map((entry) => ({ ...entry, cost: paid })))).run();
    const started = (await call('POST', '/api/test/skip-build', { cookie })).data.character;
    assert.deepEqual([started.camp.construction.buildingId, started.camp.construction.cost], ['quarry', paid]);
    assert.deepEqual(await kept('quarry'), paid);
    const stopped = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'quarry', level: 1 } });
    assert.equal(stopped.status, 200, JSON.stringify(stopped.data).slice(0, 300));
    assert.deepEqual(stopped.data.refund, paid);
    assert.equal(stopped.data.character.gold, started.gold + 100);
    // A build from before the cost was kept gives back the price of its level now.
    await build('quarry');
    await database.prepare("UPDATE buildings SET cost = NULL WHERE building_id = 'quarry'").run();
    const old = await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'quarry', level: 1 } });
    assert.deepEqual(old.data.refund, cost('quarry', 1));
  });

  test('a build stopped leaves the level it had as of old: no change of the rest\'s pace before it, and no build ended for the phone', async () => {
    await stock(1000, { wood: 200, stone: 100 });
    const database = await db();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'campfire', 1, 0, 1 FROM characters").run();
    // An exploration that ended an hour ago, its report not claimed yet: the
    // rest after it counts from its end.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    await database
      .prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'")
      .bind(Date.now() - 3600000)
      .run();
    // The Ognisko's next level, begun and stopped meanwhile.
    assert.equal((await build('campfire')).status, 201);
    assert.equal((await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'campfire', level: 2 } })).status, 200);
    const row = await database.prepare("SELECT level, ends_at, cost FROM buildings WHERE building_id = 'campfire'").first();
    assert.deepEqual(row, { level: 1, ends_at: 0, cost: null });
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).status, 200);
    // The Ognisko stood at level 1 all the time: one pace of rest since the
    // exploration's end.
    const view = await character();
    assert.equal(view.regen.change, undefined, JSON.stringify(view.regen));
    assert.equal(find(view, 'campfire').level, 1);
    // Nothing for the phone: no build ended in any minute.
    const due = notificationsDue({ level: view.level, buildings: { campfire: { level: 1, startedAt: 0, endsAt: row.ends_at, collectedAt: null } }, queue: [] }, Date.now() - 120000, Date.now(), content);
    assert.deepEqual(due, []);
  });

  test('a camp level called off makes the builds after it slow again', async () => {
    await stock(3000, { wood: 100, stone: 50 });
    await build('craft-table');
    await call('POST', '/api/test/skip-build', { cookie });
    await build('sawmill');
    await build('camp');
    const fast = (await build('craft-table')).data.character.camp.queue[1];
    assert.equal(fast.endsAt - fast.startsAt, 9 * 60000);
    const slow = (await call('POST', '/api/camp/cancel', { cookie, body: { buildingId: 'camp', level: 2 } })).data.character.camp.queue[0];
    assert.deepEqual([slow.buildingId, slow.level, slow.endsAt - slow.startsAt], ['craft-table', 2, 10 * 60000]);
  });

  test('a full queue in a growing camp: the camp too can wait in the queue', async () => {
    await stock(5000, { wood: 100, stone: 50 });
    await build('campfire');
    assert.equal((await build('camp')).status, 201);
    const view = (await build('camp')).data.character;
    assert.deepEqual(view.camp.queue.map((entry) => [entry.buildingId, entry.level]), [['camp', 2], ['camp', 3]]);
    assert.deepEqual([view.camp.level.next.level, view.camp.level.queued], [4, [2, 3]]);
    assert.equal(view.gold, 5000 - 5 - 500 - 1000);
  });

  test('building goes on during an exploration', async () => {
    await stock(100, { wood: 20 });
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const started = await build('loot-shed');
    assert.equal(started.status, 201);
    assert.equal(started.data.character.activity.areaId, 'windfalls-edge');
  });

  test('"Pomiń czas" in test mode finishes the upgrade', async () => {
    await stock(100, { wood: 20 });
    await build('loot-shed');
    const skipped = await call('POST', '/api/test/skip-build', { cookie });
    assert.equal(skipped.status, 200);
    assert.equal(skipped.data.character.camp.construction, null);
    assert.equal(skipped.data.character.bagCapacity, 35);
  });

  test('a full bag: the scrapper buys the weakest items, and nothing can be taken off', async () => {
    await fillBag(31, { rarityId: 'common', level: 3 });
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 15 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(after.bag.length, 30);
    assert.ok(report.system.some((line) => line.startsWith('Plecak był pełny (30 miejsc).')));
    // The first weapon went into the hand; with a full bag it cannot be taken off.
    const weapon = after.equipment.weapon;
    assert.ok(weapon);
    const off = await call('POST', `/api/items/${weapon.id}/unequip`, { cookie });
    assert.equal(off.status, 409);
    assert.equal(off.data.error.code, 'bag_full');
  });

  test('a production building fills its store, which the player collects', async () => {
    await stock(200, { wood: 4 });
    const built = await build('sawmill');
    const store = (view) => view.camp.buildings.find((building) => building.id === 'sawmill').production;
    // The store comes with the building.
    assert.equal(store(built.data.character), null);
    await call('POST', '/api/test/skip-build', { cookie });
    const ready = await character();
    assert.deepEqual([store(ready).paused, store(ready).perHour, store(ready).capacity], [false, 6, 12]);
    assert.equal((await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } })).data.error.code, 'nothing_to_collect');
    assert.equal((await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'campfire' } })).data.error.code, 'invalid_building');

    // With nothing being built, "Pomiń czas" fills the stores.
    const full = await call('POST', '/api/test/skip-build', { cookie });
    assert.equal(store(full.data.character).amount, 12);
    const collected = await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } });
    assert.equal(collected.status, 200);
    assert.deepEqual(collected.data.collected, { resource: 'wood', amount: 12 });
    assert.equal(collected.data.character.resources.wood, 12);
    assert.equal(collected.data.character.gold, 200 - 8);
    assert.equal((await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } })).data.error.code, 'nothing_to_collect');

    // An upgrade first collects the store: level 2 costs 16 gold, 7 wood and 5 stone.
    await stock(192, { wood: 7, stone: 5 });
    await call('POST', '/api/test/skip-build', { cookie });
    const upgraded = await build('sawmill');
    assert.equal(upgraded.status, 201);
    assert.deepEqual(upgraded.data.character.resources, { wood: 7 + 12 - 7, stone: 0, 'iron-ore': 0 });
    assert.equal(upgraded.data.character.gold, 192 - 16);
    assert.deepEqual([store(upgraded.data.character).paused, store(upgraded.data.character).amount], [true, 0]);
  });

  test('the fire spirit trades gold for resources up to the pieces of a day, cheaper with each level', async () => {
    const trade = (resource, amount) => call('POST', '/api/camp/trade', { cookie, body: { resource, amount } });
    const fire = (view) => view.camp.buildings.find((building) => building.id === 'campfire').trade;
    await stock(3000, {});
    // Before the Ognisko stands there is no trade.
    assert.equal(fire(await character()), null);
    assert.equal((await trade('wood', 1)).data.error.code, 'not_built');
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'campfire', 3, 0, 1)").bind(id).run();
    // Level 3: 9 gold a piece, 250 pieces a day.
    const open = fire(await character());
    assert.deepEqual([open.title, open.resources, open.unitGold, open.perDay, open.left], ['Duch ognia', ['wood', 'stone', 'iron-ore'], 9, 250, 250]);
    assert.deepEqual(open.next, { level: 4, unitGold: 8, perDay: 250 });
    assert.equal((await trade('gold', 1)).status, 400);
    assert.equal((await trade('wood')).data.error.code, 'invalid_amount');
    const first = await trade('wood', 50);
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.traded, { resource: 'wood', amount: 50, gold: 450 });
    assert.deepEqual([first.data.character.gold, first.data.character.resources.wood, fire(first.data.character).left], [2550, 50, 200]);
    // Two taps at once: each trade made is paid and counted once.
    const taps = await Promise.all([trade('stone', 10), trade('stone', 10)]);
    const made = taps.filter((tap) => tap.status === 200).length;
    const tapped = await character();
    assert.ok(made >= 1);
    assert.deepEqual([tapped.gold, tapped.resources.stone, fire(tapped).left], [2550 - 90 * made, 10 * made, 200 - 10 * made]);
    // More than is left today is refused; all that is left goes in one trade.
    const left = fire(tapped).left;
    assert.equal((await trade('iron-ore', left + 1)).data.error.code, 'invalid_amount');
    const rest = await trade('iron-ore', left);
    assert.equal(rest.status, 200);
    assert.deepEqual([rest.data.character.gold, fire(rest.data.character).left], [2550 - 90 * made - 9 * left, 0]);
    assert.equal((await trade('wood', 1)).data.error.code, 'no_trades');
    const spent = await character();
    assert.equal(Object.values(spent.resources).reduce((sum, amount) => sum + amount, 0), 250);
    // A new day brings the pieces back; without the gold there is none.
    await database.prepare("UPDATE characters SET fire_day = '2000-01-01'").run();
    assert.equal(fire(await character()).left, 250);
    await stock(449, {});
    assert.equal((await trade('wood', 50)).data.error.code, 'not_enough');
    const small = await trade('wood', 5);
    assert.deepEqual(small.data.traded, { resource: 'wood', amount: 5, gold: 45 });
    assert.deepEqual([small.data.character.gold, fire(small.data.character).left], [404, 245]);
    assert.equal((await trade('wood', 45)).data.error.code, 'not_enough');
  });

  test('the scrap dealer sells parts for gold, rarer and cheaper ones with each level of the Skup złomu', async () => {
    const buy = (partId, count) => call('POST', '/api/camp/buy', { cookie, body: { partId, count } });
    const shop = (view) => view.camp.buildings.find((building) => building.id === 'scrap-bench').shop;
    const owned = (view, partId) => view.crafting.parts.find((part) => part.id === partId).count;
    await stock(1000, {});
    // Before the Skup złomu stands there is nothing to buy.
    assert.equal(shop(await character()), null);
    assert.equal((await buy('scraps', 1)).data.error.code, 'not_built');
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'scrap-bench', 2, 0, 1)").bind(id).run();
    // Level 2: Ścinki and Rzemienie, and Okucia at the next level.
    const open = shop(await character());
    assert.deepEqual([open.title, open.counts, open.parts], ['Lada złomiarza', [1, 10], [{ id: 'scraps', price: 38, daily: 30, left: 30 }, { id: 'straps', price: 75, daily: 20, left: 20 }]]);
    assert.deepEqual(open.next, { level: 3, added: [{ id: 'fittings', name: 'Okucia', gender: 'pl' }], discount: 0.06 });
    assert.equal((await buy('fittings', 1)).data.error.code, 'not_sold');
    assert.equal((await buy('scraps', 5)).status, 400);
    assert.equal((await buy('constructor', 1)).status, 400);
    const first = await buy('scraps', 10);
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.bought, { partId: 'scraps', count: 10, gold: 380 });
    assert.deepEqual([first.data.character.gold, owned(first.data.character, 'scraps')], [620, 10]);
    // Two taps at once: each purchase made is paid once.
    const taps = await Promise.all([buy('straps', 1), buy('straps', 1)]);
    const made = taps.filter((tap) => tap.status === 200).length;
    const tapped = await character();
    assert.ok(made >= 1);
    assert.deepEqual([tapped.gold, owned(tapped, 'straps'), owned(tapped, 'scraps')], [620 - 75 * made, made, 10]);
    await stock(74, {});
    assert.equal((await buy('straps', 1)).data.error.code, 'not_enough');
    assert.equal((await buy('scraps', 1)).status, 200);
  });

  test('at the Stół rozbiórki one resource goes for another: ten pieces for one at level 1, one for one at level 10', async () => {
    const exchange = (body) => call('POST', '/api/camp/exchange', { cookie, body });
    const table = (view) => view.camp.buildings.find((building) => building.id === 'craft-table').exchange;
    await stock(0, { wood: 100, stone: 5, 'iron-ore': 0 });
    // Before the table stands there is no exchange.
    assert.equal(table(await character()), null);
    assert.equal((await exchange({ from: 'wood', to: 'stone', amount: 1 })).data.error.code, 'not_built');
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'craft-table', 1, 0, 1)").bind(id).run();
    const open = table(await character());
    assert.deepEqual([open.title, open.resources, open.rate, open.next], ['Wymiana zasobów', ['wood', 'stone', 'iron-ore'], 10, { level: 2, rate: 9 }]);
    assert.equal((await exchange({ from: 'wood', to: 'gold', amount: 1 })).status, 400);
    assert.equal((await exchange({ from: 'wood', to: 'wood', amount: 1 })).status, 400);
    assert.equal((await exchange({ from: 'wood', to: 'stone', amount: 0 })).data.error.code, 'invalid_amount');
    const short = await exchange({ from: 'stone', to: 'wood', amount: 1 });
    assert.deepEqual([short.status, short.data.error.message], [409, 'Brakuje zasobów: Kamień (potrzeba 10).']);
    const first = await exchange({ from: 'wood', to: 'iron-ore', amount: 3 });
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.exchanged, { from: 'wood', to: 'iron-ore', given: 30, amount: 3 });
    assert.deepEqual(first.data.character.resources, { wood: 70, stone: 5, 'iron-ore': 3 });
    // Two taps at once: each exchange made takes its pieces once.
    const taps = await Promise.all([exchange({ from: 'wood', to: 'stone', amount: 3 }), exchange({ from: 'wood', to: 'stone', amount: 3 })]);
    const made = taps.filter((tap) => tap.status === 200).length;
    assert.ok(made >= 1);
    assert.deepEqual((await character()).resources, { wood: 70 - 30 * made, stone: 5 + 3 * made, 'iron-ore': 3 });
    // At level 10 one for one, and no level after it.
    await database.prepare("UPDATE buildings SET level = 10 WHERE building_id = 'craft-table'").run();
    assert.deepEqual([table(await character()).rate, table(await character()).next], [1, null]);
    const even = await exchange({ from: 'stone', to: 'iron-ore', amount: 5 + 3 * made });
    assert.equal(even.status, 200);
    assert.deepEqual(even.data.character.resources, { wood: 70 - 30 * made, stone: 0, 'iron-ore': 8 + 3 * made });
  });

  test('Staw Midasa fills its store with gold, which goes to the gold, also when an upgrade collects it', async () => {
    await stock(500, { wood: 50, stone: 20, 'iron-ore': 20 });
    const lake = (view) => view.camp.buildings.find((building) => building.id === 'midas-lake');
    const built = await build('midas-lake');
    assert.equal(built.status, 201);
    assert.equal(built.data.character.gold, 500 - 10);
    await call('POST', '/api/test/skip-build', { cookie });
    const ready = lake(await character());
    // Twice the gold since 0.1.31 (the author: "złoto jednak w Stawie Midasa
    // trzeba zwiększyć dwukrotnie na wszystkich poziomach").
    assert.deepEqual([ready.production.resource, ready.production.perHour, ready.production.capacity], ['gold', 8, 16]);
    assert.equal(ready.effect, 'Odsącza 8 złota na godzinę, magazyn na 2\u00a0h produkcji');
    // A full store goes to the gold, not to the resources.
    await call('POST', '/api/test/skip-build', { cookie });
    const collected = await call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'midas-lake' } });
    assert.equal(collected.status, 200);
    assert.deepEqual(collected.data.collected, { resource: 'gold', amount: 16 });
    assert.equal(collected.data.character.gold, 490 + 16);
    assert.equal(collected.data.character.resources.gold, undefined);
    // An upgrade first collects the store, into the gold that pays for it:
    // level 2 costs 20 gold, 9 wood and 6 stone.
    await call('POST', '/api/test/skip-build', { cookie });
    const upgraded = await build('midas-lake');
    assert.equal(upgraded.status, 201);
    assert.equal(upgraded.data.character.gold, 506 + 16 - 20);
    assert.equal(upgraded.data.character.resources.gold, undefined);
  });

  test('two taps on "Zbierz" collect once', async () => {
    await stock(200, { wood: 4 });
    await build('sawmill');
    await finishBuilding();
    // Half an hour of 6 wood an hour: 3 wood, the store not full.
    await (await db()).prepare("UPDATE buildings SET collected_at = ? WHERE building_id = 'sawmill'").bind(Date.now() - 31 * 60000).run();
    const taps = await Promise.all([
      call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } }),
      call('POST', '/api/camp/collect', { cookie, body: { buildingId: 'sawmill' } }),
    ]);
    const [won, lost] = taps.sort((a, b) => a.status - b.status);
    assert.deepEqual([won.status, won.data.collected.amount, lost.status], [200, 3, 409]);
    assert.equal((await character()).resources.wood, 3);
  });

  test('Skup złomu raises the prices', async () => {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    await database
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'scrap-bench', 5, 0, 1)")
      .bind(id)
      .run();
    await fillBag(1, { rarityId: 'common', level: 10 });
    const view = await character();
    // Level 10, common: 10 gold, and 50% more at level 5.
    assert.equal(view.bag[0].price, 15);
    const sold = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'common' } });
    assert.deepEqual(sold.data.sold, { count: 1, gold: 15 });
    assert.equal(sold.data.character.gold, supply.gold + 15);
  });

  test('resources found on an exploration go to the camp', async () => {
    // Four-hour explorations open at level 50.
    await (await db()).prepare('UPDATE characters SET level = 50, class_level = 2').run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    const found = report.summary.resources;
    assert.ok(Object.values(found).some((amount) => amount > 0));
    for (const [resource, amount] of Object.entries(after.resources)) {
      assert.equal(amount, (found[resource] ?? 0) + (supply.resources[resource] ?? 0));
    }
    assert.ok(report.entries.some((entry) => /\+\d+\.$/.test(entry.text) && entry.type === 'find'));
  });
});

describe('upgrades on the Kowadło', () => {
  let cookie;
  let itemId;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
    const database = await db();
    const item = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15 };
    itemId = (
      await database
        .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters')
        .bind(JSON.stringify(item))
        .run()
    ).meta.last_row_id;
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const stock = async (gold, resources) =>
    (await db()).prepare('UPDATE characters SET gold = ?, resources = ?').bind(gold, JSON.stringify(resources)).run();
  const upgrade = () => call('POST', `/api/items/${itemId}/upgrade`, { cookie });
  const anvilAt = async (level) =>
    (await db())
      .prepare(
        'INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, ?, ?, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level',
      )
      .bind('anvil', level)
      .run();

  test('without the Kowadło an item cannot be upgraded', async () => {
    const bag = (await character()).bag;
    assert.deepEqual(bag[0].anvil, { level: 0, cap: 0, max: 10, next: null });
    const { status, data } = await upgrade();
    assert.equal(status, 409);
    assert.equal(data.error.code, 'anvil_level');
  });

  test('a try is paid in gold and iron ore, and moves the item a level up or keeps it at +0', async () => {
    await anvilAt(2);
    await stock(100, { wood: 0, stone: 0, 'iron-ore': 10 });
    const { status, data } = await upgrade();
    assert.equal(status, 200);
    assert.deepEqual(data.upgrade.cost, { gold: 8, 'iron-ore': 2 });
    assert.equal(data.character.gold, 92);
    assert.equal(data.character.resources['iron-ore'], 8);
    const item = data.character.bag.find((candidate) => candidate.id === itemId);
    if (data.upgrade.result === 'success') {
      assert.equal(item.upgrade, 1);
      assert.equal(item.name, 'Kolczuga');
      assert.deepEqual(item.properties, ['Pancerz: +16']);
    } else {
      assert.equal(data.upgrade.result, 'failure');
      assert.equal(item.upgrade, 0);
    }
  });

  test('the Kowadło caps the upgrade at its level, and the price must be there', async () => {
    await anvilAt(1);
    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 1)").run();
    await stock(1000, { wood: 0, stone: 0, 'iron-ore': 100 });
    const capped = await upgrade();
    assert.equal(capped.data.error.code, 'anvil_level');
    assert.match(capped.data.error.message, /\+1/);
    await anvilAt(5);
    await stock(1, { wood: 0, stone: 0, 'iron-ore': 0 });
    assert.equal((await upgrade()).data.error.code, 'not_enough');
  });

  test('from +5 on a try takes materials of the item\'s rarity too: 1 at +5 and one more each level, the most plentiful first', async () => {
    await anvilAt(10);
    const at = (level) => db().then((database) => database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', ?)").bind(level).run());
    const materials = async () => JSON.parse((await (await db()).prepare('SELECT materials FROM characters').first()).materials);
    await at(3);
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    assert.equal((await character()).bag[0].anvil.next.materials, null);
    await at(4);
    assert.deepEqual((await character()).bag[0].anvil.next.materials, { rarity: 'common', count: 1, have: 0, takes: null });
    const none = await upgrade();
    assert.equal(none.status, 409);
    assert.equal(none.data.error.code, 'no_material');
    assert.equal(none.data.error.message, 'Brakuje 1 szt. materiałów tej samej rzadkości co przedmiot (pospolity).');
    // A rare material is not for a common item.
    await (await db()).prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ 'wolf-pelt:rare': 9, 'wolf-pelt:common': 1, 'fox-pelt:common': 3 })).run();
    const first = await upgrade();
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.upgrade.materials, { 'fox-pelt:common': 1 });
    assert.deepEqual(await materials(), { 'wolf-pelt:rare': 9, 'wolf-pelt:common': 1, 'fox-pelt:common': 2 });
    // At +6 two pieces; a material an older page names changes nothing, and
    // the last of a stack leaves no trace.
    await at(5);
    assert.deepEqual((await character()).bag[0].anvil.next.materials.takes, [{ key: 'fox-pelt:common', materialId: 'fox-pelt', label: 'skóra lisa', count: 2 }]);
    const second = await call('POST', `/api/items/${itemId}/upgrade`, { cookie, body: { material: 'wolf-pelt:common' } });
    assert.deepEqual(second.data.upgrade.materials, { 'fox-pelt:common': 2 });
    assert.deepEqual(await materials(), { 'wolf-pelt:rare': 9, 'wolf-pelt:common': 1 });
    await at(5);
    assert.equal((await upgrade()).data.error.code, 'no_material');
    // A failure takes the materials as it takes the gold and the ore.
    assert.ok(['success', 'failure'].includes(second.data.upgrade.result));
  });

  test('materials of the item\'s rarity add up (481 B): +6 takes one piece each of two materials, and too few in all take nothing', async () => {
    await anvilAt(10);
    const database = await db();
    await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 5, '$.rarity', 'unique')").run();
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    const materials = async () => JSON.parse((await database.prepare('SELECT materials FROM characters').first()).materials);
    const setMaterials = (held) => database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify(held)).run();
    // One unique piece and plenty of others is one short of two.
    await setMaterials({ 'lynx-fur:unique': 1, 'wolf-pelt:common': 40, 'eel-skin:rare': 5 });
    assert.deepEqual((await character()).bag[0].anvil.next.materials, { rarity: 'unique', count: 2, have: 1, takes: null });
    const short = await upgrade();
    assert.equal(short.status, 409);
    assert.equal(short.data.error.code, 'no_material');
    assert.equal(short.data.error.message, 'Brakuje 1 szt. materiałów tej samej rzadkości co przedmiot (unikalny).');
    assert.deepEqual(await materials(), { 'lynx-fur:unique': 1, 'wolf-pelt:common': 40, 'eel-skin:rare': 5 });
    assert.equal((await character()).gold, 100000);
    // A Futro rysia and a Skóra węgorza are the two pieces +6 asks for.
    await setMaterials({ 'lynx-fur:unique': 1, 'eel-skin:unique': 1, 'wolf-pelt:common': 40 });
    assert.deepEqual(
      (await character()).bag[0].anvil.next.materials.takes.map((one) => [one.key, one.count]),
      [
        ['eel-skin:unique', 1],
        ['lynx-fur:unique', 1],
      ],
    );
    const done = await upgrade();
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.deepEqual(done.data.upgrade.materials, { 'eel-skin:unique': 1, 'lynx-fur:unique': 1 });
    assert.deepEqual(await materials(), { 'wolf-pelt:common': 40 });
    // The most plentiful material goes first, so a single piece stays.
    await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 6)").run();
    await setMaterials({ 'spider-silk:unique': 2, 'lynx-fur:unique': 1, 'eel-skin:unique': 4 });
    const third = await upgrade();
    assert.equal(third.status, 200, JSON.stringify(third.data));
    assert.deepEqual(third.data.upgrade.materials, { 'eel-skin:unique': 3 });
    assert.deepEqual(await materials(), { 'spider-silk:unique': 2, 'lynx-fur:unique': 1, 'eel-skin:unique': 1 });
  });

  test('two items upgraded at once share the pieces two stacks hold: one try is paid, the other takes nothing', async () => {
    await anvilAt(10);
    const database = await db();
    const mail = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15, upgrade: 5 };
    const other = (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(mail)).run()).meta.last_row_id;
    await database.prepare("UPDATE items SET data = json_set(data, '$.upgrade', 5)").run();
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    // Enough for one try at +6, from two stacks.
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ 'wolf-pelt:common': 1, 'fox-pelt:common': 1 })).run();
    const taps = await Promise.all([upgrade(), call('POST', `/api/items/${other}/upgrade`, { cookie })]);
    assert.deepEqual(
      taps.map((tap) => tap.status).sort(),
      [200, 409],
    );
    const made = taps.find((tap) => tap.status === 200).data;
    assert.deepEqual(made.upgrade.materials, { 'fox-pelt:common': 1, 'wolf-pelt:common': 1 });
    assert.ok(['item_changed', 'no_material'].includes(taps.find((tap) => tap.status === 409).data.error.code));
    const row = await database.prepare('SELECT gold, materials FROM characters').first();
    assert.equal(row.gold, 100000 - made.upgrade.cost.gold);
    assert.deepEqual(JSON.parse(row.materials), {});
    // Only the paid try is on an item.
    const rolls = (await database.prepare("SELECT json_extract(data, '$.lastRoll') AS roll FROM items ORDER BY id").all()).results.map((one) => one.roll);
    assert.equal(rolls.filter(Boolean).length, 1);
  });

  test('during an exploration a worn item waits, one in the bag is upgraded; the scrapper does not sell upgraded items by the handful', async () => {
    await anvilAt(3);
    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 2)").run();
    const sale = await call('POST', '/api/items/sell', { cookie, body: { maxRarity: 'divine' } });
    assert.equal(sale.data.sold.count, 0);
    await stock(100000, { wood: 0, stone: 0, 'iron-ore': 1000 });
    const helmet = { base: 'helmet', slot: 'head', level: 5, rarity: 'common', affixes: [], armor: 8 };
    const { meta } = await (await db()).prepare("INSERT INTO items (character_id, slot, data, created_at) SELECT id, 'head', ?, 0 FROM characters").bind(JSON.stringify(helmet)).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    // The bag stays at hand (the author: "Niech nie pozwala tylko na
    // zakładanie i zmianę ekwipunku").
    assert.equal((await upgrade()).status, 200);
    assert.equal((await call('POST', `/api/items/${meta.last_row_id}/upgrade`, { cookie })).data.error.code, 'busy');
  });

  test('the scrapper buys one item from its card, an upgraded one too, but not a worn one', async () => {
    const plain = (await character()).bag.find((item) => item.id === itemId).price;
    await (await db()).prepare("UPDATE items SET data = json_set(data, '$.upgrade', 2)").run();
    await stock(10, { wood: 0, stone: 0, 'iron-ore': 0 });
    const before = await character();
    const price = before.bag.find((item) => item.id === itemId).price;
    // Half the gold its upgrades cost comes on top.
    assert.ok(price > plain);
    const sold = await call('POST', `/api/items/${itemId}/sell`, { cookie });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { count: 1, gold: price });
    assert.equal(sold.data.character.gold, 10 + price);
    assert.deepEqual(sold.data.character.bag, []);
    assert.equal((await call('POST', `/api/items/${itemId}/sell`, { cookie })).data.error.code, 'item_not_found');
    // A worn item stays on.
    const mail = { base: 'chainmail', slot: 'chest', level: 5, rarity: 'common', affixes: [], armor: 15 };
    await (await db()).prepare("INSERT INTO items (character_id, slot, data, created_at) SELECT id, 'chest', ?, 0 FROM characters").bind(JSON.stringify(mail)).run();
    const worn = (await character()).equipment.chest;
    assert.equal((await call('POST', `/api/items/${worn.id}/sell`, { cookie })).data.error.code, 'equipped');
  });
});


describe('Time Points and the narrator', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const skip = (target) => call('POST', '/api/time/skip', { cookie, body: { target } });
  const setPoints = async (points) => (await db()).prepare('UPDATE characters SET time_points = ?').bind(points).run();
  const start = content.balance.timePoints.start;

  test('a new character gets the Time Points of the narrator and the introduction', async () => {
    const view = await character();
    assert.equal(view.timePoints, start);
    assert.deepEqual(view.tutorial, []);
    const { data } = await call('GET', '/api/content');
    // Only the general parchments stand in the middle of the screen; the
    // others stand by the place they speak of.
    const cards = data.tutorial.lines.filter((line) => line.kind === 'card' && !line.chapter).map((line) => line.id);
    assert.deepEqual(cards, ['ask', 'intro', 'purpose', 'test', 'report', 'ending']);
    // The first card asks whether to go through the introduction.
    assert.deepEqual([data.tutorial.startLabel, data.tutorial.recommendedLabel, data.tutorial.skipLabel], ['Wprowadź mnie', 'zalecane', 'Pomiń wprowadzenie']);
    // The first card is the author's: signed so, with no narrator and no recording.
    const ask = data.tutorial.lines[0];
    assert.deepEqual([ask.id, ask.speaker, ask.voice ?? null, data.tutorial.authorLabel], ['ask', 'author', null, 'Autor']);
    assert.deepEqual([data.tutorial.hideLabel, data.tutorial.showLabel], ['Ukryj', 'Pokaż pergamin']);
    assert.equal(data.tutorial.startTimePoints, start);
    assert.equal(data.tutorial.$comment, undefined);
  });

  test('the points skip the whole exploration, and its report is the same as after waiting', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const skipped = await skip('activity');
    assert.equal(skipped.status, 200);
    assert.equal(skipped.data.spent, 30);
    assert.equal(skipped.data.character.timePoints, start - 30);
    assert.ok(skipped.data.character.activity.endsAt <= Date.now());
    assert.equal(skipped.data.character.activity.finished, true);
    const claim = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claim.status, 200);
    assert.equal(claim.data.character.timePoints, start - 30 + claim.data.report.summary.timePoints);
    assert.equal((await skip('activity')).data.error.code, 'nothing_to_skip');
  });

  test('fewer points than minutes make the wait that much shorter', async () => {
    await setPoints(10);
    const started = (await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).data.character;
    const skipped = await skip('activity');
    assert.equal(skipped.data.spent, 10);
    const activity = skipped.data.character.activity;
    assert.equal(started.activity.endsAt - activity.endsAt, 10 * 60000);
    assert.equal(activity.finished, false);
    assert.equal(skipped.data.character.timePoints, 0);
    assert.equal((await skip('activity')).data.error.code, 'no_time_points');
  });

  test('the points skip resting and a camp upgrade', async () => {
    const view = await character();
    await (await db()).prepare('UPDATE characters SET hp = 1, hp_at = ?').bind(Date.now()).run();
    const rested = await skip('rest');
    assert.equal(rested.status, 200);
    assert.ok(rested.data.spent > 0 && rested.data.spent <= start);
    assert.equal(rested.data.character.hp, view.maxHp);
    assert.equal(rested.data.character.timePoints, start - rested.data.spent);
    assert.equal((await skip('rest')).data.error.code, 'nothing_to_skip');

    // Ognisko level 1 takes a minute, paid from the abandoned camp's supply.
    assert.equal((await call('POST', '/api/camp/build', { cookie, body: { buildingId: 'campfire' } })).status, 201);
    const built = await skip('build');
    assert.equal(built.data.spent, 1);
    assert.equal(built.data.character.camp.construction, null);
    assert.equal(built.data.character.camp.buildings.find((building) => building.id === 'campfire').level, 1);
    assert.equal((await skip('build')).data.error.code, 'nothing_to_skip');
    assert.equal((await skip('everything')).data.error.code, 'invalid_target');
  });

  test('a Punkt Czasu comes every half an hour by itself, also while away, and counts once', async () => {
    const view = await character();
    assert.equal(view.timePointsGain.minutes, 30);
    assert.ok(Math.abs(view.timePointsGain.since - Date.now()) < 60000);
    // 95 minutes away: three points, and the next one 25 minutes on. Two
    // requests at once add them once.
    const database = await db();
    const since = Date.now() - 95 * 60000;
    await database.prepare('UPDATE characters SET time_points_at = ?').bind(since).run();
    for (const seen of await Promise.all([character(), character()])) {
      assert.equal(seen.timePoints, start + 3);
      assert.equal(seen.timePointsGain.since, since + 90 * 60000);
    }
    assert.deepEqual(await database.prepare('SELECT time_points, time_points_at FROM characters').first(), {
      time_points: start + 3,
      time_points_at: since + 90 * 60000,
    });
    assert.equal((await character()).timePoints, start + 3);
  });

  test('a point that came while away can be spent at once', async () => {
    await setPoints(0);
    await (await db()).prepare('UPDATE characters SET time_points_at = ?').bind(Date.now() - 31 * 60000).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    const skipped = await skip('activity');
    assert.equal(skipped.data.spent, 1);
    assert.equal(skipped.data.character.timePoints, 0);
  });

  test('characters made before the half-hour points start counting at the migration', async () => {
    const database = await db();
    await database.prepare('ALTER TABLE characters DROP COLUMN time_points_at').run();
    const migration = readFileSync('migrations/0016_time_points_clock.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    const view = await character();
    assert.equal(view.timePoints, start);
    assert.ok(Math.abs(view.timePointsGain.since - Date.now()) < 5000);
  });

  test('resting cannot be skipped during an exploration', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    assert.equal((await skip('rest')).data.error.code, 'busy');
  });

  test('"Pomiń wprowadzenie" plays the first steps for the player: the same start either way', async () => {
    const skipped = await call('POST', '/api/tutorial', { cookie, body: { skip: true } });
    assert.equal(skipped.status, 200);
    const view = skipped.data.character;
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports;
    // The first exploration, as long as the start allows, in Skraj Wiatrołomów:
    // skipped with Time Points as the narrator asks, its report claimed.
    assert.equal(reports.length, 1);
    assert.equal(reports[0].areaName, 'Skraj Wiatrołomów');
    assert.equal(reports[0].minutes, 30);
    assert.equal(view.activity, null);
    assert.equal(view.timePoints, start - 30 + reports[0].timePoints);
    assert.equal(view.level, reports[0].levelAfter);
    // The first weapon is worn and the Ognisko is built.
    assert.ok(view.equipment.weapon);
    assert.equal(view.camp.buildings.find((building) => building.id === 'campfire').level, 1);
    assert.equal(view.camp.construction, null);
    // Skipped once more, nothing else happens.
    assert.equal((await call('POST', '/api/tutorial', { cookie, body: { skip: true } })).data.character.timePoints, view.timePoints);
    assert.equal((await call('GET', '/api/reports', { cookie })).data.reports.length, 1);
  });

  test('skipped halfway, only the first steps not done yet are played', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    const view = (await call('POST', '/api/tutorial', { cookie, body: { skip: true } })).data.character;
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports;
    // The exploration already under way is the first one: skipped and claimed.
    assert.equal(reports.length, 1);
    assert.equal(reports[0].minutes, 5);
    assert.equal(view.timePoints, start - 5 + reports[0].timePoints);
    assert.equal(view.camp.buildings.find((building) => building.id === 'campfire').level, 1);
  });

  // A player on the chat: „Czy można wprowadzić opcję pominięcia instrukcji
  // jak np. przy otwarciu osady? Aby każdą postacią nie trzeba było czytać
  // tego samego”. The switch is the account's, for all its characters.
  test('"Pomijaj objaśnienia narratora" is off at first and kept on the account, not the character', async () => {
    const me = async (as = cookie) => (await call('GET', '/api/me', { cookie: as })).data.user;
    const settings = (body, as = cookie) => call('POST', '/api/tutorial/settings', { cookie: as, body });
    assert.equal((await me()).skipTutorials, false);
    const on = await settings({ skip: true });
    assert.equal(on.status, 200);
    assert.deepEqual(on.data, { skip: true });
    assert.equal((await me()).skipTutorials, true);
    assert.equal(await (await db()).prepare('SELECT skip_tutorials FROM users').first('skip_tutorials'), 1);
    // Signing in on another device brings it along.
    assert.equal((await call('POST', '/api/auth/login', { body: { identifier: 'karol', password: 'tajnehaslo1' } })).data.user.skipTutorials, true);
    // It reads nothing for the character: the page passes each part when it comes.
    assert.deepEqual((await character()).tutorial, []);
    // Only true or false, and only for one's own account.
    assert.equal((await settings({ skip: 'tak' })).data.error.code, 'invalid_settings');
    assert.equal((await settings({ skip: false }, null)).status, 401);
    const other = await signUp('wera');
    assert.equal((await me(other)).skipTutorials, false);
    assert.deepEqual((await settings({ skip: false })).data, { skip: false });
    assert.equal((await me()).skipTutorials, false);
  });

  // "Objaśnij jeszcze raz" in the Samouczki (1039.2 B): a chapter whose
  // moment no state of the game has passed comes again, its lines unread;
  // the others, and a character from before the introduction, cannot.
  test('a chapter of the narrator told again from the Samouczki: its lines unread, only where the data allows', async () => {
    await character();
    const { tutorial } = (await call('GET', '/api/content')).data;
    // The lines kept once read: cards, pointed places and the "once" leads.
    const community = tutorial.lines.filter((line) => line.chapter === 'community' && (line.kind === 'card' || line.kind === 'point' || line.once)).map((line) => line.id);
    const database = await db();
    await database.prepare('UPDATE characters SET tutorial = ?').bind(JSON.stringify(['ending', ...community, 'skills-welcome'])).run();
    const replay = (chapter) => call('POST', '/api/tutorial/replay', { cookie, body: { chapter } });
    const told = await replay('community');
    assert.equal(told.status, 200);
    assert.deepEqual(told.data.character.tutorial, ['ending', 'skills-welcome']);
    assert.equal((await replay('skills')).data.error.code, 'invalid_chapter');
    assert.equal((await replay('nic')).data.error.code, 'invalid_chapter');
    await database.prepare('UPDATE characters SET tutorial = NULL').run();
    assert.equal((await replay('community')).data.error.code, 'no_tutorial');
  });

  test('with "Pomijaj objaśnienia narratora" on, a new character starts as after "Pomiń wprowadzenie"', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const intro = tutorial.lines.filter((line) => (line.kind === 'card' || line.kind === 'point' || line.once) && !line.chapter).map((line) => line.id);
    const first = await character();
    await call('POST', '/api/tutorial/settings', { cookie, body: { skip: true } });
    const made = await newCharacter(cookie, 'mage', 'Wera');
    assert.equal(made.status, 201);
    const view = made.data.character;
    // The introduction is read, its first card too, and no chapter is.
    assert.deepEqual(view.tutorial, intro);
    assert.ok(view.tutorial.includes('ask'));
    // The first steps are played for the player, as by "Pomiń wprowadzenie":
    // the first exploration of 30 minutes in Skraj Wiatrołomów, skipped with
    // Time Points, its report claimed, the first weapon worn and the Ognisko
    // built.
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports;
    assert.equal(reports.length, 1);
    assert.equal(reports[0].areaName, 'Skraj Wiatrołomów');
    assert.equal(reports[0].minutes, 30);
    assert.equal(view.activity, null);
    assert.equal(view.timePoints, start - 30 + reports[0].timePoints);
    assert.equal(view.level, reports[0].levelAfter);
    assert.ok(view.equipment.weapon);
    assert.equal(view.camp.buildings.find((building) => building.id === 'campfire').level, 1);
    assert.equal(view.camp.construction, null);
    assert.deepEqual((await character()).tutorial, intro);
    // The character made before keeps its own introduction as it was.
    const list = (await call('GET', '/api/characters', { cookie })).data.characters;
    await call('POST', '/api/characters/choose', { cookie, body: { id: list.find((one) => one.name === first.name).id } });
    assert.deepEqual((await character()).tutorial, []);
    // Turned off, the next new character has the introduction again.
    await call('POST', '/api/tutorial/settings', { cookie, body: { skip: false } });
    const next = (await newCharacter(cookie, 'archer', 'Jaga')).data.character;
    assert.deepEqual(next.tutorial, []);
    assert.equal(next.level, 1);
  });

  // With the switch on the page passes the parts due one after another,
  // without a tap in between, so the next may go before the server has
  // answered the one before (the code review of 0.1.77: a part was lost and
  // came again).
  test('parts skipped at the same moment all stay read, in the order of the data', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const ids = (chapter) => tutorial.lines.filter((line) => kept(line) && line.chapter === chapter).map((line) => line.id);
    const intro = (await see({ skip: true })).data.character.tutorial;
    const skipped = await Promise.all(['skills', 'professions', 'community'].map((chapter) => see({ skip: true, chapter })));
    assert.deepEqual(skipped.map((answer) => answer.status), [200, 200, 200]);
    assert.deepEqual((await character()).tutorial, [...intro, ...ids('skills'), ...ids('professions'), ...ids('community')]);
  });

  test('the narrator remembers the cards and pointers read, and "Pomiń wprowadzenie" marks them all', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    assert.deepEqual((await see({ card: 'intro' })).data.character.tutorial, ['intro']);
    assert.deepEqual((await see({ card: 'intro' })).data.character.tutorial, ['intro']);
    assert.deepEqual((await see({ card: 'purpose' })).data.character.tutorial, ['intro', 'purpose']);
    assert.deepEqual((await see({ card: 'report-summary' })).data.character.tutorial, ['intro', 'purpose', 'report-summary']);
    assert.equal((await see({ card: 'dragon' })).data.error.code, 'invalid_card');
    // A lead or a tap is done when the game moves on, so it is not kept.
    assert.equal((await see({ card: 'tap-region' })).data.error.code, 'invalid_card');
    assert.equal((await see({ card: 'lead-camp' })).data.error.code, 'invalid_card');
    // A lead marked once, whose tap changes no screen (the wallet), is kept.
    assert.deepEqual((await see({ card: 'wallet' })).data.character.tutorial, ['intro', 'purpose', 'report-summary', 'wallet']);
    const once = (await call('GET', '/api/content')).data.tutorial.lines.filter((line) => (line.kind === 'card' || line.kind === 'point' || line.once) && !line.chapter);
    assert.deepEqual((await see({ skip: true })).data.character.tutorial, once.map((line) => line.id));

    // A character from before the introduction never sees it.
    await (await db()).prepare('UPDATE characters SET tutorial = NULL').run();
    assert.equal((await character()).tutorial, null);
    assert.equal((await see({ card: 'intro' })).data.error.code, 'no_tutorial');
  });

  test('the Umiejętności chapter after the introduction keeps its lines apart', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const intro = tutorial.lines.filter((line) => kept(line) && !line.chapter).map((line) => line.id);
    const chapter = tutorial.lines.filter((line) => kept(line) && line.chapter === 'skills').map((line) => line.id);
    assert.deepEqual(chapter, ['skills-welcome', 'skills-intro', 'skills-paths', 'skills-card', 'skills-choice', 'skills-points', 'skills-evolution', 'skills-ending']);
    // The chapter's lines come after the introduction's ending.
    assert.ok(tutorial.lines.findIndex((line) => line.chapter) > tutorial.lines.findIndex((line) => line.id === 'ending'));
    assert.deepEqual(skipWords(tutorial.chapters.skills), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Umiejętności czekają w zakładce Postać.' });
    // Each class has its own words where the narrator speaks of the class.
    for (const id of ['skills-welcome', 'skills-paths']) {
      const line = tutorial.lines.find((candidate) => candidate.id === id);
      assert.deepEqual(Object.keys(line.classes).sort(), content.classes.map((cls) => cls.id).sort());
      assert.equal(line.text, undefined);
    }
    // "Pomiń wprowadzenie" leaves the chapter for its moment.
    assert.deepEqual((await see({ skip: true })).data.character.tutorial, intro);
    assert.deepEqual((await see({ card: 'skills-welcome' })).data.character.tutorial, [...intro, 'skills-welcome']);
    // A lead of the chapter is not kept.
    assert.equal((await see({ card: 'skills-lead' })).data.error.code, 'invalid_card');
    // The chapter's own "Pomiń" marks only its lines and plays nothing.
    const reports = (await call('GET', '/api/reports', { cookie })).data.reports.length;
    assert.deepEqual((await see({ skip: true, chapter: 'skills' })).data.character.tutorial, [...intro, ...chapter]);
    assert.equal((await call('GET', '/api/reports', { cookie })).data.reports.length, reports);
    // Skipped once more, the introduction keeps the chapter read.
    assert.deepEqual((await see({ skip: true })).data.character.tutorial, [...intro, ...chapter]);
    assert.equal((await see({ skip: true, chapter: 'dragons' })).data.error.code, 'invalid_chapter');
  });

  test('test mode starts the Umiejętności chapter again, with the skills forgotten', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const intro = (await see({ skip: true })).data.character.tutorial;
    await see({ skip: true, chapter: 'skills' });
    await (await db()).prepare(`UPDATE characters SET class_level = 12, skills = '{"power-strike":2}'`).run();
    const before = await character();
    assert.equal(before.skills.points, 1);
    const again = await call('POST', '/api/test/skills-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, intro);
    // The skill is forgotten and its points come back.
    assert.ok(again.data.character.skills.pools.every((pool) => pool.chosen.length === 0));
    assert.equal(again.data.character.skills.points, 3);
  });

  test('the Profesje chapter comes after the Umiejętności and keeps its lines apart', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const ids = (chapter) => tutorial.lines.filter((line) => kept(line) && line.chapter === chapter).map((line) => line.id);
    const intro = tutorial.lines.filter((line) => kept(line) && !line.chapter).map((line) => line.id);
    const chapter = ids('professions');
    assert.deepEqual(chapter, ['professions-welcome', 'professions-intro', 'professions-list', 'professions-ending']);
    // Its lines stand after those of the Umiejętności, which come first.
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('professions-welcome') > at('skills-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.professions), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Profesje czekają w zakładce Profesje.' });
    // The lead to the tab is not kept, and "Pomiń objaśnienie" marks only this chapter.
    await see({ skip: true });
    assert.equal((await see({ card: 'professions-lead' })).data.error.code, 'invalid_card');
    assert.deepEqual((await see({ skip: true, chapter: 'professions' })).data.character.tutorial, [...intro, ...chapter]);
    // The lines read keep the order of the data.
    assert.deepEqual((await see({ skip: true, chapter: 'skills' })).data.character.tutorial, [...intro, ...ids('skills'), ...chapter]);
  });

  test('test mode starts the Profesje chapter again, with the professions kept', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    const intro = (await see({ skip: true })).data.character.tutorial;
    await see({ skip: true, chapter: 'skills' });
    const skills = (await see({ skip: true, chapter: 'professions' })).data.character.tutorial.filter((id) => !id.startsWith('professions-'));
    const professions = '{"herbalism":{"level":3,"xp":20}}';
    await (await db()).prepare('UPDATE characters SET level = 12, professions = ?').bind(professions).run();
    const again = await call('POST', '/api/test/professions-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, skills);
    assert.ok(skills.length > intro.length);
    // Only the narrator starts again: the levels stay.
    const row = await (await db()).prepare('SELECT professions FROM characters').first();
    assert.equal(row.professions, professions);
  });

  test('the Rzemiosło chapter comes after all the others, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const chapter = tutorial.lines.filter((line) => kept(line) && line.chapter === 'crafting').map((line) => line.id);
    assert.deepEqual(chapter, ['crafting-welcome', 'crafting-patterns', 'crafting-ending']);
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('crafting-welcome') > at('community-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.crafting), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Rzemiosło czeka w zakładce Profesje.' });
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'crafting' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/crafting-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('three lines of the introduction say it otherwise on a computer (519)', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const line = (id) => tutorial.lines.find((one) => one.id === id);
    assert.deepEqual(line('tap-region').desktop.text, ['Kliknij Wiatrołomy.']);
    assert.deepEqual(line('tap-start').desktop.text, ['Suwak stoi na trzydziestu minutach. Kliknij „Wyrusz”.']);
    assert.match(line('wallet').desktop.text[0], /a tuż obok resztę zasobów wraz z Punktami Czasu\. Sam zobacz\.$/);
    assert.match(line('wallet').desktop.female.text[0], /Sama zobacz\.$/);
    // The phone keeps its own words.
    assert.deepEqual(line('tap-region').text, ['Stuknij Wiatrołomy.']);
  });

  test('the Wieże chapter (515) comes after the Ewolucja, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'towers');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['towers-welcome', 'card'],
        ['towers-lead', 'lead'],
        ['towers-entries', 'point'],
        ['towers-floor', 'point'],
        ['towers-party', 'point'],
        ['towers-ending', 'card'],
      ],
    );
    // The author's words, as approved: "515 wszystko OK".
    assert.equal(lines[0].text[0], 'Pięćdziesiąty poziom postaci… System otworzył przed Tobą Wieże.');
    assert.equal(lines.at(-1).text[0], 'Wejść masz kilkanaście na dzień, nowe od północy. Wieże pomogą Ci też uzupełnić dawne wpisy Bestiariusza.');
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('towers-welcome') > at('evolution-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.towers), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Wieże czekają w zakładce Walka.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'towers' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/towers-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('the Górnictwo and Jubilerstwo chapter (557) comes after the Wieże, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'mining');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['mining-welcome', 'card'],
        ['mining-lead', 'lead'],
        ['mining-dig', 'point'],
        ['mining-jewels', 'point'],
        ['mining-setting', 'point'],
        ['mining-ending', 'card'],
      ],
    );
    // The author's words, as approved (557, with 557.3 as the author wrote it).
    assert.equal(lines[0].text[0], 'Dwudziesty piąty poziom postaci… System otworzył przed Tobą Górnictwo i Jubilerstwo.');
    assert.equal(lines[2].text[0], 'W Kopalni wydobędziesz kamienie szlachetne i kruszce. Po drodze Twój kilof trafi też na żyły złota.');
    assert.equal(lines.at(-1).text[0], 'Rzadsze kamienie leżą głębiej. Każdy nowy poziom Górnictwa odsłoni Ci kolejne.');
    assert.ok(lines.every((line) => line.voice === `audio/narration/${line.id}.mp3`));
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('mining-welcome') > at('towers-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.mining), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Górnictwo i Jubilerstwo czekają w zakładce Profesje.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'mining' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/mining-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('the Portale chapter (738) comes after the Górnictwo, as the author wrote it, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'portals');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['portals-welcome', 'card'],
        ['portals-lead', 'lead'],
        ['portals-lands', 'point'],
        ['portals-stages', 'point'],
        ['portals-sweep', 'card'],
      ],
    );
    // 738.1 and 738.2 as proposed, 738.3-738.5 as the author wrote them.
    assert.equal(lines[0].text[0], 'Piąty poziom postaci… System otworzył przed Tobą Portale.');
    assert.equal(lines[2].text[0], 'W każdym Portalu przeniesiesz się do innej krainy, która da Ci odpowiednie surowce.');
    assert.equal(lines.at(-1).text[0], 'Możesz czyścić również pokonany wcześniej stopień bez walki – pięć razy dziennie, zgarniając niezbędne zasoby.');
    // The takes the author accepted on the listening page (740).
    assert.ok(lines.every((line) => line.voice === `audio/narration/${line.id}.mp3`));
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('portals-welcome') > at('mining-ending'));
    assert.deepEqual(skipWords(tutorial.chapters.portals), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Portale czekają w zakładce Walka.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'portals' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/portals-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('the Labirynt chapter (878) comes after the Portale, as the author accepted it, and test mode starts it again', async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const kept = (line) => line.kind === 'card' || line.kind === 'point' || line.once;
    const lines = tutorial.lines.filter((line) => line.chapter === 'labyrinth');
    assert.deepEqual(
      lines.map((line) => [line.id, line.kind]),
      [
        ['labyrinth-welcome', 'card'],
        ['labyrinth-lead', 'lead'],
        ['labyrinth-map', 'point'],
        ['labyrinth-wounds', 'point'],
        ['labyrinth-levels', 'point'],
        ['labyrinth-guardians', 'point'],
      ],
    );
    // 878.1-878.6 as the author accepted them.
    assert.equal(lines[0].text[0], 'Trzydziesty poziom postaci… System otworzył przed Tobą Labirynt.');
    assert.equal(lines.at(-1).text[0], 'Strażnicy strzegą Artefaktów. Pierwszy pokonany strażnik otworzy Ci Rdzeń.');
    // The takes the author accepted on the review page (880).
    assert.ok(lines.every((line) => line.voice === `audio/narration/${line.id}.mp3`));
    const at = (id) => tutorial.lines.findIndex((line) => line.id === id);
    assert.ok(at('labyrinth-welcome') > at('portals-sweep'));
    assert.deepEqual(skipWords(tutorial.chapters.labyrinth), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Labirynt czeka w Osadzie, w Sali prób.' });
    const chapter = lines.filter(kept).map((line) => line.id);
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'labyrinth' })).data.character.tutorial;
    assert.deepEqual(read, [...before, ...chapter]);
    const again = await call('POST', '/api/test/labyrinth-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  test('test mode starts the Społeczność chapter again', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    const read = (await see({ skip: true, chapter: 'community' })).data.character.tutorial;
    assert.ok(read.includes('community-ending'));
    const again = await call('POST', '/api/test/community-tour', { cookie });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.character.tutorial, before);
  });

  // "Testuj samouczki" has the lines of the places too: the Gildia's (its
  // tabs and its Wyprawa, 646) all together, the Warownia (647) and each
  // place of 6.11.2026 on its own (664).
  test('test mode tells the Gildia, the Warownia and the other places again', async () => {
    const see = (body) => call('POST', '/api/tutorial', { cookie, body });
    await see({ skip: true });
    const before = (await see({ skip: true, chapter: 'skills' })).data.character.tutorial;
    for (const [chapter, lines] of [
      ['guild', ['guild-tabs', 'guild-seat', 'guild-beast', 'guild-trials', 'guild-requests', 'guild-exchange', 'guild-expedition']],
      ['fortress', ['fortress-welcome']],
      ['party', ['party-intro']],
      ['cornerstone', ['fortress-stone']],
      ['hard-hunt', ['hard-hunt']],
      ['account-chest', ['account-chest']],
      ['faint', ['faint-first']],
    ]) {
      const read = (await see({ skip: true, chapter })).data.character.tutorial;
      assert.deepEqual(read, [...before, ...lines], chapter);
      const again = await call('POST', `/api/test/${chapter}-tour`, { cookie });
      assert.equal(again.status, 200, chapter);
      assert.deepEqual(again.data.character.tutorial, before);
    }
  });

  // The author's lines of 6.11.2026, in his words, each with its recording
  // named after it: one more at the end of the introduction, the Gildia's
  // tabs before its Wyprawa, and each other place a part of its own.
  test("the narrator's lines of 6.11.2026 stand where they are told", async () => {
    const { tutorial } = (await call('GET', '/api/content')).data;
    const line = (id) => tutorial.lines.find((one) => one.id === id);
    const at = (id) => tutorial.lines.findIndex((one) => one.id === id);
    const fresh = ['shop-system', 'guild-tabs', 'guild-seat', 'guild-beast', 'guild-trials', 'guild-requests', 'guild-exchange', 'party-intro', 'fortress-stone', 'hard-hunt', 'account-chest', 'faint-first'];
    // The Przymierze's line (1296) is silent until the author accepts its
    // new recording: the one before told of a leader and of ten levels.
    for (const id of fresh) {
      assert.equal(line(id).kind, 'point', id);
      assert.equal(line(id).voice, id === 'party-intro' ? undefined : `audio/narration/${id}.mp3`, id);
    }
    // The introduction one line longer: the Sklep Systemu after the Encyklopedia.
    assert.equal(line('shop-system').chapter, undefined);
    assert.equal(at('shop-system'), at('encyclopedia') + 1);
    assert.equal(at('ending'), at('shop-system') + 1);
    assert.deepEqual(line('shop-system').text, ['Punkty Systemu wydasz w Sklepie Systemu. Kupisz w nim ozdoby, które zmieniają wygląd.']);
    // The Gildia: its tabs first, its Wyprawa last.
    const guild = tutorial.lines.filter((one) => one.chapter === 'guild').map((one) => one.id);
    assert.deepEqual(guild, ['guild-tabs', 'guild-seat', 'guild-beast', 'guild-trials', 'guild-requests', 'guild-exchange', 'guild-expedition']);
    assert.deepEqual(skipWords(tutorial.chapters.guild), { skipLabel: 'Pomiń objaśnienie', skippedText: 'Objaśnienie pominięte. Gildia czeka w Społeczności, w zakładce Gildia.' });
    assert.deepEqual(line('guild-tabs').text, ['Każda zakładka to inna wspólna sprawa gildii. Kropka przy zakładce powie Ci, że coś tam na Ciebie czeka.']);
    assert.deepEqual(line('guild-exchange').text, ['Tu wymienisz zasoby z innymi członkami gildii, także na złoto.']);
    // The other places, each the only line of its part.
    for (const [chapter, id] of [
      ['party', 'party-intro'],
      ['cornerstone', 'fortress-stone'],
      ['hard-hunt', 'hard-hunt'],
      ['account-chest', 'account-chest'],
      ['faint', 'faint-first'],
    ]) {
      assert.deepEqual(tutorial.lines.filter((one) => one.chapter === chapter).map((one) => one.id), [id], chapter);
    }
    // The Zbieracz Systemu has no line since 0.2.26: the player finds him alone.
    assert.equal(line('system-collector'), undefined);
    assert.equal(tutorial.chapters['system-collector'], undefined);
    assert.deepEqual(line('party-intro').text, ['Przymierze to do trzech wędrowców. Każdy z was wyrusza, kiedy chce: zaznacz nad „Wyrusz” „Z przymierzem”, a System przywoła echa sprzymierzeńców. Ich poziomy klasy mogą się różnić od Twojego najwyżej o trzydzieści, a powyżej setnego poziomu o pięćdziesiąt.']);
    assert.deepEqual(line('faint-first').text, ['Po porażce nic z wyprawy nie zostaje, a System odbiera jeszcze część doświadczenia. Zanim znów wyruszysz, sprawdź zagrożenie i odpocznij.']);
    // The two cards changed (their recordings come anew).
    assert.match(line('professions-list').text[0], / Na pozostałe profesje przyjdzie jeszcze czas\.$/);
    assert.equal(line('skills-choice').text[1], 'Od jedenastego poziomu klasy możesz dobrać ścieżkę poboczną – za jeden Punkt Umiejętności. Trzecia ścieżka się wtedy zamknie.');
  });

  test('"Testuj samouczki": the character waits aside while a test character goes through the introduction', async () => {
    const own = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal((await call('GET', '/api/test/tutorials', { cookie })).data.parked, null);
    const parked = await call('POST', '/api/test/introduction', { cookie });
    assert.equal(parked.status, 200);
    assert.deepEqual(parked.data.parked, { name: own.name });
    assert.equal((await call('GET', '/api/character', { cookie })).data.error.code, 'no_character');
    // The test character may even have the same name, and starts the introduction.
    await newCharacter(cookie, 'mage', own.name);
    const test = (await call('GET', '/api/character', { cookie })).data.character;
    assert.equal(test.classId, 'mage');
    assert.deepEqual(test.tutorial, []);
    assert.equal((await call('POST', '/api/test/introduction', { cookie })).data.error.code, 'parked');
    const back = await call('POST', '/api/test/back', { cookie });
    assert.equal(back.status, 200);
    assert.equal(back.data.character.name, own.name);
    assert.equal(back.data.character.classId, own.classId);
    assert.equal((await call('GET', '/api/test/tutorials', { cookie })).data.parked, null);
    assert.equal((await call('POST', '/api/test/back', { cookie })).data.error.code, 'not_parked');
  });
});

describe('Stół rozbiórki', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const craft = (body) => call('POST', '/api/craft/materials', { cookie, body });
  const salvage = (id) => call('POST', `/api/items/${id}/salvage`, { cookie });
  const salvageMany = (ids) => call('POST', '/api/items/salvage', { cookie, body: { ids } });
  const tableAt = async (level) =>
    (await db())
      .prepare(
        "INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', ?, 0, 1 FROM characters WHERE true ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level",
      )
      .bind(level)
      .run();
  const stockMaterials = async (materials) => (await db()).prepare('UPDATE characters SET materials = ?').bind(JSON.stringify(materials)).run();
  // The table's queue moved `minutes` into the past, as if they had passed.
  async function wait(minutes) {
    const database = await db();
    const { crafting } = await database.prepare('SELECT crafting FROM characters').first();
    const shift = (order) => ({ ...order, startsAt: order.startsAt - minutes * 60000, endsAt: order.endsAt - minutes * 60000 });
    await database.prepare('UPDATE characters SET crafting = ?').bind(JSON.stringify(JSON.parse(crafting).map(shift))).run();
  }
  async function bagItem(rarityId = 'rare', level = 25) {
    const item = generateItem({ baseId: 'helmet', level, rarityId }, createRng('rozbiórka'), content);
    const { meta } = await (await db())
      .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters')
      .bind(JSON.stringify(item))
      .run();
    return { id: meta.last_row_id, item };
  }
  const parts = (view, id) => view.crafting.parts.find((part) => part.id === id).count;

  test('creatures leave materials, which wait at the table', async () => {
    // Four-hour explorations open at level 50.
    await (await db()).prepare('UPDATE characters SET level = 50, class_level = 2').run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    const found = report.summary.materials.map(({ key, count }) => [key, count]).sort();
    assert.ok(found.length > 0);
    assert.deepEqual(after.crafting.materials.map(({ key, count }) => [key, count]).sort(), found);
    assert.equal(after.crafting.pace, 0);
    // The fights name their materials, and items came only in chests.
    assert.deepEqual(report.fights.flatMap((fight) => fight.materials.map(({ key, count }) => [key, count])).length > 0, true);
    assert.ok(report.entries.some((entry) => /skrzyni|skrzynk|kuferek/.test(entry.text)));
  });

  test('the scrapper buys materials, 10 gold a piece times the rarity\'s factor (584 B), more with the Skup złomu', async () => {
    await stockMaterials({ 'wolf-pelt:common': 5, 'wolf-pelt:rare': 2 });
    await (await db()).prepare('UPDATE characters SET gold = 0').run();
    const sell = (body) => call('POST', '/api/materials/sell', { cookie, body });
    const stacks = (view) => view.crafting.materials.map((material) => [material.key, material.count, material.price]);
    assert.deepEqual(stacks(await character()), [
      ['wolf-pelt:common', 5, 10],
      ['wolf-pelt:rare', 2, 20],
    ]);
    assert.equal((await sell({ key: 'wolf-pelt:rare', count: 3 })).data.error.code, 'invalid_count');
    assert.equal((await sell({ key: 'wolf-pelt:rare', count: 0 })).data.error.code, 'invalid_count');
    assert.equal((await sell({ key: 'wolf-pelt:epic', count: 1 })).data.error.code, 'no_materials');
    assert.equal((await sell({ key: 'constructor:common', count: 1 })).data.error.code, 'no_materials');
    const sold = await sell({ key: 'wolf-pelt:common', count: 3 });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { count: 3, gold: 30 });
    assert.equal(sold.data.character.gold, 30);
    // The Skup złomu at level 5 pays half as much again.
    await (await db())
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'scrap-bench', 5, 0, 1 FROM characters")
      .run();
    assert.deepEqual(stacks(await character()), [
      ['wolf-pelt:common', 2, 15],
      ['wolf-pelt:rare', 2, 30],
    ]);
    const more = await sell({ key: 'wolf-pelt:rare', count: 2 });
    assert.deepEqual(more.data.sold, { count: 2, gold: 60 });
    assert.equal(more.data.character.gold, 90);
    assert.deepEqual(stacks(more.data.character), [['wolf-pelt:common', 2, 15]]);
  });

  test('without the table nothing is made; with it, materials become parts in time, for free', async () => {
    await stockMaterials({ 'wolf-pelt:common': 60, 'boar-tusk:rare': 1 });
    const none = await craft({ all: true });
    assert.deepEqual([none.status, none.data.error.code], [409, 'no_table']);
    await tableAt(1);
    const before = await character();
    const { status, data } = await craft({ keys: ['wolf-pelt:common'] });
    assert.deepEqual([status, data.ordered], [200, 1]);
    const view = data.character.crafting;
    assert.deepEqual(view.materials.map((material) => material.key), ['boar-tusk:rare']);
    // 60 parts of 5 minutes, a twentieth of that (minutesFactor), 10% faster at level 1: 14 minutes.
    const [order] = view.queue;
    assert.deepEqual([order.name, order.count, order.part, order.parts, (order.endsAt - order.startsAt) / 60000], ['Skóra wilka', 60, 'Ścinki', 60, 14]);
    assert.deepEqual([data.character.gold, data.character.resources], [before.gold, before.resources]);
    assert.equal(parts(data.character, 'scraps'), 0);
    await wait(14);
    const later = await character();
    assert.deepEqual([later.crafting.queue.length, parts(later, 'scraps')], [0, 60]);
    // The next order counts from now, and the parts made stay: one tusk
    // takes the least, a minute.
    const tusk = (await craft({ all: true })).data.character.crafting.queue[0];
    assert.equal(tusk.endsAt - tusk.startsAt, 60000);
    await wait(1);
    const last = await character();
    assert.deepEqual([parts(last, 'scraps'), parts(last, 'straps'), last.crafting.materials.length], [60, 1, 0]);
  });

  test('the table takes higher rarities with its levels, and a stack too rare waits', async () => {
    await tableAt(1);
    await stockMaterials({ 'wolf-pelt:common': 2, 'lynx-fur:unique': 1 });
    const rare = await craft({ keys: ['lynx-fur:unique'] });
    assert.deepEqual([rare.status, rare.data.error.code], [409, 'too_rare']);
    assert.match(rare.data.error.message, /na poziomie 2\./);
    const view = (await character()).crafting;
    assert.deepEqual([view.level, view.maxRarity], [1, 'rare']);
    assert.deepEqual(view.materials.map(({ key, needs, minutes }) => [key, needs, minutes === null]), [
      ['wolf-pelt:common', null, false],
      ['lynx-fur:unique', 2, true],
    ]);
    const { data } = await craft({ all: true });
    assert.deepEqual([data.ordered, data.skipped], [1, 1]);
    // An item takes the same levels: an epic one from level 3.
    const { id } = await bagItem('epic', 10);
    assert.equal((await character()).bag[0].salvage.needs, 3);
    const early = await salvage(id);
    assert.deepEqual([early.status, early.data.error.code], [409, 'too_rare']);
    await tableAt(3);
    assert.equal((await salvage(id)).status, 200);
  });

  test('from level 6 an order may bring extra parts, which come when it ends and show only then', async () => {
    await tableAt(10);
    await stockMaterials({ 'wolf-pelt:common': 40 });
    const { data } = await craft({ all: true });
    // A quarter of a part for each of the 40 at level 10, drawn with the
    // order but not shown before it ends: taken off and ordered again, it
    // would be drawn anew.
    const [order] = data.character.crafting.queue;
    assert.deepEqual([order.parts, order.bonus], [40, undefined]);
    const { crafting } = await (await db()).prepare('SELECT crafting FROM characters').first();
    assert.equal(JSON.parse(crafting)[0].bonus, 10);
    await wait((order.endsAt - order.startsAt) / 60000);
    assert.equal(parts(await character(), 'scraps'), 50);
  });

  test('the Runy made before the rename become Odłamki (now Okruchy kryształu), kept and on the table', async () => {
    const database = await db();
    const order = { id: 'a1', kind: 'item', name: 'Miecz', rarity: 'epic', partId: 'runes', parts: 2, startsAt: 0, endsAt: Date.now() + 3600000 };
    await database.prepare('UPDATE characters SET parts = ?, crafting = ?').bind(JSON.stringify({ runes: 3, scraps: 1 }), JSON.stringify([order])).run();
    const migration = readFileSync('migrations/0017_shards.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    assert.deepEqual(JSON.parse((await database.prepare('SELECT parts FROM characters').first()).parts), { scraps: 1, shards: 3 });
    const view = await character();
    assert.deepEqual([parts(view, 'shards'), parts(view, 'scraps'), view.crafting.queue[0].part], [3, 1, 'Okruchy kryształu']);
  });

  test('as many pieces of a stack as chosen go on the table, and the rest stays', async () => {
    await tableAt(1);
    await stockMaterials({ 'wolf-pelt:common': 5 });
    // One piece of five (the author: "Powinna być mozliwosc przerobienia
    // pojedynczej sztuki danego materiału").
    const { status, data } = await craft({ key: 'wolf-pelt:common', count: 1 });
    assert.equal(status, 200);
    const [order] = data.character.crafting.queue;
    assert.deepEqual([order.count, order.parts], [1, 1]);
    assert.deepEqual(
      data.character.crafting.materials.map(({ key, count }) => [key, count]),
      [['wolf-pelt:common', 4]],
    );
    // Then three more as a second order; never more than there are, nor none.
    assert.equal((await craft({ key: 'wolf-pelt:common', count: 3 })).data.character.crafting.queue[1].parts, 3);
    for (const count of [2, 0, 1.5, '1', undefined]) {
      const wrong = await craft({ key: 'wolf-pelt:common', count });
      assert.deepEqual([wrong.status, wrong.data.error.code], [400, 'invalid_count'], String(count));
    }
    assert.equal((await craft({ key: 'bear-hide:common', count: 1 })).data.error.code, 'no_materials');
    assert.deepEqual((await character()).crafting.materials.map(({ count }) => count), [1]);
  });

  test('"Przerób wszystko" takes every stack while the queue has room', async () => {
    await tableAt(5);
    await stockMaterials(Object.fromEntries(content.materials.map((material) => [`${material.id}:${material.rarity}`, 2])));
    const { data } = await craft({ all: true });
    const limit = content.balance.crafting.queueLimit;
    assert.equal(data.ordered, limit);
    assert.equal(data.character.crafting.materials.length, content.materials.length - limit);
    const full = await craft({ all: true });
    assert.deepEqual([full.status, full.data.error.code], [409, 'queue_full']);
  });

  test('an item from the bag is taken apart into parts of its rarity', async () => {
    await tableAt(1);
    const { id, item } = await bagItem('rare', 25);
    const { status, data } = await salvage(id);
    assert.equal(status, 200);
    // 2 + 25 / 10: 4 Rzemienie, 8 minutes each, a twentieth of that
    // (minutesFactor), 10% faster: 1.45 minutes, a minute.
    assert.deepEqual([data.salvage.name, data.salvage.part, data.salvage.parts], [itemName(item, content), 'Rzemienie', 4]);
    assert.equal(data.character.bag.length, 0);
    assert.equal(data.character.crafting.queue[0].endsAt - data.character.crafting.queue[0].startsAt, 60000);
    assert.equal((await salvage(id)).status, 404);
    await wait(1);
    assert.equal(parts(await character(), 'straps'), 4);
  });

  test('two taps on "Rozbierz" make one order', async () => {
    await tableAt(1);
    const { id } = await bagItem();
    const taps = await Promise.all([salvage(id), salvage(id)]);
    const [won, lost] = taps.sort((a, b) => a.status - b.status);
    assert.equal(won.status, 200);
    assert.ok([404, 409].includes(lost.status), `${lost.status}`);
    const view = await character();
    assert.equal(view.crafting.queue.length, 1);
    assert.equal(view.bag.length, 0);
  });

  test('"Rozbierz kilka": several items at once, one order for each kind of part, the parts and the time as one by one', async () => {
    await tableAt(1);
    const first = await bagItem('rare', 25);
    const common = await bagItem('common', 3);
    const second = await bagItem('rare', 25);
    const { status, data } = await salvageMany([first.id, common.id, second.id]);
    assert.equal(status, 200);
    assert.equal(data.salvaged.count, 3);
    assert.deepEqual(
      data.salvaged.orders.map(({ part, parts }) => [part, parts]),
      [
        ['Rzemienie', 8],
        ['Ścinki', 2],
      ],
    );
    assert.equal(data.character.bag.length, 0);
    const [straps, scraps] = data.character.crafting.queue;
    // Two rare items in one order of 4 + 4 Rzemienie, a minute each as one
    // by one (8 minutes a part, a twentieth of that, 10% faster); the common
    // one alone, with its name: 2 Ścinki, the least, a minute.
    assert.deepEqual([straps.name, straps.count, straps.parts, straps.endsAt - straps.startsAt], ['Przedmioty', 2, 8, 2 * 60000]);
    assert.deepEqual([scraps.name, scraps.count, scraps.parts, scraps.endsAt - scraps.startsAt], [itemName(common.item, content), 1, 2, 60000]);
    assert.equal(scraps.startsAt, straps.endsAt);
    assert.equal((await salvageMany([first.id])).status, 404);
    await wait(3);
    const after = await character();
    assert.deepEqual([parts(after, 'straps'), parts(after, 'scraps'), after.crafting.queue.length], [8, 2, 0]);
  });

  test('"Rozbierz kilka" takes all the marked items or none', async () => {
    await tableAt(1);
    const kept = await bagItem('rare', 25);
    const worn = await bagItem('common', 3);
    await call('POST', `/api/items/${worn.id}/equip`, { cookie });
    const epic = await bagItem('epic', 10);
    const refused = async (ids) => {
      const { status, data } = await salvageMany(ids);
      return [status, data.error.code];
    };
    assert.deepEqual(await refused([kept.id, worn.id]), [409, 'equipped']);
    assert.deepEqual(await refused([kept.id, 999999]), [404, 'item_not_found']);
    assert.deepEqual(await refused([kept.id, epic.id]), [409, 'too_rare']);
    assert.deepEqual(await refused([]), [400, 'invalid_items']);
    assert.deepEqual(await refused(['1']), [400, 'invalid_items']);
    const view = await character();
    assert.deepEqual([view.crafting.queue.length, view.bag.length], [0, 2]);
  });

  test('"Rozbierz kilka" needs the Stół rozbiórki built in the camp', async () => {
    const ids = [(await bagItem()).id, (await bagItem()).id];
    const { status, data } = await salvageMany(ids);
    assert.deepEqual([status, data.error.code], [409, 'no_table']);
    const view = await character();
    assert.deepEqual([view.crafting.pace, view.crafting.queue.length, view.bag.length], [0, 0, 2]);
  });

  test('"Rozbierz kilka" twice at once makes the orders once', async () => {
    await tableAt(1);
    const ids = [(await bagItem()).id, (await bagItem()).id];
    const taps = await Promise.all([salvageMany(ids), salvageMany(ids)]);
    const [won, lost] = taps.sort((a, b) => a.status - b.status);
    assert.equal(won.status, 200);
    assert.ok([404, 409].includes(lost.status), `${lost.status}`);
    const view = await character();
    assert.deepEqual([view.crafting.queue.length, view.crafting.queue[0].count, view.bag.length], [1, 2, 0]);
  });

  test('"Rozbierz kilka" needs a place in the queue for each kind of part', async () => {
    await tableAt(1);
    // One order fewer than the queue takes waiting (29 of 30), each an hour more.
    const hour = 3600000;
    const waiting = Array.from({ length: content.balance.crafting.queueLimit - 1 }, (_, index) => ({
      id: `w${index}`,
      kind: 'material',
      key: 'wolf-pelt:common',
      count: 1,
      partId: 'scraps',
      parts: 1,
      bonus: 0,
      startsAt: Date.now() + index * hour,
      endsAt: Date.now() + (index + 1) * hour,
    }));
    await (await db()).prepare('UPDATE characters SET crafting = ?').bind(JSON.stringify(waiting)).run();
    const rares = [(await bagItem('rare', 25)).id, (await bagItem('rare', 25)).id];
    const common = (await bagItem('common', 3)).id;
    const two = await salvageMany([...rares, common]);
    assert.deepEqual([two.status, two.data.error.code], [409, 'queue_full']);
    assert.match(two.data.error.message, /potrzebują ich: 2, a wolne miejsca w kolejce: 1/);
    assert.equal((await salvageMany(rares)).status, 200);
    const full = await salvageMany([common]);
    assert.deepEqual([full.status, full.data.error.code], [409, 'queue_full']);
    assert.match(full.data.error.message, /pełna/);
    assert.equal((await character()).bag.length, 1);
  });

  test('a worn item cannot be taken apart; one in the bag can, also during an exploration, and the table works on', async () => {
    await tableAt(1);
    const { id } = await bagItem('common', 3);
    await call('POST', `/api/items/${id}/equip`, { cookie });
    assert.equal((await salvage(id)).data.error.code, 'equipped');
    await call('POST', `/api/items/${id}/unequip`, { cookie });
    await stockMaterials({ 'fox-pelt:common': 1 });
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    assert.equal((await salvage(id)).status, 200);
    assert.equal((await craft({ all: true })).status, 200);
  });

  test('"Pomiń czas" at the table in test mode ends every order', async () => {
    await tableAt(1);
    await stockMaterials({ 'wolf-pelt:common': 2, 'fox-pelt:rare': 1 });
    await craft({ all: true });
    const skipped = await call('POST', '/api/test/skip-craft', { cookie });
    assert.equal(skipped.status, 200);
    assert.deepEqual([skipped.data.character.crafting.queue.length, parts(skipped.data.character, 'scraps'), parts(skipped.data.character, 'straps')], [0, 2, 1]);
  });
});

describe('Bestiariusz', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const fought = (report) => [...new Set(report.fights.flatMap((fight) => fight.enemies.map((enemy) => enemy.monsterId)))].sort();
  async function hunt() {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    await finishHunt();
    return (await call('POST', '/api/hunts/claim', { cookie })).data;
  }

  test('every inner region lists its creatures, and those fought become known', async () => {
    const { data } = await call('GET', '/api/content');
    const edge = data.regions[0].areas.find((area) => area.id === 'windfalls-edge');
    assert.deepEqual(edge.dangers.map((danger) => danger.monsterId), ['wolf', 'badger', 'squirrel', 'grass-snake', 'wisp']);
    assert.deepEqual([edge.dangers[0].name, edge.dangers[0].minLevel, edge.dangers[0].maxLevel], ['Wilk', 1, 5]);
    assert.deepEqual(edge.dangers.at(-1).elite, true);
    // Each with its chance of coming in a fight, met or not.
    const chances = meetingChances(content.areasById['windfalls-edge'], content);
    assert.deepEqual(edge.dangers.map((danger) => danger.chance), edge.dangers.map((danger) => chances.get(danger.monsterId)));
    assert.ok(data.regions.every((region) => region.areas.every((area) => area.dangers.every((danger) => danger.chance > 0))));
    // The whole land's list: every creature of its inner regions, no chances.
    assert.equal(data.regions[0].dangers.length, 23);
    assert.ok(data.regions[0].dangers.every((danger) => danger.chance === undefined && danger.name));
    // Its weak points and resistances (1074 A): the share of more damage
    // and the resistance at the middle of its levels; the page turns it into
    // a percent against the character's level with resistK.
    const places = data.regions.flatMap((region) => region.areas);
    const all = places.flatMap((area) => area.dangers);
    for (const danger of all) {
      const monster = content.monstersById[danger.monsterId];
      const middle = Math.round((danger.minLevel + danger.maxLevel) / 2);
      assert.deepEqual(danger.weak, monster.weaknesses);
      const resist = monster.resistances && Object.fromEntries(Object.entries(monster.resistances).map(([element, value]) => [element, Math.round(value.base + value.perLevel * (middle - 1))]));
      assert.deepEqual(danger.resist, resist);
    }
    assert.ok(all.some((danger) => danger.weak) && all.some((danger) => danger.resist));
    assert.deepEqual(data.resistK, { base: content.balance.combat.kBase, perLevel: content.balance.combat.kPerLevel });
    assert.deepEqual((await call('GET', '/api/character', { cookie })).data.character.met, []);
    const { report, character } = await hunt();
    assert.ok(fought(report).length > 0);
    assert.deepEqual([...character.met].sort(), fought(report));
  });

  test('characters made before know the creatures of the reports they keep', async () => {
    const { report } = await hunt();
    const database = await db();
    await database.prepare('ALTER TABLE characters DROP COLUMN met').run();
    const migration = readFileSync('migrations/0018_met_monsters.sql', 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    const { character } = (await call('GET', '/api/character', { cookie })).data;
    assert.deepEqual([...character.met].sort(), fought(report));
  });

  test('its chest opens once every creature of the inner region is met, once', async () => {
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.regions[0].areas[0].chest, { gold: 30, timePoints: 5, systemPoints: 20 });
    const open = (area) => call('POST', '/api/bestiary/chest', { cookie, body: { area } });
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual(before.bestiary, []);
    assert.equal((await open('nowhere')).status, 404);
    const database = await db();
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(['wolf', 'badger'])).run();
    const shut = await open('windfalls-edge');
    assert.deepEqual([shut.status, shut.data.error.code], [409, 'not_ready']);
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(['wolf', 'badger', 'squirrel', 'grass-snake', 'wisp'])).run();
    const opened = await open('windfalls-edge');
    assert.equal(opened.status, 200);
    assert.deepEqual(opened.data.chest, { gold: 30, timePoints: 5, systemPoints: 20 });
    assert.equal(opened.data.character.gold, before.gold + 30);
    assert.equal(opened.data.character.timePoints, before.timePoints + 5);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 20);
    assert.deepEqual(opened.data.character.bestiary, ['windfalls-edge']);
    const again = await open('windfalls-edge');
    assert.deepEqual([again.status, again.data.error.code], [409, 'opened']);
    // Another inner region's list is not full with these.
    assert.equal((await open('fox-ravines')).data.error.code, 'not_ready');
  });

  test("a whole land's chest opens once every creature of its inner regions is met, once", async () => {
    const { data } = await call('GET', '/api/content');
    assert.deepEqual(data.regions[0].chest, { gold: 305, timePoints: 56, systemPoints: 25 });
    const open = (region) => call('POST', '/api/bestiary/chest', { cookie, body: { region } });
    assert.equal((await open('moon')).status, 404);
    const all = data.regions[0].dangers.map((danger) => danger.monsterId);
    const database = await db();
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(all.slice(0, -1))).run();
    const shut = await open('windfalls');
    assert.deepEqual([shut.status, shut.data.error.code], [409, 'not_ready']);
    assert.match(shut.data.error.message, /tej krainy/);
    await database.prepare('UPDATE characters SET met = ?, bestiary = ?').bind(JSON.stringify(all), '[]').run();
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    const opened = await open('windfalls');
    assert.equal(opened.status, 200);
    assert.deepEqual(opened.data.chest, { gold: 305, timePoints: 56, systemPoints: 25 });
    assert.equal(opened.data.character.gold, before.gold + 305);
    assert.equal(opened.data.character.timePoints, before.timePoints + 56);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 25);
    assert.deepEqual(opened.data.character.bestiary, ['windfalls']);
    assert.equal((await open('windfalls')).data.error.code, 'opened');
    // The inner regions' chests stay to open on their own.
    assert.equal((await call('POST', '/api/bestiary/chest', { cookie, body: { area: 'windfalls-edge' } })).status, 200);
  });

  test('a chest opened before new creatures joined its list opens again once they are met', async () => {
    const database = await db();
    const open = () => call('POST', '/api/bestiary/chest', { cookie, body: { area: 'windfalls-edge' } });
    // Opened before the Wiewiórka and the Zaskroniec came: kept by id alone.
    await database.prepare('UPDATE characters SET met = ?, bestiary = ?').bind(JSON.stringify(['wolf', 'badger', 'wisp']), '["windfalls-edge"]').run();
    assert.deepEqual((await call('GET', '/api/character', { cookie })).data.character.bestiary, []);
    assert.equal((await open()).data.error.code, 'not_ready');
    await database.prepare('UPDATE characters SET met = ?').bind(JSON.stringify(['wolf', 'badger', 'wisp', 'squirrel', 'grass-snake'])).run();
    const before = (await call('GET', '/api/character', { cookie })).data.character;
    const opened = await open();
    assert.equal(opened.status, 200);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 20);
    assert.deepEqual(opened.data.character.bestiary, ['windfalls-edge']);
    const { bestiary } = await database.prepare('SELECT bestiary FROM characters').first();
    assert.deepEqual(JSON.parse(bestiary), ['windfalls-edge:5']);
    assert.equal((await open()).data.error.code, 'opened');
  });

  test('chests opened before the Punkty Systemu get them once, by the migration', async () => {
    const database = await db();
    await database.prepare(`UPDATE characters SET bestiary = '["windfalls-edge","fox-ravines"]', system_points = 3`).run();
    const migration = readFileSync('migrations/0034_bestiary_system_points.sql', 'utf8').replace(/--.*$/gm, '').trim();
    await database.prepare(migration).run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.systemPoints, 3 + 2 * 20);
  });
});

describe('Awans', () => {
  test('a new character or class level heals fully when the report is claimed', async () => {
    const cookie = await signUp();
    await newCharacter(cookie, 'warrior');
    // One XP short of level 2: the fights hurt, and the level heals.
    await (await db()).prepare('UPDATE characters SET xp = ?').bind(xpToNext(1, content) - 1).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    await finishHunt();
    const { report, character } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.ok(character.level >= 2);
    assert.equal(character.hp, character.maxHp);
    assert.ok(report.system.includes('Awansowałaś. Twoje HP i Mana odnowiły się.'));
  });
});

describe('Zadania od narratora', () => {
  let cookie;
  beforeEach(async () => {
    cookie = await signUp();
    await newCharacter(cookie, 'warrior');
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const claim = (period, index) => call('POST', '/api/quests/claim', { cookie, body: { period, index } });
  const claimAll = (period) => call('POST', '/api/quests/claim-all', { cookie, body: { period } });
  const chest = (period) => call('POST', '/api/quests/chest', { cookie, body: { period } });
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT quests FROM characters').first()).quests);
  const store = async (quests) => (await db()).prepare('UPDATE characters SET quests = ?').bind(JSON.stringify(quests)).run();
  // The Stół rozbiórki's orders all done a minute ago.
  async function tableDone() {
    const database = await db();
    const { crafting } = await database.prepare('SELECT crafting FROM characters').first();
    const ended = JSON.parse(crafting).map((order) => ({ ...order, endsAt: Date.now() - 60000 }));
    await database.prepare('UPDATE characters SET crafting = ?').bind(JSON.stringify(ended)).run();
  }
  // Every quest of a period done, as if its work had been done.
  async function finishAll(periodId) {
    const quests = await stored();
    quests[periodId].quests = quests[periodId].quests.map((quest) => ({ ...quest, progress: quest.count }));
    await store(quests);
  }

  // Skraj Wiatrołomów has two creatures: a new character gets five quests
  // a day (each creature, creatures of any kind and the time) and three a
  // week, the general ones (creatures of any kind, the time and the inner
  // regions to open).
  test('a new character gets five daily and three general weekly quests, which end at midnight Polish time', async () => {
    const created = await newCharacter(await signUp('ola'), 'mage', 'Ola');
    assert.equal(created.data.character.quests.daily.quests.length, 5);
    const view = (await character()).quests;
    const now = Date.now();
    // The week's general quests before the Stół rozbiórki stands: creatures
    // of any kind, the time and the inner regions.
    assert.deepEqual(view.weekly.quests.map((quest) => quest.kind).sort(), ['explore', 'killAny', 'unlock']);
    for (const periodId of ['daily', 'weekly']) {
      assert.equal(view[periodId].quests.length, periodId === 'daily' ? 5 : 3);
      assert.equal(view[periodId].endsAt, questPeriod(periodId, now, content).endsAt);
      assert.ok(view[periodId].quests.every((quest) => quest.progress === 0 && !quest.done && !quest.claimed && quest.text.endsWith('.')));
      assert.deepEqual(view[periodId].chest, { ...content.quests.periods[periodId].chest, gold: 0, ready: false, opened: false });
    }
    assert.deepEqual([view.daily.name, view.weekly.name, view.monthly.name], ['Dzienne', 'Tygodniowe', 'Miesięczne']);
    // The month's: the general ones without the inner regions, which are
    // the week's, to the end of the month; its chest's gold by the level.
    assert.deepEqual(view.monthly.quests.map((quest) => quest.kind).sort(), ['explore', 'killAny']);
    assert.equal(view.monthly.endsAt, questPeriod('monthly', now, content).endsAt);
    assert.equal(view.monthly.chest.gold, 2000 + 400 * 1);
    // Drawn once and saved: the next request shows the same quests.
    assert.equal((await stored()).daily.period, questPeriod('daily', now, content).key);
    assert.deepEqual((await character()).quests, view);
  });

  test('a quest for a creature the class cannot reach is drawn anew and saved', async () => {
    await character();
    const quests = await stored();
    quests.daily.quests[0] = { kind: 'kill', target: 'she-wolf', count: 2, progress: 0, reward: { kind: 'gold', amount: 9 }, claimed: false };
    await store(quests);
    const view = (await character()).quests;
    assert.ok(view.daily.quests.every((quest) => quest.monsterId !== 'she-wolf'));
    const saved = await stored();
    assert.notEqual(saved.daily.quests[0].target, 'she-wolf');
    assert.deepEqual(saved.daily.quests.slice(1), quests.daily.quests.slice(1));
    assert.deepEqual((await character()).quests, view);
  });

  test('the creatures beaten and the minutes of a claimed exploration move the quests on', async () => {
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    await finishHunt();
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    const beaten = {};
    for (const fight of report.fights.filter((candidate) => candidate.won === true)) {
      for (const enemy of fight.enemies) beaten[enemy.monsterId] = (beaten[enemy.monsterId] ?? 0) + 1;
    }
    for (const quest of [...after.quests.daily.quests, ...after.quests.weekly.quests]) {
      const all = Object.values(beaten).reduce((sum, count) => sum + count, 0);
      const expected = quest.kind === 'kill' ? (beaten[quest.monsterId] ?? 0) : quest.kind === 'killAny' ? all : quest.kind === 'explore' ? 30 : 0;
      assert.equal(quest.progress, Math.min(quest.count, expected), quest.text);
    }
  });

  test("the table's work counts: materials handed over and items taken apart", async () => {
    const quests = await stored();
    const quest = (kind, count) => ({ kind, count, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false });
    quests.daily.quests = [quest('process', 4), quest('salvage', 1)];
    await store(quests);
    const database = await db();
    await database
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters")
      .run();
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ 'wolf-pelt:common': 3 })).run();
    const item = generateItem({ baseId: 'helmet', level: 3, rarityId: 'common' }, createRng('zadanie'), content);
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run();
    await call('POST', '/api/craft/materials', { cookie, body: { all: true } });
    const ordered = (await call('POST', `/api/items/${meta.last_row_id}/salvage`, { cookie })).data.character;
    // Nothing counts until the orders end (the author: „zrób też tak zeby
    // zadania rozbiórki przedmiotów liczyły się po zakończonej rozbiórce”).
    assert.deepEqual(ordered.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[0, false], [0, false]]);
    await tableDone();
    const after = await character();
    assert.deepEqual(after.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[3, false], [1, true]]);
  });

  test('"Rozbierz kilka" counts every item taken apart', async () => {
    const quests = await stored();
    quests.daily.quests = [{ kind: 'salvage', count: 3, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }];
    await store(quests);
    const database = await db();
    await database
      .prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters")
      .run();
    const ids = [];
    for (const seed of ['pierwszy', 'drugi']) {
      const item = generateItem({ baseId: 'helmet', level: 3, rarityId: 'common' }, createRng(seed), content);
      const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run();
      ids.push(meta.last_row_id);
    }
    const ordered = (await call('POST', '/api/items/salvage', { cookie, body: { ids } })).data.character;
    assert.deepEqual(ordered.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[0, false]]);
    await tableDone();
    const after = await character();
    assert.deepEqual(after.quests.daily.quests.map((entry) => [entry.progress, entry.done]), [[2, false]]);
  });

  test('a class level that opens an inner region counts toward "Odblokuj dostęp"', async () => {
    // Only a week asks for it. One class XP short of class level 5, which
    // opens Lisie Jary.
    const quests = await stored();
    quests.weekly.quests = [{ kind: 'unlock', count: 2, progress: 0, reward: { kind: 'gold', amount: 5 }, claimed: false }];
    await store(quests);
    await (await db()).prepare('UPDATE characters SET class_level = 4, class_xp = ?').bind(classXpToNext(4, content) - 1).run();
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } });
    await finishHunt();
    const after = (await call('POST', '/api/hunts/claim', { cookie })).data.character;
    assert.equal(after.classLevel, 5);
    assert.ok(after.quests.daily.quests.every((quest) => quest.kind !== 'unlock'));
    const unlock = after.quests.weekly.quests.find((quest) => quest.kind === 'unlock');
    assert.deepEqual([unlock.progress, unlock.count, unlock.done, unlock.text], [1, 2, false, 'Odblokuj dostęp do 2 nowych regionów.']);
  });

  test('a quest done gives its reward once: gold, a resource or parts', async () => {
    const quests = await stored();
    const rewards = [{ kind: 'resource', id: 'iron-ore', amount: 7 }, { kind: 'gold', amount: 40 }, { kind: 'part', id: 'scraps', amount: 2 }];
    quests.daily.quests = quests.daily.quests.map((quest, index) => ({ ...quest, progress: index < 3 ? quest.count : 0, reward: rewards[index] ?? quest.reward }));
    await store(quests);
    const before = await character();
    assert.equal((await claim('daily', 3)).data.error.code, 'not_done');
    const ore = await claim('daily', 0);
    assert.equal(ore.status, 200);
    assert.deepEqual(ore.data.reward, rewards[0]);
    assert.equal(ore.data.character.resources['iron-ore'], before.resources['iron-ore'] + 7);
    assert.equal((await claim('daily', 0)).data.error.code, 'claimed');
    assert.equal((await claim('daily', 1)).data.character.gold, before.gold + 40);
    const parts = (await claim('daily', 2)).data.character.crafting.parts.find((part) => part.id === 'scraps').count;
    assert.equal(parts, 2);
    const after = await character();
    assert.deepEqual(after.quests.daily.quests.map((quest) => quest.claimed), [true, true, true, false, false]);
    assert.equal((await claim('yearly', 0)).status, 400);
    assert.equal((await claim('daily', 9)).status, 404);
    assert.equal((await claim('daily', '0')).status, 404);
  });

  test('"Odbierz wszystkie" takes every reward of the period done and not taken yet, summed', async () => {
    const quests = await stored();
    const rewards = [
      { kind: 'resource', id: 'iron-ore', amount: 7 },
      { kind: 'gold', amount: 40 },
      { kind: 'resource', id: 'iron-ore', amount: 3 },
      { kind: 'part', id: 'scraps', amount: 2 },
    ];
    // Five quests, the fifth not done.
    quests.daily.quests = quests.daily.quests.map((quest, index) => ({
      ...quest,
      progress: index < 4 ? quest.count : 0,
      reward: rewards[index] ?? quest.reward,
    }));
    await store(quests);
    const before = await character();
    assert.equal((await claim('daily', 3)).status, 200);
    const all = await claimAll('daily');
    assert.equal(all.status, 200);
    assert.deepEqual(all.data.rewards, rewards.slice(0, 3));
    const after = all.data.character;
    assert.equal(after.resources['iron-ore'], before.resources['iron-ore'] + 10);
    assert.equal(after.gold, before.gold + 40);
    assert.equal(after.crafting.parts.find((part) => part.id === 'scraps').count, 2);
    assert.deepEqual(after.quests.daily.quests.map((quest) => quest.claimed), [true, true, true, true, false]);
    // The week's quests and the chest wait for their own taps.
    assert.ok(after.quests.weekly.quests.every((quest) => !quest.claimed));
    assert.equal(after.quests.daily.chest.opened, false);
    assert.equal((await claimAll('daily')).data.error.code, 'nothing_to_claim');
    assert.equal((await claimAll('weekly')).data.error.code, 'nothing_to_claim');
    assert.equal((await claimAll('yearly')).status, 400);
  });

  test('two taps on "Odbierz wszystkie" give the rewards once', async () => {
    const quests = await stored();
    quests.daily.quests = quests.daily.quests.map((quest) => ({ ...quest, progress: quest.count, reward: { kind: 'gold', amount: 10 } }));
    await store(quests);
    const before = await character();
    const taps = await Promise.all([claimAll('daily'), claimAll('daily')]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    assert.equal((await character()).gold, before.gold + 10 * quests.daily.quests.length);
  });

  test('all the daily quests done open the chest: Punkty Czasu and Punkty Systemu, once', async () => {
    const before = await character();
    assert.equal((await chest('daily')).data.error.code, 'not_ready');
    await finishAll('daily');
    assert.equal((await character()).quests.daily.chest.ready, true);
    const opened = await chest('daily');
    assert.equal(opened.status, 200);
    assert.deepEqual(opened.data.chest, { gold: 0, timePoints: 30, systemPoints: 5, item: null });
    assert.equal(opened.data.character.timePoints, before.timePoints + 30);
    assert.equal(opened.data.character.systemPoints, before.systemPoints + 5);
    assert.equal(opened.data.character.quests.daily.chest.opened, true);
    assert.equal((await chest('daily')).data.error.code, 'opened');
    // The quests' own rewards wait to be claimed.
    assert.ok(opened.data.character.quests.daily.quests.every((quest) => quest.done && !quest.claimed));
    // No quest of the week asks for daily chests (the author: "nie rób
    // otwierania skrzynek zadań jako zadania").
    assert.ok(!opened.data.character.quests.weekly.quests.some((quest) => quest.kind === 'dailies'));
  });

  test('the quests not done yet are drawn anew once a day, the week\'s once a week', async () => {
    const rolled = await call('POST', '/api/quests/reroll', { cookie, body: { period: 'daily' } });
    assert.equal(rolled.status, 200, JSON.stringify(rolled.data));
    assert.equal(rolled.data.character.quests.daily.rerolled, true);
    assert.ok(rolled.data.character.quests.daily.quests.every((quest) => quest.progress === 0 && !quest.claimed));
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'daily' } })).data.error.code, 'rerolled');
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'weekly' } })).status, 200);
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'weekly' } })).data.error.code, 'rerolled');
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'monthly' } })).status, 200);
    const again = await call('POST', '/api/quests/reroll', { cookie, body: { period: 'monthly' } });
    assert.equal(again.data.error.code, 'rerolled');
    assert.equal(again.data.error.message, 'Zadania tego miesiąca są już przelosowane.');
    assert.equal((await call('POST', '/api/quests/reroll', { cookie, body: { period: 'yearly' } })).data.error.code, 'invalid_period');
  });

  // A player (poz. 48) through the author, 16.11.2026: „będzie opcja, żeby
  // przelosować pojedyncze zadanie?” (1023 B).
  test('one quest not done yet is drawn anew by its die, once a quest; the others keep their progress', async () => {
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 30').run();
    const reroll = (period, index) => call('POST', '/api/quests/reroll', { cookie, body: { period, index } });
    const kept = await stored();
    // Begun but not done, whatever its count (a day can draw a quest of one).
    kept.daily.quests[1].progress = kept.daily.quests[1].count - 1;
    kept.daily.quests[2].progress = kept.daily.quests[2].count;
    await store(kept);
    const before = (await character()).quests.daily.quests;
    const rolled = await reroll('daily', 0);
    assert.equal(rolled.status, 200, JSON.stringify(rolled.data));
    const after = rolled.data.character.quests.daily;
    assert.equal(after.rerolled, false);
    assert.equal(after.quests[0].rerolled, true);
    assert.equal(after.quests[0].progress, 0);
    assert.ok(!before.slice(1).some((quest) => quest.kind === after.quests[0].kind && quest.monsterId === after.quests[0].monsterId), 'a quest the day does not ask for yet');
    assert.deepEqual(after.quests.slice(1).map(({ text, progress, rerolled }) => ({ text, progress, rerolled })), before.slice(1).map(({ text, progress }) => ({ text, progress, rerolled: false })));
    const again = await reroll('daily', 0);
    assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'rerolled', 'To zadanie jest już przelosowane.']);
    assert.equal((await reroll('daily', 2)).data.error.code, 'done');
    for (const index of [9, -1, '1', 1.5]) assert.equal((await reroll('daily', index)).data.error.code, 'no_quest');
    const second = await reroll('daily', 1);
    assert.equal(second.status, 200, JSON.stringify(second.data));
    assert.equal((await reroll('weekly', 0)).status, 200);
    // A page from before asks for the whole day: the quests drawn anew on
    // their own and the one done stay, the rest are drawn anew, and no die
    // is left for the day.
    const dayBefore = (await character()).quests.daily.quests;
    const whole = await call('POST', '/api/quests/reroll', { cookie, body: { period: 'daily' } });
    assert.equal(whole.status, 200, JSON.stringify(whole.data));
    const day = whole.data.character.quests.daily;
    assert.equal(day.rerolled, true);
    assert.deepEqual(day.quests.slice(0, 3).map((quest) => quest.text), dayBefore.slice(0, 3).map((quest) => quest.text));
    assert.equal((await reroll('daily', 3)).data.error.message, 'Dzisiejsze zadania są już przelosowane.');
  });

  test('the monthly chest holds gold by the level, 480 Punktów Czasu and 100 Punktów Systemu (the author, 761 C)', async () => {
    await (await db()).prepare('UPDATE characters SET level = 40, class_level = 30').run();
    await finishAll('monthly');
    const before = await character();
    assert.equal(before.quests.monthly.chest.ready, true);
    const opened = await chest('monthly');
    assert.equal(opened.status, 200, JSON.stringify(opened.data).slice(0, 300));
    assert.deepEqual(opened.data.chest, { gold: 2000 + 400 * 40, timePoints: 480, systemPoints: 100, item: null });
    const after = opened.data.character;
    assert.equal(after.gold, before.gold + 2000 + 400 * 40);
    assert.equal(after.timePoints, before.timePoints + 480);
    assert.equal(after.systemPoints, before.systemPoints + 100);
    assert.equal(after.quests.monthly.chest.opened, true);
    assert.equal((await chest('monthly')).data.error.code, 'opened');
  });

  test('the weekly chest also holds an item of the level for the class, with room in the backpack', async () => {
    await (await db()).prepare('UPDATE characters SET level = 14, class_level = 12').run();
    await finishAll('weekly');
    const database = await db();
    const filler = JSON.stringify(generateItem({ baseId: 'ring', level: 1 }, createRng('pełno'), content));
    await database.batch(
      Array.from({ length: content.balance.items.bagSlots }, () => database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(filler)),
    );
    assert.equal((await chest('weekly')).data.error.code, 'bag_full');
    await database.prepare('DELETE FROM items WHERE id = (SELECT MIN(id) FROM items)').run();
    const before = await character();
    const opened = await chest('weekly');
    assert.equal(opened.status, 200);
    const { chest: inside, character: after } = opened.data;
    assert.equal(after.timePoints, before.timePoints + 180);
    assert.equal(after.systemPoints, before.systemPoints + 30);
    const found = after.bag.find((item) => item.name === inside.item.name && item.level === 14);
    assert.ok(found, 'the item is in the backpack');
    assert.ok(Object.keys(content.quests.levels[0].chestRarities).includes(found.rarity));
    assert.ok(found.classIds === null || found.classIds.includes('warrior'));
    assert.equal(after.bag.length, content.balance.items.bagSlots);
  });

  test('two taps on the chest open it once', async () => {
    await finishAll('daily');
    const before = await character();
    const taps = await Promise.all([chest('daily'), chest('daily')]);
    assert.deepEqual(taps.map((tap) => tap.status).sort(), [200, 409]);
    assert.equal((await character()).systemPoints, before.systemPoints + 5);
  });

  test("a new day draws new quests and keeps the week's; old characters get theirs on the first request", async () => {
    const quests = await stored();
    const week = quests.weekly;
    await store({ ...quests, daily: { ...quests.daily, period: '2000-01-01', quests: quests.daily.quests.map((quest) => ({ ...quest, progress: quest.count })) } });
    const view = (await character()).quests;
    assert.ok(view.daily.quests.every((quest) => quest.progress === 0));
    const now = await stored();
    assert.equal(now.daily.period, questPeriod('daily', Date.now(), content).key);
    assert.deepEqual(now.weekly, week);
    await (await db()).prepare("UPDATE characters SET quests = '{}'").run();
    assert.equal((await character()).quests.weekly.quests.length, 3);
    assert.ok((await stored()).weekly.period);
  });
});

describe('Pierwsza wyprawa', () => {
  test('the first exploration brings one plain weapon of the class, worn at once, and nothing else to wear', async () => {
    const cookie = await signUp();
    await newCharacter(cookie, 'mage');
    await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });
    await finishHunt();
    const { report, character } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(report.result, 'success');
    assert.equal(report.summary.itemsFound, 1);
    assert.equal(character.equipment.weapon.rarity, 'common');
    assert.ok(content.classesById.mage.weapons.includes(character.equipment.weapon.base));
    assert.deepEqual(character.bag, []);
    assert.ok(report.fights.every((fight) => !fight.elite && !fight.tough));
  });
});

describe('Profesje', () => {
  // In the game Zielarstwo and Alchemia open with the tab at character level
  // 10 (from version 0.0.9), and Rzemiosło has its square there too
  // (from 0.0.27, CRAFTING on in wrangler.jsonc), its Warsztat from level 15.
  test('open at level 10 with Zielarstwo, Alchemia and Rzemiosło', async () => {
    const cookie = await signUp();
    await newCharacter(cookie);
    await (await db()).prepare('UPDATE characters SET level = 9').run();
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.professions, null);
    await (await db()).prepare('UPDATE characters SET level = 10').run();
    const { professions } = (await call('GET', '/api/character', { cookie })).data.character;
    assert.deepEqual(professions.list.map(({ id, soon, locked }) => [id, soon, locked]), [
      ['herbalism', false, false],
      ['alchemy', false, false],
      ['crafting', false, true],
      ['mining', false, true],
      ['jewelcrafting', false, true],
      ['fishing', false, true],
      ['farming', false, true],
      ['cooking', false, true],
    ]);
    assert.equal(professions.workshop, null);
  });
});
