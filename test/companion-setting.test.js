// Oprawianie in the items a hired companion wears (the author, 1.12.2026:
// „Trzeba też jakoś zrobić tak, by przedmioty założone przez towarzyszy też
// mogły być oprawiane”): the item's mark that finds it at the work's end,
// the gem counted in the companion's numbers, and through the API the
// setting from its start to its report, its refusals, and the gem coming
// back when the companion is dismissed or no longer wears the item.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { companionSettingItem, companionValues, createRng, gemOnCompanion, generateItem, jewelReport, settingMark } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const sword = () => generateItem({ baseId: 'sword', level: 25, rarityId: 'rare' }, createRng('companion-sword'), content);
const mail = () => generateItem({ baseId: 'chainmail', level: 25, rarityId: 'common' }, createRng('companion-mail'), content);
const warriorSkills = content.skills.filter((skill) => skill.classId === 'warrior' && !skill.evolution).slice(0, 2).map((skill) => skill.id);
// A companion as the Osada keeps it: a warrior with a sword and a mail.
const dobrogost = (gear = [sword(), mail()]) => ({ id: 'wojownik-1', name: 'Dobrogost', appearance: 'male', classId: 'warrior', level: 25, traits: ['tough'], skills: warriorSkills, profession: 'gathering', story: 0, gear });

describe('Oprawianie in a companion\'s item in the engine', () => {
  test('an item keeps its mark through the Kowadło, the gem and being given; another item has another', () => {
    const item = sword();
    const mark = settingMark(item);
    assert.equal(settingMark({ ...item, upgrade: 4, lastRoll: 'abc', gem: 'quartz', given: true }), mark);
    // The same fields in another order.
    assert.equal(settingMark(Object.fromEntries(Object.entries(item).reverse())), mark);
    assert.notEqual(settingMark({ ...item, level: 26 }), mark);
    assert.notEqual(settingMark(mail()), mark);
  });

  test('the setting finds the item in its slot by its mark, and the gem goes into that item alone', () => {
    const companion = dobrogost();
    const [weapon, chest] = companion.gear;
    assert.equal(companionSettingItem(companion, 'weapon', settingMark(weapon)), weapon);
    assert.equal(companionSettingItem(companion, 'chest', settingMark(weapon)), null);
    // Swapped for another sword, or taken off: nothing to set the gem in.
    const other = { ...weapon, affixes: [{ id: 'bear', kind: 'prefix', stat: 'strength', value: 7 }] };
    assert.equal(companionSettingItem({ ...companion, gear: [other, chest] }, 'weapon', settingMark(weapon)), null);
    assert.equal(companionSettingItem({ ...companion, gear: [chest] }, 'weapon', settingMark(weapon)), null);
    // Upgraded meanwhile: still the same item.
    const upgraded = { ...weapon, upgrade: 3, lastRoll: 'x' };
    assert.equal(companionSettingItem({ ...companion, gear: [upgraded, chest] }, 'weapon', settingMark(weapon)), upgraded);
    const set = gemOnCompanion(companion, weapon, 'quartz');
    assert.deepEqual(set.gear, [{ ...weapon, gem: 'quartz' }, chest]);
    assert.deepEqual(companion.gear, [weapon, chest]);
  });

  test("a gem in a companion's item counts in its numbers in a fight", () => {
    const companion = dobrogost();
    const owner = { level: 25, classLevel: 25 };
    const before = companionValues(companion, owner, content);
    const after = companionValues(gemOnCompanion(companion, companion.gear[0], 'quartz'), owner, content);
    assert.ok(after.damageMin > before.damageMin && after.damageMax > before.damageMax, `${before.damageMin}–${before.damageMax} → ${after.damageMin}–${after.damageMax}`);
    const armored = companionValues(gemOnCompanion(companion, companion.gear[1], 'quartz'), owner, content);
    assert.ok(armored.armor > before.armor);
  });

  test("the report of a setting in a companion's item names the companion, also when the gem came back", () => {
    const base = { minutes: 15, startedAt: 0, endsAt: 900000, seed: 's', before: { level: 1 }, after: { level: 1, xp: 0 }, character: { level: 25 }, xp: 0, work: { level: 25, timePoints: 0, messages: [] } };
    const item = sword();
    const set = jewelReport({ ...base, set: { gem: 'quartz', item: { ...item, gem: 'quartz' }, replaced: null, companion: 'Dobrogost' } }, content);
    assert.equal(set.set.text, `Kwarc tkwi teraz w przedmiocie, który nosi Dobrogost: ${set.set.item.name}.`);
    assert.equal(set.set.companion, 'Dobrogost');
    const back = jewelReport({ ...base, set: { gem: 'quartz', item: null, companion: 'Dobrogost' } }, content);
    assert.equal(back.set.text, 'Dobrogost nie nosi już tego przedmiotu. Kamień wrócił do plecaka: Kwarc.');
    assert.equal(back.set.item, null);
    // A character's own item says what it said.
    const own = jewelReport({ ...base, set: { gem: 'quartz', item: { ...item, gem: 'quartz' }, replaced: null } }, content);
    assert.equal(own.set.text, `Kwarc tkwi teraz w przedmiocie: ${own.set.item.name}.`);
    assert.equal(own.set.companion, undefined);
  });
});

describe("Oprawianie in a companion's item through the API", () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('oprawca'));
    await call('POST', '/api/character', { cookie, body: { name: 'Oprawca', classId: 'warrior', appearance: 'male' } });
    const database = await db();
    await database
      .prepare(`UPDATE characters SET level = 25, class_level = 25, gold = 100000, minerals = '{"quartz":3,"agate":1}', professions = '{"jewelcrafting":{"level":5,"xp":0}}', settlement = ?`)
      .bind(JSON.stringify({ companions: [dobrogost()] }))
      .run();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 2, 0, 0 FROM characters").run();
  });

  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const settlement = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement;
  const jewel = (body) => call('POST', '/api/professions/jewel', { cookie, body });
  const setIn = (slot, gem, more = {}) => jewel({ set: true, companionId: 'wojownik-1', slot, gem, ...more });
  // Moves the current work `minutes` into the past.
  const age = async (minutes, table = 'activities') =>
    (await db()).prepare(`UPDATE ${table} SET started_at = started_at - ?, ends_at = ends_at - ?`).bind(minutes * 60000, minutes * 60000).run();
  const claim = () => call('POST', '/api/hunts/claim', { cookie });
  const minerals = (view) => Object.fromEntries(view.minerals.map((mineral) => [mineral.id, mineral.count]));
  const stored = async () => JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement);
  const storedItem = async (slot) => (await stored()).companions[0]?.gear.find((item) => item.slot === slot);

  test("a gem is set in a companion's worn item: the Oprawianie lists it, the work ends with the gem in it, and the companion's numbers count it", async () => {
    const before = await character();
    const listed = before.professions.jewelcrafting.companions;
    assert.deepEqual(
      listed.map((one) => [one.id, one.name, one.appearance, one.classId, one.items.map((item) => item.slot)]),
      [['wojownik-1', 'Dobrogost', 'male', 'warrior', ['chest', 'weapon']]],
    );
    const weapon = listed[0].items.find((item) => item.slot === 'weapon');
    assert.equal(weapon.gem, undefined);
    const stats = (await settlement()).companions.hired[0].stats;

    const started = await setIn('weapon', 'quartz');
    assert.equal(started.status, 201, JSON.stringify(started.data));
    const work = started.data.character.activity;
    assert.deepEqual(work.set, { gem: 'Kwarc', item: `${weapon.name} (Dobrogost)`, gemId: 'quartz', companionId: 'wojownik-1', slot: 'weapon' });
    assert.deepEqual(minerals(started.data.character), { quartz: 2, agate: 1 });
    await age(work.minutes);
    const claimed = await claim();
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    const { report, character: after } = claimed.data;
    assert.equal(report.set.text, `Kwarc tkwi teraz w przedmiocie, który nosi Dobrogost: ${weapon.name}.`);
    assert.deepEqual([report.set.companion, report.set.item.gem.id, report.set.replaced], ['Dobrogost', 'quartz', null]);
    assert.equal((await storedItem('weapon')).gem, 'quartz');
    assert.equal((await storedItem('chest')).gem, undefined);
    assert.deepEqual(minerals(after), { quartz: 2, agate: 1 });
    assert.equal(after.professions.jewelcrafting.companions[0].items.find((item) => item.slot === 'weapon').gem.id, 'quartz');
    // The Dziennik names the companion after the item.
    const [line] = (await call('GET', '/api/reports', { cookie })).data.reports;
    assert.deepEqual(line.set, { gem: 'Kwarc', item: `${weapon.name} (Dobrogost)` });

    // Its card in the Kwatery shows the gem, and its numbers in a fight count it.
    const hired = (await settlement()).companions.hired[0];
    assert.equal(hired.wear.find((place) => place.slot === 'weapon').item.gem.id, 'quartz');
    assert.ok(hired.stats.damageMax > stats.damageMax && hired.stats.damageMin > stats.damageMin, `${stats.damageMin}–${stats.damageMax} → ${hired.stats.damageMin}–${hired.stats.damageMax}`);
    assert.equal(hired.stats.damageMax, companionValues((await stored()).companions[0], { level: 25, classLevel: 25 }, content).damageMax);

    // As in the character's own item: not the same gem again, a stronger
    // one in its place, never a weaker one.
    assert.equal((await setIn('weapon', 'quartz')).data.error.code, 'same_gem');
    const agate = await setIn('weapon', 'agate');
    assert.equal(agate.status, 201);
    await age(agate.data.character.activity.minutes);
    const stronger = (await claim()).data.report;
    assert.equal(stronger.set.replaced, 'Poprzedni kamień, Kwarc, rozpadł się przy oprawianiu.');
    assert.equal((await storedItem('weapon')).gem, 'agate');
    const weaker = await setIn('weapon', 'quartz');
    assert.deepEqual([weaker.status, weaker.data.error.code, weaker.data.error.message], [409, 'weaker_gem', 'W tym przedmiocie tkwi Agat. Oprawisz w nim tylko mocniejszy kamień.']);
  });

  test("refused: a companion the character does not have, an empty or unknown slot, one setting of the item at a time, and while the character explores, its companion along or staying in the Kwatery", async () => {
    const nobody = await jewel({ set: true, companionId: 'ktos-obcy', slot: 'weapon', gem: 'quartz' });
    assert.deepEqual([nobody.status, nobody.data.error.code], [404, 'no_companion']);
    const empty = await setIn('head', 'quartz');
    assert.deepEqual([empty.status, empty.data.error.code, empty.data.error.message], [404, 'item_not_found', 'Towarzysz nie nosi nic w tym miejscu.']);
    assert.equal((await setIn('core', 'quartz')).data.error.code, 'item_not_found');
    assert.equal((await setIn('weapon', 'diamond')).data.error.code, 'locked');
    assert.deepEqual(minerals(await character()), { quartz: 3, agate: 1 });

    // One setting of the item at a time, of the character's and the Awatar's.
    assert.equal((await call('POST', '/api/avatar/buy', { cookie })).status, 200);
    assert.equal((await setIn('weapon', 'quartz')).status, 201);
    assert.equal((await setIn('weapon', 'quartz', { avatar: true })).data.error.code, 'setting_under_way');
    // Another item of the companion's is free for the Awatar.
    assert.equal((await setIn('chest', 'quartz', { avatar: true })).status, 201);
    assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).status, 200);
    assert.equal((await call('POST', '/api/avatar/cancel', { cookie })).status, 200);
    assert.deepEqual(minerals(await character()), { quartz: 3, agate: 1 });

    // On an exploration what the companions wear waits, as what the
    // character wears does: also a companion who stayed in the Kwatery.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    const along = await setIn('weapon', 'quartz', { avatar: true });
    assert.deepEqual([along.status, along.data.error.code, along.data.error.message], [409, 'bag_only', 'Na wyprawie oprawisz tylko przedmioty z plecaka.']);
    await (await db()).prepare('DELETE FROM activities').run();
    assert.equal((await call('POST', '/api/settlement/companion-stay', { cookie, body: { companionId: 'wojownik-1', stays: true } })).status, 200);
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    assert.equal((await setIn('weapon', 'quartz', { avatar: true })).data.error.code, 'bag_only');
    assert.deepEqual(minerals(await character()), { quartz: 3, agate: 1 });
  });

  test('the companion dismissed, or no longer wearing the item, takes no gem: it comes back, and the report says so', async () => {
    // Dismissed during the work.
    const started = await setIn('weapon', 'quartz');
    assert.equal(started.status, 201);
    assert.equal((await call('POST', '/api/settlement/dismiss', { cookie, body: { companionId: 'wojownik-1' } })).status, 200);
    await age(started.data.character.activity.minutes);
    const gone = (await claim()).data;
    assert.equal(gone.report.set.text, 'Dobrogost nie nosi już tego przedmiotu. Kamień wrócił do plecaka: Kwarc.');
    assert.deepEqual([gone.report.set.item, gone.report.set.companion], [null, 'Dobrogost']);
    assert.deepEqual(minerals(gone.character), { quartz: 3, agate: 1 });
    const [line] = (await call('GET', '/api/reports', { cookie })).data.reports;
    assert.deepEqual(line.set, { gem: 'Kwarc', item: null });

    // Hired again: a sword taken off during the work and another put on in
    // its place takes no gem either; the mail upgraded on the Kowadło
    // meanwhile is still the item chosen, and takes it.
    const database = await db();
    const other = { ...sword(), affixes: [{ id: 'bear', kind: 'prefix', stat: 'strength', value: 11 }] };
    await database.prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ companions: [dobrogost()] })).run();
    await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(other)).run();
    const swapped = await setIn('weapon', 'quartz');
    assert.equal(swapped.status, 201);
    const bagSword = (await character()).bag.find((item) => item.slot === 'weapon');
    assert.equal((await call('POST', '/api/settlement/equip', { cookie, body: { companionId: 'wojownik-1', itemId: bagSword.id } })).status, 200);
    await age(swapped.data.character.activity.minutes);
    const swap = (await claim()).data;
    assert.equal(swap.report.set.text, 'Dobrogost nie nosi już tego przedmiotu. Kamień wrócił do plecaka: Kwarc.');
    assert.deepEqual(minerals(swap.character), { quartz: 3, agate: 1 });
    assert.equal((await storedItem('weapon')).gem, undefined);
    // The sword taken off went back to the bag without a gem.
    assert.ok((await character()).bag.some((item) => item.slot === 'weapon' && !item.gem));

    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'anvil', 3, 0, 0 FROM characters").run();
    await database.prepare(`UPDATE characters SET resources = '{"wood":0,"stone":0,"iron-ore":1000}'`).run();
    const upgraded = await setIn('chest', 'quartz');
    assert.equal(upgraded.status, 201);
    const tried = await call('POST', '/api/settlement/companion-upgrade', { cookie, body: { companionId: 'wojownik-1', slot: 'chest' } });
    assert.equal(tried.status, 200, JSON.stringify(tried.data));
    await age(upgraded.data.character.activity.minutes);
    const kept = (await claim()).data;
    assert.equal(kept.report.set.text, `Kwarc tkwi teraz w przedmiocie, który nosi Dobrogost: ${kept.report.set.item.name}.`);
    const chest = await storedItem('chest');
    assert.deepEqual([chest.gem, chest.upgrade ?? 0, chest.lastRoll.length > 0], ['quartz', tried.data.upgrade.to, true]);
  });

  // A moderator (poz. 265), 4.12.2026: a night's setting of a diamond in
  // boots ended with „Tego przedmiotu już nie ma” and boots with no gem:
  // the item had left the bag meanwhile and come back with another id.
  test('an item of the bag a gem is being set in stays there till the end: the Skrzynia Konta, the Targowisko and a companion take it only after', async () => {
    const database = await db();
    const boots = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(sword())).run();
    const itemId = boots.meta.last_row_id;
    const started = await jewel({ set: true, itemId, gem: 'quartz' });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    const refused = [
      await call('POST', '/api/chest/put', { cookie, body: { itemId } }),
      await call('POST', '/api/market/list', { cookie, body: { kind: 'item', itemId, startPrice: 100, buyNow: null, hours: 24 } }),
      await call('POST', '/api/settlement/equip', { cookie, body: { companionId: 'wojownik-1', itemId } }),
    ];
    for (const answer of refused) {
      assert.equal(answer.status, 409);
      assert.equal(answer.data.error.code, 'setting_under_way');
      assert.equal(answer.data.error.message, 'W tym przedmiocie trwa oprawianie kamienia. Poczekaj, aż się skończy.');
    }
    // The item still in the bag takes its gem at the end, and then goes
    // where it is put.
    await age(started.data.character.activity.minutes);
    const done = (await claim()).data;
    assert.match(done.report.set.text, /^Kwarc tkwi teraz w przedmiocie/);
    assert.equal(done.character.bag.find((item) => item.id === itemId).gem.id, 'quartz');
    assert.equal((await call('POST', '/api/chest/put', { cookie, body: { itemId } })).status, 200);
  });

  // The diamond of 0193 (4.12.2026, by the author's word): a moderator's
  // boots whose setting lost track of them get it, found by their numbers
  // alone. One such item gets it, with its character's new version. Two of
  // them, or one a little else, get none, and a second run changes nothing.
  test('the migration 0193 sets a diamond in the one pair of boots of its numbers, and in nothing else', async () => {
    const database = await db();
    const affixes = [
      ['prefix', 'dexterity', 'nimble', 'badger'],
      ['suffix', 'dexterity', 'nimble', 'coffin'],
      ['prefix', 'vitality', 'oak'],
      ['suffix', 'vitality', 'oak'],
      ['prefix', 'perception', 'lynx'],
      ['suffix', 'perception', 'lynx'],
    ].map(([kind, stat, id, monster]) => ({ id, kind, stat, value: 251, ...(monster && { monster }) }));
    const boots = (armor = 1127) => JSON.stringify({ base: 'lajkonik-boots', slot: 'feet', level: 248, rarity: 'divine', affixes, armor, upgrade: 10 });
    const insert = async (data) => (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(data).run()).meta.last_row_id;
    const migration = readFileSync(new URL('../migrations/0193_setting_diamond.sql', import.meta.url), 'utf8')
      .replace(/^\s*--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    const run = () => database.batch(migration.map((statement) => database.prepare(statement)));
    const gem = async (id) => JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(id).first()).data).gem;
    const version = async () => (await database.prepare('SELECT version FROM characters').first()).version;
    const pair = await insert(boots());
    const other = await insert(boots(1126));
    const twin = await insert(boots());
    const before = await version();
    await run();
    assert.deepEqual([await gem(pair), await gem(twin), await gem(other)], [undefined, undefined, undefined]);
    assert.equal(await version(), before);
    await database.prepare('DELETE FROM items WHERE id = ?').bind(twin).run();
    await run();
    assert.deepEqual([await gem(pair), await gem(other)], ['diamond', undefined]);
    assert.equal(await version(), before + 1);
    await run();
    assert.equal(await version(), before + 1);
    // The bag shows it with the diamond.
    const bag = (await call('GET', '/api/character', { cookie })).data.character.bag;
    assert.equal(bag.find((item) => item.id === pair).gem.id, 'diamond');
  });

  // The Awatar's setting claimed while the character explores: the
  // exploration keeps its companions as they set out (hunts.js), so the gem
  // goes into the companion's item at once and the exploration's fights
  // stay as they were.
  test("the Awatar's setting claimed on an exploration puts the gem in at once; the exploration keeps the companion as it set out", async () => {
    assert.equal((await call('POST', '/api/avatar/buy', { cookie })).status, 200);
    const started = await setIn('weapon', 'quartz', { avatar: true });
    assert.equal(started.status, 201);
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } })).status, 201);
    await age(started.data.character.professions.avatar.activity.minutes, 'avatar_activities');
    const claimed = await call('POST', '/api/avatar/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    assert.equal(claimed.data.report.set.text.startsWith('Kwarc tkwi teraz w przedmiocie, który nosi Dobrogost:'), true);
    assert.equal(claimed.data.report.set.pending, undefined);
    assert.equal((await storedItem('weapon')).gem, 'quartz');
    const options = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    assert.equal(options.companions[0].gear.find((item) => item.slot === 'weapon').gem, undefined);
    // The exploration's report keeps the gem where it went.
    await age(30);
    assert.equal((await claim()).status, 200);
    assert.equal((await storedItem('weapon')).gem, 'quartz');
  });
});
