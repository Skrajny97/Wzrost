// The Obniżanie poziomu at the Pustelnik's through the API (src/server/
// hermit-level.js; DECISIONS.md, „Obniżanie poziomu u Pustelnika”): whom of the
// account's characters an item can be brought down for and how it would be for
// each; the work, paid at the level and the price the player agreed to, the item
// then bound and waiting in the Skrzynia Konta for its character, who puts it on;
// everything that refuses it, with nothing paid; and two requests at the same
// moment.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem, itemLines, lowerCost, lowerLevel, mainNumber, powerJudge, wearLevelFor } from '../src/engine/index.js';
import { readFeatures } from '../src/server/features.js';
import { companionItemId, hermitService } from '../src/server/settlement.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const ON = { SETTLEMENT: 'on', HERMIT_QUALITY: 'on', FORTRESS: 'on', ENGLISH: 'on', PROFESSIONS: 'on', CRAFTING: 'on' };
const GOLD = 1_000_000;
const TIME = 1000;
const { level: rules, resident, spaces } = content.settlement.hermit;
const plain = (value) => JSON.parse(JSON.stringify(value));
const made = (baseId, level, rarityId, more = {}) => ({ ...generateItem({ baseId, level, rarityId }, createRng(`poziom:${baseId}`), content), ...more });
const CHARM = made('fang-charm', 242, 'mythic', { upgrade: 4 });
const BOW = made('longbow', 238, 'legendary');
const SWORD = made('arkona-sword', 250, 'legendary');
const dobrogost = (gear) => ({ id: '2026-W48:1', name: 'Dobrogost', appearance: 'male', classId: 'warrior', level: 30, traits: ['tough'], skills: content.skills.filter((skill) => skill.classId === 'warrior' && !skill.evolution).slice(0, 2).map((skill) => skill.id), profession: 'gathering', story: 0, gear });

describe('the Obniżanie poziomu through the API', () => {
  const server = useServer(ON);
  const { call, db, signUp } = server;
  let cookie;
  let who;
  let ids;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const add = async (item, { name = 'Mocna', slot = null } = {}) => (await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 7)', who[name], slot, JSON.stringify(item))).meta.last_row_id;
  const row = () => first('SELECT * FROM characters WHERE name = ?', 'Mocna');
  const dataOf = async (id) => JSON.parse((await first('SELECT data FROM items WHERE id = ?', id))?.data ?? 'null');
  const chest = async () => (await (await db()).prepare('SELECT * FROM chest_items ORDER BY id').all()).results.map(({ data, ...one }) => ({ ...one, item: JSON.parse(data) }));
  const ask = (method, path, body, more = {}) => call(method, path, { cookie, body, ...more });
  const level = async (query = '') => (await ask('GET', `/api/settlement/hermit/level${query}`)).data;
  const offerOf = async (id) => (await level(`?itemId=${id}`)).offer;
  const lower = (body) => ask('POST', '/api/settlement/hermit', { service: 'level', ...body });
  // As the page sends it: for the character, at the level and the price it was shown.
  async function agreed(itemId, name = 'Młodsza') {
    const { to, gold, timePoints } = (await offerOf(itemId)).people[who[name]];
    return { itemId, characterId: who[name], to, gold, timePoints };
  }
  // Refused with the code, and nothing of it done or paid.
  async function refused(asked, status, code) {
    const before = await row();
    const [items, lying] = [await (await db()).prepare('SELECT * FROM items ORDER BY id').all(), await chest()];
    const { status: got, data } = await asked();
    assert.deepEqual([got, data.error?.code], [status, code], JSON.stringify(data).slice(0, 400));
    const after = await row();
    assert.deepEqual([after.gold, after.time_points, after.settlement], [before.gold, before.time_points, before.settlement]);
    assert.deepEqual([(await (await db()).prepare('SELECT * FROM items ORDER BY id').all()).results, await chest()], [items.results, lying]);
    return data.error.message;
  }

  beforeEach(async () => {
    ({ cookie } = await signUp('sambor'));
    who = {};
    for (const [name, classId, appearance, characterLevel, classLevel] of [['Młodsza', 'archer', 'female', 34, 36], ['Średni', 'mage', 'male', 128, 141], ['Mocna', 'warrior', 'female', 250, 260]]) {
      const born = await ask('POST', '/api/character', { name, classId, appearance });
      assert.equal(born.status, 201, JSON.stringify(born.data).slice(0, 300));
      await run('UPDATE characters SET level = ?, class_level = ?, gold = ?, time_points = ? WHERE name = ?', characterLevel, classLevel, GOLD, TIME, name);
      who[name] = (await first('SELECT id FROM characters WHERE name = ?', name)).id;
    }
    await run('DELETE FROM items');
    ids = { charm: await add(CHARM), bow: await add(BOW), sword: await add(SWORD), worn: await add(made('arkona-sword', 250, 'epic'), { slot: 'weapon' }) };
  });

  test('the page opens with the account’s characters, the one being played last, and the items some of them could have brought down', async () => {
    const { level: page } = await level();
    assert.deepEqual(page.people.map(({ id, name, classId, appearance, level: at, own }) => [id, name, classId, appearance, at, own]), [[who['Młodsza'], 'Młodsza', 'archer', 'female', 34, false], [who['Średni'], 'Średni', 'mage', 'male', 128, false], [who.Mocna, 'Mocna', 'warrior', 'female', 250, true]]);
    assert.deepEqual(page.items.sort(), [ids.charm, ids.bow].sort());
    assert.equal(page.free, (await ask('GET', '/api/chest')).data.chest.slots);
    const { hermit } = (await ask('GET', '/api/settlement')).data.settlement;
    assert.deepEqual([hermit.spaces.level, hermit.spaces.time.description], [spaces.level, spaces.time.withQuality]);
  });

  test('an item for each of them: the level it would have, the price and its numbers, or why it is not for them', async () => {
    const charm = await offerOf(ids.charm);
    assert.deepEqual([charm.itemId, charm.level, charm.wear, charm.bound, charm.label, charm.text], [ids.charm, 242, wearLevelFor(242, content), false, mainNumber(CHARM, content).label, mainNumber(CHARM, content).text]);
    const [was, young] = [itemLines(CHARM, content), lowerLevel(CHARM, 34, content)];
    assert.deepEqual(charm.people[who['Młodsza']], { to: 34, ...lowerCost(CHARM, 34, content), main: mainNumber(young, content).text, lines: was.map((line, index) => ({ label: line.label, was: line.text, will: itemLines(young, content)[index].text })) });
    assert.deepEqual([charm.people[who['Młodsza']].gold, charm.people[who['Młodsza']].timePoints], [39936, 208]);
    assert.equal(charm.people[who['Średni']].to, 128);
    assert.deepEqual(charm.people[who.Mocna], { why: 'wears', says: 'Mocna może go założyć już teraz.' });
    assert.deepEqual((await offerOf(ids.bow)).people[who['Średni']], { why: 'class', says: 'Średni nie nosi takich przedmiotów.' });
    await run('UPDATE characters SET level = 19 WHERE name = ?', 'Średni');
    const necklace = await add(made('necklace', 224, 'epic', { bound: true }));
    const { people, bound } = await offerOf(necklace);
    assert.deepEqual([bound, people[who['Młodsza']], people[who['Średni']]], [true, { why: 'rank', from: 75, says: 'Młodsza założy przedmiot tej Rangi od 75. poziomu klasy.' }, { why: 'chest', from: 20, says: 'Średni ma jeszcze zamkniętą Skrzynię Konta. Otworzy się na 20. poziomie.' }]);
  });

  test('brought down, the item is paid for, bound and waits in the Skrzynia Konta; its character takes it and puts it on at once', async () => {
    await ask('POST', `/api/items/${ids.charm}/favorite`, { favorite: true });
    const terms = await agreed(ids.charm);
    const done = await lower(terms);
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 400));
    assert.deepEqual(done.data.lowered, { ...terms });
    assert.deepEqual([done.data.character.gold, done.data.character.timePoints], [GOLD - 39936, TIME - 208]);
    assert.equal(done.data.character.bag.some((item) => item.id === ids.charm), false);
    assert.deepEqual(done.data.level.items, [ids.bow]);
    const after = await row();
    assert.deepEqual([after.gold, after.time_points, after.favorites, JSON.parse(after.settlement).relations[resident]], [GOLD - 39936, TIME - 208, '[]', rules.relationGain]);
    const [lying, ...others] = await chest();
    assert.deepEqual([others, lying.character_id, lying.item_id, lying.created_at], [[], who.Mocna, ids.charm, 7]);
    assert.deepEqual(lying.item, plain(lowerLevel(CHARM, 34, content)));
    assert.equal(done.data.level.free, (await ask('GET', '/api/chest')).data.chest.slots - 1);
    await refused(() => lower(terms), 404, 'item_not_found');

    assert.equal((await ask('POST', '/api/characters/choose', { id: who['Młodsza'] })).status, 200);
    const [waiting] = (await ask('GET', '/api/chest')).data.chest.items;
    assert.deepEqual([waiting.from, waiting.level, waiting.lowered, waiting.bound, waiting.usable], ['Mocna', 34, true, true, true]);
    const taken = await ask('POST', '/api/chest/take', { id: waiting.id });
    assert.equal(taken.status, 200, JSON.stringify(taken.data).slice(0, 300));
    const { id } = await first("SELECT id FROM items WHERE character_id = ? AND json_extract(data, '$.base') = 'fang-charm'", who['Młodsza']);
    const worn = await ask('POST', `/api/items/${id}/equip`, {});
    assert.equal(worn.status, 200, JSON.stringify(worn.data).slice(0, 300));
    assert.deepEqual([worn.data.character.equipment.talisman.level, worn.data.character.equipment.talisman.upgrade], [34, 4]);
  });

  test('an item too high for the character that has it is brought down for itself, and stays in its bag with its star', async () => {
    const own = await add(made('ring', 400, 'epic', { upgrade: 2 }));
    await ask('POST', `/api/items/${own}/favorite`, { favorite: true });
    const terms = await agreed(own, 'Mocna');
    assert.equal(terms.to, 250);
    const done = await lower(terms);
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 400));
    assert.deepEqual([await dataOf(own), await chest()], [plain(lowerLevel(made('ring', 400, 'epic', { upgrade: 2 }), 250, content)), []]);
    const shown = done.data.character.bag.find((item) => item.id === own);
    assert.deepEqual([shown.level, shown.lowered, shown.bound, shown.favorite], [250, true, true, true]);
    assert.equal((await ask('POST', `/api/items/${own}/equip`, {})).status, 200);
  });

  test('refused, and nothing paid, for an item out of the bag, or one something of it still waits on', async () => {
    const terms = await agreed(ids.charm);
    assert.equal(await refused(() => lower({ ...terms, itemId: ids.worn }), 409, 'equipped'), 'Najpierw zdejmij ten przedmiot.');
    await refused(() => lower({ ...terms, itemId: 999999 }), 404, 'item_not_found');
    await refused(() => lower({ ...terms, itemId: undefined }), 404, 'item_not_found');
    // Another character's of the account, and one a companion wears, by the name the services list it under.
    const hers = await add(CHARM, { name: 'Młodsza' });
    await refused(() => lower({ ...terms, itemId: hers }), 404, 'item_not_found');
    await run("UPDATE characters SET settlement = json_set(settlement, '$.companions', json(?)) WHERE name = ?", JSON.stringify([dobrogost([{ ...CHARM, bound: true }])]), 'Mocna');
    const worn = companionItemId(dobrogost([]).id, 'talisman');
    assert.ok((await ask('GET', '/api/settlement')).data.settlement.hermit.quality.items.some((item) => item.id === worn));
    await refused(() => lower({ ...terms, itemId: worn }), 404, 'item_not_found');
    await refused(() => lower({ ...terms, itemId: undefined, companionId: dobrogost([]).id, slot: 'talisman' }), 404, 'item_not_found');
    await run('UPDATE characters SET fortress = ? WHERE name = ?', JSON.stringify({ sets: [{ name: 'Na bossy', items: [ids.charm] }] }), 'Mocna');
    await refused(() => lower(terms), 409, 'on_rack');
    assert.equal((await level()).level.items.includes(ids.charm), false);
    await run("UPDATE characters SET fortress = '{}' WHERE name = ?", 'Mocna');
    // An affix of the Zaklinaczka's or a quality of his own drawn for it at its level, not chosen yet.
    const waits = (key, value) => run('UPDATE characters SET settlement = json_set(settlement, ?, json(?)) WHERE name = ?', `$.${key}`, JSON.stringify(value), 'Mocna');
    await waits('pending', { itemId: ids.charm, affix: 0, reforged: 0, options: [{ ...CHARM.affixes[0], value: 9999 }], roll: 'r' });
    assert.equal(await refused(() => lower(terms), 409, 'choose_first'), 'Najpierw wybierz afiks z poprzedniego zaklęcia.');
    await run("UPDATE characters SET settlement = json_remove(settlement, '$.pending') WHERE name = ?", 'Mocna');
    await run("UPDATE items SET data = json_set(data, '$.redrawn', json(?)) WHERE id = ?", JSON.stringify({ times: 1, mark: 'm' }), ids.charm);
    await waits('quality', { mark: 'm', old: 0, fresh: 1 });
    assert.equal(await refused(() => lower(terms), 409, 'choose_first'), 'Najpierw wybierz jakość z poprzedniego losowania.');
    await run("UPDATE characters SET settlement = json_remove(settlement, '$.quality') WHERE name = ?", 'Mocna');
    // A gem on its way into it.
    await run(
      "INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'jewels', 'workshop', 60, ?, ?, 'x', 100, ?)",
      who.Mocna,
      Date.now(),
      Date.now() + 3600000,
      JSON.stringify({ set: true, item: ids.charm, gem: 'ruby' }),
    );
    assert.equal(await refused(() => lower(terms), 409, 'setting_under_way'), 'W tym przedmiocie trwa oprawianie kamienia. Poczekaj, aż się skończy.');
    await run('DELETE FROM activities');
    // In the Komora Czasu it is out of the bag.
    await run("UPDATE items SET data = json_set(data, '$.bound', json('true')) WHERE id = ?", ids.charm);
    assert.equal((await ask('POST', '/api/settlement/hermit', { service: 'chamber-put', itemId: ids.charm })).status, 200);
    await refused(() => lower(terms), 404, 'item_not_found');
  });

  test('refused for a character that is not the account’s, is gone, or has no use of it, with the reason', async () => {
    const terms = await agreed(ids.charm);
    const other = await signUp('obcy');
    await call('POST', '/api/character', { cookie: other.cookie, body: { name: 'Obca', classId: 'archer', appearance: 'female' } });
    await run('UPDATE characters SET level = 34, class_level = 36 WHERE name = ?', 'Obca');
    const stranger = (await first('SELECT id FROM characters WHERE name = ?', 'Obca')).id;
    assert.equal(await refused(() => lower({ ...terms, characterId: stranger }), 404, 'no_character'), 'Nie ma takiej postaci na Twoim koncie.');
    for (const characterId of [undefined, 'Młodsza', String(who['Młodsza']), 0]) await refused(() => lower({ ...terms, characterId }), 404, 'no_character');
    assert.equal(await refused(() => lower({ ...terms, characterId: who.Mocna }), 409, 'not_for_them'), 'Mocna może go założyć już teraz.');
    assert.equal(await refused(() => lower({ ...terms, itemId: ids.bow, characterId: who['Średni'] }), 409, 'not_for_them'), 'Średni nie nosi takich przedmiotów.');
    await run("UPDATE characters SET role = 'parked' WHERE name = ?", 'Średni');
    await refused(() => lower({ ...terms, characterId: who['Średni'] }), 404, 'no_character');
    // Renamed meanwhile, she is still the one.
    await run("UPDATE characters SET name = 'Inna', name_key = 'inna' WHERE id = ?", who['Młodsza']);
    assert.equal((await lower(terms)).status, 200);
    await run('DELETE FROM characters WHERE id = ?', who['Młodsza']);
    await refused(() => lower({ ...terms, itemId: ids.bow }), 404, 'no_character');
  });

  test('done at the level and the price the page showed, or not at all', async () => {
    const terms = await agreed(ids.charm);
    for (const change of [{ to: 35 }, { to: undefined }, { gold: terms.gold - 1 }, { gold: String(terms.gold) }, { timePoints: 0 }, { timePoints: -208 }]) assert.equal(await refused(() => lower({ ...terms, ...change }), 409, 'offer_changed'), 'Poziom albo cena zmieniły się w międzyczasie. Sprawdź je jeszcze raz.');
    // She grew a level, or the smith made the item rarer, since the page was drawn.
    await run('UPDATE characters SET level = 35 WHERE id = ?', who['Młodsza']);
    await refused(() => lower(terms), 409, 'offer_changed');
    await run('UPDATE characters SET level = 34 WHERE id = ?', who['Młodsza']);
    await run("UPDATE items SET data = json_set(data, '$.rarity', 'divine') WHERE id = ?", ids.charm);
    await refused(() => lower(terms), 409, 'offer_changed');
    await run("UPDATE items SET data = json_set(data, '$.rarity', 'mythic') WHERE id = ?", ids.charm);
    assert.equal((await lower(terms)).status, 200);
  });

  test('without the gold, the Punkty Czasu or a place in the Skrzynia Konta nothing is done', async () => {
    const terms = await agreed(ids.charm);
    await run('UPDATE characters SET gold = ?, time_points = ? WHERE name = ?', terms.gold - 1, terms.timePoints, 'Mocna');
    assert.equal(await refused(() => lower(terms), 409, 'not_enough_gold'), 'Brakuje złota.');
    await run('UPDATE characters SET gold = ?, time_points = ? WHERE name = ?', terms.gold, terms.timePoints - 1, 'Mocna');
    assert.equal(await refused(() => lower(terms), 409, 'not_enough_time'), 'Brakuje Punktów Czasu.');
    await run('UPDATE characters SET time_points = ? WHERE name = ?', terms.timePoints, 'Mocna');
    const { slots } = (await ask('GET', '/api/chest')).data.chest;
    const user = (await row()).user_id;
    await run(`INSERT INTO chest_items (user_id, character_id, item_id, data, created_at, put_at) SELECT ?, ?, value, ?, 0, 0 FROM json_each(?)`, user, who.Mocna, JSON.stringify(BOW), JSON.stringify(Array.from({ length: slots }, (_, index) => 100000 + index)));
    assert.equal((await level()).level.free, 0);
    assert.equal(await refused(() => lower(terms), 409, 'chest_full'), `Skrzynia Konta mieści ${slots} przedmiotów. Wyjmij coś, żeby włożyć nowy.`);
    await run('DELETE FROM chest_items WHERE item_id = 100000');
    assert.equal((await lower(terms)).status, 200);
    const after = await row();
    assert.deepEqual([after.gold, after.time_points, (await chest()).length], [0, 0, slots]);
  });

  // The other write let in just before the batch of this one is done.
  const MEANWHILE = [
    ['another tap on the same button', async (terms) => assert.equal((await lower(terms)).status, 200), 1],
    ['its character deleted', () => run('DELETE FROM characters WHERE id = ?', who['Młodsza']), 0],
    ['its character grown a level', () => run('UPDATE characters SET level = level + 1 WHERE id = ?', who['Młodsza']), 0],
    ['the item put on', () => run("UPDATE items SET slot = 'talisman' WHERE id = ?", ids.charm), 0],
    ['the item gone', () => run('DELETE FROM items WHERE id = ?', ids.charm), 0],
    ['the gold spent', () => run('UPDATE characters SET gold = 5, version = version + 1 WHERE name = ?', 'Mocna'), 0],
    [
      'the last place of the Skrzynia Konta taken',
      async () => {
        const { slots } = (await ask('GET', '/api/chest')).data.chest;
        await run('INSERT INTO chest_items (user_id, character_id, item_id, data, created_at, put_at) SELECT ?, ?, value, ?, 0, 0 FROM json_each(?)', (await row()).user_id, who['Średni'], JSON.stringify(BOW), JSON.stringify(Array.from({ length: slots }, (_, index) => 200000 + index)));
      },
      0,
    ],
  ];
  for (const [name, between, times] of MEANWHILE) {
    test(`${name} at the same moment: done ${times === 1 ? 'and paid once' : 'not at all, and nothing paid'}`, async () => {
      readFeatures({ ...ON, PACE: 'data' });
      const terms = await agreed(ids.charm);
      const racing = meanwhile(await db(), /^UPDATE items SET data = json_set/, () => between(terms));
      await assert.rejects(hermitService({ request: posted('/api/settlement/hermit', cookie, { service: 'level', ...terms }), env: { DB: racing }, now: Date.now(), params: {} }), (error) => error.status === 409 && error.code === 'character_changed');
      assert.ok(racing.done);
      const after = await row();
      assert.deepEqual([after.gold, after.time_points], [name === 'the gold spent' ? 5 : GOLD - times * terms.gold, TIME - times * terms.timePoints]);
      assert.equal((await chest()).filter(({ item_id: id }) => id === ids.charm).length, times);
      const left = await dataOf(ids.charm);
      if (times === 1 || name === 'the item gone') assert.equal(left, null);
      else assert.deepEqual(left, plain(CHARM));
    });
  }

  test('the smith raises it no more and says why; it does not leave the account', async () => {
    const own = await add(made('ring', 400, 'epic'));
    assert.equal((await lower(await agreed(own, 'Mocna'))).status, 200);
    await run('UPDATE characters SET level = 260 WHERE name = ?', 'Mocna');
    const offer = (await ask('GET', '/api/settlement')).data.settlement.forge.items.find((item) => item.id === own);
    assert.deepEqual([offer.level, offer.up, offer.lowered], [250, undefined, true]);
    assert.equal(await refused(() => ask('POST', '/api/settlement/forge/level', { itemId: own }), 409, 'lowered'), 'Pustelnik obniżył poziom tego przedmiotu, więc kowal już go nie podniesie.');
    await refused(() => ask('POST', '/api/market/list', { kind: 'item', itemId: own, startPrice: 100, hours: 24 }), 409, 'item_bound');
  });

  test('on an exploration an item of the bag is brought down all the same', async () => {
    assert.equal((await ask('POST', '/api/hunts', { areaId: content.areas[0].id, minutes: 30 })).status, 201);
    assert.equal((await lower(await agreed(ids.charm))).status, 200);
    assert.equal((await chest()).length, 1);
  });

  test('in the simplified mode the offer has the Moc it gives the character now and then, with the change from what it wears', async () => {
    const hers = made('fang-charm', 30, 'rare', { bound: true });
    await add(hers, { name: 'Młodsza', slot: 'talisman' });
    assert.equal((await offerOf(ids.charm)).people[who['Młodsza']].power, undefined);
    assert.equal((await ask('POST', '/api/character/simple', { on: true })).status, 200);
    const { power } = (await offerOf(ids.charm)).people[who['Młodsza']];
    const judge = powerJudge({ classId: 'archer', level: 34, classLevel: 36, points: {}, skills: {}, evolution: null, lockLevel: 242 }, [hers], content);
    assert.ok(power.now > power.item && power.item > 0 && power.change > 0 && power.change < power.item, JSON.stringify(power));
    assert.ok(Math.abs(power.item / judge.of(lowerLevel(CHARM, 34, content)).item - 1) < 0.5, JSON.stringify(power));
  });

  test('in English too', async () => {
    const english = { headers: { 'X-Lang': 'en' } };
    const { offer } = (await ask('GET', `/api/settlement/hermit/level?itemId=${ids.charm}`, undefined, english)).data;
    assert.equal(offer.people[who.Mocna].says, 'Mocna can wear it already.');
    const no = async (body) => (await ask('POST', '/api/settlement/hermit', { service: 'level', ...body }, english)).data.error.message;
    const terms = await agreed(ids.charm);
    assert.deepEqual([await no({ ...terms, gold: 1 }), await no({ ...terms, characterId: who.Mocna })], ['The level or the price has changed in the meantime. Check them once more.', 'Mocna can wear it already.']);
    const { hermit } = (await ask('GET', '/api/settlement', undefined, english)).data.settlement;
    assert.deepEqual([hermit.spaces.level.name, hermit.spaces.time.description], ['Level reduction', 'Buy Time Points or change an item: its account binding, quality or level.']);
  });

  test('the FAQ has its question, with the button to the hut, and names it among what binds an item', async () => {
    const { entries } = (await ask('GET', '/api/faq')).data;
    const entry = entries.find((one) => /obniżyć poziom przedmiotu/.test(one.question));
    assert.deepEqual([entry?.topic, entry?.screen?.hash], ['items', '#/osada/hermitage']);
    assert.match(entry.answer, new RegExp(`${content.balance.account.chestLevel}\\. poziomie postaci`));
    assert.ok(entries.some((one) => /każdy, któremu Pustelnik obniżył poziom/.test(one.answer)));
  });
});
