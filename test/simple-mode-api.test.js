// The simplified mode through the API (1690 A, 1692 B, 1693 A, 1698 A;
// DECISIONS.md, „Tryb uproszczony”): switched in Ustawienia and kept with
// the character, its free points out by the class at once, the verdicts on
// the bag by the Moc alone, and the Moc of an item of the Targowisko, the
// Przechowalnia and the Skrzynia Gildii.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem, questPeriod } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const item = (baseId, level, rarityId, seed) => generateItem({ baseId, level, rarityId }, createRng(seed), content);
const sum = (points) => Object.values(points).reduce((total, value) => total + value, 0);
const withoutPower = ({ power, ...combat }) => combat;

describe('the simplified mode', () => {
  // The Osada for the Targowisko.
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  const cookies = {};
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const character = async (who = 'prosta') => (await call('GET', '/api/character', { cookie: cookies[who] })).data.character;
  const simple = (on, who = 'prosta') => call('POST', '/api/character/simple', { cookie: cookies[who], body: { on } });
  const stored = (name = 'Prosta') => first('SELECT points, prefs FROM characters WHERE name = ?', name);
  // An item in the character's bag, or worn in `slot`; its id.
  const give = async (data, { name = 'Prosta', slot = null } = {}) =>
    (await run('INSERT INTO items (character_id, slot, data, created_at) VALUES ((SELECT id FROM characters WHERE name = ?), ?, ?, 0)', name, slot, JSON.stringify(data))).meta.last_row_id;

  async function player(who, name) {
    ({ cookie: cookies[who] } = await signUp(who));
    await call('POST', '/api/character', { cookie: cookies[who], body: { name, classId: 'warrior', appearance: 'female' } });
    await run('UPDATE characters SET level = 30, class_level = 25, gold = 5000 WHERE name = ?', name);
  }

  beforeEach(async () => {
    await player('prosta', 'Prosta');
  });

  test('off for a new character; switched on, its free points go out by the class and the switch is kept with it (1692 B, 1693 A)', async () => {
    const before = await character();
    assert.equal(before.simpleMode, false);
    assert.equal(before.combat.power, undefined);
    assert.ok(before.freePoints > 0);
    const on = await simple(true);
    assert.equal(on.status, 200, JSON.stringify(on.data));
    assert.equal(on.data.character.simpleMode, true);
    assert.equal(on.data.character.freePoints, 0);
    assert.ok(on.data.character.combat.power > 0);
    const row = await stored();
    assert.deepEqual(JSON.parse(row.prefs), { simple: true });
    // As "Rozdaj według klasy": only the attributes the class develops.
    const points = JSON.parse(row.points);
    assert.equal(sum(points), before.freePoints);
    assert.equal(points.intellect ?? 0, 0);
    assert.ok(points.strength > 0);
    // Kept: the next answer says so too.
    assert.equal((await character()).simpleMode, true);
  });

  test('the points of levels gained while it is on go out at once, and switched off they stay where they went', async () => {
    await simple(true);
    const kept = JSON.parse((await stored()).points);
    await run("UPDATE characters SET level = 40 WHERE name = 'Prosta'");
    const on = await character();
    assert.equal(on.freePoints, 0);
    // Out in every answer, but kept with the character only at the switch.
    assert.deepEqual(JSON.parse((await stored()).points), kept);
    const off = await simple(false);
    assert.equal(off.status, 200, JSON.stringify(off.data));
    assert.equal(off.data.character.simpleMode, false);
    assert.equal(off.data.character.freePoints, 0);
    assert.ok(sum(JSON.parse((await stored()).points)) > sum(kept));
    assert.deepEqual(JSON.parse((await stored()).prefs), { simple: false });
    // Just as strong after it.
    assert.deepEqual(withoutPower(off.data.character.combat), withoutPower(on.combat));
  });

  test('switched on with free points while out exploring: not until it is back; a wrong switch is refused', async () => {
    assert.equal((await call('POST', '/api/hunts', { cookie: cookies.prosta, body: { areaId: 'windfalls-edge', minutes: 5 } })).status, 201);
    const busy = await simple(true);
    assert.equal(busy.status, 409, JSON.stringify(busy.data));
    assert.equal((await character()).simpleMode, false);
    assert.equal((await simple('tak')).status, 400);
  });

  test('in the bag, the verdicts go by the Moc alone, never "coś za coś", and each item says what it gives (1690 A)', async () => {
    await give(item('sword', 25, 'common', 'worn-sword'), { slot: 'weapon' });
    await give(item('chainmail', 25, 'common', 'worn-mail'), { slot: 'chest' });
    for (const [index, baseId] of ['sword', 'sword', 'chainmail', 'helmet', 'boots', 'shield', 'ring', 'amulet'].entries()) {
      await give({ ...item(baseId, 18 + index * 2, index % 2 ? 'rare' : 'epic', `bag-${index}`), affixes: [{ id: 'crystal', kind: 'suffix', stat: 'intellect', value: 20 }] });
    }
    await simple(true);
    const view = await character();
    const judged = view.bag.filter((one) => one.power);
    assert.ok(judged.length >= 6);
    for (const one of judged) {
      assert.ok(['better', 'worse', 'same'].includes(one.verdict), one.base);
      assert.equal(one.verdict, one.power.change > 0 ? 'better' : one.power.change < 0 ? 'worse' : 'same');
    }
    // What it wears: its own Moc; an empty slot: nothing.
    assert.ok(view.equipment.weapon.power.item > 0);
    assert.equal(view.equipment.feet, null);
    // An empty slot's item: its own Moc is all the change.
    const boots = judged.find((one) => one.base === 'boots');
    assert.equal(boots.power.item, boots.power.change);
    // Off: the verdicts as before, without the Moc.
    await simple(false);
    assert.ok((await character()).bag.every((one) => !one.power));
  });

  test("an offer of the Targowisko: the item's Moc for the character, and gone once it is gone", async () => {
    await player('kramarka', 'Kramarka');
    await give(item('sword', 25, 'common', 'worn-sword'), { slot: 'weapon' });
    const id = await give(item('sword', 28, 'epic', 'offer-sword'), { name: 'Kramarka' });
    const listed = await call('POST', '/api/market/list', { cookie: cookies.kramarka, body: { kind: 'item', itemId: id, startPrice: 1000 } });
    assert.equal(listed.status, 200, JSON.stringify(listed.data));
    const { id: offerId } = await first("SELECT id FROM market_offers WHERE kind = 'item'");
    const answer = await call('GET', `/api/market/power?offerId=${offerId}`, { cookie: cookies.prosta });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    const { power, companions } = answer.data;
    assert.deepEqual(companions, {});
    assert.ok(power.worn > 0);
    assert.equal(power.change, power.item - power.worn);
    assert.equal(power.change > 0, true);
    assert.equal((await call('GET', `/api/market/power?offerId=${offerId + 99}`, { cookie: cookies.prosta })).status, 404);
  });

  test("a good of the Wędrowny handlarz: its Moc for the character, and none for one he does not have", async () => {
    await give(item('sword', 25, 'common', 'worn-sword'), { slot: 'weapon' });
    // Called for today, as "Testuj Osadę" calls him.
    await run('UPDATE characters SET settlement = ? WHERE name = ?', JSON.stringify({ market: { wandererCalled: questPeriod('daily', Date.now(), content).key } }), 'Prosta');
    const market = (await call('GET', '/api/market', { cookie: cookies.prosta })).data.market;
    const good = market.wanderer.goods?.find((one) => one.item.slot === 'weapon') ?? market.wanderer.goods?.[0];
    assert.ok(good, 'the wanderer has goods today');
    const answer = await call('GET', `/api/market/power?wanderer=${encodeURIComponent(good.id)}`, { cookie: cookies.prosta });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    const { power } = answer.data;
    assert.ok(power.item > 0);
    assert.equal(power.change, power.item - (power.worn ?? 0));
    assert.equal((await call('GET', '/api/market/power?wanderer=nope', { cookie: cookies.prosta })).status, 404);
  });

  test('an item of the Przechowalnia: its Moc, and gone once it is gone', async () => {
    const stash = await run("INSERT INTO storage_items (character_id, data, created_at) SELECT id, ?, 0 FROM characters WHERE name = 'Prosta'", JSON.stringify(item('helmet', 25, 'rare', 'stored-helmet')));
    const id = stash.meta.last_row_id;
    const answer = await call('GET', `/api/professions/storage/power?id=${id}`, { cookie: cookies.prosta });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    // Nothing on its head: the helmet's own Moc is all the change.
    assert.equal(answer.data.power.worn, null);
    assert.equal(answer.data.power.item, answer.data.power.change);
    assert.ok(answer.data.power.change > 0);
    assert.equal((await call('GET', `/api/professions/storage/power?id=${id + 1}`, { cookie: cookies.prosta })).status, 404);
  });

  test("an item of the Skrzynia Gildii: its Moc for a member; the guild's goods and another guild's item have none", async () => {
    assert.equal((await call('POST', '/api/guild/found', { cookie: cookies.prosta, body: { name: 'Prości Ludzie', tag: 'PL' } })).status, 200);
    const { id: guild } = await first("SELECT id FROM guilds WHERE tag = 'PL'");
    const put = await run("INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, put_at) VALUES (?, ?, 1, NULL, 'Dawny', 1)", guild, JSON.stringify(item('amulet', 25, 'rare', 'chest-amulet')));
    const answer = await call('GET', `/api/guild/chest/power?id=${put.meta.last_row_id}`, { cookie: cookies.prosta });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.equal(answer.data.power.item, answer.data.power.change);
    assert.equal((await call('GET', `/api/guild/chest/power?id=${put.meta.last_row_id + 5}`, { cookie: cookies.prosta })).status, 404);
  });
});
