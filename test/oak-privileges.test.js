// What the privileges of the brotherhoods' oak (3369) do in the rest of the game (src/server/oak.js), each only for whoever has taken it and only
// with the Bractwa module. The names are synthetic.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const sword = (level, rarityId) => e.generateItem({ baseId: 'broadsword', level, rarityId }, e.createRng('sword'), content);
const power = Object.fromEntries(content.brotherhoodPlace.oak.leaves.map((leaf) => [leaf.id, leaf.power]));

describe('the oak’s privileges in the engine', () => {
  test('every privilege has a number, and the random parts and gems are of the game', () => {
    for (const { id, power: one } of content.brotherhoodPlace.oak.leaves) assert.ok(one > 0, id);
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
});

for (const on of [true, false]) {
  describe(`the oak's privileges over the API, ${on ? 'with' : 'without'} the Bractwa module`, () => {
    const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ...(on && { BROTHERHOODS: 'on' }) });
    let cookie;
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();
    const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
    const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
    // The privileges taken, whatever the oak's acorns.
    const take = async (...leaves) => (await db()).prepare('INSERT OR REPLACE INTO brotherhood_places (character_id, state) VALUES (?, ?)').bind((await row()).id, JSON.stringify({ leaves, feasts: {} })).run();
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

    test('Krótsza droga and Pełne juki: the day’s first exploration, given back when it is called back', async () => {
      await take('shortcut', 'full-bags');
      const setOut = async (minutes) => {
        const answer = await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes } });
        assert.equal(answer.status, 201, JSON.stringify(answer.data).slice(0, 200));
        const { started_at: from, ends_at: till, options } = await (await db()).prepare('SELECT * FROM activities').first();
        return { wait: (till - from) / 60000, options: JSON.parse(options), view: answer.data.character };
      };
      const cancel = () => call('POST', '/api/hunts/cancel', { cookie });
      assert.deepEqual((await character()).oak, on ? { shortcut: { minutes: 30, from: 240 }, bags: true, twice: false } : null);
      // Too short for the shorter way, which waits; the bags do not.
      const short = await setOut(60);
      assert.deepEqual([short.wait, short.options.bags, short.options.shortcut], [60, on ? 0.5 : undefined, undefined]);
      assert.deepEqual(short.view.oak, on ? { shortcut: { minutes: 30, from: 240 }, bags: false, twice: false } : null);
      assert.equal((await cancel()).status, 200);
      const long = await setOut(240);
      assert.deepEqual([long.wait, long.options.bags, long.options.shortcut], on ? [210, 0.5, 30] : [240, undefined, undefined]);
      if (on) assert.deepEqual(long.view.oak, { shortcut: null, bags: false, twice: false });
      assert.equal((await cancel()).status, 200);
      assert.deepEqual((await character()).oak, on ? { shortcut: { minutes: 30, from: 240 }, bags: true, twice: false } : null);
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
    const build = async (building, level) => (await db()).prepare('INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at) VALUES (?, ?, ?, 0, 0, 0)').bind((await row()).id, building, level).run();

    test('Zwrot za ulepszenia: the scrapper’s card and the sale tell the same', async () => {
      const [id] = await give({ upgrade: 4 });
      const priceNow = async () => (await character()).bag.find((item) => item.id === id).price;
      const half = await priceNow();
      await take('gold-back');
      const all = await priceNow();
      assert.equal(all > half, on);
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

    test('Części z elit and Pewne trofeum reach the character with the report', async () => {
      await take('elite-parts', 'sure-trophy');
      let elites = 0;
      for (let i = 0; i < 12 && elites === 0; i += 1) {
        await set('hp = 99999, hp_at = 0');
        const before = JSON.parse((await row()).parts ?? '{}');
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: 'windfalls-edge', minutes: 240, seekRare: true } })).status, 201);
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
      const wins = Object.keys(JSON.parse((await row()).discovered ?? '{}')).filter((key) => key.startsWith('wins:'));
      assert.equal(wins.length > 0, on);
    });
  });
}
