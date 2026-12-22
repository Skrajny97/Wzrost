// The Skrzynia Konta's goods at hand on the pages (chest-goods.js;
// DECISIONS.md, "Skrzynia Konta pod ręką (22.12.2026)"), on just enough of a
// page (helpers/narrator-page.js): the counts come by one small request for
// the kinds a part of a page uses and the part is drawn again with them, "w
// tym 8 ze Skrzyni Konta"; the most a recipe makes counts both; an answer
// that took goods out of the chest corrects the counts at once; and a
// character below the chest's level asks for nothing. The rules are the
// server's (test/at-hand.test.js).

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let goods;
let call;
let transmuteForm;
let sent = [];
let stock = {};

const CONTENT = {
  chestLevel: 20,
  resources: [{ id: 'wood', name: 'Drewno', genitive: 'drewna' }],
  materials: [{ id: 'material', name: 'Materiał', names: { rare: 'Materiał rzadki' } }],
  rarities: [],
};
const recipe = (more = {}) => ({ id: 'salve', name: 'Maść', herbs: [{ id: 'mint', name: 'Mięta', need: 2, have: 5 }], ingredients: [{ id: 'carp', name: 'Karp', need: 1, have: 1, group: 'fish' }], most: 1, ...more });
const GEMS = [
  { id: 'quartz', name: 'Kwarc', have: 3 },
  { id: 'agate', name: 'Agat', have: 0 },
];

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, ...CONTENT };
  state.user = { id: 7 };
  globalThis.fetch = async (path, options = {}) => {
    sent.push(String(path));
    const asked = new URL(String(path), 'https://test.insightrpg.com').searchParams.get('kinds');
    const answer = asked ? { stock: Object.fromEntries(asked.split(',').map((kind) => [kind, { ...stock[kind] }])) } : JSON.parse(options.body ?? '{}').answer ?? {};
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ call } = await import('../src/client/state.js'));
  goods = await import('../src/client/chest-goods.js');
  ({ transmuteForm } = await import('../src/client/transmute.js'));
});

beforeEach(() => {
  sent = [];
  stock = { herb: { mint: 8 }, pantry: { carp: 40 }, part: { scraps: 6 }, resource: { wood: 100 }, mineral: { quartz: 30 }, material: { 'material:rare': 4 } };
  state.chest = { user: null, goods: {}, at: {}, moves: 0, waiting: {} };
  state.character = {
    ...state.character,
    level: 40,
    gold: 10,
    resources: { wood: 20 },
    minerals: [{ id: 'quartz', count: 3 }],
    crafting: { parts: [{ id: 'scraps', count: 1 }] },
    professions: { brewing: { cap: 5, recipes: [recipe(), { id: 'far', hidden: true }] }, jewelcrafting: { transmute: { cost: 10 }, gems: GEMS, rarities: [{ id: 'common', gem: GEMS[0], maxCount: 9 }] } },
  };
});

describe("the chest's goods on the pages", () => {
  test('a part of a page is drawn at once with its own goods and again with those of the chest, asked for once for the kinds it uses', async () => {
    const mint = () => goods.atHand(state.character).professions.brewing.recipes[0].herbs[0];
    const holder = globalThis.document.createElement('div');
    let draws = 0;
    const draw = () => {
      draws += 1;
      const node = globalThis.document.createElement('p');
      node.textContent = goods.haveText(mint().have, mint().chest);
      Object.defineProperty(node, 'isConnected', { value: true });
      node.replaceWith = (next) => holder.replaceChildren(...holder.children.map((child) => (child === node ? next : child)));
      return node;
    };
    holder.append(goods.withChest(['herb', 'pantry'], draw), goods.withChest(['herb'], draw));
    assert.deepEqual(holder.children.map((node) => node.textContent), ['5', '5']);
    await settled();
    assert.deepEqual(sent, ['/api/chest/stock?kinds=herb,pantry']);
    assert.deepEqual(holder.children.map((node) => node.textContent), ['13, w tym 8 ze Skrzyni Konta', '13, w tym 8 ze Skrzyni Konta']);
    assert.equal(draws, 4);
    // Told lately, they are not asked for again.
    goods.withChest(['herb'], draw);
    await settled();
    assert.equal(sent.length, 1);
  });

  test("the most of a recipe, the parts, the camp's resources and the gems count both; the character itself stays as it is", async () => {
    await goods.chestTold(['herb', 'pantry', 'part', 'resource', 'mineral', 'material'], () => {});
    const mine = goods.atHand(state.character);
    const [salve, far] = mine.professions.brewing.recipes;
    // 13 mint for 2 each is 6, the longest brewing holds 5.
    assert.deepEqual([salve.most, salve.herbs[0].have, salve.ingredients[0].chest, far.hidden], [5, 13, 40, true]);
    assert.deepEqual(mine.crafting.parts[0], { id: 'scraps', count: 7, chest: 6 });
    assert.deepEqual(mine.resources, { wood: 120 });
    assert.deepEqual([mine.professions.jewelcrafting.gems[0].have, mine.professions.jewelcrafting.rarities[0].gem.chest], [33, 30]);
    assert.deepEqual([state.character.resources.wood, state.character.professions.brewing.recipes[0].most, GEMS[0].have], [20, 1, 3]);
    // What an action takes out of the chest: nothing while its own suffice.
    const wood = (count) => goods.costUse({ gold: 5, wood: count });
    assert.deepEqual([wood(20), wood(50)], ['', 'Ze Skrzyni Konta: 30 × Drewno.']);
    // Materials of a rarity.
    const need = goods.needAtHand({ rarity: 'rare', count: 3, have: 1, takes: null });
    assert.deepEqual([need.have, need.chest, need.takes.map((one) => [one.key, one.count])], [5, 4, [['material:rare', 3]]]);
    assert.equal(goods.costUse({ wood: 21 }, need), 'Ze Skrzyni Konta: 1 × Drewno, 2 × Materiał rzadki.');
    assert.equal(goods.haveText(8, 8), '8 w Skrzyni Konta');
    assert.equal(goods.needAtHand({ rarity: 'rare', count: 9, have: 1, takes: null }).takes, null);
  });

  test('what an answer took out of the chest leaves the counts at once, and a change in the chest asks for them again', async () => {
    await goods.chestTold(['mineral'], () => {});
    assert.equal(goods.inChest('mineral', 'quartz'), 30);
    await call('POST', '/api/professions/transmute', { answer: { fromChest: { mineral: { quartz: 27 } } } });
    assert.equal(goods.inChest('mineral', 'quartz'), 3);
    await call('POST', '/api/chest/goods/put', {});
    stock.mineral.quartz = 50;
    await goods.chestTold(['mineral'], () => {});
    assert.equal(goods.inChest('mineral', 'quartz'), 50);
    // Another account on this device has none of them.
    state.user = { id: 8 };
    assert.equal(goods.inChest('mineral', 'quartz'), 0);
    state.user = { id: 7 };
  });

  test('the Przemiana offers what both make, and says what comes from the chest', async () => {
    await goods.chestTold(['mineral'], () => {});
    const card = transmuteForm({ chosen: 'quartz', onChoose() {} });
    assert.match(card.textContent, /Masz: 33, w tym 30 ze Skrzyni Konta · wystarczy na 3 przemiany/);
    assert.match(card.textContent, /Ze Skrzyni Konta: 7 × Kwarc\./);
  });

  test("below the chest's level nothing is asked for and nothing is added", async () => {
    state.character = { ...state.character, level: 19 };
    await goods.chestTold(['herb'], () => assert.fail('drawn again'));
    assert.deepEqual(sent, []);
    assert.equal(goods.atHand(state.character), state.character);
  });
});
