// The Skrzynia Konta's goods at hand (at-hand.js; DECISIONS.md, "Skrzynia
// Konta pod ręką (22.12.2026)"; a player's idea, through the author:
// „Sprawić żeby materiały do craftu znajdujące się w skrzyni konta były
// dostępne do użytku dla wszystkich postaci bez wyciągania ich”): what a
// character uses up comes from its own goods first and what they lack from
// the chest, in the same batch as the work itself, so nothing is used
// twice, and nothing moves when the work is not made. What a character
// gives away or sells still goes from its own alone.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { chestGives, createRng, generateItem, imbueCost, lackingWants, raiseOffer, reforgeCost, resourceExchange, starCost, upgradeCost, upgradeView, wantsOf } from '../src/engine/index.js';
import { startBrewing } from '../src/server/brewing.js';
import { startCooking } from '../src/server/cooking.js';
import { readFeatures } from '../src/server/features.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const LEVEL = content.balance.account.chestLevel;
const FLAGS = { PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', PACE: 'data' };
// A potion of herbs alone and a dish of the first level.
const POTION = content.potions.find((potion) => potion.level === 1 && !potion.ingredients);
const [HERB, NEED] = Object.entries(POTION.herbs)[0];
const DISH = content.dishes.find((dish) => dish.level === 1);
const partOf = (rarity) => content.partsByRarity[rarity].id;
const points = (id) => content.settlement.standings.find((standing) => standing.id === id).points;

describe('what the chest gives, in the engine', () => {
  const rows = [
    { id: 1, characterId: 7, kind: 'herb', good: 'mint', count: 4, traded: 0 },
    { id: 2, characterId: 9, kind: 'herb', good: 'mint', count: 5, traded: 2 },
    { id: 3, characterId: 7, kind: 'part', good: 'mint', count: 90, traded: 0 },
  ];

  test("only what the character's own goods lack, its own pieces of the chest first", () => {
    const held = { herb: { mint: 3 }, pantry: { carp: 8 } };
    const lacking = lackingWants([...wantsOf('herb', { mint: 10, sage: 2 }), ...wantsOf('pantry', { carp: 8 })], (kind, id) => held[kind]?.[id] ?? 0);
    assert.deepEqual(lacking, [
      { kind: 'herb', ids: ['mint'], count: 7 },
      { kind: 'herb', ids: ['sage'], count: 2 },
    ]);
    const { takes, taken } = chestGives(lacking, rows, 9);
    assert.deepEqual(taken, { herb: { mint: 7 } });
    assert.deepEqual(
      takes.map(({ row, count, traded, gone }) => [row.id, count, traded, gone]),
      [
        [2, 5, 2, true],
        [1, 2, 0, false],
      ],
    );
  });

  test('as many as it has when it has too few, and any goods of a want add up', () => {
    assert.deepEqual(chestGives([{ kind: 'herb', ids: ['mint'], count: 100 }], rows, 1).taken, { herb: { mint: 9 } });
    const stacks = [
      { id: 1, characterId: 7, kind: 'material', good: 'a:rare', count: 2, traded: 0 },
      { id: 2, characterId: 7, kind: 'material', good: 'b:rare', count: 9, traded: 0 },
    ];
    assert.deepEqual(chestGives([{ kind: 'material', ids: ['a:rare', 'b:rare'], count: 5 }], stacks, 7).taken, { material: { 'a:rare': 2, 'b:rare': 3 } });
    assert.deepEqual(wantsOf('herb', { mint: 0, sage: -2, dill: 1.5, comfrey: Number.NaN }), []);
  });
});

describe('the Skrzynia Konta at hand through the API', () => {
  const { call, db, signUp } = useServer(FLAGS);
  let cookie;
  let user;
  let mira;
  let other;

  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const row = () => first('SELECT * FROM characters WHERE id = ?', mira);
  const held = async (column) => JSON.parse((await row())[column] ?? '{}');
  // The character's own goods, `columns` by column.
  const holds = async (columns) => {
    const entries = Object.entries(columns);
    await run(`UPDATE characters SET ${entries.map(([column]) => `${column} = ?`).join(', ')} WHERE id = ?`, ...entries.map(([, value]) => (typeof value === 'object' ? JSON.stringify(value) : value)), mira);
  };
  const store = (character, kind, good, count) => run('INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, ?, ?, ?, 0)', user, character, kind, good, count);
  const emptyChest = () => run('DELETE FROM chest_goods');
  // The chest's pieces of a good, all together, and of one character.
  const stored = async (kind, good, character = null) =>
    (await first('SELECT COALESCE(SUM(count), 0) AS count FROM chest_goods WHERE kind = ? AND good = ? AND (? IS NULL OR character_id = ?)', kind, good, character, character)).count;
  const post = (path, body) => call('POST', path, { cookie, body });
  const idle = async () => {
    await run('DELETE FROM activities');
    await run('DELETE FROM avatar_activities');
  };
  const inBag = async (item) => (await run('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)', mira, JSON.stringify(item))).meta.last_row_id;

  beforeEach(async () => {
    ({ cookie } = await signUp('skrzynia'));
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Mira', classId: 'warrior', appearance: 'female' } })).status, 201);
    ({ id: mira, user_id: user } = await first('SELECT id, user_id FROM characters'));
    // Another character of the account that put goods in; its row alone counts.
    other = mira + 1000;
    await run('UPDATE characters SET level = 40, class_level = 40, gold = 50000000 WHERE id = ?', mira);
    readFeatures(FLAGS);
  });

  test("a brewing takes the character's own herbs first and the rest from the chest; called back it gives all of them to the bag", async () => {
    await holds({ herbs: { [HERB]: NEED } });
    await store(other, 'herb', HERB, NEED * 5);
    await store(mira, 'herb', HERB, NEED);
    // What the page asks for: the kinds it uses, all characters' together.
    const stock = await call('GET', '/api/chest/stock?kinds=herb,pantry,part', { cookie });
    assert.deepEqual(stock.data, { stock: { herb: { [HERB]: NEED * 6 }, part: {}, pantry: {} } });
    assert.equal((await call('GET', '/api/chest/stock?kinds=gold', { cookie })).status, 400);

    const started = await post('/api/professions/brew', { recipe: POTION.id, count: 4 });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    assert.deepEqual(started.data.fromChest, { herb: { [HERB]: NEED * 3 } });
    assert.equal((await held('herbs'))[HERB], undefined);
    // Its own pieces of the chest went before the other character's.
    assert.deepEqual([await stored('herb', HERB, mira), await stored('herb', HERB, other)], [0, NEED * 3]);

    // Called back at once: every herb comes to the one that ordered, and
    // the chest stays as it was left.
    assert.equal((await post('/api/hunts/cancel', {})).status, 200);
    assert.equal((await held('herbs'))[HERB], NEED * 4);
    assert.equal(await stored('herb', HERB), NEED * 3);

    // With enough of its own the chest is left alone, and the answer is
    // silent about it.
    const own = await post('/api/professions/brew', { recipe: POTION.id, count: 2 });
    assert.equal(own.status, 201);
    assert.equal(own.data.fromChest, undefined);
    assert.equal(await stored('herb', HERB), NEED * 3);
  });

  test('nothing moves when both have too few, below the level of the chest, or when it is sold', async () => {
    await holds({ herbs: { [HERB]: NEED } });
    await store(other, 'herb', HERB, NEED);
    const short = await post('/api/professions/brew', { recipe: POTION.id, count: 3 });
    assert.equal(short.status, 400, JSON.stringify(short.data));
    // What is short is named, with how much three take (last-work.js).
    assert.equal(short.data.error.message, `Brakuje: ${content.herbsById[HERB].name} (potrzeba ${NEED * 3}).`);
    assert.deepEqual([(await held('herbs'))[HERB], await stored('herb', HERB)], [NEED, NEED]);
    // Selling goes from the bag alone.
    assert.equal((await post('/api/herbs/sell', { herbId: HERB, count: NEED + 1 })).status >= 400, true);

    await run('UPDATE characters SET level = ? WHERE id = ?', LEVEL - 1, mira);
    assert.deepEqual((await call('GET', '/api/chest/stock?kinds=herb', { cookie })).data, { stock: { herb: {} } });
    const young = await post('/api/professions/brew', { recipe: POTION.id, count: 2 });
    assert.equal(young.status, 400);
    assert.deepEqual([(await held('herbs'))[HERB], await stored('herb', HERB)], [NEED, NEED]);
  });

  test('two at the same moment never use a piece twice', async () => {
    const database = await db();
    const brew = (env) => startBrewing({ request: posted('/api/professions/brew', cookie, { recipe: POTION.id, count: 2 }), env: { DB: env }, now: Date.now(), params: {} });
    const refused = async (between) => {
      const racing = meanwhile(database, /DELETE FROM chest_goods|UPDATE chest_goods/, between);
      await assert.rejects(brew(racing), (error) => error.status === 409 && error.code === 'character_changed');
      assert.equal(racing.done, true);
      assert.equal(await first('SELECT 1 AS yes FROM activities'), null);
    };
    // Another character takes a piece out of the chest meanwhile: this one
    // starts nothing and keeps what it had.
    await store(other, 'herb', HERB, NEED * 3);
    await holds({ herbs: {} });
    await refused(() => run('UPDATE chest_goods SET count = count - 1'));
    assert.deepEqual([await held('herbs'), await stored('herb', HERB)], [{}, NEED * 3 - 1]);
    // Its own row moved meanwhile (another device).
    await refused(() => run('UPDATE characters SET version = version + 1 WHERE id = ?', mira));
    assert.deepEqual([await held('herbs'), await stored('herb', HERB)], [{}, NEED * 3 - 1]);

    // Two real requests at once, the character's brewing and its Awatar's:
    // the herbs of two potions are used once.
    await emptyChest();
    await store(other, 'herb', HERB, NEED * 2);
    await run('UPDATE characters SET avatar_at = 1 WHERE id = ?', mira);
    const answers = await Promise.all([post('/api/professions/brew', { recipe: POTION.id, count: 2 }), post('/api/professions/brew', { recipe: POTION.id, count: 2, avatar: true })]);
    assert.deepEqual(answers.map((answer) => answer.status === 201).sort(), [false, true]);
    assert.deepEqual([await held('herbs'), await stored('herb', HERB)], [{}, 0]);
  });

  test('the other works: a cooking, an order and an exchange of the Warsztat, a jewel, a setting and a transmuting', async () => {
    await run('UPDATE characters SET professions = ? WHERE id = ?', JSON.stringify(Object.fromEntries(content.professions.map((profession) => [profession.id, { level: 60, xp: 0 }]))), mira);
    await holds({ herbs: {}, pantry: {}, parts: {}, minerals: {}, resources: {}, materials: {} });
    const nothing = async () => {
      for (const column of ['herbs', 'pantry', 'parts', 'minerals', 'resources']) for (const [id, count] of Object.entries(await held(column))) assert.equal(count, 0, `${column} ${id}`);
      await idle();
      await emptyChest();
    };

    for (const [id, need] of Object.entries(DISH.ingredients)) await store(other, content.herbsById[id] ? 'herb' : 'pantry', id, need * 2);
    const cooked = await post('/api/professions/cook', { recipe: DISH.id, count: 2 });
    assert.equal(cooked.status, 201, JSON.stringify(cooked.data));
    await nothing();

    // Everything the order asks for lies in the chest, and it leaves the
    // rest there.
    for (const part of content.parts) await store(other, 'part', part.id, 500);
    for (const resource of content.resources) await store(other, 'resource', resource.id, 5000);
    const crafted = await post('/api/professions/craft', { baseId: 'sword', rarity: 'common', count: 2 });
    assert.equal(crafted.status, 201, JSON.stringify(crafted.data));
    const used = JSON.parse((await first('SELECT options FROM activities')).options);
    assert.deepEqual(crafted.data.fromChest, { part: used.parts, resource: used.resources });
    for (const [id, count] of Object.entries(used.parts)) assert.equal(await stored('part', id), 500 - count);
    for (const [id, count] of Object.entries(used.resources)) assert.equal(await stored('resource', id), 5000 - count);
    await nothing();

    const { rate } = content.workshop.exchange;
    await store(other, 'part', partOf('common'), rate * 3);
    await holds({ parts: { [partOf('common')]: 1 } });
    const exchanged = await post('/api/professions/exchange', { partId: partOf('rare'), count: 2 });
    assert.equal(exchanged.status, 200, JSON.stringify(exchanged.data));
    assert.deepEqual(exchanged.data.fromChest, { part: { [partOf('common')]: rate * 2 - 1 } });
    assert.equal((await held('parts'))[partOf('rare')], 2);
    assert.equal(await stored('part', partOf('common')), rate + 1);
    await holds({ parts: {} });
    await nothing();

    for (const mineral of content.minerals) await store(other, 'mineral', mineral.id, 100);
    const [ring] = content.bases.filter((base) => base.slot === 'ring');
    const jewel = await post('/api/professions/jewel', { baseId: ring.id, rarity: 'common', count: 1 });
    assert.equal(jewel.status, 201, JSON.stringify(jewel.data));
    assert.deepEqual(jewel.data.fromChest.mineral, JSON.parse((await first('SELECT options FROM activities')).options).minerals);
    await idle();
    const gem = content.minerals.find((mineral) => mineral.kind === 'gem');
    const itemId = await inBag(generateItem({ baseId: 'sword', level: 25, rarityId: 'rare', area: content.areas[0] }, createRng('at-hand'), content));
    const before = await stored('mineral', gem.id);
    const set = await post('/api/professions/jewel', { set: true, itemId, gem: gem.id });
    assert.equal(set.status, 201, JSON.stringify(set.data));
    assert.deepEqual(set.data.fromChest, { mineral: { [gem.id]: 1 } });
    assert.equal(await stored('mineral', gem.id), before - 1);
    // Called back, the gem is with the character.
    assert.equal((await post('/api/hunts/cancel', {})).status, 200);
    assert.equal((await held('minerals'))[gem.id], 1);
    const { cost } = content.jewelcrafting.transmute;
    const transmuted = await post('/api/professions/transmute', { gem: gem.id, count: 2 });
    assert.equal(transmuted.status, 200, JSON.stringify(transmuted.data));
    assert.deepEqual(transmuted.data.fromChest, { mineral: { [gem.id]: cost * 2 - 1 } });
    assert.equal(await stored('mineral', gem.id), before - 1 - (cost * 2 - 1));
  });

  test('the services on items and the camp: the Kowadło, the Kuźnia, the Zaklinaczka, the Garbarnia, a build, its queue and the exchange', async () => {
    const sword = (more = {}) => ({ ...generateItem({ baseId: 'sword', level: 25, rarityId: 'rare', area: content.areas[0] }, createRng('at-hand'), content), ...more });
    const relations = { enchantress: points('trusted'), [content.settlement.forge.resident]: points('trusted') };
    await holds({ settlement: { relations }, materials: {}, parts: {}, resources: {} });
    const now = Date.now();
    const build = (id, level) => run('INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT (character_id, building_id) DO UPDATE SET level = excluded.level, ends_at = excluded.ends_at', mira, id, level, now - 1000);
    for (const building of content.buildings.filter((one) => !one.fortress)) await build(building.id, 5);
    const MATERIAL = 'material:rare';
    for (const resource of content.resources) await store(other, 'resource', resource.id, 90000);
    for (const part of content.parts) await store(other, 'part', part.id, 500);
    for (const rarity of content.rarities) await store(other, 'material', `material:${rarity.id}`, 500);
    await store(other, 'scroll', 'ward-scroll', 3);
    await store(other, 'scroll', 'steady-scroll', 3);
    const takes = async (kind, id, action) => {
      const before = await stored(kind, id);
      const answer = await action();
      assert.equal(answer.status < 300, true, JSON.stringify(answer.data));
      return { took: before - (await stored(kind, id)), told: answer.data.fromChest };
    };

    // The Kowadło from +4 to +5: ore and a piece of material.
    const upgraded = sword({ upgrade: 4 });
    const { next } = upgradeView(upgraded, 10, content);
    const onAnvil = await inBag(upgraded);
    const anvil = await takes('resource', 'iron-ore', () => post(`/api/items/${onAnvil}/upgrade`, {}));
    assert.equal(anvil.took, next.cost['iron-ore']);
    assert.deepEqual(anvil.told, { resource: { 'iron-ore': next.cost['iron-ore'] }, material: { [MATERIAL]: next.materials.count } });
    // A Zwój utrwalenia asked for comes from the chest too, one not asked
    // for stays.
    const steady = await takes('scroll', 'steady-scroll', async () => post(`/api/items/${await inBag(sword({ upgrade: 2 }))}/upgrade`, { steady: true }));
    assert.deepEqual([steady.took, steady.told.scroll], [1, { 'steady-scroll': 1 }]);
    assert.deepEqual([(await row()).steady_scrolls, await stored('scroll', 'ward-scroll')], [0, 3]);

    // The Kuźnia's raise, and the Zaklinaczka's three services.
    const plain = sword();
    const raise = raiseOffer(plain, points('trusted'), 0, content);
    const raised = await takes('material', MATERIAL, async () => post('/api/settlement/forge/raise', { itemId: await inBag(plain) }));
    assert.equal(raised.took, raise.materials);
    const affix = reforgeCost(plain, 0, content).materials;
    const reforgeId = await inBag(plain);
    const reforged = await takes('material', `material:${affix.rarity}`, () => post('/api/settlement/reforge', { itemId: reforgeId, affix: 0 }));
    assert.equal(reforged.took, affix.count);
    const element = imbueCost(plain, content);
    const imbued = await takes('part', element.part, () => post('/api/settlement/imbue', { itemId: reforgeId, element: 'fire' }));
    assert.equal(imbued.took, element.count);
    const star = starCost(sword({ upgrade: 10 }), 1, content);
    const starred = await takes('part', star.part, async () => post('/api/settlement/stars', { itemId: await inBag(sword({ upgrade: 10 })), stars: 0 }));
    assert.equal(starred.took, star.count);
    assert.deepEqual(await held('parts'), {});

    // The Garbarnia re-stitches the chest's pieces; it buys only the
    // character's own.
    const stitched = await takes('material', MATERIAL, () => post('/api/settlement/tannery/stitch', { key: MATERIAL, count: 3 }));
    assert.equal(stitched.took, 3);
    assert.deepEqual(await held('materials'), { 'material:unique': 3 });
    assert.equal((await post('/api/settlement/tannery', { key: MATERIAL, count: 1 })).status, 409);

    // A build and the next one in the queue, paid with resources of the
    // chest; the first called off, they come to the character.
    const [house, later] = content.buildings.filter((one) => !one.fortress && one.id !== content.camp.id && Object.keys(upgradeCost(one, 6)).some((id) => id !== 'gold'));
    for (const building of [house, later]) {
      const { gold: _, ...cost } = upgradeCost(building, 6);
      const [[id, amount]] = Object.entries(cost);
      const built = await takes('resource', id, () => post('/api/camp/build', { buildingId: building.id }));
      assert.equal(built.took, amount);
      assert.deepEqual(built.told, { resource: cost });
    }
    assert.equal((await post('/api/camp/cancel', { buildingId: later.id, level: 6 })).status, 200);
    const { gold: _, ...back } = upgradeCost(later, 6);
    assert.deepEqual(Object.fromEntries(Object.entries(await held('resources')).filter(([, count]) => count > 0)), back);

    await holds({ resources: {} });
    const [from, to] = resourceExchange(5, content).resources;
    const { rate } = resourceExchange(5, content);
    const exchanged = await takes('resource', from, () => post('/api/camp/exchange', { from, to, amount: 7 }));
    assert.equal(exchanged.took, 7 * rate);
    assert.equal((await held('resources'))[to], 7);
  });

  test('a work whose place another took meanwhile leaves the goods in the chest', async () => {
    // A cooking whose place another work took meanwhile.
    for (const [id, need] of Object.entries(DISH.ingredients)) await store(other, content.herbsById[id] ? 'herb' : 'pantry', id, need);
    await holds({ herbs: {}, pantry: {} });
    const database = await db();
    const racing = meanwhile(database, /INSERT INTO activities/, () =>
      run("INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start) VALUES (?, 'herbs', 'grove', 60, 0, 1, 'x', 10)", mira),
    );
    await assert.rejects(startCooking({ request: posted('/api/professions/cook', cookie, { recipe: DISH.id, count: 1 }), env: { DB: racing }, now: Date.now(), params: {} }), (error) => error.status === 409);
    assert.equal(racing.done, true);
    for (const [id, need] of Object.entries(DISH.ingredients)) assert.equal(await stored(content.herbsById[id] ? 'herb' : 'pantry', id), need);
    assert.deepEqual([await held('herbs'), await held('pantry')], [{}, {}]);
  });
});
