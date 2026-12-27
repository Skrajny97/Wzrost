// The Osada, part I, in the engine: standings, the board of orders (what
// they ask for, drawing, refilling, delivering, rejecting, the week's big
// order), the Zaklinaczka's reforging and the Pustelnik's prices.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  addQuestProgress,
  brotherhoodPerks,
  buyCeiling,
  createRng,
  deliverBlock,
  drawRumor,
  explorationPace,
  mugCost,
  rumorFactor,
  rumorText,
  withRareOdds,
  deliverOrder,
  drawDaily,
  drawOrder,
  orderSwaps,
  fineGold,
  exploringHourGold,
  goodsOf,
  orderGold,
  plainWorth,
  orderHours,
  orderLevelGold,
  storiesFor,
  drawQuests,
  currentQuests,
  emptyBoard,
  ordersBefore,
  ordersReady,
  rerolledQuest,
  rerolledQuests,
  evolutionChangeCost,
  evolutionChangePrice,
  evolutionChanges,
  fireBuilding,
  fireTrade,
  generateItem,
  goodPrice,
  goodShare,
  goodStock,
  orderCeiling,
  materialsTaken,
  orderGoods,
  orderStories,
  craftBuyCost,
  craftSellPrice,
  craftedFor,
  craftJewels,
  partPrice,
  pathResetCost,
  questPeriod,
  reforgeBlock,
  reforgeChoices,
  reforgeCost,
  reforgeItem,
  reforgeOptions,
  rejectOrder,
  settleBoard,
  swapOrder,
  shopBuilding,
  standingOf,
  stackKey,
  statResetCost,
  tanneryGoods,
  tanneryPrice,
  timePointPrice,
  parseStack,
} from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const NOW = Date.UTC(2026, 9, 30, 10, 0);
const HOUR = 3600000;
// A character of level 20 that has met a wolf and a crow, with both
// professions of gathering and brewing at level 1.
const character = newCharacter('warrior', { level: 20, classLevel: 20, met: ['wolf', 'crow'], professions: {} });
// The stack that holds what an order asks for: for any materials of a
// rarity, the wolf's pelt at that rarity.
const heldKey = (order) => (order.kind === 'material' && order.key.startsWith('any:') ? `${content.materialsByMonster.wolf.id}:${order.key.slice(4)}` : order.key);

describe('the Osada in the engine', () => {
  test('standings grow with points, the last one has no next', () => {
    const { standings } = content.settlement;
    assert.equal(standingOf(0, content).id, standings[0].id);
    assert.equal(standingOf(standings[1].points - 1, content).id, standings[0].id);
    assert.equal(standingOf(standings[1].points, content).id, standings[1].id);
    assert.equal(standingOf(standings[1].points, content).toNext, standings[2].points - standings[1].points);
    const top = standingOf(standings.at(-1).points + 500, content);
    assert.equal(top.id, standings.at(-1).id);
    assert.equal(top.next, null);
    assert.equal(top.toNext, 0);
  });

  test("what a brotherhood's standing gives, in the panel's words: the Kuźnia's discount, the Targowisko's offers, the perks of 589–592, quality and special orders", () => {
    const of = (id) => content.settlement.brotherhoods.find((one) => one.id === id);
    const at = (id) => content.settlement.standings.findIndex((one) => one.id === id);
    // Obcy: the Targowisko's five offers alone.
    assert.deepEqual(brotherhoodPerks(of('smiths'), 0, content), []);
    assert.deepEqual(brotherhoodPerks(of('merchants'), 0, content), ['Na Targowisku naraz 5 ofert']);
    // Stały klient: the Kuźnia 10% cheaper with the Kowadło and the
    // Warsztat's perks (590), the herbalists' perks (589), the hunters'
    // perks (591) before their quality orders.
    assert.deepEqual(brotherhoodPerks(of('smiths'), at('regular'), content), [
      'Kuźnia 10% taniej',
      'Kowadło 10% taniej',
      'Warsztat pracuje 10% krócej',
      'Warsztat: szansa na przedmiot o rzadkość wyżej +2 pkt proc.',
      // The other professions' since 3045 A.
      'Górnictwo daje 10% więcej kamieni i kruszców',
      'Jubilerstwo pracuje 10% krócej',
    ]);
    assert.deepEqual(brotherhoodPerks(of('herbalists'), at('regular'), content), [
      'Zielarstwo zbiera 10% więcej ziół',
      'Alchemia warzy 10% krócej',
      'Mikstury na czas działają o 1 walkę dłużej',
      'Rolnictwo daje 5% więcej plonów',
    ]);
    assert.deepEqual(brotherhoodPerks(of('hunters'), at('regular'), content), [
      'Ze stworów 10% więcej materiałów',
      'Elity i czempioni 10% częściej',
      'Garbarnia płaci o 4 pkt proc. więcej',
      'Rybołówstwo daje 10% więcej ryb',
      'Gotowanie trwa 10% krócej',
      'Zlecenia jakościowe na materiały: więcej złota',
    ]);
    // Zaufany: special orders for every brotherhood that posts orders, never
    // the merchants, who post none.
    for (const id of ['herbalists', 'smiths', 'hunters']) assert.ok(brotherhoodPerks(of(id), at('trusted'), content).includes('Zlecenia specjalne: Punkt Systemu i więcej złota'), id);
    assert.deepEqual(brotherhoodPerks(of('merchants'), at('friend'), content), ['Na Targowisku naraz 9 ofert', 'Opłata Targowiska 0,2%', 'Wędrowny handlarz wykłada 5 przedmiotów', 'Aukcje do 48 godzin']);
    // The trader's goods only where they differ from the three without the
    // Kompania.
    assert.deepEqual(brotherhoodPerks(of('merchants'), at('acquaintance'), content), ['Na Targowisku naraz 6 ofert', 'Opłata Targowiska 0,8%', 'Aukcje do 30 godzin']);
    assert.deepEqual(brotherhoodPerks(of('smiths'), at('friend'), content), [
      'Kuźnia 20% taniej',
      'Kowadło 20% taniej',
      'Warsztat pracuje 20% krócej',
      'Warsztat: szansa na przedmiot o rzadkość wyżej +4 pkt proc.',
      'Górnictwo daje 20% więcej kamieni i kruszców',
      'Jubilerstwo pracuje 20% krócej',
      'Zlecenia specjalne: Punkt Systemu i więcej złota',
    ]);
  });

  test('the Karczma\'s rumor names an elite or a champion of an open place, the same all day, and doubles them there', () => {
    const rumor = drawRumor({ character, seed: 'k' }, NOW, content);
    const area = content.areasById[rumor.areaId];
    assert.ok([area.elite, area.champion].includes(rumor.monsterId));
    assert.ok(area.minLevel - content.balance.hunt.areaUnlockLead <= character.classLevel);
    assert.deepEqual(drawRumor({ character, seed: 'k' }, NOW + HOUR, content), rumor);
    assert.match(rumorText(rumor, content), new RegExp(area.name));
    assert.equal(mugCost(20, content), 20 * content.settlement.tavern.mugGoldPerLevel);
    const { factor } = content.settlement.tavern.rumor;
    assert.equal(rumorFactor(rumor, rumor.areaId, NOW, content), factor);
    assert.equal(rumorFactor(rumor, 'windfalls-edge', NOW, content), 1);
    assert.equal(rumorFactor({ ...rumor, used: true }, rumor.areaId, NOW, content), 1);
    assert.equal(rumorFactor(rumor, rumor.areaId, NOW + 24 * HOUR, content), 1);
    const pace = explorationPace(60, content);
    const told = withRareOdds(pace, { rumor: factor }, content);
    assert.equal(told.eliteChance, Math.min(1, pace.eliteChance * factor));
    assert.equal(told.championChance, Math.min(1, pace.championChance * factor));
    assert.equal(withRareOdds(pace, { avoidRare: true, rumor: factor }, content).eliteChance, 0);
  });

  test('orders ask only for what the character can get: any materials of the met creatures\' rarities, known herbs and potions, resources, lower parts', () => {
    const goods = orderGoods(character, content);
    const kinds = new Set(goods.map((good) => good.kind));
    for (const kind of ['herb', 'potion', 'material', 'resource', 'part']) assert.ok(kinds.has(kind), kind);
    const materials = goods.filter((good) => good.kind === 'material').map((good) => good.key);
    assert.deepEqual(materials, [`any:${content.materialsByMonster.wolf.rarity}`, `any:${content.materialsByMonster.crow.rarity}`]);
    // An elite's trophy adds no rarity of its own.
    const elite = Object.values(content.monstersById).find((monster) => monster.elite && content.materialsByMonster[monster.id]);
    const withElite = orderGoods({ ...character, met: [...character.met, elite.id] }, content).filter((good) => good.kind === 'material');
    assert.deepEqual(withElite.map((good) => good.key), materials);
    const parts = goods.filter((good) => good.kind === 'part').map((good) => content.partsById[good.key].rarity);
    assert.deepEqual(parts, ['common', 'rare']);
    const herbs = goods.filter((good) => good.kind === 'herb');
    assert.ok(herbs.every((good) => content.herbsById[good.key].level <= 1));
    // Before the professions open, no herbs and no potions.
    const young = orderGoods({ ...character, level: 1 }, content);
    assert.ok(!young.some((good) => good.kind === 'herb' || good.kind === 'potion'));
  });

  // #459 (the author, 18.12.2026: „zlecenia na tablicy zlecen musza tez
  // obejmować inne Profesje jak Gotowanie czy Rybołówstwo”).
  test('#459: orders ask for the fish, crops, dishes, minerals and jewels the Professions know', () => {
    const at = (level) => ({ level, xp: 0 });
    const skilled = { ...character, level: 60, professions: { fishing: at(5), farming: at(5), cooking: at(5), mining: at(200), jewelcrafting: at(1) } };
    const goods = orderGoods(skilled, content);
    const of = (kind) => goods.filter((good) => good.kind === kind).map((good) => good.key);
    assert.deepEqual(of('fish'), content.fish.filter((fish) => fish.level <= 5).map((fish) => fish.id));
    assert.deepEqual(of('crop'), content.crops.filter((crop) => crop.level <= 5).map((crop) => crop.id));
    assert.deepEqual(of('dish'), content.dishes.filter((dish) => dish.level <= 5).map((dish) => dish.id));
    // Every ore, the gems up to mineralTop.
    const rank = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
    const top = rank(content.settlement.orders.mineralTop);
    assert.ok(of('mineral').some((id) => content.mineralsById[id].kind === 'ore'));
    assert.ok(of('mineral').some((id) => content.mineralsById[id].kind === 'gem'));
    for (const id of of('mineral')) assert.ok(!content.mineralsById[id].rarity || rank(content.mineralsById[id].rarity) <= top, id);
    assert.ok(content.minerals.some((mineral) => mineral.rarity && rank(mineral.rarity) > top && !of('mineral').includes(mineral.id)));
    assert.ok(of('jewel').length > 0);
    // Before their Professions open, none of them.
    const young = orderGoods({ ...skilled, level: 20 }, content);
    assert.ok(!young.some((good) => ['fish', 'crop', 'dish', 'mineral', 'jewel'].includes(good.kind)));
    // Each kind has its brotherhood and its sentences, and comes on the board.
    const drawn = new Map();
    for (let i = 0; i < 600; i++) {
      const order = drawOrder({ character: skilled, seed: `459:${i}` }, content);
      drawn.set(order.kind, order);
    }
    for (const kind of ['fish', 'crop', 'dish', 'mineral', 'jewel']) {
      const order = drawn.get(kind);
      assert.ok(order, kind);
      assert.equal(order.brotherhood, content.settlement.brotherhoods.find((one) => one.goods.includes(kind)).id);
      assert.ok(orderStories(kind, order.key, content).includes(order.story), kind);
      assert.ok(order.gold > goodPrice(order, content, skilled.level) * order.count, kind);
    }
    // A jewel order counts from the character's level up, the jeweler's
    // jewels only (`jewel`), not the Warsztat's items of the pattern.
    const jewelOrder = drawn.get('jewel');
    assert.equal(jewelOrder.level, skilled.level);
    const key = jewelOrder.key;
    assert.equal(goodStock({ ...jewelOrder, count: 1 }, { jewels: { [key]: [59, 60, 75] }, crafted: { [key]: [90] } }, content), 2);
    const [fish] = of('fish');
    assert.equal(goodStock({ kind: 'fish', key: fish }, { pantry: { [fish]: 7 } }, content), 7);
    assert.equal(goodStock({ kind: 'mineral', key: 'quartz' }, { minerals: { quartz: 3 } }, content), 3);
    const jewel = { id: 1, base: key, level: 60, rarity: 'common', jewel: true };
    const loot = { id: 2, base: key, level: 60, rarity: 'common' };
    assert.deepEqual(craftedFor([loot, jewel], key, 2, content, 60, 'jewel').map((item) => item.id), [1]);
    assert.deepEqual(craftedFor([loot, jewel], key, 2, content, 60).map((item) => item.id), []);
    // The jeweler marks what it makes.
    const made = craftJewels({ baseId: key, rarityId: 'common', count: 4, level: 60, professionLevel: 200, seed: 'jubiler' }, content).filter((one) => one.made);
    assert.ok(made.length > 0);
    assert.ok(made.every((one) => one.item.jewel === true && one.item.bound === true));
  });

  test('an order is the same for the same seed, pays above the market and below what it costs to buy', () => {
    const a = drawOrder({ character, seed: 'x:1' }, content);
    assert.deepEqual(drawOrder({ character, seed: 'x:1' }, content), a);
    // A resource and a part at their cheapest: the fire spirit's and the
    // Lada złomiarza's top level, the week's big order's rate included.
    const cheapest = ({ kind, key }) =>
      kind === 'resource' ? fireTrade(fireBuilding(content).maxLevel, content).unitGold : partPrice(key, shopBuilding(content).maxLevel, content);
    for (let i = 0; i < 200; i++) {
      for (const weekly of [false, true]) {
        const order = drawOrder({ character, seed: `pay:${i}`, weekly }, content);
        const several = goodsOf(order);
        assert.equal(order.levelGold, orderLevelGold(character.level, orderHours(several.length, weekly, content), content));
        // The goods' gold, one by one, without the level's reward (#404):
        // that one is for the whole order, not for its pieces.
        const own = order.gold - order.levelGold - several.slice(1).reduce((sum, good) => sum + good.gold, 0);
        for (const good of several) {
          const goods = good === order ? own : good.gold;
          if (good.kind === 'resource' || good.kind === 'part') {
            const buy = cheapest(good) * good.count;
            assert.ok(goods <= buy, `${good.kind} ${goods} > ${buy}`);
          } else if (good.kind === 'craft') {
            // A Warsztat's item: more than the scrapper's, less than making it from bought parts.
            assert.ok(goods < craftBuyCost(good.key, character.level, content) * good.count, `craft ${goods}`);
            assert.ok(goods > craftSellPrice(character.level, content) * good.count, `craft ${goods}`);
          } else {
            const market = goodPrice(good, content) * good.count;
            assert.ok(goods > market, `${good.kind} ${goods} ≤ ${market}`);
          }
        }
        assert.ok(storiesFor(order, content).includes(order.story));
        // Posted by the brotherhood its first good is for; the week's by the merchants too, for any.
        const { goods: kinds } = content.settlement.brotherhoods.find((one) => one.id === order.brotherhood);
        if (weekly && order.brotherhood === 'merchants') assert.deepEqual(kinds, []);
        else assert.ok(kinds.includes(order.kind), `${order.brotherhood} ${order.kind}`);
      }
    }
  });

  test('an order of herbs, potions or materials pays at least 20% over what the scrapper pays the character (236 A)', () => {
    const { overScrap } = content.settlement.orders;
    for (let i = 0; i < 200; i++) {
      const order = drawOrder({ character, seed: `skup:${i}` }, content);
      for (const bonus of [0, 0.5, 1]) {
        const gold = orderGold(order, bonus, content);
        assert.ok(gold >= order.gold);
        const scrapped = goodsOf(order).filter((good) => ['herb', 'potion', 'material'].includes(good.kind));
        const floor = scrapped.reduce((sum, good) => sum + goodPrice(good, content) * (1 + bonus) * good.count * overScrap, 0);
        if (scrapped.length > 0) assert.ok(gold - order.levelGold >= floor - 1e-9, `${order.kind} ${gold}`);
        else assert.equal(gold, order.gold);
      }
    }
  });

  test("a Warsztat's weapon is not wanted for guards in rags, armour is", () => {
    const sword = orderStories('craft', 'sword', content);
    const chest = content.bases.find((base) => base.slot === 'chest');
    const armour = orderStories('craft', chest.id, content);
    assert.ok(sword.some((story) => story.includes('bez uzbrojenia')));
    assert.ok(!sword.some((story) => story.includes('łachmanach')));
    assert.ok(armour.some((story) => story.includes('łachmanach')));
    assert.ok(!armour.some((story) => story.includes('bez uzbrojenia')));
  });

  // An item may be made below the character's level since 3.12.2026
  // (craftLevels in workshop.js), for less; an order pays for making it at
  // the character's level, so it takes the Warsztat's items from there up.
  test("a Warsztat's order keeps the level it pays for and takes the items only from it up", () => {
    let order = null;
    for (let i = 0; !order && i < 3000; i++) {
      const drawn = drawOrder({ character, seed: `craft:${i}` }, content);
      if (drawn?.kind === 'craft' && !drawn.more) order = { ...drawn, id: 1 };
    }
    assert.ok(order);
    assert.equal(order.level, character.level);
    assert.equal(goodStock(order, { crafted: { [order.key]: [character.level - 1, character.level, character.level + 5] } }, content), 2);
    assert.equal(goodStock(order, { crafted: {} }, content), 0);
    // One hung before keeps taking any, as it did.
    const { level, ...before } = order;
    assert.equal(goodStock(before, { crafted: { [order.key]: [1, 2] } }, content), 2);
    const item = (itemLevel, id) => ({ id, base: order.key, level: itemLevel, rarity: 'common', crafted: { parts: 1, upgrade: 0 } });
    assert.deepEqual(
      craftedFor([item(5, 1), item(25, 2), item(20, 3)], order.key, 2, content, 20).map((one) => one.level),
      [20, 25],
    );
    assert.deepEqual(craftedFor([item(5, 1), item(25, 2)], order.key, 2, content).map((one) => one.level), [5, 25]);
    // Delivered, it takes them from that level.
    const board = { ...emptyBoard(), slots: [{ order }] };
    assert.equal(deliverOrder(board, 1, 0, content).take[0].level, character.level);
    assert.equal(deliverOrder({ ...emptyBoard(), slots: [{ order: before }] }, 1, 0, content).take[0].level, undefined);
  });

  test('an order hung before its sentence was rewritten reads the new one', () => {
    const now = Date.UTC(2026, 9, 30, 12);
    const board = settleBoard(null, { character, reputation: {}, seed: 's' }, now, content);
    // The week's as it was before 26.12.2026, of one good.
    const { more: _, ...single } = board.weekly.order;
    const old = {
      ...board,
      slots: board.slots.map((slot, index) =>
        index === 0 ? { ...slot, order: { ...slot.order, kind: 'craft', key: 'sword', count: 1, story: 'Strażnicy palisady chodzą w łachmanach. Wstyd przed kupcami.' } } : slot,
      ),
      weekly: { ...board.weekly, order: { ...single, kind: 'resource', key: 'wood', count: 60, rules: 2, story: 'Most na brodzie znowu się sypie.' } },
    };
    const fresh = settleBoard(old, { character, reputation: {}, seed: 's' }, now, content);
    assert.equal(fresh.slots[0].order.story, 'Strażnicy palisady chodzą bez uzbrojenia. Wstyd przed kupcami.');
    assert.equal(fresh.weekly.order.story, 'Most nad rzeką znowu się sypie.');
    assert.deepEqual(fresh.slots.slice(1), board.slots.slice(1));
  });

  test('each brotherhood with goods to order gets about as many orders as another', () => {
    const counts = {};
    for (let i = 0; i < 3000; i++) {
      const { brotherhood } = drawOrder({ character, seed: `b:${i}` }, content);
      counts[brotherhood] = (counts[brotherhood] ?? 0) + 1;
    }
    assert.deepEqual(Object.keys(counts).sort(), ['herbalists', 'hunters', 'smiths']);
    for (const count of Object.values(counts)) assert.ok(Math.abs(count - 1000) < 120, `${count}`);
  });

  test('orders of quality ask for finer materials only from the quality standing on', () => {
    const { quality } = content.settlement.orders;
    const hunters = content.settlement.standings.find((standing) => standing.id === quality.from).points;
    // The wolf's and the crow's rarities, and a quality order one above them.
    const met = new Set(['wolf', 'crow'].map((id) => `any:${content.materialsByMonster[id].rarity}`));
    const finer = (reputation) =>
      Array.from({ length: 300 }, (_, i) => drawOrder({ character, reputation, seed: `q:${i}` }, content)).filter((order) => order.kind === 'material' && !met.has(order.key)).length;
    assert.equal(finer({}), 0);
    assert.ok(finer({ hunters }) > 0);
  });

  test('a material order asks for any materials of a rarity, fewer of a rarer one, for about the same gold', () => {
    const { counts, materialStep, weekly, anyMaterial } = content.settlement.orders;
    const older = { ...character, level: 28, met: ['wolf', 'crow', ...Object.values(content.monstersById).filter((monster) => !monster.elite && !monster.champion).map((monster) => monster.id)] };
    const seen = {};
    for (let i = 0; i < 400; i++) {
      const order = drawOrder({ character: older, seed: `any:${i}`, weekly: true }, content);
      for (const { kind, key, count } of goodsOf(order)) {
        if (kind !== 'material') continue;
        const rarityId = key.slice(4);
        assert.ok(key.startsWith('any:') && anyMaterial[rarityId], key);
        const step = materialStep ** content.rarities.findIndex((rarity) => rarity.id === rarityId);
        const most = (counts.material.max + counts.material.perTenLevels * 2) * weekly.materials;
        assert.ok(count >= 1 && count <= Math.max(1, Math.round(most * step)), `${key} ${count}`);
        seen[rarityId] = true;
      }
    }
    // Up to 30 common ones a week, 5 in an ordinary order. On 4.11.2026 the
    // author found 8 or 17 too many for the gold they gave then; on
    // 25.12.2026, with forty hours of exploring for the week's order, he
    // asked for more of everything („powinny być jednak większe trochę”).
    assert.deepEqual([counts.material.max, counts.material.max * weekly.materials], [5, 30]);
    assert.deepEqual(Object.keys(seen).sort(), Object.keys(anyMaterial).sort());
  });

  test('a material order asks for a few pieces at any level, each paid alike in every order, above the tanner and below the Garbarnia and Gościwit (4.11.2026)', () => {
    const { counts, pair, pay, quality, reputation, weekly } = content.settlement.orders;
    const { tannery, market, relationDiscount, standings } = content.settlement;
    const all = Object.values(content.monstersById).filter((monster) => !monster.elite && !monster.champion).map((monster) => monster.id);
    // The author: "a jednocześnie istnieje Garbarnia więc trzeba z tym
    // uważać". The cheapest a piece of a rarity is sold for: by the tanner at
    // his last standing, and by Gościwit on his cheapest day at his.
    const sold = {};
    // What he sells at his last standing (#295: the universal material in
    // each rarity up to its top), at a friend's price at level 1.
    for (const key of tanneryGoods(standings.at(-1).points, content).goods) {
      sold[parseStack(key).rarityId] = tanneryPrice(key, standings.at(-1).points, 1, content);
    }
    for (const rarityId of market.merchant.materialRarities) {
      const key = stackKey(content.materials[0].id, rarityId);
      const day = Math.ceil(buyCeiling({ kind: 'material', key }, content) * market.merchant.margin * market.merchant.swing[0]);
      sold[rarityId] = Math.min(sold[rarityId] ?? Infinity, Math.ceil(day * (1 - Math.max(...relationDiscount))));
    }
    // What the tanner pays at his best, with the Skup złomu at its top.
    const topBonus = content.buildings.filter((building) => building.effect.kind === 'sellPrice').reduce((sum, building) => sum + building.effect.perLevel * building.maxLevel, 0);
    const hunters = standings.find((standing) => standing.id === quality.from).points;
    for (const level of [20, 60, 100]) {
      const at = { ...character, level, met: all };
      const seen = { material: 0, quality: 0 };
      for (let i = 0; i < 300; i++) {
        for (const week of [false, true]) {
          const order = drawOrder({ character: at, reputation: { hunters }, seed: `pay:${level}:${i}`, weekly: week }, content);
          const several = goodsOf(order);
          for (const good of several) {
            if (good.kind !== 'material') continue;
            seen.material += 1;
            assert.ok(good.count >= 1 && good.count <= counts.material.max * (week ? weekly.materials : 1), `${level} ${good.key} ${good.count}`);
            const rarityId = good.key.slice(4);
            const base = goodPrice(good, content);
            // A piece without the level's reward, which is for the whole order (#404).
            const own = good === order ? order.gold - order.levelGold - several.slice(1).reduce((sum, one) => sum + one.gold, 0) : good.gold;
            assert.equal(own, good.count * base * pay.material, `${level} ${good.key}`);
            const piece = orderGold({ kind: good.kind, key: good.key, count: good.count, gold: own }, topBonus, content) / good.count;
            assert.ok(piece < sold[rarityId], `${level} ${good.key}: ${piece} ≥ ${sold[rarityId]}`);
            assert.ok(piece > base * (1 + topBonus) * (1 + Math.max(...tannery.premium)), `${level} ${good.key}: ${piece}`);
          }
          // A quality order: more reputation, never more gold for a piece.
          const plain = week ? weekly.reputation : reputation * (several.length > 1 ? pair.reputation : 1);
          assert.ok([plain, plain * quality.reputation].includes(order.reputation), `${order.reputation}`);
          if (order.reputation > plain) {
            seen.quality += 1;
            assert.equal(order.kind, 'material');
          }
        }
      }
      assert.ok(seen.material > 40 && seen.quality > 0, `${level}: ${JSON.stringify(seen)}`);
    }
  });

  test('a unit of a resource pays far less than a piece of a material, as the camp makes so many (584 B and C)', () => {
    const { pay, resourceGold, counts } = content.settlement.orders;
    const unit = resourceGold * pay.resource;
    const common = goodPrice({ kind: 'material', key: 'any:common' }, content) * pay.material;
    assert.ok(common >= 30 * unit, `${common} against ${unit}`);
    // Three times as many pieces as up to 0.1.32, for the same gold; a quarter
    // more, for as much more gold, from 0.8.85.
    assert.deepEqual([counts.resource.min, counts.resource.max, counts.resource.perTenLevels], [40, 110, 19]);
    assert.ok(Math.abs(unit * 3 - 3.2) < 0.01, `${unit}`);
  });

  test('slow herbs, long potions and rare parts come in fewer pieces, and an order above today\'s ceiling is drawn anew', () => {
    const comfrey = { kind: 'herb', key: 'comfrey' };
    const fern = { kind: 'herb', key: 'fern-blossom' };
    assert.equal(goodShare(comfrey, content), 1);
    assert.ok(orderCeiling(fern, 28, true, content) * 8 < orderCeiling(comfrey, 28, true, content));
    assert.ok(goodShare({ kind: 'potion', key: 'fern-brew' }, content) < goodShare({ kind: 'potion', key: 'lesser-healing' }, content));
    const [common, rare] = ['common', 'rare'].map((rarity) => content.parts.find((part) => part.rarity === rarity));
    assert.equal(orderCeiling({ kind: 'part', key: rare.id }, 28, true, content) * 2, orderCeiling({ kind: 'part', key: common.id }, 28, true, content));
    for (let i = 0; i < 300; i++) {
      const order = drawOrder({ character, seed: `share:${i}`, weekly: i % 2 === 0 }, content);
      assert.ok(order.count <= orderCeiling(order, character.level, order.weekly === true, content), JSON.stringify(order));
    }
    const board = settleBoard(emptyBoard(), { character, seed: 'big' }, NOW, content);
    const big = { kind: 'herb', key: 'comfrey', brotherhood: 'herbalists', count: 500, gold: 10, reputation: 10, story: content.settlement.orders.stories.herb[0], id: 77, expiresAt: NOW + HOUR };
    const hung = (order) => settleBoard({ ...board, slots: [{ order }, ...board.slots.slice(1)] }, { character, seed: 'big' }, NOW, content).slots[0].order;
    assert.notEqual(hung(big).id, 77);
    assert.equal(hung({ ...big, count: orderCeiling(big, character.level, false, content) }).id, 77);
    // A material or resource order drawn by older rules (0.1.32's material
    // ones carried `scarce`) is drawn anew; one drawn since stays.
    const materials = { ...big, kind: 'material', key: 'any:common', brotherhood: 'hunters', count: 2, story: content.settlement.orders.stories.material[0] };
    assert.notEqual(hung(materials).id, 77);
    assert.notEqual(hung({ ...materials, scarce: true }).id, 77);
    assert.equal(hung({ ...materials, rules: 2 }).id, 77);
    const stone = { ...big, kind: 'resource', key: 'stone', brotherhood: 'smiths', count: 30, story: content.settlement.orders.stories.resource[0] };
    assert.notEqual(hung(stone).id, 77);
    assert.equal(hung({ ...stone, rules: 2 }).id, 77);
  });

  test("any materials of a rarity: since #295 the universal material's one stack of it (up to it every creature's stack, the biggest first and the elements' last)", () => {
    const materials = { 'material:rare': 33, 'material:common': 50 };
    const order = { kind: 'material', key: 'any:rare', count: 30 };
    assert.equal(goodStock(order, { materials }, content), 33);
    assert.deepEqual(materialsTaken(order, materials, content), { 'material:rare': 30 });
    assert.deepEqual(materialsTaken({ ...order, count: 10 }, materials, content), { 'material:rare': 10 });
    // A creature's own material from before #295 counts for nothing here:
    // the server reads it summed into the universal one first (canonicalCounts).
    assert.equal(goodStock(order, { materials: { 'wolf-pelt:rare': 40 } }, content), 0);
    // One material of an order hung before keeps its own stack.
    assert.deepEqual(materialsTaken({ key: 'material:common', count: 5 }, materials, content), { 'material:common': 5 });
    const board = { ...emptyBoard(), slots: [{ order: { ...order, id: 1, brotherhood: 'hunters', gold: 10, reputation: 10 } }] };
    assert.equal(deliverBlock(board, 1, { materials }, content), null);
    assert.equal(deliverBlock(board, 1, { materials: { ...materials, 'material:rare': 29 } }, content).code, 'not_enough');
  });

  test('an order for one creature\'s material hung before is drawn anew, the week\'s too, and a delivered week stays', () => {
    const board = settleBoard(emptyBoard(), { character, seed: 'old' }, NOW, content);
    // The wolf's pelt, as such orders named it before 4.11.2026.
    const old = { kind: 'material', key: 'wolf-pelt:common', brotherhood: 'hunters', count: 32, gold: 128, reputation: 50, story: content.settlement.orders.stories.material[0] };
    const stored = { ...board, slots: [{ order: { ...old, id: 99, expiresAt: NOW + HOUR } }, ...board.slots.slice(1)], weekly: { ...board.weekly, order: { ...old, weekly: true } } };
    const fresh = settleBoard(stored, { character, seed: 'old' }, NOW + HOUR / 2, content);
    const first = fresh.slots[0].order;
    assert.notEqual(first.id, 99);
    assert.equal(first.expiresAt, NOW + HOUR / 2 + content.settlement.orders.expireDays * 24 * HOUR);
    assert.ok(first.kind !== 'material' || first.key.startsWith('any:'));
    assert.deepEqual(fresh.slots.slice(1), board.slots.slice(1));
    assert.equal(fresh.weekly.done, false);
    assert.ok(fresh.weekly.order.kind !== 'material' || fresh.weekly.order.key.startsWith('any:'));
    assert.deepEqual(settleBoard(fresh, { character, seed: 'old' }, NOW + HOUR, content), fresh);
    // A week's order already delivered stays delivered.
    const done = { ...stored, weekly: { ...stored.weekly, done: true } };
    assert.deepEqual(settleBoard(done, { character, seed: 'old' }, NOW, content).weekly, done.weekly);
  });

  test('the board fills its slots, keeps them, and refills a delivered or rejected one after its time', () => {
    const board = settleBoard(emptyBoard(), { character, seed: 's' }, NOW, content);
    assert.equal(board.slots.length, content.settlement.orders.open);
    assert.ok(board.slots.every((slot) => slot.order));
    assert.deepEqual(settleBoard(board, { character, seed: 's' }, NOW + HOUR, content), board);
    const first = board.slots[0].order;
    const stocks = { herbs: {}, potions: {}, materials: {}, resources: {}, parts: {} };
    assert.equal(deliverBlock(board, first.id, stocks, content).code, 'not_enough');
    const store = { herb: 'herbs', potion: 'potions', material: 'materials', resource: 'resources', part: 'parts' };
    for (const good of goodsOf(first)) {
      assert.equal(deliverBlock(board, first.id, stocks, content).code, 'not_enough');
      stocks[store[good.kind]][heldKey(good)] = good.count;
    }
    assert.equal(deliverBlock(board, first.id, stocks, content), null);
    const done = deliverOrder(board, first.id, NOW, content);
    assert.deepEqual(done.take, goodsOf(first).map(({ kind, key, count }) => ({ kind, key, count })));
    assert.equal(done.gold, first.gold);
    assert.deepEqual(done.reputation, { [first.brotherhood]: first.reputation });
    assert.equal(done.board.slots[0].order, undefined);
    const refill = content.settlement.orders.refillMinutes * 60000;
    assert.equal(settleBoard(done.board, { character, seed: 's' }, NOW + refill - 1, content).slots[0].order, undefined);
    assert.ok(settleBoard(done.board, { character, seed: 's' }, NOW + refill, content).slots[0].order);
    // Rejecting is free and waits as long; the week's order cannot be rejected.
    const second = board.slots[1].order;
    const rejected = rejectOrder(board, second.id, NOW, content);
    assert.equal(rejected.slots[1].readyAt, NOW + refill);
    assert.equal(rejectOrder(board, 'weekly', NOW, content), null);
  });

  // The author, 25.12.2026: „niech będą bardziej zróżnicowane jeszcze i na
  // przykład naprawde drogie wymagajace dwoch czy trzech z odkrytych przez
  // gracza rzeczy”.
  const wide = { ...character, level: 60, professions: { herbalism: { level: 60, xp: 0 }, alchemy: { level: 60, xp: 0 }, fishing: { level: 60, xp: 0 }, farming: { level: 60, xp: 0 }, cooking: { level: 60, xp: 0 }, mining: { level: 60, xp: 0 } } };
  test('every third order asks for two goods of one brotherhood, of two kinds, for three hours and twice the reputation', () => {
    const { orders, brotherhoods } = content.settlement;
    const drawn = Array.from({ length: 600 }, (_, i) => drawOrder({ character: wide, seed: `dwa:${i}` }, content));
    const pairs = drawn.filter((order) => order.more);
    assert.ok(pairs.length > 150 && pairs.length < 250, `${pairs.length} of 600`);
    for (const order of pairs) {
      const goods = goodsOf(order);
      const { goods: kinds } = brotherhoods.find((one) => one.id === order.brotherhood);
      assert.equal(goods.length, 2);
      assert.ok(goods.every((good) => kinds.includes(good.kind)), JSON.stringify(goods));
      assert.notEqual(goods[0].kind, goods[1].kind);
      assert.equal(order.levelGold, Math.round(orders.pair.hours * exploringHourGold(60, content)));
      assert.equal(order.reputation, orders.reputation * orders.pair.reputation);
    }
    assert.ok(drawn.filter((order) => !order.more).every((order) => order.reputation === orders.reputation && order.hours === orders.levelReward));
  });

  test('the week\'s order asks for three goods of three kinds, posted by any of the four brotherhoods, for forty hours', () => {
    const { orders, brotherhoods } = content.settlement;
    const drawn = Array.from({ length: 200 }, (_, i) => drawOrder({ character: wide, seed: `tydzień:${i}`, weekly: true }, content));
    for (const order of drawn) {
      const goods = goodsOf(order);
      assert.equal(new Set(goods.map((good) => good.kind)).size, 3);
      assert.equal(order.levelGold, Math.round(orders.weekly.hours * exploringHourGold(60, content)));
      assert.equal(order.reputation, orders.weekly.reputation);
      assert.ok(orders.weekly.stories[order.brotherhood].includes(order.story));
      for (const good of goods) assert.ok(good.count <= orderCeiling(good, 60, true, content));
    }
    assert.deepEqual([...new Set(drawn.map((order) => order.brotherhood))].sort(), brotherhoods.map((one) => one.id).sort());
    // Drawn, it is not drawn anew at the next look.
    const board = settleBoard(emptyBoard(), { character: wide, seed: 'trzy' }, NOW, content);
    assert.deepEqual(settleBoard(board, { character: wide, seed: 'trzy' }, NOW + HOUR, content), board);
  });

  test('the day\'s order asks for what there is plenty of, for the gold of eight hours whatever it is, once a day', () => {
    const { daily, reputation } = content.settlement.orders;
    const gold = Math.round(daily.hours * exploringHourGold(60, content));
    const asked = (stocks, i = 0) => drawDaily({ character: wide, stocks, seed: `dzień:${i}` }, content);
    // Only straps enough: straps, whatever the draw; nothing enough: what is nearest to it.
    for (let i = 0; i < 40; i += 1) assert.deepEqual([asked({ parts: { straps: 500, scraps: 3 }, materials: {}, resources: { wood: 5 } }, i).key, asked({ parts: { straps: 500 } }, i).gold], ['straps', gold]);
    assert.equal(asked({ parts: { scraps: 30 }, materials: {}, resources: { wood: 5 } }).key, 'scraps');
    // With plenty of everything, now one thing and now another.
    const rich = { materials: Object.fromEntries(['common', 'rare', 'unique'].map((rarity) => [stackKey(content.materials[0].id, rarity), 1000])), parts: { straps: 1000, scraps: 1000 }, resources: { wood: 1e5, stone: 1e5, 'iron-ore': 1e5 } };
    assert.ok(new Set(Array.from({ length: 80 }, (_, i) => asked(rich, i).key)).size >= 7);
    // On the board: kept through the day, no Punkty Systemu, not one of those counted for them, and a new one the next day.
    const owner = { character: wide, seed: 'd', stocks: rich };
    const board = settleBoard(emptyBoard(), owner, NOW, content);
    assert.deepEqual([board.daily.done, board.daily.order.gold, board.daily.order.reputation], [false, gold, reputation]);
    assert.deepEqual(settleBoard(board, { ...owner, stocks: null }, NOW + HOUR, content).daily, board.daily);
    const done = deliverOrder({ ...board, delivered: 2 }, 'daily', NOW, content, 1);
    assert.deepEqual([done.gold, done.systemPoints, done.board.delivered, done.board.daily.done], [gold, 0, 2, true]);
    assert.deepEqual(done.board.slots, board.slots);
    assert.equal(deliverBlock(done.board, 'daily', rich, content).code, 'no_order');
    assert.equal(rejectOrder(board, 'daily', NOW, content), null);
    assert.equal(settleBoard(done.board, owner, NOW + HOUR, content).daily.done, true);
    const tomorrow = settleBoard(done.board, owner, questPeriod('daily', NOW, content).endsAt, content).daily;
    assert.equal(tomorrow.done, false);
    assert.notEqual(tomorrow.period, board.daily.period);
  });

  // The oak's Zlecenia po Twojemu (a player, 26.12.2026: „opcja kliknięcia w
  // materiał do oddania i wyboru innego, np z 2 czy 3 propozycji”; 3644).
  test('an order exchanged for one of three others, of goods neither it nor another of them asks for, once', () => {
    const owner = { character: wide, reputation: {}, seed: 'zamiana', oak: { swaps: 3 } };
    const kindsOf = (order) => goodsOf(order).map(({ kind }) => kind);
    const asks = (order) => goodsOf(order).map(({ kind, key, count }) => `${kind}:${key} ${count}`);
    for (let i = 0; i < 120; i += 1) {
      const order = { ...drawOrder({ character: wide, seed: `zamiana:${i}` }, content), id: i };
      const swaps = orderSwaps(order, owner, content);
      assert.equal(swaps.length, 3, JSON.stringify(order));
      assert.equal(new Set(swaps.map(({ id }) => id)).size, 3);
      const kinds = [order, ...swaps].map((one) => new Set(kindsOf(one)));
      for (const [n, one] of kinds.entries()) for (const other of kinds.slice(n + 1)) assert.ok([...one].every((kind) => !other.has(kind)), JSON.stringify([...kinds].map((set) => [...set])));
      for (const one of swaps) assert.deepEqual([goodsOf(one).length, one.hours, Boolean(one.special)], [goodsOf(order).length, order.hours, false]);
    }
    const board = settleBoard(emptyBoard(), owner, NOW, content);
    const [{ order }, ...others] = board.slots;
    const swaps = orderSwaps(order, owner, content);
    assert.deepEqual(orderSwaps(order, owner, content), swaps, 'the same ones at every look');
    const next = swapOrder(board, order.id, swaps[1].id, owner, content);
    const now = next.slots[0].order;
    assert.deepEqual([now.id, now.expiresAt, now.swapped, now.gold, asks(now)], [order.id, order.expiresAt, true, swaps[1].gold, asks(swaps[1])]);
    assert.deepEqual([next.slots.slice(1), next.weekly, next.turn], [others, board.weekly, board.turn]);
    // It stays as chosen, and is not exchanged again.
    assert.deepEqual(settleBoard(next, owner, NOW + HOUR, content), next);
    assert.deepEqual([orderSwaps(now, owner, content), swapOrder(next, order.id, swaps[0].id, owner, content)], [[], null]);
    // Never for what was not offered, the week's or the day's, nor without the privilege.
    for (const choice of [undefined, 0, order.id, orderSwaps(others[0].order, owner, content)[0].id]) assert.equal(swapOrder(board, order.id, choice, owner, content), null);
    assert.deepEqual([orderSwaps(board.weekly.order, owner, content), swapOrder(board, 'weekly', swaps[0].id, owner, content), swapOrder(board, 99, swaps[0].id, owner, content)], [[], null, null]);
    assert.deepEqual(orderSwaps(order, { ...owner, oak: {} }, content), []);
    // With Mniejsze zlecenia what is offered asks for half as much too, for the same gold.
    const smaller = orderSwaps(order, { ...owner, oak: { swaps: 3, smaller: 0.5 } }, content);
    assert.deepEqual(smaller.map(({ gold }) => gold), swaps.map(({ gold }) => gold));
    const halved = ['herb', 'crop', 'potion'];
    for (const [n, one] of smaller.entries()) for (const [at, { kind, count }] of goodsOf(one).entries()) assert.ok(halved.includes(kind) ? count <= Math.ceil(goodsOf(swaps[n])[at].count / 2) : count === goodsOf(swaps[n])[at].count, `${kind} ${count}`);
  });

  test('a special order is exchanged for special ones', () => {
    const owner = { character: wide, reputation: {}, seed: 's', oak: { swaps: 3 } };
    const order = { ...drawOrder({ character: wide, seed: 'zwykłe' }, content), id: 4, special: true };
    assert.ok(orderSwaps(order, owner, content).every((one) => one.special === true));
  });

  test('an order left on the board for a week goes, and a new one comes in its place', () => {
    const week = content.settlement.orders.expireDays * 24 * HOUR;
    const board = settleBoard(emptyBoard(), { character, seed: 'x' }, NOW, content);
    const first = board.slots[0].order;
    assert.equal(first.expiresAt, NOW + week);
    assert.equal(settleBoard(board, { character, seed: 'x' }, NOW + week - 1, content).slots[0].order.id, first.id);
    const later = settleBoard(board, { character, seed: 'x' }, NOW + week, content).slots[0].order;
    assert.notEqual(later.id, first.id);
    assert.equal(later.expiresAt, NOW + 2 * week);
    // Two weeks away: the second week's orders have gone too.
    assert.equal(settleBoard(board, { character, seed: 'x' }, NOW + 2 * week + HOUR, content).slots[0].order.expiresAt, NOW + 3 * week);
  });

  test('every third order and the week\'s big one give Punkty Systemu', () => {
    const { systemPoints } = content.settlement.orders;
    let board = settleBoard(emptyBoard(), { character, seed: 'ps' }, NOW, content);
    const points = [];
    for (let i = 0; i < 6; i++) {
      const slot = board.slots.find((one) => one.order);
      const done = deliverOrder(board, slot.order.id, NOW, content);
      points.push(done.systemPoints);
      board = settleBoard(done.board, { character, seed: 'ps' }, NOW + 24 * HOUR, content);
    }
    assert.deepEqual(points, [0, 0, systemPoints.points, 0, 0, systemPoints.points]);
    const weekly = board.weekly.order;
    assert.ok(weekly.weekly && goodsOf(weekly).length === content.settlement.orders.weekly.goods);
    for (const good of goodsOf(weekly)) assert.ok(good.count <= orderCeiling(good, character.level, true, content), JSON.stringify(good));
    const done = deliverOrder(board, 'weekly', NOW, content);
    assert.equal(done.systemPoints, systemPoints.weekly);
    assert.equal(done.board.weekly.done, true);
    assert.equal(deliverBlock(done.board, 'weekly', {}, content).code, 'no_order');
    // A new week brings a new big order.
    const next = questPeriod('weekly', NOW, content).endsAt;
    assert.equal(settleBoard(done.board, { character, seed: 'ps' }, next, content).weekly.done, false);
  });

  test('reforging draws one affix anew, of its kind, never one the item has, and keeps the rest', () => {
    const rng = createRng('item');
    const item = generateItem({ baseId: 'sword', level: 30, rarityId: 'epic', area: content.areas[0] }, rng, content);
    assert.equal(item.affixes.length, 3);
    for (let i = 0; i < 50; i++) {
      const done = reforgeItem(item, 1, createRng(`r:${i}`), content);
      assert.equal(done.affixes[1].kind, item.affixes[1].kind);
      assert.equal(done.affixes[1].monster, item.affixes[1].monster);
      assert.notEqual(done.affixes[1].id, item.affixes[1].id);
      assert.ok(!done.affixes.some((affix, index) => index !== 1 && affix.id === done.affixes[1].id));
      assert.deepEqual(done.affixes[0], item.affixes[0]);
      assert.deepEqual(done.affixes[2], item.affixes[2]);
      assert.equal(done.reforged, 1);
      assert.equal(done.level, item.level);
    }
  });

  test('the Zaklinaczka offers more affixes to choose from as the relation grows, all different and new', () => {
    const points = (id) => content.settlement.standings.find((standing) => standing.id === id).points;
    assert.equal(reforgeChoices(0, content), 1);
    assert.equal(reforgeChoices(points('acquaintance'), content), 2);
    assert.equal(reforgeChoices(points('trusted'), content), 3);
    const item = generateItem({ baseId: 'sword', level: 30, rarityId: 'epic', area: content.areas[0] }, createRng('options'), content);
    const options = reforgeOptions(item, 0, 3, createRng('o'), content);
    assert.equal(options.length, 3);
    assert.equal(new Set(options.map((option) => option.id)).size, 3);
    for (const option of options) {
      assert.equal(option.kind, item.affixes[0].kind);
      assert.ok(!item.affixes.some((affix) => affix.id === option.id));
    }
    // With nothing to choose, reforging draws the first of them.
    assert.deepEqual(reforgeItem(item, 0, createRng('o'), content).affixes[0], options[0]);
  });

  test('the affixes offered are each of another stat, never the one replaced (1.12.2026: no „Siła i Siła”)', () => {
    // The bear's and the wolf's prefix both give Siła.
    const strength = content.prefixes.filter((affix) => affix.stat === 'strength').map((affix) => affix.id);
    assert.ok(strength.length >= 2, `${strength}`);
    for (let i = 0; i < 40; i++) {
      const item = generateItem({ baseId: 'sword', level: 30, rarityId: 'epic', area: content.areas[0] }, createRng(`stats:${i}`), content);
      for (const [index, affix] of item.affixes.entries()) {
        const options = reforgeOptions(item, index, 3, createRng(`stats:${i}:${index}`), content);
        assert.equal(new Set(options.map((option) => option.stat)).size, options.length);
        assert.ok(options.every((option) => option.stat !== affix.stat));
      }
    }
    // A strength prefix never draws the other strength prefix.
    const item = generateItem({ baseId: 'sword', level: 30, rarityId: 'epic', area: content.areas[0] }, createRng('bear'), content);
    const at = item.affixes.findIndex((affix) => affix.kind === 'prefix');
    const bear = { ...item, affixes: item.affixes.map((affix, index) => (index === at ? { ...affix, id: strength[0], stat: 'strength' } : affix)) };
    for (let i = 0; i < 40; i++) assert.notEqual(reforgeItem(bear, at, createRng(`bear:${i}`), content).affixes[at].stat, 'strength');
  });

  test('reforging costs gold by level and rarity, more each time, and materials of the item\'s rarity class', () => {
    const rng = createRng('cost');
    const rare = generateItem({ baseId: 'sword', level: 20, rarityId: 'rare' }, rng, content);
    const common = generateItem({ baseId: 'sword', level: 20, rarityId: 'common' }, rng, content);
    const first = reforgeCost(rare, 0, content);
    const second = reforgeCost(rare, 1, content);
    assert.ok(second.gold > first.gold);
    assert.equal(Math.round(first.gold * content.settlement.reforge.growth), second.gold);
    // Never more than maxGrowth times the first price (1.12.2026).
    const { growth, maxGrowth } = content.settlement.reforge;
    const capped = Math.ceil(Math.log(maxGrowth) / Math.log(growth));
    assert.equal(reforgeCost(rare, capped, content).gold, Math.round(first.gold * maxGrowth));
    assert.equal(reforgeCost(rare, 50, content).gold, reforgeCost(rare, capped, content).gold);
    assert.ok(reforgeCost(rare, capped - 1, content).gold < reforgeCost(rare, capped, content).gold);
    assert.equal(reforgeBlock(common, 0, { gold: 1e9, materials: {}, times: 0 }, content).code, 'no_affixes');
    const need = first.materials;
    const one = `material:${need.rarity}`;
    assert.equal(reforgeBlock(rare, 0, { gold: first.gold - 1, materials: { [one]: need.count }, times: 0 }, content).code, 'not_enough_gold');
    const short = reforgeBlock(rare, 0, { gold: first.gold, materials: { [one]: need.count - 1 }, times: 0 }, content);
    assert.equal(short.code, 'not_enough_materials');
    assert.equal(short.message, `Brakuje 1 szt. materiałów o rzadkości „${content.raritiesById[need.rarity].name}”.`);
    assert.equal(reforgeBlock(rare, 0, { gold: first.gold, materials: { [one]: need.count }, times: 0 }, content), null);
    // Since #295 the universal material of the rarity pays (481 B added up
    // the creatures' own); one of theirs from before it counts for nothing
    // here, as the server reads it summed into the universal one first.
    assert.equal(reforgeBlock(rare, 0, { gold: first.gold, materials: { [`wolf-pelt:${need.rarity}`]: need.count }, times: 0 }, content).code, 'not_enough_materials');
    assert.equal(reforgeBlock(rare, 5, { gold: first.gold, materials: { [one]: need.count }, times: 0 }, content).code, 'invalid_affix');
  });

  test('from Zaufany a brotherhood\'s order may be special: a Punkt Systemu, and its level\'s gold once more', () => {
    const trusted = content.settlement.standings.find((standing) => standing.id === content.settlement.orders.special.from).points;
    const reputation = Object.fromEntries(content.settlement.brotherhoods.map(({ id }) => [id, trusted]));
    const drawn = Array.from({ length: 200 }, (_, i) => drawOrder({ character, reputation, seed: `sp:${i}` }, content));
    const special = drawn.filter((order) => order.special);
    assert.ok(special.length > 20 && special.length < 90, `${special.length} special of 200`);
    // The same order without the special ones pays the same gold.
    const { orders } = content.settlement;
    const plainContent = { ...content, settlement: { ...content.settlement, orders: { ...orders, special: { ...orders.special, chance: 0 } } } };
    for (const order of special) {
      const plain = drawOrder({ character, reputation, seed: `sp:${drawn.indexOf(order)}` }, plainContent);
      assert.equal(plain.special, undefined);
      assert.equal(order.gold, plain.gold);
      // Twice the reputation of the same order, a quality one's too.
      assert.equal(order.reputation, plain.reputation * orders.special.reputation);
      const own = orders.reputation * (goodsOf(plain).length > 1 ? orders.pair.reputation : 1);
      assert.ok([own, own * orders.quality.reputation].includes(plain.reputation), `${plain.reputation}`);
      // What it says of itself is worth its level's gold again, once whatever it is; the same order without it pays nothing besides, unless it
      // is one of quality.
      assert.deepEqual([plainWorth(order, content), fineGold(order, content), fineGold(plain, content)], [own, order.levelGold, plain.reputation > own ? plain.levelGold : 0]);
    }
    // The week's, which already pays for forty hours, and the day's never do.
    for (const field of ['weekly', 'daily']) assert.equal(fineGold({ ...special[0], [field]: true, reputation: 999 }, content), 0);
    // Never below the standing, never the week's.
    assert.ok(Array.from({ length: 100 }, (_, i) => drawOrder({ character, seed: `sp:${i}` }, content)).every((order) => !order.special));
    assert.ok(Array.from({ length: 50 }, (_, i) => drawOrder({ character, reputation, seed: `sw:${i}`, weekly: true }, content)).every((order) => !order.special));
    // Delivered, a special order adds its Punkt Systemu to the every-third one.
    const board = { ...emptyBoard(), slots: [{ order: { ...special[0], id: 1 } }], delivered: 0 };
    assert.equal(deliverOrder(board, 1, NOW, content).systemPoints, content.settlement.orders.special.systemPoints);
  });

  test('the Pustelnik\'s prices', () => {
    const { hermit } = content.settlement;
    assert.equal(pathResetCost(30, content), 30 * hermit.pathGoldPerLevel);
    // A young character pays the least, evolutionGold (#546).
    const young = { level: 30, classLevel: 30 };
    assert.equal(evolutionChangeCost(0, young, content), hermit.evolutionGold);
    assert.equal(evolutionChangeCost(2, young, content), hermit.evolutionGold * hermit.evolutionGrowth ** 2);
    // A developed one pays with its level squared and its class level, about
    // half as much again as the gold of the characters of its level.
    assert.equal(evolutionChangeCost(0, { level: 100, classLevel: 110 }, content), 550000);
    assert.equal(evolutionChangeCost(0, { level: 250, classLevel: 270 }, content), 8438000);
    assert.equal(evolutionChangeCost(1, { level: 250, classLevel: 270 }, content), 8438000 * hermit.evolutionGrowth);
    assert.equal(statResetCost(hermit.statsFromLevel - 1, content), null);
    assert.equal(statResetCost(hermit.statsFromLevel, content), hermit.statsFromLevel * hermit.statsGoldPerLevel);
  });
});

describe('the Osada through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('soltysowa'));
    await call('POST', '/api/character', { cookie, body: { name: 'Soltysowa', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare(`UPDATE characters SET level = 20, class_level = 20, met = '["wolf"]', gold = 100000`).run();
  });

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const view = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement;
  const STORE = { herb: 'herbs', potion: 'potions', material: 'materials', resource: 'resources', part: 'parts', fish: 'pantry', crop: 'pantry', dish: 'pantry', mineral: 'minerals' };
  const hold = (order, count = order.count) => set(`${STORE[order.kind]} = json_set(${STORE[order.kind]}, ?, ?)`, `$."${heldKey(order)}"`, count);

  test('the Osada opens at its level, with three orders and the week\'s', async () => {
    await set('level = 19');
    const locked = await call('GET', '/api/settlement', { cookie });
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'locked');
    await set('level = 20');
    const settlement = await view();
    assert.equal(settlement.name, content.settlement.name);
    assert.equal(settlement.board.slots.length, 3);
    // Each order says how much of it the character holds (a new one has some resources).
    assert.ok(settlement.board.slots.every((slot) => slot.order && Number.isInteger(slot.order.have)));
    assert.ok(settlement.board.weekly);
    // The board is kept: the same orders the next time.
    assert.deepEqual((await view()).board, settlement.board);
  });

  // An order of one good kept in a column (not the Warsztat's items) and its slot.
  const columnOrder = async () => {
    for (let i = 0; i < 40; i++) {
      const { slots } = (await view()).board;
      const index = slots.findIndex(({ order }) => order.goods.length === 1 && order.kind !== 'craft' && order.kind !== 'jewel');
      if (index >= 0) return { order: slots[index].order, index };
      await call('POST', '/api/test/settlement', { cookie, body: { action: 'orders' } });
    }
    throw new Error('no order of one good came');
  };

  test('delivering an order takes what it asks for and gives gold, the relation with the sołtys and a new order later', async () => {
    const { order, index } = await columnOrder();
    const short = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(short.status, 409);
    assert.equal(short.data.error.code, 'not_enough');
    const column = STORE[order.kind];
    await hold(order, order.count + 1);
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(done.status, 200);
    assert.equal(done.data.delivered.gold, order.gold);
    assert.equal(done.data.character.gold, 100000 + order.gold);
    assert.equal(done.data.settlement.board.slots[index].readyAt > 0, true);
    const { orders } = content.settlement;
    assert.equal(done.data.settlement.residents.find((one) => one.id === orders.resident).relation.points, orders.relationGain);
    // The Bractwo it was for: its points are those of the relation with the
    // resident who speaks for it, so an order adds none; what the standing
    // gives now and what the next adds, in its words, and the next's reward.
    const brotherhood = done.data.settlement.brotherhoods.find((one) => one.id === order.brotherhood);
    assert.deepEqual([brotherhood.points, brotherhood.standing.toNext], [0, content.settlement.standings[1].points]);
    assert.deepEqual([Object.keys(brotherhood.perks), brotherhood.nextReward.length > 0], [['now', 'next'], true]);
    assert.equal(done.data.settlement.brotherhoodsPanel.title, 'Akceptacja Bractw');
    assert.equal(done.data.settlement.brotherhoodsPanel.$comment, undefined);
    const row = await (await db()).prepare(`SELECT ${column} AS stock FROM characters`).first();
    assert.equal(JSON.parse(row.stock)[heldKey(order)], 1);
    const again = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(again.status, 404);
  });

  test('#534: an order counts the goods of the Skrzynia Konta and takes what it lacks from them only when asked', async () => {
    const { order } = await columnOrder();
    const key = heldKey(order);
    const chestKind = { fish: 'pantry', crop: 'pantry', dish: 'pantry' }[order.kind] ?? order.kind;
    const { id: characterId, user_id: userId } = await (await db()).prepare('SELECT id, user_id FROM characters').first();
    const inChest = async () => (await (await db()).prepare('SELECT count FROM chest_goods WHERE good = ?').bind(key).first())?.count ?? 0;
    const deliver = (fromChest) => call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id, ...(fromChest && { fromChest }) } });
    // One piece short, and none in the chest: asked or not, not enough.
    await hold(order, order.count - 1);
    const none = await deliver(true);
    assert.equal(none.status, 409);
    assert.equal(none.data.error.code, 'not_enough');
    assert.equal(none.data.error.message, 'Brakuje Ci jeszcze tego, o co proszą, także w Skrzyni Konta.');
    // Three in the chest: the board counts them for the order.
    await (await db()).prepare('INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, ?, ?, 3, 0)').bind(userId, characterId, chestKind, key).run();
    const answer = (await call('GET', '/api/settlement', { cookie })).data;
    assert.deepEqual(answer.orderChest[order.id], [3]);
    // Not asked to: nothing leaves the chest.
    const short = await deliver(false);
    assert.equal(short.status, 409);
    assert.equal(short.data.error.code, 'not_enough');
    assert.equal(await inChest(), 3);
    // Asked to: the one missing piece comes from the chest, the order is delivered.
    const done = await deliver(true);
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal(done.data.delivered.gold, order.gold);
    assert.equal(await inChest(), 2);
    const column = STORE[order.kind];
    const row = await (await db()).prepare(`SELECT ${column} AS stock FROM characters`).first();
    assert.equal(JSON.parse(row.stock)[key] ?? 0, 0);
    assert.equal(done.data.orderChest[order.id], undefined, 'the delivered order is off the board');
  });

  // An order of a herb, a fish and a Warsztat's sword in the board's first place.
  async function threeWanted() {
    const { board } = await view();
    const order = {
      id: 9001,
      kind: 'herb',
      key: 'nettle',
      count: 3,
      gold: 5000,
      levelGold: 4000,
      hours: 3,
      brotherhood: 'herbalists',
      reputation: 20,
      story: content.settlement.orders.stories.herb[0],
      expiresAt: Date.now() + 5 * 24 * HOUR,
      more: [
        { kind: 'fish', key: 'roach', count: 2, gold: 300 },
        { kind: 'craft', key: 'sword', count: 1, gold: 500, level: 20 },
      ],
    };
    assert.ok(board.slots[0].order);
    await set("settlement = json_set(settlement, '$.board.slots[0]', json(?)), herbs = '{\"nettle\":5}', pantry = '{\"roach\":1}'", JSON.stringify({ order }));
    const { id } = await (await db()).prepare('SELECT id FROM characters').first();
    const made = await (await db())
      .prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)')
      .bind(id, JSON.stringify({ ...generateItem({ baseId: 'sword', level: 20, rarityId: 'common' }, createRng('miecz'), content), crafted: { parts: 1, upgrade: 0 } }))
      .run();
    return { order, sword: made.meta.last_row_id };
  }

  test('an order of three goods takes them all at once, from the bag and the columns, or nothing', async () => {
    const { order, sword } = await threeWanted();
    const row = async () => (await db()).prepare('SELECT gold, herbs, pantry, settlement FROM characters').first();
    const items = async () => (await (await db()).prepare('SELECT id FROM items').all()).results.map((item) => item.id);
    const shown = (await view()).board.slots[0].order;
    assert.deepEqual(shown.goods.map((good) => [good.kind, good.count, good.have]), [['herb', 3, 5], ['fish', 2, 1], ['craft', 1, 1]]);
    assert.equal(shown.goods[2].label, 'Miecz z Warsztatu, od poz. 20');
    // Below the oak's level nothing is said of its acorns.
    assert.equal(shown.acorn, undefined);
    assert.ok(content.settlement.orders.people.herbalists.others.some((one) => one.id === shown.who.id));
    // One fish short: nothing leaves.
    const before = await row();
    const short = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.deepEqual([short.status, short.data.error.code], [409, 'not_enough']);
    assert.deepEqual(await row(), before);
    assert.ok((await items()).includes(sword));
    // With both, twice at once: paid once, everything taken once.
    await set("pantry = '{\"roach\":2,\"carrot\":7}'");
    const taps = await Promise.all([1, 2].map(() => call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } })));
    assert.equal(taps.filter((tap) => tap.status === 200).length, 1, JSON.stringify(taps.map((tap) => tap.data)).slice(0, 300));
    const after = await row();
    assert.deepEqual([after.gold - before.gold, JSON.parse(after.herbs), JSON.parse(after.pantry)], [shown.gold, { nettle: 2 }, { carrot: 7 }]);
    assert.ok(!(await items()).includes(sword));
    // Two goods and more are worth twice an ordinary order, so it pays nothing besides.
    assert.deepEqual([JSON.parse(after.settlement).reputation, shown.gold], [{}, orderGold(order, 0, content)]);
  });

  test('what an order of several goods lacks comes from the Skrzynia Konta, each good its own', async () => {
    const { order } = await threeWanted();
    await set("herbs = '{\"nettle\":1}', pantry = '{}'");
    const { id, user_id: userId } = await (await db()).prepare('SELECT id, user_id FROM characters').first();
    const chest = async () => Object.fromEntries((await (await db()).prepare('SELECT good, count FROM chest_goods').all()).results.map((one) => [one.good, one.count]));
    const put = async (kind, good, count) => (await db()).prepare('INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, ?, ?, ?, 0)').bind(userId, id, kind, good, count).run();
    await put('herb', 'nettle', 4);
    await put('pantry', 'roach', 1);
    assert.deepEqual((await call('GET', '/api/settlement', { cookie })).data.orderChest[order.id], [4, 1, 0]);
    // A fish short in both: nothing leaves the chest.
    const short = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id, fromChest: true } });
    assert.equal(short.status, 409);
    assert.deepEqual(await chest(), { nettle: 4, roach: 1 });
    await (await db()).prepare("UPDATE chest_goods SET count = 5 WHERE good = 'roach'").run();
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id, fromChest: true } });
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    assert.deepEqual(await chest(), { nettle: 2, roach: 3 });
    const row = await (await db()).prepare('SELECT herbs, pantry FROM characters').first();
    assert.deepEqual([JSON.parse(row.herbs), JSON.parse(row.pantry)], [{}, {}]);
  });

  test('the day\'s order is handed in once a day, for the gold of eight hours and no Punkty Systemu', async () => {
    await set("parts = '{\"straps\":500}', materials = '{}', resources = '{}'");
    const { board } = await view();
    assert.deepEqual([board.daily.key, board.daily.have, board.daily.daily, board.dailyDone], ['straps', 500, true, false]);
    assert.equal(board.daily.gold, Math.round(8 * exploringHourGold(20, content)));
    assert.equal(board.daily.systemPoints, 0);
    assert.ok(board.dailyEndsAt > Date.now() && board.dailyEndsAt - Date.now() <= 25 * HOUR);
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.settlementWaiting, true);
    const before = await (await db()).prepare('SELECT gold, system_points FROM characters').first();
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: 'daily' } });
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    assert.deepEqual([done.data.settlement.board.daily, done.data.settlement.board.dailyDone], [null, true]);
    const after = await (await db()).prepare('SELECT gold, system_points, parts FROM characters').first();
    assert.deepEqual([after.gold - before.gold, after.system_points, JSON.parse(after.parts)], [board.daily.gold, before.system_points, { straps: 500 - board.daily.count }]);
    assert.equal((await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: 'daily' } })).status, 404);
  });

  test('parts done on the Stół rozbiórki count for a parts order at once (the code review)', async () => {
    let order = null;
    for (let i = 0; i < 40 && !order; i++) {
      await call('POST', '/api/test/settlement', { cookie, body: { action: 'orders' } });
      order = (await view()).board.slots.map((slot) => slot.order).find((one) => one.kind === 'part' && one.goods.length === 1) ?? null;
    }
    assert.ok(order, 'a parts order comes');
    // Some in the bag, the rest from a table order that ended a minute ago.
    const key = heldKey(order);
    const bag = Math.floor(order.count / 2);
    const queue = [{ id: 'gotowe', partId: key, parts: order.count - bag, bonus: 0, startsAt: Date.now() - 120000, endsAt: Date.now() - 60000 }];
    await set('parts = ?, crafting = ?', JSON.stringify(bag > 0 ? { [key]: bag } : {}), JSON.stringify(queue));
    const shown = (await view()).board.slots.find((slot) => slot.order?.id === order.id).order;
    assert.equal(shown.have, order.count);
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    const row = await (await db()).prepare('SELECT parts, crafting FROM characters').first();
    assert.equal(JSON.parse(row.parts)[key] ?? 0, 0);
    assert.deepEqual(JSON.parse(row.crafting), []);
  });

  // The code review, 13.11.2026: the week's order's "Zapłata" line left out
  // the Punkty Systemu it pays, while a special order's said "+1 PS".
  test('each order tells the Punkty Systemu it pays, the week\'s order its own', async () => {
    const { board } = await view();
    const { systemPoints, special } = content.settlement.orders;
    assert.equal(board.weekly.systemPoints, systemPoints.weekly);
    assert.ok(systemPoints.weekly > 0);
    for (const { order } of board.slots) assert.equal(order.systemPoints, order.special ? special.systemPoints : 0);
  });

  test('the Osada tab lights up when an order on the board can be delivered', async () => {
    await set(`herbs = '{}', potions = '{}', materials = '{}', resources = '{}', parts = '{}'`);
    const { order } = await columnOrder();
    const lit = async () => (await call('GET', '/api/character', { cookie })).data.character.settlementWaiting;
    assert.equal(await lit(), false);
    await hold(order);
    assert.equal(await lit(), true);
  });

  test('herb and potion orders are delivered during an exploration too, as the others are', async () => {
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 5 } })).status, 201);
    let orders = [];
    const herbal = (order) => order.goods.length === 1 && ['herb', 'potion'].includes(order.kind);
    for (let i = 0; i < 20 && !orders.some(herbal); i++) {
      await call('POST', '/api/test/settlement', { cookie, body: { action: 'orders' } });
      orders = (await view()).board.slots.map((slot) => slot.order);
    }
    const order = orders.find(herbal);
    // The bag stays at hand while the character is away (the author: "Niech
    // system pozwala na Wymianę i różne działania na przedmiotach w czasie
    // zbierania ziół itp.").
    const lit = async () => (await call('GET', '/api/character', { cookie })).data.character.settlementWaiting;
    await set(`herbs = '{}', potions = '{}', materials = '{}', resources = '{}', parts = '{}'`);
    assert.equal(await lit(), false);
    await hold(order);
    assert.equal(await lit(), true);
    assert.equal((await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } })).status, 200);
  });

  test("an order for any materials of a rarity takes them from the universal material's stack of it (#295; up to it from several, the biggest first)", async () => {
    let order = null;
    for (let i = 0; i < 30 && !order; i++) {
      await call('POST', '/api/test/settlement', { cookie, body: { action: 'orders' } });
      order = (await view()).board.slots.map((slot) => slot.order).find((one) => one.kind === 'material') ?? null;
    }
    assert.ok(order, 'a material order comes');
    const rarityId = order.key.slice(4);
    const [one, few, many] = content.settlement.orders.anyMaterial[rarityId];
    assert.deepEqual(order.forms, [one, few, many]);
    const stack = `material:${rarityId}`;
    const other = `material:${rarityId === 'common' ? 'rare' : 'common'}`;
    const materials = { [stack]: order.count + 1, [other]: 7 };
    await set('materials = ?', JSON.stringify(materials));
    const shown = (await view()).board.slots.find((slot) => slot.order?.id === order.id).order;
    assert.equal(shown.have, order.count + 1);
    assert.equal(shown.takes.length, 1);
    assert.equal(shown.takes[0].count, order.count);
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(done.status, 200);
    const row = await (await db()).prepare('SELECT materials FROM characters').first();
    assert.deepEqual(JSON.parse(row.materials), { [stack]: 1, [other]: 7 });
  });

  // #459: the other Professions' orders through the API.
  const orderOf = async (kinds) => {
    for (let i = 0; i < 60; i++) {
      await call('POST', '/api/test/settlement', { cookie, body: { action: 'orders' } });
      const order = (await view()).board.slots.map((slot) => slot.order).find((one) => one && kinds.includes(one.kind));
      if (order) return order;
    }
    return null;
  };

  test('#459: an order for fish, crops, dishes or minerals takes them from the Spiżarnia or the minerals', async () => {
    await set('level = 30, class_level = 25');
    const order = await orderOf(['fish', 'crop', 'dish', 'mineral']);
    assert.ok(order, 'such an order comes');
    const column = STORE[order.kind];
    await set(`${column} = json_set(${column}, ?, ?)`, `$."${order.key}"`, order.count + 2);
    const shown = (await view()).board.slots.find((slot) => slot.order?.id === order.id).order;
    assert.equal(shown.have, order.count + 2);
    assert.equal(shown.label, order.kind === 'mineral' ? content.mineralsById[order.key].name : content.pantryById[order.key].name);
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    const row = await (await db()).prepare(`SELECT ${column} AS stock FROM characters`).first();
    assert.equal(JSON.parse(row.stock)[order.key], 2);
  });

  test('#459: a jewel order takes the jeweler\'s jewels from the bag, never a jewel from an exploration', async () => {
    await set('level = 30, class_level = 25');
    const order = await orderOf(['jewel']);
    assert.ok(order, 'a jewel order comes');
    assert.equal(order.level, 30);
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const insert = async (item) => (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify(item)).run()).meta.last_row_id;
    const loot = await insert(generateItem({ baseId: order.key, level: 30, rarityId: 'common', area: content.areas[0] }, createRng('loot'), content));
    const low = await insert({ ...generateItem({ baseId: order.key, level: 29, rarityId: 'common', area: content.areas[0] }, createRng('low'), content), bound: true, jewel: true });
    assert.equal((await view()).board.slots.find((slot) => slot.order?.id === order.id).order.have, 0);
    const jewels = [];
    for (let n = 0; n < order.count; n++) jewels.push(await insert({ ...generateItem({ baseId: order.key, level: 30, rarityId: 'common', area: content.areas[0] }, createRng(`j${n}`), content), bound: true, jewel: true }));
    assert.equal((await view()).board.slots.find((slot) => slot.order?.id === order.id).order.have, order.count);
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    const left = (await database.prepare('SELECT id FROM items WHERE character_id = ?').bind(id).all()).results.map((row) => row.id);
    assert.ok(left.includes(loot) && left.includes(low));
    assert.ok(jewels.every((one) => !left.includes(one)));
  });

  test('a Warsztat order takes the weakest of the pattern\'s items from the bag, never a worn one', async () => {
    let order = null;
    for (let i = 0; i < 30 && !order; i++) {
      await call('POST', '/api/test/settlement', { cookie, body: { action: 'orders' } });
      order = (await view()).board.slots.map((slot) => slot.order).find((one) => one.kind === 'craft') ?? null;
    }
    assert.ok(order, 'a Warsztat order comes');
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const made = (rarityId, seed) => ({
      ...generateItem({ baseId: order.key, level: 20, rarityId, area: content.areas[0] }, createRng(seed), content),
      crafted: { parts: 6, upgrade: 0 },
    });
    const insert = async (item, slot = null) =>
      (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 0)').bind(id, slot, JSON.stringify(item)).run()).meta.last_row_id;
    // A loot item of the same base does not count, nor does a worn one.
    const loot = generateItem({ baseId: order.key, level: 20, rarityId: 'common', area: content.areas[0] }, createRng('loot'), content);
    await insert(loot);
    const worn = await insert(made('common', 'worn'), content.basesById[order.key].slot);
    assert.equal((await view()).board.slots.find((slot) => slot.order?.id === order.id).order.have, 0);
    const rare = await insert(made('rare', 'rare'));
    const commons = [];
    for (let n = 0; n < order.count; n++) commons.push(await insert(made('common', `c${n}`)));
    assert.equal((await view()).board.slots.find((slot) => slot.order?.id === order.id).order.have, order.count + 1);
    const before = (await database.prepare('SELECT gold FROM characters').first()).gold;
    const done = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
    assert.equal(done.status, 200);
    assert.equal(done.data.character.gold, before + order.gold);
    const left = (await database.prepare('SELECT id FROM items WHERE character_id = ?').bind(id).all()).results.map((row) => row.id);
    assert.ok(left.includes(worn) && left.includes(rare));
    assert.ok(commons.every((one) => !left.includes(one)));
  });

  test('a mug at the Karczma tells today\'s rumor once, and the next exploration there takes it along', async () => {
    const gold = mugCost(20, content);
    const bought = await call('POST', '/api/settlement/tavern', { cookie });
    assert.equal(bought.status, 200);
    const stored = async () => JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement);
    const told = (await stored()).rumor;
    // The page has the innkeeper's words only, with the place's name; what
    // the rumor means is not told (the author).
    assert.deepEqual(Object.keys(bought.data.settlement.tavern.rumor), ['text']);
    // The names of the Karczma's tabs come with it (the author: "zrób
    // zakładki, bo też trzeba scrollować").
    assert.deepEqual(bought.data.settlement.tavern.tabs, content.settlement.tavern.tabs);
    assert.ok(bought.data.settlement.tavern.rumor.text.includes(content.areasById[told.areaId].name));
    assert.equal(told.used, false);
    assert.equal(bought.data.character.gold, 100000 - gold);
    assert.equal(bought.data.character.rumor, undefined);
    const innkeeper = bought.data.settlement.residents.find((resident) => resident.id === content.settlement.tavern.resident);
    assert.equal(innkeeper.service, 'tavern');
    assert.equal((await stored()).relations[content.settlement.tavern.resident], content.settlement.tavern.relationGain);
    assert.equal((await call('POST', '/api/settlement/tavern', { cookie })).data.error.code, 'told');
    // An exploration there uses it up, and the words stay on the page all day.
    await call('POST', '/api/hunts', { cookie, body: { areaId: told.areaId, minutes: 5 } });
    const activity = await (await db()).prepare('SELECT options FROM activities').first();
    assert.equal(JSON.parse(activity.options).rumor, content.settlement.tavern.rumor.factor);
    assert.equal((await stored()).rumor.used, true);
    assert.ok((await view()).tavern.rumor.text);
  });

  test('rejecting an order empties its slot for a while', async () => {
    const order = (await view()).board.slots[1].order;
    const rejected = await call('POST', '/api/settlement/reject', { cookie, body: { orderId: order.id } });
    assert.equal(rejected.status, 200);
    assert.ok(rejected.data.settlement.board.slots[1].readyAt);
    assert.equal((await call('POST', '/api/settlement/reject', { cookie, body: { orderId: 'weekly' } })).status, 404);
  });

  test('"Testuj Osadę" opens it below its level, puts everyone at one standing and brings new orders', async () => {
    await set('level = 12');
    assert.equal((await call('GET', '/api/settlement', { cookie })).status, 403);
    const { standings } = (await call('GET', '/api/test/settlement', { cookie })).data;
    assert.deepEqual(
      standings.map((one) => one.id),
      content.settlement.standings.map((one) => one.id),
    );
    const opened = await call('POST', '/api/test/settlement', { cookie, body: { action: 'open' } });
    assert.equal(opened.status, 200);
    assert.ok(opened.data.character.features.includes('settlement'));
    const before = await view();
    const top = content.settlement.standings.at(-1);
    assert.equal((await call('POST', '/api/test/settlement', { cookie, body: { action: 'standing', standing: top.id } })).status, 200);
    const after = await view();
    assert.ok(after.brotherhoods.every((one) => one.standing.id === top.id));
    assert.ok(after.residents.every((one) => one.standing.id === top.id));
    // The orders stay until "Nowe zlecenia", which draws new ones for every slot.
    assert.deepEqual(after.board.slots, before.board.slots);
    assert.equal((await call('POST', '/api/test/settlement', { cookie, body: { action: 'orders' } })).status, 200);
    const renewed = await view();
    assert.equal(renewed.board.slots.length, 3);
    assert.ok(renewed.board.slots.every((slot, index) => slot.order && slot.order.id !== before.board.slots[index].order.id));
    assert.equal((await call('POST', '/api/test/settlement', { cookie, body: { action: 'nothing' } })).status, 400);
  });

  test('the Pustelnik resets the paths and, past the free reset\'s level, sells a Zwój Niepamięci, one while the character holds none', async () => {
    const { hermit } = content.settlement;
    const skill = content.skills.find((one) => one.classId === 'warrior');
    await set('skills = ?, points = ?', JSON.stringify({ [skill.id]: 3 }), JSON.stringify({ strength: 5 }));
    const path = await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'path' } });
    assert.equal(path.status, 200);
    assert.equal(path.data.gold, 20 * hermit.pathGoldPerLevel);
    let row = await (await db()).prepare('SELECT skills, gold FROM characters').first();
    assert.deepEqual(JSON.parse(row.skills), {});
    assert.equal(row.gold, 100000 - path.data.gold);
    assert.equal((await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'path' } })).data.error.code, 'nothing_to_reset');
    // At level 20 the stats reset is the free one in Statystyki: no scroll.
    assert.equal((await view()).hermit.scroll, null);
    const scroll = () => call('POST', '/api/settlement/hermit', { cookie, body: { service: 'scroll' } });
    assert.equal((await scroll()).data.error.code, 'free_reset');
    await set('level = ?', hermit.statsFromLevel);
    const price = hermit.statsFromLevel * hermit.statsGoldPerLevel;
    assert.deepEqual((await view()).hermit.scroll, { gold: price, owned: 0 });
    const bought = await scroll();
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.deepEqual([bought.data.gold, bought.data.character.oblivionScrolls, bought.data.character.resetWithScroll], [price, 1, true]);
    // The points stay as they are till the scroll resets them.
    row = await (await db()).prepare('SELECT points, gold, oblivion_scrolls FROM characters').first();
    assert.deepEqual([JSON.parse(row.points), row.gold, row.oblivion_scrolls], [{ strength: 5 }, 100000 - path.data.gold - price, 1]);
    // One at a time: no scrolls laid up at a low level's price.
    assert.deepEqual((await view()).hermit.scroll, { gold: price, owned: 1 });
    assert.equal((await scroll()).data.error.code, 'scroll_owned');
    // Used in the Statystyki, it is gone, and he sells another.
    const reset = await call('POST', '/api/character/points/reset', { cookie });
    assert.equal(reset.status, 200, JSON.stringify(reset.data));
    assert.equal(reset.data.character.oblivionScrolls, 0);
    assert.equal((await scroll()).status, 200);
    // His reset of the stats themselves is gone with it.
    assert.equal((await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'stats' } })).data.error.code, 'invalid_service');
  });

  test('the Pustelnik sells Punkty Czasu for gold, up to the day\'s limit, also during an exploration', async () => {
    const { timePoints, resident, relationGain } = content.settlement.hermit;
    const row = async () => (await db()).prepare('SELECT gold, time_points, settlement FROM characters').first();
    row.level = async () => (await db()).prepare('SELECT level FROM characters').first();
    const buy = (count) => call('POST', '/api/settlement/hermit', { cookie, body: { service: 'time', count } });
    // The price of a point grows with the character's level (#548).
    const price = timePointPrice((await row.level()).level, content);
    assert.deepEqual((await view()).hermit.time, { gold: price, daily: timePoints.daily, left: timePoints.daily });
    const before = await row();
    const bought = await buy(5);
    assert.equal(bought.status, 200);
    assert.equal(bought.data.gold, 5 * price);
    assert.equal(bought.data.timePoints, 5);
    let after = await row();
    assert.equal(after.gold, before.gold - 5 * price);
    assert.equal(after.time_points, before.time_points + 5);
    assert.equal(JSON.parse(after.settlement).relations[resident], relationGain);
    assert.equal((await view()).hermit.time.left, timePoints.daily - 5);
    // More than is left today, none, a part of one: refused.
    assert.equal((await buy(timePoints.daily)).data.error.code, 'daily_limit');
    assert.equal((await buy(0)).data.error.code, 'invalid_count');
    assert.equal((await buy(1.5)).data.error.code, 'invalid_count');
    await set('gold = ?', price - 1);
    assert.equal((await buy(1)).data.error.code, 'not_enough_gold');
    await set('gold = 100000');
    // On an exploration too, where the points are of most use.
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: content.areas[0].id, minutes: 5 } })).status, 201);
    const rest = await buy(timePoints.daily - 5);
    assert.equal(rest.status, 200);
    assert.equal((await buy(1)).data.error.code, 'daily_limit');
    assert.equal((await view()).hermit.time.left, 0);
    // A day's buys kept from an earlier day do not count.
    after = await row();
    await set('settlement = ?', JSON.stringify({ ...JSON.parse(after.settlement), timePoints: { day: '2026-01-01', count: timePoints.daily } }));
    assert.equal((await view()).hermit.time.left, timePoints.daily);
  });

  test('the Komora Czasu takes a bound item off the bag and gives it back unbound once its time is up', async () => {
    const database = await db();
    const { id: characterId } = await database.prepare('SELECT id FROM characters').first();
    const put = (itemId) => call('POST', '/api/settlement/hermit', { cookie, body: { service: 'chamber-put', itemId } });
    const take = (id) => call('POST', '/api/settlement/hermit', { cookie, body: { service: 'chamber-take', id } });
    const add = async (item) => (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(characterId, JSON.stringify(item)).run()).meta.last_row_id;
    const made = (rarityId, seed) => generateItem({ baseId: 'sword', level: 20, rarityId, area: content.areas[0] }, createRng(seed), content);
    const { places } = content.settlement.hermit.chamber;
    const { resident, relationGain } = content.settlement.hermit;
    const relation = async () => JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement).relations?.[resident] ?? 0;
    const known = await relation();
    assert.deepEqual((await view()).hermit.chamber.items, []);
    assert.equal((await view()).hermit.chamber.places, places);
    // Only a bound item goes in.
    assert.equal((await put(await add(made('rare', 'loose')))).data.error.code, 'not_bound');
    const itemId = await add({ ...made('rare', 'bound'), bound: true });
    const putIn = await put(itemId);
    assert.equal(putIn.status, 200, JSON.stringify(putIn.data));
    assert.equal(await database.prepare('SELECT COUNT(*) AS n FROM items WHERE id = ?').bind(itemId).first('n'), 0);
    const [entry] = (await view()).hermit.chamber.items;
    assert.equal(entry.until - entry.since, 12 * HOUR);
    assert.equal(entry.item.rarity, 'rare');
    // „Odbierz” of a page whose clock runs ahead of the server's: refused,
    // and the item lies on, its time kept.
    const ahead = await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'chamber-take', id: entry.id, ready: true } });
    assert.equal(ahead.status, 409);
    assert.equal(ahead.data.error.code, 'not_ready');
    assert.deepEqual((await view()).hermit.chamber.items.map(({ id, until }) => ({ id, until })), [{ id: entry.id, until: entry.until }]);
    // With no place in the bag it stays in the Komora too.
    const bagSize = (await call('GET', '/api/character', { cookie })).data.character.bagCapacity;
    await database.prepare("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, -1 FROM n").bind(bagSize, characterId, JSON.stringify(made('common', 'filler'))).run();
    assert.equal((await take(entry.id)).data.error.code, 'bag_full');
    assert.equal((await view()).hermit.chamber.items.length, 1);
    await database.prepare('DELETE FROM items WHERE created_at = -1').run();
    // Taken out sooner, it comes back still bound.
    const early = await take(entry.id);
    assert.equal(early.status, 200);
    assert.equal(early.data.taken.unbound, false);
    // Putting in and taking out sooner raises no relation, or it would for nothing.
    assert.equal(await relation(), known);
    const back = await database.prepare('SELECT id, data FROM items WHERE character_id = ? AND slot IS NULL ORDER BY id DESC').bind(characterId).first();
    assert.equal(JSON.parse(back.data).bound, true);
    assert.equal((await take(entry.id)).data.error.code, 'item_not_found');
    // Punkty Czasu move its end back: with enough of them, at once.
    assert.equal((await put(back.id)).status, 200);
    const [again] = (await view()).hermit.chamber.items;
    await set('time_points = ?', 12 * 60 + 5);
    const skipped = await call('POST', '/api/time/skip', { cookie, body: { target: `chamber:${again.id}`, minutes: 60 } });
    assert.equal(skipped.status, 200, JSON.stringify(skipped.data));
    const later = (await view()).hermit.chamber.items[0];
    assert.equal(again.until - later.until, 60 * 60000);
    assert.equal((await call('POST', '/api/time/skip', { cookie, body: { target: `chamber:${again.id}` } })).status, 200);
    assert.equal((await database.prepare('SELECT time_points FROM characters').first()).time_points, 5);
    // Two taps at once bring one item back.
    const held = async () => database.prepare('SELECT COUNT(*) AS n FROM items WHERE character_id = ?').bind(characterId).first('n');
    const before = await held();
    const both = await Promise.all([take(again.id), take(again.id)]);
    assert.deepEqual(both.map(({ status }) => status === 200).sort(), [false, true]);
    assert.equal(await held(), before + 1);
    const done = both.find(({ status }) => status === 200);
    assert.equal(done.data.taken.unbound, true);
    assert.equal(await relation(), known + relationGain);
    const free = await database.prepare('SELECT data FROM items WHERE character_id = ? AND slot IS NULL ORDER BY id DESC').bind(characterId).first();
    assert.equal(JSON.parse(free.data).bound, undefined);
    assert.equal((await call('POST', '/api/time/skip', { cookie, body: { target: 'chamber:999' } })).status, 404);
    // Every place taken: refused.
    for (let n = 0; n < places; n += 1) assert.equal((await put(await add({ ...made('common', `full${n}`), bound: true }))).status, 200);
    assert.equal((await put(await add({ ...made('common', 'over'), bound: true }))).data.error.code, 'chamber_full');
  });

  test('the Zaklinaczka reforges one affix for gold and materials', async () => {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const item = generateItem({ baseId: 'sword', level: 20, rarityId: 'rare', area: content.areas[0] }, createRng('api'), content);
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify(item)).run();
    const itemId = meta.last_row_id;
    const cost = reforgeCost(item, 0, content);
    const stack = `${content.materialsByMonster.wolf.id}:${cost.materials.rarity}`;
    const missing = await call('POST', '/api/settlement/reforge', { cookie, body: { itemId, affix: 0 } });
    assert.equal(missing.data.error.code, 'not_enough_materials');
    await set('materials = json_set(materials, ?, ?)', `$."${stack}"`, cost.materials.count);
    const done = await call('POST', '/api/settlement/reforge', { cookie, body: { itemId, affix: 0 } });
    assert.equal(done.status, 200);
    assert.notEqual(done.data.item.affixes[0].id, item.affixes[0].id);
    assert.equal(done.data.item.reforged, 1);
    assert.equal(done.data.character.gold, 100000 - cost.gold);
    // What the affix became, for the sheet to show.
    assert.equal(done.data.result.itemId, itemId);
    assert.match(done.data.result.old, /: \+\d+$/);
    assert.match(done.data.result.new, /: \+\d+$/);
    const row = await database.prepare('SELECT materials FROM characters').first();
    assert.equal(JSON.parse(row.materials)[stack], undefined);
    // The next one costs more.
    assert.ok(reforgeCost({ ...item, reforged: 1 }, 1, content).gold > cost.gold);
  });

  test("the Zaklinaczka's hints say what a stat counts as for the form, so its star is no riddle (a gracz, 25.12.2026)", async () => {
    const database = await db();
    const row = await database.prepare('SELECT id, class_id, class_level, evolution FROM characters').first();
    const made = generateItem({ baseId: 'sword', level: 60, rarityId: 'epic', area: content.areas[0] }, createRng('gwiazdka'), content);
    const affixes = [{ id: 'crystal', stat: 'intellect', value: 91 }, { id: 'bear', stat: 'strength', value: 40 }].map((affix, index) => ({ ...made.affixes[index], ...affix }));
    const item = { ...made, affixes };
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(row.id, JSON.stringify(item)).run();
    const hints = async () => (await view()).reforge.items.find((one) => one.id === meta.last_row_id).hints;
    await set("class_id = 'cleric', class_level = 120, evolution = 'grand-inquisitor'");
    assert.deepEqual((await hints()).map(({ important, as }) => [important, as]), [[true, 'Siła'], [true, undefined]]);
    // So do the affixes she drew, waiting for the choice.
    const waits = { itemId: meta.last_row_id, affix: 0, reforged: 0, options: [{ ...affixes[0], value: 70 }, { ...affixes[1], value: 60 }] };
    await set("settlement = json_set(COALESCE(settlement, '{}'), '$.pending', json(?))", JSON.stringify(waits));
    assert.deepEqual((await view()).reforge.pending.as, ['Siła', null]);
    await set("settlement = json_remove(settlement, '$.pending')");
    await set("class_id = 'warrior', class_level = 120, evolution = NULL");
    assert.deepEqual((await hints()).map(({ as }) => as), [undefined, undefined]);
    await set('class_id = ?, class_level = ?, evolution = ?', row.class_id, row.class_level, row.evolution);
    await database.prepare('DELETE FROM items WHERE id = ?').bind(meta.last_row_id).run();
  });

  test("at the Zaklinaczka the universal material of the rarity pays (#295; 481 B added up the creatures' own), and a row from before #295 is read summed", async () => {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const item = generateItem({ baseId: 'sword', level: 20, rarityId: 'rare', area: content.areas[0] }, createRng('suma'), content);
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify(item)).run();
    const itemId = meta.last_row_id;
    const cost = reforgeCost(item, 0, content);
    const { rarity, count } = cost.materials;
    assert.ok(count >= 3);
    assert.notEqual(rarity, 'unique');
    const stack = `material:${rarity}`;
    // Too few: one piece short.
    await set('materials = ?', JSON.stringify({ [stack]: count - 1, 'material:unique': 9 }));
    const shown = (await view()).reforge.items.find((one) => one.id === itemId);
    assert.deepEqual([shown.materials.have, shown.materials.takes], [count - 1, null]);
    const short = await call('POST', '/api/settlement/reforge', { cookie, body: { itemId, affix: 0 } });
    assert.equal(short.status, 409);
    assert.equal(short.data.error.code, 'not_enough_materials');
    assert.equal(short.data.error.message, `Brakuje 1 szt. materiałów o rzadkości „${content.raritiesById[rarity].name}”.`);
    // The creatures' own materials of a row from before #295 count as the
    // universal one of their rarity, summed (canonicalCounts).
    await set('materials = ?', JSON.stringify({ [`wolf-pelt:${rarity}`]: count - 1, [`fox-pelt:${rarity}`]: 1, 'wolf-pelt:unique': 9 }));
    const ready = (await view()).reforge.items.find((one) => one.id === itemId);
    assert.equal(ready.materials.have, count);
    assert.deepEqual(
      ready.materials.takes.map((one) => [one.key, one.count]),
      [[stack, count]],
    );
    // It takes them all; the materials of another rarity stay.
    const done = await call('POST', '/api/settlement/reforge', { cookie, body: { itemId, affix: 0 } });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal(done.data.character.gold, 100000 - cost.gold);
    assert.deepEqual(JSON.parse((await database.prepare('SELECT materials FROM characters').first()).materials), { 'material:unique': 9 });
  });

  test('the Pustelnik changes the evolution, the first time free, then for more and more gold', async () => {
    const young = { level: 1, classLevel: 50 };
    assert.equal(evolutionChangePrice(0, young, content), 0);
    assert.equal(evolutionChangePrice(1, young, content), content.settlement.hermit.evolutionGold);
    assert.equal(evolutionChangePrice(2, young, content), content.settlement.hermit.evolutionGold * content.settlement.hermit.evolutionGrowth);
    assert.equal((await view()).hermit.evolution, null);
    const notYet = await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'evolution', evolutionId: 'gladiator' } });
    assert.equal(notYet.data.error.code, 'not_evolved');
    await set(`evolution = 'guardian', class_level = 50, skills = ?`, JSON.stringify({ challenge: 5, indomitable: 3 }));
    const offer = (await view()).hermit.evolution;
    // The free one says what the next will cost (the author, 27.12.2026).
    assert.deepEqual([offer.price, offer.next], [0, content.settlement.hermit.evolutionGold]);
    assert.deepEqual(offer.choices.map((choice) => choice.id).sort(), evolutionChanges({ classId: 'warrior', evolution: 'guardian' }, content).map((one) => one.id).sort());
    assert.ok(!offer.choices.some((choice) => choice.id === 'guardian'));
    const free = await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'evolution', evolutionId: 'gladiator' } });
    assert.equal(free.status, 200);
    assert.equal(free.data.gold, 0);
    // A Zwój Niepamięci with each change, as with every evolution.
    assert.equal(free.data.oblivionScroll, true);
    let row = await (await db()).prepare('SELECT evolution, skills, gold, oblivion_scrolls FROM characters').first();
    assert.equal(row.evolution, 'gladiator');
    assert.deepEqual(JSON.parse(row.skills), Object.fromEntries(content.evolutionsById.gladiator.skills.map((id) => [id, 0])));
    assert.equal(row.gold, 100000);
    assert.equal(row.oblivion_scrolls, 1);
    const paid = await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'evolution', evolutionId: 'guardian' } });
    assert.equal(paid.data.gold, content.settlement.hermit.evolutionGold);
    row = await (await db()).prepare('SELECT evolution, gold, oblivion_scrolls FROM characters').first();
    assert.equal(row.evolution, 'guardian');
    assert.equal(row.gold, 100000 - content.settlement.hermit.evolutionGold);
    assert.equal(row.oblivion_scrolls, 2);
    assert.equal((await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'evolution', evolutionId: 'gladiator' } })).data.error.code, 'not_enough_gold');
  });

  test('with a second form the Pustelnik changes the path for another path\'s second form, its skills from 0 and every point back', async () => {
    await set(`level = 80, class_level = 120, evolution = 'berserker', skills = ?`, JSON.stringify({ 'shattering-blow': 60, 'berserker-roar': 50 }));
    const offer = (await view()).hermit.evolution;
    // The character is a woman: the forms go by their women's names.
    assert.equal(offer.current, 'Berserkerka');
    assert.deepEqual(offer.choices, [
      { id: 'arena-champion', name: 'Czempionka Areny' },
      { id: 'bastion', name: 'Bastion' },
    ]);
    assert.equal((await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'evolution', evolutionId: 'gladiator' } })).status, 400);
    const changed = await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'evolution', evolutionId: 'arena-champion' } });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    const row = await (await db()).prepare('SELECT evolution, skills FROM characters').first();
    assert.equal(row.evolution, 'arena-champion');
    assert.deepEqual(JSON.parse(row.skills), { 'steel-whirl': 0, duel: 0 });
    const character = changed.data.character;
    assert.equal(character.className, 'Czempionka Areny');
    // 90 points back and 21 of class levels 100–120, for skills up to 95.
    assert.equal(character.skills.points, 111);
    assert.deepEqual(character.skills.pools[0].options.map((skill) => [skill.id, skill.maxLevel]), [
      ['steel-whirl', 95],
      ['duel', 95],
    ]);
    // The first evolutions keep their one name.
    assert.equal(character.evolution.current.fromName, 'Gladiatorka');
  });

  test('closer to the Zaklinaczka, the player keeps one of the affixes she draws', async () => {
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const item = generateItem({ baseId: 'sword', level: 20, rarityId: 'rare', area: content.areas[0] }, createRng('choice'), content);
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)').bind(id, JSON.stringify(item)).run();
    const itemId = meta.last_row_id;
    const trusted = content.settlement.standings.find((standing) => standing.id === 'trusted').points;
    await set('settlement = ?', JSON.stringify({ relations: { [content.settlement.reforge.resident]: trusted } }));
    const cost = reforgeCost(item, 0, content);
    const stack = `${content.materialsByMonster.wolf.id}:${cost.materials.rarity}`;
    await set('materials = json_set(materials, ?, ?)', `$."${stack}"`, cost.materials.count * 2);
    const done = await call('POST', '/api/settlement/reforge', { cookie, body: { itemId, affix: 0 } });
    assert.equal(done.status, 200);
    // Paid, and the item holds the first affix drawn at once (since
    // 12.11.2026; before, it kept its own until the choice, and an item
    // taken out of the choice's sight kept it for good): the choice may put
    // another of them in its place.
    assert.notEqual(done.data.item.affixes[0].id, item.affixes[0].id);
    assert.equal(done.data.pending.options.length, 3);
    assert.equal(done.data.result, null);
    assert.equal(done.data.character.gold, 100000 - cost.gold);
    const again = await call('POST', '/api/settlement/reforge', { cookie, body: { itemId, affix: 0 } });
    assert.equal(again.data.error.code, 'choose_first');
    const view = await call('GET', '/api/settlement', { cookie });
    assert.deepEqual(view.data.settlement.reforge.pending.options, done.data.pending.options);
    const chosen = await call('POST', '/api/settlement/reforge/choose', { cookie, body: { option: 1 } });
    assert.equal(chosen.status, 200);
    const stored = JSON.parse((await database.prepare('SELECT settlement FROM characters').first()).settlement);
    assert.equal(stored.pending, undefined);
    assert.notEqual(chosen.data.item.affixes[0].id, item.affixes[0].id);
    assert.deepEqual(chosen.data.item.affixes.slice(1), item.affixes.slice(1));
    assert.equal(chosen.data.result.old, done.data.pending.old);
    assert.equal(chosen.data.result.new, done.data.pending.options[1]);
    assert.equal((await call('POST', '/api/settlement/reforge/choose', { cookie, body: { option: 0 } })).data.error.code, 'no_choice');
  });
});

describe('the Osada in the narrator\'s quests', () => {
  test('"Wykonaj N zleceń w Osadzie" comes only with the Osada open, and delivered orders move it on', () => {
    const kinds = (hasSettlement) =>
      new Set(Array.from({ length: 200 }, (_, i) => drawQuests('weekly', { character, hasTable: true, hasProfessions: true, hasSettlement, seed: `w:${i}` }, content)).flat().map((quest) => quest.kind));
    assert.ok(!kinds(false).has('orders'));
    assert.ok(kinds(true).has('orders'));
    const quest = { kind: 'orders', count: 8, progress: 7, reward: { kind: 'gold', amount: 10 }, claimed: false };
    const moved = addQuestProgress({ weekly: { period: 'x', quests: [quest], chest: false } }, { orders: 3 });
    assert.equal(moved.weekly.quests[0].progress, 8);
  });

  // A player (poz. 48, 16.11.2026): „czasami dzienne jak sie przelosuje to
  // dostaje się wykonanie zadań w osadzie gdzie już na dany dzień były
  // wykonane i nie ma możliwości tego zrobić”.
  test('no quest asks for more orders than the board can still give before its period ends, and a day\'s that no longer can is drawn anew', () => {
    const { open, refillMinutes } = content.settlement.orders;
    const refill = refillMinutes * 60000;
    const day = questPeriod('daily', NOW, content);
    const week = questPeriod('weekly', NOW, content);
    const delivered = { period: week.key, done: true, order: null };
    // Every slot with an order at 10:00: one now and one each refill after
    // it before midnight; the week's order delivered.
    const daily = { period: day.key, done: true, order: null };
    const full = { ...emptyBoard(), slots: Array.from({ length: open }, (_, i) => ({ order: { id: i + 1 } })), weekly: delivered, daily };
    assert.equal(ordersBefore(full, day.endsAt, NOW, content), open * Math.ceil((day.endsAt - NOW) / refill));
    // Every order handed in since noon: the next ones come after midnight;
    // one handed in at 9:00 comes again at 21:00, before it.
    const emptied = { ...emptyBoard(), slots: Array.from({ length: open }, () => ({ readyAt: day.endsAt + HOUR })), weekly: delivered, daily };
    assert.equal(ordersBefore(emptied, day.endsAt, NOW, content), 0);
    // The day's order not delivered yet is one more, and so is each next day's.
    assert.equal(ordersBefore({ ...emptied, daily: { ...daily, done: false } }, day.endsAt, NOW, content), 1);
    assert.equal(ordersBefore({ ...emptied, slots: emptied.slots.map(() => ({ readyAt: day.endsAt + 40 * 24 * HOUR })) }, day.endsAt + 3 * 24 * HOUR, NOW, content), 3);
    const morning = { ...emptied, slots: [{ readyAt: NOW - HOUR + refill }, ...emptied.slots.slice(1)] };
    assert.equal(ordersBefore(morning, day.endsAt, NOW, content), 1);
    // The week's big order not delivered yet is one more.
    assert.equal(ordersBefore({ ...emptied, weekly: { ...delivered, done: false, order: { id: 'weekly' } } }, day.endsAt, NOW, content), 1);
    // A new board: every slot gets its order now.
    assert.ok(ordersBefore(null, day.endsAt, NOW, content) >= open);

    const draw = (daily, seed) => ({ character, hasTable: true, hasProfessions: true, hasSettlement: true, ordersLeft: { daily, weekly: 50, monthly: 200 }, seed });
    const kinds = (daily) => new Set(Array.from({ length: 300 }, (_, i) => drawQuests('daily', draw(daily, `d:${i}`), content)).flat().map((quest) => quest.kind));
    assert.ok(!kinds(1).has('orders'));
    assert.ok(kinds(6).has('orders'));

    // A day kept with "Wykonaj 2 zlecenia" and one order left on the board:
    // drawn anew, the other quests as they were; with one done, it stays.
    const reward = { kind: 'gold', amount: 10 };
    const kept = (left, progress) =>
      currentQuests({ daily: { period: day.key, quests: [{ kind: 'orders', count: 2, progress, reward, claimed: false }, { kind: 'explore', count: 60, progress: 10, reward, claimed: false }], chest: false } }, draw(left, 'k'), NOW, content).daily.quests;
    assert.notEqual(kept(1, 0)[0].kind, 'orders');
    assert.deepEqual(kept(1, 0)[1], { kind: 'explore', count: 60, progress: 10, reward, claimed: false });
    assert.deepEqual(kept(1, 1)[0], { kind: 'orders', count: 2, progress: 1, reward, claimed: false });
    assert.deepEqual(kept(2, 0)[0], { kind: 'orders', count: 2, progress: 0, reward, claimed: false });

    // "Przelosuj zadania" with the board empty till midnight draws no orders.
    for (let i = 0; i < 60; i += 1) {
      const drawn = { daily: { period: day.key, quests: drawQuests('daily', draw(10, `r:${i}`), content), chest: false } };
      const rerolled = rerolledQuests(drawn, 'daily', draw(0, `r:${i}`), NOW, content);
      assert.ok(!rerolled.daily.quests.some((quest) => quest.kind === 'orders'));
    }
  });

  // The author, 17.11.2026: „Dalej po przelosowaniu zadań potrafi dać
  // "Wykonaj 2 zlecenia w Osadzie"”: the board emptied in the morning gives
  // new orders only in the evening, and the week's big order is big.
  test('a day\'s orders quest is drawn, or drawn anew, only for orders waiting on the board now; one drawn already stays', () => {
    const { open } = content.settlement.orders;
    const day = questPeriod('daily', NOW, content);
    const week = questPeriod('weekly', NOW, content);
    const notDelivered = { period: week.key, done: false, order: { id: 'weekly' } };
    // Waiting now: a slot's order and a slot whose moment has come; not one
    // that comes in an hour, nor the week's order.
    const board = { ...emptyBoard(), slots: [{ order: { id: 1 } }, { readyAt: NOW - HOUR }, { readyAt: NOW + HOUR }], weekly: notDelivered, daily: { period: day.key, done: true, order: null } };
    assert.equal(ordersReady(board, NOW, content), 2);
    // With the day's order still there, one more.
    assert.equal(ordersReady({ ...board, daily: null }, NOW, content), 3);
    assert.equal(ordersReady(null, NOW, content), open + 1);
    const evening = { ...board, slots: Array.from({ length: open }, () => ({ readyAt: NOW + 8 * HOUR })) };
    assert.equal(ordersReady(evening, NOW, content), 0);
    assert.ok(ordersBefore(evening, day.endsAt, NOW, content) >= 2);

    const draw = (ready, seed) => ({ character, hasTable: true, hasProfessions: true, hasSettlement: true, ordersLeft: { daily: 6, weekly: 50, monthly: 200 }, ordersReady: ready, seed });
    const kinds = (ready, periodId) => new Set(Array.from({ length: 300 }, (_, i) => drawQuests(periodId, draw(ready, `o:${i}`), content)).flat().map((quest) => quest.kind));
    assert.ok(!kinds(0, 'daily').has('orders'));
    assert.ok(!kinds(1, 'daily').has('orders'));
    assert.ok(kinds(2, 'daily').has('orders'));
    // A week's and a month's quests count the orders still to come.
    assert.ok(kinds(0, 'weekly').has('orders'));
    assert.ok(kinds(0, 'monthly').has('orders'));

    // One quest drawn anew, and all of them at once, with no orders waiting.
    for (let i = 0; i < 60; i += 1) {
      const drawn = { daily: { period: day.key, quests: drawQuests('daily', draw(6, `p:${i}`), content), chest: false } };
      for (let index = 0; index < drawn.daily.quests.length; index += 1) {
        const one = rerolledQuest(drawn, 'daily', index, draw(0, `p:${i}`), NOW, content);
        if (one) assert.notEqual(one.daily.quests[index].kind, 'orders');
      }
      const all = rerolledQuests(drawn, 'daily', draw(1, `p:${i}`), NOW, content);
      assert.ok(!all.daily.quests.some((quest) => quest.kind === 'orders' && quest.progress === 0 && !drawn.daily.quests.some((first) => first === quest)));
    }

    // "Wykonaj 2 zlecenia" drawn while orders waited, with one handed in and
    // the board empty till the evening: it stays, for the board can still
    // give the other one before midnight.
    const reward = { kind: 'gold', amount: 10 };
    const kept = currentQuests({ daily: { period: day.key, quests: [{ kind: 'orders', count: 2, progress: 1, reward, claimed: false }], chest: false } }, draw(0, 'k'), NOW, content);
    assert.deepEqual(kept.daily.quests[0], { kind: 'orders', count: 2, progress: 1, reward, claimed: false });
  });
});
