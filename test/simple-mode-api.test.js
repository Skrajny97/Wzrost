// The simplified mode through the API (1690 A, 1692 B, 1693 A, 1698 A;
// DECISIONS.md, „Tryb uproszczony”): switched in Ustawienia and kept with
// the character, its free points out by the class at once, the verdicts on
// the bag by the Moc alone, and the Moc of an item of the Targowisko, the
// Przechowalnia and the Skrzynia Gildii; then (#287) „Załóż najlepsze”, the
// Moc of the Kowadło's next upgrade and of the Zaklinaczka's new affixes.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem, questPeriod, reforgeCost } from '../src/engine/index.js';
import { companionPowers } from '../src/engine/companions.js';
import { companionsOf, realisticPlan } from '../tools/difficulty-sim.mjs';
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

  test('"Bez ulepszeń i kamieni": the Moc of two items without what was put into them, beside what putting one on at once does', async () => {
    await give({ ...item('sword', 25, 'common', 'worn-sword'), upgrade: 9 }, { slot: 'weapon' });
    const id = await give(item('sword', 27, 'epic', 'new-sword'));
    const asked = async () => (await call('GET', `/api/items/${id}/preview?upgrades=off`, { cookie: cookies.prosta })).data;
    const plain = await asked();
    assert.equal(plain.power, undefined, 'only in the simplified mode');
    // The bag says both at once, for the arrows on its tiles (the author, 1.01.2027: „niby moc
    // przedmiotu do góry a się okazuje ze nie do końca wedlug strzałek”).
    const mail = await give(item('chainmail', 20, 'common', 'plain-mail'));
    const inBag = async (one = id) => (await character()).bag.find((each) => each.id === one);
    const before = await inBag();
    assert.deepEqual([before.verdict !== 'better', before.bare], [true, { verdict: plain.verdict }]);
    assert.equal((await inBag(mail)).bare, undefined, 'nothing worn there');
    await simple(true);
    const now = await inBag();
    const own = now.power;
    const { power, verdict, lines } = await asked();
    assert.deepEqual([now.verdict, now.bare], ['worse', { verdict: 'better', power: { item: power.item, change: power.change } }]);
    // Worse at once, as the worn one has its +9, and better by itself.
    assert.ok(own.change < 0, `${own.change}`);
    assert.ok(power.change > 0, `${power.change}`);
    assert.equal(power.change, power.item - power.worn);
    assert.equal(power.item, own.item, 'nothing was put into the new one');
    assert.ok(lines.worn.length > 0 && verdict !== 'worse');
    // The same in the Przechowalnia, whose items are asked for at once with and without it; an item
    // for an empty place has nothing to be set beside.
    const stored = async (data) => {
      const { meta } = await run("INSERT INTO storage_items (character_id, data, created_at) SELECT id, ?, 0 FROM characters WHERE name = 'Prosta'", JSON.stringify(data));
      return (await call('GET', `/api/professions/storage/power?id=${meta.last_row_id}`, { cookie: cookies.prosta })).data;
    };
    const both = await stored(item('sword', 27, 'epic', 'new-sword'));
    assert.deepEqual([both.power.item, both.power.change], [own.item, own.change]);
    assert.deepEqual([both.bare.power.item, both.bare.power.worn, both.bare.power.change], [power.item, power.worn, power.change]);
    assert.equal((await stored({ ...item('helmet', 25, 'rare', 'stored-helmet'), upgrade: 3 })).bare, undefined);
    // Nothing put into either: one answer is enough.
    await run("UPDATE items SET data = json_set(data, '$.upgrade', 0) WHERE slot = 'weapon'");
    assert.equal((await stored(item('sword', 27, 'epic', 'new-sword'))).bare, undefined);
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

  test('„Załóż najlepsze” puts on at once what raises the Moc most, the picks the sheet showed only, in the simplified mode only (#287)', async () => {
    await give(item('sword', 20, 'common', 'best-worn-sword'), { slot: 'weapon' });
    const sword = await give(item('sword', 28, 'epic', 'best-new-sword'));
    const helmet = await give(item('helmet', 28, 'epic', 'best-helmet'));
    // One it cannot wear yet, far above its level.
    await give(item('helmet', 200, 'epic', 'best-far-helmet'));
    assert.equal((await call('GET', '/api/items/best', { cookie: cookies.prosta })).status, 403);
    await simple(true);
    const plan = await call('GET', '/api/items/best', { cookie: cookies.prosta });
    assert.equal(plan.status, 200, JSON.stringify(plan.data));
    const { picks, before, after } = plan.data;
    // The weapon first; each pick's share adds up to the rise.
    assert.deepEqual(
      picks.map((pick) => [pick.slot, pick.id]),
      [
        ['weapon', sword],
        ['head', helmet],
      ],
    );
    assert.notEqual(picks[0].off, null);
    assert.equal(picks[1].off, null);
    assert.equal(picks.reduce((sum, pick) => sum + pick.change, 0), after - before);
    assert.ok(after > before);
    // Other ids than the picks: nothing goes on.
    const wrong = await call('POST', '/api/items/best', { cookie: cookies.prosta, body: { ids: [sword] } });
    assert.equal(wrong.status, 409);
    assert.equal(wrong.data.error.code, 'picks_changed');
    assert.equal((await character()).equipment.head, null);
    const done = await call('POST', '/api/items/best', { cookie: cookies.prosta, body: { ids: picks.map((pick) => pick.id) } });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    const after2 = done.data.character;
    assert.equal(after2.equipment.weapon.id, sword);
    assert.equal(after2.equipment.head.id, helmet);
    assert.equal(after2.combat.power, after);
    // The old sword back in the bag, and nothing better left.
    assert.ok(after2.bag.some((one) => one.base === 'sword' && one.verdict === 'worse'));
    assert.deepEqual((await call('GET', '/api/items/best', { cookie: cookies.prosta })).data.picks, []);
    assert.equal((await call('POST', '/api/items/best', { cookie: cookies.prosta, body: { ids: [] } })).status, 409);
  });

  test('„Załóż najlepsze” for a companion: what raises its Moc most goes on at once, what it wore back to the bag (#287)', async () => {
    const { id } = await first("SELECT id FROM characters WHERE name = 'Prosta'");
    await run("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'quarters', 1, 0, 0)", id);
    await run("UPDATE characters SET gold = 100000 WHERE name = 'Prosta'");
    const settlement = async () => (await call('GET', '/api/settlement', { cookie: cookies.prosta })).data.settlement;
    const [candidate] = (await settlement()).companions.candidates;
    // The Karczma's candidates have their Moc in the simplified mode only.
    assert.equal(candidate.power, undefined);
    assert.equal((await call('POST', '/api/settlement/hire', { cookie: cookies.prosta, body: { candidateId: candidate.id } })).status, 200);
    const cls = content.classesById[candidate.classId];
    const weaponBase = content.bases.find((base) => (base.family ?? base.id) === cls.weapons.at(-1) && !(base.classLevel > 25));
    const weapon = await give(item(weaponBase.id, 30, 'epic', 'companion-best-weapon'));
    const boots = await give(item('boots', 25, 'rare', 'companion-best-boots'));
    // Kept for the character: another class's weapon the companion cannot use.
    const other = content.bases.find((base) => base.slot === 'weapon' && !cls.weapons.includes(base.family ?? base.id));
    await give(item(other.id, 25, 'epic', 'companion-best-other'));
    const plan = () => call('GET', `/api/settlement/best?companionId=${encodeURIComponent(candidate.id)}`, { cookie: cookies.prosta });
    assert.equal((await plan()).status, 403);
    await simple(true);
    const { hired: [hired], candidates } = (await settlement()).companions;
    assert.ok(candidates.length > 0 && candidates.every((one) => Number.isInteger(one.power) && one.power > 0), JSON.stringify(candidates.map((one) => one.power)));
    const ownWeapon = hired.wear.find((place) => place.slot === 'weapon').item;
    const bootsName = (await character()).bag.find((one) => one.id === boots).name;
    const shown = await plan();
    assert.equal(shown.status, 200, JSON.stringify(shown.data));
    const { picks, before, after } = shown.data;
    assert.equal(before, hired.power.now);
    // The weapon first; each pick's share adds up to the rise.
    assert.deepEqual(
      picks.map((pick) => [pick.slot, pick.id]),
      [
        ['weapon', weapon],
        ['feet', boots],
      ],
    );
    assert.equal(picks.reduce((sum, pick) => sum + pick.change, 0), after - before);
    assert.ok(after > before);
    const wrong = await call('POST', '/api/settlement/best', { cookie: cookies.prosta, body: { companionId: candidate.id, ids: [weapon] } });
    assert.equal(wrong.status, 409);
    assert.equal(wrong.data.error.code, 'picks_changed');
    const done = await call('POST', '/api/settlement/best', { cookie: cookies.prosta, body: { companionId: candidate.id, ids: picks.map((pick) => pick.id) } });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    const dressed = done.data.settlement.companions.hired[0];
    assert.equal(dressed.power.now, after);
    assert.equal(dressed.wear.find((place) => place.slot === 'feet').item.name, bootsName);
    // Its own weapon back in the bag, the bag's two gone from it, the other
    // class's weapon still there; nothing better left.
    const { bag } = done.data.character;
    assert.ok(bag.some((one) => one.name === ownWeapon.name));
    assert.ok(!bag.some((one) => one.id === weapon || one.id === boots));
    assert.equal(bag.filter((one) => one.slot === 'weapon').length, 2);
    assert.deepEqual((await plan()).data.picks, []);
    const none = await call('POST', '/api/settlement/best', { cookie: cookies.prosta, body: { companionId: candidate.id, ids: [] } });
    assert.equal(none.status, 409);
    assert.equal(none.data.error.code, 'nothing_better');
  });

  test('at the Oprawianie, what each gem would make of the Moc: the character\'s for what it wears, the item\'s own for the bag (#287)', async () => {
    const sword = await give(item('sword', 25, 'rare', 'set-sword'), { slot: 'weapon' });
    const helmet = await give(item('helmet', 25, 'rare', 'set-helmet'));
    const ask = (query) => call('GET', `/api/professions/jewel/power?${query}`, { cookie: cookies.prosta });
    assert.equal((await ask(`itemId=${sword}`)).status, 403);
    await simple(true);
    const view = await character();
    const worn = await ask(`itemId=${sword}`);
    assert.equal(worn.status, 200, JSON.stringify(worn.data));
    assert.equal(worn.data.who, 'character');
    assert.equal(worn.data.now, view.combat.power);
    const gems = content.minerals.filter((mineral) => mineral.kind === 'gem');
    assert.deepEqual(Object.keys(worn.data.gems).sort(), gems.map((gem) => gem.id).sort());
    // A gem raises every number of the item: the Moc grows, the more the
    // stronger the gem.
    const [weakest, strongest] = [gems.reduce((a, b) => (a.setBonus <= b.setBonus ? a : b)), gems.reduce((a, b) => (a.setBonus >= b.setBonus ? a : b))];
    assert.ok(worn.data.gems[weakest.id] > worn.data.now, JSON.stringify(worn.data));
    assert.ok(worn.data.gems[strongest.id] > worn.data.gems[weakest.id]);
    const bag = await ask(`itemId=${helmet}`);
    assert.equal(bag.data.who, 'item');
    assert.equal(bag.data.now, view.bag.find((one) => one.id === helmet).power.item);
    assert.ok(bag.data.gems[strongest.id] > bag.data.now);
    assert.equal((await ask(`itemId=${helmet + 99}`)).status, 404);
  });

  test("on the Kowadło, the Moc an item's next upgrade gives it, in the simplified mode only (#287)", async () => {
    const { id } = await first("SELECT id FROM characters WHERE name = 'Prosta'");
    await run("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, 'anvil', 2, 0, 1)", id);
    await give(item('sword', 25, 'rare', 'anvil-sword'), { slot: 'weapon' });
    await give(item('helmet', 25, 'rare', 'anvil-helmet'));
    assert.ok((await character()).equipment.weapon.anvil.next);
    assert.equal((await character()).equipment.weapon.anvil.next.power, undefined);
    await simple(true);
    const view = await character();
    const { power } = view.equipment.weapon.anvil.next;
    assert.ok(power.change > 0, JSON.stringify(power));
    assert.equal(power.item - power.change, view.equipment.weapon.power.item);
    const helmet = view.bag.find((one) => one.base === 'helmet');
    assert.ok(helmet.anvil.next.power.change >= 0, JSON.stringify(helmet.anvil.next.power));
    assert.equal(helmet.anvil.next.power.item - helmet.anvil.next.power.change, helmet.power.item);
  });

  test("at the Zaklinaczka, each new affix to choose says how it changes the item's Moc (#287)", async () => {
    await run("UPDATE characters SET tutorial = NULL, met = '[\"wolf\"]', gold = 100000 WHERE name = 'Prosta'");
    const sword = item('sword', 20, 'rare', 'reforge-sword');
    const itemId = await give(sword);
    const trusted = content.settlement.standings.find((standing) => standing.id === 'trusted').points;
    const cost = reforgeCost(sword, 0, content);
    await run(
      'UPDATE characters SET settlement = ?, materials = ? WHERE name = ?',
      JSON.stringify({ relations: { [content.settlement.reforge.resident]: trusted } }),
      JSON.stringify({ [`wolf-pelt:${cost.materials.rarity}`]: cost.materials.count * 2 }),
      'Prosta',
    );
    await simple(true);
    const own = async () => (await character()).bag.find((one) => one.id === itemId).power.item;
    const before = await own();
    const reforged = await call('POST', '/api/settlement/reforge', { cookie: cookies.prosta, body: { itemId, affix: 0 } });
    assert.equal(reforged.status, 200, JSON.stringify(reforged.data));
    const { options, powers } = reforged.data.pending;
    assert.equal(powers.length, options.length);
    assert.ok(powers.every(Number.isInteger), JSON.stringify(powers));
    // Chosen, the item's Moc is as the number said.
    const chosen = options.length - 1;
    assert.equal((await call('POST', '/api/settlement/reforge/choose', { cookie: cookies.prosta, body: { option: chosen } })).status, 200);
    assert.equal(await own(), before + powers[chosen]);
  });

  // A player, 27.12.2026, of an archer: Mądrość +4800 and Zręczność −250, the
  // numbers of another one of the team, and nothing said whose they were.
  test("the Zaklinaczka's numbers say whose they are: the wearer's, or of each who can put on an item from the bag", async () => {
    const plan = { ...realisticPlan(30, 'realistic'), companions: 2, companionGear: 'rare', companionUpgrade: 0 };
    const companions = companionsOf(plan, 30, 2, content);
    const trusted = content.settlement.standings.find((standing) => standing.id === 'trusted').points;
    await run(
      'UPDATE characters SET tutorial = NULL, gold = 100000000, settlement = ?, materials = ? WHERE name = ?',
      JSON.stringify({ relations: { [content.settlement.reforge.resident]: trusted }, companions }),
      JSON.stringify(Object.fromEntries(content.rarities.filter((one) => one.id !== 'divine').map((one) => [`wolf-pelt:${one.id}`, 9000]))),
      'Prosta',
    );
    await simple(true);
    const reforge = async (body) => {
      const { status, data } = await call('POST', '/api/settlement/reforge', { cookie: cookies.prosta, body });
      assert.equal(status, 200, JSON.stringify(data));
      return data.pending;
    };
    const choose = async () => assert.equal((await call('POST', '/api/settlement/reforge/choose', { cookie: cookies.prosta, body: { option: 1 } })).status, 200);
    // From the bag: the character's, and beside them each companion's by name.
    const ring = item('ring', 20, 'rare', 'whose-ring');
    const itemId = await give(ring);
    const bag = await reforge({ itemId, affix: 0 });
    assert.equal(bag.equipped, false);
    assert.equal(bag.companion, undefined);
    assert.equal(bag.powers.length, bag.options.length);
    assert.deepEqual(bag.others.map((one) => one.name), companions.map((one) => one.name));
    await choose();
    const after = JSON.parse((await first('SELECT data FROM items WHERE id = ?', itemId)).data);
    for (const [index, companion] of companions.entries()) {
      const powers = companionPowers(companion, { level: 30, classLevel: 25 }, content);
      assert.equal(bag.others[index].powers[1], powers.of(after).item - powers.of(ring).item, companion.classId);
    }
    // Worn by the character: its own alone.
    await run("UPDATE items SET slot = 'ring' WHERE id = ?", itemId);
    const worn = await reforge({ itemId, affix: 0 });
    assert.equal(worn.equipped, true);
    assert.equal(worn.others, undefined);
    assert.equal(worn.powers.length, worn.options.length);
    await choose();
    // Worn by a companion: the companion's, and it is named.
    const [hired] = companions;
    const theirs = await reforge({ companionId: hired.id, slot: 'ring', affix: 0 });
    assert.equal(theirs.companion.name, hired.name);
    assert.equal(theirs.others, undefined);
    assert.equal(theirs.powers.length, theirs.options.length);
  });
});
