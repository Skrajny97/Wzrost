// What the privileges of the brotherhoods' oak (3369) do in the rest of the game (src/server/oak.js), each only for whoever has taken it: under
// the oak in the Osada (settlement-oak.test.js), as the game has it, or on the glade. The names are synthetic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const sword = (level, rarityId) => e.generateItem({ baseId: 'broadsword', level, rarityId }, e.createRng('sword'), content);
const power = Object.fromEntries([...content.oak.leaves, ...e.oakPrivileges(content)].map((leaf) => [leaf.id, leaf.power]));

describe('the oak’s privileges in the engine', () => {
  test('every privilege has a number, and the random parts and gems are of the game', () => {
    for (const [id, one] of Object.entries(power)) assert.ok(one > 0, id);
    const parts = e.oakParts(2000, 's', content);
    assert.equal(Object.values(parts).reduce((sum, count) => sum + count, 0), 2000);
    assert.ok(Object.keys(parts).every((id) => content.partsById[id]));
    assert.ok(parts.scraps > parts.amber && parts.amber > (parts.bloodstone ?? 0));
    assert.deepEqual(e.oakParts(3, 's', content), e.oakParts(3, 's', content));
    // The gem of the week's order is never a common one (3369 F).
    for (let i = 0; i < 60; i += 1) assert.ok(content.mineralsById[e.oakGem(`w${i}`, content)].level >= content.mineralsById.emerald.level);
  });

  test('Ocalone łupy leave a quarter of what a lost exploration brought, but no XP', () => {
    const lost = { result: 'fainted', gold: 4000, xp: 900, resources: { wood: 41, stone: 3 }, materials: { 'wolf-pelt:common': 9 }, timePoints: 5, items: Array.from({ length: 200 }, (_, id) => ({ id })), herbs: {}, fights: [{ chests: [1] }], cards: ['a'] };
    const none = e.faintForfeit(lost);
    assert.deepEqual([none.gold, none.resources, none.items.length, none.kept], [0, {}, 0, undefined]);
    const kept = e.faintForfeit(lost, { keep: power['saved-loot'], seed: 's' });
    assert.deepEqual([kept.gold, kept.xp, kept.resources, kept.materials, kept.timePoints, kept.cards, kept.kept], [1000, 0, { wood: 10 }, { 'wolf-pelt:common': 2 }, 0, [], true]);
    assert.ok(kept.items.length > 30 && kept.items.length < 70, String(kept.items.length));
    assert.equal(e.faintForfeit({ ...lost, result: 'success' }, { keep: 0.25 }).gold, 4000);
  });

  test('Pewne trofeum comes at its count of won fights, and the count goes with the trophy', () => {
    const most = power['sure-trophy'];
    const game = { ...content, trophyByMonster: { wolf: { id: 'w' }, boar: { id: 'b' } } };
    const wolves = (count) => Array.from({ length: count }, () => ({ monsterId: 'wolf' }));
    const first = e.trophiesAtCount([...wolves(3), { monsterId: 'boar' }, { monsterId: 'no-trophy' }], {}, [], most, game);
    assert.deepEqual(first, { won: [], counts: { 'wins:wolf': 3, 'wins:boar': 1 } });
    assert.deepEqual(e.trophiesAtCount(wolves(1), { 'wins:wolf': most - 2 }, [], most, game).won, []);
    assert.deepEqual(e.trophiesAtCount(wolves(1), { 'wins:wolf': most - 1 }, [], most, game), { won: ['wolf'], counts: { 'wins:wolf': null } });
    // One that came by chance needs no count, and one held is counted no more.
    assert.deepEqual(e.trophiesAtCount(wolves(2), { 'wins:wolf': 7 }, ['wolf'], most, game), { won: [], counts: { 'wins:wolf': null } });
    assert.deepEqual(e.trophiesAtCount(wolves(2), { [e.trophyKey('wolf')]: 1 }, [], most, game), { won: [], counts: {} });
  });

  test('Zwrot za ulepszenia gives back what the upgrades took, half of it without', () => {
    const item = { base: 'broadsword', slot: 'weapon', level: 120, rarity: 'epic', upgrade: 5 };
    const plain = e.sellPrice({ ...item, upgrade: 0 }, content);
    const spent = [1, 2, 3, 4, 5].reduce((sum, target) => sum + e.itemUpgradeCost(item, target, content).gold, 0);
    assert.equal(e.sellPrice(item, content), plain + Math.round(spent / 2));
    assert.equal(e.sellPrice(item, content, { bonus: 0, refund: 1 }), plain + spent);
    // Upgraded and sold at once it never pays for the tries, whatever the discount.
    for (const discount of [0, 0.2, 0.5]) for (let target = 1; target <= 10; target += 1) assert.ok(e.upgradeChance(target, content) * (1 - discount) < 1 - discount);
  });

  test('Oszczędny kowal: a quarter fewer parts, and taken apart an item never gives back more than it took', () => {
    const thrift = power['thrifty-smith'];
    for (const base of content.bases.filter((one) => content.workshop.parts[one.slot])) {
      for (const level of [1, 40, 120, 300]) {
        const full = e.craftParts(base, level, content);
        const less = e.craftParts(base, level, content, thrift);
        assert.equal(less, Math.ceil(full * 0.75));
        for (const upgrade of [0, 5, 10]) {
          const item = { base: base.id, slot: base.slot, level, rarity: 'rare', upgrade, crafted: { parts: less, rarity: 'rare', upgrade: 0 } };
          const once = e.salvageYield(item, content);
          const twice = e.salvageYield({ ...item, twice: power['double-scrap'] }, content);
          assert.ok(once.count <= less && twice.count <= Math.max(less, once.count) && twice.count >= once.count, `${base.id} ${level}`);
        }
      }
    }
    assert.equal(e.craftParts(content.basesById.broadsword, 120, content), 18);
    assert.equal(e.craftParts(content.basesById.broadsword, 120, content, thrift), 14);
  });

  test('Podwójna rozbiórka doubles the item it does the most for, Drugi egzemplarz about every tenth', () => {
    const found = (id, rarity, level) => ({ id, base: 'broadsword', slot: 'weapon', level, rarity });
    const items = [found(1, 'common', 120), found(2, 'epic', 20), found(3, 'epic', 120)];
    assert.equal(e.bestTwice(items, 2, content).id, 3);
    assert.equal(e.salvageYield({ ...items[2], twice: 2 }, content).count, 28);
    assert.equal(e.bestTwice([], 2, content), null);
    const results = Array.from({ length: 4000 }, (_, id) => ({ made: id % 4 > 0, ...(id % 4 > 0 && { item: { id } }) }));
    const { results: all, twins } = e.withTwins(results, power['second-copy'], 's');
    assert.equal(all.length, results.length + twins.length);
    assert.ok(Math.abs(twins.length - 300) < 60, String(twins.length));
    assert.equal(e.withTwins(results, 0, 's').twins.length, 0);
  });

  test('Druga potrawa: nothing for gold or XP, and the two dishes add up; Syta potrawa works twice as long', () => {
    const second = content.dishes.filter(e.sideDish);
    assert.ok(second.length >= 5 && second.every((dish) => dish.bonuses.every((bonus) => !['gold', 'xp'].includes(bonus.kind))));
    const main = { dish: 'zurek', bonuses: content.dishesById.zurek.bonuses, portions: 3, share: 1 };
    const side = { dish: second[0].id, bonuses: second[0].bonuses, portions: 1, share: 0.5 };
    const both = e.mealEffects({ ...main, side });
    for (const kind of Object.keys(both)) assert.ok(Math.abs(both[kind] - e.mealEffects(main)[kind] - e.mealEffects(side)[kind]) < 1e-12);
    assert.equal(e.freshMeal('zurek', content, 1, power['hearty-meal']).left, 2 * e.freshMeal('zurek', content).left);
    assert.equal(e.mealStacks(content.dishesById.zurek, content, 2)[5].minutes, 960);
    // The second goes on when the first is used up before it.
    const kept = e.mealWithSide(null, { dish: side.dish, left: 60, portions: 1 });
    assert.equal(e.mealOf(JSON.stringify(kept), content), null);
    assert.equal(e.sideMealOf(JSON.stringify(kept), content).left, 60);
    assert.equal(e.mealWithSide(null, null), null);
  });

  test('Trzy błogosławieństwa do what each of the three does', () => {
    assert.deepEqual(['xp', 'gold', 'luck'].map((kind) => e.blesses({ kind: 'all' }, kind)), [true, true, true]);
    assert.deepEqual(['xp', 'gold', 'luck'].map((kind) => e.blesses({ kind: 'gold' }, kind)), [false, true, false]);
  });

  test('Czwarta próba: a try more in a zone of the narrowest, and a fourth hit gives more than three (ticket #0011)', () => {
    const plain = e.minigameChallenge('s', content);
    const game = e.minigameChallenge('s', content, power['fourth-try']);
    assert.equal(game.tries, 4);
    assert.deepEqual(game.zones.slice(0, 3), plain.zones);
    assert.equal(game.zones[3].width, content.minigame.zones.at(-1));
    // Each zone's first time the marker is in it after the tap before.
    const taps = [];
    for (const zone of game.zones) {
      let ms = (taps.at(-1) ?? -1) + 1;
      while (!e.tapHits(ms, zone, game)) ms += 1;
      taps.push(ms);
    }
    assert.equal(e.minigameHits(taps, game, 1e6, content), 4);
    assert.ok(!e.tapHits(0, game.zones[0], game));
    const missed = [0, ...taps.slice(1)];
    assert.equal(e.minigameHits(missed, game, 1e6, content), 3);
    // Without it a fourth tap counts for nothing.
    assert.equal(e.minigameHits(taps, plain, 1e6, content), 3);
    assert.equal(e.minigameLine(e.minigameResult('fish', 3, content, 1), content), 'Minigra: trafienia 3 z 4, +20% ryb.');
    assert.equal(e.minigameLine(e.minigameResult('fish', 4, content, 1), content), 'Minigra: trafienia 4 z 4, +30% ryb.');
    assert.equal(e.minigameLine(e.minigameResult('items', 4, content, 1), content), 'Minigra: trafienia 4 z 4, +6 pkt proc. szansy na wyższą rzadkość.');
  });

  const herbalist = { classId: 'warrior', classLevel: 60, level: 60, professions: { herbalism: { level: 60, xp: 0 }, alchemy: { level: 60, xp: 0 }, fishing: { level: 60, xp: 0 }, farming: { level: 60, xp: 0 } }, met: [], patterns: [] };
  const board = (oak, stored = null, now = 1000) => e.settleBoard(stored, { character: herbalist, reputation: {}, seed: 's', oak }, now, content);

  test('Czwarte zlecenie and Drugie zlecenie tygodnia: more on the board, everything of theirs but Punkty Systemu', () => {
    const plain = board(undefined);
    assert.deepEqual([plain.slots.length, 'weeklyMore' in plain], [3, false]);
    const more = board({ more: 1, weeklyMore: 1 });
    // The first three and the week's are the same as without.
    assert.deepEqual(more.slots.slice(0, 3), plain.slots);
    assert.deepEqual(more.weekly, plain.weekly);
    assert.deepEqual([more.slots[3].order.extra, more.weeklyMore.order.extra, more.weeklyMore.order.weekly], [true, true, true]);
    assert.notDeepEqual([more.weeklyMore.order.kind, more.weeklyMore.order.key], [more.weekly.order.kind, more.weekly.order.key]);
    // Two delivered already: the third ordinary one gives its point, an extra one does not and is not counted.
    const third = { ...more, delivered: 2 };
    const extra = e.deliverOrder(third, third.slots[3].order.id, 2000, content);
    assert.deepEqual([extra.systemPoints, extra.board.delivered, extra.gold], [0, 2, e.orderGold(third.slots[3].order, 0, content)]);
    assert.equal(e.deliverOrder(third, third.slots[0].order.id, 2000, content).systemPoints, 1);
    const week = e.deliverOrder(more, 'weekly-more', 2000, content);
    assert.deepEqual([week.systemPoints, week.board.weeklyMore.done, week.board.weekly.done], [0, true, false]);
    assert.equal(e.deliverOrder(more, 'weekly', 2000, content).board.weeklyMore.done, false);
    assert.equal(e.findOrder(week.board, 'weekly-more'), null);
    assert.equal(e.rejectOrder(more, 'weekly-more', 2000, content), null);
    // The quests count them too, and the day's order besides.
    assert.equal(e.ordersReady(more, 2000, content, { more: 1, weeklyMore: 1 }), 5);
    assert.equal(e.ordersReady(more, 2000, content), 4);
    assert.equal(e.ordersBefore(more, 3000, 2000, content, { more: 1, weeklyMore: 1 }), e.ordersBefore(more, 3000, 2000, content) + 2);
  });

  test('Mniejsze zlecenia: half the herbs, crops and potions for the same gold, also of an order hung before', () => {
    const smaller = power['smaller-orders'];
    const plain = board({});
    const less = board({ smaller }, plain, 2000);
    let seen = 0;
    for (const [index, { order }] of [...plain.slots, plain.weekly].entries()) {
      const light = [...less.slots, less.weekly][index].order;
      for (const [place, good] of e.goodsOf(order).entries()) {
        const halved = ['herb', 'crop', 'potion'].includes(good.kind);
        seen += halved ? 1 : 0;
        assert.equal(e.goodsOf(light)[place].count, halved ? Math.ceil(good.count / 2) : good.count);
      }
      for (const bonus of [0, 0.5]) assert.equal(e.orderGold(light, bonus, content), e.orderGold(order, bonus, content));
    }
    assert.ok(seen > 0);
    // Settled again it stays as it is.
    assert.deepEqual(board({ smaller }, less, 3000), less);
  });

  test('Kamień tygodnia is an Szmaragd at least', () => {
    const gems = new Set(Array.from({ length: 200 }, (_, seed) => e.oakGem(String(seed), content)));
    assert.deepEqual([...gems].sort(), ['emerald', 'ruby', 'sapphire']);
  });

  test('Wybrany region: every poster but the harsh one from the place chosen, its bounty the place’s own', () => {
    const places = e.wantedChoices(120, content, 2);
    const usual = e.wantedPosters(120, '2026-12-23', 7, content);
    // Of the two highest lands open, the highest first.
    assert.deepEqual(places, [...places].sort((a, b) => content.areasById[b].minLevel - content.areasById[a].minLevel));
    const open = content.areas.filter((area) => e.areaOpenFor(area, 120, null, content));
    const lands = [...new Set(open.map((area) => area.regionId))].slice(-2);
    assert.deepEqual([...places].reverse(), open.filter((area) => lands.includes(area.regionId)).map((area) => area.id));
    for (const place of places) {
      const posters = e.wantedPosters(120, '2026-12-23', 7, content, null, place);
      // The harsh one first, of the highest place open whatever is chosen
      // (3694), then the place's one creature, unless the harsh one has it,
      // and outlaws, all different.
      const [harsh, ...rest] = posters;
      assert.deepEqual([harsh.harsh, harsh.areaId], [true, places[0]]);
      assert.deepEqual(rest.map(({ kind }) => kind), [place === places[0] ? 'outlaw' : 'creature', 'outlaw', 'outlaw']);
      assert.equal(posters.length, usual.length);
      assert.equal(new Set(posters.map(({ monsterId }) => monsterId)).size, posters.length);
      for (const poster of rest) assert.deepEqual([poster.areaId, poster.gold], [place, e.wantedGold(content.areasById[place], content, 120)]);
      // Each one's die brings another outlaw of the same place.
      const fresh = e.rerollPoster({ classLevel: 120, day: '2026-12-23', seed: 7, place }, rest[0], posters, 1, content);
      assert.deepEqual([fresh.areaId, fresh.kind, posters.some(({ monsterId }) => monsterId === fresh.monsterId)], [place, 'outlaw', false]);
    }
    // The highest place never pays more than the posters the game chooses.
    const best = (posters) => Math.max(...posters.map((poster) => poster.gold));
    assert.ok(best(e.wantedPosters(120, '2026-12-23', 7, content, null, places[0])) <= best(usual));
  });

  test('Wybrany region: the highest place and the Znak dnia go along with the levels and the days', () => {
    const noon = (day) => Date.parse(`2026-12-${day}T11:00:00Z`);
    for (const level of [100, 101, 120, 128, 240, 376]) {
      const places = e.wantedChoices(level, content, 2);
      assert.equal(e.wantedPlace('highest', places, noon(26), content), places[0]);
      assert.equal(e.wantedPlace(places[4], places, noon(26), content), places[4]);
      const signs = [26, 27, 28, 29, 30, 31].map((day) => {
        const place = e.wantedPlace('sign', places, noon(day), content);
        assert.ok(e.signBonus(place, noon(day), content) > 0, `${level}: ${place}`);
        assert.ok(places.slice(0, places.indexOf(place)).every((higher) => e.signBonus(higher, noon(day), content) === 0), 'the highest one under a sign');
        return place;
      });
      assert.ok(new Set(signs).size > 1, 'another place on another day');
    }
    const places = e.wantedChoices(120, content, 2);
    assert.equal(e.wantedPlace(null, places, noon(26), content), null);
    // Not open yet, left far behind, and none such.
    assert.equal(e.wantedPlace(e.wantedChoices(240, content, 2)[0], places, noon(26), content), null);
    assert.equal(e.wantedPlace(content.areas[0].id, places, noon(26), content), null);
    assert.equal(e.wantedPlace('no-such', places, noon(26), content), null);
    // A land chosen in 0.8.85: its highest open place; its day's posters stay as they were drawn.
    const land = content.areasById[places.at(-1)].regionId;
    assert.equal(e.wantedPlace(land, places, noon(26), content), places.find((place) => content.areasById[place].regionId === land));
    const drawn = e.wantedPosters(120, '2026-12-26', 7, content, null, land);
    assert.deepEqual(drawn.map(({ kind, harsh = false }) => [kind, harsh]), [['creature', true], ['creature', false], ['creature', false], ['outlaw', false]]);
    assert.ok(drawn.every((poster) => (poster.harsh ? poster.areaId === places[0] : content.areasById[poster.areaId].regionId === land)));
  });

  test('Drugi trop: each of the two creatures weighs as much more as the one tracked alone', () => {
    const area = content.areasById['windfalls-edge'];
    const pace = { championChance: 0, eliteChance: 0, toughChance: 0 };
    const met = (scouted) => {
      const rng = e.createRng('trop');
      const count = {};
      for (let i = 0; i < 8000; i += 1) for (const { monsterId } of e.rollEncounter(area, rng, content, 1, pace, [], [], scouted).members) count[monsterId] = (count[monsterId] ?? 0) + 1;
      return count;
    };
    const plain = met(null);
    const both = met({ id: 'badger', bonus: 1, also: 'squirrel' });
    // Against a creature nobody tracks: twice as often as without.
    for (const id of ['badger', 'squirrel']) {
      const times = both[id] / both.wolf / (plain[id] / plain.wolf);
      assert.ok(times > 1.75 && times < 2.25, `${id}: ${times}`);
    }
  });

  test('Rzadki towar: one more item, legendary or now and then mythic, after the usual ones', () => {
    const day = e.wandererDay(Date.UTC(2026, 11, 23), content);
    const found = {};
    for (let seed = 0; seed < 300; seed += 1) {
      const goods = (rare) => e.wandererGoods({ level: 120, classId: 'warrior', classLevel: 120, seed }, day.startsAt, content, day, 3, rare).goods;
      const more = goods(true);
      assert.deepEqual(more.slice(0, 3), goods(false));
      assert.equal(more.length, 4);
      found[more[3].item.rarity] = (found[more[3].item.rarity] ?? 0) + 1;
      assert.equal(more[3].price, Math.round(e.sellPrice(more[3].item, content) * content.settlement.market.wanderer.priceFactor));
    }
    assert.deepEqual(Object.keys(found).sort(), ['legendary', 'mythic']);
    assert.ok(found.legendary > 3 * found.mythic);
  });
});

for (const on of [true, false]) {
  describe(`the oak's privileges over the API, ${on ? 'taken in the Osada' : 'and the same without them'}`, () => {
    const { call, db, signUp } = useServer({ SETTLEMENT: 'on', FORTRESS: 'on', TEST_CLOCK: 'on' });
    let cookie;
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();
    const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
    const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
    // What waits for the day's first time, or null.
    const daily = ({ oak }) => oak && { shortcut: oak.shortcut, bags: oak.bags, twice: oak.twice };
    // The privileges taken, whatever the oak's acorns; none in the world without them.
    const take = async (...leaves) => {
      const stored = JSON.parse((await row()).settlement ?? '{}');
      if (on) await set('settlement = ?', JSON.stringify({ ...stored, oak: { ...stored.oak, leaves } }));
    };
    const skip = (minutes = 600) => (async () => (await db()).prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?').bind(minutes * 60000, minutes * 60000).run())();

    beforeEach(async () => {
      ({ cookie } = await signUp('dab'));
      await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
      await set(`level = 60, class_level = 60, tutorial = NULL, gold = 100000, hp = 99999, points = '{"strength":200,"vitality":200}'`);
    });

    test('Szóste polowanie: six of each a day', async () => {
      assert.deepEqual([(await character()).quickHunts.count, (await character()).quickHunts.left], [5, 5]);
      await take('sixth-hunt');
      const { quickHunts } = await character();
      assert.deepEqual([quickHunts.count, quickHunts.left, quickHunts.flash.count], on ? [6, 6, 6] : [5, 5, 5]);
      let done = 0;
      while ((await call('POST', '/api/hunts/quick', { cookie, body: { areaId: 'windfalls-edge', kind: 'flash' } })).status === 200) { done += 1; await set('hp = 99999, hp_at = 0'); }
      assert.equal(done, on ? 6 : 5);
      assert.equal((await character()).quickHunts.flash.left, 0);
    });

    // Yesterday's five, all back by now, were counted as five of the six (a
    // player, 26.12.2026: „zamiast 6/6 miałem 1/6”).
    test('Szóste polowanie taken later: those that have come back stay', async () => {
      const hours = (count) => Date.now() - count * 3600000;
      const left = async () => { const { quickHunts } = await character(); return [quickHunts.left, quickHunts.flash.left]; };
      const all = on ? 6 : 5;
      await set('quick_hunts = ?', JSON.stringify({ quick: { used: 5, at: hours(13) }, flash: { used: 5, at: hours(7) } }));
      await take('sixth-hunt');
      assert.deepEqual(await left(), [all, all]);
      // All of today's five gone: the sixth at once, the rest at their time.
      await set('quick_hunts = ?', JSON.stringify({ quick: { used: 5, at: hours(11) }, flash: { used: 5, at: hours(5) } }));
      assert.deepEqual(await left(), on ? [1, 1] : [0, 0]);
      // Five of the six leave the sixth, however long it waits, and five of the five nothing once the privilege is gone.
      await set('quick_hunts = ?', JSON.stringify({ quick: { used: 5, at: hours(13), of: 6 }, flash: { used: 5, at: hours(1), of: 6 } }));
      assert.deepEqual(await left(), on ? [1, 1] : [5, 0]);
      await set('quick_hunts = ?', JSON.stringify({ quick: { used: 6, at: hours(11), of: 6 }, flash: { used: 6, at: hours(7), of: 6 } }));
      assert.deepEqual(await left(), [0, all]);
      // Whoever lost them that way got them back with the fix (migrations/0334_sixth_hunt.sql).
      const { version } = await row();
      await (await db()).prepare(readFileSync(new URL('../migrations/0334_sixth_hunt.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '')).run();
      assert.deepEqual([await left(), (await row()).version - version], on ? [[6, 6], 1] : [[0, 5], 0]);
    });

    test('Krótsza droga and Pełne juki: the day’s first exploration, given back when it is called back', async () => {
      await take('shortcut', 'full-bags');
      const setOut = async (minutes) => {
        const answer = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes } });
        assert.equal(answer.status, 201, JSON.stringify(answer.data).slice(0, 200));
        const { started_at: from, ends_at: till, options } = await (await db()).prepare('SELECT * FROM activities').first();
        return { wait: (till - from) / 60000, options: JSON.parse(options), view: answer.data.character };
      };
      const cancel = () => call('POST', '/api/hunts/cancel', { cookie });
      assert.deepEqual(daily(await character()), on ? { shortcut: { minutes: 30, from: 240 }, bags: true, twice: false } : null);
      // Too short for the shorter way, which waits; the bags do not.
      const short = await setOut(60);
      assert.deepEqual([short.wait, short.options.bags, short.options.shortcut], [60, on ? 0.5 : undefined, undefined]);
      assert.deepEqual(daily(short.view), on ? { shortcut: { minutes: 30, from: 240 }, bags: false, twice: false } : null);
      assert.equal((await cancel()).status, 200);
      const long = await setOut(240);
      assert.deepEqual([long.wait, long.options.bags, long.options.shortcut], on ? [210, 0.5, 30] : [240, undefined, undefined]);
      if (on) assert.deepEqual(daily(long.view), { shortcut: null, bags: false, twice: false });
      assert.equal((await cancel()).status, 200);
      assert.deepEqual(daily(await character()), on ? { shortcut: { minutes: 30, from: 240 }, bags: true, twice: false } : null);
      await setOut(240);
      await skip();
      const report = (await call('POST', '/api/hunts/claim', { cookie })).data.report;
      if (report.result === 'success') assert.equal(report.system.some((line) => line.includes('Pełne juki')), on);
      // The same day no more of either.
      await set('hp = 99999, hp_at = 0');
      const second = await setOut(240);
      assert.deepEqual([second.wait, second.options.bags], [240, undefined]);
    });

    const give = async (...items) => {
      const { id } = await row();
      for (const item of items) await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 1)').bind(id, JSON.stringify({ ...sword(50, 'rare'), ...item })).run();
      return (await (await db()).prepare('SELECT id FROM items WHERE character_id = ? AND slot IS NULL ORDER BY id').bind(id).all()).results.map((one) => one.id);
    };
    // The whole camp, so the Warownia stands.
    const fortress = async () => {
      for (const one of [...content.buildings.filter((building) => !building.fortress), content.camp]) await build(one.id, one.maxLevel);
      await build('fortress', 1);
    };
    const build = async (building, level) => (await db()).prepare('INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at) VALUES (?, ?, ?, 0, 0, 0)').bind((await row()).id, building, level).run();

    test('Zwrot za ulepszenia: the scrapper’s card and the sale tell the same', async () => {
      const [id] = await give({ upgrade: 4 });
      const priceNow = async () => (await character()).bag.find((item) => item.id === id).price;
      const half = await priceNow();
      await take('gold-back');
      const all = await priceNow();
      assert.equal(all > half, on);
      // What the page says of the price.
      assert.equal((await character()).oak?.refund ?? null, on ? true : null);
      const { gold } = await row();
      const sold = await call('POST', `/api/items/${id}/sell`, { cookie });
      assert.equal(sold.status, 200, JSON.stringify(sold.data).slice(0, 200));
      assert.deepEqual([sold.data.sold.gold, (await row()).gold - gold], [all, all]);
    });

    test('Podwójna rozbiórka: the day’s first item, and back when the order is taken off the queue', async () => {
      await build('craft-table', 5);
      await take('double-scrap');
      const [one, two] = await give({}, {});
      const salvage = async (id) => (await call('POST', `/api/items/${id}/salvage`, { cookie })).data;
      const first = await salvage(one);
      const second = await salvage(two);
      assert.equal(first.salvage.parts, second.salvage.parts * (on ? 2 : 1));
      const { crafting, oak } = second.character;
      assert.equal(oak?.twice ?? null, on ? false : null);
      assert.equal((await call('POST', '/api/craft/cancel', { cookie, body: { id: crafting.queue[0].id } })).status, 200);
      const back = await character();
      assert.equal(back.oak?.twice ?? null, on ? true : null);
      const stored = (await (await db()).prepare('SELECT data FROM items WHERE slot IS NULL').all()).results.map((item) => JSON.parse(item.data));
      assert.equal(stored.length, 1);
      assert.ok(!('twice' in stored[0]) && !('twiceOn' in stored[0]));
    });

    test('Automatyczna rozbiórka: the finds of the rarities chosen go to the table with the report', async () => {
      await build('craft-table', 5);
      await take('quick-scrap');
      const chosen = await call('POST', '/api/craft/auto', { cookie, body: { rarities: content.rarities.map((rarity) => rarity.id) } });
      assert.equal(chosen.status, on ? 200 : 404);
      if (on) {
        assert.equal(chosen.data.character.crafting.auto.chosen.length, content.rarities.length);
        assert.equal((await call('POST', '/api/craft/auto', { cookie, body: { rarities: ['no-such'] } })).status, 400);
      }
      // Something worn in every slot, so nothing found is put on at once.
      const { id } = await row();
      for (const slot of content.slots.filter((one) => content.bases.some((base) => base.slot === one.id))) await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 1)').bind(id, slot.id, JSON.stringify(e.generateItem({ baseId: content.bases.find((base) => base.slot === slot.id).id, level: 1, rarityId: 'common' }, e.createRng(slot.id), content))).run();
      let found = 0;
      for (let i = 0; i < 10 && found === 0; i += 1) {
        await set('hp = 99999, hp_at = 0');
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240 } })).status, 201);
        await skip();
        const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
        found = report.items.length;
        if (found === 0) continue;
        assert.equal(after.bag.length, on ? 0 : found);
        assert.equal(after.crafting.queue.reduce((sum, order) => sum + order.count, 0), on ? found : 0);
        assert.equal(report.system.some((line) => line.startsWith('Automatyczna rozbiórka: ')), on);
        const kept = JSON.parse((await (await db()).prepare('SELECT data FROM reports ORDER BY id DESC LIMIT 1').first()).data);
        assert.deepEqual(kept.system, report.system);
      }
      assert.ok(found > 0, 'nothing found');
    });

    test('Oszczędny kowal: the Warsztat shows and takes a quarter fewer parts', async () => {
      await set("professions = ?, parts = ?, resources = ?, patterns = ?", JSON.stringify({ crafting: { level: 60, xp: 0 } }), JSON.stringify({ scraps: 200 }), JSON.stringify({ wood: 9999, stone: 9999, 'iron-ore': 9999 }), '["broadsword"]');
      await take('thrifty-smith', 'second-copy');
      const full = e.craftParts(content.basesById.broadsword, 60, content);
      const order = await call('POST', '/api/professions/craft', { cookie, body: { baseId: 'broadsword', rarity: 'common', count: 1 } });
      assert.equal(order.status, 201, JSON.stringify(order.data).slice(0, 200));
      assert.equal(200 - JSON.parse((await row()).parts).scraps, on ? Math.ceil(full * 0.75) : full);
    });

    const herbs = content.herbs.filter((herb) => herb.level === 1 || herb.level <= 10).slice(0, 2).map((herb) => herb.id);
    const learned = (level) => set('professions = ?', JSON.stringify(Object.fromEntries(content.professions.map((one) => [one.id, { level, xp: 0 }]))));

    test('Nowa grządka: a plot more on the field', async () => {
      await learned(20);
      const plots = async () => (await character()).professions.farming.plots;
      const usual = await plots();
      await take('more-beds');
      assert.equal(await plots(), usual + (on ? 1 : 0));
      const sown = Array(usual + 1).fill(content.crops[0].id);
      const answer = await call('POST', '/api/professions/farm', { cookie, body: { plots: sown, minutes: 60 } });
      assert.equal(answer.status, on ? 201 : 400, JSON.stringify(answer.data).slice(0, 200));
    });

    test('Szczęśliwy zbiór: about every fifth gathering brings twice as many', async () => {
      await learned(20);
      await take('favourite-herb');
      // A seed that is lucky and one that is not, the same but for that.
      const lucky = (seed) => e.createRng(`${seed}:oak`).chance(power['favourite-herb']);
      const seeds = Array.from({ length: 40 }, (_, index) => `g${index}`);
      for (const seed of [seeds.find(lucky), seeds.find((one) => !lucky(one))]) {
        await learned(20);
        assert.equal((await call('POST', '/api/professions/gather', { cookie, body: { herbs, minutes: 240 } })).status, 201);
        await (await db()).prepare('UPDATE activities SET seed = ?').bind(seed).run();
        await skip();
        const claimed = await call('POST', '/api/hunts/claim', { cookie });
        assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 200));
        const { report } = claimed.data;
        const plain = e.herbHarvest({ herbIds: herbs, minutes: 240, level: 20, seed }, content).found;
        const twice = on && lucky(seed);
        for (const herb of report.herbs) assert.equal(herb.count, plain[herb.id] * (twice ? 2 : 1));
        assert.equal(report.system.some((line) => line.startsWith('Szczęśliwy zbiór')), twice);
      }
    });

    test('Drugie zioło: grows beside the first, four times slower, and is collected on its own', async () => {
      await learned(20);
      await fortress();
      await build('greenhouse', 5);
      await take('second-herb');
      const grow = (body) => call('POST', '/api/fortress/greenhouse', { cookie, body });
      assert.equal((await grow({ herb: herbs[0] })).status, 201);
      const other = await grow({ herb: herbs[1], second: true });
      assert.equal(other.status, on ? 201 : 404, JSON.stringify(other.data).slice(0, 200));
      const view = async () => (await character()).camp.buildings.find((one) => one.id === 'greenhouse').greenhouse;
      if (!on) return assert.equal((await view()).second, null);
      assert.equal((await grow({ herb: herbs[0], second: true })).status, 409);
      assert.equal((await grow({ herb: herbs[1] })).status, 409);
      const state = JSON.parse((await row()).fortress);
      state.greenhouse.since -= 864e5;
      state.greenhouse.second.since -= 864e5;
      await set('fortress = ?', JSON.stringify(state));
      const { current, second } = await view();
      const alone = e.herbsPerHour(content.herbsById[herbs[1]], 20, content) / e.herbsPerHour(content.herbsById[herbs[0]], 20, content);
      assert.ok(Math.abs(second.current.perDay / current.perDay - 0.25 * alone) < 1e-9);
      assert.equal(second.slower, 4);
      const collected = (await call('POST', '/api/fortress/greenhouse/collect', { cookie, body: { second: true } })).data.collected;
      assert.deepEqual([collected.herb, collected.count], [herbs[1], second.current.amount]);
      assert.equal((await call('POST', '/api/fortress/greenhouse/collect', { cookie })).data.collected.count, current.amount);
      assert.deepEqual(JSON.parse((await row()).herbs), { [herbs[0]]: current.amount, [herbs[1]]: second.current.amount });
      // Another first herb leaves the second as it grows.
      assert.equal((await grow({ herb: content.herbs.find((herb) => herb.level <= 20 && !herbs.includes(herb.id)).id })).status, 201);
      assert.equal((await view()).second.current.herb, herbs[1]);
    });

    test('Trzy błogosławieństwa: all of them once a week', async () => {
      await fortress();
      await build('system-altar', 5);
      await take('two-blessings');
      const bless = (kind) => call('POST', '/api/fortress/blessing', { cookie, body: { kind } });
      const all = await bless('all');
      assert.equal(all.status, on ? 201 : 400);
      if (!on) return;
      const view = (data) => data.character.camp.buildings.find((one) => one.id === 'system-altar').blessing;
      assert.deepEqual([view(all.data).current.kind, view(all.data).all.waits], ['all', false]);
      assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 60 } })).status, 201);
      await skip();
      const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
      assert.ok(report.system.some((line) => line.includes('+10% XP, +10% złota, +10% szans na rzadsze przedmioty')), JSON.stringify(report.system));
      // The next day one of the three again; all at once from the next week.
      const state = JSON.parse((await row()).fortress);
      await set('fortress = ?', JSON.stringify({ ...state, blessing: { ...state.blessing, day: '2020-01-01' } }));
      assert.equal((await bless('all')).status, 400);
      assert.equal((await bless('gold')).status, 201);
    });

    test('Druga potrawa and Syta potrawa: eaten as it sets out, and all of it back when called back', async () => {
      const [side, other] = content.dishes.filter(e.sideDish).map((dish) => dish.id);
      const full = { zurek: 3, [side]: 2, [other]: 1 };
      await set('pantry = ?', JSON.stringify(full));
      await take('two-meals', 'hearty-meal');
      const setOut = (body) => call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 60, ...body } });
      const pantry = async () => Object.fromEntries(Object.entries(JSON.parse((await row()).pantry)).filter(([, count]) => count > 0));
      if (!on) return assert.equal((await setOut({ meal: 'zurek', mealPortions: 2, mealSide: side })).status, 404);
      assert.equal((await setOut({ meal: side, mealSide: side })).status, 409);
      assert.equal((await setOut({ mealSide: 'zurek' })).status, 409);
      const out = await setOut({ meal: 'zurek', mealPortions: 2, mealSide: side });
      assert.equal(out.status, 201, JSON.stringify(out.data).slice(0, 200));
      assert.deepEqual(await pantry(), { zurek: 1, [side]: 1, [other]: 1 });
      assert.deepEqual([out.data.character.meal.left, out.data.character.meal.minutes, out.data.character.oak.side.current.left], [420, 480, 420]);
      assert.equal((await call('POST', '/api/hunts/cancel', { cookie })).status, 200);
      assert.deepEqual([await pantry(), (await row()).meal], [full, null]);
      // The second alone, then the one still at work goes along by itself.
      assert.equal((await setOut({ mealSide: side })).status, 201);
      await skip();
      const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
      const { name } = content.dishesById[side];
      assert.ok(report.system.some((line) => line.includes(name)), JSON.stringify(report.system));
      await set('hp = 99999, hp_at = 0');
      const again = await setOut({ meal: 'zurek' });
      assert.equal(again.data.character.oak.side.current.left, 360);
      assert.deepEqual(await pantry(), { zurek: 2, [side]: 1, [other]: 1 });
      const eaten = await call('GET', '/api/character', { cookie });
      assert.equal(eaten.data.character.meal.id, 'zurek');
    });

    // Ticket #0013, 30.12.2026: „mogę użyć tylko jednego posiłku a nie trzech jak w
    // przypadku podstawowego” and none more while it still worked.
    test('Druga potrawa: portions as of the first, more of them while it works, another in its place, all back when called back', async () => {
      const [side, other] = content.dishes.filter(e.sideDish).map((dish) => dish.id);
      const { name } = content.dishesById[side];
      const full = { [side]: 9, [other]: 2 };
      await set('pantry = ?', JSON.stringify(full));
      await take('two-meals');
      const setOut = (body) => call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 60, ...body } });
      const kept = async () => {
        const { pantry, meal } = await row();
        return [Object.fromEntries(Object.entries(JSON.parse(pantry)).filter(([, count]) => count > 0)), JSON.parse(meal)?.side ?? null];
      };
      if (!on) return;
      assert.equal((await setOut({ mealSide: side, mealSidePortions: 7 })).data.error.code, 'invalid_portions');
      const out = await setOut({ mealSide: side, mealSidePortions: 6 });
      assert.equal(out.status, 201, JSON.stringify(out.data).slice(0, 200));
      const { current } = out.data.character.oak.side;
      assert.deepEqual([current.name, current.portions, current.left, current.adds.map((one) => one.minutes)], [`${name} ×3`, 6, 420, [500]]);
      assert.deepEqual((await kept())[0], { [side]: 3, [other]: 2 });
      await call('POST', '/api/hunts/cancel', { cookie });
      assert.deepEqual(await kept(), [full, null]);
      await setOut({ mealSide: side, mealSidePortions: 6 });
      await skip();
      const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
      assert.ok(report.system.some((line) => line.includes(`${name} ×3`) && line.includes('przez 1 h tej wyprawy')), JSON.stringify(report.system));
      await set('hp = 99999, hp_at = 0');
      // More of it: only what it has room for, and only of the dish the page showed.
      const mealSideReplaces = { dish: side, portions: 6 };
      assert.equal((await setOut({ mealSide: side })).data.error.code, 'character_changed');
      assert.equal((await setOut({ mealSide: side, mealSidePortions: 2, mealSideReplaces })).data.error.code, 'meal_full');
      const more = await setOut({ mealSide: side, mealSidePortions: 1, mealSideReplaces });
      assert.equal(more.data.character.oak.side.current.left, 440, JSON.stringify(more.data).slice(0, 200));
      await call('POST', '/api/hunts/cancel', { cookie });
      // Another in its place.
      const swapped = await setOut({ mealSide: other, mealSidePortions: 2, mealSideReplaces });
      assert.deepEqual([swapped.data.character.oak.side.current.id, swapped.data.character.oak.side.current.portions, swapped.data.character.oak.side.current.left], [other, 2, 180]);
      await call('POST', '/api/hunts/cancel', { cookie });
      assert.deepEqual(await kept(), [{ [side]: 3, [other]: 2 }, { dish: side, left: 420, portions: 6 }]);
    });

    test('Czwarta próba: the game a work began with keeps its tries', async () => {
      await learned(20);
      await take('fourth-try');
      assert.equal((await call('POST', '/api/professions/gather', { cookie, body: { herbs, minutes: 60 } })).status, 201);
      await skip();
      const begun = await call('POST', '/api/minigame', { cookie, body: {} });
      assert.equal(begun.status, 200, JSON.stringify(begun.data).slice(0, 200));
      const { minigame } = begun.data;
      assert.equal(minigame.zones.length, on ? 4 : 3);
      await take();
      assert.equal((await call('POST', '/api/minigame', { cookie, body: {} })).data.minigame.zones.length, on ? 4 : 3);
      const { report } = (await call('POST', '/api/hunts/claim', { cookie, body: { minigame: { taps: [], pause: minigame.pause } } })).data;
      assert.equal(report.minigame.tries, on ? 4 : 3);
    });

    // The orders of the Tablica made to ask for herbs only, of which there is plenty (settleBoard leaves orders of today's rules).
    const herbsOnly = async () => {
      const stored = JSON.parse((await row()).settlement);
      const { board } = stored;
      for (const order of [...board.slots.map((slot) => slot.order), board.weekly.order, board.weeklyMore?.order].filter(Boolean)) {
        Object.assign(order, { kind: 'herb', key: 'nettle', count: 14 });
        if (order.more) order.more = [{ kind: 'herb', key: 'mugwort', count: 9, gold: 10 }];
        delete order.rules;
      }
      await set('settlement = ?', JSON.stringify(stored));
    };

    test('Zlecenia po Twojemu: an order of the Tablica exchanged for one of three', async () => {
      await learned(60);
      await take('chosen-order');
      const osada = async () => (await call('GET', '/api/settlement', { cookie })).data;
      const { settlement, orderChest } = await osada();
      const { order } = settlement.board.slots[0];
      const swap = (body) => call('POST', '/api/settlement/swap', { cookie, body });
      if (!on) {
        assert.equal(order.swaps, undefined);
        assert.equal((await swap({ orderId: order.id, choice: 'x' })).data.error.code, 'no_swap');
        return;
      }
      assert.ok(settlement.board.slots.every((slot) => slot.order.swaps.length === 3) && !settlement.board.weekly.swaps);
      const [, chosen] = order.swaps;
      assert.ok(chosen.gold > 0 && chosen.goods.length === order.goods.length && chosen.goods.every((good) => good.label && good.have >= 0) && chosen.who);
      assert.ok(orderChest[chosen.id] !== undefined || orderChest[order.id] === undefined, 'the Skrzynia Konta counted for what is offered too');
      const wrong = await swap({ orderId: order.id, choice: `${chosen.id}0` });
      assert.deepEqual([wrong.status, wrong.data.error.code], [409, 'no_swap']);
      const answer = await swap({ orderId: order.id, choice: chosen.id });
      assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 200));
      const now = answer.data.settlement.board.slots[0].order;
      assert.deepEqual([now.id, now.expiresAt, now.gold, now.goods, now.swaps], [order.id, order.expiresAt, chosen.gold, chosen.goods, undefined]);
      assert.deepEqual((await osada()).settlement.board.slots[0].order.goods, chosen.goods);
      // Once, and nothing of the others changed.
      assert.equal((await swap({ orderId: order.id, choice: order.swaps[0].id })).status, 409);
      assert.equal((await swap({ orderId: 'weekly', choice: chosen.id })).status, 409);
      const { slots } = answer.data.settlement.board;
      assert.deepEqual(slots.slice(1).map((slot) => slot.order.goods), settlement.board.slots.slice(1).map((slot) => slot.order.goods));
      // Two taps at once change it once.
      const two = await Promise.all(slots[1].order.swaps.slice(0, 2).map((one) => swap({ orderId: slots[1].order.id, choice: one.id })));
      assert.deepEqual(two.map(({ status }) => status).sort(), [200, 409]);
    });

    test('the Tablica with the merchants’ and the joints’ privileges', async () => {
      await learned(60);
      await take('fourth-order', 'second-weekly', 'generous-client', 'order-parts', 'smaller-orders', 'weekly-gem');
      await set("herbs = ?, pantry = ?", JSON.stringify(Object.fromEntries(content.herbs.map((herb) => [herb.id, 9999]))), '{}');
      const hung = (await call('GET', '/api/settlement', { cookie })).data.settlement.board;
      assert.equal(hung.slots.length, on ? 4 : 3);
      assert.equal(Boolean(hung.weeklyMore), on);
      if (!on) return;
      await herbsOnly();
      const { settlement } = (await call('GET', '/api/settlement', { cookie })).data;
      let seen = { gold: 0, twice: 0 };
      for (const order of [...settlement.board.slots.map((slot) => slot.order), settlement.board.weekly, settlement.board.weeklyMore]) {
        assert.equal(order.kind, 'herb');
        assert.equal(order.systemPoints > 0, order.id === 'weekly' || Boolean(order.special));
        const before = await row();
        const answer = await call('POST', '/api/settlement/deliver', { cookie, body: { orderId: order.id } });
        assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 200));
        const { delivered } = answer.data;
        const after = await row();
        const sum = (stored) => Object.values(JSON.parse(stored ?? '{}')).reduce((all, one) => all + one, 0);
        assert.equal(after.gold - before.gold, delivered.gold);
        assert.equal(delivered.gold, order.gold * (delivered.generous ? 2 : 1));
        assert.equal(sum(after.parts) - sum(before.parts), 3);
        assert.equal(sum(after.minerals) - sum(before.minerals), order.weekly ? 1 : 0);
        assert.equal(Boolean(delivered.gem), Boolean(order.weekly));
        assert.equal(delivered.parts.reduce((all, one) => all + one.count, 0), 3);
        seen = { gold: seen.gold + 1, twice: seen.twice + (delivered.generous ? 1 : 0) };
      }
      assert.equal(seen.gold, 6);
      const later = (await call('GET', '/api/settlement', { cookie })).data.settlement.board;
      assert.deepEqual([later.weekly, later.weeklyMore, later.slots.every((slot) => slot.readyAt)], [null, null, true]);
    });

    test('Wybrany region: today’s posters change only while they are untouched', async () => {
      await set('level = 120, class_level = 120');
      await take('own-posters');
      const wanted = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement.wanted;
      const usual = await wanted();
      const choose = (place) => call('POST', '/api/settlement/wanted/place', { cookie, body: { place } });
      if (!on) {
        assert.equal(usual.choice, null);
        return assert.equal((await choose('highest')).status, 404);
      }
      const { places } = usual.choice;
      assert.deepEqual([usual.choice.chosen, usual.choice.place, usual.choice.now], [null, null, true]);
      assert.equal((await choose('no-such')).status, 400);
      // The highest place, the one under the Znak dnia, any other and back to the sołtys's.
      for (const [choice, place] of [['highest', places[0]], ['sign', null], [places[4], places[4]]]) {
        assert.equal((await choose(choice)).status, 200);
        const mine = await wanted();
        assert.deepEqual([mine.choice.chosen, mine.choice.now], [choice, true]);
        if (place) assert.equal(mine.choice.place, place);
        else assert.ok(places.includes(mine.choice.place));
        assert.ok(mine.posters.every((poster) => poster.areaId === (poster.harsh ? places[0] : mine.choice.place)), choice);
      }
      assert.equal((await choose(null)).status, 200);
      assert.deepEqual((await wanted()).posters, usual.posters);
      assert.equal((await choose('highest')).status, 200);
      const mine = await wanted();
      assert.equal((await call('POST', '/api/settlement/wanted', { cookie, body: { posterId: mine.posters[0].id } })).status, 200);
      // One in hand: another place from tomorrow on.
      assert.equal((await choose(places[4])).status, 200);
      const kept = await wanted();
      assert.deepEqual([kept.choice.chosen, kept.choice.now, kept.posters.map((poster) => poster.id)], [places[4], false, mine.posters.map((poster) => poster.id)]);
    });

    test('Ślad elity: the day’s place is marked and works without the mug, once', async () => {
      await take('elite-mark');
      const { oak, level } = await character();
      assert.equal(level, 60);
      if (!on) return assert.equal(oak, null);
      assert.ok(content.areasById[oak.mark]);
      const options = async () => JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
      assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: oak.mark, minutes: 60 } })).status, 201);
      assert.equal((await options()).rumor, content.settlement.tavern.rumor.factor);
      await skip();
      const claimed = (await call('POST', '/api/hunts/claim', { cookie })).data;
      assert.equal(claimed.character.oak.mark, null);
      // The Karczma still tells it over a mug, used up as it is.
      assert.equal((await call('POST', '/api/settlement/tavern', { cookie })).status, 200);
      assert.equal((await character()).oak.mark, null);
    });

    test('Gruba zwierzyna: the Strażnica counts it in the chance of an elite', async () => {
      await fortress();
      await build('watchtower', 1);
      // All met, or an easy place's first elite would come as often either way (rareCatchUp).
      await set('met = ?', JSON.stringify(Object.keys(content.monstersById)));
      const chance = async () => (await call('GET', '/api/hunts/options?area=windfalls-edge', { cookie })).data.areas[0].chances[60].elite;
      const before = await chance();
      await take('big-game');
      assert.equal((await chance()) > before, on);
    });

    test('Drugi trop: the exploration keeps both creatures, and "Wyrusz ponownie" with them', async () => {
      await fortress();
      await build('watchtower', 3);
      await take('second-trail');
      const [one, two] = [...new Set(content.areasById['windfalls-edge'].encounters.flatMap((encounter) => encounter.monsters))];
      const answer = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 60, scout: one, scoutAlso: two } });
      assert.equal(answer.status, 201, JSON.stringify(answer.data).slice(0, 200));
      const { scouted } = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
      assert.deepEqual([scouted.id, scouted.also], [one, on ? two : undefined]);
      await skip();
      const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
      assert.deepEqual([report.again.scout, report.again.scoutAlso], [one, on ? two : undefined]);
    });

    test('Do skutku: an offer without a buyer goes on by itself, one with a bid ends', async () => {
      await take('relist');
      const [one, two] = await give({}, {});
      for (const itemId of [one, two]) {
        const listed = await call('POST', '/api/market/list', { cookie, body: { kind: 'item', itemId, startPrice: 100, buyNow: null, hours: 5, keep: true } });
        assert.equal(listed.status, 200, JSON.stringify(listed.data).slice(0, 200));
      }
      const offers = async () => (await (await db()).prepare('SELECT * FROM market_offers ORDER BY id').all()).results;
      const [first, second] = await offers();
      assert.equal(first.keep_hours, on ? 5 : 0);
      await (await db()).prepare('UPDATE market_offers SET ends_at = ends_at - 40000000').run();
      await (await db()).prepare('UPDATE market_offers SET bidder_id = seller_id, bid = 100 WHERE id = ?').bind(second.id).run();
      assert.equal((await call('GET', '/api/market', { cookie })).status, 200);
      const [after, sold] = await offers();
      assert.deepEqual([after.state, sold.state], [on ? 'open' : 'expired', 'sold']);
      if (on) assert.deepEqual([(after.ends_at - first.ends_at) % 3600000 !== 0, after.ends_at > Date.now(), after.ends_at <= Date.now() + 5 * 3600000 + 1000], [true, true, true]);
      const mine = (await call('GET', '/api/market/screen?at=mine', { cookie })).data.screen;
      if (on) assert.deepEqual([mine.numbers.keep, mine.offers[0].keep], [true, true]);
      else assert.equal(mine.numbers.keep, undefined);
    });

    test('Części z elit reach the character with the report, and Gruba zwierzyna brings the elites more often', async () => {
      await take('elite-parts', 'big-game');
      let elites = 0;
      for (let i = 0; i < 12 && elites === 0; i += 1) {
        await set('hp = 99999, hp_at = 0');
        const before = JSON.parse((await row()).parts ?? '{}');
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240, seekRare: true } })).status, 201);
        assert.equal(JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options).rareMore, on ? power['big-game'] : undefined);
        await skip();
        const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
        if (report.result !== 'success') continue;
        elites = report.fights.filter((fight) => fight.elite && fight.won).length;
        const after = JSON.parse((await row()).parts ?? '{}');
        const more = Object.keys(after).reduce((sum, id) => sum + after[id] - (before[id] ?? 0), 0);
        assert.equal(more, on ? 3 * elites : 0);
        assert.equal(report.system.some((line) => line.startsWith('Części z elit: ')), on && elites > 0);
      }
      assert.ok(elites > 0, 'no elite met');
      // With the standing of the Bractwo Łowców it adds up, and an exploration that avoids them has neither.
      const stored = JSON.parse((await row()).settlement ?? '{}');
      await set('hp = 99999, hp_at = 0, settlement = ?', JSON.stringify({ ...stored, reputation: { hunters: 1400 }, rewarded: { hunters: 4 } }));
      const setOut = async (more) => {
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 60, ...more } })).status, 201);
        const { rareMore } = JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);
        await call('POST', '/api/hunts/cancel', { cookie });
        return rareMore;
      };
      const standing = content.settlement.brotherhoodPerks.rareOdds.byStanding.at(-1);
      assert.ok(Math.abs((await setOut({})) - (standing + (on ? power['big-game'] : 0))) < 1e-9);
      assert.equal(await setOut({ avoidRare: true }), undefined);
    });

    test('Ocalone łupy: a quarter of what a lost exploration brought stays', async () => {
      await take('saved-loot');
      // What the page says of a defeat before setting out.
      assert.equal((await character()).oak?.kept ?? null, on ? true : null);
      const { classLevel, id: areaId } = content.areas.map((area) => ({ id: area.id, classLevel: e.areaUnlockLevel(area, content) })).filter((area) => area.classLevel <= 60).sort((a, b) => b.classLevel - a.classLevel)[0];
      assert.ok(classLevel > 40);
      // One lost with something brought, one in three (of 20 none was, once on
      // 26.12.2026): a faint in the first fight mostly leaves nothing to keep.
      let lost = null;
      for (let i = 0; i < 60 && !lost; i += 1) {
        await set(`hp = 60, hp_at = ${Date.now()}, points = '{}'`);
        const out = await call('POST', '/api/hunts', { cookie, body: { areaId, minutes: 240 } });
        assert.equal(out.status, 201, JSON.stringify(out.data).slice(0, 200));
        await skip();
        const before = await row();
        const { report } = (await call('POST', '/api/hunts/claim', { cookie })).data;
        const gold = (await row()).gold - before.gold;
        if (report.result !== 'success' && (!on || gold > 0)) lost = { gold, kept: Boolean(report.summary.kept) };
      }
      assert.deepEqual([Boolean(lost), lost?.kept, lost?.gold > 0], [true, on, on]);
    });

    test('Drugi egzemplarz: an item of the Warsztat in two pieces', async () => {
      await set("professions = ?, parts = ?, resources = ?, patterns = ?", JSON.stringify({ crafting: { level: 60, xp: 0 } }), JSON.stringify({ scraps: 200 }), JSON.stringify({ wood: 9999, stone: 9999, 'iron-ore': 9999 }), '["broadsword"]');
      await take('second-copy');
      assert.equal((await call('POST', '/api/professions/craft', { cookie, body: { baseId: 'broadsword', rarity: 'common', count: 1 } })).status, 201);
      const lucky = Array.from({ length: 200 }, (_, index) => `t${index}`).find((seed) => e.withTwins([{ made: true, item: {} }], power['second-copy'], seed).twins.length === 1);
      await (await db()).prepare('UPDATE activities SET seed = ?').bind(lucky).run();
      await skip(6000);
      const claimed = await call('POST', '/api/hunts/claim', { cookie });
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 200));
      const made = (await (await db()).prepare('SELECT (SELECT COUNT(*) FROM items WHERE slot IS NULL) + (SELECT COUNT(*) FROM storage_items) AS made').first()).made;
      if (on) assert.ok(made > 0 && made % 2 === 0, `made ${made}`);
      else assert.ok(made <= 1, `made ${made}`);
    });

    test('Rzadki towar: the wandering trader has one more item', async () => {
      await take('legendary-goods');
      const day = e.wandererDay(Date.now(), content);
      const goods = (await call('GET', '/api/market', { cookie, now: day.startsAt + 3600000 })).data.market.wanderer.goods;
      assert.equal(goods.length, content.settlement.market.wanderer.items + (on ? 1 : 0));
      if (on) assert.ok(['legendary', 'mythic'].includes(goods.at(-1).item?.rarity ?? goods.at(-1).rarity));
    });
  });
}

// On the glade (BROTHERHOODS) the privileges are those taken there, kept with it, and the creatures leave their trophies.
describe("the privileges of the glade's own oak", () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', FORTRESS: 'on', BROTHERHOODS: 'on' });
  test('Szóste polowanie and Pewne trofeum, taken there', async () => {
    const { cookie } = await signUp('dab');
    await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
    const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();
    await run(`UPDATE characters SET level = 60, class_level = 60, tutorial = NULL, gold = 100000, hp = 99999, points = '{"strength":200,"vitality":200}'`);
    const count = async () => (await call('GET', '/api/character', { cookie })).data.character.quickHunts.count;
    assert.equal(await count(), 5);
    await run('INSERT INTO brotherhood_places (character_id, state) VALUES (?, ?)', (await row()).id, JSON.stringify({ leaves: ['sixth-hunt', 'sure-trophy'], feasts: {} }));
    assert.equal(await count(), 6);
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240 } })).status, 201);
    await run('UPDATE activities SET started_at = started_at - 36000000, ends_at = ends_at - 36000000');
    assert.equal((await call('POST', '/api/hunts/claim', { cookie })).data.report.result, 'success');
    assert.ok(Object.keys(JSON.parse((await row()).discovered ?? '{}')).some((key) => key.startsWith('wins:')));
  });
});
