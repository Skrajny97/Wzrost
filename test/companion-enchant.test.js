// The Osada's services on the items hired companions wear (gracz (poz. 213),
// 1.12.2026: „Hej można prosić możliwość ulepszania zaklinania przedmiotów
// prosto z ekwipunku towarzyszy? Niewygodnie jest zdejmowanie, zmiana
// statystyk i nakładanie.”): the Zaklinaczka's zaklęcie afiksu (with the
// choice of two or three affixes waiting on the item), zaklęcie żywiołu and
// stars and the Kuźnia's raise of rarity, by the rules of the character's own items, paid from the character's gold
// and materials. Through the API:
// each service changes the item in the Osada's record, takes the payment and
// moves the companion's numbers; each waits while the companion is away on
// an exploration and serves one who stayed in the Kwatery; two taps at once
// make and pay one; the lists name the companions' items with their own ids;
// and a gem being set in the item meanwhile still goes into it.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  affixesMark,
  changedOnCompanion,
  companionSlots,
  companionValues,
  createRng,
  generateItem,
  imbueCost,
  imbueEffect,
  levelOffer,
  raiseLevel,
  raiseOffer,
  reforgeCost,
  rollStar,
  starChance,
  starCost,
} from '../src/engine/index.js';
import { ascendAtEnchantress } from '../src/server/ascension.js';
import { toHex } from '../src/server/encoding.js';
import { readFeatures } from '../src/server/features.js';
import { levelAtForge, raiseAtForge } from '../src/server/forge.js';
import { imbueAtEnchantress, reforgeAtEnchantress } from '../src/server/settlement.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const sword = () => generateItem({ baseId: 'sword', level: 25, rarityId: 'rare', area: content.areas[0] }, createRng('companion-sword'), content);
const mail = () => generateItem({ baseId: 'chainmail', level: 25, rarityId: 'rare', area: content.areas[0] }, createRng('companion-mail'), content);
const ring = () => ({ ...generateItem({ baseId: 'ring', level: 30, rarityId: 'legendary' }, createRng('companion-ring'), content), upgrade: 10 });
const warriorSkills = content.skills.filter((skill) => skill.classId === 'warrior' && !skill.evolution).slice(0, 2).map((skill) => skill.id);
// A companion's id has colons of its own, as the Karczma's candidates have.
const COMPANION = '2026-W48:1';
const dobrogost = (gear = [sword(), mail(), ring()]) => ({ id: COMPANION, name: 'Dobrogost', appearance: 'male', classId: 'warrior', level: 30, traits: ['tough'], skills: warriorSkills, profession: 'gathering', story: 0, gear });
// Its items' ids in the lists of the services.
const ID = (slot) => `c:${COMPANION}:${slot}`;
const points = (id) => content.settlement.standings.find((standing) => standing.id === id).points;
const OWNER = { level: 30, classLevel: 30 };
// A value as the database keeps it (JSON), to compare with what it read.
const plain = (value) => JSON.parse(JSON.stringify(value));

describe("an item a companion wears in the engine", () => {
  test('its affixes keep their mark through the Kowadło, a gem, the stars and an element, and another item has another', () => {
    const item = sword();
    const mark = affixesMark(item);
    assert.equal(affixesMark({ ...item, upgrade: 7, lastRoll: 'abc', gem: 'quartz', stars: 2, imbue: imbueEffect(item, 'fire', content), given: true }), mark);
    assert.notEqual(affixesMark({ ...item, affixes: [{ ...item.affixes[0], value: item.affixes[0].value + 1 }] }), mark);
    assert.notEqual(affixesMark(mail()), mark);
  });

  test('a service puts the changed item in its slot alone', () => {
    const companion = dobrogost();
    const changed = { ...companion.gear[1], imbue: imbueEffect(companion.gear[1], 'fire', content) };
    const after = changedOnCompanion(companion, 'chest', changed);
    assert.deepEqual(after.gear, [companion.gear[0], changed, companion.gear[2]]);
    assert.notEqual(companion.gear[1], changed);
    assert.equal(companion.gear[1].imbue, undefined);
  });
});

// The 16 random bytes of a roll that sets (or fails) the next star of an item
// with `stars`, and those bytes made the server's for a while, as in
// ascension.test.js.
function rollBytes(stars, wanted) {
  for (let seed = 0; ; seed++) {
    const bytes = new Uint8Array(16).map((_, index) => (seed * 31 + index * 17 + (seed >> 3)) % 256);
    if (rollStar({ stars }, createRng(toHex(bytes)), content).result === wanted) return bytes;
  }
}
async function withRoll(bytes, run) {
  Object.defineProperty(globalThis.crypto, 'getRandomValues', {
    value: (array) => {
      array.set(bytes.subarray(0, array.length));
      return array;
    },
    configurable: true,
    writable: true,
  });
  try {
    return await run();
  } finally {
    delete globalThis.crypto.getRandomValues;
  }
}

describe("the Zaklinaczka and the Kuźnia on a companion's items through the API", () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;
  const GOLD = 10_000_000;

  // The character's materials and parts, and its relations with the
  // residents in the Osada's record (the companion hired stays).
  const stock = async ({ materials = {}, parts = {}, relations = {} } = {}) =>
    (await db())
      .prepare('UPDATE characters SET materials = ?, parts = ?, settlement = json_set(settlement, \'$.relations\', json(?))')
      .bind(JSON.stringify(materials), JSON.stringify(parts), JSON.stringify(relations))
      .run();

  beforeEach(async () => {
    ({ cookie } = await signUp('zaklinacz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zaklinacz', classId: 'warrior', appearance: 'male' } });
    const database = await db();
    await database.prepare('UPDATE characters SET level = 30, class_level = 30, gold = ?, settlement = ?').bind(GOLD, JSON.stringify({ companions: [dobrogost()], relations: {} })).run();
    await database.prepare("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 2, 0, 0 FROM characters").run();
    // The handlers called straight run with the Osada on.
    readFeatures({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', PACE: 'data' });
  });

  const row = async () => (await db()).prepare('SELECT * FROM characters').first();
  const stored = async () => JSON.parse((await row()).settlement);
  const worn = async (slot) => (await stored()).companions[0]?.gear.find((item) => item.slot === slot);
  const settlement = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement;
  const hired = async () => (await settlement()).companions.hired[0];
  const post = (path, body) => call('POST', `/api/settlement/${path}`, { cookie, body });
  const on = (slot, more = {}) => ({ companionId: COMPANION, slot, ...more });
  // The companion's numbers as its fights count them, from the Osada's record.
  const counted = async () => JSON.parse(JSON.stringify(companionValues((await stored()).companions[0], OWNER, content)));
  const inBag = async (item, slot = null) =>
    (await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, ?, ?, 0 FROM characters').bind(slot, JSON.stringify(item)).run()).meta.last_row_id;
  // An exploration of the character's, its companion along unless it stays.
  const explore = () => call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30 } });

  test("Zaklęcie afiksu on a companion's sword: the affix drawn anew in the Osada's record, paid from the character's gold and materials, and its numbers count it", async () => {
    await stock({ materials: { 'material:common': 10 } });
    const before = await hired();
    const listed = (await settlement()).reforge.items.find((item) => item.id === ID('weapon'));
    const cost = reforgeCost(sword(), 0, content);
    assert.deepEqual([listed.companion, listed.slot, listed.equipped, listed.gold], [{ id: COMPANION, name: 'Dobrogost' }, 'weapon', false, cost.gold]);
    assert.deepEqual(listed.materials.takes.map((one) => [one.key, one.count]), [['material:common', cost.materials.count]]);

    const done = await post('reforge', on('weapon', { affix: 0 }));
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal(done.data.pending, null);
    assert.deepEqual([done.data.item.id, done.data.item.reforged, done.data.result.itemId], [ID('weapon'), 1, ID('weapon')]);
    assert.match(done.data.result.old, /: \+\d+$/);
    const after = await worn('weapon');
    assert.deepEqual([after.reforged, after.id, after.lastRoll.length], [1, undefined, 32]);
    assert.notEqual(after.affixes[0].stat, sword().affixes[0].stat);
    assert.deepEqual(after.affixes.slice(1), plain(sword().affixes.slice(1)));
    const character = await row();
    assert.equal(character.gold, GOLD - cost.gold);
    assert.deepEqual(JSON.parse(character.materials), { 'material:common': 10 - cost.materials.count });
    assert.equal(JSON.parse(character.settlement).relations.enchantress, content.settlement.reforge.relationGain);
    // The other items stay as they were.
    assert.deepEqual(await worn('chest'), plain(mail()));

    // Its Statystyki count the new affix, as its fights do.
    const now = await hired();
    assert.notDeepEqual(now.stats, before.stats);
    assert.deepEqual(now.stats, await counted());
    // The next one costs more, as for the character's own items.
    assert.equal((await settlement()).reforge.items.find((item) => item.id === ID('weapon')).gold, reforgeCost(after, 1, content).gold);
  });

  test("refused for a companion the character does not have or a slot it wears nothing in, and while the companion is away on an exploration; one who stayed in the Kwatery is served", async () => {
    await stock({ materials: { 'material:common': 10, 'material:rare': 16 }, parts: { amber: 20, straps: 3 }, relations: { enchantress: points('trusted') } });
    const services = [
      ['reforge', { affix: 0 }],
      ['imbue', { element: 'fire' }],
      ['stars', {}],
      ['forge/raise', {}],
      ['forge/level', {}],
    ];
    const refused = async (path, body, status, code) => {
      const answer = await post(path, body);
      assert.deepEqual([answer.status, answer.data.error?.code], [status, code], `${path}: ${JSON.stringify(answer.data)}`);
      return answer.data.error.message;
    };
    for (const [path, more] of services) {
      await refused(path, { companionId: 'ktos-obcy', slot: 'weapon', ...more }, 404, 'no_companion');
      assert.equal(await refused(path, on('head', more), 404, 'item_not_found'), 'Towarzysz nie nosi nic w tym miejscu.');
      await refused(path, on('core', more), 404, 'item_not_found');
      await refused(path, { ...on('weapon', more), slot: undefined }, 404, 'item_not_found');
    }
    // As for the character's own items: a ring takes no element.
    await refused('imbue', on('ring', { element: 'fire' }), 400, 'wrong_slot');

    // Away with the character: every service waits, in the Kowadło's words.
    assert.equal((await explore()).status, 201);
    for (const [path, more] of services) {
      const slot = path === 'stars' ? 'ring' : 'weapon';
      assert.equal(await refused(path, on(slot, more), 409, 'busy'), 'Postać jest na wyprawie. Poczekaj na jej koniec.');
    }
    const character = await row();
    assert.deepEqual([character.gold, JSON.parse(character.materials), JSON.parse(character.parts)], [GOLD, { 'material:common': 10, 'material:rare': 16 }, { amber: 20, straps: 3 }]);
    assert.deepEqual((await stored()).companions[0].gear, plain(dobrogost().gear));

    // One who stays in the Kwatery is served while the character explores.
    await (await db()).prepare('DELETE FROM activities').run();
    assert.equal((await post('companion-stay', { companionId: COMPANION, stays: true })).status, 200);
    assert.equal((await explore()).status, 201);
    const imbued = await post('imbue', on('chest', { element: 'fire' }));
    assert.equal(imbued.status, 200, JSON.stringify(imbued.data));
    assert.equal((await worn('chest')).imbue.element, 'fire');
    const raised = await post('forge/raise', on('weapon'));
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.equal((await worn('weapon')).rarity, 'unique');
  });

  test("closer to the Zaklinaczka, a choice of three waits on the companion's item, nothing else is reforged meanwhile, and the choice writes the affix into it", async () => {
    await stock({ materials: { 'material:common': 10 }, relations: { enchantress: points('trusted') } });
    const done = await post('reforge', on('weapon', { affix: 0 }));
    assert.equal(done.status, 200, JSON.stringify(done.data));
    const { pending } = done.data;
    assert.deepEqual([pending.itemId, pending.companion, pending.slot, pending.options.length], [ID('weapon'), { id: COMPANION, name: 'Dobrogost' }, 'weapon', 3]);
    assert.equal(done.data.result, null);
    // The item holds the first drawn at once; the Osada keeps the companion,
    // the slot and the mark of its affixes.
    const waiting = (await stored()).pending;
    const first = await worn('weapon');
    assert.deepEqual(first.affixes[0], waiting.options[0]);
    assert.deepEqual([waiting.companionId, waiting.slot, waiting.reforged, waiting.mark, waiting.itemId], [COMPANION, 'weapon', 1, affixesMark(first), undefined]);
    assert.deepEqual((await settlement()).reforge.pending, pending);

    // While it waits, no other reforging starts, of the companion's or of
    // the character's, and the Kuźnia waits for the choice on it.
    assert.equal((await post('reforge', on('chest', { affix: 0 }))).data.error.code, 'choose_first');
    const own = await inBag(sword());
    assert.equal((await post('reforge', { itemId: own, affix: 0 })).data.error.code, 'choose_first');
    await stock({ materials: { 'material:common': 10, 'material:rare': 13 }, parts: { straps: 3 }, relations: { enchantress: points('trusted') + 5 } });
    assert.equal((await post('forge/raise', on('weapon'))).data.error.code, 'choose_first');
    // An element meanwhile leaves the choice waiting, as on the character's
    // own items.
    assert.equal((await post('imbue', on('weapon', { element: 'fire' }))).status, 200);
    assert.deepEqual((await settlement()).reforge.pending.options, pending.options);

    const chosen = await post('reforge/choose', { option: 2 });
    assert.equal(chosen.status, 200, JSON.stringify(chosen.data));
    assert.deepEqual([chosen.data.result.itemId, chosen.data.result.old, chosen.data.result.new], [ID('weapon'), pending.old, pending.options[2]]);
    const after = await worn('weapon');
    assert.deepEqual([after.affixes[0], after.reforged, after.imbue.element], [waiting.options[2], 1, 'fire']);
    assert.equal((await stored()).pending, undefined);
    assert.equal((await post('reforge/choose', { option: 0 })).data.error.code, 'no_choice');
    // The companion's numbers count the affix kept. (Not that they changed:
    // the drawn affix may give the same points as the one before, and the
    // deploy of 1.12.2026 failed on such a draw.)
    assert.deepEqual((await hired()).stats, await counted());
    // Paid once for the reforging and once for the element.
    assert.equal((await row()).gold, GOLD - reforgeCost(sword(), 0, content).gold - imbueCost(first, content).gold);
  });

  test('the choice is dropped when the companion is dismissed or wears another item there', async () => {
    await stock({ materials: { 'material:common': 20 }, relations: { enchantress: points('trusted') } });
    assert.ok((await post('reforge', on('weapon', { affix: 0 }))).data.pending);
    assert.equal((await post('dismiss', { companionId: COMPANION })).status, 200);
    assert.equal((await settlement()).reforge.pending, null);
    assert.equal((await post('reforge/choose', { option: 0 })).data.error.code, 'no_choice');
    // Another reforging may start: the character's own item.
    const own = await inBag(sword());
    const next = await post('reforge', { itemId: own, affix: 0 });
    assert.equal(next.status, 200, JSON.stringify(next.data));
    assert.equal(next.data.pending.itemId, own);

    // Hired again: a sword swapped in for the one the choice waits on.
    const database = await db();
    await database.prepare('UPDATE characters SET settlement = json_set(json_remove(settlement, \'$.pending\'), \'$.companions\', json(?))').bind(JSON.stringify([dobrogost()])).run();
    assert.ok((await post('reforge', on('weapon', { affix: 0 }))).data.pending);
    const other = await inBag({ ...sword(), affixes: [{ id: 'bear', kind: 'prefix', stat: 'strength', value: 19, monster: 'grass-snake' }] });
    const put = await post('equip', { companionId: COMPANION, itemId: other });
    assert.equal(put.status, 200, JSON.stringify(put.data));
    assert.equal((await settlement()).reforge.pending, null);
    assert.equal((await post('reforge/choose', { option: 0 })).data.error.code, 'no_choice');
    assert.equal((await worn('weapon')).affixes[0].id, 'bear');
  });

  test("Zaklęcie żywiołu on a companion's mail and sword: the element in the Osada's record, parts of the item's rarity paid (#308), and its fights take it along", async () => {
    // The mail and the sword are rare: both take Rzemienie.
    const cost = imbueCost(mail(), content);
    await stock({ materials: { 'material:rare': 4 }, parts: { [cost.part]: cost.count * 2 + 1 } });
    const before = await hired();
    const listed = (await settlement()).imbue.items.filter((item) => item.companion);
    assert.deepEqual(
      listed.map((item) => [item.id, item.slot, item.element, item.companion.name]),
      [
        [ID('chest'), 'chest', null, 'Dobrogost'],
        [ID('weapon'), 'weapon', null, 'Dobrogost'],
      ],
    );
    const done = await post('imbue', on('chest', { element: 'fire' }));
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.deepEqual(done.data.imbued, { item: listed[0].name, element: content.elementsById.fire.name });
    assert.deepEqual((await worn('chest')).imbue, plain(imbueEffect(mail(), 'fire', content)));
    let character = await row();
    assert.equal(character.gold, GOLD - cost.gold);
    assert.deepEqual([JSON.parse(character.parts), JSON.parse(character.materials)], [{ [cost.part]: cost.count + 1 }, { 'material:rare': 4 }]);
    assert.equal(JSON.parse(character.settlement).relations.enchantress, content.settlement.imbue.relationGain);
    // The mail gives a resistance to fire, no longer the Odporność na magię
    // (#342; from #193 it did).
    const now = await hired();
    assert.equal(now.stats.magicRating, before.stats.magicRating);
    assert.deepEqual(now.stats, await counted());
    assert.equal((await post('imbue', on('chest', { element: 'fire' }))).data.error.code, 'same_element');

    // The sword takes the parts of its rarity too, as the character's own items.
    const paid = await post('imbue', on('weapon', { element: 'lightning' }));
    assert.equal(paid.status, 200, JSON.stringify(paid.data));
    character = await row();
    assert.deepEqual(JSON.parse(character.parts), { [cost.part]: 1 });
    assert.equal(character.gold, GOLD - cost.gold - imbueCost(sword(), content).gold);
    assert.equal((await worn('weapon')).imbue.element, 'lightning');

    // The next exploration takes the companion with its elements along.
    assert.equal((await explore()).status, 201);
    const options = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
    const gear = options.companions.find((one) => one.id === COMPANION).gear;
    assert.deepEqual(gear.map((item) => [item.slot, item.imbue?.element ?? null]), [['weapon', 'lightning'], ['chest', 'fire'], ['ring', null]]);
  });

  test("Gwiazdki on a companion's ring at +10: a success sets the star, a failure takes the payment only, and a stale page or an item below +10 is refused (fixed rolls)", async () => {
    await stock({ parts: { amber: 20 }, relations: { enchantress: points('trusted') } });
    const before = await hired();
    const view = (await settlement()).ascension;
    assert.deepEqual(view.items.map((item) => [item.id, item.companion?.name, item.stars]), [[ID('ring'), 'Dobrogost', 0]]);
    const ascend = async (bytes, body) => {
      const database = await db();
      const answer = await withRoll(bytes, () => ascendAtEnchantress({ request: posted('/api/settlement/stars', cookie, body), env: { DB: database }, now: Date.now(), params: {} }));
      return answer.json();
    };
    const first = await ascend(rollBytes(0, 'success'), on('ring', { stars: 0 }));
    assert.deepEqual([first.stars.itemId, first.stars.result, first.stars.from, first.stars.to], [ID('ring'), 'success', 0, 1]);
    assert.ok(first.stars.gains.every((gain) => gain.before !== gain.after));
    const one = starCost(ring(), 1, content);
    let character = await row();
    assert.deepEqual([character.gold, JSON.parse(character.parts)], [GOLD - one.gold, { amber: 17 }]);
    assert.equal(JSON.parse(character.settlement).relations.enchantress, points('trusted') + content.settlement.ascension.relationGain);
    assert.equal((await worn('ring')).stars, 1);
    assert.equal(first.settlement.ascension.items[0].next.star, 2);
    const now = await hired();
    assert.notDeepEqual(now.stats.points, before.stats.points);
    assert.deepEqual(now.stats, await counted());

    const second = await ascend(rollBytes(1, 'failure'), on('ring', { stars: 1 }));
    assert.deepEqual([second.stars.result, second.stars.to], ['failure', 1]);
    character = await row();
    assert.deepEqual([character.gold, JSON.parse(character.parts)], [GOLD - one.gold - starCost(ring(), 2, content).gold, { amber: 13 }]);
    assert.deepEqual([(await worn('ring')).stars, (await worn('ring')).upgrade], [1, 10]);
    // The failed try stays on the item, and the next one has a higher chance.
    assert.equal((await worn('ring')).starTries, 1);
    assert.equal(second.settlement.ascension.items[0].next.chance, starChance(2, content, 1));

    // A tap on a page that showed other stars, and an item below +10.
    const stale = await post('stars', on('ring', { stars: 0 }));
    assert.deepEqual([stale.status, stale.data.error.code, stale.data.error.message], [409, 'item_changed', 'Przedmiot zmienił się w międzyczasie. Spróbuj jeszcze raz.']);
    assert.equal((await post('stars', on('weapon'))).data.error.code, 'not_upgraded');
    assert.equal((await row()).gold, character.gold);
  });

  test("the Kuźnia raises a companion's rare sword to unikalny once, for the character's gold and materials, with the relation", async () => {
    await stock({ materials: { 'material:rare': 7 } });
    const before = await hired();
    const offer = raiseOffer(sword(), 0, 0, content);
    const shown = (await settlement()).forge.items.find((item) => item.id === ID('weapon'));
    assert.deepEqual([shown.companion, shown.slot, shown.gold, shown.next, shown.have], [{ id: COMPANION, name: 'Dobrogost' }, 'weapon', offer.gold, 'unique', 7]);
    const raised = await post('forge/raise', on('weapon'));
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.deepEqual([raised.data.raised.itemId, raised.data.raised.before, raised.data.raised.after], [ID('weapon'), 'rare', 'unique']);
    assert.ok(raised.data.raised.points > 0);
    const after = await worn('weapon');
    assert.deepEqual([after.rarity, after.raised, after.affixes.length, after.lastRoll.length], ['unique', true, sword().affixes.length + 1, 32]);
    const character = await row();
    assert.equal(character.gold, GOLD - offer.gold);
    assert.deepEqual(JSON.parse(character.materials), { 'material:rare': 2 });
    const osada = JSON.parse(character.settlement);
    assert.deepEqual([osada.relations.smith, osada.reputation], [raised.data.raised.points, {}]);
    const now = await hired();
    assert.notDeepEqual(now.stats, before.stats);
    assert.deepEqual(now.stats, await counted());
    // Once per item.
    await stock({ materials: { 'material:unique': 10 } });
    assert.equal((await post('forge/raise', on('weapon'))).data.error.code, 'raised');
  });

  test("the Kuźnia raises a companion's sword to the character's level once, for the character's gold and materials (3762-A)", async () => {
    await stock({ materials: { 'material:rare': 9 } });
    const { level } = await row();
    const before = await hired();
    const offer = levelOffer(sword(), level, 0, content);
    const shown = (await settlement()).forge.items.find((item) => item.id === ID('weapon'));
    assert.deepEqual([shown.up.to, shown.up.gold, shown.up.have], [level, offer.gold, 9]);
    const { lines, power } = (await call('GET', `/api/settlement/forge/level?companionId=${COMPANION}&slot=weapon`, { cookie })).data;
    assert.ok(lines.length > 0 && lines.every((line) => line.was !== line.will), JSON.stringify(lines));
    assert.ok(power.change > 0);
    const raised = await post('forge/level', on('weapon'));
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.deepEqual([raised.data.leveled.itemId, raised.data.leveled.before, raised.data.leveled.after], [ID('weapon'), sword().level, level]);
    const after = await worn('weapon');
    assert.deepEqual([after.level, after.rarity, after.leveled.level], [level, 'rare', sword().level]);
    assert.deepEqual(after.damage, raiseLevel(sword(), level, content).damage);
    const character = await row();
    assert.equal(character.gold, GOLD - offer.gold);
    assert.deepEqual(JSON.parse(character.materials), { 'material:rare': 9 - offer.materials });
    const now = await hired();
    assert.notDeepEqual(now.stats, before.stats);
    assert.deepEqual(now.stats, await counted());
    assert.equal((await post('forge/level', on('weapon'))).data.error.code, 'leveled');
  });

  test('the lists name the companions\' items with their own ids, between what the character wears and its bag', async () => {
    const top = { ...mail(), upgrade: 10 };
    const wornByCharacter = await inBag(top, 'chest');
    const bagged = await inBag({ ...sword(), upgrade: 10 });
    const view = await settlement();
    const slots = companionSlots(content);
    const companions = (filter) =>
      slots
        .map((slot) => dobrogost().gear.find((item) => item.slot === slot))
        .filter((item) => item && filter(item))
        .map((item) => ID(item.slot));
    const ids = (list) => list.map((item) => item.id);
    assert.deepEqual(ids(view.reforge.items), [wornByCharacter, ...companions((item) => item.affixes.length > 0), bagged]);
    assert.deepEqual(ids(view.imbue.items), [wornByCharacter, ...companions((item) => ['weapon', 'chest'].includes(item.slot)), bagged]);
    assert.deepEqual(ids(view.ascension.items), [wornByCharacter, ...companions((item) => item.upgrade === 10), bagged]);
    assert.deepEqual(ids(view.forge.items), [wornByCharacter, ...companions(() => true), bagged]);
    for (const item of [view.reforge.items, view.imbue.items, view.ascension.items, view.forge.items].flat()) {
      if (typeof item.id === 'number') assert.equal(item.companion, undefined);
      else assert.deepEqual([item.equipped, item.companion, item.id], [false, { id: COMPANION, name: 'Dobrogost' }, ID(item.slot)]);
    }
    assert.equal(view.reforge.items[0].equipped, true);
    // The companion's own page names the item the same way, for the way to
    // the Zaklinaczka (companion-page.js): its card knows what she can do.
    const card = (await hired()).wear.find((place) => place.slot === 'ring').item;
    assert.deepEqual(card.enchant, { reforge: true, imbue: false, stars: true });
  });

  // Two taps at once: the handler called straight, the other tap's request
  // let in just before its save.
  for (const [name, handler, path, body, materials] of [
    ['reforge', reforgeAtEnchantress, '/api/settlement/reforge', on('weapon', { affix: 0 }), { 'material:common': 10 }],
    ['imbue', imbueAtEnchantress, '/api/settlement/imbue', on('chest', { element: 'fire' }), {}],
    ['stars', ascendAtEnchantress, '/api/settlement/stars', on('ring', { stars: 0 }), {}],
    ['forge/raise', raiseAtForge, '/api/settlement/forge/raise', on('weapon'), { 'material:rare': 10 }],
    ['forge/level', levelAtForge, '/api/settlement/forge/level', on('weapon'), { 'material:rare': 10 }],
  ]) {
    test(`two taps at once at ${name} make and pay one`, async () => {
      // Stars from Zaufany; the others with nothing to choose.
      // The zaklęcie żywiołu takes Rzemienie for the rare mail (#308).
      await stock({ materials, parts: { amber: 20, ...(name === 'imbue' && { straps: 6 }) }, relations: { enchantress: name === 'stars' ? points('trusted') : 0 } });
      const database = await db();
      const { level } = await row();
      const racing = meanwhile(database, /^UPDATE characters SET gold = gold - \?, (settlement|parts) = /, () => call('POST', path, { cookie, body }));
      await assert.rejects(handler({ request: posted(path, cookie, body), env: { DB: racing }, now: Date.now(), params: {} }), (error) => error.status === 409);
      assert.ok(racing.done);
      const character = await row();
      const item = await worn(body.slot);
      const price = {
        reforge: () => reforgeCost(sword(), 0, content).gold,
        imbue: () => imbueCost(mail(), content).gold,
        stars: () => starCost(ring(), 1, content).gold,
        'forge/raise': () => raiseOffer(sword(), 0, 0, content).gold,
        'forge/level': () => levelOffer(sword(), level, 0, content).gold,
      }[name]();
      assert.equal(character.gold, GOLD - price);
      if (name === 'reforge') assert.deepEqual([item.reforged, JSON.parse(character.materials)], [1, { 'material:common': 7 }]);
      if (name === 'imbue') assert.deepEqual([item.imbue.element, JSON.parse(character.parts)], ['fire', { amber: 20, straps: 3 }]);
      if (name === 'stars') assert.deepEqual([item.stars <= 1, JSON.parse(character.parts)], [true, { amber: 17 }]);
      if (name === 'forge/raise') assert.deepEqual([item.rarity, JSON.parse(character.materials)], ['unique', { 'material:rare': 5 }]);
      if (name === 'forge/level') assert.deepEqual([item.level, JSON.parse(character.materials)], [level, { 'material:rare': 10 - levelOffer(sword(), level, 0, content).materials }]);
    });
  }

  test("a gem being set in the companion's sword still goes into it after the Zaklinaczka reforged it meanwhile", async () => {
    await stock({ materials: { 'material:common': 10 } });
    const database = await db();
    await database.prepare(`UPDATE characters SET minerals = '{"quartz":2}', professions = '{"jewelcrafting":{"level":5,"xp":0}}'`).run();
    const started = await call('POST', '/api/professions/jewel', { cookie, body: { set: true, companionId: COMPANION, slot: 'weapon', gem: 'quartz' } });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    // At a profession's work the companion is at home: the Zaklinaczka serves it.
    const done = await post('reforge', on('weapon', { affix: 0 }));
    assert.equal(done.status, 200, JSON.stringify(done.data));
    // The item keeps its own number, by which the setting finds it.
    const reforged = await worn('weapon');
    const options = JSON.parse((await database.prepare('SELECT options FROM activities').first()).options);
    assert.equal(options.tag, reforged.tag);
    assert.match(reforged.tag, /^[0-9a-f]{16}$/);
    const minutes = started.data.character.activity.minutes;
    await database.prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run();
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    assert.equal(claimed.data.report.set.text, `Kwarc tkwi teraz w przedmiocie, który nosi Dobrogost: ${claimed.data.report.set.item.name}.`);
    const after = await worn('weapon');
    assert.deepEqual([after.gem, after.reforged, after.affixes], ['quartz', 1, reforged.affixes]);
  });
});
