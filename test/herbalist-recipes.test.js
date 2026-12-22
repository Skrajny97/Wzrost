// Jagna's six recipes of Alchemia (question 121 A). Until 0.8.49 she taught
// them by the relation with her or the reputation of the Bractwo Zielarzy
// (682 A and C); since 3043 A (the author, 22.12.2026) the level of Alchemia
// alone opens them, as every other recipe of the professions, and she gives
// her own potions once at Zaufany and once at Przyjaciel (gifts.standing,
// resident-gifts.test.js). A potion of such a recipe works, as any, with its
// recipe known, or from its level of the character (1272).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { brewingReport, drawQuests, encyclopediaView, herbalistStock, knownPotions, orderGoods, potionPrice } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { standings, herbalist, gifts } = content.settlement;
const ids = (potions) => potions.map((potion) => potion.id);
const TRUSTED = ['owl-draught', 'bearskin-brew', 'wolf-strength-brew'];
const FRIEND = ['burn-brew', 'evil-eye-brew', 'jagna-balm'];
const HERS = [...TRUSTED, ...FRIEND];

describe("Jagna's recipes in the engine", () => {
  test('six recipes, each above the potion it answers, and the potions she gives are of them', () => {
    const answers = { 'owl-draught': 'focus-draught', 'bearskin-brew': 'stoneskin-brew', 'wolf-strength-brew': 'strength-brew', 'evil-eye-brew': 'mistletoe-elixir', 'jagna-balm': 'greater-healing' };
    for (const [id, system] of Object.entries(answers)) {
      const [hers, base] = [content.potionsById[id], content.potionsById[system]];
      const [kind] = Object.keys(base.effect);
      assert.ok(hers.effect[kind] > base.effect[kind] && hers.level > base.level, id);
      assert.equal(hers.fights, base.fights, id);
    }
    // The burn brew does for Oparzenie what the antidote does for Zatrucie.
    const burn = content.potionsById['burn-brew'];
    assert.deepEqual([burn.effect, burn.cures], [content.potionsById.antidote.effect, 'burning']);
    assert.deepEqual(Object.fromEntries(Object.entries(gifts.standing.herbalist).map(([standing, potions]) => [standing, Object.keys(potions)])), { trusted: TRUSTED, friend: FRIEND });
  });

  test('the level of Alchemia alone opens them, as every recipe (3043 A)', () => {
    for (const potion of content.potions) {
      assert.ok(ids(knownPotions(potion.level, content)).includes(potion.id), potion.id);
      assert.ok(!ids(knownPotions(potion.level - 1, content)).includes(potion.id), potion.id);
    }
    assert.ok(content.potions.every((potion) => !('taught' in potion)));
  });

  test('her shelf still holds the herbs of her recipes from the standing of her potions on', () => {
    for (const [standing, potions] of Object.entries(gifts.standing.herbalist)) {
      const shelf = new Set(herbalistStock(standings.find((one) => one.id === standing).points, 1, content).herbs.map((herb) => herb.id));
      for (const id of Object.keys(potions)) for (const herb of Object.keys(content.potionsById[id].herbs)) assert.ok(shelf.has(herb), `${id}: ${herb}`);
    }
  });

  test('the report of a brewing reveals them at their level', () => {
    const report = brewingReport(
      {
        potion: content.potionsById['lesser-healing'],
        minutes: 60,
        startedAt: 0,
        endsAt: 3600000,
        seed: 's',
        made: { count: 6, bonus: 0 },
        stopped: false,
        before: { level: 39, xp: 0 },
        after: { level: 41, xp: 0 },
        character: newCharacter('cleric', { level: 40 }),
        xp: 10,
        work: { level: 40, xp: 0, timePoints: 0, messages: [] },
      },
      content,
    );
    assert.deepEqual(report.revealed, ['owl-draught']);
    assert.ok(report.system.includes('System odsłania nowy przepis: Sowi napar'));
  });

  test('orders and narrator quests ask for them from their level', () => {
    const character = newCharacter('warrior', { level: 60, classLevel: 60, met: [], professions: { alchemy: { level: 60, xp: 0 } } });
    const ordered = orderGoods(character, content).filter((good) => good.kind === 'potion').map((good) => good.key);
    assert.deepEqual(ordered.filter((id) => HERS.includes(id)), [...TRUSTED, 'burn-brew']);
    const brews = Array.from({ length: 100 }, (_, index) => drawQuests('daily', { character, hasTable: true, hasProfessions: true, seed: `q${index}` }, content))
      .flat()
      .filter((quest) => quest.kind === 'brew')
      .map((quest) => quest.target);
    assert.ok(brews.some((target) => HERS.includes(target)));
    assert.ok(!brews.includes('jagna-balm'));
  });

  test('the Encyklopedia tells of them as of any recipe', () => {
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [] }, content);
    // 22, and the nine recipes of Alchemia's mastery (952.2).
    assert.equal(view.potions.all, 31);
    const entries = view.potions.tiers.flatMap((tier) => tier.entries);
    assert.deepEqual(entries.find((entry) => entry.id === 'owl-draught').sources, ['Alchemia: przepis od 40. poziomu.']);
    assert.deepEqual(entries.find((entry) => entry.id === 'jagna-balm').sources, ['Alchemia: przepis od 75. poziomu.']);
  });

  test("a potion's price counts its fish or crop as its herbs, as a dish's, and a part not (3051 A)", () => {
    const { priceFactor } = content.brewing;
    // 142 zł of herbs and a Złotołuski karp of 80.
    assert.equal(potionPrice(content.potionsById['halny-wind-draught'], content), priceFactor * (142 + 80));
    assert.equal(potionPrice(content.potionsById['owl-draught'], content), priceFactor * (42 + 14));
    // With a part, or with herbs alone, the herbs alone.
    assert.equal(potionPrice(content.potionsById['bearskin-brew'], content), priceFactor * 38);
    assert.equal(potionPrice(content.potionsById['jagna-balm'], content), priceFactor * 94);
    // No potion sells for less than what grew, swam or was gathered for it.
    for (const potion of content.potions) {
      const goods = [...Object.entries(potion.herbs), ...Object.entries(potion.ingredients ?? {})].reduce((sum, [id, count]) => sum + ((content.herbsById[id] ?? content.pantryById[id])?.price ?? 0) * count, 0);
      assert.ok(potionPrice(potion, content) > goods, potion.id);
    }
  });
});

describe("Jagna's recipes through the API", () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const recipe = (one, id) => one.professions.brewing.recipes.find((each) => each.id === id);

  beforeEach(async () => {
    ({ cookie } = await signUp('jagna'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zielarz', classId: 'cleric', appearance: 'male' } });
    await set(`level = 25, class_level = 25, gold = 0, professions = '{"alchemy":{"level":45,"xp":0}}'`);
  });

  test('the Pracownia knows and brews one from its level, with no relation with Jagna; one above the level is a shadow with the level', async () => {
    await set(`herbs = '{"valerian":30,"st-johns-wort":10}', pantry = '{"trout":5}'`);
    const now = await character();
    const owl = recipe(now, 'owl-draught');
    assert.equal(owl.name, 'Sowi napar');
    assert.deepEqual(owl.herbs.map((herb) => [herb.id, herb.need]), [['valerian', 3], ['st-johns-wort', 1]]);
    assert.deepEqual(owl.ingredients.map((one) => [one.id, one.name, one.have]), [['trout', 'Pstrąg', 5]]);
    assert.deepEqual(recipe(now, 'jagna-balm'), { id: 'jagna-balm', level: 75, hidden: true, hint: 'Ukryte przez System do 75. poziomu Alchemii.' });
    const brew = (body) => call('POST', '/api/professions/brew', { cookie, body });
    assert.equal((await brew({ recipe: 'wolf-strength-brew', count: 1 })).data.error.code, 'unknown_recipe');
    assert.equal((await brew({ recipe: 'owl-draught', count: 1 })).status, 201);
  });

  test('a potion of hers works with the recipe known by the level of Alchemia, or from its level of the character (1272)', async () => {
    await set(`level = 30, class_level = 30, professions = '{"alchemy":{"level":44,"xp":0}}', potions = '{"bearskin-brew":2,"burn-brew":2}'`);
    const usable = async () => (await character()).potions.map((potion) => [potion.id, potion.usable]);
    assert.deepEqual(await usable(), [['bearskin-brew', true], ['burn-brew', false]]);
    const drunk = await call('POST', '/api/potions/drink', { cookie, body: { potionId: 'bearskin-brew' } });
    assert.equal(drunk.data.text, 'Postać wypija Wywar niedźwiedziej skóry. Pancerz większy o 30% przez 2 walki.');
    const hunt = () => call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 30, potions: { 'burn-brew': 1 } } });
    const early = await hunt();
    assert.deepEqual([early.data.error.code, early.data.error.message], ['potion_level', 'Wywar od oparzeń zabierzesz na wyprawę od 60. poziomu postaci albo gdy poznasz przepis w Alchemii.']);
    await set(`level = 60, professions = '{}'`);
    assert.equal((await hunt()).status, 201);
  });

  test('her Chata says nothing of recipes, and a trade with her keeps the prices, the goods and the relation', async () => {
    await set(`herbs = '{"comfrey":400}', settlement = ?`, JSON.stringify({ relations: { [herbalist.resident]: 699 }, reputation: {} }));
    const chata = (await call('GET', '/api/settlement', { cookie })).data.settlement.herbalist;
    assert.equal('recipes' in chata, false);
    assert.ok(chata.shop.goods.length > 0);
    const sold = await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: 'comfrey', count: 100 } });
    assert.ok(sold.data.sold.points >= 1 && sold.data.sold.gold > 0);
    assert.equal('taught' in sold.data.sold, false);
    // At Zaufany now, her own potions wait.
    assert.equal(sold.data.settlement.residents.find((one) => one.id === herbalist.resident).present.name, 'Sowi napar, Wywar niedźwiedziej skóry, Wywar wilczej siły');
  });
});
