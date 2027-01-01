// The Losowanie jakości at the Pustelnik's through the API (src/server/
// hermit-quality.js; DECISIONS.md, „Losowanie jakości u Pustelnika”): an
// item's „Jakość” drawn anew for gold and Punkty Czasu, in the bag, on the
// character and on a companion; the choice it leaves, which waits wherever the
// item goes; what is worn waits for the return from an exploration; two taps at
// once make and pay one draw; and nothing of it where HERMIT_QUALITY is off.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem, itemRoll, mainNumber, qualityCost, withQuality } from '../src/engine/index.js';
import { readFeatures } from '../src/server/features.js';
import { hermitService } from '../src/server/settlement.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const ON = { SETTLEMENT: 'on', HERMIT_QUALITY: 'on', FORTRESS: 'on', ENGLISH: 'on' };
const COMPANION = '2026-W48:1';
const GOLD = 10_000_000;
const TIME = 1000;
const LEVEL = 60;
const { quality, resident } = content.settlement.hermit;
const plain = (value) => JSON.parse(JSON.stringify(value));
const percent = (share) => Math.round(share * 100);

// Items of the level, each at a quality of its own.
const made = (baseId, share, seed = baseId, more = {}) => ({ ...withQuality(generateItem({ baseId, level: LEVEL, rarityId: 'legendary', area: content.areas[0] }, createRng(seed), content), share, content), ...more });
const best = (family) => content.bases.filter((base) => (base.family ?? base.id) === family && (base.classLevel ?? 1) <= LEVEL).sort((a, b) => (b.classLevel ?? 1) - (a.classLevel ?? 1))[0].id;
const SWORD = best('sword');
const MAIL = best('chainmail');
const RING = best('ring');
const skills = content.skills.filter((skill) => skill.classId === 'warrior' && !skill.evolution).slice(0, 2).map((skill) => skill.id);
const dobrogost = () => ({ id: COMPANION, name: 'Dobrogost', appearance: 'male', classId: 'warrior', level: 30, traits: ['tough'], skills, profession: 'gathering', story: 0, gear: [made(SWORD, 0.5, 'his'), made(MAIL, 0.25, 'his')] });
const ID = (slot) => `c:${COMPANION}:${slot}`;

// A warrior of the level with what the tests need, and the ways to ask for the services.
function hut({ call, db, signUp }) {
  const at = { cookie: null, ids: {} };
  at.row = async () => (await db()).prepare('SELECT * FROM characters').first();
  at.osada = async () => JSON.parse((await at.row()).settlement);
  at.set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  at.item = async (id) => JSON.parse((await (await db()).prepare('SELECT data FROM items WHERE id = ?').bind(id).first()).data);
  at.worn = async (slot) => (await at.osada()).companions[0].gear.find((item) => item.slot === slot);
  at.view = async () => (await call('GET', '/api/settlement', { cookie: at.cookie })).data.settlement;
  at.hermit = (body) => call('POST', '/api/settlement/hermit', { cookie: at.cookie, body });
  at.draw = (itemId) => at.hermit({ service: 'quality', itemId });
  at.drawOn = (slot) => at.hermit({ service: 'quality', companionId: COMPANION, slot });
  at.keep = (fresh) => at.hermit({ service: 'quality-keep', fresh });
  at.add = async (item, slot = null) => (await (await db()).prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, ?, ?, 0 FROM characters').bind(slot, JSON.stringify(item)).run()).meta.last_row_id;
  // A choice that waits on an item of his, as a draw that gave `fresh` leaves it.
  at.waits = async (id, old, fresh) => {
    const item = { ...withQuality(await at.item(id), Math.max(old, fresh), content), redrawn: { times: 1, mark: 'waits' } };
    await (await db()).prepare('UPDATE items SET data = ? WHERE id = ?').bind(JSON.stringify(item), id).run();
    const whole = (share) => itemRoll(withQuality(item, share, content), content);
    await at.set("settlement = json_set(settlement, '$.quality', json(?))", JSON.stringify({ mark: 'waits', old: whole(old), fresh: whole(fresh) }));
  };
  at.explore = () => call('POST', '/api/hunts', { cookie: at.cookie, body: { areaId: content.areas[0].id, minutes: 30 } });
  at.refused = async (asked, status, code) => {
    const { status: got, data } = await asked;
    assert.deepEqual([got, data.error?.code], [status, code], JSON.stringify(data));
    return data.error.message;
  };
  beforeEach(async () => {
    ({ cookie: at.cookie } = await signUp('sambor'));
    await call('POST', '/api/character', { cookie: at.cookie, body: { name: 'Losujący', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('DELETE FROM items').run();
    await at.set('level = ?, class_level = ?, gold = ?, time_points = ?, settlement = ?', LEVEL, LEVEL, GOLD, TIME, JSON.stringify({ companions: [dobrogost()], relations: {} }));
    at.ids = { worn: await at.add(made(SWORD, 0.3), 'weapon'), bag: await at.add(made(MAIL, 0.6)), ring: await at.add(made(RING, 0.1)), plain: await at.add(generateItem({ baseId: 'sword', level: LEVEL, rarityId: 'rare' }, createRng('plain'), content)) };
  });
  return at;
}

describe('the Losowanie jakości through the API', () => {
  const server = useServer(ON);
  const { call, db } = server;
  const at = hut(server);
  const pendingNow = async () => (await at.view()).hermit.quality.pending;
  const offerOf = async (id) => (await at.view()).hermit.quality.items.find((one) => one.id === id);
  const side = (item, share) => plain({ percent: percent(share), ...mainNumber(withQuality(item, share, content), content) });
  // A choice as the page has it, without the item it comes with, whose id is the same.
  const choiceOf = ({ item, ...choice }) => {
    assert.equal(item.id, choice.id);
    return choice;
  };

  test('the page lists what has a quality: what the character wears, what its companions wear, then the bag, each with the price of its next draw', async () => {
    const { quality: page, spaces } = (await at.view()).hermit;
    assert.deepEqual([page.floorStep, page.floorMost, page.pending], [5, 50, null]);
    const ids = page.items.map((one) => one.id);
    assert.equal(ids[0], at.ids.worn);
    assert.deepEqual([ids.slice(1, 3).sort(), ids.slice(3).sort()], [[ID('chest'), ID('weapon')], [at.ids.bag, at.ids.ring]]);
    const mail = await at.item(at.ids.bag);
    assert.deepEqual(await offerOf(at.ids.bag), { id: at.ids.bag, ...qualityCost(mail, content), floor: 0, now: side(mail, itemRoll(mail, content)), best: side(mail, 1) });
    const his = await offerOf(ID('weapon'));
    assert.deepEqual([his.companionId, his.slot, his.now], [COMPANION, 'weapon', side(made(SWORD, 0.5, 'his'), itemRoll(made(SWORD, 0.5, 'his'), content))]);
    assert.deepEqual([spaces.quality, spaces.time.description, spaces.time.withQuality], [content.settlement.hermit.spaces.quality, content.settlement.hermit.spaces.time.withQuality, undefined]);
  });

  test('a draw is paid, counted on the item and leaves a choice, which waits and shuts out another; the item has the better one meanwhile', async () => {
    const before = await at.item(at.ids.bag);
    const cost = qualityCost(before, content);
    const drawn = await at.draw(at.ids.bag);
    assert.equal(drawn.status, 200, JSON.stringify(drawn.data));
    assert.deepEqual([drawn.data.gold, drawn.data.timePoints], [cost.gold, cost.timePoints]);
    const { old, fresh, mark } = (await at.osada()).quality;
    assert.equal(old, itemRoll(before, content));
    const item = await at.item(at.ids.bag);
    assert.equal(itemRoll(item, content), Math.max(old, fresh));
    assert.deepEqual(item.redrawn, { times: 1, mark });
    assert.deepEqual({ ...item, armor: null, redrawn: null }, { ...before, armor: null, redrawn: null });
    const row = await at.row();
    assert.deepEqual([row.gold, row.time_points, JSON.parse(row.settlement).relations[resident]], [GOLD - cost.gold, TIME - cost.timePoints, quality.relationGain]);
    assert.deepEqual([drawn.data.character.gold, drawn.data.character.timePoints], [row.gold, row.time_points]);
    // The page closed and opened again has the same choice, with a dot on the way to it.
    const pending = await pendingNow();
    assert.deepEqual(pending, drawn.data.quality.pending);
    assert.deepEqual(choiceOf(pending), { id: at.ids.bag, old: side(before, old), fresh: side(before, fresh) });
    assert.equal((await call('GET', '/api/character', { cookie: at.cookie })).data.character.settlementWaiting, true);
    assert.equal(await at.refused(at.draw(at.ids.ring), 409, 'choose_first'), 'Najpierw wybierz jakość z poprzedniego losowania.');
    await at.refused(at.drawOn('chest'), 409, 'choose_first');
    await at.refused(at.keep('yes'), 400, 'invalid_option');

    // The new one taken, whatever it is; once.
    const kept = await at.keep(true);
    assert.equal(kept.status, 200, JSON.stringify(kept.data));
    assert.deepEqual([kept.data.kept, kept.data.quality.pending], [{ fresh: true }, null]);
    assert.equal(itemRoll(await at.item(at.ids.bag), content), fresh);
    assert.equal((await at.osada()).quality, undefined);
    await at.refused(at.keep(true), 404, 'no_choice');
    assert.equal((await call('GET', '/api/character', { cookie: at.cookie })).data.character.settlementWaiting, false);

    // The next draw costs more and cannot come under 5%; the old quality kept this time.
    const next = await offerOf(at.ids.bag);
    assert.deepEqual([next.gold, next.timePoints, next.floor], [Math.round(cost.gold * quality.growth), cost.timePoints, 5]);
    assert.equal((await at.draw(at.ids.bag)).status, 200);
    const second = (await at.osada()).quality;
    assert.equal(second.old, fresh);
    assert.ok(second.fresh >= 0.05);
    assert.equal((await at.keep(false)).status, 200);
    const left = await at.item(at.ids.bag);
    assert.deepEqual([itemRoll(left, content), left.redrawn.times], [fresh, 2]);
    assert.equal((await at.row()).gold, GOLD - cost.gold - next.gold);
  });

  test('on what a companion wears: the item in the Osada is changed and paid for, the others stay', async () => {
    const before = await at.worn('chest');
    const cost = qualityCost(before, content);
    const drawn = await at.drawOn('chest');
    assert.equal(drawn.status, 200, JSON.stringify(drawn.data));
    const { old, fresh, mark } = (await at.osada()).quality;
    assert.deepEqual(choiceOf(drawn.data.quality.pending), { id: ID('chest'), old: side(before, old), fresh: side(before, fresh) });
    const item = await at.worn('chest');
    assert.deepEqual([itemRoll(item, content), item.redrawn, item.id], [Math.max(old, fresh), { times: 1, mark }, undefined]);
    assert.deepEqual(await at.worn('weapon'), plain(made(SWORD, 0.5, 'his')));
    const row = await at.row();
    assert.deepEqual([row.gold, row.time_points], [GOLD - cost.gold, TIME - cost.timePoints]);
    assert.equal((await at.keep(false)).status, 200);
    assert.deepEqual({ ...(await at.worn('chest')), redrawn: null }, { ...before, redrawn: null });
    await at.refused(at.drawOn('head'), 404, 'item_not_found');
    await at.refused(at.hermit({ service: 'quality', companionId: 'ktos-obcy', slot: 'chest' }), 404, 'no_companion');
  });

  test('what is worn waits for the return from an exploration, the bag does not; the better quality of the two may be kept anywhere', async () => {
    await at.waits(at.ids.worn, 0.3, 0.8);
    const { old, fresh } = (await at.osada()).quality;
    assert.ok(fresh > old);
    assert.equal((await at.explore()).status, 201);
    assert.equal(await at.refused(at.keep(false), 409, 'busy'), 'Postać jest na wyprawie. Poczekaj na jej koniec.');
    assert.equal((await at.keep(true)).status, 200);
    assert.equal(itemRoll(await at.item(at.ids.worn), content), fresh);
    await at.refused(at.draw(at.ids.worn), 409, 'busy');
    await at.refused(at.drawOn('chest'), 409, 'busy');
    assert.equal((await at.draw(at.ids.bag)).status, 200);
    assert.equal((await at.keep(false)).status, 200);
    // A companion who stayed in the Kwatery is served meanwhile.
    await (await db()).prepare('DELETE FROM activities').run();
    assert.equal((await call('POST', '/api/settlement/companion-stay', { cookie: at.cookie, body: { companionId: COMPANION, stays: true } })).status, 200);
    assert.equal((await at.explore()).status, 201);
    assert.equal((await at.drawOn('chest')).status, 200);
  });

  test('refused, and nothing paid, for an item the character does not have, one without a quality or with the best, and without the gold or the points', async () => {
    const perfect = await at.add(made(SWORD, 1, 'perfect'));
    await at.refused(at.draw(999999), 404, 'item_not_found');
    await at.refused(at.draw(undefined), 404, 'item_not_found');
    assert.equal(await at.refused(at.draw(at.ids.plain), 409, 'no_quality'), 'Ten przedmiot nie ma jakości do wylosowania.');
    assert.equal(await at.refused(at.draw(perfect), 409, 'best_quality'), 'Ten przedmiot ma już najwyższą jakość.');
    await at.refused(at.keep(true), 404, 'no_choice');
    const { gold } = qualityCost(await at.item(at.ids.bag), content);
    await at.set('gold = ?', gold - 1);
    await at.refused(at.draw(at.ids.bag), 409, 'not_enough_gold');
    await at.set('gold = ?, time_points = ?', gold, quality.timePoints - 1);
    assert.equal(await at.refused(at.draw(at.ids.bag), 409, 'not_enough_time'), 'Brakuje Punktów Czasu.');
    await at.set('time_points = ?', quality.timePoints);
    assert.equal((await at.item(at.ids.bag)).redrawn, undefined);
    assert.equal((await at.draw(at.ids.bag)).status, 200);
    const row = await at.row();
    assert.deepEqual([row.gold, row.time_points], [0, 0]);
  });

  for (const [name, ask, itemNow] of [
    ['an item in the bag', (at) => ({ service: 'quality', itemId: at.ids.bag }), (at) => at.item(at.ids.bag)],
    ["a companion's", () => ({ service: 'quality', companionId: COMPANION, slot: 'chest' }), (at) => at.worn('chest')],
  ]) {
    test(`two taps at once on ${name} make and pay one draw`, async () => {
      readFeatures({ ...ON, PACE: 'data' });
      const database = await db();
      const body = ask(at);
      const { gold, timePoints } = qualityCost(await itemNow(at), content);
      const racing = meanwhile(database, /^UPDATE characters SET gold = gold - \?, time_points/, () => at.hermit(body));
      await assert.rejects(hermitService({ request: posted('/api/settlement/hermit', at.cookie, body), env: { DB: racing }, now: Date.now(), params: {} }), (error) => error.status === 409);
      assert.ok(racing.done);
      const row = await at.row();
      assert.deepEqual([row.gold, row.time_points], [GOLD - gold, TIME - timePoints]);
      const { old, fresh, mark } = JSON.parse(row.settlement).quality;
      const item = await itemNow(at);
      assert.deepEqual([item.redrawn, itemRoll(item, content)], [{ times: 1, mark }, Math.max(old, fresh)]);
    });
  }

  test('the choice follows its item: put on, given to a companion, lying in the Skrzynia Konta and back; sold, it goes with the better one', async () => {
    assert.equal((await at.draw(at.ids.bag)).status, 200);
    const { old, fresh } = (await at.osada()).quality;
    const inventory = (path, body) => call('POST', path, { cookie: at.cookie, body });
    const ok = async (asked) => {
      const answer = await asked;
      assert.equal(answer.status, 200, JSON.stringify(answer.data));
      return answer.data;
    };
    await ok(inventory(`/api/items/${at.ids.bag}/equip`));
    assert.equal((await pendingNow()).id, at.ids.bag);
    await ok(inventory(`/api/items/${at.ids.bag}/unequip`));
    // In the chest it is out of his hands: no choice, no dot, and another item may be drawn…
    await ok(inventory('/api/chest/put', { itemId: at.ids.bag }));
    assert.equal(await pendingNow(), null);
    assert.equal((await call('GET', '/api/character', { cookie: at.cookie })).data.character.settlementWaiting, false);
    const lying = await (await db()).prepare('SELECT id FROM chest_items').first();
    await ok(inventory('/api/chest/take', { id: lying.id }));
    // …and back, it waits again under its new number, and goes along to a companion.
    const back = (await (await db()).prepare("SELECT id FROM items WHERE json_extract(data, '$.redrawn.times') = 1").first()).id;
    assert.equal((await pendingNow()).id, back);
    await ok(inventory('/api/settlement/equip', { companionId: COMPANION, itemId: back }));
    assert.equal((await pendingNow()).id, ID('chest'));
    assert.equal(itemRoll(await at.worn('chest'), content), Math.max(old, fresh));
    await ok(at.keep(fresh < old));
    assert.equal(itemRoll(await at.worn('chest'), content), Math.min(old, fresh));
    // Another one drawn and sold before its choice: the way is free for the next.
    assert.equal((await at.draw(at.ids.ring)).status, 200);
    await (await db()).prepare('DELETE FROM items WHERE id = ?').bind(at.ids.ring).run();
    assert.equal(await pendingNow(), null);
    await at.refused(at.keep(true), 404, 'no_choice');
    assert.equal((await at.drawOn('weapon')).status, 200);
    assert.equal((await pendingNow()).id, ID('weapon'));
  });

  test('in the simplified mode each side has the Moc it gives whoever wears the item, as the bag and the companion’s page have it', async () => {
    const simple = await call('POST', '/api/character/simple', { cookie: at.cookie, body: { on: true } });
    assert.equal(simple.status, 200, JSON.stringify(simple.data));
    const { settlement, character } = (await call('GET', '/api/settlement', { cookie: at.cookie })).data;
    const offer = (id) => settlement.hermit.quality.items.find((one) => one.id === id);
    const mail = offer(at.ids.bag);
    assert.ok(mail.best.power > mail.now.power, JSON.stringify(mail));
    assert.equal(mail.now.power, character.bag.find((item) => item.id === at.ids.bag).power.item);
    assert.equal(offer(ID('chest')).now.power, settlement.companions.hired[0].power.worn.chest);
    const { pending } = (await at.draw(at.ids.bag)).data.quality;
    assert.equal(pending.old.power, mail.now.power);
    assert.ok((pending.fresh.power - pending.old.power) * (pending.fresh.percent - pending.old.percent) >= 0);
  });

  test('an item on a rack of the Zbrojownia is drawn as any other and comes with its card, as the page has it nowhere else; so does the one that waits', async () => {
    await at.set('fortress = ?', JSON.stringify({ sets: [{ name: 'Na bossy', items: [at.ids.bag, at.ids.worn] }] }));
    const offers = (await at.view()).hermit.quality.items;
    assert.deepEqual(offers.filter((one) => one.item).map((one) => [one.id, one.item.id, one.item.roll]), [[at.ids.bag, at.ids.bag, 0.6]]);
    assert.equal((await call('GET', '/api/character', { cookie: at.cookie })).data.character.bag.some((item) => item.id === at.ids.bag), false);
    const drawn = await at.draw(at.ids.bag);
    assert.equal(drawn.status, 200, JSON.stringify(drawn.data));
    assert.deepEqual([drawn.data.quality.pending.item.id, drawn.data.quality.pending.item.name], [at.ids.bag, offers.find((one) => one.id === at.ids.bag).item.name]);
    assert.equal((await at.keep(true)).status, 200);
  });

  test('in English too', async () => {
    const inEnglish = (method, path, body) => call(method, path, { cookie: at.cookie, body, headers: { 'X-Lang': 'en' } });
    const { hermit } = (await inEnglish('GET', '/api/settlement')).data.settlement;
    assert.deepEqual([hermit.spaces.quality.name, hermit.quality.items[0].now.label], ['Quality draw', 'Damage']);
    const no = async (body) => (await inEnglish('POST', '/api/settlement/hermit', body)).data.error.message;
    assert.deepEqual([await no({ service: 'quality', itemId: at.ids.plain }), await no({ service: 'quality-keep', fresh: true })], ['This item has no quality to draw.', 'There is no quality to choose from.']);
  });

  test('the FAQ has its question, with the button to the hut', async () => {
    const { entries } = (await call('GET', '/api/faq', { cookie: at.cookie })).data;
    const entry = entries.find((one) => /jakość przedmiotu/.test(one.question));
    assert.deepEqual([entry?.topic, entry?.screen?.hash], ['items', '#/osada/hermitage']);
  });
});

describe('where HERMIT_QUALITY is off', () => {
  const server = useServer({ SETTLEMENT: 'on' });
  const { call } = server;
  const at = hut(server);

  test('there is nothing of it: no square, no words, no services, no dot, no question in the FAQ', async () => {
    const { hermit } = await at.view();
    assert.deepEqual([hermit.quality, hermit.spaces.quality, hermit.spaces.time], [undefined, undefined, { name: content.settlement.hermit.spaces.time.name, description: content.settlement.hermit.spaces.time.description }]);
    for (const body of [{ service: 'quality', itemId: at.ids.bag }, { service: 'quality-keep', fresh: true }]) assert.equal(await at.refused(at.hermit(body), 400, 'invalid_service'), 'Pustelnik tego nie robi.');
    // A choice left from before it was turned off is kept, and says nothing.
    await at.set('settlement = json_set(settlement, ?, json(?))', '$.quality', JSON.stringify({ mark: 'm', old: 0.1, fresh: 0.9 }));
    await (await server.db()).prepare("UPDATE items SET data = json_set(data, '$.redrawn', json(?)) WHERE id = ?").bind(JSON.stringify({ times: 1, mark: 'm' }), at.ids.bag).run();
    assert.equal((await call('GET', '/api/character', { cookie: at.cookie })).data.character.settlementWaiting, false);
    assert.equal((await at.view()).hermit.quality, undefined);
    assert.deepEqual((await at.osada()).quality, { mark: 'm', old: 0.1, fresh: 0.9 });
    const { entries } = (await call('GET', '/api/faq', { cookie: at.cookie })).data;
    assert.equal(entries.some((one) => /jakość przedmiotu/.test(one.question)), false);
  });
});
